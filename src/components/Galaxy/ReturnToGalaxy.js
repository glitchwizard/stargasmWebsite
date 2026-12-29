import React, {useEffect} from 'react';
import {returnToGalaxy} from './navigation';

export default function ReturnToGalaxy({onClose = returnToGalaxy, onEscape = onClose}) {
  useEffect(() => {
    function close(event) {
      if (event.key === 'Escape') onEscape();
    }
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [onEscape]);

  return (
    <button
      type="button"
      className="return-to-galaxy"
      onClick={onClose}
      aria-label="Close and return to galaxy"
      title="Return to galaxy"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        aria-hidden="true"
      >
        <path d="m5 5 14 14M5 19 19 5" />
      </svg>
    </button>
  );
}
