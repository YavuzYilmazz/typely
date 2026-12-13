# 2026-12-13 — Initial MVP (Wikimedia Commons only)

## Goal
Free, account-free English dictation site. Video plays sentence by sentence, the user types what they hear letter by letter, and sees metrics at the end.

## Decisions
- **Content source: Wikimedia Commons, not YouTube.** YouTube has no official way to read captions of other people's videos; fetching them means scraping (Terms of Service risk) and datacenter IPs get blocked. Commons exposes subtitles via `api.php?action=timedtext` with `Access-Control-Allow-Origin: *`, and video files on upload.wikimedia.org are CORS-enabled too.
- **No backend.** Because Commons is browser-accessible, the app is a static Vite + React + TypeScript site deployed to GitHub Pages for free.
- **Store nothing.** Default videos are referenced by Commons file name only; metadata and subtitles are fetched live and kept in memory for the session.
- **Playback** uses a plain HTML5 `<video>` with Commons transcodes (VP9 WebM, MPEG-4 fallback for old Safari). A `requestAnimationFrame` loop pauses at `cue.end + 0.25s`; playback starts `0.15s` before the cue.
- **Typing rules:** only letters/digits are typed; spaces and punctuation auto-fill; matching is case- and accent-insensitive; wrong keys don't advance and are counted.
- **Cue cleanup:** strips `[music]`, `(laughs)`, tags, upper-case speaker labels; ALL-CAPS captions (≥10 letters, ≥80% upper-case) are converted to sentence case; cues under 3 words are merged into the next one if the gap is ≤0.5s.

## Default videos
12 hand-picked videos (NASA, UK Parliament, Wikipedia tutorial, CC-BY explainers) with human-written punctuated subtitles, grouped by level based on words per minute.

## Deferred
- YouTube support (user-provided transcript paste / `.srt` upload, optional Gemini API with the user's own key).
- More modes (fill-in-the-blanks, difficulty levels, shadowing).
- Persisting metrics history (would use `localStorage`, still nothing server-side).
