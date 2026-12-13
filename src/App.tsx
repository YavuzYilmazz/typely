import { useEffect, useState } from 'react';
import { Home } from './components/Home';
import { Practice } from './components/Practice';
import { parseRoute } from './lib/route';

function useHash(): string {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash;
}

export function App() {
  const route = parseRoute(useHash());

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/">
          <span className="brand-mark" aria-hidden="true">
            ⌨
          </span>
          Typely
        </a>
        <span className="tagline">Hear it. Type it. Learn it.</span>
      </header>
      <main className="content">
        {route.name === 'watch' ? <Practice key={route.file} file={route.file} /> : <Home />}
      </main>
      <footer className="footer">
        Videos and subtitles are streamed live from{' '}
        <a href="https://commons.wikimedia.org" target="_blank" rel="noreferrer">
          Wikimedia Commons
        </a>
        . Typely stores nothing.
      </footer>
    </div>
  );
}
