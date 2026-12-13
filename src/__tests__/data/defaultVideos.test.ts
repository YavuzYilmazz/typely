import { describe, expect, it } from 'vitest';
import { CURATED_VIDEOS, DEFAULT_VIDEOS, LEVELS } from '../../data/defaultVideos';
import { LIBRARY_VIDEOS } from '../../data/libraryVideos';
import { parseCommonsInput } from '../../lib/commons';

const LEVEL_IDS = new Set(LEVELS.map((l) => l.id));

describe('default video library', () => {
  it('contains the curated videos first', () => {
    expect(DEFAULT_VIDEOS.slice(0, CURATED_VIDEOS.length)).toEqual(CURATED_VIDEOS);
  });

  it('has no duplicate files', () => {
    const files = DEFAULT_VIDEOS.map((v) => v.file);
    expect(new Set(files).size).toBe(files.length);
  });

  it('only lists Commons video files that round-trip through the link parser', () => {
    for (const video of [...CURATED_VIDEOS, ...LIBRARY_VIDEOS]) {
      expect(parseCommonsInput(video.file), video.file).toBe(video.file);
    }
  });

  it('gives every video a title, topic and valid level', () => {
    for (const video of DEFAULT_VIDEOS) {
      expect(video.title.trim(), video.file).not.toBe('');
      expect(video.topic.trim(), video.file).not.toBe('');
      expect(LEVEL_IDS.has(video.level), video.file).toBe(true);
    }
  });
});
