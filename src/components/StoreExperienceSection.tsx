import { Clock, CreditCard, MapPin, ShieldCheck, Star } from 'lucide-react';
import { useHomepageCms } from '../context/HomepageCmsContext';
import { BRAND } from '../data/brand';

const DEFAULT_PILLARS = [
  {
    id: 'styling',
    tag: 'shield',
    title: 'On-Site Styling',
    detail: "Dedicated men's wear selection curated in person at our Tiruppur store.",
  },
  {
    id: 'rating',
    tag: 'star',
    title: `${BRAND.rating} Google Rating`,
    detail: `Rated ${BRAND.rating} across ${BRAND.reviewCount} Google reviews by store visitors.`,
  },
  {
    id: 'hours',
    tag: 'clock',
    title: 'Daily Store Hours',
    detail: `Open every day ${BRAND.hoursLabel}. ${BRAND.hoursNote}`,
  },
  {
    id: 'payments',
    tag: 'card',
    title: 'In-Store Payments',
    detail: 'Credit cards, debit cards, and NFC mobile payments accepted at the counter.',
  },
];

function getPillarIcon(tag?: string) {
  switch ((tag || '').toLowerCase()) {
    case 'star':
      return Star;
    case 'clock':
      return Clock;
    case 'card':
      return CreditCard;
    default:
      return ShieldCheck;
  }
}

export function StoreExperienceSection() {
  const { getSectionContent } = useHomepageCms();
  const cms = getSectionContent('store_experience');
  const eyebrow = cms?.eyebrow || 'In-Person Hospitality';
  const heading = cms?.heading || 'Store Experience';
  const subtitle =
    cms?.subtitle ||
    `Browse our showcase online, then step inside ${BRAND.name} on Dharapuram Main Road to explore fit, fabric, and pairing guidance directly.`;
  const ctaLabel = cms?.ctaLabel || 'View Location';
  const ctaHref = cms?.ctaHref || BRAND.mapsUrl;

  const pillars = Array.isArray(cms?.items)
    ? [...cms!.items]
        .filter((it) => it.isPublished)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((it) => ({
          id: it.id,
          tag: it.tag,
          title: it.title,
          detail: it.description || '',
        }))
    : DEFAULT_PILLARS;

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
              {eyebrow}
            </p>
            <h2
              id="experience-heading"
              className="mt-3 font-display text-[clamp(2.2rem,4.1vw,3.5rem)] font-normal leading-[1.04] tracking-[-0.015em] text-[#f3ede2]"
            >
              {heading}
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-[#a69e90]">{subtitle}</p>
          </div>
          <a
            href={ctaHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-outline-luxury inline-flex min-h-[44px] items-center gap-2 px-5 text-[12px] font-medium uppercase tracking-[0.1em]"
          >
            <MapPin size={15} strokeWidth={1.7} />
            <span>{ctaLabel}</span>
          </a>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {pillars.map((pillar) => {
            const Icon = getPillarIcon(pillar.tag);
            return (
              <div
                key={pillar.id}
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

