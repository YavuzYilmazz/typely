import { useEffect, useState, type FormEvent } from 'react';
import { DEFAULT_VIDEOS, LEVELS, type DefaultVideo, type Level } from '../data/defaultVideos';
import {
  EXAMPLE_COMMONS_URL,
  describeInputProblem,
  fetchVideoMetas,
  metaKey,
  parseCommonsInput,
  type VideoMeta,
} from '../lib/commons';
import { formatDuration } from '../lib/format';
import { filterVideos, topicCounts, type LevelFilter as Filter } from '../lib/library';
import { watchHref } from '../lib/route';
import { createTypingState, typeChar } from '../lib/typing';
import { CommonsSearch } from './CommonsSearch';
import { DictationLine } from './DictationLine';
import { Icon, type IconName } from './Icon';

const FILTERS: { id: Filter; label: string }[] = [{ id: 'all', label: 'All' }, ...LEVELS.map((l) => ({ id: l.id, label: l.label }))];

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'headphones', title: 'Listen', text: 'The video pauses after every sentence.' },
  { icon: 'keyboard', title: 'Type', text: 'Write what you heard, letter by letter.' },
  { icon: 'chart', title: 'Review', text: 'See your accuracy, speed and missed words.' },
];

const PAGE_SIZE = 24;
const META_BATCH = 50;
const TOPICS = topicCounts(DEFAULT_VIDEOS);

export function Home() {
  const [metas, setMetas] = useState<Map<string, VideoMeta>>(new Map());
  const [filter, setFilter] = useState<Filter>('all');
  const [topic, setTopic] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);

  // Load thumbnails and durations in batches so the first cards fill in quickly.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const files = DEFAULT_VIDEOS.map((v) => v.file);
      for (let i = 0; i < files.length && !cancelled; i += META_BATCH) {
        const batch = await fetchVideoMetas(files.slice(i, i + META_BATCH));
        if (!cancelled) setMetas((prev) => new Map([...prev, ...batch]));
      }
    })().catch(() => {
      // Cards still work without thumbnails and durations.
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const matches = filterVideos(DEFAULT_VIDEOS, { level: filter, topic, query });
  const visible = matches.slice(0, limit);

  return (
    <div className="home">
      <section className="hero">
        <div className="hero-text">
        <span className="pill">Free · No sign-up · Nothing stored</span>
        <h1>
          Train your ear.
          <br />
          <span className="accent-text">Type what you hear.</span>
        </h1>
        <p className="lead">
          Practice English with real videos, one sentence at a time. Listen, type what you heard, and see how much you
          really understood.
        </p>
        <ol className="steps">
          {STEPS.map((step) => (
            <li key={step.title}>
              <span className="step-icon">
                <Icon name={step.icon} size={20} />
              </span>
              <span className="step-text">
                <strong>{step.title}</strong>
                <span>{step.text}</span>
              </span>
            </li>
          ))}
        </ol>
        </div>
        <HeroPreview />
      </section>

      <section className="library" aria-labelledby="library-title">
        <div className="section-head">
          <h2 id="library-title">
            Pick a video <span className="count-badge">{DEFAULT_VIDEOS.length}</span>
          </h2>
          <a className="link-btn" href="#own-video-title">
            Use your own video
          </a>
        </div>
        <div className="library-tools">
          <div className="input-wrap search">
            <Icon name="search" size={18} />
            <input
              type="search"
              placeholder="Search topics or titles…"
              aria-label="Search videos"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(PAGE_SIZE);
              }}
            />
          </div>
          <div className="segmented" role="group" aria-label="Filter by level">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={filter === f.id ? 'active' : ''}
                aria-pressed={filter === f.id}
                onClick={() => {
                  setFilter(f.id);
                  setLimit(PAGE_SIZE);
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div className="topics" role="group" aria-label="Filter by topic">
          <button
            type="button"
            className={`topic-chip ${topic === null ? 'active' : ''}`}
            aria-pressed={topic === null}
            onClick={() => {
              setTopic(null);
              setLimit(PAGE_SIZE);
            }}
          >
            All topics
          </button>
          {TOPICS.map((t) => (
            <button
              key={t.topic}
              type="button"
              className={`topic-chip ${topic === t.topic ? 'active' : ''}`}
              aria-pressed={topic === t.topic}
              onClick={() => {
                setTopic(topic === t.topic ? null : t.topic);
                setLimit(PAGE_SIZE);
              }}
            >
              {t.topic}
              <span className="topic-count">{t.count}</span>
            </button>
          ))}
        </div>
        {matches.length === 0 ? (
          <div className="empty">
            <p className="muted">No videos match these filters.</p>
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                setFilter('all');
                setTopic(null);
                setQuery('');
              }}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="grid">
            {visible.map((video) => (
              <VideoCard key={video.file} video={video} meta={metas.get(metaKey(video.file))} />
            ))}
          </div>
        )}
        {matches.length > visible.length && (
          <div className="more">
            <button type="button" className="btn" onClick={() => setLimit((l) => l + PAGE_SIZE)}>
              Show more
            </button>
            <span className="muted">
              Showing {visible.length} of {matches.length}
            </span>
          </div>
        )}
      </section>

      <CommonsSearch />

      <OwnVideoForm />
    </div>
  );
}

