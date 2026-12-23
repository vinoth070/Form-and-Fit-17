import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useHomepageCms } from '../context/HomepageCmsContext';
import { COLLECTION_IMAGES, type CollectionImage } from '../data/brand';

const DEFAULT_ARRIVALS_ITEMS = COLLECTION_IMAGES.slice(8, 18);

export function HorizontalArrivals() {
  const { getSectionContent } = useHomepageCms();
  const cms = getSectionContent('new_arrivals');
  const eyebrow = cms?.eyebrow || 'Horizontal Showcase';
  const heading = cms?.heading || 'New Arrivals Edit';
  const subtitle =
    cms?.subtitle ||
    'Drag or swipe horizontally through recent in-store photographs. Tap any piece to inspect it full screen.';

  const arrivalsItems: CollectionImage[] = useMemo(
    () =>
      Array.isArray(cms?.items)
        ? [...cms!.items]
            .filter((it) => it.isPublished && it.imageUrl)
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((it, idx) => ({
              id: idx + 1,
              src: it.imageUrl || '',
              alt: it.title || it.label || `Arrival ${idx + 1}`,
              label: it.label || it.title || `Arrival ${idx + 1}`,
              categories: [],
              fabricNote: it.description || '',
              aspect: 'portrait',
            }))
        : DEFAULT_ARRIVALS_ITEMS,
    [cms]
  );

  const trackRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const dragState = useRef({ active: false, startX: 0, scrollLeft: 0, moved: false });
  const touchStartX = useRef<number | null>(null);

  const [viewerIdx, setViewerIdx] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  const scrollTrack = (dir: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(260, el.clientWidth * 0.62);
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !trackRef.current) return;
    dragState.current = {
      active: true,
      startX: e.clientX,
      scrollLeft: trackRef.current.scrollLeft,
      moved: false,
    };
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState.current.active || !trackRef.current) return;
    const dx = e.clientX - dragState.current.startX;
    if (Math.abs(dx) > 6) dragState.current.moved = true;
    trackRef.current.scrollLeft = dragState.current.scrollLeft - dx;
  };

  const onPointerUp = () => {
    dragState.current.active = false;
    setDragging(false);
  };

  const stepViewer = useCallback(
    (dir: 1 | -1) => {
      setViewerIdx((prev) => {
        if (prev === null || arrivalsItems.length === 0) return null;
        return (prev + dir + arrivalsItems.length) % arrivalsItems.length;
      });
    },
    [arrivalsItems.length]
  );

  useEffect(() => {
    if (viewerIdx === null) return;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setViewerIdx(null);
      else if (e.key === 'ArrowRight') stepViewer(1);
      else if (e.key === 'ArrowLeft') stepViewer(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewerIdx, stepViewer]);

  const activeImg: CollectionImage | null =
    viewerIdx !== null ? arrivalsItems[viewerIdx] : null;

  return (
    <section
      id="new-arrivals"
      className="border-t border-[rgba(243,237,226,0.1)] bg-[#0c0c0f] py-24 sm:py-28"
      aria-labelledby="arrivals-heading"
    >
      <div className="mx-auto max-w-[1380px] px-6 sm:px-10 lg:px-14">
        <div className="flex flex-col justify-between gap-6 pb-10 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
              {eyebrow}
            </p>
            <h2
              id="arrivals-heading"
              className="mt-3 font-display text-[clamp(2.2rem,4vw,3.4rem)] font-normal leading-[1.04] tracking-[-0.015em] text-[#f3ede2]"
            >
              {heading}
            </h2>
            <p className="mt-3 text-[14px] leading-relaxed text-[#a69e90]">{subtitle}</p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-end">
            <button
              type="button"
              onClick={() => scrollTrack(-1)}
              aria-label="Scroll new arrivals left"
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.22)] text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
            >
              <ChevronLeft size={18} strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => scrollTrack(1)}
              aria-label="Scroll new arrivals right"
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.22)] text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
            >
              <ChevronRight size={18} strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={trackRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        className={`arrivals-track flex gap-6 overflow-x-auto px-6 pb-4 sm:px-10 lg:px-14 ${
          dragging ? 'cursor-grabbing select-none' : 'cursor-grab'
        }`}
      >
        {arrivalsItems.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              if (dragState.current.moved) {
                dragState.current.moved = false;
                return;
              }
              setViewerIdx(idx);
            }}
            className="group w-[76vw] max-w-[330px] shrink-0 snap-start border-0 bg-transparent p-0 text-left sm:w-[300px] lg:w-[330px]"
            aria-label={`Open ${item.alt}`}
          >
            <div className="relative aspect-[3/4] w-full overflow-hidden border border-[rgba(243,237,226,0.1)] bg-[#141417]">
              <img
                src={item.src}
                alt={item.alt}
                loading="lazy"
                decoding="async"
                draggable={false}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
              />
            </div>
            <div className="mt-3 flex items-center justify-between border-b border-[rgba(243,237,226,0.1)] pb-2">
              <span className="text-[12px] font-medium tracking-[0.04em] text-[#f3ede2] group-hover:text-[#d8c39a]">
                {item.label}
              </span>
              <span className="text-[11px] tracking-[0.14em] text-[#a69e90] tabular-nums">
                {String(item.id).padStart(2, '0')}
              </span>
            </div>
          </button>
        ))}
      </div>

      {/* Swipeable full-screen viewer */}
      {activeImg && viewerIdx !== null && (
        <div
          className="fixed inset-0 z-[135] flex flex-col items-center justify-center bg-black/92 p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={activeImg.alt}
          onClick={(e) => {
            if (e.target === e.currentTarget) setViewerIdx(null);
          }}
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
            const dx = endX - touchStartX.current;
            if (Math.abs(dx) > 40) stepViewer(dx < 0 ? 1 : -1);
            touchStartX.current = null;
          }}
        >
          <div className="mb-4 flex w-full max-w-[1000px] items-center justify-between">
            <p className="m-0 text-[12px] uppercase tracking-[0.18em] text-[#d8c39a] tabular-nums">
              {String(viewerIdx + 1).padStart(2, '0')} /{' '}
              {String(arrivalsItems.length).padStart(2, '0')} · {activeImg.label}
            </p>
            <button
              ref={closeRef}
              type="button"
              onClick={() => setViewerIdx(null)}
              aria-label="Close image viewer"
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.28)] text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
            >
              <X size={18} strokeWidth={1.6} />
            </button>
          </div>

          <div className="flex w-full max-w-[1000px] flex-1 items-center justify-center gap-3 sm:gap-6">
            <button
              type="button"
              onClick={() => stepViewer(-1)}
              aria-label="Previous image"
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.25)] bg-[#0f0f11] text-[#f3ede2] hover:border-[#d8c39a] hover:text-[#d8c39a]"
            >
              <ChevronLeft size={20} strokeWidth={1.5} />
            </button>
            <div className="flex max-h-[76vh] flex-1 items-center justify-center overflow-hidden border border-[rgba(243,237,226,0.12)] bg-[#0f0f11]">
              <img
                src={activeImg.src}
                alt={activeImg.alt}
                referrerPolicy="no-referrer"
                className="max-h-[76vh] w-auto max-w-full object-contain"
              />
            </div>
            <button
              type="button"
              onClick={() => stepViewer(1)}
              aria-label="Next image"
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.25)] bg-[#0f0f11] text-[#f3ede2] hover:border-[#d8c39a] hover:text-[#d8c39a]"
            >
              <ChevronRight size={20} strokeWidth={1.5} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
