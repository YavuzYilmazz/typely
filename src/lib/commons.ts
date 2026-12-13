import { decodeEntities } from './cleanCue';

/**
 * Wikimedia Commons access. Everything is fetched live from the public API
 * (CORS-enabled via origin=*); nothing is stored or proxied by Typely.
 */

const API = 'https://commons.wikimedia.org/w/api.php';
const MEDIA_EXT = /\.(webm|ogv|ogg|mpe?g|mp4|mov)$/i;

export interface VideoSource {
  src: string;
  /** MIME type including codecs when known; empty for the original upload. */
  type: string;
}

export interface VideoMeta {
  /** File name without the "File:" prefix, e.g. "Is Polar Ice Melting.webm". */
  file: string;
  title: string;
  durationSec: number;
  sources: VideoSource[];
  thumbUrl?: string;
  author: string;
  license: string;
  licenseUrl?: string;
  pageUrl: string;
}

/**
 * Accepts a Commons file page URL, an upload.wikimedia.org URL, "File:Name.webm"
 * or a bare file name, and returns the canonical file name (spaces, no prefix).
 */
export function parseCommonsInput(input: string): string | null {
  let value = input.trim();
  if (!value) return null;

  // Only http(s) input is a URL; "File:Foo.webm" would otherwise parse as a file: URL.
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      if (url.hostname === 'upload.wikimedia.org') {
        const parts = url.pathname.split('/');
        const transcoded = parts.indexOf('transcoded');
        value = transcoded >= 0 ? (parts[transcoded + 3] ?? '') : (parts[parts.length - 1] ?? '');
      } else {
        value = url.searchParams.get('title') ?? url.pathname.split('/wiki/')[1] ?? '';
      }
    } catch {
      return null;
    }
  }

  try {
    value = decodeURIComponent(value);
  } catch {
    // Keep the raw value when it is not valid percent-encoding.
  }

  value = value.replace(/_/g, ' ').trim();
  const timedText = /^TimedText:(.+?)\.[a-z-]+\.srt$/i.exec(value);
  if (timedText) value = timedText[1];
  value = value.replace(/^(File|Image):/i, '').trim();

  return MEDIA_EXT.test(value) ? metaKey(value) : null;
}

