import { Clock, CreditCard, MapPin, ShieldCheck, Star } from 'lucide-react';
import { BRAND } from '../data/brand';

const EXPERIENCE_PILLARS = [
  {
    icon: ShieldCheck,
    title: 'On-Site Styling',
    detail: "Dedicated men's wear selection curated in person at our Tiruppur store.",
  },
  {
    icon: Star,
    title: `${BRAND.rating} Google Rating`,
    detail: `Rated ${BRAND.rating} across ${BRAND.reviewCount} Google reviews by store visitors.`,
  },
  {
    icon: Clock,
    title: 'Daily Store Hours',
    detail: `Open every day ${BRAND.hoursLabel}. ${BRAND.hoursNote}`,
  },
  {
    icon: CreditCard,
    title: 'In-Store Payments',
    detail: 'Credit cards, debit cards, and NFC mobile payments accepted at the counter.',
  },
];

export function StoreExperienceSection() {
  return (
    <section
      id="store-experience"
      className="border-t border-[rgba(243,237,226,0.1)] bg-[#0b0b0e] py-24 sm:py-28"
      aria-labelledby="experience-heading"
    >
      <div className="mx-auto max-w-[1380px] px-6 sm:px-10 lg:px-14">
        <div className="flex flex-col justify-between gap-6 border-b border-[rgba(243,237,226,0.12)] pb-9 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
              In-Person Hospitality
            </p>
            <h2
              id="experience-heading"
              className="mt-3 font-display text-[clamp(2.2rem,4.1vw,3.5rem)] font-normal leading-[1.04] tracking-[-0.015em] text-[#f3ede2]"
            >
              Store Experience
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-[#a69e90]">
              Browse our showcase online, then step inside {BRAND.name} on Dharapuram Main Road
              to explore fit, fabric, and pairing guidance directly.
            </p>
          </div>
          <a
            href={BRAND.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-outline-luxury inline-flex min-h-[44px] items-center gap-2 px-5 text-[12px] font-medium uppercase tracking-[0.1em]"
          >
            <MapPin size={15} strokeWidth={1.7} />
            <span>View Location</span>
          </a>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {EXPERIENCE_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="flex flex-col border border-[rgba(243,237,226,0.1)] bg-[#101014] p-6 transition-colors duration-300 hover:border-[rgba(216,195,154,0.4)]"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[rgba(216,195,154,0.3)] text-[#d8c39a]">
                  <Icon size={17} strokeWidth={1.6} aria-hidden="true" />
                </div>
                <h3 className="mt-5 font-display text-[24px] font-normal leading-tight text-[#f3ede2]">
                  {pillar.title}
                </h3>
                <p className="mt-2.5 text-[13px] leading-relaxed text-[#a69e90]">
                  {pillar.detail}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
