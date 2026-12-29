import React, {useLayoutEffect, useRef, useState} from 'react';
import logo from '../../assets/2018-02-18---Stargasm-logo2_02.png';
import createGalaxy from './createGalaxy';
import {bandColor, artworkColor} from './tunnel';
import {loadPortraits} from './portraits';
import './Galaxy.css';

const destinations = [
  {
    name: 'The band',
    tone: '#ff92de',
    rgb: bandColor,
    light: '255,176,223',
    title: 'Stargasm',
    text: 'One foot in the rehearsal room, the other somewhere past Saturn.',
    page: 'band',
    action: 'Meet the band',
  },
  {
    name: 'Music',
    tone: '#79edff',
    rgb: '12,168,255',
    light: '135,248,255',
    title: 'Day Dreamer',
    text: 'Hear Stargasm play “Day Dreamer” in a live session at Myna Bird.',
    action: 'Watch the session',
  },
  {
    name: 'Live',
    tone: '#81bfff',
    rgb: '46,93,255',
    light: '153,222,255',
    title: 'Live at Myna Bird',
    text: 'Watch Stargasm perform “Day Dreamer” live at Myna Bird.',
    action: 'Watch the session',
  },
  {
    name: 'Artwork',
    tone: '#e3abff',
    rgb: artworkColor,
    light: '248,189,255',
    title: 'Art gallery',
    text: 'Explore six works in orbit, including two takes on the Stargasm logo.',
    page: 'artwork',
    action: 'Enter gallery',
  },
];

const sessionPage = '/?from=galaxy';

export default function Galaxy({onLand, returnFlight}) {
  const root = useRef(null);
  const engine = useRef(null);
  const close = useRef(null);
  const [selection, setSelection] = useState(null);
  const selected = selection && selection.destination;

  // React owns the controls and the card. The canvas positions the stars
  // and their hit targets every frame without re-rendering the page.
  useLayoutEffect(() => {
    const galaxy = createGalaxy(root.current, destinations, setSelection, returnFlight);
    engine.current = galaxy;
    return () => {
      galaxy.destroy();
      engine.current = null;
    };
  }, [returnFlight]);

  useLayoutEffect(() => {
    if (!selection) return;
    engine.current.locatePanel();
    if (selection.keyboard) close.current.focus({preventScroll: true});
  }, [selection]);

  function depart(event) {
    // Allow the browser to handle opening a link in a new tab as usual.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)
      return;
    const href = event.currentTarget.href;
    if (selected.page && !onLand) return;
    if (selected.page === 'band') loadPortraits();
    const arrive = selected.page
      ? (flight) => onLand(selected.page, flight)
      : () => window.location.assign(href);
    if (engine.current.fly(arrive)) event.preventDefault();
  }

  return (
    <main ref={root} id="sg-atlas" aria-label="Stargasm interactive galaxy">
      <canvas className="space" aria-hidden="true"></canvas>
      <div className="instrument" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.3">
          <ellipse cx="16" cy="16" rx="16" ry="6" transform="rotate(-38 16 16)" />
          <circle cx="16" cy="16" r="10.7" strokeDasharray="45 5 12 5" />
          <path
            d="M16 8Q17 15 23 16Q17 17 16 24Q15 17 9 16Q15 15 16 8"
            fill="currentColor"
            stroke="none"
          />
          <circle cx="25" cy="10" r="2" fill="currentColor" stroke="none" />
        </svg>
        Galaxy map
      </div>

      <h1 className="mark">
        <img alt="Stargasm" src={logo} />
      </h1>
      <button className="motion" type="button" aria-label="Pause motion">
        <svg className="pause" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M8.8 6v12M15.2 6v12"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="2.6"
          />
        </svg>
        <svg className="resume" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 5Q7 3 9 4L20 11Q21 12 20 13L9 20Q7 21 7 19Z" fill="currentColor" />
        </svg>
      </button>

      <nav aria-label="Explore Stargasm" className="worlds">
        {destinations.map((d) => (
          <button
            key={d.name}
            className="planet"
            type="button"
            aria-label={d.name}
            aria-expanded={selected === d}
            aria-controls="sg-data"
          >
            <span className="star-name" aria-hidden="true" style={{'--tone': d.tone}}>
              {d.name}
            </span>
          </button>
        ))}
      </nav>
      <div className="guide" aria-hidden="true">
        <svg
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        >
          <path d="M4 3l6.4 17 2.3-7.3L20 10zM14.6 14.6L21 21" />
        </svg>
        <span className="fine">
          Drag to orbit · Scroll to zoom<span className="hint">Hover bright points</span>
        </span>
        <span className="coarse">
          Drag to orbit · Pinch to zoom<span className="hint">Tap bright points</span>
        </span>
      </div>
      <div className="axes" aria-hidden="true">
        <div>
          <i>AZ</i> <b className="bearing"></b>
        </div>
        <div>
          <i>EL</i> <b className="pitch"></b>
        </div>
      </div>

      <section
        id="sg-data"
        className="details"
        hidden={!selected}
        aria-label="Star information"
        style={{'--tone': selected && selected.tone}}
      >
        <button
          className="close"
          ref={close}
          aria-label="Close information"
          type="button"
          onClick={() => engine.current.dismiss()}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="m5 5 14 14M5 19 19 5" />
          </svg>
        </button>

        {selected && (
          <>
            <div className="tag">{selected.name}</div>
            <h2>{selected.title}</h2>
            {selected.page === 'artwork' && (
              <img
                src={logo}
                alt="Stargasm neon wordmark"
                onLoad={() => engine.current?.locatePanel()}
              />
            )}
            <p>{selected.text}</p>
            <a
              className="watch"
              href={selected.page ? '/galaxy/' + selected.page : sessionPage}
              onClick={depart}
            >
              {selected.action}
            </a>
          </>
        )}
      </section>
    </main>
  );
}
