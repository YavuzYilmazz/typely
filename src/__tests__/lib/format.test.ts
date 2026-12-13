import { describe, expect, it } from 'vitest';
import { formatDuration, formatPercent } from '../../lib/format';

describe('formatDuration', () => {
  it('formats minutes and seconds', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(78.4)).toBe('1:18');
  });

  it('formats hours when needed', () => {
    expect(formatDuration(3725)).toBe('1:02:05');
  });

  it('clamps negative values to zero', () => {
    expect(formatDuration(-5)).toBe('0:00');
  });
});

describe('formatPercent', () => {
  it('rounds to a whole percentage', () => {
    expect(formatPercent(0.934)).toBe('93%');
    expect(formatPercent(1)).toBe('100%');
  });
});
