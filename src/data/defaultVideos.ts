import { LIBRARY_VIDEOS } from './libraryVideos';

export type Level = 'beginner' | 'intermediate' | 'advanced';

export interface DefaultVideo {
  /** Exact Wikimedia Commons file name. Metadata and subtitles are fetched live. */
  file: string;
  title: string;
  topic: string;
  level: Level;
}

/**
 * Hand-picked Commons videos with human-written, punctuated English subtitles.
 * Levels are based on speaking speed (words per minute) and vocabulary.
 * Only references are kept here; no media or subtitle text is bundled.
 */
export const CURATED_VIDEOS: DefaultVideo[] = [
  {
    file: 'Space Station Astronauts Collect Blood Samples for Science (jsc2025m000037).webm',
    title: 'Astronauts draw their own blood',
    topic: 'Space',
    level: 'beginner',
  },
  {
    file: 'Space to Ground- A Crew of Ten- 04-09-2021.webm',
    title: 'Space to Ground: A crew of ten',
    topic: 'Space',
    level: 'beginner',
  },
  {
    file: 'Space to Ground- That’s no Moon!- 11-17-2016.webm',
    title: "Space to Ground: That's no moon!",
    topic: 'Space',
    level: 'beginner',
  },
  {
    file: 'The Speaker Explains - Keeping Order in the House of Commons.webm',
    title: 'How the Speaker keeps order',
    topic: 'Politics',
    level: 'intermediate',
  },
  {
    file: 'Tour of the EMS 05 - Visible Light Waves.webm',
    title: 'Visible light waves',
    topic: 'Science',
    level: 'intermediate',
  },
  {
    file: 'Wikipedia video tutorial-2-Reliability-en.ogv',
    title: 'Can you trust Wikipedia?',
    topic: 'Technology',
    level: 'intermediate',
  },
  {
    file: "What's Up- October 2025 Skywatching Tips from NASA (JPL-20250930-WHATSUf-0001-Whats Up October 2025cc).webm",
    title: 'Skywatching tips: October 2025',
    topic: 'Space',
    level: 'intermediate',
  },
  {
    file: 'The Gladiator Diet How Vegetarian Athletes Stack Up.webm',
    title: 'The gladiator diet',
    topic: 'Health',
    level: 'intermediate',
  },
  {
    file: 'Is Polar Ice Melting.webm',
    title: 'Is polar ice melting?',
    topic: 'Climate',
    level: 'advanced',
  },
  {
    file: 'Why is Sea Level Rising.webm',
    title: 'Why is sea level rising?',
    topic: 'Climate',
    level: 'advanced',
  },
  {
    file: 'NASA Minute May 1, 2026.webm',
    title: 'NASA Minute: May 1, 2026',
    topic: 'Space',
    level: 'advanced',
  },
  {
    file: 'Why Untitled Goose Game Became a Symbol of Resistance.webm',
    title: 'A goose game becomes a protest symbol',
    topic: 'Culture',
    level: 'advanced',
  },
];

/** Curated videos first, then the generated library (duplicates removed). */
export const DEFAULT_VIDEOS: DefaultVideo[] = [
  ...CURATED_VIDEOS,
  ...LIBRARY_VIDEOS.filter((v) => !CURATED_VIDEOS.some((c) => c.file === v.file)),
];

export const LEVELS: { id: Level; label: string; hint: string }[] = [
  { id: 'beginner', label: 'Beginner', hint: 'Slower, clear narration' },
  { id: 'intermediate', label: 'Intermediate', hint: 'Natural pace, everyday topics' },
  { id: 'advanced', label: 'Advanced', hint: 'Fast speech, richer vocabulary' },
];
