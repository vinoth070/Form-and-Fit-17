import { useEffect, useRef, useState } from 'react';
import { useHomepageCms } from '../context/HomepageCmsContext';
import { BRAND } from '../data/brand';

export function AboutSection() {
  const { getSectionContent } = useHomepageCms();
  const cms = getSectionContent('about');
  const eyebrow = cms?.eyebrow || `${BRAND.descriptor} · Tiruppur`;
  const heading = cms?.heading || BRAND.tagline;
  const body =
    cms?.body ||
    `${BRAND.name} is a dedicated men's clothing destination on Dharapuram Main Road in Tiruppur, bringing together sharp everyday essentials and occasion-ready silhouettes under one roof. This digital showcase is designed for browsing looks ahead of your in-store visit.`;
  const emblemUrl = cms?.mediaUrl || BRAND.logoUrl;
  const servicesLabel = cms?.extra?.servicesLabel || 'Store Services';
  const services = cms?.extra?.services || BRAND.services;
  const paymentsLabel = cms?.extra?.paymentsLabel || 'In-Store Payments';
  const payments = cms?.extra?.payments || BRAND.inStorePayments;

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
      { threshold: 0.15 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section
      id="about"
      ref={sectionRef}
      className="border-t border-[rgba(243,237,226,0.1)] bg-[#09090b] py-24 sm:py-32"
      aria-labelledby="about-heading"
    >
      <div className="mx-auto grid max-w-[1260px] grid-cols-1 items-center gap-12 px-6 sm:px-10 lg:grid-cols-[260px_1fr] lg:gap-20 lg:px-14">
        <div
          className={`reveal-fade mx-auto w-[190px] sm:w-[220px] lg:mx-0 lg:w-[240px] ${
            visible ? 'is-visible' : ''
          }`}
        >
          <div className="aspect-square w-full overflow-hidden rounded-full border border-[rgba(216,195,154,0.28)] bg-black">
            <img
              src={emblemUrl}
              alt={`${BRAND.name} emblem`}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-full w-full scale-[1.07] object-cover object-center"
            />
          </div>
        </div>

        <div
          className={`reveal-fade ${visible ? 'is-visible' : ''}`}
          style={{ transitionDelay: '120ms' }}
        >
          <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
            {eyebrow}
          </p>
          <h2
            id="about-heading"
            className="mt-3 font-display text-[clamp(2.2rem,4vw,3.5rem)] font-normal leading-[1.06] tracking-[-0.015em] text-[#f3ede2]"
          >
            {heading}
          </h2>
          <p className="mt-6 max-w-[62ch] text-[15px] leading-[1.75] text-[rgba(243,237,226,0.78)]">
            {body}
          </p>

          <div className="mt-8 grid grid-cols-1 gap-6 border-t border-[rgba(243,237,226,0.12)] pt-7 sm:grid-cols-2">
            <div>
              <p className="m-0 text-[10px] font-medium uppercase tracking-[0.18em] text-[#d8c39a]">
                {servicesLabel}
              </p>
              <p className="mt-2 text-[14px] text-[#f3ede2]">{services}</p>
            </div>
            <div>
              <p className="m-0 text-[10px] font-medium uppercase tracking-[0.18em] text-[#d8c39a]">
                {paymentsLabel}
              </p>
              <p className="mt-2 text-[14px] text-[#a69e90]">{payments}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

