import { decodeChallenge, encodeChallenge, type Challenge } from './challenge';

export type Route = { name: 'home' } | { name: 'watch'; file: string; challenge: Challenge | null };

/** "#/watch/<encoded file>" with an optional "?<challenge params>" suffix. */
const WATCH = /^#\/watch\/([^?]+)(?:\?(.*))?$/;

export function parseRoute(hash: string): Route {
  const match = WATCH.exec(hash);
  if (match) {
    try {
      const file = decodeURIComponent(match[1]);
      const challenge = match[2] ? decodeChallenge(new URLSearchParams(match[2])) : null;
      return { name: 'watch', file, challenge };
    } catch {
      // Malformed escape sequence: fall back to the home page.
    }
  }
  return { name: 'home' };
}

export function watchHref(file: string, challenge?: Challenge): string {
  const base = `#/watch/${encodeURIComponent(file)}`;
  return challenge ? `${base}?${encodeChallenge(challenge)}` : base;
}

/** Absolute link to a video (and optional challenge) on the current site. */
export function shareUrl(origin: string, pathname: string, file: string, challenge?: Challenge): string {
  return `${origin}${pathname}${watchHref(file, challenge)}`;
}
