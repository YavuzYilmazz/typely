import { describe, expect, it } from 'vitest';
import { cleanCueText, decodeEntities, toSentenceCase } from '../../lib/cleanCue';

describe('cleanCueText', () => {
  it('removes sound descriptions in brackets and parentheses', () => {
    expect(cleanCueText('[Energetic music] What is up? (laughs)')).toBe('What is up?');
  });

  it('returns an empty string when only non-speech remains', () => {
    expect(cleanCueText('( crow cawing )')).toBe('');
    expect(cleanCueText('♪ ♪')).toBe('');
  });

  it('strips markup tags and decodes entities', () => {
    expect(cleanCueText('<i>Rock &amp; roll</i> <v Dan>forever</v>')).toBe('Rock & roll forever');
  });

  it('removes upper-case speaker labels, >> markers and leading dashes', () => {
    expect(cleanCueText('NARRATOR: The year was 1972.')).toBe('The year was 1972.');
    expect(cleanCueText('>> Welcome back.')).toBe('Welcome back.');
    expect(cleanCueText('- Hi.\n- Hello.')).toBe('Hi. Hello.');
  });

  it('keeps mixed-case text with colons intact', () => {
    expect(cleanCueText("Here's what: we won.")).toBe("Here's what: we won.");
  });

  it('joins multi-line cues and collapses whitespace', () => {
    expect(cleanCueText('Two   lines\nof text.')).toBe('Two lines of text.');
  });

  it('converts ALL-CAPS captions to sentence case', () => {
    expect(cleanCueText("WELCOME TO SPACE TO GROUND, I'M DAN. THAT'S NO MOON!")).toBe(
      "Welcome to space to ground, I'm dan. That's no moon!",
    );
  });

  it('treats captions that are mostly upper-case as ALL-CAPS', () => {
    expect(cleanCueText('ON MONDAY, APRIL 5th, NASA ASTRONAUTS WENT OUT.')).toBe(
      'On monday, april 5th, nasa astronauts went out.',
    );
  });
});

describe('toSentenceCase', () => {
  it('capitalises sentence starts after quotes and the pronoun I', () => {
    expect(toSentenceCase('"HOUSTON, STATION." AND I SAID HI')).toBe('"Houston, station." And I said hi');
  });
});

describe('decodeEntities', () => {
  it('leaves unknown entities untouched', () => {
    expect(decodeEntities('&copy; &amp;')).toBe('&copy; &');
  });
});
