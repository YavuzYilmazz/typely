import type { VideoMeta } from '../lib/commons';
import { formatDuration, formatPercent } from '../lib/format';
import type { SessionSummary } from '../lib/metrics';
import { Icon, type IconName } from './Icon';

interface Props {
  summary: SessionSummary;
  meta: VideoMeta;
  onRestart: () => void;
}

function verdict(accuracy: number): string {
  if (accuracy >= 0.95) return 'Excellent listening!';
  if (accuracy >= 0.85) return 'Great job!';
  if (accuracy >= 0.7) return 'Good progress.';
  return 'Keep practicing — it gets easier.';
}

export function Results({ summary, meta, onRestart }: Props) {
  const tiles: { icon: IconName; label: string; value: string }[] = [
    { icon: 'target', label: 'Accuracy', value: formatPercent(summary.accuracy) },
    { icon: 'zap', label: 'Speed', value: `${summary.wpm} WPM` },
    { icon: 'check', label: 'Sentences', value: `${summary.completedSegments}/${summary.totalSegments}` },
    { icon: 'clock', label: 'Time', value: formatDuration(summary.totalMs / 1000) },
  ];

  return (
    <div className="results">
      <a href="#/" className="back">
        <Icon name="back" size={16} /> All videos
      </a>
      <header className="results-head">
        <span className="pill">Finished</span>
        <h1>{verdict(summary.accuracy)}</h1>
        <p className="muted">{meta.title}</p>
      </header>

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
