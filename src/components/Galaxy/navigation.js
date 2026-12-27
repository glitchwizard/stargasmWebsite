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
  if (
    (history.state?.fromMap || document.referrer === location.origin + '/galaxy') &&
    history.length > 1
  ) {
    history.back();
    return;
  }
  // A direct link has no previous map. Request a single arrival instead
  // of sending Back to an unrelated page.
  const band = /^\/galaxy\/band\/?$/.test(location.pathname);
  location.replace(band ? '/galaxy#from-band' : '/galaxy#from-live');
}
