import React, {useCallback, useEffect, useState} from 'react';
import Band from './Band';
import Galaxy from './Galaxy';
import {pageFor} from './navigation';
import ReturnToGalaxy from './ReturnToGalaxy';

function currentPage() {
  return {band: pageFor(window.location) === 'band'};
}

function startReturn(page) {
  return page.band ? {...page, leaving: true} : page;
}

// Both views live in one document. Keep the outgoing renderer until
// the incoming one can continue from the exact same tunnel projection.
export default function Explorer() {
  const [page, setPage] = useState(currentPage);
  useEffect(() => {
    function followHistory() {
      const next = currentPage();
      setPage(next.band ? next : startReturn);
    }
    window.addEventListener('popstate', followHistory);
    return () => window.removeEventListener('popstate', followHistory);
  }, []);

  function land(flight) {
    window.history.pushState({fromMap: true}, '', '/galaxy/band');
    setPage({band: true, flight});
  }
  function close() {
    if (page.leaving) return;
    if (window.history.state?.fromMap && window.history.length > 1) {
      window.history.back();
    } else {
      // A direct link has no previous map in this document.
      window.history.replaceState({}, '', '/');
      setPage(startReturn);
    }
  }
  const showMap = useCallback((flight) => setPage({band: false, flight}), []);
  if (!page.band) return <Galaxy onBand={land} returnFlight={page.flight} />;
  return (
    <Band flight={page.flight} leaving={page.leaving} onReturn={showMap}>
      <ReturnToGalaxy onClose={close} />
    </Band>
  );
}
