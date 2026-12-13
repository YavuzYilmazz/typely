# Typely

Free English dictation practice. Pick a video, hear one sentence at a time, and type what you heard letter by letter. At the end you get your accuracy, typing speed and the words you missed.

## How it works

- **Videos and subtitles** come live from [Wikimedia Commons](https://commons.wikimedia.org) through its public, CORS-enabled API. Every default video has human-written English subtitles under a free license (mostly public domain).
- **No backend, no database, no accounts.** Typely is a static site. Subtitles exist only in the browser tab while you practice; nothing is stored or sent anywhere.
- **Dictation flow:** the video plays one subtitle segment and pauses at its end. Only letters and digits are typed; spaces and punctuation fill in automatically. Matching ignores case and accents.

### Shortcuts

| Key | Action |
| --- | --- |
| `Enter` | Replay the current sentence |
| `Tab` | Reveal the next letter (hint) |
| `Shift` + `Enter` | Skip the sentence |

## Project layout

```
src/
  lib/          Pure logic: VTT parsing, cue cleanup, segmenting, typing engine, metrics, Commons API
  components/   React UI: Home, Practice (player + dictation), Results
  data/         Default video list (Commons file names only)
  __tests__/    Vitest tests mirroring src/
```

## Development

```bash
npm install
npm run dev        # local dev server
npm run typecheck
npm test
npm run build      # static output in dist/
```

## Deployment

Pushing to `main` runs CI (`.github/workflows/ci.yml`) and deploys `dist/` to GitHub Pages (`.github/workflows/deploy.yml`). In the repository settings, **Pages → Source** must be set to **GitHub Actions**.

## Adding a default video

1. Find a video on Commons that has English subtitles (`TimedText:<file>.en.srt`) which match the speech word for word.
2. Add its exact file name, a short title, topic and level to `src/data/defaultVideos.ts`.

Attribution (author and license) is fetched from Commons and shown under the player automatically.
