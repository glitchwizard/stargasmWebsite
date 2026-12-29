import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';
import Explorer from './Explorer';
import createBandScene from './bandScene';
import createGalaxy from './createGalaxy';

jest.mock('./bandScene');
jest.mock('./createGalaxy');

let host, scene;
beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
  scene = {setPaused: jest.fn(), destroy: jest.fn(), setDeparture: jest.fn()};
  createBandScene.mockReturnValue(scene);
  createGalaxy.mockReturnValue({destroy: jest.fn()});
  window.matchMedia = () => Object.assign(new EventTarget(), {matches: false});
});
afterEach(() => {
  act(() => {
    ReactDOM.unmountComponentAtNode(host);
  });
  host.remove();
  window.history.replaceState(null, '', '/galaxy');
  delete window.matchMedia;
  jest.clearAllMocks();
});

it.each(['Escape', 'Close', 'Back'])(
  'keeps the bio on screen for the reverse flight on %s',
  (action) => {
    window.history.replaceState(null, '', '/galaxy/band');
    act(() => {
      ReactDOM.render(<Explorer />, host);
    });
    act(() => {
      if (action === 'Escape')
        document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
      if (action === 'Close') host.querySelector('.return-to-galaxy').click();
      if (action === 'Back') {
        window.history.replaceState({returnStar: 'The band'}, '', '/galaxy');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    });
    expect(window.location.pathname).toBe(action === 'Back' ? '/galaxy' : '/');
    expect(host.querySelector('article')).toBeTruthy();
    expect(createGalaxy).not.toHaveBeenCalled();
    const done = scene.setDeparture.mock.calls.slice(-1)[0][0];
    const flight = {stars: [{x: 0.01, y: 0.02}]};
    act(() => done(flight));
    expect(createGalaxy.mock.calls[0][3]).toBe(flight);
    expect(scene.destroy).toHaveBeenCalledTimes(1);
  }
);
