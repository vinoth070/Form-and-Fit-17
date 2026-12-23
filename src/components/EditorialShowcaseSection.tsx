import { Expand } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useHomepageCms } from '../context/HomepageCmsContext';
import { COLLECTION_IMAGES, EDITORIAL_STORIES } from '../data/brand';
import { ImageLightbox, type LightboxItem } from './ImageLightbox';
import { ProgressiveImage } from './ProgressiveImage';

const SHOWCASE_IDS = [1, 3, 6, 9, 14, 17];
const OUTFIT_INSPIRATION_PAIRS = [
  {
    title: 'Weekend Ease',
    note: 'Crisp cotton tops anchored with relaxed sage and olive drawstring silhouettes.',
    ids: [1, 2],
  },
  {
    title: 'Tailored Contrast',
    note: 'Structured button-downs elevated by bright ivory denim and pleated trousers.',
    ids: [16, 17],
  },
];

interface ShowcaseEntry {
  id: string | number;
  src: string;
  alt: string;
  label: string;
  note: string;
}

interface PairEntry {
  id: string;
  title: string;
  note: string;
  images: Array<{ src: string; alt: string; label: string }>;
}

interface StoryEntry {
  id: string;
  title: string;
  chapter: string;
  tag: string;
  excerpt: string;
  src: string;
  alt: string;
}

