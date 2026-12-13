import { describe, expect, it } from 'vitest';
import { buildSegments, wordCount } from '../../lib/segments';

describe('wordCount', () => {
  it('counts whitespace-separated words', () => {
    expect(wordCount('  one two\nthree ')).toBe(3);
    expect(wordCount('')).toBe(0);
  });
});

describe('buildSegments', () => {
  it('drops cues without speech and cleans the rest', () => {
    const segments = buildSegments([
      { start: 0, end: 1, text: '[music]' },
      { start: 1, end: 3, text: '<i>Hello there, my friend.</i>' },
    ]);
    expect(segments).toEqual([{ start: 1, end: 3, text: 'Hello there, my friend.' }]);
  });

  it('merges a very short cue into the following cue when they are close', () => {
    const segments = buildSegments([
      { start: 0, end: 1, text: 'NASA.' },
      { start: 1.2, end: 3, text: 'We asked a scientist.' },
    ]);
    expect(segments).toEqual([{ start: 0, end: 3, text: 'NASA. We asked a scientist.' }]);
  });

  it('does not merge across a long pause', () => {
    const segments = buildSegments([
      { start: 0, end: 1, text: 'Order.' },
      { start: 5, end: 7, text: 'The House will come to order.' },
    ]);
    expect(segments).toHaveLength(2);
  });

  it('does not merge when the result would be too long', () => {
    const long = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen';
    const segments = buildSegments([
      { start: 0, end: 1, text: 'Well, yes.' },
      { start: 1.1, end: 6, text: long },
    ]);
    expect(segments).toHaveLength(2);
  });

  it('drops cues with non-positive duration', () => {
    expect(buildSegments([{ start: 2, end: 2, text: 'Hello world again.' }])).toEqual([]);
  });
});
