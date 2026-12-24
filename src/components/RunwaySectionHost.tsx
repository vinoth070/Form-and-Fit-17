import { ArrowRight, Eye, Ruler } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useHomepageCms } from '../context/HomepageCmsContext';
import { useStore } from '../context/StoreContext';
import { RUNWAY_LOOKS, type RunwayLook, type RunwayPiece } from '../data/brand';
import { fetchPublishedCustomRunwayById, fetchPublishedRunwayModels } from '../lib/firestoreService';
import {
  registerRunwayElement,
  type RunwayPieceDetailEvent,
} from '../runway/registerRunwayElement';
import {
  mountRunwayBackdropScene,
  type RunwayBackdropController,
} from '../three/runwayBackdropScene';
import type { CustomRunwayConfig, ProductRecord, RunwayModelRecord } from '../types/commerce';

interface RunwaySectionHostProps {
  onSelectPiece: (piece: RunwayPiece) => void;
  onOpenSizeGuide: () => void;
}

interface EnhancedRunwayPiece extends RunwayPiece {
  productSlug?: string;
  outOfStock?: boolean;
}

interface EnhancedRunwayLook extends Omit<RunwayLook, 'pieces'> {
  pieces: EnhancedRunwayPiece[];
  showDetails: boolean;
}

function isProductOutOfStock(product: ProductRecord | undefined, fallbackFlag?: boolean): boolean {
  if (!product) return Boolean(fallbackFlag);
  if (product.stockStatus === 'out_of_stock') return true;
  if (typeof product.stockQuantity === 'number' && product.stockQuantity <= 0) return true;
  return Boolean(fallbackFlag);
}

const DEFAULT_PINS: Array<{ left: string; top: string }> = [
  { left: '46%', top: '34%' },
  { left: '54%', top: '58%' },
  { left: '48%', top: '82%' },
];

