import { describe, expect, it } from 'vitest';
import {
  countTypeable,
  createTypingState,
  isComplete,
  missedWords,
  normalizeChar,
  revealAll,
  revealNext,
  typeChar,
  type TypingState,
} from '../../lib/typing';

function typeAll(state: TypingState, keys: string): TypingState {
  return Array.from(keys).reduce((s, key) => typeChar(s, key).state, state);
}

describe('createTypingState', () => {
  it('places the cursor on the first letter, skipping leading punctuation', () => {
    const state = createTypingState('"Hi!"');
    expect(state.cursor).toBe(1);
    expect(countTypeable(state)).toBe(2);
  });

  it('is complete immediately when there is nothing to type', () => {
    expect(isComplete(createTypingState('...'))).toBe(true);
  });
});

describe('typeChar', () => {
  it('advances on a correct key, ignoring case and skipping spaces and punctuation', () => {
    let state = createTypingState("It's ok.");
    state = typeAll(state, 'itsok');
    expect(isComplete(state)).toBe(true);
    expect(state.chars.filter((c) => c.typeable).every((c) => c.status === 'correct')).toBe(true);
  });

  it('matches accented letters without the accent', () => {
    expect(normalizeChar('É')).toBe('e');
    const state = typeAll(createTypingState('Café'), 'cafe');
    expect(isComplete(state)).toBe(true);
  });

  it('does not advance on a wrong key and counts the error', () => {
    const start = createTypingState('Hi');
    const { state, result } = typeChar(start, 'x');
    expect(result).toBe('wrong');
    expect(state.cursor).toBe(0);
    expect(state.chars[0].errors).toBe(1);
  });

  it('ignores spaces, punctuation and multi-character keys', () => {
    const start = createTypingState('Hi');
    expect(typeChar(start, ' ').result).toBe('ignored');
    expect(typeChar(start, ',').result).toBe('ignored');
    expect(typeChar(start, 'Enter').result).toBe('ignored');
  });

  it('ignores keys once complete', () => {
    const done = typeAll(createTypingState('a'), 'a');
    expect(typeChar(done, 'b').result).toBe('ignored');
  });

  it('does not mutate the previous state', () => {
    const start = createTypingState('Hi');
    typeChar(start, 'h');
    expect(start.chars[0].status).toBe('pending');
  });
});

describe('hints and skipping', () => {
  it('revealNext marks the next letter as hinted and advances', () => {
    const state = revealNext(createTypingState('Hi there'));
    expect(state.chars[0].status).toBe('hinted');
    expect(state.cursor).toBe(1);
  });

  it('revealAll marks every pending letter as hinted and completes the line', () => {
    const state = revealAll(typeAll(createTypingState('Hi there'), 'hi'));
    expect(isComplete(state)).toBe(true);
    expect(state.chars[0].status).toBe('correct');
    expect(state.chars[3].status).toBe('hinted');
  });
});

describe('missedWords', () => {
  it('lists words with mistakes or hints, lower-cased and without punctuation', () => {
    let state = createTypingState('Order, please. Now!');
    state = typeAll(state, 'order');
    state = typeChar(state, 'x').state; // mistake on "please"
    state = typeAll(state, 'please');
    state = revealAll(state); // "now" revealed
    expect(missedWords(state)).toEqual(['please', 'now']);
  });

  it('returns nothing for a perfect line', () => {
    expect(missedWords(typeAll(createTypingState('All good.'), 'allgood'))).toEqual([]);
  });
});
