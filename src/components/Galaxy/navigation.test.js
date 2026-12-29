import {pageFor, returnToGalaxy} from './navigation';

it.each([
  ['/', 'map'],
  ['/?utm_source=poster', 'map'],
  ['/galaxy', 'map'],
  ['/galaxy/', 'map'],
  ['/galaxy/band', 'band'],
  ['/galaxy/band/', 'band'],
  ['/galaxy/artwork', 'artwork'],
  ['/galaxy/artwork/', 'artwork'],
  ['/?from=galaxy', 'session'],
  ['/?utm_source=poster&from=galaxy', 'session'],
])('opens %s on the %s page', (path, page) => {
  expect(pageFor(new URL(path, window.location.origin))).toBe(page);
});

it.each(['/', '/?utm_source=poster', '/galaxy/'])(
  'returns to the saved map entry when the session was opened from %s',
  (path) => {
    jest.spyOn(document, 'referrer', 'get').mockReturnValue(window.location.origin + path);
    jest.spyOn(window.history, 'length', 'get').mockReturnValue(2);
    const back = jest.spyOn(window.history, 'back').mockImplementation(() => {});
    try {
      returnToGalaxy();
      expect(back).toHaveBeenCalledTimes(1);
    } finally {
      jest.restoreAllMocks();
    }
  }
);