export function RunwaySectionHost({
  onSelectPiece,
  onOpenSizeGuide,
}: RunwaySectionHostProps) {
  const { products, settings } = useStore();
  const { getSectionContent } = useHomepageCms();
  const runwayCms = getSectionContent('runway');
  const runwayHeading = runwayCms?.heading || 'FORM & FIT — Try the Look.';
  const runwaySubtitle = runwayCms?.subtitle || 'Discover the FORM & FIT collection.';
  const runwayCtaLabel = runwayCms?.ctaLabel || 'GO TO SHOP';
  const runwayCtaHref = runwayCms?.ctaHref || '/collections';
  const runwayBgImage = runwayCms?.mediaUrl || '';
  const runwayBgVideo = runwayCms?.videoUrl || '';

  const runwayRef = useRef<HTMLElement | null>(null);
  const webglMountRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<RunwayBackdropController | null>(null);
  const onSelectPieceRef = useRef(onSelectPiece);
  onSelectPieceRef.current = onSelectPiece;

  const [hostModels, setHostModels] = useState<RunwayModelRecord[]>([]);
  const [customRunway, setCustomRunway] = useState<CustomRunwayConfig | null>(null);

  useEffect(() => {
    let active = true;
    fetchPublishedRunwayModels()
      .then((list) => {
        if (active) setHostModels(list.filter((m) => m.isPublished && !m.isArchived && m.modelImageUrl));
      })
      .catch(() => {
        // Fallback smoothly to built-in Runway looks
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (settings.activeRunwayMode === 'custom' && settings.activeRunwayId) {
      fetchPublishedCustomRunwayById(settings.activeRunwayId)
        .then((cfg) => {
          if (active) setCustomRunway(cfg);
        })
        .catch(() => {
          if (active) setCustomRunway(null);
        });
    } else {
      setCustomRunway(null);
    }
    return () => {
      active = false;
    };
  }, [settings.activeRunwayMode, settings.activeRunwayId]);

  const activeCustomModels = useMemo(() => {
    if (!customRunway || customRunway.status !== 'published') return [];
    const disabledSections = new Set(
      (customRunway.sections || [])
        .filter((s) => s.enabled === false)
        .map((s) => s.id)
    );
    return [...(customRunway.models || [])]
      .filter((m) => {
        if (!m.modelImageUrl) return false;
        if (m.enabled === false) return false;
        if (m.sectionId && disabledSections.has(m.sectionId)) return false;
        return true;
      })
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  }, [customRunway]);

  const looks: EnhancedRunwayLook[] = useMemo(() => {
    if (activeCustomModels.length > 0) {
      const byId = new Map<string, ProductRecord>();
      const bySlug = new Map<string, ProductRecord>();
      for (const prod of products) {
        byId.set(prod.id, prod);
        if (prod.slug) bySlug.set(prod.slug, prod);
      }

      return Array.from({ length: 6 }, (_, slotIdx) => {
        const model = activeCustomModels[slotIdx % activeCustomModels.length];
        const modelNum = String(slotIdx + 1).padStart(2, '0');
        const pins = (model.pins || []).filter((p) => p.isPublished !== false).slice(0, 6);
        const pieces: EnhancedRunwayPiece[] = pins.map((pin, pIdx) => {
          const linkedProd =
            (pin.productId ? byId.get(pin.productId) : undefined) ||
            (pin.productSlug ? bySlug.get(pin.productSlug) : undefined);
          const pinNumber = ((pIdx % 3) + 1) as 1 | 2 | 3;
          return {
            pinNumber,
            name: pin.name || linkedProd?.name || 'Featured Piece',
            category: pin.category || linkedProd?.categoryName || 'Menswear',
            description:
              pin.description ||
              linkedProd?.shortDescription ||
              'Curated pairing featured on the FORM & FIT runway.',
            image: pin.image || linkedProd?.primaryImageUrl || model.modelImageUrl,
            thumbWidth: 320,
            thumbHeight: 400,
            isNew: false,
            pinLeft: `${Math.min(95, Math.max(5, Number(pin.xPercent) || 50))}%`,
            pinTop: `${Math.min(95, Math.max(5, Number(pin.yPercent) || 40))}%`,
            lookName: model.name,
            lookNumber: model.number || modelNum,
            productSlug: linkedProd?.slug || pin.productSlug,
            outOfStock: isProductOutOfStock(linkedProd, false),
          };
        });

        return {
          index: slotIdx,
          number: model.number || modelNum,
          name: model.name,
          editorialNote: model.description || 'Styled from the FORM & FIT collection.',
          model640: model.modelImageUrl,
          model1080: model.modelImageUrl,
          alt: model.alt || model.name,
          piecesLabel: `${pieces.length} ${pieces.length === 1 ? 'piece' : 'pieces'}`,
          pieces,
          showDetails: model.showDetails !== false,
        };
      });
    }

    if (hostModels.length === 0) {
      return RUNWAY_LOOKS.map((l) => ({
        ...l,
        pieces: l.pieces.map((p) => ({ ...p })),
        showDetails: true,
      }));
    }

    const byId = new Map<string, ProductRecord>();
    const bySlug = new Map<string, ProductRecord>();
    for (const prod of products) {
      byId.set(prod.id, prod);
      if (prod.slug) bySlug.set(prod.slug, prod);
    }

    // Feed 6 ring slots cleanly to preserve protected 3D ring physics (cycles if < 6 published)
    return Array.from({ length: 6 }, (_, slotIdx) => {
      const model = hostModels[slotIdx % hostModels.length];
      const modelNum = String(slotIdx + 1).padStart(2, '0');
      const items = (model.items || [])
        .filter((item) => item.isPublished !== false)
        .slice(0, 6);
      const pieces: EnhancedRunwayPiece[] = items.map((item, pIdx) => {
        const linkedProd =
          (item.productId ? byId.get(item.productId) : undefined) ||
          (item.productSlug ? bySlug.get(item.productSlug) : undefined);
        const pin = DEFAULT_PINS[pIdx % DEFAULT_PINS.length];
        const pinNumber = ((pIdx % 3) + 1) as 1 | 2 | 3;
        return {
          pinNumber,
          name: item.name || linkedProd?.name || 'Featured Piece',
          category: item.category || linkedProd?.categoryName || 'Menswear',
          description:
            item.description ||
            linkedProd?.shortDescription ||
            'Curated pairing featured on the FORM & FIT runway.',
          image: item.image || linkedProd?.primaryImageUrl || model.modelImageUrl,
          thumbWidth: 320,
          thumbHeight: 400,
          isNew: Boolean(item.isNew),
          pinLeft: pin.left,
          pinTop: pin.top,
          lookName: model.name,
          lookNumber: model.number || modelNum,
          productSlug: linkedProd?.slug || item.productSlug,
          outOfStock: isProductOutOfStock(linkedProd, item.outOfStock),
        };
      });

      return {
        index: slotIdx,
        number: model.number || modelNum,
        name: model.name,
        editorialNote: model.editorialNote || 'Styled from the FORM & FIT collection.',
        model640: model.modelImageUrl,
        model1080: model.modelImageUrl,
        alt: model.alt || model.name,
        piecesLabel: `${pieces.length} ${pieces.length === 1 ? 'piece' : 'pieces'}`,
        pieces,
        showDetails: model.showDetails !== false,
      };
    });
  }, [activeCustomModels, hostModels, products]);

  const looksRef = useRef(looks);
  looksRef.current = looks;

  const runwayKey = useMemo(() => {
    if (activeCustomModels.length > 0 && customRunway) {
      return `rw-custom-${customRunway.id}-${activeCustomModels.map((m) => m.id).join('-')}`;
    }
    if (hostModels.length === 0) return 'rw-default';
    return `rw-cms-${hostModels.map((m) => m.id).join('-')}`;
  }, [activeCustomModels, customRunway, hostModels]);

  useEffect(() => {
    registerRunwayElement();

    const mount = webglMountRef.current;
    const runway = runwayRef.current;
    if (!mount || !runway) return;

    let ctrl: RunwayBackdropController | null = null;
    try {
      ctrl = mountRunwayBackdropScene(mount, 'obsidian');
      backdropRef.current = ctrl;
    } catch {
      // Fallback gradient background inside .rw__left remains visible if WebGL unavailable
    }

    let resizeRaf = 0;
    let lastW = mount.clientWidth;
    let lastH = mount.clientHeight;
    const ro = new ResizeObserver(() => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        if (!ctrl || !mount) return;
        const w = mount.clientWidth;
        const h = mount.clientHeight;
        if (w > 0 && h > 0 && (w !== lastW || h !== lastH)) {
          lastW = w;
          lastH = h;
          ctrl.resize(w, h);
        }
      });
    });
    ro.observe(mount);

    const io = new IntersectionObserver(
      (entries) => {
        ctrl?.setActive(entries.some((e) => e.isIntersecting));
      },
      { threshold: 0 }
    );
    io.observe(runway);

    const onAngle = (e: Event) => {
      const detail = (e as CustomEvent<{ angle: number }>).detail;
      ctrl?.setTargetAngle(detail.angle);
    };

    const onParallax = (e: Event) => {
      const detail = (e as CustomEvent<{ nx: number; ny: number }>).detail;
      ctrl?.setPointer(detail.nx, detail.ny);
    };

    const onPiece = (e: Event) => {
      const detail = (e as CustomEvent<RunwayPieceDetailEvent>).detail;
      const look = looksRef.current[detail.lookIndex];
      if (!look || look.showDetails === false) return;
      const piece = look.pieces.find((p) => p.pinNumber === detail.pinNumber);
      if (piece) onSelectPieceRef.current(piece);
    };

    runway.addEventListener('rw-angle', onAngle);
    runway.addEventListener('rw-parallax', onParallax);
    runway.addEventListener('rw-piece-select', onPiece);

    return () => {
      runway.removeEventListener('rw-angle', onAngle);
      runway.removeEventListener('rw-parallax', onParallax);
      runway.removeEventListener('rw-piece-select', onPiece);
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      ro.disconnect();
      io.disconnect();
      ctrl?.dispose();
      backdropRef.current = null;
    };
  }, [runwayKey]);

  const inlineTokens = {
    '--rw-c-stage': '#0b0b0c',
    '--rw-c-panel': '#0f0f11',
    '--rw-c-text': '#f3ede2',
    '--rw-c-muted': '#a69e90',
    '--rw-c-accent': '#d8c39a',
    '--rw-c-on-accent': '#0b0b0c',
    '--rw-c-line': 'rgba(243,237,226,0.14)',
    '--rw-card': '#161619',
    '--rw-hf': "var(--font-heading--family, 'Cormorant Garamond', Georgia, serif)",
    '--rw-hw': '400',
    '--rw-h-d': '46px',
    '--rw-h-m': '24px',
    '--rw-sub-d': '12px',
    '--rw-sub-m': '12px',
    '--rw-label-d': '10px',
    '--rw-label-m': '9px',
    '--rw-chip-d': '17px',
    '--rw-chip-m': '18px',
    '--rw-ph-d': '18px',
    '--rw-ph-m': '16px',
    '--rw-pt-size-d': '13px',
    '--rw-pt-size-m': '12px',
    '--rw-opt-d': '11px',
    '--rw-opt-m': '11px',
    '--rw-thumb-d': '92px',
    '--rw-thumb-m': '62px',
    '--rw-tag-top': '18px',
    '--rw-tag-left': '0px',
    '--rw-thumb-radius': '0px',
    '--rw-morph': '900ms',
    '--rw-bar-r': '20px',
    '--rw-panel-w': '380px',
    '--rw-panel-pad-d': '32px',
    '--rw-radius': '0px',
    '--rw-max': 'none',
    '--rw-speed': '5s',
    '--rw-ax': '50%',
    ...(customRunway ? {
      '--rw-custom-spacing': `${customRunway.spacing || 340}px`,
      '--rw-custom-depth': `${typeof customRunway.depth === 'number' ? customRunway.depth : 180}px`,
    } : {}),
  } as React.CSSProperties;

  const customElementProps: Record<string, unknown> = {
    key: runwayKey,
    ref: runwayRef,
    id: 'Runway-template--28035983671601__the_runway_wdM8BG',
    className: `rw rw--popup rw--list has-dividers has-border${looks[0]?.showDetails === false ? ' is-details-hidden' : ''}`,
    'data-feel': 'balanced',
    'data-blur': 'true',
    'data-mblur': 'true',
    'data-style': 'ring',
    'data-mstyle': 'classic',
    'data-fit': 'true',
    'data-height-mode': 'original',
    'data-height-vh': '100',
    'data-mheight-mode': 'custom',
    'data-mheight-vh': '109',
    'data-reflect': 'false',
    'data-autoplay': customRunway ? String(Boolean(customRunway.autoplay)) : 'true',
    'data-speed': '5000',
    style: inlineTokens,
  };

  return (
    <section id="runway" aria-label="FORM & FIT Runway">
      {React.createElement(
        'runway-section',
        customElementProps,
        <div className="rw__sticky">
          <div className="rw__grid">
            {/* Left stage with Three.js studio backdrop (locked to Obsidian) + protected 6-look 3D ring */}
            <div className="rw__left">
              {runwayBgVideo ? (
                <video
                  src={runwayBgVideo}
                  autoPlay
                  loop
                  muted
                  playsInline
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
                />
              ) : runwayBgImage ? (
                <img
                  src={runwayBgImage}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
                />
              ) : null}
              <div ref={webglMountRef} className="rw__webgl-layer" aria-hidden="true" />
              <div className="rw__webgl-vignette" aria-hidden="true" />

              <div className="rw__head">
                <div className="rw__intro">
                  <h2 className="rw__title">{runwayHeading}</h2>
                  <p className="rw__sub">{runwaySubtitle}</p>
                </div>

                <span className="rw__sr" aria-live="polite" aria-atomic="true" data-rw-live />
              </div>

              <div
                className="rw__stage"
                data-rw-stage
                tabIndex={0}
                role="region"
                aria-roledescription="carousel"
                aria-label="FORM & FIT — Try the Look. Use arrow keys or swipe to change look"
              >
                {/* Queue bodies (script clones 0..5 -> 6..11) */}
                <div className="rw__actors" data-rw-actors>
                  {looks.map((look) => (
                    <div
                      key={`${runwayKey}-actor-${look.index}`}
                      className="rw__model"
                      data-rw-model
                      data-index={look.index}
                      aria-hidden="true"
                    >
                      <span className="rw__shadow" />
                      <div className="rw__figure" style={{ '--rw-ar': '0.5625' } as React.CSSProperties}>
                        <div className="rw__art">
                          <img
                            src={look.model640}
                            srcSet={`${look.model640} 640w, ${look.model1080} 1080w`}
                            sizes="(min-width: 1800px) 540px, (min-width: 750px) 420px, 320px"
                            loading="eager"
                            decoding="async"
                            width={1100}
                            height={1956}
                            draggable={false}
                            data-model-image
                            alt={look.alt}
                          />
                          <button
                            type="button"
                            className="rw__hit"
                            data-rw-go={look.index}
                            aria-label={`Look ${look.number}: ${look.name}`}
                            tabIndex={-1}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Front heroes (shown at rest via rw--still) */}
                <div className="rw__heroes" data-rw-heroes>
                  {looks.map((look) => (
                    <div
                      key={`${runwayKey}-hero-${look.index}`}
                      className={`rw__hero ${look.index === 0 ? 'is-on' : ''}`}
                      data-rw-hero
                      data-index={look.index}
                      data-name={look.name}
                      data-label={`Look ${look.index + 1}: ${look.name}`}
                      data-probe={look.model640}
                      aria-hidden={look.index === 0 ? 'false' : 'true'}
                    >
                      <div className="rw__morph">
                        <span className="rw__shadow" />
                        <div
                          className="rw__figure"
                          style={{ '--rw-ar': '0.5625' } as React.CSSProperties}
                        >
                          <div className="rw__art">
                            <img
                              src={look.model640}
                              srcSet={`${look.model640} 640w, ${look.model1080} 1080w`}
                              sizes="(min-width: 1800px) 540px, (min-width: 750px) 420px, 320px"
                              loading="eager"
                              decoding="async"
                              width={1100}
                              height={1956}
                              draggable={false}
                              data-model-image
                              alt={look.alt}
                            />
                            <button
                              type="button"
                              className="rw__zoom"
                              data-rw-zoom
                              aria-label={`View look: ${look.name}`}
                              tabIndex={look.index === 0 ? 0 : -1}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <span className="rw__sweep" aria-hidden="true" />

                <span className="rw__cursor" data-rw-cursor aria-hidden="true">
                  <span className="rw__cursor-in">
                    <span className="rw__cursor-label rw__cursor-drag">Drag</span>
                    <span className="rw__cursor-label rw__cursor-view">View</span>
                  </span>
                </span>

                <span className="rw__walk" aria-hidden="true">
                  <span className="rw__walk-line" />
                </span>
              </div>

              {/* Desktop controls row */}
              <div className="rw__controls">
                <button
                  type="button"
                  className="rw__icon"
                  data-rw-prev
                  aria-label="Previous look"
                >
                  <svg
                    width="26"
                    height="14"
                    viewBox="0 0 26 14"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M25 7H1M7 1L1 7l6 6" />
                  </svg>
                </button>

                <div className="rw__ticks">
                  {looks.map((look) => (
                    <button
                      key={`${runwayKey}-tick-${look.index}`}
                      type="button"
                      className="rw__tick"
                      data-rw-tick={look.index}
                      aria-current={look.index === 0 ? 'true' : 'false'}
                      aria-label={`Look ${look.index + 1}: ${look.name}`}
                    >
                      <span className="rw__tick-bar" />
                      <span className="rw__tick-label">
                        {look.number}
                        <span className="rw__tick-name">{`\u00A0\u00A0${look.name}`}</span>
                      </span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="rw__icon rw__auto"
                  data-rw-auto
                  aria-pressed="false"
                  aria-label="Toggle autoplay"
                >
                  <svg
                    className="rw__ic-play"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                  >
                    <path d="M7 4.5v15l12.5-7.5z" />
                  </svg>
                  <svg
                    className="rw__ic-pause"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                  >
                    <path d="M6.5 4.5h3.5v15H6.5zM14 4.5h3.5v15H14z" />
                  </svg>
                </button>

                <button type="button" className="rw__icon" data-rw-next aria-label="Next look">
                  <svg
                    width="26"
                    height="14"
                    viewBox="0 0 26 14"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M1 7h24M19 1l6 6-6 6" />
                  </svg>
                </button>
              </div>

              {/* View Look popup lightbox */}
              <div
                className="rw__lb"
                data-rw-lb
                data-word="Look"
                role="region"
                aria-label="View look"
                aria-hidden="true"
              >
                <div className="rw__lb-stage" data-rw-lb-stage />
                <div className="rw__lb-top">
                  <p className="rw__lb-cap">
                    <span className="rw__lb-kicker" data-rw-lb-kicker />
                    <span className="rw__lb-name" data-rw-lb-name />
                  </p>
                  <button
                    type="button"
                    className="rw__lb-close"
                    data-rw-zoom-close
                    aria-label="Close look view"
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    >
                      <path d="M5 5l14 14M19 5L5 19" />
                    </svg>
                  </button>
                </div>
                <p className="rw__lb-hint">Outfit breakdown — tap any piece for details</p>
              </div>
            </div>

            {/* Right Look Details panel */}
            <aside className="rw__panel has-rule" aria-label="Look details">
              <div className="rw__panel-inner">
                <div className="rw__panel-head">
                  <h3 className="rw__panel-title">Look Details</h3>
                  <span className="rw__label" data-rw-pieces>
                    {looks[0]?.piecesLabel || '3 pieces'}
                  </span>
                </div>

                {looks.map((look) => (
                  <div
                    key={`${runwayKey}-panel-${look.index}`}
                    className={`rw__look-panel ${look.index === 0 ? 'is-in' : ''}`}
                    data-rw-panel={look.index}
                    data-rw-show-details={look.showDetails === false ? 'false' : 'true'}
                    hidden={look.index !== 0}
                  >
                    {look.showDetails !== false && (
                      <>
                    <div className="rw__mhead">
                      <span className="rw__mhead-title">{look.name}</span>
                      <span className="rw__label">{look.piecesLabel}</span>
                    </div>

                    <ul className="rw__items" role="list">
                      {look.pieces.map((piece, pIdx) => (
                        <li
                          key={`${look.index}-${piece.pinNumber}-${pIdx}`}
                          className="rw__item"
                          data-rw-card={piece.pinNumber}
                          style={{ '--i': piece.pinNumber } as React.CSSProperties}
                          data-title={piece.name}
                        >
                          {piece.outOfStock ? (
                            <span className="rw__tag">
                              <span className="rw__tag-text text-rose-300">Out of Stock</span>
                            </span>
                          ) : piece.isNew ? (
                            <span className="rw__tag">
                              <span className="rw__tag-text">Featured</span>
                            </span>
                          ) : null}

                          <button
                            type="button"
                            className="rw__media"
                            data-rw-detail
                            tabIndex={-1}
                            aria-hidden="true"
                          >
                            <img
                              src={piece.image}
                              width={piece.thumbWidth}
                              height={piece.thumbHeight}
                              loading="lazy"
                              decoding="async"
                              alt=""
                              referrerPolicy="no-referrer"
                            />
                          </button>

                          <div className="rw__info">
                            <span className="rw__type">{piece.category}</span>
                            {piece.productSlug ? (
                              <Link
                                to={`/products/${piece.productSlug}`}
                                className="rw__name no-underline hover:underline"
                              >
                                {piece.name}
                              </Link>
                            ) : (
                              <button type="button" className="rw__name" data-rw-detail>
                                {piece.name}
                              </button>
                            )}
                            <span className="rw__desc-short">{piece.description}</span>
                            {piece.outOfStock && (
                              <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.14em] text-rose-300">
                                Out of Stock
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            className="rw__detail-btn"
                            data-rw-detail
                            aria-label={`View details for ${piece.name}`}
                          >
                            <Eye size={16} strokeWidth={1.6} />
                          </button>
                        </li>
                      ))}
                    </ul>

                    <div className="rw__panel-footer">
                      <p className="rw__statement">
                        {look.editorialNote} Browse styling pieces in person at FORM &amp; FIT,
                        Tiruppur.
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2.5">
                        <a href="#collections" className="rw__explore-link">
                          <span>Explore the collection</span>
                          <ArrowRight size={15} strokeWidth={1.5} />
                        </a>
                        <button
                          type="button"
                          onClick={onOpenSizeGuide}
                          className="inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-[12px] font-medium tracking-[0.06em] text-[#d8c39a] transition-opacity hover:opacity-80"
                        >
                          <Ruler size={14} strokeWidth={1.6} aria-hidden="true" />
                          <span>Size &amp; Fit Guide</span>
                        </button>
                      </div>
                    </div>

                    <template data-rw-pieces-text>{look.piecesLabel}</template>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* Go to Shop CTA positioned beneath the Runway without affecting 3D ring physics */}
      <div className="border-y border-[rgba(243,237,226,0.12)] bg-[#0b0b0c] px-6 py-7 text-center">
        {runwayCtaHref.startsWith('http://') || runwayCtaHref.startsWith('https://') ? (
          <a
            href={runwayCtaHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-champagne inline-flex h-12 items-center gap-2.5 px-9 text-[12px] font-semibold uppercase tracking-[0.18em] no-underline"
          >
            <span>{runwayCtaLabel}</span>
            <ArrowRight size={16} strokeWidth={1.7} />
          </a>
        ) : (
          <Link
            to={runwayCtaHref}
            className="btn-champagne inline-flex h-12 items-center gap-2.5 px-9 text-[12px] font-semibold uppercase tracking-[0.18em] no-underline"
          >
            <span>{runwayCtaLabel}</span>
            <ArrowRight size={16} strokeWidth={1.7} />
          </Link>
        )}
      </div>
    </section>
  );
}
