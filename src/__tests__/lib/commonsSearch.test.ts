import { afterEach, describe, expect, it, vi } from 'vitest';
import { SEARCH_PAGE_SIZE, filesFromSubtitleSearch, searchSubtitledVideos } from '../../lib/commons';

const hit = (file: string) => ({ title: `TimedText:${file}.en.srt` });

interface MockOptions {
  hits: string[];
  nextOffset?: number;
  totalHits?: number;
  /** Duration per file; files not listed are missing on Commons. */
  durations?: Record<string, number>;
  searchStatus?: number;
}

function mockSearch({ hits, nextOffset, totalHits, durations = {}, searchStatus = 200 }: MockOptions) {
  const fetchMock = vi.fn(async (input: string | URL) => {
    const url = new URL(String(input));
    if (url.searchParams.get('list') === 'search') {
      const body = {
        query: { searchinfo: { totalhits: totalHits ?? hits.length }, search: hits.map(hit) },
        ...(nextOffset === undefined ? {} : { continue: { sroffset: nextOffset } }),
      };
      return new Response(JSON.stringify(body), { status: searchStatus });
    }
    const titles = (url.searchParams.get('titles') ?? '').split('|');
    const pages = Object.fromEntries(
      titles.map((t, i) => {
        const file = t.replace(/^File:/, '');
        const duration = durations[file];
        return duration === undefined
          ? [String(-(i + 1)), { title: t, missing: '' }]
          : [String(i + 1), { title: t, videoinfo: [{ duration, url: `https://upload.example/${i}.webm` }] }];
      }),
    );
    return new Response(JSON.stringify({ query: { pages } }), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('filesFromSubtitleSearch', () => {
  it('keeps video files in order and drops audio and duplicates', () => {
    const files = filesFromSubtitleSearch({
      query: {
        search: [hit('Volcano.webm'), hit('Anthem.ogg'), hit('Old film.ogv'), hit('Volcano.webm'), { title: 'File:Other.webm' }],
      },
    });
    expect(files).toEqual(['Volcano.webm', 'Old film.ogv']);
  });

  it('handles an empty response', () => {
    expect(filesFromSubtitleSearch({})).toEqual([]);
  });
});

describe('searchSubtitledVideos', () => {
  it('returns nothing and makes no request for a blank query', async () => {
    const fetchMock = mockSearch({ hits: [] });
    expect(await searchSubtitledVideos('   ')).toEqual({ results: [], nextOffset: null, totalHits: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('searches English subtitle pages with paging parameters', async () => {
    const fetchMock = mockSearch({ hits: [] });
    await searchSubtitledVideos('volcano "eruption"', 50);
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.get('srnamespace')).toBe('102');
    expect(url.searchParams.get('srsearch')).toBe('volcano  eruption intitle:"en.srt"');
    expect(url.searchParams.get('srlimit')).toBe(String(SEARCH_PAGE_SIZE));
    expect(url.searchParams.get('sroffset')).toBe('50');
  });

  it('returns playable videos in search order with paging info', async () => {
    mockSearch({
      hits: ['B.webm', 'A.webm', 'Anthem.ogg'],
      nextOffset: 50,
      totalHits: 120,
      durations: { 'A.webm': 90, 'B.webm': 300 },
    });
    const page = await searchSubtitledVideos('ocean');
    expect(page.results.map((r) => r.file)).toEqual(['B.webm', 'A.webm']);
    expect(page.nextOffset).toBe(50);
    expect(page.totalHits).toBe(120);
  });

  it('filters out missing files and very short or very long videos', async () => {
    mockSearch({
      hits: ['Ok.webm', 'Tiny.webm', 'Huge.webm', 'Gone.webm'],
      durations: { 'Ok.webm': 120, 'Tiny.webm': 5, 'Huge.webm': 4 * 3600 },
    });
    const page = await searchSubtitledVideos('test');
    expect(page.results.map((r) => r.file)).toEqual(['Ok.webm']);
    expect(page.nextOffset).toBeNull();
  });

  it('keeps the next offset when a page has no playable videos', async () => {
    mockSearch({ hits: ['Anthem.ogg'], nextOffset: 50 });
    expect(await searchSubtitledVideos('anthem')).toMatchObject({ results: [], nextOffset: 50 });
  });

  it('throws a server LoadError when the search fails', async () => {
    mockSearch({ hits: [], searchStatus: 500 });
    await expect(searchSubtitledVideos('x')).rejects.toMatchObject({ code: 'server' });
  });
});
