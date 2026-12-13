import { useEffect, useState } from 'react';
import { Home } from './components/Home';
import { Logo } from './components/Icon';
import { Practice } from './components/Practice';
import { parseRoute } from './lib/route';

function useHash(): string {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash);
      window.scrollTo(0, 0);
    };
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
        <div className="topbar-inner">
          <a className="brand" href="#/">
            <Logo />
            Typely
          </a>
          <span className="tagline">Hear it. Type it. Learn it.</span>
        </div>
      </header>
      <main className="content">
        {route.name === 'watch' ? (
          <Practice key={`${route.file}|${JSON.stringify(route.challenge)}`} file={route.file} challenge={route.challenge} />
        ) : (
          <Home />
        )}
      </main>
      <footer className="footer">
        Videos and subtitles stream live from{' '}
        <a href="https://commons.wikimedia.org" target="_blank" rel="noreferrer">
          Wikimedia Commons
        </a>
        . Typely stores nothing.
      </footer>
    </div>
  );
}
