import { describe, expect, it } from 'vitest';
import type { DefaultVideo } from '../../data/defaultVideos';
import { filterVideos, topicCounts, type LibraryFilter } from '../../lib/library';

const videos: DefaultVideo[] = [
  { file: 'a.webm', title: 'Is polar ice melting?', topic: 'Climate', level: 'advanced' },
  { file: 'b.webm', title: 'Astronauts draw blood', topic: 'Space', level: 'beginner' },
  { file: 'c.webm', title: 'Space to Ground', topic: 'Space', level: 'intermediate' },
  { file: 'd.webm', title: 'Misc talk', topic: 'General', level: 'beginner' },
];

const all: LibraryFilter = { level: 'all', topic: null, query: '' };
const files = (list: DefaultVideo[]) => list.map((v) => v.file);

describe('filterVideos', () => {
  it('returns everything with no filters', () => {
    expect(filterVideos(videos, all)).toHaveLength(4);
  });

  it('filters by level', () => {
    expect(files(filterVideos(videos, { ...all, level: 'beginner' }))).toEqual(['b.webm', 'd.webm']);
  });

  it('filters by topic', () => {
    expect(files(filterVideos(videos, { ...all, topic: 'Space' }))).toEqual(['b.webm', 'c.webm']);
  });

  it('matches every search term against title and topic, ignoring case', () => {
    expect(files(filterVideos(videos, { ...all, query: 'SPACE' }))).toEqual(['b.webm', 'c.webm']);
    expect(files(filterVideos(videos, { ...all, query: 'space ground' }))).toEqual(['c.webm']);
  });

  it('combines level, topic and search', () => {
    expect(files(filterVideos(videos, { level: 'beginner', topic: 'Space', query: 'blood' }))).toEqual(['b.webm']);
    expect(filterVideos(videos, { level: 'advanced', topic: 'Space', query: '' })).toEqual([]);
  });
});

describe('topicCounts', () => {
  it('counts topics, most common first, with General last', () => {
    expect(topicCounts(videos)).toEqual([
      { topic: 'Space', count: 2 },
      { topic: 'Climate', count: 1 },
      { topic: 'General', count: 1 },
    ]);
  });

  it('returns an empty list for no videos', () => {
    expect(topicCounts([])).toEqual([]);
  });
});
