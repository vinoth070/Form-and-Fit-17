import { ChevronLeft, ChevronRight, Ruler, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface LightboxItem {
  id: string | number;
  src: string;
  alt: string;
  label: string;
  note?: string;
}

interface ImageLightboxProps {
  items: LightboxItem[];
  index: number | null;
  onChangeIndex: (next: number) => void;
  onClose: () => void;
  kickerPrefix?: string;
  onOpenSizeGuide?: () => void;
}

export function ImageLightbox({
  items,
  index,
  onChangeIndex,
  onClose,
  kickerPrefix,
  onOpenSizeGuide,
}: ImageLightboxProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const touchStartX = useRef<number | null>(null);
  const [zoomed, setZoomed] = useState(false);

  const isOpen = index !== null && items.length > 0 && Boolean(items[index]);
  const active = isOpen && index !== null ? items[index] : null;

  useEffect(() => {
    setZoomed(false);
  }, [index]);

  useEffect(() => {
    if (!isOpen || index === null) return;
    closeRef.current?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') onChangeIndex((index + 1) % items.length);
      else if (e.key === 'ArrowLeft')
        onChangeIndex((index - 1 + items.length) % items.length);
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, index, items.length, onChangeIndex, onClose]);

  if (!active || index === null) return null;

  const step = (dir: 1 | -1) => {
    onChangeIndex((index + dir + items.length) % items.length);
  };

  return (
    <div
      className="fixed inset-0 z-[145] flex flex-col items-center justify-center bg-black/94 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label={active.alt}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onTouchStart={(e) => {
        if (zoomed) return;
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (zoomed || touchStartX.current === null) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
        const dx = endX - touchStartX.current;
        if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
        touchStartX.current = null;
      }}
    >
      <div className="mb-4 flex w-full max-w-[1060px] items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="m-0 truncate text-[12px] uppercase tracking-[0.18em] text-[#d8c39a] tabular-nums">
            {kickerPrefix ? `${kickerPrefix} · ` : ''}
            {String(index + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')} ·{' '}
            {active.label}
          </p>
          {active.note && (
            <p className="mt-1 truncate text-[12px] text-[#a69e90]">{active.note}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {onOpenSizeGuide && (
            <button
              type="button"
              onClick={onOpenSizeGuide}
              aria-label="Open size and fit guide"
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-[rgba(216,195,154,0.42)] px-4 text-[11px] font-medium uppercase tracking-[0.12em] text-[#d8c39a] transition-colors hover:border-[#d8c39a] hover:bg-[rgba(216,195,154,0.12)]"
            >
              <Ruler size={15} strokeWidth={1.6} aria-hidden="true" />
              <span className="hidden sm:inline">Size Guide</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            aria-label={zoomed ? 'Zoom out image' : 'Zoom in image'}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.28)] text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
          >
            {zoomed ? <ZoomOut size={17} strokeWidth={1.6} /> : <ZoomIn size={17} strokeWidth={1.6} />}
          </button>

          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close image viewer"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.28)] text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>
      </div>

      <div className="relative flex w-full max-w-[1060px] flex-1 items-center justify-center gap-3 sm:gap-6">
        {items.length > 1 && (
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label="Previous image"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.25)] bg-[#0f0f11] text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
          >
            <ChevronLeft size={20} strokeWidth={1.5} />
          </button>
        )}

        <div
          className={`flex max-h-[75vh] flex-1 items-center justify-center overflow-auto border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] ${
            zoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
          }`}
          onClick={() => setZoomed((z) => !z)}
        >
          <img
            src={active.src}
            alt={active.alt}
            referrerPolicy="no-referrer"
            className={`max-h-[75vh] w-auto max-w-full object-contain transition-transform duration-500 ease-out ${
              zoomed ? 'scale-[1.7] cursor-zoom-out' : 'scale-100 cursor-zoom-in'
            }`}
          />
        </div>

        {items.length > 1 && (
          <button
            type="button"
            onClick={() => step(1)}
            aria-label="Next image"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.25)] bg-[#0f0f11] text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
          >
            <ChevronRight size={20} strokeWidth={1.5} />
          </button>
        )}
      </div>

      <p className="mt-3 text-center text-[11px] uppercase tracking-[0.16em] text-[#a69e90]">
        Click image to zoom · Swipe or use arrow keys to browse
      </p>
    </div>
  );
}
