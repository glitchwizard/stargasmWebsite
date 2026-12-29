import React, {lazy, Suspense} from 'react';
import ReactDOM from 'react-dom';
import './index.css';
import {pageFor} from './components/Galaxy/navigation';
import ReturnToGalaxy from './components/Galaxy/ReturnToGalaxy';
import * as serviceWorker from './serviceWorker';

const page = pageFor(window.location);

// Keep the session player out of the galaxy homepage bundle.
const Page =
  page === 'map' || page === 'band' || page === 'artwork'
    ? lazy(() => import('./components/Galaxy/Explorer'))
    : lazy(() => import('./App'));

ReactDOM.render(
  <>
    <Suspense fallback={<div className="page-loading" />}>
      <Page />
    </Suspense>
    {page === 'session' && <ReturnToGalaxy />}
  </>,
  document.getElementById('root')
);

// If you want your app to work offline and load faster, you can change
// unregister() to register() below. Note this comes with some pitfalls.
// Learn more about service workers: https://bit.ly/CRA-PWA
serviceWorker.unregister();
