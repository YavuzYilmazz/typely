import { useRef, useState, type FormEvent } from 'react';
import { LoadError, searchSubtitledVideos, type LoadErrorCode, type VideoMeta } from '../lib/commons';
import { formatDuration } from '../lib/format';
import { watchHref } from '../lib/route';
import { Icon } from './Icon';

const SUGGESTIONS = ['volcano', 'ocean', 'space station', 'climate', 'history', 'birds'];

interface SearchState {
  query: string;
  results: VideoMeta[];
  nextOffset: number | null;
  totalHits: number;
  /** First page is loading (results empty). */
  loading: boolean;
  /** A further page is loading (results kept). */
  loadingMore: boolean;
  error: LoadErrorCode | null;
}

const IDLE: SearchState = {
  query: '',
  results: [],
  nextOffset: null,
  totalHits: 0,
  loading: false,
  loadingMore: false,
  error: null,
};

const ERROR_TEXT: Record<LoadErrorCode, string> = {
  'rate-limited': 'Wikimedia Commons is busy right now. Wait a few seconds and try again.',
  network: "Couldn't reach Wikimedia Commons. Check your connection and try again.",
  server: 'The search failed. Please try again.',
  'not-found': 'The search failed. Please try again.',
  'no-subtitles': 'The search failed. Please try again.',
};

/** Keyword search over Wikimedia Commons, limited to videos with English subtitles. Paginated, no cap. */
export function CommonsSearch() {
  const [input, setInput] = useState('');
  const [state, setState] = useState<SearchState>(IDLE);
  const requestId = useRef(0);

  const fetchPage = async (query: string, offset: number, append: boolean) => {
    const id = ++requestId.current;
    setState((prev) =>
      append
        ? { ...prev, loadingMore: true, error: null }
        : { ...IDLE, query, loading: true },
    );
    try {
      const page = await searchSubtitledVideos(query, offset);
      if (id !== requestId.current) return;
      setState((prev) => {
        const seen = new Set(append ? prev.results.map((r) => r.file) : []);
        const fresh = page.results.filter((r) => !seen.has(r.file));
        return {
          query,
          results: append ? [...prev.results, ...fresh] : fresh,
          nextOffset: page.nextOffset,
          totalHits: page.totalHits,
          loading: false,
          loadingMore: false,
          error: null,
        };
      });
    } catch (error) {
      if (id !== requestId.current) return;
      const code = error instanceof LoadError ? error.code : 'server';
      setState((prev) => ({ ...prev, loading: false, loadingMore: false, error: code }));
    }
  };

  const search = (raw: string) => {
    const query = raw.trim();
    if (query) void fetchPage(query, 0, false);
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    search(input);
  };

  const searched = state.query !== '';
  const busy = state.loading || state.loadingMore;

  return (
    <section className="panel commons-search" aria-labelledby="commons-search-title">
      <h2 id="commons-search-title">Search Wikimedia Commons</h2>
      <p className="muted">
        Find more videos by keyword. Only videos with <strong>English subtitles</strong> are shown, and the search also
        matches words spoken in the video.
      </p>
      <form className="paste-form" onSubmit={onSubmit} role="search">
        <label htmlFor="commons-search-input" className="visually-hidden">
          Search keyword
        </label>
        <div className="input-wrap">
          <Icon name="search" size={18} />
          <input
            id="commons-search-input"
            type="search"
            enterKeyHint="search"
            placeholder="e.g. volcano, ocean, Mars…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={state.loading || !input.trim()}>
          Search
        </button>
      </form>

      {!searched && (
        <div className="suggestions">
          <span className="muted small">Try:</span>
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              className="topic-chip"
              onClick={() => {
                setInput(s);
                search(s);
              }}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <div aria-live="polite">
        {state.loading && <SkeletonGrid />}

        {!state.loading && searched && state.results.length > 0 && (
          <>
            <p className="search-count muted small">
              Showing {state.results.length} video{state.results.length === 1 ? '' : 's'} for “{state.query}”
              {state.nextOffset !== null && ` · about ${state.totalHits} matches on Commons`}
            </p>
            <div className="grid search-results">
              {state.results.map((meta) => (
                <SearchResultCard key={meta.file} meta={meta} />
              ))}
            </div>
          </>
        )}

        {!busy && searched && !state.error && state.results.length === 0 && state.nextOffset === null && (
          <p className="search-empty muted">
            No videos with English subtitles found for “{state.query}”. Try a broader or different keyword.
          </p>
        )}

        {state.error && (
          <p className="form-error" role="alert">
            <Icon name="alert" size={16} />
            {ERROR_TEXT[state.error]}
          </p>
        )}

        {!state.loading && state.nextOffset !== null && (
          <div className="more">
            <button
              type="button"
              className="btn"
              disabled={state.loadingMore}
              onClick={() => state.nextOffset !== null && void fetchPage(state.query, state.nextOffset, true)}
            >
              {state.loadingMore ? 'Loading…' : state.results.length === 0 ? 'Search further' : 'Load more'}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid search-results">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="card skeleton-card">
          <div className="thumb skeleton" />
          <div className="card-body">
            <span className="skeleton skeleton-line" />
            <span className="skeleton skeleton-line short" />
          </div>
        </div>
      ))}
    </div>
  );
}

function SearchResultCard({ meta }: { meta: VideoMeta }) {
  return (
    <a className="card" href={watchHref(meta.file)}>
      <div className="thumb">
        {meta.thumbUrl && <img src={meta.thumbUrl} alt="" loading="lazy" />}
        {meta.durationSec > 0 && <span className="duration">{formatDuration(meta.durationSec)}</span>}
      </div>
      <div className="card-body">
        <span className="card-meta">
          <Icon name="check" size={13} /> English subtitles
        </span>
        <h3>{meta.title}</h3>
      </div>
    </a>
  );
}