/** Normalises a file name the way MediaWiki does: underscores → spaces, first letter upper-case. */
export function metaKey(file: string): string {
  const name = file.replace(/_/g, ' ').trim();
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function stripHtml(value: string): string {
  return decodeEntities(value.replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

interface ApiDerivative {
  src: string;
  type?: string;
  transcodekey?: string;
}

/** Browser-friendly transcodes first (VP9 WebM, then MPEG-4 for old Safari), original upload last. */
const PREFERRED_TRANSCODES = [
  '720p.vp9.webm',
  '480p.vp9.webm',
  '360p.vp9.webm',
  '1080p.vp9.webm',
  '240p.vp9.webm',
  '360p.mpeg4.mov',
];

export function pickSources(derivatives: ApiDerivative[], originalUrl?: string): VideoSource[] {
  const sources: VideoSource[] = [];
  for (const key of PREFERRED_TRANSCODES) {
    const match = derivatives.find((d) => d.transcodekey === key);
    if (match) sources.push({ src: match.src, type: match.type ?? '' });
  }
  if (originalUrl) sources.push({ src: originalUrl, type: '' });
  return sources;
}

interface ApiVideoInfo {
  url?: string;
  descriptionurl?: string;
  thumburl?: string;
  duration?: number;
  derivatives?: ApiDerivative[];
  extmetadata?: Record<string, { value?: unknown }>;
}

interface ApiPage {
  title: string;
  missing?: unknown;
  videoinfo?: ApiVideoInfo[];
}

export interface ApiQueryResponse {
  query?: { pages?: Record<string, ApiPage> };
}

/** Maps a videoinfo API response to VideoMeta keyed by metaKey(file). Missing files are omitted. */
export function parseVideoInfoResponse(json: ApiQueryResponse): Map<string, VideoMeta> {
  const metas = new Map<string, VideoMeta>();

  for (const page of Object.values(json.query?.pages ?? {})) {
    const info = page.videoinfo?.[0];
    if (page.missing !== undefined || !info) continue;

    const file = page.title.replace(/^File:/, '');
    const meta = (key: string): string => {
      const value = info.extmetadata?.[key]?.value;
      return value === undefined || value === null ? '' : stripHtml(String(value));
    };

    metas.set(metaKey(file), {
      file,
      title: meta('ObjectName') || file.replace(MEDIA_EXT, ''),
      durationSec: info.duration ?? 0,
      sources: pickSources(info.derivatives ?? [], info.url),
      thumbUrl: info.thumburl,
      author: meta('Artist') || 'Unknown author',
      license: meta('LicenseShortName') || 'See file page',
      licenseUrl: meta('LicenseUrl') || undefined,
      pageUrl: info.descriptionurl ?? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, '_'))}`,
    });
  }
  return metas;
}

export const EXAMPLE_COMMONS_URL = 'https://commons.wikimedia.org/wiki/File:Elephants_Dream_(2006).webm';

/** Explains why a pasted link cannot be used, or returns null when it looks valid. */
export function describeInputProblem(input: string): string | null {
  const value = input.trim();
  if (!value) return 'Paste a video link first.';
  if (/(^|\.|\/)(youtube\.com|youtu\.be)/i.test(value)) {
    return "YouTube links aren't supported yet. Paste a Wikimedia Commons video link instead.";
  }
  if (!parseCommonsInput(value)) {
    return "That doesn't look like a Wikimedia Commons video link. It should look like the example below.";
  }
  return null;
}

export type LoadErrorCode = 'not-found' | 'no-subtitles' | 'rate-limited' | 'network' | 'server';

/** A typed loading failure so the UI can show a specific message and action. */
export class LoadError extends Error {
  readonly code: LoadErrorCode;

  constructor(code: LoadErrorCode, message: string) {
    super(message);
    this.name = 'LoadError';
    this.code = code;
  }
}

/** Waits before retrying after HTTP 429 (Wikimedia rate limiting). */
const RETRY_DELAYS_MS = [1000, 3000];
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function request(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(url);
    } catch {
      throw new LoadError('network', "Couldn't reach Wikimedia Commons.");
    }
    if (response.status !== 429) return response;
    if (attempt >= RETRY_DELAYS_MS.length) {
      throw new LoadError('rate-limited', 'Wikimedia Commons is receiving too many requests.');
    }
    await wait(RETRY_DELAYS_MS[attempt]);
  }
}

function apiUrl(params: Record<string, string>): string {
  const url = new URL(API);
  for (const [key, value] of Object.entries({ ...params, origin: '*' })) url.searchParams.set(key, value);
  return url.toString();
}

/** MediaWiki accepts at most 50 titles per query. */
const MAX_TITLES_PER_QUERY = 50;

/** Fetches metadata for any number of files, 50 per request. */
export async function fetchVideoMetas(files: string[]): Promise<Map<string, VideoMeta>> {
  const metas = new Map<string, VideoMeta>();
  for (let i = 0; i < files.length; i += MAX_TITLES_PER_QUERY) {
    const chunk = await fetchVideoMetaChunk(files.slice(i, i + MAX_TITLES_PER_QUERY));
    chunk.forEach((meta, key) => metas.set(key, meta));
  }
  return metas;
}

async function fetchVideoMetaChunk(files: string[]): Promise<Map<string, VideoMeta>> {
  if (files.length === 0) return new Map();
  const response = await request(
    apiUrl({
      action: 'query',
      format: 'json',
      titles: files.map((f) => `File:${f}`).join('|'),
      prop: 'videoinfo',
      viprop: 'url|size|derivatives|extmetadata',
      viurlwidth: '640',
      viextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|ObjectName',
    }),
  );
  if (!response.ok) throw new LoadError('server', `Wikimedia Commons returned an error (${response.status}).`);
  return parseVideoInfoResponse((await response.json()) as ApiQueryResponse);
}

export async function fetchVideoMeta(file: string): Promise<VideoMeta | null> {
  return (await fetchVideoMetas([file])).get(metaKey(file)) ?? null;
}

/**
 * Returns the English subtitles as WebVTT, or an empty string when the file has none.
 * Commons answers 400 (not 404) when a file has no track in the requested language.
 */
export async function fetchEnglishSubtitles(file: string): Promise<string> {
  const response = await request(
    apiUrl({ action: 'timedtext', title: `File:${file}`, lang: 'en', trackformat: 'vtt' }),
  );
  if (response.status === 400 || response.status === 404) return '';
  if (!response.ok) throw new LoadError('server', `Could not load subtitles (${response.status}).`);
  const text = await response.text();
  return text.includes('-->') ? text : '';
}

/** Loads everything a practice session needs, or throws a LoadError explaining what is missing. */
export async function loadVideo(file: string): Promise<{ meta: VideoMeta; vtt: string }> {
  const meta = await fetchVideoMeta(file);
  if (!meta) throw new LoadError('not-found', 'This file does not exist on Wikimedia Commons.');
  const vtt = await fetchEnglishSubtitles(file);
  if (!vtt) throw new LoadError('no-subtitles', 'This video has no English subtitles on Wikimedia Commons.');
  return { meta, vtt };
}

/** Video files only: Commons also has subtitled audio (.ogg/.oga) such as anthems. */
const VIDEO_EXT = /\.(webm|ogv)$/i;
/** One page of search hits; also the MediaWiki limit for titles in a metadata query. */
export const SEARCH_PAGE_SIZE = 50;
const MIN_SEARCH_DURATION_SEC = 20;
const MAX_SEARCH_DURATION_SEC = 30 * 60;

interface ApiSearchResponse {
  query?: { searchinfo?: { totalhits?: number }; search?: { title: string }[] };
  continue?: { sroffset?: number };
}

/** Extracts video file names from a search over "TimedText:<file>.en.srt" pages, in result order. */
export function filesFromSubtitleSearch(json: ApiSearchResponse): string[] {
  const files: string[] = [];
  for (const hit of json.query?.search ?? []) {
    const match = /^TimedText:(.+)\.en\.srt$/i.exec(hit.title);
    if (match && VIDEO_EXT.test(match[1]) && !files.includes(match[1])) files.push(match[1]);
  }
  return files;
}

export interface SearchPage {
  results: VideoMeta[];
  /** Offset for the next page, or null when there are no more results. */
  nextOffset: number | null;
  /** Total subtitle pages matching the query (an upper bound: audio files are filtered out). */
  totalHits: number;
}

/**
 * Searches Wikimedia Commons for videos that have English subtitles, one page at a time.
 * Searching the subtitle pages themselves guarantees subtitles and also matches words
 * spoken in the video.
 */
export async function searchSubtitledVideos(query: string, offset = 0): Promise<SearchPage> {
  const terms = query.replace(/["\\]/g, ' ').trim();
  if (!terms) return { results: [], nextOffset: null, totalHits: 0 };

  const response = await request(
    apiUrl({
      action: 'query',
      format: 'json',
      list: 'search',
      srnamespace: '102',
      srsearch: `${terms} intitle:"en.srt"`,
      srlimit: String(SEARCH_PAGE_SIZE),
      sroffset: String(offset),
    }),
  );
  if (!response.ok) throw new LoadError('server', `Wikimedia Commons search failed (${response.status}).`);

  const json = (await response.json()) as ApiSearchResponse;
  const files = filesFromSubtitleSearch(json);
  const nextOffset = json.continue?.sroffset ?? null;
  const totalHits = json.query?.searchinfo?.totalhits ?? files.length;
  if (files.length === 0) return { results: [], nextOffset, totalHits };

  const metas = await fetchVideoMetas(files);
  const results = files
    .map((file) => metas.get(metaKey(file)))
    .filter(
      (meta): meta is VideoMeta =>
        meta !== undefined &&
        meta.sources.length > 0 &&
        meta.durationSec >= MIN_SEARCH_DURATION_SEC &&
        meta.durationSec <= MAX_SEARCH_DURATION_SEC,
    );
  return { results, nextOffset, totalHits };
}
