import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';
import Band from './Band';
import createBandScene from './bandScene';

jest.mock('./bandScene');

it('keeps the bio readable with motion off and releases the scene when leaving', () => {
  const scene = {setDeparture: jest.fn(), setPaused: jest.fn(), destroy: jest.fn()};
  createBandScene.mockReturnValue(scene);
  window.matchMedia = () => Object.assign(new EventTarget(), {matches: true});
  const host = document.body.appendChild(document.createElement('div'));
  try {
    ReactDOM.render(<Band />, host);
    expect(host.querySelector('article h1').textContent).toBe('Stargasm');
    expect(host.querySelector('article').textContent).toContain('Day Dreamer');
    expect(scene.setPaused).toHaveBeenCalledWith(true);
    act(() => {
      host.querySelector('[aria-label="Resume motion"]').click();
    });
    expect(scene.setPaused).toHaveBeenLastCalledWith(false);
  } finally {
    ReactDOM.unmountComponentAtNode(host);
    host.remove();
    delete window.matchMedia;
  }
  expect(scene.destroy).toHaveBeenCalledTimes(1);
});
