import { describe, expect, it } from 'vitest';
import { parseRoute, watchHref } from '../../lib/route';

describe('route', () => {
  it('round-trips a file name through the watch URL', () => {
    const file = "What's Up- October 2025 (JPL).webm";
    expect(parseRoute(watchHref(file))).toEqual({ name: 'watch', file });
  });

  it('falls back to home for empty, unknown or malformed hashes', () => {
    expect(parseRoute('')).toEqual({ name: 'home' });
    expect(parseRoute('#/')).toEqual({ name: 'home' });
    expect(parseRoute('#/watch/%E0%A4%A')).toEqual({ name: 'home' });
  });
});
