import { ArrowUpRight, ChevronLeft, ChevronRight, Ruler, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useHomepageCms } from '../context/HomepageCmsContext';
import { COLLECTION_IMAGES } from '../data/brand';
import type { SizeGuideTab } from './SizeFitGuideModal';

interface GalleryEntry {
  id: string | number;
  src: string;
  alt: string;
  label: string;
  categories: string[];
}

interface CollectionGalleryProps {
  onOpenSizeGuide: (tab?: SizeGuideTab) => void;
}

export function CollectionGallery({ onOpenSizeGuide }: CollectionGalleryProps) {
  const { getSectionContent } = useHomepageCms();
  const cms = getSectionContent('collection_gallery');

  const galleryImages: GalleryEntry[] = useMemo(() => {
    if (cms && Array.isArray(cms.items)) {
      return cms.items
        .filter((it) => it.isPublished !== false && Boolean(it.imageUrl))
        .map((it, idx) => ({
          id: it.id || idx + 1,
          src: it.imageUrl || '',
          alt: it.title || it.label || 'FORM & FIT Collection',
          label: it.label || it.title || 'Collection Look',
          categories: (it.category || '')
            .split(',')
            .map((c) => c.trim().toUpperCase())
            .filter(Boolean),
        }));
    }
    return COLLECTION_IMAGES.map((img) => ({
      id: img.id,
      src: img.src,
      alt: img.alt,
      label: img.label,
      categories: img.categories as string[],
    }));
  }, [cms]);

  const helixSubset = useMemo(
    () => (cms ? galleryImages : galleryImages.slice(0, 10)),
    [cms, galleryImages]
  );

  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [helixOffset, setHelixOffset] = useState(0);
  const [manualOffset, setManualOffset] = useState(0);

  const sectionRef = useRef<HTMLElement | null>(null);
  const helixWrapRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  // Scroll-linked helix rotation (respects prefers-reduced-motion)
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduced) return;

    let raf = 0;
    const updateHelix = () => {
      raf = 0;
      const el = helixWrapRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const total = Math.max(1, rect.height + vh);
      const progress = Math.max(0, Math.min(1, (vh - rect.top) / total));
      setHelixOffset(progress * 260);
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(updateHelix);
    };
    updateHelix();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const openLightbox = useCallback((idx: number) => {
    setLightboxIdx(idx);
  }, []);

  const closeLightbox = useCallback(() => {
    setLightboxIdx(null);
  }, []);

  const stepLightbox = useCallback(
    (dir: 1 | -1) => {
      setLightboxIdx((prev) => {
        if (prev === null || galleryImages.length === 0) return null;
        return (prev + dir + galleryImages.length) % galleryImages.length;
      });
    },
    [galleryImages.length]
  );

  useEffect(() => {
    if (lightboxIdx === null) return;
    closeBtnRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowRight') stepLightbox(1);
      else if (e.key === 'ArrowLeft') stepLightbox(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, closeLightbox, stepLightbox]);

  const activeImage: GalleryEntry | null =
    lightboxIdx !== null ? galleryImages[lightboxIdx] || null : null;

  const totalAngle = helixOffset + manualOffset;
  const eyebrow = cms ? cms.eyebrow || '' : 'In-Store Archive';
  const heading = cms ? cms.heading || 'The Collection' : 'The Collection';
  const subtitle = cms
    ? cms.subtitle || ''
    : 'Curated menswear photographs from FORM & FIT in Tiruppur. Select any look to view it full screen.';
  const ctaLabel = cms ? cms.ctaLabel || '' : 'Browse by Category';
  const ctaHref = cms ? cms.ctaHref || '#discover' : '#discover';
  const secondaryCtaLabel = cms ? cms.secondaryCtaLabel || 'Size & Fit Guide' : 'Size & Fit Guide';
  const helixEyebrow = cms ? cms.extra?.helixEyebrow || '' : 'Helix Sequence';
  const helixSubtitle = cms
    ? cms.extra?.helixSubtitle || ''
    : 'Scroll or step through the curved archive ribbon.';

  return (
    <section
      id="collections"
      ref={sectionRef}
      className="relative border-t border-[rgba(243,237,226,0.1)] bg-[#09090b] py-24 sm:py-32"
      aria-labelledby="collections-heading"
    >
      <div className="mx-auto max-w-[1380px] px-6 sm:px-10 lg:px-14">
        {/* Section Header */}
        <div className="flex flex-col justify-between gap-6 border-b border-[rgba(243,237,226,0.12)] pb-10 md:flex-row md:items-end">
          <div className="max-w-2xl">
            {eyebrow && (
              <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
                {eyebrow}
              </p>
            )}
            <h2
              id="collections-heading"
              className="mt-3 font-display text-[clamp(2.4rem,4.5vw,3.8rem)] font-normal leading-[1.02] tracking-[-0.015em] text-[#f3ede2]"
            >
              {heading}
            </h2>
            {subtitle && (
              <p className="mt-4 text-[15px] leading-relaxed text-[#a69e90]">{subtitle}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {ctaLabel && (
              <a
                href={ctaHref}
                className="btn-outline-luxury inline-flex min-h-[42px] items-center gap-2 px-5 text-[11px] font-medium uppercase tracking-[0.12em] transition-colors"
              >
                <span>{ctaLabel}</span>
                <ArrowUpRight size={14} strokeWidth={1.6} aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              onClick={() => onOpenSizeGuide('shirts')}
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 border border-[rgba(216,195,154,0.34)] bg-transparent px-5 text-[11px] font-medium uppercase tracking-[0.12em] text-[#d8c39a] transition-colors hover:border-[#d8c39a] hover:bg-[rgba(216,195,154,0.08)]"
            >
              <Ruler size={15} strokeWidth={1.6} aria-hidden="true" />
              <span>{secondaryCtaLabel}</span>
            </button>
          </div>
        </div>

        {/* Distinctive Scroll-Driven 3D Helix Sequence */}
        {helixSubset.length > 0 && (
          <div ref={helixWrapRef} className="relative mt-16 overflow-hidden border border-[rgba(243,237,226,0.08)] bg-[#0d0d10] py-14 sm:py-20">
            <div className="mb-6 flex items-center justify-between px-6 sm:px-10">
              <div>
                {helixEyebrow && (
                  <p className="m-0 text-[10px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
                    {helixEyebrow}
                  </p>
                )}
                {helixSubtitle && (
                  <p className="mt-1 text-[13px] text-[#a69e90]">{helixSubtitle}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setManualOffset((o) => o - 36)}
                  aria-label="Rotate collection helix left"
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.2)] text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
                >
                  <ChevronLeft size={16} strokeWidth={1.6} />
                </button>
                <button
                  type="button"
                  onClick={() => setManualOffset((o) => o + 36)}
                  aria-label="Rotate collection helix right"
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.2)] text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
                >
                  <ChevronRight size={16} strokeWidth={1.6} />
                </button>
              </div>
            </div>

            <div className="helix-stage relative mx-auto h-[320px] w-full sm:h-[380px]">
              <div
                className="helix-ring relative h-full w-full"
                style={{
                  transform: `rotateY(${-totalAngle}deg)`,
                  transition: 'transform 0.45s cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                {helixSubset.map((img, i) => {
                  const angle = (i / helixSubset.length) * 360;
                  const yShift = Math.sin((i / helixSubset.length) * Math.PI * 2) * 34;
                  const radius = 'clamp(220px, 34vw, 440px)';
                  return (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => openLightbox(i)}
                      className="helix-card group h-[210px] w-[158px] cursor-pointer overflow-hidden border border-[rgba(216,195,154,0.22)] bg-[#141417] p-0 hover:border-[#d8c39a] sm:h-[246px] sm:w-[186px]"
                      style={{
                        transform: `translate(-50%, -50%) rotateY(${angle}deg) translateZ(${radius}) translateY(${yShift.toFixed(1)}px)`,
                      }}
                      aria-label={`Open ${img.alt}`}
                    >
                      <img
                        src={img.src}
                        alt={img.alt}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Accessible Full-Screen Image Lightbox */}
      {activeImage && lightboxIdx !== null && (
        <div
          className="fixed inset-0 z-[130] flex flex-col items-center justify-center bg-black/92 p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={activeImage.alt}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeLightbox();
          }}
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
            const dx = endX - touchStartX.current;
            if (Math.abs(dx) > 40) stepLightbox(dx < 0 ? 1 : -1);
            touchStartX.current = null;
          }}
        >
          <div className="mb-4 flex w-full max-w-[1040px] items-center justify-between gap-3">
            <p className="m-0 min-w-0 truncate text-[12px] uppercase tracking-[0.18em] text-[#d8c39a] tabular-nums">
              {String(lightboxIdx + 1).padStart(2, '0')} /{' '}
              {String(galleryImages.length).padStart(2, '0')} · {activeImage.label}
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const isBottomOnly =
                    activeImage.categories.includes('TROUSERS') &&
                    !activeImage.categories.includes('SHIRTS');
                  onOpenSizeGuide(isBottomOnly ? 'bottoms' : 'shirts');
                }}
                aria-label="Open size and fit guide"
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-[rgba(216,195,154,0.42)] px-4 text-[11px] font-medium uppercase tracking-[0.12em] text-[#d8c39a] transition-colors hover:border-[#d8c39a] hover:bg-[rgba(216,195,154,0.12)]"
              >
                <Ruler size={15} strokeWidth={1.6} aria-hidden="true" />
                <span className="hidden sm:inline">Size Guide</span>
              </button>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={closeLightbox}
                aria-label="Close image viewer"
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.28)] text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
              >
                <X size={18} strokeWidth={1.6} />
              </button>
            </div>
          </div>

          <div className="relative flex w-full max-w-[1040px] flex-1 items-center justify-center gap-3 sm:gap-6">
            <button
              type="button"
              onClick={() => stepLightbox(-1)}
              aria-label="Previous image"
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.25)] bg-[#0f0f11] text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
            >
              <ChevronLeft size={20} strokeWidth={1.5} />
            </button>

            <div className="flex max-h-[76vh] flex-1 items-center justify-center overflow-hidden border border-[rgba(243,237,226,0.12)] bg-[#0f0f11]">
              <img
                src={activeImage.src}
                alt={activeImage.alt}
                referrerPolicy="no-referrer"
                className="max-h-[76vh] w-auto max-w-full object-contain"
              />
            </div>

            <button
              type="button"
              onClick={() => stepLightbox(1)}
              aria-label="Next image"
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.25)] bg-[#0f0f11] text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
            >
              <ChevronRight size={20} strokeWidth={1.5} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
