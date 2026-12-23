import { MapPin, Phone, Users } from 'lucide-react';
import { useHomepageCms } from '../context/HomepageCmsContext';
import { BRAND } from '../data/brand';
import { InstagramGlyph, WhatsAppGlyph } from './Header';

export function ContactSection() {
  const { getSectionContent } = useHomepageCms();
  const cms = getSectionContent('contact');
  const eyebrow = cms?.eyebrow || 'Get in Touch';
  const heading = cms?.heading || `Connect with ${BRAND.name}`;
  const subtitle =
    cms?.subtitle ||
    'Reach the Tiruppur store directly by phone or WhatsApp, join our community group for fresh in-store arrivals, or follow us on Instagram.';
  const storeName = cms?.extra?.storeName || `${BRAND.name} — ${BRAND.descriptor}`;
  const phoneDisplay = cms?.extra?.phoneDisplay || BRAND.phoneDisplay;
  const phoneHref = cms?.extra?.phoneHref || BRAND.phoneHref;
  const address = cms?.extra?.address || `${BRAND.address} (${BRAND.secondaryLocation})`;
  const hoursLabel = cms?.extra?.hoursLabel || BRAND.hoursLabel;
  const hoursNote = cms?.extra?.hoursNote || BRAND.hoursNote;
  const whatsappGroupUrl = cms?.extra?.whatsappGroupUrl || BRAND.whatsappGroupUrl;
  const whatsappGroupLabel = cms?.extra?.whatsappGroupLabel || 'JOIN OUR WHATSAPP COMMUNITY';
  const whatsappUrl = cms?.extra?.whatsappUrl || BRAND.whatsappUrl;
  const instagramUrl = cms?.extra?.instagramUrl || BRAND.instagramUrl;
  const instagramHandle = cms?.extra?.instagramHandle || '@form_and__fit';
  const mapsUrl = cms?.extra?.mapsUrl || BRAND.mapsUrl;

  return (
    <section
      id="contact"
      className="border-t border-[rgba(243,237,226,0.1)] bg-[#09090b] py-24 sm:py-32"
      aria-labelledby="contact-heading"
    >
      <div className="mx-auto max-w-[1380px] px-6 sm:px-10 lg:px-14">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[1fr_1.15fr] lg:items-start lg:gap-16">
          <div>
            <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
              {eyebrow}
            </p>
            <h2
              id="contact-heading"
              className="mt-3 font-display text-[clamp(2.3rem,4.2vw,3.6rem)] font-normal leading-[1.03] tracking-[-0.015em] text-[#f3ede2]"
            >
              {heading}
            </h2>
            <p className="mt-5 max-w-[48ch] text-[15px] leading-relaxed text-[#a69e90]">
              {subtitle}
            </p>

            <div className="mt-8 space-y-5 border-t border-[rgba(243,237,226,0.12)] pt-7 text-[14px]">
              <div>
                <p className="m-0 text-[10px] font-medium uppercase tracking-[0.18em] text-[#d8c39a]">
                  Store
                </p>
                <p className="mt-1.5 text-[#f3ede2]">{storeName}</p>
              </div>
              <div>
                <p className="m-0 text-[10px] font-medium uppercase tracking-[0.18em] text-[#d8c39a]">
                  Phone
                </p>
                <a
                  href={phoneHref}
                  className="mt-1.5 inline-block text-[#f3ede2] tabular-nums transition-colors hover:text-[#d8c39a]"
                >
                  {phoneDisplay}
                </a>
              </div>
              <div>
                <p className="m-0 text-[10px] font-medium uppercase tracking-[0.18em] text-[#d8c39a]">
                  Address
                </p>
                <p className="mt-1.5 max-w-[48ch] leading-relaxed text-[#a69e90]">{address}</p>
              </div>
              <div>
                <p className="m-0 text-[10px] font-medium uppercase tracking-[0.18em] text-[#d8c39a]">
                  Standard Hours
                </p>
                <p className="mt-1.5 text-[#a69e90] tabular-nums">
                  Every day · {hoursLabel} ({hoursNote})
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Primary WhatsApp Community Group Button */}
            <a
              href={whatsappGroupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-whatsapp flex min-h-[76px] flex-col items-start justify-center gap-1.5 px-6 py-5 transition-all hover:-translate-y-0.5 sm:col-span-2"
            >
              <span className="inline-flex items-center gap-2.5 text-[14px] font-semibold tracking-[0.06em]">
                <WhatsAppGlyph size={20} />
                <span>{whatsappGroupLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[12px] text-white/90">
                <Users size={13} strokeWidth={1.8} aria-hidden="true" />
                Open the official {BRAND.name} WhatsApp group
              </span>
            </a>

            {/* Separate Direct WhatsApp Contact */}
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-outline-luxury flex min-h-[68px] flex-col items-start justify-center gap-1 px-6 py-4 transition-all hover:-translate-y-0.5"
            >
              <span className="inline-flex items-center gap-2 text-[13px] font-medium tracking-[0.04em] text-[#f3ede2]">
                <WhatsAppGlyph size={17} />
                <span>Direct WhatsApp</span>
              </span>
              <span className="text-[12px] text-[#a69e90] tabular-nums">{phoneDisplay}</span>
            </a>

            {/* Phone Call */}
            <a
              href={phoneHref}
              className="btn-outline-luxury flex min-h-[68px] flex-col items-start justify-center gap-1 px-6 py-4 transition-all hover:-translate-y-0.5"
            >
              <span className="inline-flex items-center gap-2 text-[13px] font-medium tracking-[0.04em] text-[#f3ede2]">
                <Phone size={16} strokeWidth={1.7} aria-hidden="true" />
                <span>Call the Store</span>
              </span>
              <span className="text-[12px] text-[#a69e90] tabular-nums">{phoneDisplay}</span>
            </a>

            {/* Instagram Profile */}
            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-instagram flex min-h-[68px] flex-col items-start justify-center gap-1 px-6 py-4 transition-all hover:-translate-y-0.5 sm:col-span-2"
            >
              <span className="inline-flex items-center gap-2.5 text-[14px] font-semibold tracking-[0.06em]">
                <InstagramGlyph size={19} />
                <span>FOLLOW US ON INSTAGRAM</span>
              </span>
              <span className="text-[12px] text-white/90">{instagramHandle}</span>
            </a>

            {/* Updated Google Maps Directions */}
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-champagne flex min-h-[64px] items-center justify-center gap-2.5 px-6 py-4 text-[13px] font-semibold uppercase tracking-[0.08em] transition-all hover:-translate-y-0.5 sm:col-span-2"
            >
              <MapPin size={18} strokeWidth={1.8} aria-hidden="true" />
              <span>Get Directions on Google Maps</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

