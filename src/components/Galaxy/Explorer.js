import React, {useCallback, useEffect, useState} from 'react';
import Band from './Band';
import Gallery from './Gallery';
import Galaxy from './Galaxy';
import {pageFor} from './navigation';
import ReturnToGalaxy from './ReturnToGalaxy';

function currentPage() {
  return {name: pageFor(window.location)};
}

function startReturn(page) {
  return page.name !== 'map' ? {...page, leaving: true} : page;
}

// The map and its destinations live in one document. Keep the outgoing renderer until
// the incoming one can continue from the exact same tunnel projection.
export default function Explorer() {
  const [page, setPage] = useState(currentPage);
  useEffect(() => {
    function followHistory() {
      const next = currentPage();
      setPage(next.name === 'map' ? startReturn : next);
    }
    window.addEventListener('popstate', followHistory);
    return () => window.removeEventListener('popstate', followHistory);
  }, []);

  function land(name, flight) {
    window.history.pushState({fromMap: true}, '', '/galaxy/' + name);
    setPage({name, flight});
  }
  function close() {
    if (page.leaving) return;
    if (window.history.state?.fromMap && window.history.length > 1) {
      window.history.back();
    } else {
      // A direct link has no previous map in this document.
      const returnStar = page.name === 'artwork' ? 'Artwork' : 'The band';
      window.history.replaceState({returnStar}, '', '/');
      setPage(startReturn);
    }
  }
  const showMap = useCallback((flight) => setPage({name: 'map', flight}), []);
  if (page.name === 'map') return <Galaxy onLand={land} returnFlight={page.flight} />;
  if (page.name === 'artwork')
    return (
      <Gallery flight={page.flight} leaving={page.leaving} onClose={close} onReturn={showMap} />
    );
  return (
    <Band flight={page.flight} leaving={page.leaving} onReturn={showMap}>
      <ReturnToGalaxy onClose={close} />
    </Band>
  );
}
