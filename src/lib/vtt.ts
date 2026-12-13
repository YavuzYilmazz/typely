/** A single timed subtitle cue. Times are in seconds. */
export interface Cue {
  start: number;
  end: number;
  text: string;
}

const TIMESTAMP = /^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/;

/** Parses "HH:MM:SS.mmm", "MM:SS.mmm" or the SRT variant with a comma. Returns null when invalid. */
export function parseTimestamp(value: string): number | null {
  const match = TIMESTAMP.exec(value.trim());
  if (!match) return null;
  const hours = match[1] ? Number(match[1]) : 0;
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const millis = Number(match[4].padEnd(3, '0'));
  return hours * 3600 + minutes * 60 + seconds + millis / 1000;
}

/**
 * Parses WebVTT or SRT text into cues sorted by start time.
 * Cue identifiers, NOTE/STYLE blocks and cue settings are ignored.
 */
export function parseVtt(input: string): Cue[] {
  const lines = input.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
  const cues: Cue[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.includes('-->')) continue;

    const [rawStart, rawRest] = line.split('-->');
    const start = parseTimestamp(rawStart);
    const end = parseTimestamp(rawRest.trim().split(/\s+/)[0] ?? '');
    if (start === null || end === null) continue;

    const text: string[] = [];
    while (i + 1 < lines.length && lines[i + 1].trim() !== '') {
      i++;
      text.push(lines[i]);
    }
    cues.push({ start, end, text: text.join('\n') });
  }

  return cues.sort((a, b) => a.start - b.start);
}
