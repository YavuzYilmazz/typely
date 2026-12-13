export type Route = { name: 'home' } | { name: 'watch'; file: string };

const WATCH = /^#\/watch\/(.+)$/;

export function parseRoute(hash: string): Route {
  const match = WATCH.exec(hash);
  if (match) {
    try {
      return { name: 'watch', file: decodeURIComponent(match[1]) };
    } catch {
      // Malformed escape sequence: fall back to the home page.
    }
  }
  return { name: 'home' };
}

export function watchHref(file: string): string {
  return `#/watch/${encodeURIComponent(file)}`;
}
