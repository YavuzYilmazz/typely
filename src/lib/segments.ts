import { cleanCueText } from './cleanCue';
import type { Cue } from './vtt';

/** Cues shorter than this many words get merged into the following cue. */
const MIN_WORDS = 3;
const MAX_MERGED_WORDS = 18;
/** Maximum silence (seconds) between two cues that may still be merged. */
const MAX_MERGE_GAP = 0.5;

export function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/**
 * Converts raw subtitle cues into dictation segments: cleans the text, drops cues
 * without speech and merges very short fragments into the next cue.
 */
export function buildSegments(cues: Cue[]): Cue[] {
  const cleaned = cues
    .map((cue) => ({ ...cue, text: cleanCueText(cue.text) }))
    .filter((cue) => cue.text !== '' && cue.end > cue.start);

  const segments: Cue[] = [];
  for (const cue of cleaned) {
    const prev = segments[segments.length - 1];
    const canMerge =
      prev !== undefined &&
      wordCount(prev.text) < MIN_WORDS &&
      cue.start - prev.end <= MAX_MERGE_GAP &&
      wordCount(prev.text) + wordCount(cue.text) <= MAX_MERGED_WORDS;

    if (canMerge) {
      segments[segments.length - 1] = {
        start: prev.start,
        end: Math.max(prev.end, cue.end),
        text: `${prev.text} ${cue.text}`,
      };
    } else {
      segments.push(cue);
    }
  }
  return segments;
}
