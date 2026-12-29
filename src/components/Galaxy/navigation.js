// Keep shared /galaxy links working alongside the new homepage.
export function pageFor({pathname, search}) {
  if (pathname === '/') {
    return new URLSearchParams(search).get('from') === 'galaxy' ? 'session' : 'map';
  }
  if (/^\/galaxy\/?$/.test(pathname)) return 'map';
  if (/^\/galaxy\/band\/?$/.test(pathname)) return 'band';
  if (/^\/galaxy\/artwork\/?$/.test(pathname)) return 'artwork';
  return null;
}

// Keep the trip on the originating history entry. Normal visits to /galaxy
// in the same tab should never inherit a previous flight.
export function markDeparture(star) {
  const {history} = window;
  history.replaceState({...history.state, returnStar: star}, '');
}

export function takeReturnStar() {
  const {history, location} = window;
  const {returnStar, ...rest} = history.state || {};
  const direct =
    location.hash === '#from-band' ? 'The band' : location.hash === '#from-live' ? 'Live' : null;
  if (!direct && !returnStar) return null;
  // Consume it before animating, including on a back/forward cache hit.
  history.replaceState(rest, '', direct ? location.pathname + location.search : location.href);
  return direct || returnStar;
}

export function returnToGalaxy() {
  const {location, history} = window;
  const source = document.referrer && new URL(document.referrer);
  if (
    source &&
    source.origin === location.origin &&
    pageFor(source) === 'map' &&
    history.length > 1
  ) {
    history.back();
    return;
  }
  // A shared session link may have no map in its history.
  location.replace('/#from-live');
}
