import type { TargetChar, TypingState } from '../lib/typing';

interface Props {
  state: TypingState;
  /** Increments on every wrong key so the cursor animation restarts. */
  wrongKey: number;
}

interface Word {
  chars: { char: TargetChar; index: number }[];
}

function splitWords(state: TypingState): Word[] {
  const words: Word[] = [];
  let current: Word = { chars: [] };
  state.chars.forEach((char, index) => {
    if (/\s/.test(char.char)) {
      if (current.chars.length) words.push(current);
      current = { chars: [] };
    } else {
      current.chars.push({ char, index });
    }
  });
  if (current.chars.length) words.push(current);
  return words;
}

export function DictationLine({ state, wrongKey }: Props) {
  return (
    <div className="dictation-line" aria-live="polite">
      {splitWords(state).map((word, w) => (
        <span className="word" key={w}>
          {word.chars.map(({ char, index }) => {
            const isCursor = index === state.cursor;
            if (!char.typeable) {
              return (
                <span key={index} className="ch punct">
                  {char.char}
                </span>
              );
            }
            const classes = ['ch', char.status];
            if (isCursor) classes.push('cursor');
            if (isCursor && wrongKey > 0) classes.push('wrong');
            return (
              <span key={isCursor ? `${index}-${wrongKey}` : index} className={classes.join(' ')}>
                {char.status === 'pending' ? ' ' : char.char}
              </span>
            );
          })}
        </span>
      ))}
    </div>
  );
}
