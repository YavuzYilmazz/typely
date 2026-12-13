/**
 * Letter-by-letter dictation engine. Only letters and digits must be typed;
 * spaces and punctuation are filled in automatically. Matching ignores case and accents.
 * All functions are pure and return new state objects.
 */

export type CharStatus = 'pending' | 'correct' | 'hinted';

export interface TargetChar {
  char: string;
  typeable: boolean;
  status: CharStatus;
  /** Wrong keystrokes made while this character was the next one to type. */
  errors: number;
}

export interface TypingState {
  chars: TargetChar[];
  /** Index of the next character to type; equals chars.length when complete. */
  cursor: number;
}

export type KeyResult = 'correct' | 'wrong' | 'ignored';

const TYPEABLE = /^[\p{L}\p{N}]$/u;

export function isTypeable(ch: string): boolean {
  return TYPEABLE.test(ch);
}

export function normalizeChar(ch: string): string {
  return ch.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function nextTypeable(chars: TargetChar[], from: number): number {
  let i = from;
  while (i < chars.length && !chars[i].typeable) i++;
  return i;
}

export function createTypingState(text: string): TypingState {
  const chars = Array.from(text).map((char) => ({
    char,
    typeable: isTypeable(char),
    status: 'pending' as CharStatus,
    errors: 0,
  }));
  return { chars, cursor: nextTypeable(chars, 0) };
}

export function isComplete(state: TypingState): boolean {
  return state.cursor >= state.chars.length;
}

export function countTypeable(state: TypingState): number {
  return state.chars.filter((c) => c.typeable).length;
}

export function typeChar(state: TypingState, key: string): { state: TypingState; result: KeyResult } {
  if (isComplete(state) || Array.from(key).length !== 1 || !isTypeable(key)) {
    return { state, result: 'ignored' };
  }

  const target = state.chars[state.cursor];
  const chars = state.chars.slice();

  if (normalizeChar(key) === normalizeChar(target.char)) {
    chars[state.cursor] = { ...target, status: 'correct' };
    return { state: { chars, cursor: nextTypeable(chars, state.cursor + 1) }, result: 'correct' };
  }

  chars[state.cursor] = { ...target, errors: target.errors + 1 };
  return { state: { chars, cursor: state.cursor }, result: 'wrong' };
}

/** Reveals the next character as a hint. */
export function revealNext(state: TypingState): TypingState {
  if (isComplete(state)) return state;
  const chars = state.chars.slice();
  chars[state.cursor] = { ...chars[state.cursor], status: 'hinted' };
  return { chars, cursor: nextTypeable(chars, state.cursor + 1) };
}

/** Reveals every remaining character (used when a sentence is skipped). */
export function revealAll(state: TypingState): TypingState {
  const chars = state.chars.map((c) => (c.typeable && c.status === 'pending' ? { ...c, status: 'hinted' as CharStatus } : c));
  return { chars, cursor: chars.length };
}

/** Lower-cased words that contained a mistake or a revealed character. */
export function missedWords(state: TypingState): string[] {
  const words: string[] = [];
  let current: TargetChar[] = [];

  const flush = () => {
    const missed = current.some((c) => c.typeable && (c.errors > 0 || c.status === 'hinted'));
    if (missed) {
      const word = current
        .map((c) => c.char)
        .join('')
        .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
        .toLowerCase();
      if (word) words.push(word);
    }
    current = [];
  };

  for (const c of state.chars) {
    if (/\s/.test(c.char)) flush();
    else current.push(c);
  }
  flush();
  return words;
}
