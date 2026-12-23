import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useHomepageCms } from '../context/HomepageCmsContext';
import { ACCESSORIES_INSPIRATION } from '../data/brand';

export function AccessoriesSection() {
  const { getSectionContent } = useHomepageCms();
  const cms = getSectionContent('accessories');
  const eyebrow = cms?.eyebrow || 'Style Details';
  const heading = cms?.heading || 'COMPLETE YOUR STYLE';
  const subtitle =
    cms?.subtitle ||
    'Illustrative sample imagery only — not confirmed store inventory. Availability may vary in store.';
  const categoriesLine = cms?.body || 'Belts · Perfumes · Wallets · Caps · Sunglasses';

  const items = useMemo(
    () =>
      Array.isArray(cms?.items)
        ? [...cms!.items]
            .filter((it) => it.isPublished)
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((it) => ({
              id: it.id,
              category: it.category || 'Accessory',
              title: it.title,
              note: it.description || '',
              image: it.imageUrl || '',
            }))
        : ACCESSORIES_INSPIRATION,
    [cms]
  );

  const sectionRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  const [visible, setVisible] = useState(false);
  const [viewerIdx, setViewerIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduced) {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const stepViewer = useCallback(
    (dir: 1 | -1) => {
      setViewerIdx((prev) => {
        if (prev === null || items.length === 0) return null;
        return (prev + dir + items.length) % items.length;
      });
    },
    [items.length]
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

  const activeItem = viewerIdx !== null ? items[viewerIdx] : null;

  return (
    <section
      id="accessories"
      ref={sectionRef}
      className="border-t border-[rgba(243,237,226,0.1)] bg-[#0d0d10] py-24 sm:py-32"
      aria-labelledby="accessories-heading"
    >
      <div className="mx-auto max-w-[1380px] px-6 sm:px-10 lg:px-14">
        <div className="flex flex-col justify-between gap-6 border-b border-[rgba(243,237,226,0.12)] pb-10 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
              {eyebrow}
            </p>
            <h2
              id="accessories-heading"
              className="mt-3 font-display text-[clamp(2.2rem,4vw,3.4rem)] font-normal leading-[1.05] tracking-[-0.015em] text-[#f3ede2]"
            >
              {heading}
            </h2>
            <p className="mt-4 text-[14px] leading-relaxed text-[#a69e90]">{subtitle}</p>
          </div>
          <p className="m-0 text-[12px] tracking-[0.12em] text-[#a69e90]">{categoriesLine}</p>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setViewerIdx(idx)}
              aria-label={`Enlarge ${item.title} illustrative sample`}
              className={`reveal-fade group flex cursor-pointer flex-col border-0 bg-transparent p-0 text-left ${
                visible ? 'is-visible' : ''
              } ${idx === 4 ? 'sm:col-span-2 lg:col-span-1' : ''}`}
              style={{ transitionDelay: `${idx * 80}ms` }}
            >
              {item.image && (
                <div className="relative aspect-[4/3] w-full overflow-hidden border border-[rgba(243,237,226,0.1)] bg-[#141417]">
                  <img
                    src={item.image}
                    alt={`Illustrative sample: ${item.title.toLowerCase()}`}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                  />
                </div>
              )}
              <div className="mt-4 w-full border-b border-[rgba(243,237,226,0.1)] pb-4">
                <p className="m-0 text-[10px] font-medium uppercase tracking-[0.18em] text-[#d8c39a]">
                  {item.category} · Sample Visual
                </p>
                <h3 className="mt-1.5 font-display text-[26px] font-normal leading-tight text-[#f3ede2] transition-colors group-hover:text-[#d8c39a]">
                  {item.title}
                </h3>
                <p className="mt-2 text-[13px] leading-relaxed text-[#a69e90]">{item.note}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Click-to-enlarge Accessory Viewer */}
      {activeItem && viewerIdx !== null && (
        <div
          className="fixed inset-0 z-[135] flex flex-col items-center justify-center bg-black/92 p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeItem.title} illustrative sample`}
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
          <div className="mb-4 flex w-full max-w-[960px] items-center justify-between gap-4">
            <p className="m-0 text-[12px] uppercase tracking-[0.18em] text-[#d8c39a] tabular-nums">
              {activeItem.title} · Illustrative Sample Only ({viewerIdx + 1}/{items.length})
            </p>
            <button
              ref={closeRef}
              type="button"
              onClick={() => setViewerIdx(null)}
              aria-label="Close accessory viewer"
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.28)] text-[#f3ede2] hover:border-[#d8c39a] hover:text-[#d8c39a]"
            >
              <X size={18} strokeWidth={1.6} />
            </button>
          </div>
          <div className="flex w-full max-w-[960px] items-center justify-center gap-3 sm:gap-6">
            <button
              type="button"
              onClick={() => stepViewer(-1)}
              aria-label="Previous accessory sample"
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.25)] bg-[#0f0f11] text-[#f3ede2] hover:border-[#d8c39a] hover:text-[#d8c39a]"
            >
              <ChevronLeft size={20} strokeWidth={1.5} />
            </button>
            <div className="overflow-hidden border border-[rgba(243,237,226,0.14)] bg-[#0f0f11]">
              <img
                src={activeItem.image}
                alt={`Illustrative sample: ${activeItem.title.toLowerCase()}`}
                referrerPolicy="no-referrer"
                className="max-h-[72vh] w-auto max-w-full object-contain"
              />
            </div>
            <button
              type="button"
              onClick={() => stepViewer(1)}
              aria-label="Next accessory sample"
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.25)] bg-[#0f0f11] text-[#f3ede2] hover:border-[#d8c39a] hover:text-[#d8c39a]"
            >
              <ChevronRight size={20} strokeWidth={1.5} />
            </button>
          </div>
          <p className="mt-4 text-center text-[12px] text-[#a69e90]">
            Illustrative styling example only. Ask in store for current accessory selection.
          </p>
        </div>
      )}
    </section>
  );
}
