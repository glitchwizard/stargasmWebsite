import React, {lazy, Suspense} from 'react';
import ReactDOM from 'react-dom';
import './index.css';
import ReturnToGalaxy from './components/Galaxy/ReturnToGalaxy';
import * as serviceWorker from './serviceWorker';

const {pathname, search} = window.location;
const isGalaxy = /^\/galaxy\/?$/.test(pathname);
const isBand = /^\/galaxy\/band\/?$/.test(pathname);
const fromGalaxy = pathname === '/' && new URLSearchParams(search).get('from') === 'galaxy';

// Separate page bundles keep the homepage and map independent.
const Page =
  isGalaxy || isBand
    ? lazy(() => import('./components/Galaxy/Explorer'))
    : lazy(() => import('./App'));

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
