import React, {lazy, Suspense, useEffect} from 'react';
import ReactDOM from 'react-dom';
import './index.css';
import * as serviceWorker from './serviceWorker';

const {pathname, search} = window.location;
const isGalaxy = /^\/galaxy\/?$/.test(pathname);
const fromGalaxy = pathname === '/' && new URLSearchParams(search).get('from') === 'galaxy';

// Separate page bundles keep the homepage and map independent.
const Page = isGalaxy
  ? lazy(() => import('./components/Galaxy/Galaxy'))
  : lazy(() => import('./App'));

function returnToGalaxy() {
  // Reuse the previous map when possible. Closing should never add the
  // homepage back to the history stack.
  if (document.referrer === window.location.origin + '/galaxy' && window.history.length > 1) {
    window.history.back();
  } else {
    window.location.replace('/galaxy');
  }
}

function ReturnToGalaxy() {
  useEffect(() => {
    function close(event) {
      if (event.key === 'Escape') returnToGalaxy();
    }
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, []);

  return (
    <button
      type="button"
      className="return-to-galaxy"
      onClick={returnToGalaxy}
      aria-label="Close and return to galaxy"
      title="Return to galaxy"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        aria-hidden="true"
      >
        <path d="m5 5 14 14M5 19 19 5" />
      </svg>
    </button>
  );
}

ReactDOM.render(
  <>
    <Suspense fallback={<div className="page-loading" />}>
      <Page />
    </Suspense>
    {fromGalaxy && <ReturnToGalaxy />}
  </>,
  document.getElementById('root')
);

// If you want your app to work offline and load faster, you can change
// unregister() to register() below. Note this comes with some pitfalls.
// Learn more about service workers: https://bit.ly/CRA-PWA
serviceWorker.unregister();
