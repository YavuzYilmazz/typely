import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EXAMPLE_COMMONS_URL,
  LoadError,
  describeInputProblem,
  fetchEnglishSubtitles,
  fetchVideoMetas,
  loadVideo,
  parseCommonsInput,
} from '../../lib/commons';

const VTT = 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHello there.';

function videoPage(file: string) {
  return { title: `File:${file}`, videoinfo: [{ duration: 60, url: 'https://upload.example/v.webm' }] };
}

interface MockOptions {
  /** Files that exist on Commons. */
  existing?: string[];
  /** Status (or body) returned by action=timedtext. */
  subtitles?: { status: number; body?: string };
  /** Number of 429 responses to return before answering normally. */
  rateLimited?: number;
}

function mockCommons({ existing = [], subtitles = { status: 200, body: VTT }, rateLimited = 0 }: MockOptions) {
  let remaining429 = rateLimited;
  const fetchMock = vi.fn(async (input: string | URL) => {
    if (remaining429 > 0) {
      remaining429--;
      return new Response('slow down', { status: 429 });
    }
    const url = new URL(String(input));
    if (url.searchParams.get('action') === 'timedtext') {
      return new Response(subtitles.body ?? '<html>error</html>', { status: subtitles.status });
    }
    const titles = (url.searchParams.get('titles') ?? '').split('|');
    const pages = Object.fromEntries(
      titles.map((t, i) => {
        const file = t.replace(/^File:/, '');
        return existing.includes(file) ? [String(i + 1), videoPage(file)] : [String(-(i + 1)), { title: t, missing: '' }];
      }),
    );
    return new Response(JSON.stringify({ query: { pages } }), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function codeOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
    return undefined;
  } catch (error) {
    return error instanceof LoadError ? error.code : 'unexpected';
  }
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('loadVideo', () => {
  it('returns metadata and subtitles for a valid video', async () => {
    mockCommons({ existing: ['Talk.webm'] });
    const { meta, vtt } = await loadVideo('Talk.webm');
    expect(meta.file).toBe('Talk.webm');
    expect(vtt).toContain('Hello there.');
  });

  it('reports not-found when the file does not exist', async () => {
    mockCommons({ existing: [] });
    expect(await codeOf(loadVideo('Missing.webm'))).toBe('not-found');
  });

  it('reports no-subtitles when Commons answers 400 for an existing file', async () => {
    mockCommons({ existing: ['Gaggle.webm'], subtitles: { status: 400 } });
    expect(await codeOf(loadVideo('Gaggle.webm'))).toBe('no-subtitles');
  });

  it('reports no-subtitles when the subtitle response has no cues', async () => {
    mockCommons({ existing: ['Empty.webm'], subtitles: { status: 200, body: 'WEBVTT\n' } });
    expect(await codeOf(loadVideo('Empty.webm'))).toBe('no-subtitles');
  });

  it('reports server errors for unexpected statuses', async () => {
    mockCommons({ existing: ['Broken.webm'], subtitles: { status: 503 } });
    expect(await codeOf(loadVideo('Broken.webm'))).toBe('server');
  });

  it('reports network errors when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    expect(await codeOf(loadVideo('Talk.webm'))).toBe('network');
  });

  it('retries after 429 and then succeeds', async () => {
    const fetchMock = mockCommons({ existing: ['Talk.webm'], rateLimited: 2 });
    const result = loadVideo('Talk.webm');
    await vi.runAllTimersAsync();
    await expect(result).resolves.toMatchObject({ meta: { file: 'Talk.webm' } });
    expect(fetchMock).toHaveBeenCalledTimes(4); // 2× 429, then metadata and subtitles
  });

  it('gives up with rate-limited after repeated 429 responses', async () => {
    mockCommons({ existing: ['Talk.webm'], rateLimited: 10 });
    const code = codeOf(loadVideo('Talk.webm'));
    await vi.runAllTimersAsync();
    expect(await code).toBe('rate-limited');
  });
});

describe('fetchEnglishSubtitles', () => {
  it('returns an empty string for 404', async () => {
    mockCommons({ subtitles: { status: 404 } });
    expect(await fetchEnglishSubtitles('Talk.webm')).toBe('');
  });
});

describe('fetchVideoMetas', () => {
  it('splits large requests into batches of 50 titles', async () => {
    const files = Array.from({ length: 120 }, (_, i) => `Video ${i}.webm`);
    const fetchMock = mockCommons({ existing: files });
    const metas = await fetchVideoMetas(files);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(metas.size).toBe(120);
  });

  it('makes no request for an empty list', async () => {
    const fetchMock = mockCommons({});
    expect((await fetchVideoMetas([])).size).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('describeInputProblem', () => {
  it('accepts a valid Commons link, including the example', () => {
    expect(describeInputProblem(EXAMPLE_COMMONS_URL)).toBeNull();
    expect(parseCommonsInput(EXAMPLE_COMMONS_URL)).toBe('Elephants Dream (2006).webm');
  });

  it('asks for a link when the input is empty', () => {
    expect(describeInputProblem('  ')).toMatch(/paste/i);
  });

  it('explains that YouTube is not supported', () => {
    expect(describeInputProblem('https://www.youtube.com/watch?v=abc')).toMatch(/youtube/i);
    expect(describeInputProblem('https://youtu.be/abc')).toMatch(/youtube/i);
  });

  it('points to the example for other invalid input', () => {
    expect(describeInputProblem('https://example.com/video')).toMatch(/example/i);
  });
});
