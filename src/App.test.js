import React from 'react';
import ReactDOM from 'react-dom';
import {findRenderedComponentWithType} from 'react-dom/test-utils';
import YouTube from 'react-youtube';
import App from './App';

// jsdom doesn't implement the canvas context used by the particle animation.
jest.mock('react-particles-js', () => () => null);

let div;
let youtube;
let player;

beforeEach(() => {
  div = document.body.appendChild(document.createElement('div'));
  const app = ReactDOM.render(<App />, div);
  youtube = findRenderedComponentWithType(app, YouTube);
  player = {
    playVideo: jest.fn().mockReturnThis(),
    pauseVideo: jest.fn(),
    setVolume: jest.fn(),
    isMuted: jest.fn().mockReturnValue(false),
    mute: jest.fn(),
  };
});

afterEach(() => {
  jest.restoreAllMocks();
  ReactDOM.unmountComponentAtNode(div);
  div.remove();
});

it('starts the ready player and switches the volume icon when muted', () => {
  const timer = jest.spyOn(window, 'setTimeout');
  youtube.props.onReady({target: player});
  expect(timer).not.toHaveBeenCalledWith(player, expect.any(Number));
  expect(player.playVideo).toHaveBeenCalledTimes(1);
  expect(player.setVolume).toHaveBeenCalledWith(20);

  const icon = div.querySelector('#unMuteButtonIcon');
  expect(icon.getAttribute('src')).toBe('/assets/speakerIcon.svg');
  icon.click();
  expect(player.mute).toHaveBeenCalledTimes(1);
  expect(icon.getAttribute('src')).toBe('/assets/muteIcon.svg');
});

it('keeps the same pulsing logo compact through pauses and restores it when playback ends', () => {
  const overlay = div.querySelector('.AppText');
  const logo = overlay.querySelector('.App-logo');
  const label = overlay.querySelector('.callToAction');
  const play = div.querySelector('#playButtonIcon');
  const expectCompact = compact => {
    expect(overlay.classList.contains('AppText--compact')).toBe(compact);
    expect(label.getAttribute('aria-hidden')).toBe(String(compact));
    expect(div.querySelector('.App-logo')).toBe(logo);
    expect(logo.closest('[aria-hidden="true"]')).toBeNull();
  };

  expect(label.textContent).toContain('LISTEN TO');
  expectCompact(false);
  expect(youtube.props.opts.playerVars.loop).toBeFalsy();
  expect(youtube.props.opts.playerVars.playlist).toBeUndefined();

  youtube.props.onReady({target: player});
  youtube.props.onPause();
  expectCompact(false);
  play.click();
  expect(player.playVideo).toHaveBeenCalledTimes(2);
  expectCompact(false);

  youtube.props.onPlay();
  expectCompact(true);
  play.click();
  expect(player.pauseVideo).toHaveBeenCalledTimes(1);
  youtube.props.onPause();
  expectCompact(true);
  youtube.props.onPlay();
  expectCompact(true);
  youtube.props.onEnd();
  expectCompact(false);
  expect(player.playVideo).toHaveBeenCalledTimes(2);

  play.click();
  expect(player.playVideo).toHaveBeenCalledTimes(3);
  youtube.props.onPlay();
  expectCompact(true);
});
