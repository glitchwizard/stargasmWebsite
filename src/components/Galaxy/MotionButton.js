import React from 'react';

export default function MotionButton({paused, onClick}) {
  return (
    <button
      className="scene-motion"
      type="button"
      onClick={onClick}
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
  );
}
