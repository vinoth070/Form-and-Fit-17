import { ArrowUpRight } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  COLLECTION_IMAGES,
  FEATURED_COLLECTIONS,
  type DiscoveryCategory,
} from '../data/brand';
import { ProgressiveImage } from './ProgressiveImage';

interface FeaturedCollectionsProps {
  onSelectCategory: (category: DiscoveryCategory) => void;
}

export function FeaturedCollections({ onSelectCategory }: FeaturedCollectionsProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);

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
      { threshold: 0.1 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const handleTiltMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    e.currentTarget.style.transform = `perspective(900px) rotateX(${(-py * 5).toFixed(2)}deg) rotateY(${(px * 5).toFixed(2)}deg) translateY(-4px)`;
  };

  const handleTiltLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.style.transform = '';
  };

  return (
    <section
      id="featured-collections"
      ref={sectionRef}
      className="border-t border-[rgba(243,237,226,0.1)] bg-[#0b0b0e] py-24 sm:py-28"
      aria-labelledby="featured-heading"
    >
      <div className="mx-auto max-w-[1380px] px-6 sm:px-10 lg:px-14">
        <div className="flex flex-col justify-between gap-6 border-b border-[rgba(243,237,226,0.12)] pb-9 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
              Curated Edits
            </p>
            <h2
              id="featured-heading"
              className="mt-3 font-display text-[clamp(2.3rem,4.3vw,3.6rem)] font-normal leading-[1.03] tracking-[-0.015em] text-[#f3ede2]"
            >
              Featured Collections
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-[#a69e90]">
              Explore FORM &amp; FIT by silhouette and finish — drawn straight from our in-store
              Tiruppur photography.
            </p>
          </div>
          <p className="m-0 text-[11px] uppercase tracking-[0.18em] text-[#a69e90]">
            Select an edit to filter gallery
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURED_COLLECTIONS.map((card, idx) => {
            const img = COLLECTION_IMAGES.find((i) => i.id === card.imageId);
            if (!img) return null;

            return (
              <button
                key={card.id}
                type="button"
                onClick={() => {
                  onSelectCategory(card.category);
                  document.getElementById('discover')?.scrollIntoView({ behavior: 'smooth' });
                }}
                onMouseMove={handleTiltMove}
                onMouseLeave={handleTiltLeave}
                className={`tilt-card reveal-fade group flex cursor-pointer flex-col border border-[rgba(243,237,226,0.1)] bg-[#111114] p-0 text-left hover:border-[rgba(216,195,154,0.45)] ${
                  visible ? 'is-visible' : ''
                }`}
                style={{ transitionDelay: `${idx * 85}ms` }}
              >
                <div className="relative aspect-[4/5] w-full overflow-hidden">
                  <ProgressiveImage
                    src={img.src}
                    alt={img.alt}
                    className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/80 to-transparent" />
                </div>
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <p className="m-0 text-[10px] font-medium uppercase tracking-[0.18em] text-[#d8c39a]">
                      {card.category}
                    </p>
                    <h3 className="mt-1.5 font-display text-[25px] font-normal leading-tight text-[#f3ede2] transition-colors group-hover:text-[#d8c39a]">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-[13px] leading-relaxed text-[#a69e90]">
                      {card.subtitle}
                    </p>
                  </div>
                  <div className="mt-5 flex items-center justify-between border-t border-[rgba(243,237,226,0.09)] pt-3 text-[11px] uppercase tracking-[0.14em] text-[#f3ede2] group-hover:text-[#d8c39a]">
                    <span>Explore Edit</span>
                    <ArrowUpRight
                      size={15}
                      strokeWidth={1.6}
                      className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
