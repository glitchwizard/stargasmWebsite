import React from 'react';
import ReactDOM from 'react-dom';
import App from './App';

// jsdom doesn't implement the canvas context used by the particle animation.
jest.mock('react-particles-js', () => () => null);

it('starts the ready player and switches the volume icon when muted', () => {
  const div = document.body.appendChild(document.createElement('div'));
  const app = ReactDOM.render(<App />, div);
  const player = {
    playVideo: jest.fn().mockReturnThis(),
    setVolume: jest.fn(),
    isMuted: jest.fn().mockReturnValue(false),
    mute: jest.fn(),
  };

  const timer = jest.spyOn(window, 'setTimeout');
  try {
    app._onReady({target: player});
    expect(timer).not.toHaveBeenCalledWith(player, expect.any(Number));
    expect(player.playVideo).toHaveBeenCalledTimes(1);
    expect(player.setVolume).toHaveBeenCalledWith(20);

    const icon = div.querySelector('#unMuteButtonIcon');
    expect(icon.getAttribute('src')).toBe('/assets/speakerIcon.svg');
    icon.click();
    expect(player.mute).toHaveBeenCalledTimes(1);
    expect(icon.getAttribute('src')).toBe('/assets/muteIcon.svg');
  } finally {
    timer.mockRestore();
    ReactDOM.unmountComponentAtNode(div);
    div.remove();
  }
});
