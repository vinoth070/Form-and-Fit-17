import { Expand, Ruler } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  COLLECTION_IMAGES,
  DISCOVERY_CATEGORIES,
  type DiscoveryCategory,
} from '../data/brand';
import { ImageLightbox, type LightboxItem } from './ImageLightbox';
import { ProgressiveImage } from './ProgressiveImage';
import type { SizeGuideTab } from './SizeFitGuideModal';

import { useHomepageCms } from '../context/HomepageCmsContext';

interface FashionDiscoverySectionProps {
  activeCategory: DiscoveryCategory;
  onCategoryChange: (cat: DiscoveryCategory) => void;
  onOpenSizeGuide: (tab?: SizeGuideTab) => void;
}

const TRENDING_IDS = [13, 11, 15, 10];

interface DiscoveryEntry {
  id: string | number;
  src: string;
  alt: string;
  label: string;
  fabricNote: string;
  categories: string[];
  isTrending: boolean;
}

export function FashionDiscoverySection({
  activeCategory,
  onCategoryChange,
  onOpenSizeGuide,
}: FashionDiscoverySectionProps) {
  const { getSectionContent } = useHomepageCms();
  const cms = getSectionContent('fashion_discovery');

  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [trendingLightboxIdx, setTrendingLightboxIdx] = useState<number | null>(null);

  const allEntries: DiscoveryEntry[] = useMemo(() => {
    if (cms && Array.isArray(cms.items)) {
      return cms.items
        .filter((it) => it.isPublished !== false && Boolean(it.imageUrl))
        .map((it, idx) => ({
          id: it.id || idx + 1,
          src: it.imageUrl || '',
          alt: it.title || it.label || 'FORM & FIT Look',
          label: it.label || it.title || 'Menswear Look',
          fabricNote: it.description || '',
          categories: (it.category || '')
            .split(',')
            .map((c) => c.trim().toUpperCase())
            .filter(Boolean),
          isTrending: (it.tag || '').toLowerCase().includes('trending'),
        }));
    }
    return COLLECTION_IMAGES.map((item) => ({
      id: item.id,
      src: item.src,
      alt: item.alt,
      label: item.label,
      fabricNote: item.fabricNote,
      categories: item.categories as string[],
      isTrending: TRENDING_IDS.includes(item.id),
    }));
  }, [cms]);

  const categories = useMemo(() => {
    if (!cms || !Array.isArray(cms.items)) return DISCOVERY_CATEGORIES;
    const set = new Set<string>();
    for (const entry of allEntries) {
      for (const c of entry.categories) {
        if (c && c !== 'ALL LOOKS') set.add(c);
      }
    }
    const list = ['ALL LOOKS', ...Array.from(set)];
    return list as DiscoveryCategory[];
  }, [cms, allEntries]);

  const filtered = useMemo(() => {
    if (activeCategory === 'ALL LOOKS') return allEntries;
    if (activeCategory === 'TRENDING STYLES') {
      const tagged = allEntries.filter((it) => it.isTrending || it.categories.includes('TRENDING STYLES'));
      return tagged.length > 0 ? tagged : allEntries;
    }
    return allEntries.filter((item) => item.categories.includes(activeCategory.toUpperCase()));
  }, [activeCategory, allEntries]);

  const trendingItems = useMemo(() => {
    const tagged = allEntries.filter((item) => item.isTrending);
    if (cms) return tagged;
    return TRENDING_IDS.map((id) => allEntries.find((item) => item.id === id)).filter(
      (x): x is DiscoveryEntry => Boolean(x)
    );
  }, [allEntries, cms]);

  const discoveryLightboxItems: LightboxItem[] = useMemo(
    () =>
      filtered.map((item) => ({
        id: item.id,
        src: item.src,
        alt: item.alt,
        label: item.label,
        note: item.fabricNote,
      })),
    [filtered]
  );

  const trendingLightboxItems: LightboxItem[] = useMemo(
    () =>
      trendingItems.map((item) => ({
        id: item.id,
        src: item.src,
        alt: item.alt,
        label: item.label,
        note: item.fabricNote,
      })),
    [trendingItems]
  );

  const trendingEyebrow = cms ? cms.eyebrow || '' : 'In Focus';
  const trendingHeading = cms ? cms.heading || 'Trending Styles' : 'Trending Styles';
  const trendingSubtitle = cms
    ? cms.subtitle || ''
    : 'Highlighted silhouettes from our uploaded Tiruppur photography. Showcase only — ask in store for current availability.';
  const discoveryEyebrow = cms ? cms.extra?.discoveryEyebrow || 'Fashion Discovery' : 'Fashion Discovery';
  const discoveryHeading = cms ? cms.extra?.discoveryHeading || 'Explore by Style' : 'Explore by Style';
  const discoveryBody = cms
    ? cms.body || ''
    : 'Switch categories to browse our verified store photographs. Select any look to open the zoomable full-screen viewer.';

  return (
    <section
      id="discover"
      className="border-t border-[rgba(243,237,226,0.1)] bg-[#09090b] py-24 sm:py-32"
      aria-labelledby="discover-heading"
    >
      <div className="mx-auto max-w-[1380px] px-6 sm:px-10 lg:px-14">
        {/* Trending Styles Spotlight */}
        {trendingItems.length > 0 && (
          <div className="mb-20">
            <div className="flex flex-col justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-8 md:flex-row md:items-end">
              <div>
                {trendingEyebrow && (
                  <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
                    {trendingEyebrow}
                  </p>
                )}
                <h2 className="mt-3 font-display text-[clamp(2.2rem,4vw,3.4rem)] font-normal leading-[1.04] tracking-[-0.015em] text-[#f3ede2]">
                  {trendingHeading}
                </h2>
              </div>
              {trendingSubtitle && (
                <p className="m-0 max-w-md text-[14px] leading-relaxed text-[#a69e90]">
                  {trendingSubtitle}
                </p>
              )}
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {trendingItems.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTrendingLightboxIdx(idx)}
                  className="group flex cursor-pointer flex-col border-0 bg-transparent p-0 text-left"
                >
                  <div className="relative aspect-[4/5] w-full overflow-hidden border border-[rgba(216,195,154,0.2)] bg-[#141417]">
                    <ProgressiveImage
                      src={item.src}
                      alt={item.alt}
                      className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border border-[rgba(243,237,226,0.28)] bg-black/65 text-[#f3ede2] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                    >
                      <Expand size={14} strokeWidth={1.6} />
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline justify-between gap-2 border-b border-[rgba(243,237,226,0.1)] pb-2.5">
                    <span className="text-[13px] font-medium text-[#f3ede2] transition-colors group-hover:text-[#d8c39a]">
                      {item.label}
                    </span>
                    <span className="text-[10px] uppercase tracking-[0.16em] text-[#d8c39a] tabular-nums">
                      0{idx + 1}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Interactive Fashion Discovery Hub */}
        <div className="border-t border-[rgba(243,237,226,0.12)] pt-16">
          <div className="flex flex-col justify-between gap-6 pb-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              {discoveryEyebrow && (
                <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
                  {discoveryEyebrow}
                </p>
              )}
              <h2
                id="discover-heading"
                className="mt-3 font-display text-[clamp(2.2rem,4vw,3.4rem)] font-normal leading-[1.04] tracking-[-0.015em] text-[#f3ede2]"
              >
                {discoveryHeading}
              </h2>
              {discoveryBody && (
                <p className="mt-3 text-[14px] leading-relaxed text-[#a69e90]">
                  {discoveryBody}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  const defaultTab: SizeGuideTab =
                    activeCategory === 'TROUSERS' || activeCategory === 'JEANS'
                      ? 'bottoms'
                      : 'shirts';
                  onOpenSizeGuide(defaultTab);
                }}
                className="btn-outline-luxury inline-flex min-h-[42px] cursor-pointer items-center gap-2 px-5 text-[11px] font-medium uppercase tracking-[0.12em] transition-colors"
              >
                <Ruler size={15} strokeWidth={1.6} aria-hidden="true" />
                <span>Size &amp; Fit Guide</span>
              </button>
              <p className="m-0 text-[12px] tracking-[0.14em] text-[#a69e90] tabular-nums">
                Showing {String(filtered.length).padStart(2, '0')} looks
              </p>
            </div>
          </div>

          {/* Large Prominent Category Buttons */}
          <div
            role="tablist"
            aria-label="Filter clothing gallery by category"
            className="flex flex-wrap gap-2.5 border-b border-[rgba(243,237,226,0.12)] pb-7 sm:gap-3"
          >
            {categories.map((category) => {
              const active = category === activeCategory;
              const count =
                category === 'ALL LOOKS'
                  ? allEntries.length
                  : category === 'TRENDING STYLES'
                    ? allEntries.filter((it) => it.isTrending || it.categories.includes('TRENDING STYLES')).length
                    : allEntries.filter((item) => item.categories.includes(category.toUpperCase())).length;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    onCategoryChange(category);
                    setLightboxIdx(null);
                  }}
                  className={`inline-flex min-h-[48px] cursor-pointer items-center gap-2.5 border px-5 py-3 text-[12px] font-semibold uppercase tracking-[0.1em] transition-all duration-300 sm:text-[13px] ${
                    active
                      ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]'
                      : 'border-[rgba(243,237,226,0.2)] bg-[#111114] text-[#f3ede2] hover:border-[#d8c39a] hover:text-[#d8c39a]'
                  }`}
                >
                  <span>{category}</span>
                  <span
                    className={`text-[10px] font-medium tabular-nums ${
                      active ? 'text-[#0b0b0c]/75' : 'text-[#a69e90]'
                    }`}
                  >
                    {String(count).padStart(2, '0')}
                  </span>
                </button>
              );
            })}
          </div>

          {activeCategory === 'TRENDING STYLES' && (
            <p
              role="note"
              className="mt-5 border-l-2 border-[#d8c39a] bg-[#121215] px-4 py-3 text-[12.5px] leading-relaxed text-[#a69e90]"
            >
              Editorial showcase — selected highlights from our uploaded FORM &amp; FIT photography
              in Tiruppur. This is a curated visual selection, not live sales data or inventory.
            </p>
          )}

          {/* Animated Filtered Grid */}
          <div
            key={activeCategory}
            className="ff-category-panel mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
          >
            {filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className="group flex cursor-pointer flex-col border-0 bg-transparent p-0 text-left"
              >
                <div className="relative aspect-[4/5] w-full overflow-hidden border border-[rgba(243,237,226,0.1)] bg-[#141417]">
                  <ProgressiveImage
                    src={item.src}
                    alt={item.alt}
                    className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center rounded-full border border-[rgba(216,195,154,0.45)] bg-black/70 text-[#d8c39a] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                  >
                    <Expand size={15} strokeWidth={1.6} />
                  </span>
                </div>
                <div className="mt-3.5 border-b border-[rgba(243,237,226,0.09)] pb-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="m-0 font-display text-[22px] font-normal text-[#f3ede2] transition-colors group-hover:text-[#d8c39a]">
                      {item.label}
                    </h3>
                    <span className="text-[11px] tracking-[0.14em] text-[#a69e90] tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  </div>
                  {item.fabricNote && (
                    <p className="mt-1.5 text-[12px] leading-relaxed text-[#a69e90]">
                      {item.fabricNote}
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>

          {/* Explore More quick jump */}
          <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-[rgba(243,237,226,0.1)] pt-8 sm:flex-row sm:items-center">
            <p className="m-0 text-[11px] font-medium uppercase tracking-[0.2em] text-[#d8c39a]">
              Explore More Categories
            </p>
            <div className="flex flex-wrap gap-2">
              {DISCOVERY_CATEGORIES.filter((c) => c !== activeCategory)
                .slice(0, 4)
                .map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      onCategoryChange(cat);
                      document.getElementById('discover-heading')?.scrollIntoView({
                        behavior: 'smooth',
                      });
                    }}
                    className="cursor-pointer border border-[rgba(243,237,226,0.16)] bg-transparent px-4 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-[#d4cec3] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
                  >
                    {cat}
                  </button>
                ))}
            </div>
          </div>
        </div>
      </div>

      <ImageLightbox
        items={discoveryLightboxItems}
        index={lightboxIdx}
        onChangeIndex={setLightboxIdx}
        onClose={() => setLightboxIdx(null)}
        kickerPrefix={activeCategory}
        onOpenSizeGuide={() => {
          const defaultTab: SizeGuideTab =
            activeCategory === 'TROUSERS' || activeCategory === 'JEANS' ? 'bottoms' : 'shirts';
          onOpenSizeGuide(defaultTab);
        }}
      />

      <ImageLightbox
        items={trendingLightboxItems}
        index={trendingLightboxIdx}
        onChangeIndex={setTrendingLightboxIdx}
        onClose={() => setTrendingLightboxIdx(null)}
        kickerPrefix="Trending Styles"
        onOpenSizeGuide={() => onOpenSizeGuide('shirts')}
      />
    </section>
  );
}
