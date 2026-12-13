import { useEffect, useState, type FormEvent } from 'react';
import { DEFAULT_VIDEOS, LEVELS, type DefaultVideo } from '../data/defaultVideos';
import { fetchVideoMetas, metaKey, parseCommonsInput, type VideoMeta } from '../lib/commons';
import { formatDuration } from '../lib/format';
import { watchHref } from '../lib/route';

export function Home() {
  const [metas, setMetas] = useState<Map<string, VideoMeta>>(new Map());
  const [input, setInput] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetchVideoMetas(DEFAULT_VIDEOS.map((v) => v.file))
      .then((result) => !cancelled && setMetas(result))
      .catch(() => {
        // Cards still work without thumbnails and durations.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const file = parseCommonsInput(input);
    if (!file) {
      setError('Paste a Wikimedia Commons video link, e.g. https://commons.wikimedia.org/wiki/File:Example.webm');
      return;
    }
    window.location.hash = watchHref(file);
  };

  return (
    <div className="home">
      <section className="hero">
        <h1>Practice English by typing what you hear</h1>
        <p>
          Pick a video. It plays one sentence at a time and pauses. Type what you heard, letter by letter. When the
          video ends, you see your accuracy, speed and the words you missed.
        </p>
        <form className="paste-form" onSubmit={onSubmit}>
          <label htmlFor="commons-url" className="visually-hidden">
            Wikimedia Commons video link
          </label>
          <input
            id="commons-url"
            type="text"
            placeholder="Or paste a Wikimedia Commons video link…"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setError('');
            }}
          />
          <button type="submit" className="btn btn-primary">
            Start
          </button>
        </form>
        {error && <p className="form-error">{error}</p>}
        <p className="muted small">The video needs English subtitles on Commons.</p>
      </section>

      {LEVELS.map((level) => {
        const videos = DEFAULT_VIDEOS.filter((v) => v.level === level.id);
        return (
          <section key={level.id} className="level">
            <div className="level-head">
              <h2>{level.label}</h2>
              <span className="muted">{level.hint}</span>
            </div>
            <div className="grid">
              {videos.map((video) => (
                <VideoCard key={video.file} video={video} meta={metas.get(metaKey(video.file))} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function VideoCard({ video, meta }: { video: DefaultVideo; meta?: VideoMeta }) {
  return (
    <a className="card" href={watchHref(video.file)}>
      <div className="thumb">
        {meta?.thumbUrl ? <img src={meta.thumbUrl} alt="" loading="lazy" /> : <div className="thumb-placeholder" />}
        {meta && meta.durationSec > 0 && <span className="duration">{formatDuration(meta.durationSec)}</span>}
      </div>
      <div className="card-body">
        <span className="chip">{video.topic}</span>
        <h3>{video.title}</h3>
      </div>
    </a>
  );
}
