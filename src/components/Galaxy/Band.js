import React, {useLayoutEffect, useRef, useState} from 'react';
import createBandScene from './bandScene';
import './Band.css';

export default function Band({flight, children, leaving, onReturn}) {
  const page = useRef(null);
  const scene = useRef(null);
  const [paused, setPaused] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  useLayoutEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setPaused(media.matches);
    media.addEventListener('change', onChange);
    scene.current = createBandScene(page.current, flight);
    return () => {
      scene.current.destroy();
      media.removeEventListener('change', onChange);
    };
  }, [flight]);

  useLayoutEffect(() => {
    scene.current.setPaused(paused);
  }, [paused]);

  useLayoutEffect(() => {
    scene.current.setDeparture(leaving ? onReturn : null);
  }, [leaving, onReturn]);

  return (
    <main className="band-page" ref={page}>
      {children}
      <canvas className="band-sky" aria-hidden="true" />
      <div
        className="band-art"
        role="img"
        aria-label="Particle portraits of the two members of Stargasm beneath a ringed planet"
      />
      <article className="band-story">
        <div className="band-label">
          <svg
            width="29"
            height="29"
            viewBox="0 0 32 32"
            fill="none"
            stroke="currentColor"
            aria-hidden="true"
          >
            <circle cx="16" cy="16" r="10.5" />
            <ellipse cx="16" cy="16" rx="17" ry="5" transform="rotate(-33 16 16)" />
            <path
              fill="currentColor"
              stroke="none"
              d="M16 8Q17 15 23 16Q17 17 16 24Q15 17 9 16Q15 15 16 8"
            />
          </svg>
          The band
        </div>
        <h1>Stargasm</h1>
        <p className="band-intro">
          We’re Stargasm. One foot in the rehearsal room, the other somewhere past Saturn.
        </p>
        <p>
          We live for the split second when one of us takes a turn nobody rehearsed. For a beat, the
          song could go anywhere. Then the rest of us follow.
        </p>
        <p>
          If you’re meeting us for the first time, start with our live session at Myna Bird. We
          played <em>“Day Dreamer,”</em> and for a few minutes you’re right there in the room with
          us.
        </p>
      </article>
      <button
        className="band-motion"
        type="button"
        onClick={() => setPaused(!paused)}
        aria-label={paused ? 'Resume motion' : 'Pause motion'}
      >
        <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true">
          {paused ? (
            <path d="M7 5Q7 3 9 4L20 11Q21 12 20 13L9 20Q7 21 7 19Z" fill="currentColor" />
          ) : (
            <path
              d="M8.8 6v12M15.2 6v12"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="2.6"
            />
          )}
        </svg>
      </button>
    </main>
  );
}
