import type { VideoMeta } from '../lib/commons';
import { formatDuration, formatPercent } from '../lib/format';
import type { SessionSummary } from '../lib/metrics';

interface Props {
  summary: SessionSummary;
  meta: VideoMeta;
  onRestart: () => void;
}

export function Results({ summary, meta, onRestart }: Props) {
  const tiles = [
    { label: 'Accuracy', value: formatPercent(summary.accuracy) },
    { label: 'Speed', value: `${summary.wpm} WPM` },
    { label: 'Sentences', value: `${summary.completedSegments} / ${summary.totalSegments}` },
    { label: 'Time', value: formatDuration(summary.totalMs / 1000) },
  ];
  const secondary = [
    { label: 'Hints used', value: summary.hints },
    { label: 'Replays', value: summary.replays },
    { label: 'Skipped', value: summary.skippedSegments },
  ];

  return (
    <div className="results">
      <p className="eyebrow">Finished</p>
      <h1>{meta.title}</h1>

      <div className="tiles">
        {tiles.map((tile) => (
          <div className="tile" key={tile.label}>
            <span className="tile-label">{tile.label}</span>
            <span className="tile-value">{tile.value}</span>
          </div>
        ))}
      </div>

      <div className="secondary-stats">
        {secondary.map((stat) => (
          <span key={stat.label}>
            {stat.label}: <strong>{stat.value}</strong>
          </span>
        ))}
      </div>

      <section className="card-section">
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

      <div className="controls">
        <button className="btn btn-primary" onClick={onRestart}>
          Practice again
        </button>
        <a className="btn" href="#/">
          Choose another video
        </a>
      </div>
    </div>
  );
}