function OwnVideoForm() {
  const [input, setInput] = useState('');
  const [error, setError] = useState('');

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const problem = describeInputProblem(input);
    const file = parseCommonsInput(input);
    if (problem || !file) {
      setError(problem ?? 'That link could not be read.');
      return;
    }
    window.location.hash = watchHref(file);
  };

  return (
    <section className="panel own-video" aria-labelledby="own-video-title">
      <h2 id="own-video-title">Use your own video</h2>
      <p className="muted">
        Any video on Wikimedia Commons with <strong>English subtitles</strong> works. Open the video's page on Commons,
        copy the link from your browser's address bar and paste it here.
      </p>
      <form className="paste-form" onSubmit={onSubmit} noValidate>
        <label htmlFor="commons-url" className="visually-hidden">
          Wikimedia Commons video link
        </label>
        <div className={`input-wrap ${error ? 'invalid' : ''}`}>
          <Icon name="link" size={18} />
          <input
            id="commons-url"
            type="url"
            inputMode="url"
            placeholder="https://commons.wikimedia.org/wiki/File:…"
            value={input}
            aria-invalid={error ? true : undefined}
            aria-describedby="commons-url-help"
            onChange={(e) => {
              setInput(e.target.value);
              setError('');
            }}
          />
        </div>
        <button type="submit" className="btn btn-primary">
          Start
        </button>
      </form>
      {error && (
        <p className="form-error" role="alert">
          <Icon name="alert" size={16} />
          {error}
        </p>
      )}
      <div className="example" id="commons-url-help">
        <span className="example-label">Example link</span>
        <code>{EXAMPLE_COMMONS_URL}</code>
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            setInput(EXAMPLE_COMMONS_URL);
            setError('');
          }}
        >
          Use this example
        </button>
      </div>
    </section>
  );
}

const LEVEL_LABEL: Record<Level, string> = Object.fromEntries(LEVELS.map((l) => [l.id, l.label])) as Record<Level, string>;

function VideoCard({ video, meta }: { video: DefaultVideo; meta?: VideoMeta }) {
  return (
    <a className="card" href={watchHref(video.file)}>
      <div className="thumb">
        {meta?.thumbUrl && <img src={meta.thumbUrl} alt="" loading="lazy" />}
        {meta && meta.durationSec > 0 && <span className="duration">{formatDuration(meta.durationSec)}</span>}
      </div>
      <div className="card-body">
        <span className="card-meta">
          <span className={`level-dot ${video.level}`} aria-hidden="true" />
          {LEVEL_LABEL[video.level]} · {video.topic}
        </span>
        <h3>{video.title}</h3>
      </div>
    </a>
  );
}

const PREVIEW_SENTENCE = 'Is polar ice melting? The simple answer is yes.';
const PREVIEW_TYPED = 'ispolaricemeltingthesim';

/** Static demo of the dictation screen, built with the real typing engine. */
const PREVIEW_STATE = Array.from(PREVIEW_TYPED).reduce(
  (state, key) => typeChar(state, key).state,
  createTypingState(PREVIEW_SENTENCE),
);

function HeroPreview() {
  return (
    <div className="hero-preview" aria-hidden="true">
      <div className="preview-window">
        <div className="preview-player">
          <span className="preview-play">
            <Icon name="replay" size={20} />
          </span>
          <span className="preview-caption">Listening to sentence 3…</span>
        </div>
        <div className="preview-body">
          <div className="dictation-top">
            <span className="counter">
              Sentence <strong>3</strong> of 24
            </span>
            <span className="preview-accuracy">96% accuracy</span>
          </div>
          <div className="progress">
            <div className="progress-bar" style={{ width: '12%' }} />
          </div>
          <DictationLine state={PREVIEW_STATE} wrongKey={0} />
        </div>
      </div>
    </div>
  );
}
