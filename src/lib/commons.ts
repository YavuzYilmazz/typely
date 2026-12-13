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

function apiUrl(params: Record<string, string>): string {
  const url = new URL(API);
  for (const [key, value] of Object.entries({ ...params, origin: '*' })) url.searchParams.set(key, value);
  return url.toString();
}

/** Fetches metadata for up to 50 files in a single request. */
export async function fetchVideoMetas(files: string[]): Promise<Map<string, VideoMeta>> {
  if (files.length === 0) return new Map();
  const response = await fetch(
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
  if (!response.ok) throw new Error(`Wikimedia Commons request failed (${response.status}).`);
  return parseVideoInfoResponse((await response.json()) as ApiQueryResponse);
}

export async function fetchVideoMeta(file: string): Promise<VideoMeta | null> {
  return (await fetchVideoMetas([file])).get(metaKey(file)) ?? null;
}

/** Returns the English subtitles as WebVTT, or an empty string when the file has none. */
export async function fetchEnglishSubtitles(file: string): Promise<string> {
  const response = await fetch(
    apiUrl({ action: 'timedtext', title: `File:${file}`, lang: 'en', trackformat: 'vtt' }),
  );
  if (response.status === 404) return '';
  if (!response.ok) throw new Error(`Could not load subtitles (${response.status}).`);
  const text = await response.text();
  return text.includes('-->') ? text : '';
}
