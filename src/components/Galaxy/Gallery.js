import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import logo from '../../assets/2018-02-18---Stargasm-logo2_02.png';
import ReturnToGalaxy from './ReturnToGalaxy';
import MotionButton from './MotionButton';
import {artworks} from './galleryArt';
import createGalleryScene, {indexOfSlot, nearestSlot} from './galleryScene';
import {clamp} from './math';
import './Gallery.css';

function Arrow({back, onClick}) {
  return (
    <button
      type="button"
      className="gallery-arrow"
      aria-label={back ? 'Previous artwork' : 'Next artwork'}
      onClick={onClick}
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.55"
        aria-hidden="true"
      >
        <path d={back ? 'M14 5l-7 7 7 7' : 'M10 5l7 7-7 7'} />
      </svg>
    </button>
  );
}

export default function Gallery({flight, leaving, onReturn, onClose}) {
  const root = useRef(null);
  const scene = useRef(null);
  const drag = useRef(null);
  const skipClick = useRef(false);
  const [paused, setPaused] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const [view, setView] = useState({slot: 0, detail: false});
  const {slot, detail} = view;
  const index = indexOfSlot(slot);
  const current = artworks[index];

  useLayoutEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setPaused(media.matches);
    media.addEventListener('change', change);
    scene.current = createGalleryScene(root.current, flight);
    return () => {
      scene.current.destroy();
      media.removeEventListener('change', change);
    };
  }, [flight]);
  useLayoutEffect(() => scene.current.setPaused(paused), [paused, flight]);
  useLayoutEffect(() => scene.current.setView(view.slot, view.detail), [view, flight]);
  useLayoutEffect(() => {
    root.current.inert = !!leaving;
    scene.current.setDeparture(leaving ? onReturn : null);
  }, [leaving, onReturn, flight]);

  function step(delta) {
    setView((prev) => ({slot: prev.slot + delta, detail: delta !== 0 && prev.detail}));
  }
  function inspect(i) {
    setView({slot: nearestSlot(scene.current.position(), i), detail: !detail});
  }
  useEffect(() => {
    function key(e) {
      if (leaving || e.altKey || e.metaKey || e.ctrlKey || drag.current) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        step(e.key === 'ArrowLeft' ? -1 : 1);
      }
    }
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [leaving]);

  function grab(e) {
    if (e.button !== 0 || drag.current) return;
    skipClick.current = false;
    if (detail) return;
    e.target.setPointerCapture(e.pointerId);
    drag.current = {
      id: e.pointerId,
      start: e.clientX,
      angle: scene.current.position(),
      span: clamp(e.currentTarget.clientWidth * 0.28, 100, 340),
      last: e.clientX,
      stamp: e.timeStamp,
      speed: 0,
    };
  }
  function move(e) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = d.start - e.clientX;
    if (!skipClick.current && Math.abs(dx) < 5) return;
    skipClick.current = true;
    const elapsed = e.timeStamp - d.stamp;
    if (elapsed > 0) d.speed = (d.last - e.clientX) / elapsed;
    d.last = e.clientX;
    d.stamp = e.timeStamp;
    scene.current.drag(d.angle + dx / d.span);
  }
  function release(e) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!skipClick.current) return;
    const flick =
      e.type === 'pointerup' && e.timeStamp - d.stamp < 85
        ? clamp((d.speed * 110) / d.span, -0.8, 0.8)
        : 0;
    setView({slot: Math.round(scene.current.position() + flick), detail: false});
  }

  return (
    <main className="gallery-page" ref={root} style={{'--tint': current.tone}}>
      <canvas aria-hidden="true" />
      <img hidden src={logo} alt="" />
      <ReturnToGalaxy onClose={onClose} onEscape={detail ? () => step(0) : onClose} />
      <h1>
        <svg
          width="25"
          height="25"
          viewBox="0 0 32 32"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          aria-hidden="true"
        >
          <ellipse cx="16" cy="16" rx="16" ry="6" transform="rotate(-38 16 16)" />
          <path
            d="M16 5Q17 14 25 16Q17 18 16 27Q15 18 7 16Q15 14 16 5"
            fill="currentColor"
            stroke="none"
          />
          <circle cx="26" cy="5" r="1.9" fill="currentColor" />
        </svg>
        Art gallery
      </h1>
      <MotionButton paused={paused} onClick={() => setPaused(!paused)} />
      <div
        className="gallery-stage"
        data-detail={detail}
        role="group"
        aria-label="Artwork in orbit"
        onPointerDown={grab}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onClickCapture={(e) => {
          if (e.detail && skipClick.current) e.stopPropagation();
        }}
      >
        {artworks.map((a, i) => (
          <button
            key={a.name}
            type="button"
            aria-label={detail && i === index ? 'Return to orbit' : 'Enlarge ' + a.name}
            disabled={detail && i !== index}
            aria-hidden={detail && i !== index}
            onClick={() => inspect(i)}
          />
        ))}
      </div>
      <div className="gallery-caption">
        <div className="gallery-title" aria-live="polite" aria-atomic="true">
          <div className="gallery-index">
            {String(index + 1).padStart(2, '0')} <span /> {String(artworks.length).padStart(2, '0')}
          </div>
          <h2>{current.name}</h2>
        </div>
        <Arrow back onClick={() => step(-1)} />
        <Arrow onClick={() => step(1)} />
        {detail ? (
          <button type="button" className="gallery-back" onClick={() => step(0)}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              stroke="currentColor"
              fill="none"
              aria-hidden="true"
            >
              <path d="M6 1v5H1M10 1v5h5M1 10h5v5m9-5h-5v5" />
            </svg>
            Back to orbit
          </button>
        ) : (
          <p>
            <span className="gallery-mouse">Drag to orbit · Click to enlarge</span>
            <span className="gallery-touch">Swipe to orbit · Tap to enlarge</span>
          </p>
        )}
      </div>
    </main>
  );
}
