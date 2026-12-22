import { Expand } from 'lucide-react';
import { useMemo, useState } from 'react';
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

export function EditorialShowcaseSection() {
  const [showcaseIdx, setShowcaseIdx] = useState<number | null>(null);
  const [storyIdx, setStoryIdx] = useState<number | null>(null);

  const showcaseItems = useMemo(
    () =>
      SHOWCASE_IDS.map((id) => COLLECTION_IMAGES.find((i) => i.id === id)).filter(
        (x): x is (typeof COLLECTION_IMAGES)[number] => Boolean(x)
      ),
    []
  );

  const storyLightboxItems: LightboxItem[] = useMemo(
    () =>
      EDITORIAL_STORIES.map((story) => {
        const img = COLLECTION_IMAGES.find((i) => i.id === story.imageId);
        return {
          id: story.id,
          src: img?.src || '',
          alt: img?.alt || story.title,
          label: story.title,
          note: story.excerpt,
        };
      }),
    []
  );

  const showcaseLightboxItems: LightboxItem[] = useMemo(
    () =>
      showcaseItems.map((i) => ({
        id: i.id,
        src: i.src,
        alt: i.alt,
        label: i.label,
        note: i.fabricNote,
      })),
    [showcaseItems]
  );

  return (
    <section
      id="editorial"
      className="border-t border-[rgba(243,237,226,0.1)] bg-[#0b0b0e] py-24 sm:py-32"
      aria-labelledby="editorial-heading"
    >
      <div className="mx-auto max-w-[1380px] px-6 sm:px-10 lg:px-14">
        {/* Latest Fashion Showcase */}
        <div>
          <div className="flex flex-col justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-8 md:flex-row md:items-end">
            <div>
              <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
                Lookbook Strip
              </p>
              <h2
                id="editorial-heading"
                className="mt-3 font-display text-[clamp(2.2rem,4vw,3.4rem)] font-normal leading-[1.04] tracking-[-0.015em] text-[#f3ede2]"
              >
                Latest Fashion Showcase
              </h2>
            </div>
            <p className="m-0 text-[13px] text-[#a69e90]">
              Editorial selection from the FORM &amp; FIT archive.
            </p>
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

        {/* Outfit Inspiration */}
        <div className="mt-24 border-t border-[rgba(243,237,226,0.12)] pt-16">
          <div className="max-w-xl">
            <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
              Pairing Notes
            </p>
            <h2 className="mt-3 font-display text-[clamp(2.1rem,3.8vw,3.2rem)] font-normal leading-[1.04] tracking-[-0.015em] text-[#f3ede2]">
              Outfit Inspiration
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
            {OUTFIT_INSPIRATION_PAIRS.map((pair) => (
              <div
                key={pair.title}
                className="border border-[rgba(243,237,226,0.1)] bg-[#101014] p-6 sm:p-8"
              >
                <div className="grid grid-cols-2 gap-4">
                  {pair.ids.map((id) => {
                    const img = COLLECTION_IMAGES.find((i) => i.id === id);
                    if (!img) return null;
                    const idx = showcaseItems.findIndex((s) => s.id === id);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          if (idx >= 0) setShowcaseIdx(idx);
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
                <p className="mt-2 text-[14px] leading-relaxed text-[#a69e90]">{pair.note}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Fashion Editorial Stories */}
        <div className="mt-24 border-t border-[rgba(243,237,226,0.12)] pt-16">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
                The Journal
              </p>
              <h2 className="mt-3 font-display text-[clamp(2.1rem,3.8vw,3.2rem)] font-normal leading-[1.04] tracking-[-0.015em] text-[#f3ede2]">
                Fashion Editorial Stories
              </h2>
            </div>
            <p className="m-0 text-[13px] text-[#a69e90]">
              Three chapters drawn from FORM &amp; FIT styling notes.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
            {EDITORIAL_STORIES.map((story, idx) => {
              const img = COLLECTION_IMAGES.find((i) => i.id === story.imageId);
              if (!img) return null;
              return (
                <article
                  key={story.id}
                  className="group flex flex-col border border-[rgba(243,237,226,0.1)] bg-[#101014]"
                >
                  <button
                    type="button"
                    onClick={() => setStoryIdx(idx)}
                    className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden border-0 bg-[#151518] p-0"
                    aria-label={`Open story image: ${story.title}`}
                  >
                    <ProgressiveImage
                      src={img.src}
                      alt={img.alt}
                      className="object-cover transition-transform duration-700 group-hover:scale-[1.06]"
                    />
                  </button>
                  <div className="flex flex-1 flex-col p-6">
                    <p className="m-0 text-[10px] font-medium uppercase tracking-[0.2em] text-[#d8c39a]">
                      {story.chapter} · {story.tag}
                    </p>
                    <h3 className="mt-2 font-display text-[26px] font-normal leading-tight text-[#f3ede2]">
                      {story.title}
                    </h3>
                    <p className="mt-3 text-[13.5px] leading-relaxed text-[#a69e90]">
                      {story.excerpt}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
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
