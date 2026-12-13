import { describe, expect, it } from 'vitest';
import type { DefaultVideo } from '../../data/defaultVideos';
import { filterVideos } from '../../lib/library';

const videos: DefaultVideo[] = [
  { file: 'a.webm', title: 'Is polar ice melting?', topic: 'Climate', level: 'advanced' },
  { file: 'b.webm', title: 'Astronauts draw blood', topic: 'Space', level: 'beginner' },
  { file: 'c.webm', title: 'Space to Ground', topic: 'Space', level: 'intermediate' },
];

describe('filterVideos', () => {
  it('returns everything for "all" and an empty query', () => {
    expect(filterVideos(videos, 'all', '')).toHaveLength(3);
  });

  it('filters by level', () => {
    expect(filterVideos(videos, 'beginner', '').map((v) => v.file)).toEqual(['b.webm']);
  });

  it('matches every search term against title and topic, ignoring case', () => {
    expect(filterVideos(videos, 'all', 'SPACE').map((v) => v.file)).toEqual(['b.webm', 'c.webm']);
    expect(filterVideos(videos, 'all', 'space ground').map((v) => v.file)).toEqual(['c.webm']);
  });

  it('combines level and search', () => {
    expect(filterVideos(videos, 'intermediate', 'blood')).toEqual([]);
  });
});
