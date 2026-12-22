import { MapPin, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BRAND } from '../data/brand';
import { InstagramGlyph, WhatsAppGlyph } from './Header';

export function Footer() {
  return (
    <footer className="border-t border-[rgba(216,195,154,0.18)] bg-[#060607] py-16 sm:py-20">
      <div className="mx-auto max-w-[1380px] px-6 sm:px-10 lg:px-14">
        <div className="grid grid-cols-1 gap-12 border-b border-[rgba(243,237,226,0.1)] pb-14 lg:grid-cols-[1.2fr_1fr_1fr]">
          {/* Brand Column */}
          <div>
            <div className="flex items-center gap-4">
              <span className="h-14 w-14 shrink-0 overflow-hidden rounded-full border border-[rgba(216,195,154,0.34)] bg-black">
                <img
                  src={BRAND.logoUrl}
                  alt={`${BRAND.name} mark`}
                  className="h-full w-full scale-[1.07] object-cover object-center"
                  referrerPolicy="no-referrer"
                />
              </span>
              <div>
                <p className="m-0 font-display text-[22px] tracking-[0.12em] text-[#f3ede2]">
                  {BRAND.name} — {BRAND.descriptor}
                </p>
                <p className="m-0 mt-1 text-[10px] font-medium uppercase tracking-[0.26em] text-[#d8c39a]">
                  {BRAND.tagline}
                </p>
              </div>
            </div>
            <p className="mt-6 max-w-[44ch] text-[13.5px] leading-relaxed text-[#a69e90]">
              {BRAND.address} ({BRAND.secondaryLocation}). Open daily {BRAND.hoursLabel}.{' '}
              {BRAND.hoursNote}
            </p>
          </div>

          {/* Navigation Column */}
          <div>
            <p className="m-0 text-[10px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
              Explore
            </p>
            <nav
              aria-label="Footer navigation"
              className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-[13px] text-[#c7c0b3]"
            >
              <Link to="/" className="transition-colors hover:text-[#d8c39a]">
                Home
              </Link>
              <Link to="/collections" className="transition-colors hover:text-[#d8c39a]">
                Shop All
              </Link>
              <Link to="/track-order" className="transition-colors hover:text-[#d8c39a]">
                Track Order
              </Link>
              <Link to="/account" className="transition-colors hover:text-[#d8c39a]">
                My Account
              </Link>
              <Link to="/help" className="transition-colors hover:text-[#d8c39a]">
                Help &amp; Support
              </Link>
              <Link to="/contact" className="transition-colors hover:text-[#d8c39a]">
                Contact
              </Link>
              <Link to="/returns" className="transition-colors hover:text-[#d8c39a]">
                Returns
              </Link>
              <Link to="/privacy" className="transition-colors hover:text-[#d8c39a]">
                Privacy Policy
              </Link>
              <Link to="/terms" className="transition-colors hover:text-[#d8c39a]">
                Terms
              </Link>
            </nav>
          </div>

          {/* Social & Community Column */}
          <div>
            <p className="m-0 text-[10px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
              Connect
            </p>
            <div className="mt-5 flex flex-col gap-3 text-[13px] text-[#c7c0b3]">
              <a
                href={BRAND.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 transition-colors hover:text-[#d8c39a]"
              >
                <InstagramGlyph size={16} />
                <span>Instagram</span>
              </a>
              <a
                href={BRAND.whatsappGroupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 transition-colors hover:text-[#d8c39a]"
              >
                <Users size={16} strokeWidth={1.7} aria-hidden="true" />
                <span>WhatsApp Group</span>
              </a>
              <a
                href={BRAND.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 transition-colors hover:text-[#d8c39a]"
              >
                <WhatsAppGlyph size={16} />
                <span>Direct WhatsApp ({BRAND.phoneDisplay})</span>
              </a>
              <a
                href={BRAND.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 transition-colors hover:text-[#d8c39a]"
              >
                <MapPin size={16} strokeWidth={1.7} aria-hidden="true" />
                <span>Google Maps Directions</span>
              </a>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-3 text-[12px] text-[#a69e90] sm:flex-row sm:items-center">
          <p className="m-0">
            © {new Date().getFullYear()} {BRAND.name} — {BRAND.descriptor}. All rights reserved.
          </p>
          <p className="m-0 uppercase tracking-[0.18em] text-[#7f786b]">
            In-Store Men&apos;s Wear Showcase
          </p>
        </div>
      </div>
    </footer>
  );
}
