const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

export function decodeEntities(value: string): string {
  return value.replace(/&(?:amp|lt|gt|quot|#39|apos|nbsp);/g, (entity) => ENTITIES[entity] ?? entity);
}

/** Upper-case speaker labels such as "NARRATOR:" or ">> DAN:" at the start of a line. */
const SPEAKER_LABEL = /^\s*[A-Z][A-Z0-9.' -]{0,30}:\s+/;
const HAS_WORD_CHAR = /[\p{L}\p{N}]/u;

function isMostlyUpperCase(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  // Short cues such as "NASA." are usually acronyms, not shouted captions.
  if (letters.length < 10) return false;
  const upper = letters.filter((ch) => ch !== ch.toLowerCase()).length;
  return upper / letters.length >= 0.8;
}

export function toSentenceCase(text: string): string {
  return text
    .toLowerCase()
    .replace(/(^|[.!?]["'”’]?\s+)(["'“‘]?)(\p{L})/gu, (_m, lead: string, quote: string, ch: string) => lead + quote + ch.toUpperCase())
    .replace(/\bi\b/g, 'I');
}

/**
 * Turns a raw subtitle cue into plain spoken text: strips markup, sound descriptions
 * ("[music]", "(laughs)"), speaker labels and dashes, and normalises ALL-CAPS captions.
 * Returns an empty string when nothing speakable is left.
 */
export function cleanCueText(raw: string): string {
  const withoutMarkup = decodeEntities(raw.replace(/<[^>]*>/g, ''))
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[♪♫]/g, ' ');

  const text = withoutMarkup
    .split('\n')
    .map((line) =>
      line
        .replace(/^\s*>>\s*/, '')
        .replace(SPEAKER_LABEL, '')
        .replace(/^\s*[-–—]\s+/, ''),
    )
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!HAS_WORD_CHAR.test(text)) return '';
  return isMostlyUpperCase(text) ? toSentenceCase(text) : text;
}