export function EditorialShowcaseSection() {
  const { getSectionContent } = useHomepageCms();
  const cms = getSectionContent('editorial_showcase');

  const [showcaseIdx, setShowcaseIdx] = useState<number | null>(null);
  const [storyIdx, setStoryIdx] = useState<number | null>(null);

  const showcaseItems: ShowcaseEntry[] = useMemo(() => {
    if (cms && Array.isArray(cms.items)) {
      return cms.items
        .filter((it) => it.isPublished !== false && (it.tag || 'showcase').toLowerCase() === 'showcase' && Boolean(it.imageUrl))
        .map((it, idx) => ({
          id: it.id || `showcase-${idx}`,
          src: it.imageUrl || '',
          alt: it.title || it.label || 'Editorial Look',
          label: it.label || it.title || 'Editorial Look',
          note: it.description || '',
        }));
    }
    return SHOWCASE_IDS.map((id) => COLLECTION_IMAGES.find((i) => i.id === id))
      .filter((x): x is (typeof COLLECTION_IMAGES)[number] => Boolean(x))
      .map((i) => ({ id: i.id, src: i.src, alt: i.alt, label: i.label, note: i.fabricNote }));
  }, [cms]);

  const pairEntries: PairEntry[] = useMemo(() => {
    if (cms && Array.isArray(cms.items)) {
      return cms.items
        .filter((it) => it.isPublished !== false && (it.tag || '').toLowerCase() === 'pair')
        .map((it, idx) => {
          const imgs: Array<{ src: string; alt: string; label: string }> = [];
          if (it.imageUrl) imgs.push({ src: it.imageUrl, alt: it.title || 'Pair Look 1', label: it.title || 'Pair Look 1' });
          if (it.extra?.secondImageUrl) imgs.push({ src: it.extra.secondImageUrl, alt: `${it.title || 'Pair'} look 2`, label: it.title || 'Pair Look 2' });
          return {
            id: it.id || `pair-${idx}`,
            title: it.title || 'Outfit Pair',
            note: it.description || '',
            images: imgs,
          };
        });
    }
    return OUTFIT_INSPIRATION_PAIRS.map((pair, idx) => ({
      id: `pair-${idx}`,
      title: pair.title,
      note: pair.note,
      images: pair.ids
        .map((id) => COLLECTION_IMAGES.find((i) => i.id === id))
        .filter((x): x is (typeof COLLECTION_IMAGES)[number] => Boolean(x))
        .map((img) => ({ src: img.src, alt: img.alt, label: img.label })),
    }));
  }, [cms]);

  const storyEntries: StoryEntry[] = useMemo(() => {
    if (cms && Array.isArray(cms.items)) {
      return cms.items
        .filter((it) => it.isPublished !== false && (it.tag || '').toLowerCase() === 'story')
        .map((it, idx) => ({
          id: it.id || `story-${idx}`,
          title: it.title || 'Editorial Story',
          chapter: it.subtitle || '',
          tag: it.category || '',
          excerpt: it.description || '',
          src: it.imageUrl || '',
          alt: it.title || 'Editorial Story',
        }));
    }
    return EDITORIAL_STORIES.map((story) => {
      const img = COLLECTION_IMAGES.find((i) => i.id === story.imageId);
      return {
        id: story.id,
        title: story.title,
        chapter: story.chapter,
        tag: story.tag,
        excerpt: story.excerpt,
        src: img?.src || '',
        alt: img?.alt || story.title,
      };
    });
  }, [cms]);

  const storyLightboxItems: LightboxItem[] = useMemo(
    () =>
      storyEntries.map((story) => ({
        id: story.id,
        src: story.src,
        alt: story.alt,
        label: story.title,
        note: story.excerpt,
      })),
    [storyEntries]
  );

  const showcaseLightboxItems: LightboxItem[] = useMemo(
    () =>
      showcaseItems.map((i) => ({
        id: i.id,
        src: i.src,
        alt: i.alt,
        label: i.label,
        note: i.note,
      })),
    [showcaseItems]
  );

  const eyebrow = cms ? cms.eyebrow || '' : 'Lookbook Strip';
  const heading = cms ? cms.heading || 'Latest Fashion Showcase' : 'Latest Fashion Showcase';
  const subtitle = cms ? cms.subtitle || '' : 'Editorial selection from the FORM & FIT archive.';
  const pairsEyebrow = cms ? cms.extra?.pairsEyebrow || '' : 'Pairing Notes';
  const pairsHeading = cms ? cms.extra?.pairsHeading || 'Outfit Inspiration' : 'Outfit Inspiration';
  const storiesEyebrow = cms ? cms.extra?.storiesEyebrow || '' : 'The Journal';
  const storiesHeading = cms ? cms.extra?.storiesHeading || 'Fashion Editorial Stories' : 'Fashion Editorial Stories';
  const storiesSubtitle = cms
    ? cms.extra?.storiesSubtitle || ''
    : 'Three chapters drawn from FORM & FIT styling notes.';

  return (
    <section
      id="editorial"
      className="border-t border-[rgba(243,237,226,0.1)] bg-[#0b0b0e] py-24 sm:py-32"
      aria-labelledby="editorial-heading"
    >
      <div className="mx-auto max-w-[1380px] px-6 sm:px-10 lg:px-14">
        {/* Latest Fashion Showcase */}
        {showcaseItems.length > 0 && (
          <div>
            <div className="flex flex-col justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-8 md:flex-row md:items-end">
              <div>
                {eyebrow && (
                  <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
                    {eyebrow}
                  </p>
                )}
                <h2
                  id="editorial-heading"
                  className="mt-3 font-display text-[clamp(2.2rem,4vw,3.4rem)] font-normal leading-[1.04] tracking-[-0.015em] text-[#f3ede2]"
                >
                  {heading}
                </h2>
              </div>
              {subtitle && <p className="m-0 text-[13px] text-[#a69e90]">{subtitle}</p>}
            </div>

            <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {showcaseItems.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setShowcaseIdx(idx)}
                  className="group relative aspect-[3/4] w-full cursor-pointer overflow-hidden border border-[rgba(243,237,226,0.1)] bg-[#141417] p-0 text-left"
                  aria-label={`Inspect ${item.label}`}
                >
                  <ProgressiveImage
                    src={item.src}
                    alt={item.alt}
                    className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.08]"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent p-3">
                    <p className="m-0 text-[11px] font-medium leading-snug text-[#f3ede2]">
                      {item.label}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Outfit Inspiration */}
        {pairEntries.length > 0 && (
          <div className="mt-24 border-t border-[rgba(243,237,226,0.12)] pt-16">
            <div className="max-w-xl">
              {pairsEyebrow && (
                <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
                  {pairsEyebrow}
                </p>
              )}
              <h2 className="mt-3 font-display text-[clamp(2.1rem,3.8vw,3.2rem)] font-normal leading-[1.04] tracking-[-0.015em] text-[#f3ede2]">
                {pairsHeading}
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
              {pairEntries.map((pair) => (
                <div
                  key={pair.id}
                  className="border border-[rgba(243,237,226,0.1)] bg-[#101014] p-6 sm:p-8"
                >
                  <div className="grid grid-cols-2 gap-4">
                    {pair.images.map((img, iIdx) => {
                      const matchIdx = showcaseItems.findIndex((s) => s.src === img.src);
                      return (
                        <button
                          key={`${pair.id}-${iIdx}`}
                          type="button"
                          onClick={() => {
                            if (matchIdx >= 0) setShowcaseIdx(matchIdx);
                          }}
                          className="group relative aspect-[4/5] w-full cursor-pointer overflow-hidden border border-[rgba(243,237,226,0.1)] bg-[#16161a] p-0"
                          aria-label={`View ${img.label}`}
                        >
                          <ProgressiveImage
                            src={img.src}
                            alt={img.alt}
                            className="object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                          />
                          <span
                            aria-hidden="true"
                            className="absolute bottom-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-[#d8c39a] opacity-0 transition-opacity group-hover:opacity-100"
                          >
                            <Expand size={13} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <h3 className="mt-6 font-display text-[28px] font-normal text-[#f3ede2]">
                    {pair.title}
                  </h3>
                  {pair.note && (
                    <p className="mt-2 text-[14px] leading-relaxed text-[#a69e90]">{pair.note}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Fashion Editorial Stories */}
        {storyEntries.length > 0 && (
          <div className="mt-24 border-t border-[rgba(243,237,226,0.12)] pt-16">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                {storiesEyebrow && (
                  <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
                    {storiesEyebrow}
                  </p>
                )}
                <h2 className="mt-3 font-display text-[clamp(2.1rem,3.8vw,3.2rem)] font-normal leading-[1.04] tracking-[-0.015em] text-[#f3ede2]">
                  {storiesHeading}
                </h2>
              </div>
              {storiesSubtitle && (
                <p className="m-0 text-[13px] text-[#a69e90]">{storiesSubtitle}</p>
              )}
            </div>

            <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
              {storyEntries.map((story, idx) => (
                <article
                  key={story.id}
                  className="group flex flex-col border border-[rgba(243,237,226,0.1)] bg-[#101014]"
                >
                  {story.src && (
                    <button
                      type="button"
                      onClick={() => setStoryIdx(idx)}
                      className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden border-0 bg-[#151518] p-0"
                      aria-label={`Open story image: ${story.title}`}
                    >
                      <ProgressiveImage
                        src={story.src}
                        alt={story.alt}
                        className="object-cover transition-transform duration-700 group-hover:scale-[1.06]"
                      />
                    </button>
                  )}
                  <div className="flex flex-1 flex-col p-6">
                    {(story.chapter || story.tag) && (
                      <p className="m-0 text-[10px] font-medium uppercase tracking-[0.2em] text-[#d8c39a]">
                        {[story.chapter, story.tag].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    <h3 className="mt-2 font-display text-[26px] font-normal leading-tight text-[#f3ede2]">
                      {story.title}
                    </h3>
                    {story.excerpt && (
                      <p className="mt-3 text-[13.5px] leading-relaxed text-[#a69e90]">
                        {story.excerpt}
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </div>

      <ImageLightbox
        items={showcaseLightboxItems}
        index={showcaseIdx}
        onChangeIndex={setShowcaseIdx}
        onClose={() => setShowcaseIdx(null)}
        kickerPrefix="Latest Showcase"
      />

      <ImageLightbox
        items={storyLightboxItems}
        index={storyIdx}
        onChangeIndex={setStoryIdx}
        onClose={() => setStoryIdx(null)}
        kickerPrefix="Editorial Story"
      />
    </section>
  );
}
