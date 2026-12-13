import { describe, expect, it } from 'vitest';
import type { Challenge } from '../../lib/challenge';
import { parseRoute, shareUrl, watchHref } from '../../lib/route';

const challenge: Challenge = { name: 'Ali', accuracy: 92, wpm: 34, completed: 18, total: 23, seconds: 210 };

describe('route', () => {
  it('round-trips a file name through the watch URL', () => {
    const file = "What's Up- October 2025 (JPL).webm";
    expect(parseRoute(watchHref(file))).toEqual({ name: 'watch', file, challenge: null });
  });

  it('round-trips a file name containing a question mark', () => {
    const file = 'Is Polar Ice Melting?.webm';
    expect(parseRoute(watchHref(file))).toEqual({ name: 'watch', file, challenge: null });
  });

  it('round-trips a challenge in the watch URL', () => {
    const file = 'Is Polar Ice Melting.webm';
    expect(parseRoute(watchHref(file, challenge))).toEqual({ name: 'watch', file, challenge });
  });

  it('ignores an invalid challenge but still opens the video', () => {
    expect(parseRoute('#/watch/Foo.webm?a=999')).toEqual({ name: 'watch', file: 'Foo.webm', challenge: null });
  });

  it('falls back to home for empty, unknown or malformed hashes', () => {
    expect(parseRoute('')).toEqual({ name: 'home' });
    expect(parseRoute('#/')).toEqual({ name: 'home' });
    expect(parseRoute('#/watch/%E0%A4%A')).toEqual({ name: 'home' });
  });

  it('builds an absolute share URL', () => {
    expect(shareUrl('https://example.github.io', '/typely/', 'Foo.webm', challenge)).toBe(
      'https://example.github.io/typely/#/watch/Foo.webm?a=92&w=34&c=18&t=23&s=210&n=Ali',
    );
  });
});
