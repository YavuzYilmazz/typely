import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { fetchEnglishSubtitles, fetchVideoMeta, type VideoMeta, type VideoSource } from '../lib/commons';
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
import type { Cue } from '../lib/vtt';
import { parseVtt } from '../lib/vtt';
import { DictationLine } from './DictationLine';
import { Results } from './Results';

/** Start playback slightly before the cue so the first syllable is not clipped. */
const LEAD_IN_SEC = 0.15;
/** Keep playing slightly after the cue ends so the last word is not clipped. */
const TAIL_SEC = 0.25;
const NEXT_SEGMENT_DELAY_MS = 700;
const SPEEDS = [1, 0.75, 0.5];

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; meta: VideoMeta; segments: Cue[] };

export function Practice({ file }: { file: string }) {
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchVideoMeta(file), fetchEnglishSubtitles(file)])
      .then(([meta, vtt]) => {
        if (cancelled) return;
        if (!meta) {
          setLoad({ status: 'error', message: 'This video could not be found on Wikimedia Commons.' });
          return;
        }
        const segments = buildSegments(parseVtt(vtt));
        if (segments.length === 0) {
          setLoad({ status: 'error', message: 'This video has no English subtitles on Commons yet.' });
          return;
        }
        setLoad({ status: 'ready', meta, segments });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoad({ status: 'error', message: error instanceof Error ? error.message : 'Something went wrong.' });
      });
    return () => {
      cancelled = true;
    };
  }, [file]);

  if (load.status === 'loading') {
    return <p className="status">Loading video and subtitles…</p>;
  }
  if (load.status === 'error') {
    return (
      <div className="status">
        <p>{load.message}</p>
        <a className="btn" href="#/">
          Back to videos
        </a>
      </div>
    );
  }
  return <Session meta={load.meta} segments={load.segments} />;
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

function Session({ meta, segments }: { meta: VideoMeta; segments: Cue[] }) {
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
    setStarted(false);
    setIndex(0);
    setWrongKey(0);
    setTyping(createTypingState(segments[0].text));
  };

  if (summary) {
    return <Results summary={summary} meta={meta} onRestart={restart} />;
  }

  const progress = started ? (index / segments.length) * 100 : 0;

  return (
    <div className="practice">
      <div className="practice-head">
        <a href="#/" className="back">
          ← All videos
        </a>
        <h1>{meta.title}</h1>
      </div>

      <div className="player">
        <video
          ref={videoRef}
          src={src}
          preload="auto"
          playsInline
          onClick={replay}
          onError={() => setVideoError(true)}
        />
        {!started && !videoError && (
          <button className="start-overlay" onClick={start}>
            <span className="start-button">▶ Start dictation</span>
            <span className="muted">{segments.length} sentences</span>
          </button>
        )}
        {videoError && (
          <div className="start-overlay static">
            <span>This video cannot be played in your browser.</span>
          </div>
        )}
      </div>

      <div className="progress" aria-hidden="true">
        <div className="progress-bar" style={{ width: `${progress}%` }} />
      </div>

      <div
        className={`dictation ${started ? '' : 'disabled'}`}
        onClick={() => inputRef.current?.focus()}
      >
        <div className="dictation-meta">
          <span>
            Sentence {started ? index + 1 : 0} / {segments.length}
          </span>
          <span className="muted">Type the letters — spaces and punctuation fill in automatically.</span>
        </div>
        <DictationLine state={typing} wrongKey={wrongKey} />
        <input
          ref={inputRef}
          className="capture"
          type="text"
          aria-label="Type what you hear"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          onKeyDown={onKeyDown}
          onChange={onChange}
          disabled={!started}
        />
      </div>

      <div className="controls">
        <button className="btn" onClick={replay} disabled={!started}>
          ↺ Replay <kbd>Enter</kbd>
        </button>
        <button className="btn" onClick={hint} disabled={!started}>
          💡 Hint <kbd>Tab</kbd>
        </button>
        <button className="btn" onClick={skip} disabled={!started}>
          ⏭ Skip <kbd>Shift</kbd>+<kbd>Enter</kbd>
        </button>
        <button className="btn" onClick={cycleSpeed}>
          Speed {rate}×
        </button>
      </div>

      <p className="attribution muted small">
        Video: <a href={meta.pageUrl} target="_blank" rel="noreferrer">{meta.title}</a> by {meta.author},{' '}
        {meta.licenseUrl ? (
          <a href={meta.licenseUrl} target="_blank" rel="noreferrer">
            {meta.license}
          </a>
        ) : (
          meta.license
        )}
        , via Wikimedia Commons.
      </p>
    </div>
  );
}
