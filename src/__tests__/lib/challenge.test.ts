import { describe, expect, it } from 'vitest';
import {
  challengeFromSummary,
  compareChallenges,
  decodeChallenge,
  displayName,
  encodeChallenge,
  sanitizeName,
  shareMessage,
  type Challenge,
} from '../../lib/challenge';
import type { SessionSummary } from '../../lib/metrics';

const summary = (overrides: Partial<SessionSummary> = {}): SessionSummary => ({
  totalSegments: 20,
  completedSegments: 18,
  skippedSegments: 2,
  keystrokes: 500,
  accuracy: 0.9234,
  wpm: 34,
  hints: 1,
  replays: 3,
  totalMs: 210_400,
  topMissed: [],
  ...overrides,
});

const challenge = (overrides: Partial<Challenge> = {}): Challenge => ({
  name: 'Ali',
  accuracy: 92,
  wpm: 34,
  completed: 18,
  total: 23,
  seconds: 210,
  ...overrides,
});

describe('challengeFromSummary', () => {
  it('rounds values and uses the video sentence count as total', () => {
    expect(challengeFromSummary(summary(), 23, '  Ali  ')).toEqual(challenge());
  });

  it('clamps out-of-range values', () => {
    const c = challengeFromSummary(summary({ accuracy: 1.5, wpm: 5000, totalMs: Number.NaN }), 23, '');
    expect(c.accuracy).toBe(100);
    expect(c.wpm).toBe(999);
    expect(c.seconds).toBe(0);
  });
});

describe('encode / decode', () => {
  it('round-trips through URL parameters', () => {
    const original = challenge({ name: 'Ayşe Nur' });
    expect(decodeChallenge(new URLSearchParams(encodeChallenge(original)))).toEqual(original);
  });

  it('omits the name parameter when empty', () => {
    const encoded = encodeChallenge(challenge({ name: '' }));
    expect(encoded).not.toContain('n=');
    expect(decodeChallenge(new URLSearchParams(encoded))?.name).toBe('');
  });

  it('rejects missing, non-numeric or out-of-range values', () => {
    expect(decodeChallenge(new URLSearchParams('a=92&w=34'))).toBeNull();
    expect(decodeChallenge(new URLSearchParams('a=abc&w=34&c=1&t=2&s=3'))).toBeNull();
    expect(decodeChallenge(new URLSearchParams('a=101&w=34&c=1&t=2&s=3'))).toBeNull();
    expect(decodeChallenge(new URLSearchParams('a=-5&w=34&c=1&t=2&s=3'))).toBeNull();
    expect(decodeChallenge(new URLSearchParams('a=90&w=34&c=5&t=2&s=3'))).toBeNull();
  });

  it('sanitizes a hand-edited name', () => {
    const decoded = decodeChallenge(new URLSearchParams('a=90&w=30&c=1&t=2&s=3&n=%3Cb%3EBob%3C%2Fb%3E'));
    expect(decoded?.name).toBe('bBob/b');
  });
});

describe('sanitizeName', () => {
  it('strips control characters and angle brackets, collapses spaces and limits length', () => {
    expect(sanitizeName('  A\u0007l<i>  ')).toBe('Ali');
    expect(sanitizeName('x'.repeat(40))).toHaveLength(24);
  });
});

describe('compareChallenges', () => {
  it('decides by accuracy first', () => {
    expect(compareChallenges(challenge({ accuracy: 95, wpm: 10 }), challenge()).overall).toBe('win');
    expect(compareChallenges(challenge({ accuracy: 80, wpm: 90 }), challenge()).overall).toBe('lose');
  });

  it('breaks accuracy ties with speed', () => {
    expect(compareChallenges(challenge({ wpm: 40 }), challenge()).overall).toBe('win');
    expect(compareChallenges(challenge(), challenge()).overall).toBe('tie');
  });

  it('reports each metric separately', () => {
    const result = compareChallenges(challenge({ accuracy: 95, wpm: 30, completed: 18 }), challenge());
    expect(result).toEqual({ accuracy: 'win', wpm: 'lose', completed: 'tie', overall: 'win' });
  });
});

describe('display helpers', () => {
  it('falls back to a generic name', () => {
    expect(displayName(challenge({ name: '' }))).toBe('Your friend');
    expect(displayName(challenge())).toBe('Ali');
  });

  it('builds a share message with the score and title', () => {
    expect(shareMessage(challenge(), 'Is polar ice melting?')).toBe(
      'I scored 92% at 34 WPM on "Is polar ice melting?" on Typely. Can you beat me?',
    );
  });
});
