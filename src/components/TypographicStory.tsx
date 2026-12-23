import { useEffect, useRef, useState } from 'react';
import { useHomepageCms } from '../context/HomepageCmsContext';

const DEFAULT_LINES = [
  { text: 'STYLE IS AN EXPRESSION.', accent: false },
  { text: 'DEFINED BY FORM.', accent: true },
  { text: 'PERFECT STYLE FOR EVERY MAN.', accent: false },
];

export function TypographicStory() {
  const { getSectionContent } = useHomepageCms();
  const cms = getSectionContent('typographic_story');
  const eyebrow = cms?.eyebrow || 'Editorial Statement';
  const lines = Array.isArray(cms?.items)
    ? cms!.items
        .filter((it) => it.isPublished && it.title.trim())
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((it) => ({ text: it.title, accent: it.tag === 'accent' }))
    : DEFAULT_LINES;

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
      { threshold: 0.22 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  let wordCursor = 0;

  return (
    <section
      id="story"
      ref={sectionRef}
      className="relative overflow-hidden border-t border-[rgba(243,237,226,0.1)] bg-[#08080a] py-28 sm:py-36"
      aria-label="Brand statement"
    >
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_65%_55%_at_50%_50%,rgba(216,195,154,0.08),transparent_70%)]"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-[1320px] px-6 text-center sm:px-10 lg:px-14">
        <p className="m-0 text-[11px] font-medium uppercase tracking-[0.26em] text-[#d8c39a]">
          {eyebrow}
        </p>

        <div className="mt-10 flex flex-col items-center gap-5 sm:gap-7">
          {lines.map((line) => (
            <p
              key={line.text}
              className={`m-0 flex flex-wrap justify-center gap-x-[0.28em] font-display text-[clamp(2rem,5.4vw,4.7rem)] font-normal leading-[1.06] tracking-[0.02em] ${
                line.accent ? 'italic text-[#d8c39a]' : 'text-[#f3ede2]'
              }`}
            >
              {line.text.split(' ').map((word, idx) => {
                const delayMs = wordCursor * 95;
                wordCursor += 1;
                return (
                  <span
                    key={`${word}-${idx}`}
                    className={`story-word ${visible ? 'is-visible' : ''}`}
                    style={{ transitionDelay: `${delayMs}ms` }}
                  >
                    {word}
                  </span>
                );
              })}
            </p>
          ))}
        </div>

        <div
          className={`reveal-fade mx-auto mt-12 h-px w-24 bg-[#d8c39a]/50 ${
            visible ? 'is-visible' : ''
          }`}
          style={{ transitionDelay: '900ms' }}
          aria-hidden="true"
        />
      </div>
    </section>
  );
}
