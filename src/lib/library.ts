import type { DefaultVideo, Level } from '../data/defaultVideos';

export type LevelFilter = 'all' | Level;

export interface LibraryFilter {
  level: LevelFilter;
  /** Topic name, or null for every topic. */
  topic: string | null;
  query: string;
}

/** Filters the video library by level, topic and search terms (all terms must match title or topic). */
export function filterVideos(videos: DefaultVideo[], { level, topic, query }: LibraryFilter): DefaultVideo[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return videos.filter((v) => {
    if (level !== 'all' && v.level !== level) return false;
    if (topic !== null && v.topic !== topic) return false;
    const haystack = `${v.title} ${v.topic}`.toLowerCase();
    return terms.every((t) => haystack.includes(t));
  });
}

export interface TopicCount {
  topic: string;
  count: number;
}

/** Topics with their video counts, most common first; "General" always goes last. */
export function topicCounts(videos: DefaultVideo[]): TopicCount[] {
  const counts = new Map<string, number>();
  for (const v of videos) counts.set(v.topic, (counts.get(v.topic) ?? 0) + 1);
  return [...counts.entries()]
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => {
      if (a.topic === 'General') return 1;
      if (b.topic === 'General') return -1;
      return b.count - a.count || a.topic.localeCompare(b.topic);
    });
}
