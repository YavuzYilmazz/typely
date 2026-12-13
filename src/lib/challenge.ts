import type { SessionSummary } from './metrics';

/**
 * A shared result, carried entirely in the link (no server, nothing stored).
 * Values are rounded and clamped; links can be edited by hand, so this is for
 * friendly comparison only, not a trusted leaderboard.
 */
export interface Challenge {
  /** Optional display name, max 24 characters. */
  name: string;
  /** Accuracy in whole percent, 0–100. */
  accuracy: number;
  wpm: number;
  /** Sentences completed. */
  completed: number;
  /** Sentences in the video. */
  total: number;
  /** Session duration in seconds. */
  seconds: number;
}

const MAX_NAME = 24;

export function sanitizeName(name: string): string {
  return name
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME);
}

const clampInt = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(Number.isFinite(value) ? value : 0)));

export function challengeFromSummary(summary: SessionSummary, totalSentences: number, name: string): Challenge {
  return {
    name: sanitizeName(name),
    accuracy: clampInt(summary.accuracy * 100, 0, 100),
    wpm: clampInt(summary.wpm, 0, 999),
    completed: clampInt(summary.completedSegments, 0, 9999),
    total: clampInt(totalSentences, 0, 9999),
    seconds: clampInt(summary.totalMs / 1000, 0, 99_999),
  };
}

/** Compact query string, e.g. "a=92&w=34&c=18&t=23&s=210&n=Ali". */
export function encodeChallenge(challenge: Challenge): string {
  const params = new URLSearchParams({
    a: String(challenge.accuracy),
    w: String(challenge.wpm),
    c: String(challenge.completed),
    t: String(challenge.total),
    s: String(challenge.seconds),
  });
  if (challenge.name) params.set('n', challenge.name);
  return params.toString();
}

/** Reads a challenge from link parameters; returns null when required values are missing or invalid. */
export function decodeChallenge(params: URLSearchParams): Challenge | null {
  const read = (key: string, max: number): number | null => {
    const raw = params.get(key);
    if (raw === null || !/^\d{1,6}$/.test(raw)) return null;
    const value = Number(raw);
    return value <= max ? value : null;
  };
  const accuracy = read('a', 100);
  const wpm = read('w', 999);
  const completed = read('c', 9999);
  const total = read('t', 9999);
  const seconds = read('s', 99_999);
  if (accuracy === null || wpm === null || completed === null || total === null || seconds === null) return null;
  if (completed > total) return null;
  return { name: sanitizeName(params.get('n') ?? ''), accuracy, wpm, completed, total, seconds };
}

export type Outcome = 'win' | 'lose' | 'tie';

export interface Comparison {
  accuracy: Outcome;
  wpm: Outcome;
  completed: Outcome;
  /** Accuracy decides; speed breaks ties. */
  overall: Outcome;
}

const outcome = (mine: number, theirs: number): Outcome => (mine > theirs ? 'win' : mine < theirs ? 'lose' : 'tie');

export function compareChallenges(mine: Challenge, theirs: Challenge): Comparison {
  const accuracy = outcome(mine.accuracy, theirs.accuracy);
  const wpm = outcome(mine.wpm, theirs.wpm);
  return {
    accuracy,
    wpm,
    completed: outcome(mine.completed, theirs.completed),
    overall: accuracy !== 'tie' ? accuracy : wpm,
  };
}

export function displayName(challenge: Challenge): string {
  return challenge.name || 'Your friend';
}

export function shareMessage(challenge: Challenge, videoTitle: string): string {
  return `I scored ${challenge.accuracy}% at ${challenge.wpm} WPM on "${videoTitle}" on Typely. Can you beat me?`;
}
