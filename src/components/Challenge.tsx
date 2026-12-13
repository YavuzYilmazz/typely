import { useState } from 'react';
import { compareChallenges, displayName, sanitizeName, shareMessage, type Challenge, type Outcome } from '../lib/challenge';
import { formatDuration } from '../lib/format';
import { shareUrl } from '../lib/route';
import { Icon } from './Icon';

/** Shown above the player when the page was opened from a shared result. */
export function ChallengeBanner({ challenge }: { challenge: Challenge }) {
  return (
    <div className="challenge-banner" role="note">
      <span className="challenge-icon">
        <Icon name="flag" size={18} />
      </span>
      <div>
        <strong>{displayName(challenge)}'s score to beat</strong>
        <span className="challenge-stats">
          {challenge.accuracy}% accuracy · {challenge.wpm} WPM · {challenge.completed}/{challenge.total} sentences
        </span>
      </div>
    </div>
  );
}

const HEADLINE: Record<Outcome, (name: string) => string> = {
  win: (name) => `You beat ${name}!`,
  lose: (name) => `${name} wins this round`,
  tie: (name) => `It's a tie with ${name}`,
};

/** Side-by-side comparison on the results screen. */
export function ChallengeComparison({ mine, theirs }: { mine: Challenge; theirs: Challenge }) {
  const result = compareChallenges(mine, theirs);
  const name = displayName(theirs);
  const rows: { label: string; mine: string; theirs: string; outcome: Outcome }[] = [
    { label: 'Accuracy', mine: `${mine.accuracy}%`, theirs: `${theirs.accuracy}%`, outcome: result.accuracy },
    { label: 'Speed', mine: `${mine.wpm} WPM`, theirs: `${theirs.wpm} WPM`, outcome: result.wpm },
    {
      label: 'Sentences',
      mine: `${mine.completed}/${mine.total}`,
      theirs: `${theirs.completed}/${theirs.total}`,
      outcome: result.completed,
    },
    {
      label: 'Time',
      mine: formatDuration(mine.seconds),
      theirs: formatDuration(theirs.seconds),
      outcome: 'tie',
    },
  ];

  return (
    <section className={`panel comparison ${result.overall}`}>
      <h2>{HEADLINE[result.overall](name)}</h2>
      <p className="muted small">Accuracy decides; speed breaks a tie.</p>
      <table>
        <thead>
          <tr>
            <th scope="col" />
            <th scope="col">You</th>
            <th scope="col">{name}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              <td className={row.outcome === 'win' ? 'better' : ''}>{row.mine}</td>
              <td className={row.outcome === 'lose' ? 'better' : ''}>{row.theirs}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

type CopyState = 'idle' | 'copied' | 'failed';

/** Lets the learner share their score as a link to the same video. */
export function SharePanel({ file, title, result }: { file: string; title: string; result: Challenge }) {
  const [name, setName] = useState('');
  const [copy, setCopy] = useState<CopyState>('idle');

  const challenge: Challenge = { ...result, name: sanitizeName(name) };
  const url = shareUrl(window.location.origin, window.location.pathname, file, challenge);
  const message = shareMessage(challenge, title);
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${message} ${url}`);
      setCopy('copied');
    } catch {
      setCopy('failed');
    }
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ title: 'Typely challenge', text: message, url });
    } catch {
      // The user closed the share sheet; nothing to do.
    }
  };

  return (
    <section className="panel share-panel">
      <h2>Challenge a friend</h2>
      <p className="muted">
        Send a link to the same video with your score. Your friend sees it before they start and gets a side-by-side
        comparison at the end. Nothing is stored; the score lives in the link.
      </p>
      <label className="field">
        <span>Your name (optional)</span>
        <input
          type="text"
          maxLength={24}
          placeholder="e.g. Alex"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setCopy('idle');
          }}
        />
      </label>
      <div className="actions">
        {canNativeShare && (
          <button type="button" className="btn btn-primary" onClick={nativeShare}>
            <Icon name="share" /> Share
          </button>
        )}
        <button type="button" className={`btn ${canNativeShare ? '' : 'btn-primary'}`} onClick={copyLink}>
          <Icon name={copy === 'copied' ? 'check' : 'link'} />
          {copy === 'copied' ? 'Link copied' : 'Copy link'}
        </button>
      </div>
      {copy === 'failed' && (
        <div className="share-fallback">
          <p className="muted small">Copying is blocked in this browser. Select and copy the link below:</p>
          <input type="text" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
        </div>
      )}
    </section>
  );
}
