import { describe, expect, it } from 'vitest';
import { summarize, type SegmentResult } from '../../lib/metrics';

const result = (overrides: Partial<SegmentResult> = {}): SegmentResult => ({
  correct: 0,
  wrong: 0,
  hints: 0,
  replays: 0,
  skipped: false,
  typingMs: 0,
  missedWords: [],
  ...overrides,
});

describe('summarize', () => {
  it('computes accuracy, wpm and totals', () => {
    const summary = summarize(
      [
        result({ correct: 45, wrong: 5, hints: 1, replays: 2, typingMs: 30_000, missedWords: ['order'] }),
        result({ correct: 15, wrong: 0, replays: 1, typingMs: 30_000 }),
      ],
      120_000,
    );
    expect(summary.accuracy).toBeCloseTo(60 / 65);
    // 60 correct chars = 12 words in one minute.
    expect(summary.wpm).toBe(12);
    expect(summary.hints).toBe(1);
    expect(summary.replays).toBe(3);
    expect(summary.totalSegments).toBe(2);
    expect(summary.completedSegments).toBe(2);
    expect(summary.totalMs).toBe(120_000);
  });

  it('counts skipped segments', () => {
    const summary = summarize([result({ skipped: true }), result()], 0);
    expect(summary.skippedSegments).toBe(1);
    expect(summary.completedSegments).toBe(1);
  });

  it('returns zero accuracy and wpm when nothing was typed', () => {
    const summary = summarize([result({ skipped: true })], 1000);
    expect(summary.accuracy).toBe(0);
    expect(summary.wpm).toBe(0);
  });

  it('ranks missed words by frequency, then alphabetically, limited to topN', () => {
    const summary = summarize(
      [result({ missedWords: ['beta', 'alpha'] }), result({ missedWords: ['beta', 'gamma'] })],
      0,
      2,
    );
    expect(summary.topMissed).toEqual([
      { word: 'beta', count: 2 },
      { word: 'alpha', count: 1 },
    ]);
  });
});
