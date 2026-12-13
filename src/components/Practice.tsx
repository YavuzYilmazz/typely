import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { LoadError, loadVideo, type LoadErrorCode, type VideoMeta, type VideoSource } from '../lib/commons';
import { summarize, type SegmentResult, type SessionSummary } from '../lib/metrics';
import { buildSegments } from '../lib/segments';
import {
  createTypingState,
  isComplete,
  missedWords,
  revealAll,
  revealNext,
  typeChar,
  type TypingState,
} from '../lib/typing';
import { parseVtt, type Cue } from '../lib/vtt';
import { type Challenge } from '../lib/challenge';
import { ChallengeBanner } from './Challenge';
import { DictationLine } from './DictationLine';
import { Icon, type IconName } from './Icon';
import { Results } from './Results';

/** Start playback slightly before the cue so the first syllable is not clipped. */
const LEAD_IN_SEC = 0.15;
/** Keep playing slightly after the cue ends so the last word is not clipped. */
const TAIL_SEC = 0.25;
const NEXT_SEGMENT_DELAY_MS = 700;
const SPEEDS = [1, 0.75, 0.5];

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; code: LoadErrorCode }
  | { status: 'ready'; meta: VideoMeta; segments: Cue[] };

const ERROR_COPY: Record<LoadErrorCode, { icon: IconName; title: string; body: string; retry: boolean }> = {
  'not-found': {
    icon: 'alert',
    title: 'Video not found',
    body: "We couldn't find this file on Wikimedia Commons. Check that you copied the whole link.",
    retry: false,
  },
  'no-subtitles': {
    icon: 'alert',
    title: 'No English subtitles',
    body: "This video exists, but it has no English subtitles on Commons, so there's nothing to dictate. Pick one of our videos or try another link.",
    retry: false,
  },
  'rate-limited': {
    icon: 'clock',
    title: 'Wikimedia is busy',
    body: 'Too many requests right now. Wait a few seconds and try again.',
    retry: true,
  },
  network: {
    icon: 'alert',
    title: 'No connection',
    body: "We couldn't reach Wikimedia Commons. Check your internet connection and try again.",
    retry: true,
  },
  server: {
    icon: 'alert',
    title: 'Something went wrong',
    body: 'Wikimedia Commons returned an unexpected error. Please try again in a moment.',
    retry: true,
  },
};

export function Practice({ file, challenge }: { file: string; challenge: Challenge | null }) {
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoad({ status: 'loading' });
    loadVideo(file)
      .then(({ meta, vtt }) => {
        if (cancelled) return;
        const segments = buildSegments(parseVtt(vtt));
        setLoad(segments.length > 0 ? { status: 'ready', meta, segments } : { status: 'error', code: 'no-subtitles' });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoad({ status: 'error', code: error instanceof LoadError ? error.code : 'server' });
      });
    return () => {
      cancelled = true;
    };
  }, [file, attempt]);

  if (load.status === 'loading') {
    return (
      <div className="practice">
        <BackLink />
        <div className="practice-layout">
          <div className="practice-main">
            <div className="skeleton player" />
            <div className="skeleton dictation-skeleton" />
          </div>
          <div className="session-side">
            <div className="skeleton side-skeleton" />
          </div>
        </div>
        <p className="sr-only" role="status">
          Loading video and subtitles…
        </p>
      </div>
    );
  }

  if (load.status === 'error') {
    const copy = ERROR_COPY[load.code];
    return (
      <div className="practice">
        <BackLink />
        <div className="panel error-panel" role="alert">
          <span className="error-icon">
            <Icon name={copy.icon} size={24} />
          </span>
          <h1>{copy.title}</h1>
          <p className="muted">{copy.body}</p>
          <div className="actions">
            {copy.retry && (
              <button className="btn btn-primary" onClick={() => setAttempt((a) => a + 1)}>
                <Icon name="refresh" /> Try again
              </button>
            )}
            <a className={`btn ${copy.retry ? '' : 'btn-primary'}`} href="#/">
              <Icon name="back" /> Browse videos
            </a>
          </div>
        </div>
      </div>
    );
  }

  return <Session meta={load.meta} segments={load.segments} challenge={challenge} />;
}

function BackLink() {
  return (
    <a href="#/" className="back">
      <Icon name="back" size={16} /> All videos
    </a>
  );
}

interface SegmentStats {
  correct: number;
  wrong: number;
  hints: number;
  replays: number;
  firstKeyAt: number | null;
}

const newStats = (): SegmentStats => ({ correct: 0, wrong: 0, hints: 0, replays: 0, firstKeyAt: null });

