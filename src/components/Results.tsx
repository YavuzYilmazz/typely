import type { VideoMeta } from '../lib/commons';
import { formatDuration, formatPercent } from '../lib/format';
import type { SessionSummary } from '../lib/metrics';
import { challengeFromSummary, type Challenge } from '../lib/challenge';
import { ChallengeComparison, SharePanel } from './Challenge';
import { Icon, type IconName } from './Icon';

interface Props {
  summary: SessionSummary;
  meta: VideoMeta;
  /** Number of sentences in the whole video. */
  videoSegments: number;
  /** The learner pressed Finish before the end of the video. */
  endedEarly: boolean;
  /** Score from the shared link this session was started from, if any. */
  challenge: Challenge | null;
  onRestart: () => void;
}

function verdict(summary: SessionSummary): string {
  if (summary.keystrokes === 0) return 'No answers yet';
  if (summary.accuracy >= 0.95) return 'Excellent listening!';
  if (summary.accuracy >= 0.85) return 'Great job!';
  if (summary.accuracy >= 0.7) return 'Good progress.';
  return 'Keep practicing — it gets easier.';
}

export function Results({ summary, meta, videoSegments, endedEarly, challenge, onRestart }: Props) {
  const typedAnything = summary.keystrokes > 0;
  const mine = challengeFromSummary(summary, videoSegments, '');
  const tiles: { icon: IconName; label: string; value: string }[] = [
    { icon: 'target', label: 'Accuracy', value: typedAnything ? formatPercent(summary.accuracy) : '—' },
    { icon: 'zap', label: 'Speed', value: typedAnything ? `${summary.wpm} WPM` : '—' },
    { icon: 'check', label: 'Sentences', value: `${summary.completedSegments}/${videoSegments}` },
    { icon: 'clock', label: 'Time', value: formatDuration(summary.totalMs / 1000) },
  ];

  return (
    <div className="results">
      <a href="#/" className="back">
        <Icon name="back" size={16} /> All videos
      </a>
      <header className="results-head">
        <span className="pill">{endedEarly ? 'Ended early' : 'Finished'}</span>
        <h1>{verdict(summary)}</h1>
        <p className="muted">{meta.title}</p>
        {endedEarly && (
          <p className="ended-note">
            <Icon name="flag" size={15} />
            You stopped at sentence {Math.max(1, summary.totalSegments)} of {videoSegments}. These results cover the
            sentences you attempted.
          </p>
        )}
      </header>

      {challenge && typedAnything && <ChallengeComparison mine={mine} theirs={challenge} />}

      <div className="tiles">
        {tiles.map((tile) => (
          <div className="tile" key={tile.label}>
            <span className="tile-label">
              <Icon name={tile.icon} size={15} />
              {tile.label}
            </span>
            <span className="tile-value">{tile.value}</span>
          </div>
        ))}
      </div>

      <div className="secondary-stats">
        <span>
          Hints <strong>{summary.hints}</strong>
        </span>
        <span>
          Replays <strong>{summary.replays}</strong>
        </span>
        <span>
          Skipped <strong>{summary.skippedSegments}</strong>
        </span>
      </div>

      <div className="results-grid">
      <section className="panel">
        <h2>Words to review</h2>
        {summary.topMissed.length === 0 ? (
          <p className="muted">No mistakes. Perfect run!</p>
        ) : (
          <ul className="missed">
            {summary.topMissed.map((item) => (
              <li key={item.word}>
                {item.word}
                {item.count > 1 && <span className="count">×{item.count}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {typedAnything && <SharePanel file={meta.file} title={meta.title} result={mine} />}
      </div>

      <div className="actions">
        <button className="btn btn-primary" onClick={onRestart}>
          <Icon name="refresh" /> Practice again
        </button>
        <a className="btn" href="#/">
          Choose another video
        </a>
      </div>
    </div>
  );
}
