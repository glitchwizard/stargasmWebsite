import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';
import Galaxy from './Galaxy';
import createDisk from './disk';
import {markDeparture} from './navigation';

let container;
let reduced;
let disconnect;
let frame;

beforeEach(() => {
  container = document.body.appendChild(document.createElement('div'));
  // jsdom has no layout, so the engine skips painting. Drive the real
  // controls and callbacks without running a live animation loop.
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({});
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    frame = callback;
    return 42;
  });
  jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  reduced = false;
  window.matchMedia = (query) =>
    Object.assign(new EventTarget(), {
      matches: query.includes('pointer:coarse') || reduced,
    });
  disconnect = jest.fn();
  window.IntersectionObserver = window.ResizeObserver = class {
    observe() {}
    disconnect() {
      disconnect();
    }
  };
});

afterEach(() => {
  ReactDOM.unmountComponentAtNode(container);
  container.remove();
  window.history.replaceState(null, '', '/galaxy');
  jest.restoreAllMocks();
  delete window.IntersectionObserver;
  delete window.ResizeObserver;
  delete window.matchMedia;
});

const get = (selector) => container.querySelector(selector);
const escape = () =>
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
  });
const clickButton = (element) =>
  act(() => {
    element.click();
  });

it('shows only a label on hover and opens the information card on activation', () => {
  ReactDOM.render(<Galaxy />, container);
  const star = get('[aria-label="Artwork"]');
  star.dispatchEvent(new MouseEvent('pointerenter'));
  expect(get('.active .star-name').textContent).toBe('Artwork');
  expect(get('.details').hidden).toBe(true);
  clickButton(star);
  expect(get('.details h2').textContent).toBe('The mark');
  expect(get('.details img').src).toBe(get('.mark img').src);
  expect(get('.watch')).toBeNull();
  expect(document.activeElement).toBe(get('.close'));
  clickButton(get('.close'));
  expect(get('.details').hidden).toBe(true);
  expect(document.activeElement).toBe(star);
});

it.each(['Music', 'Live'])(
  'flies from %s only after following its session link and cancels on Escape',
  (name) => {
    ReactDOM.render(<Galaxy />, container);
    clickButton(get('[aria-label="' + name + '"]'));
    const link = get('.watch');
    expect(link.getAttribute('href')).toBe('/?from=galaxy');
    expect(get('.jumping')).toBeNull();
    expect(get('iframe, video, input[type=file]')).toBeNull();
    clickButton(link);
    expect(get('.jumping')).toBeTruthy();
    escape();
    expect(get('.jumping')).toBeNull();
    expect(document.activeElement).toBe(link);
    escape();
    expect(get('.details').hidden).toBe(true);
  }
);

it('allows reduced-motion visitors to go straight to the homepage', () => {
  reduced = true;
  ReactDOM.render(<Galaxy />, container);
  expect(get('[aria-label="Resume motion"]')).toBeTruthy();
  clickButton(get('[aria-label="Live"]'));
  const link = get('.watch');
  // Check native navigation without letting jsdom follow the link.
  const click = new MouseEvent('click', {bubbles: true, cancelable: true});
  const intercept = jest.fn((e) => {
    expect(e.defaultPrevented).toBe(false);
    e.preventDefault();
  });
  window.addEventListener('click', intercept, {once: true});
  link.dispatchEvent(click);
  expect(intercept).toHaveBeenCalledTimes(1);
  expect(get('.jumping')).toBeNull();
});

it('releases animation frames, observers and document handlers on unmount', () => {
  const off = jest.spyOn(document, 'removeEventListener');
  ReactDOM.render(<Galaxy />, container);
  expect(frame).toEqual(expect.any(Function));
  ReactDOM.unmountComponentAtNode(container);
  expect(window.cancelAnimationFrame).toHaveBeenLastCalledWith(42);
  expect(disconnect).toHaveBeenCalledTimes(2);
  expect(off).toHaveBeenCalledWith('keydown', expect.any(Function), undefined);
});

it('restores the disk orientation when returning to a new page instance', () => {
  const stars = Array.from({length: 4});
  const disk = createDisk(1200, stars);
  disk.positionStars(0.6);
  for (let t = 0; t < 120; t++) disk.step();
  const restored = createDisk(1200, stars, disk.rotation);
  restored.positionStars(0.6);
  for (let i = 0; i < stars.length; i++) {
    expect(restored.X[i]).toBeCloseTo(disk.X[i], 3);
    expect(restored.Y[i]).toBeCloseTo(disk.Y[i], 3);
  }
});

// Simulate both browser strategies for Back. One resumes the frozen map,
// the other mounts a new one with the original history entry.
function resumeMap() {
  act(() => {
    window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true}));
  });
}
function finishFlight() {
  act(() => {
    frame(performance.now() + 2200);
  });
}

it('launches directly from The band and cancels without leaving a card or a return trip', () => {
  ReactDOM.render(<Galaxy />, container);
  clickButton(get('[aria-label="The band"]'));
  expect(get('.jumping')).toBeTruthy();
  expect(get('.details').hidden).toBe(true);
  escape();
  expect(get('.jumping')).toBeNull();
  expect(get('.exploring')).toBeNull();
  expect(get('.details').hidden).toBe(true);
  expect(window.history.state?.returnStar).toBeUndefined();
});

it.each(['Live', 'Music', 'The band'])(
  'reverses the trip from %s once when restoring a cached galaxy',
  (name) => {
    ReactDOM.render(<Galaxy />, container);
    clickButton(get('[aria-label="' + name + '"]'));
    if (name !== 'The band') clickButton(get('.watch'));
    markDeparture(name);
    resumeMap();
    expect(get('.jumping')).toBeNull();
    expect(get('.returning')).toBeTruthy();
    expect(get('.details').hidden).toBe(true);
    finishFlight();
    expect(get('.returning')).toBeNull();
    expect(get('main').inert).toBe(false);
    resumeMap();
    expect(get('.returning')).toBeNull();
  }
);

it('returns on a fresh mount, preserving unrelated history and skipping subsequent reloads', () => {
  window.history.replaceState({other: 7}, '', '/galaxy');
  markDeparture('Live');
  ReactDOM.render(<Galaxy />, container);
  expect(get('.returning')).toBeTruthy();
  expect(window.history.state).toEqual({other: 7});
  escape();
  expect(get('.returning')).toBeNull();
  ReactDOM.unmountComponentAtNode(container);
  ReactDOM.render(<Galaxy />, container);
  expect(get('.returning')).toBeNull();
});

it.each(['band', 'live'])(
  'cleans up the direct %s return and respects reduced motion',
  (source) => {
    window.history.replaceState(null, '', '/galaxy#from-' + source);
    reduced = true;
    ReactDOM.render(<Galaxy />, container);
    expect(get('.returning')).toBeNull();
    expect(window.location.hash).toBe('');
    expect(get('[aria-label="Resume motion"]')).toBeTruthy();
  }
);