function pickPlayableSource(sources: VideoSource[]): string | undefined {
  const probe = document.createElement('video');
  return (sources.find((s) => !s.type || probe.canPlayType(s.type) !== '') ?? sources[0])?.src;
}

function Session({ meta, segments, challenge }: { meta: VideoMeta; segments: Cue[]; challenge: Challenge | null }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const stopAtRef = useRef<number | null>(null);
  const indexRef = useRef(0);
  const rateRef = useRef(1);
  const statsRef = useRef<SegmentStats>(newStats());
  const resultsRef = useRef<SegmentResult[]>([]);
  const sessionStartRef = useRef(0);
  const advancingRef = useRef(false);
  const advanceTimerRef = useRef<number | undefined>(undefined);

  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [typing, setTypingState] = useState<TypingState>(() => createTypingState(segments[0].text));
  const typingRef = useRef(typing);
  const [rate, setRate] = useState(1);
  const [wrongKey, setWrongKey] = useState(0);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [endedEarly, setEndedEarly] = useState(false);
  /** Finish was pressed; the controls show an inline confirmation instead of a browser dialog. */
  const [confirmingFinish, setConfirmingFinish] = useState(false);
  /** Sentences finished so far, shown in the session panel. */
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [videoError, setVideoError] = useState(false);

  const src = useMemo(() => pickPlayableSource(meta.sources), [meta.sources]);

  const setTyping = (next: TypingState) => {
    typingRef.current = next;
    setTypingState(next);
  };

  // Pause precisely at the end of the current segment (timeupdate fires too rarely).
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const video = videoRef.current;
      const stopAt = stopAtRef.current;
      if (video && stopAt !== null && !video.paused && video.currentTime >= stopAt) {
        video.pause();
        stopAtRef.current = null;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(advanceTimerRef.current);
    };
  }, []);

  // The input is disabled until the session starts, so focus it after re-render.
  useEffect(() => {
    if (started) inputRef.current?.focus();
  }, [started, index]);

  const playSegment = useCallback(
    (i: number) => {
      const video = videoRef.current;
      const segment = segments[i];
      if (!video || !segment) return;
      video.currentTime = Math.max(0, segment.start - LEAD_IN_SEC);
      stopAtRef.current = segment.end + TAIL_SEC;
      video.playbackRate = rateRef.current;
      void video.play().catch(() => {
        // Autoplay can be blocked; the user can press Replay.
      });
      inputRef.current?.focus();
    },
    [segments],
  );

  const goTo = useCallback(
    (i: number) => {
      indexRef.current = i;
      advancingRef.current = false;
      statsRef.current = newStats();
      setIndex(i);
      setWrongKey(0);
      setTyping(createTypingState(segments[i].text));
      playSegment(i);
    },
    [segments, playSegment],
  );

  const start = () => {
    resultsRef.current = [];
    setHistory([]);
    sessionStartRef.current = performance.now();
    setStarted(true);
    goTo(0);
  };

  const finishSegment = (finalState: TypingState, skipped: boolean) => {
    const stats = statsRef.current;
    resultsRef.current.push({
      correct: stats.correct,
      wrong: stats.wrong,
      hints: stats.hints,
      replays: stats.replays,
      skipped,
      typingMs: stats.firstKeyAt === null ? 0 : performance.now() - stats.firstKeyAt,
      missedWords: missedWords(finalState),
    });
    const text = segments[indexRef.current]?.text ?? '';
    const outcome: HistoryItem['outcome'] = skipped
      ? 'skipped'
      : stats.wrong > 0 || stats.hints > 0
        ? 'mistakes'
        : 'perfect';
    setHistory((prev) => [...prev, { text, outcome }]);
    advancingRef.current = true;

    const next = indexRef.current + 1;
    advanceTimerRef.current = window.setTimeout(
      () => {
        if (next < segments.length) {
          goTo(next);
        } else {
          videoRef.current?.pause();
          stopAtRef.current = null;
          setSummary(summarize(resultsRef.current, performance.now() - sessionStartRef.current));
        }
      },
      skipped ? 300 : NEXT_SEGMENT_DELAY_MS,
    );
  };

  const typeText = (text: string) => {
    if (!started || advancingRef.current) return;
    const stats = statsRef.current;
    let state = typingRef.current;
    for (const ch of Array.from(text)) {
      const { state: next, result } = typeChar(state, ch);
      if (result === 'ignored') continue;
      stats.firstKeyAt ??= performance.now();
      if (result === 'correct') {
        stats.correct++;
        setWrongKey(0);
      } else {
        stats.wrong++;
        setWrongKey((k) => k + 1);
      }
      state = next;
    }
    setTyping(state);
    if (isComplete(state)) finishSegment(state, false);
  };

  const replay = () => {
    if (!started) return;
    statsRef.current.replays++;
    playSegment(indexRef.current);
  };

  const hint = () => {
    if (!started || advancingRef.current) return;
    statsRef.current.hints++;
    const next = revealNext(typingRef.current);
    setWrongKey(0);
    setTyping(next);
    if (isComplete(next)) finishSegment(next, false);
    inputRef.current?.focus();
  };

  const skip = () => {
    if (!started || advancingRef.current) return;
    const next = revealAll(typingRef.current);
    setTyping(next);
    finishSegment(next, true);
    inputRef.current?.focus();
  };

  /** Ends the session now and shows results for the sentences attempted so far. */
  const finishEarly = () => {
    if (!started) return;
    setConfirmingFinish(false);
    window.clearTimeout(advanceTimerRef.current);
    // A sentence already completed is in the results; an unfinished one counts as partial.
    const stats = statsRef.current;
    if (!advancingRef.current && (stats.firstKeyAt !== null || stats.hints > 0)) {
      resultsRef.current.push({
        correct: stats.correct,
        wrong: stats.wrong,
        hints: stats.hints,
        replays: stats.replays,
        skipped: false,
        partial: true,
        typingMs: stats.firstKeyAt === null ? 0 : performance.now() - stats.firstKeyAt,
        missedWords: missedWords(typingRef.current),
      });
    }
    advancingRef.current = true;
    videoRef.current?.pause();
    stopAtRef.current = null;
    setEndedEarly(true);
    setSummary(summarize(resultsRef.current, performance.now() - sessionStartRef.current));
  };

  const cycleSpeed = () => {
    const nextRate = SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length];
    rateRef.current = nextRate;
    setRate(nextRate);
    if (videoRef.current) videoRef.current.playbackRate = nextRate;
    inputRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.shiftKey) skip();
      else replay();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      hint();
    }
  };

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    event.target.value = '';
    typeText(value);
  };

  // Browsers require a user gesture to start playback with sound, so a restart
  // returns to the start overlay instead of playing immediately.
  const restart = () => {
    setSummary(null);
    setEndedEarly(false);
    setStarted(false);
    setIndex(0);
    setWrongKey(0);
    setTyping(createTypingState(segments[0].text));
  };

  if (summary) {
    return (
      <Results
        summary={summary}
        meta={meta}
        videoSegments={segments.length}
        endedEarly={endedEarly}
        challenge={challenge}
        onRestart={restart}
      />
    );
  }

  const done = started && isComplete(typing);
  const progress = started ? ((index + (done ? 1 : 0)) / segments.length) * 100 : 0;
  // Live numbers for the session panel: finished sentences plus the one in progress.
  const live = summarize(resultsRef.current, 0);
  const liveCorrect = resultsRef.current.reduce((n, r) => n + r.correct, 0) + statsRef.current.correct;
  const liveKeys = live.keystrokes + statsRef.current.correct + statsRef.current.wrong;
  const liveHints = live.hints + statsRef.current.hints;
  const liveReplays = live.replays + statsRef.current.replays;

  return (
    <div className="practice">
      <BackLink />
      <h1 className="practice-title">{meta.title}</h1>
      {challenge && <ChallengeBanner challenge={challenge} />}

      <div className="practice-layout">
      <div className="practice-main">
      <div className="player">
        <video
          ref={videoRef}
          src={src}
          poster={meta.thumbUrl}
          preload="metadata"
          playsInline
          onClick={replay}
          onError={() => setVideoError(true)}
        />
        {!started && !videoError && (
          <button className="start-overlay" onClick={start}>
            <span className="start-button">
              <Icon name="play" size={18} /> Start dictation
            </span>
            <span className="start-sub">{segments.length} sentences · turn your sound on</span>
          </button>
        )}
        {videoError && (
          <div className="start-overlay static" role="alert">
            <Icon name="alert" size={28} />
            <strong>This video can't be played in your browser.</strong>
            <span className="start-sub">
              Try Chrome or Firefox, or{' '}
              <a href={meta.pageUrl} target="_blank" rel="noreferrer">
                open it on Commons
              </a>
              .
            </span>
          </div>
        )}
      </div>

      <div
        className={`dictation ${started ? '' : 'idle'} ${done ? 'done' : ''}`}
        onClick={() => inputRef.current?.focus()}
      >
        <div className="dictation-top">
          <span className="counter">
            {started ? (
              <>
                Sentence <strong>{index + 1}</strong> of {segments.length}
              </>
            ) : (
              'Ready when you are'
            )}
          </span>
          {done && (
            <span className="done-badge">
              <Icon name="check" size={14} /> Nice
            </span>
          )}
        </div>
        <div className="progress" aria-hidden="true">
          <div className="progress-bar" style={{ width: `${progress}%` }} />
        </div>
        {started ? (
          <DictationLine state={typing} wrongKey={wrongKey} />
        ) : (
          <p className="idle-text">Press Start, listen to the sentence, then type what you heard.</p>
        )}
        <p className="dictation-help">Just type the letters — spaces and punctuation fill in automatically.</p>
        <input
          ref={inputRef}
          className="capture"
          type="text"
          aria-label="Type what you hear"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="send"
          onKeyDown={onKeyDown}
          onChange={onChange}
          disabled={!started}
        />
      </div>

      {confirmingFinish ? (
        <div className="finish-confirm" role="group" aria-label="Confirm finish">
          <span className="finish-confirm-text">
            <Icon name="flag" size={16} />
            End now and see your results so far?
          </span>
          <div className="finish-confirm-actions">
            <button
              type="button"
              className="btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setConfirmingFinish(false);
                inputRef.current?.focus();
              }}
            >
              Keep going
            </button>
            <button type="button" className="btn btn-primary" onClick={finishEarly}>
              See results
            </button>
          </div>
        </div>
      ) : (
        <div className="controls">
          <ControlButton icon="replay" label="Replay" keys={['Enter']} onClick={replay} disabled={!started} />
          <ControlButton icon="hint" label="Hint" keys={['Tab']} onClick={hint} disabled={!started} />
          <ControlButton icon="skip" label="Skip" keys={['Shift', 'Enter']} onClick={skip} disabled={!started} />
          <ControlButton icon="speed" label={`${rate}×`} onClick={cycleSpeed} />
          <ControlButton
            icon="flag"
            label="Finish"
            onClick={() => setConfirmingFinish(true)}
            disabled={!started}
            variant="finish"
          />
        </div>
      )}
      </div>

      <aside className="session-side" aria-label="Session">
        <section className="panel session-card">
          <h2>Session</h2>
          <p className="session-progress-text">
            <strong>{history.length}</strong> of {segments.length} sentences done
          </p>
          <div className="progress" aria-hidden="true">
            <div className="progress-bar" style={{ width: `${(history.length / segments.length) * 100}%` }} />
          </div>
          <dl className="live-stats">
            <div>
              <dt>Accuracy</dt>
              <dd>{liveKeys > 0 ? `${Math.round((liveCorrect / liveKeys) * 100)}%` : '—'}</dd>
            </div>
            <div>
              <dt>Hints</dt>
              <dd>{liveHints}</dd>
            </div>
            <div>
              <dt>Replays</dt>
              <dd>{liveReplays}</dd>
            </div>
          </dl>
        </section>

        <section className="panel history-card">
          <h2>Transcript so far</h2>
          {history.length === 0 ? (
            <p className="muted small">Sentences you finish will appear here.</p>
          ) : (
            <ol className="history" reversed>
              {[...history].reverse().map((item, i) => (
                <li key={history.length - i} className={item.outcome}>
                  <span className="history-dot" aria-hidden="true" />
                  <span>{item.text}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="history-legend muted small">
            <span className="history-dot perfect" aria-hidden="true" /> perfect
            <span className="history-dot mistakes" aria-hidden="true" /> with mistakes or hints
            <span className="history-dot skipped" aria-hidden="true" /> skipped
          </p>
        </section>

      <p className="attribution">
        Video:{' '}
        <a href={meta.pageUrl} target="_blank" rel="noreferrer">
          {meta.title}
        </a>{' '}
        by {meta.author},{' '}
        {meta.licenseUrl ? (
          <a href={meta.licenseUrl} target="_blank" rel="noreferrer">
            {meta.license}
          </a>
        ) : (
          meta.license
        )}
        , via Wikimedia Commons.
      </p>
      </aside>
      </div>
    </div>
  );
}

interface HistoryItem {
  text: string;
  outcome: 'perfect' | 'mistakes' | 'skipped';
}

interface ControlButtonProps {
  icon: IconName;
  label: string;
  keys?: string[];
  onClick: () => void;
  disabled?: boolean;
  variant?: 'finish';
}

function ControlButton({ icon, label, keys, onClick, disabled, variant }: ControlButtonProps) {
  return (
    <button
      type="button"
      className={`control ${variant ?? ''}`}
      // Keep focus on the hidden input so typing continues after a click.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon name={icon} size={18} />
      <span className="control-label">{label}</span>
      {keys && (
        <span className="control-keys">
          {keys.map((k) => (
            <kbd key={k}>{k}</kbd>
          ))}
        </span>
      )}
    </button>
  );
}
