import type { DefaultVideo, Level } from '../data/defaultVideos';

export type LevelFilter = 'all' | Level;

/** Filters the video library by level and by search terms (all terms must match title or topic). */
export function filterVideos(videos: DefaultVideo[], level: LevelFilter, query: string): DefaultVideo[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return videos.filter((v) => {
    if (level !== 'all' && v.level !== level) return false;
    const haystack = `${v.title} ${v.topic}`.toLowerCase();
    return terms.every((t) => haystack.includes(t));
  });
}
