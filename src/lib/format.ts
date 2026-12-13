/** Formats seconds as "m:ss" or "h:mm:ss". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = String(s % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

/** Formats a 0–1 ratio as a whole percentage, e.g. 0.934 → "93%". */
export function formatPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}
