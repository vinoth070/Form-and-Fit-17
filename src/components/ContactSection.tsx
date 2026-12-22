import { MapPin, Phone, Users } from 'lucide-react';
import { BRAND } from '../data/brand';
import { InstagramGlyph, WhatsAppGlyph } from './Header';

export function ContactSection() {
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
              Get in Touch
            </p>
            <h2
              id="contact-heading"
              className="mt-3 font-display text-[clamp(2.3rem,4.2vw,3.6rem)] font-normal leading-[1.03] tracking-[-0.015em] text-[#f3ede2]"
            >
              Connect with {BRAND.name}
            </h2>
            <p className="mt-5 max-w-[48ch] text-[15px] leading-relaxed text-[#a69e90]">
              Reach the Tiruppur store directly by phone or WhatsApp, join our community group for
              fresh in-store arrivals, or follow us on Instagram.
            </p>

            <div className="mt-8 space-y-5 border-t border-[rgba(243,237,226,0.12)] pt-7 text-[14px]">
              <div>
                <p className="m-0 text-[10px] font-medium uppercase tracking-[0.18em] text-[#d8c39a]">
                  Store
                </p>
                <p className="mt-1.5 text-[#f3ede2]">
                  {BRAND.name} — {BRAND.descriptor}
                </p>
              </div>
              <div>
                <p className="m-0 text-[10px] font-medium uppercase tracking-[0.18em] text-[#d8c39a]">
                  Phone
                </p>
                <a
                  href={BRAND.phoneHref}
                  className="mt-1.5 inline-block text-[#f3ede2] tabular-nums transition-colors hover:text-[#d8c39a]"
                >
                  {BRAND.phoneDisplay}
                </a>
              </div>
              <div>
                <p className="m-0 text-[10px] font-medium uppercase tracking-[0.18em] text-[#d8c39a]">
                  Address
                </p>
                <p className="mt-1.5 max-w-[48ch] leading-relaxed text-[#a69e90]">
                  {BRAND.address} ({BRAND.secondaryLocation})
                </p>
              </div>
              <div>
                <p className="m-0 text-[10px] font-medium uppercase tracking-[0.18em] text-[#d8c39a]">
                  Standard Hours
                </p>
                <p className="mt-1.5 text-[#a69e90] tabular-nums">
                  Every day · {BRAND.hoursLabel} ({BRAND.hoursNote})
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Primary WhatsApp Community Group Button */}
            <a
              href={BRAND.whatsappGroupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-whatsapp flex min-h-[76px] flex-col items-start justify-center gap-1.5 px-6 py-5 transition-all hover:-translate-y-0.5 sm:col-span-2"
            >
              <span className="inline-flex items-center gap-2.5 text-[14px] font-semibold tracking-[0.06em]">
                <WhatsAppGlyph size={20} />
                <span>JOIN OUR WHATSAPP COMMUNITY</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[12px] text-white/90">
                <Users size={13} strokeWidth={1.8} aria-hidden="true" />
                Open the official FORM &amp; FIT WhatsApp group
              </span>
            </a>

            {/* Separate Direct WhatsApp Contact */}
            <a
              href={BRAND.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-outline-luxury flex min-h-[68px] flex-col items-start justify-center gap-1 px-6 py-4 transition-all hover:-translate-y-0.5"
            >
              <span className="inline-flex items-center gap-2 text-[13px] font-medium tracking-[0.04em] text-[#f3ede2]">
                <WhatsAppGlyph size={17} />
                <span>Direct WhatsApp</span>
              </span>
              <span className="text-[12px] text-[#a69e90] tabular-nums">{BRAND.phoneDisplay}</span>
            </a>

            {/* Phone Call */}
            <a
              href={BRAND.phoneHref}
              className="btn-outline-luxury flex min-h-[68px] flex-col items-start justify-center gap-1 px-6 py-4 transition-all hover:-translate-y-0.5"
            >
              <span className="inline-flex items-center gap-2 text-[13px] font-medium tracking-[0.04em] text-[#f3ede2]">
                <Phone size={16} strokeWidth={1.7} aria-hidden="true" />
                <span>Call the Store</span>
              </span>
              <span className="text-[12px] text-[#a69e90] tabular-nums">{BRAND.phoneDisplay}</span>
            </a>

            {/* Instagram Profile */}
            <a
              href={BRAND.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-instagram flex min-h-[68px] flex-col items-start justify-center gap-1 px-6 py-4 transition-all hover:-translate-y-0.5 sm:col-span-2"
            >
              <span className="inline-flex items-center gap-2.5 text-[14px] font-semibold tracking-[0.06em]">
                <InstagramGlyph size={19} />
                <span>FOLLOW US ON INSTAGRAM</span>
              </span>
              <span className="text-[12px] text-white/90">@form_and__fit</span>
            </a>

            {/* Updated Google Maps Directions */}
            <a
              href={BRAND.mapsUrl}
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
