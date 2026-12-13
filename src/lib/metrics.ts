export interface SegmentResult {
  correct: number;
  wrong: number;
  hints: number;
  replays: number;
  skipped: boolean;
  /** The session ended while this segment was in progress: keystrokes count, the sentence does not. */
  partial?: boolean;
  /** Time from the first keystroke to the end of the segment, in milliseconds. */
  typingMs: number;
  missedWords: string[];
}

export interface MissedWord {
  word: string;
  count: number;
}

export interface SessionSummary {
  /** Segments the learner reached, including a partial last one. */
  totalSegments: number;
  completedSegments: number;
  skippedSegments: number;
  /** All letter keystrokes (correct + wrong). Zero means nothing was typed. */
  keystrokes: number;
  /** Correct keystrokes / all letter keystrokes, between 0 and 1. */
  accuracy: number;
  /** Correctly typed characters / 5 per minute of active typing. */
  wpm: number;
  hints: number;
  replays: number;
  totalMs: number;
  topMissed: MissedWord[];
}

export function summarize(results: SegmentResult[], totalMs: number, topN = 10): SessionSummary {
  let correct = 0;
  let wrong = 0;
  let hints = 0;
  let replays = 0;
  let typingMs = 0;
  let skipped = 0;
  let partial = 0;
  const missed = new Map<string, number>();

  for (const r of results) {
    correct += r.correct;
    wrong += r.wrong;
    hints += r.hints;
    replays += r.replays;
    typingMs += r.typingMs;
    if (r.skipped) skipped++;
    else if (r.partial) partial++;
    for (const word of r.missedWords) missed.set(word, (missed.get(word) ?? 0) + 1);
  }

  const keystrokes = correct + wrong;
  const topMissed = [...missed.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, topN);

  return {
    totalSegments: results.length,
    completedSegments: results.length - skipped - partial,
    skippedSegments: skipped,
    keystrokes,
    accuracy: keystrokes > 0 ? correct / keystrokes : 0,
    wpm: typingMs > 0 ? Math.round(correct / 5 / (typingMs / 60_000)) : 0,
    hints,
    replays,
    totalMs,
    topMissed,
  };
}
