'use client';

import { useEffect, useState } from 'react';
import { CloseIcon } from './icons';

export interface LightboxPhoto {
  url: string;
  label: string;
}

export function PhotoLightbox({
  photos,
  initialIndex = 0,
  onClose,
}: {
  photos: LightboxPhoto[];
  initialIndex?: number;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(initialIndex);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft') {
        setIndex((current) => (current - 1 + photos.length) % photos.length);
      }
      if (event.key === 'ArrowRight') {
        setIndex((current) => (current + 1) % photos.length);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, photos.length]);

  const active = photos[index];
  if (!active) return null;

  return (
    <div className="lightbox-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="lightbox-content" onClick={(event) => event.stopPropagation()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={active.url} alt={active.label} />
        <div className="lightbox-bar">
          {photos.length > 1 && (
            <button
              type="button"
              className="button button-secondary button-sm"
              onClick={() => setIndex((current) => (current - 1 + photos.length) % photos.length)}
            >
              Prev
            </button>
          )}
          <span>
            {active.label} {photos.length > 1 ? `(${index + 1} / ${photos.length})` : ''}
          </span>
          {photos.length > 1 && (
            <button
              type="button"
              className="button button-secondary button-sm"
              onClick={() => setIndex((current) => (current + 1) % photos.length)}
            >
              Next
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close photo preview"
          >
            <CloseIcon size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
