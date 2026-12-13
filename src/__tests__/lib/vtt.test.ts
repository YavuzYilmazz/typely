import { describe, expect, it } from 'vitest';
import { parseTimestamp, parseVtt } from '../../lib/vtt';

describe('parseTimestamp', () => {
  it('parses hours, minutes, seconds and milliseconds', () => {
    expect(parseTimestamp('01:02:03.456')).toBeCloseTo(3723.456);
  });

  it('parses timestamps without hours', () => {
    expect(parseTimestamp('02:03.5')).toBeCloseTo(123.5);
  });

  it('accepts the SRT comma separator', () => {
    expect(parseTimestamp('00:00:05,489')).toBeCloseTo(5.489);
  });

  it('returns null for invalid input', () => {
    expect(parseTimestamp('nope')).toBeNull();
    expect(parseTimestamp('00:00:05')).toBeNull();
  });
});

describe('parseVtt', () => {
  it('parses WebVTT cues with identifiers and multi-line text', () => {
    const vtt = `WEBVTT

1
00:00:05.489 --> 00:00:06.201
Hello there.

2
00:00:07.000 --> 00:00:09.500
Two lines
of text.
`;
    expect(parseVtt(vtt)).toEqual([
      { start: 5.489, end: 6.201, text: 'Hello there.' },
      { start: 7, end: 9.5, text: 'Two lines\nof text.' },
    ]);
  });

  it('parses SRT with CRLF line endings and a BOM', () => {
    const srt = '﻿1\r\n00:00:01,000 --> 00:00:02,000\r\nFirst\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\nSecond\r\n';
    expect(parseVtt(srt).map((c) => c.text)).toEqual(['First', 'Second']);
  });

  it('ignores cue settings after the end timestamp', () => {
    const vtt = 'WEBVTT\n\n00:01.000 --> 00:02.000 align:start position:10%\nText';
    expect(parseVtt(vtt)).toEqual([{ start: 1, end: 2, text: 'Text' }]);
  });

  it('skips NOTE blocks and malformed timings', () => {
    const vtt = 'WEBVTT\n\nNOTE a comment\n\nbad --> worse\nNope\n\n00:01.000 --> 00:02.000\nKept';
    expect(parseVtt(vtt).map((c) => c.text)).toEqual(['Kept']);
  });

  it('sorts cues by start time', () => {
    const vtt = 'WEBVTT\n\n00:05.000 --> 00:06.000\nB\n\n00:01.000 --> 00:02.000\nA';
    expect(parseVtt(vtt).map((c) => c.text)).toEqual(['A', 'B']);
  });
});
