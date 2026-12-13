# 2026-12-14 — UX, sharing, Commons search, video library

Shipped as PRs #1–#9, each merged and deployed on its own.

## Changes
- **Redesign + errors (#1):** new visual design for mobile and desktop. Commons answers HTTP 400 (not 404) when a video has no subtitles; this now shows "No English subtitles". Typed `LoadError` codes with retry, automatic retry on 429, example link in the "own video" form.
- **Finish early, topics, letter boxes (#2, #4):** Finish ends a session at any time (an unfinished sentence counts as partial). Topic chips filter the library. Letters are fixed-size boxes so the line never shifts. Finish uses an inline confirmation; no browser dialogs.
- **Challenge links (#3, #5):** results can be shared as a link carrying the score (`?a=&w=&c=&t=&s=&n=`), with no server and nothing stored. The friend sees the score to beat and a side-by-side comparison. Copy link copies only the URL.
- **Commons search (#6):** keyword search over `TimedText:*.en.srt` pages, so every result has English subtitles. Paginated 50 at a time, no cap.
- **Wide layout (#7):** 1360px container, hero preview, two-column practice page with a sticky session panel (live stats and transcript so far).
- **Library 12 → 158 (#8, #9):** generated with `scripts/discover-videos`, then reviewed by hand.

## Lessons
- Commons "English subtitles" are often translations over non-English audio; categories don't record the spoken language. Every batch needs manual review (`exclude.txt`).
- Generated topics from keywords are unreliable; titles and topics are curated by hand.
- Local screenshots: headless Chrome needs `--virtual-time-budget` and an existing profile, or fetches to Commons never resolve.
- Vite dev server listens on `[::1]` only; use `localhost`, not `127.0.0.1`.
