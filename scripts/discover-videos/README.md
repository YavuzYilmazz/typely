# Video discovery

Finds Wikimedia Commons videos with usable English subtitles and generates
`src/data/libraryVideos.ts`. Only file names, titles, topics and levels are
stored; media and subtitle text are still fetched live by the app.

Requires Python 3.9+ (standard library only). The crawler is polite: custom
User-Agent, about one request per second and backoff on HTTP 429. Every stage
caches its output in `OUT_DIR`, so an interrupted run resumes where it stopped.

```bash
OUT=/tmp/typely-crawl
python3 crawl.py  $OUT info-only    # 1) TimedText search  2) batched video metadata
python3 select.py $OUT fetch 700    # 3) diversity-first sample, fetch + analyse subtitles
python3 select.py $OUT pick         # 4) quality filters, max 5 per series, up to 200 videos
python3 gen.py    $OUT ../../src/data/defaultVideos.ts > ../../src/data/libraryVideos.ts
```

## Filters

- Video, 1–10 minutes, not matching a block list of graphic/violent/medical topics.
- Subtitles: ≥ 80 words, ≥ 10 cues, speech covers ≥ 35% of the video,
  English stop-word ratio ≥ 0.25, punctuation ratio ≥ 0.05 (human-written),
  80–230 words per minute.
- Level by speaking speed: < 135 wpm beginner, < 170 intermediate, otherwise advanced.

## Manual review

Automatic filters can't tell the spoken language: many Commons videos have an
English *translation* track over non-English audio. Every generated list is
reviewed by hand before shipping:

- `exclude.txt` lists files dropped after review (non-English audio, duplicates,
  copyright doubts, sensitive or campaign-style political content).
- Titles and topics in `src/data/libraryVideos.ts` are edited by hand after
  generation; the generated topics are only a first guess.
