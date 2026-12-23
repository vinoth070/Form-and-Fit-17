import { ExternalLink, MapPin, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useHomepageCms } from '../context/HomepageCmsContext';
import { BRAND } from '../data/brand';
import type { HomepageCmsItem } from '../types/commerce';
import { InstagramGlyph, WhatsAppGlyph } from './Header';

const DEFAULT_EXPLORE_LINKS: HomepageCmsItem[] = [
  { id: 'home', title: 'Home', linkUrl: '/', tag: 'explore', isPublished: true, sortOrder: 1 },
  { id: 'shop', title: 'Shop All', linkUrl: '/collections', tag: 'explore', isPublished: true, sortOrder: 2 },
  { id: 'track', title: 'Track Order', linkUrl: '/track-order', tag: 'explore', isPublished: true, sortOrder: 3 },
  { id: 'account', title: 'My Account', linkUrl: '/account', tag: 'explore', isPublished: true, sortOrder: 4 },
  { id: 'help', title: 'Help & Support', linkUrl: '/help', tag: 'explore', isPublished: true, sortOrder: 5 },
  { id: 'contact', title: 'Contact', linkUrl: '/contact', tag: 'explore', isPublished: true, sortOrder: 6 },
  { id: 'returns', title: 'Returns', linkUrl: '/returns', tag: 'explore', isPublished: true, sortOrder: 7 },
  { id: 'privacy', title: 'Privacy Policy', linkUrl: '/privacy', tag: 'explore', isPublished: true, sortOrder: 8 },
  { id: 'terms', title: 'Terms', linkUrl: '/terms', tag: 'explore', isPublished: true, sortOrder: 9 },
];

const DEFAULT_SOCIAL_LINKS: HomepageCmsItem[] = [
  { id: 'ig', title: 'Instagram', linkUrl: BRAND.instagramUrl, tag: 'social', category: 'instagram', isPublished: true, sortOrder: 1 },
  { id: 'wag', title: 'WhatsApp Group', linkUrl: BRAND.whatsappGroupUrl, tag: 'social', category: 'users', isPublished: true, sortOrder: 2 },
  { id: 'wa', title: `Direct WhatsApp (${BRAND.phoneDisplay})`, linkUrl: BRAND.whatsappUrl, tag: 'social', category: 'whatsapp', isPublished: true, sortOrder: 3 },
  { id: 'maps', title: 'Google Maps Directions', linkUrl: BRAND.mapsUrl, tag: 'social', category: 'map', isPublished: true, sortOrder: 4 },
];

function renderSocialIcon(category?: string) {
  switch ((category || '').toLowerCase()) {
    case 'instagram':
      return <InstagramGlyph size={16} />;
    case 'users':
      return <Users size={16} strokeWidth={1.7} aria-hidden="true" />;
    case 'whatsapp':
      return <WhatsAppGlyph size={16} />;
    case 'map':
      return <MapPin size={16} strokeWidth={1.7} aria-hidden="true" />;
    default:
      return <ExternalLink size={15} strokeWidth={1.7} aria-hidden="true" />;
  }
}

export function Footer() {
  const { isSectionVisible, getSectionContent } = useHomepageCms();
  if (!isSectionVisible('footer')) return null;

  const cms = getSectionContent('footer');
  const logoUrl = cms?.mediaUrl || BRAND.logoUrl;
  const heading = cms?.heading || `${BRAND.name} — ${BRAND.descriptor}`;
  const tagline = cms?.subtitle || BRAND.tagline;
  const summary =
    cms?.body ||
    `${BRAND.address} (${BRAND.secondaryLocation}). Open daily ${BRAND.hoursLabel}. ${BRAND.hoursNote}`;
  const copyrightBrand = cms?.extra?.copyrightBrand || `${BRAND.name} — ${BRAND.descriptor}`;
  const rightNote = cms?.extra?.rightNote || "In-Store Men's Wear Showcase";

  const hasCmsItems = Array.isArray(cms?.items);
  const visibleItems = hasCmsItems
    ? [...(cms!.items || [])].filter((i) => i.isPublished).sort((a, b) => a.sortOrder - b.sortOrder)
    : [];
  const exploreLinks = hasCmsItems
    ? visibleItems.filter((i) => i.tag === 'explore')
    : DEFAULT_EXPLORE_LINKS;
  const socialLinks = hasCmsItems
    ? visibleItems.filter((i) => i.tag === 'social')
    : DEFAULT_SOCIAL_LINKS;

  return (
    <footer className="border-t border-[rgba(216,195,154,0.18)] bg-[#060607] py-16 sm:py-20">
      <div className="mx-auto max-w-[1380px] px-6 sm:px-10 lg:px-14">
        <div className="grid grid-cols-1 gap-12 border-b border-[rgba(243,237,226,0.1)] pb-14 lg:grid-cols-[1.2fr_1fr_1fr]">
          {/* Brand Column */}
          <div>
            <div className="flex items-center gap-4">
              <span className="h-14 w-14 shrink-0 overflow-hidden rounded-full border border-[rgba(216,195,154,0.34)] bg-black">
                <img
                  src={logoUrl}
                  alt={`${heading} mark`}
                  className="h-full w-full scale-[1.07] object-cover object-center"
                  referrerPolicy="no-referrer"
                />
              </span>
              <div>
                <p className="m-0 font-display text-[22px] tracking-[0.12em] text-[#f3ede2]">
                  {heading}
                </p>
                <p className="m-0 mt-1 text-[10px] font-medium uppercase tracking-[0.26em] text-[#d8c39a]">
                  {tagline}
                </p>
              </div>
            </div>
            <p className="mt-6 max-w-[44ch] text-[13.5px] leading-relaxed text-[#a69e90]">
              {summary}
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
              {exploreLinks.map((item) => {
                const url = item.linkUrl || '/';
                const isExternal = url.startsWith('http://') || url.startsWith('https://');
                return isExternal ? (
                  <a
                    key={item.id}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-[#d8c39a]"
                  >
                    {item.title}
                  </a>
                ) : (
                  <Link key={item.id} to={url} className="transition-colors hover:text-[#d8c39a]">
                    {item.title}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Social & Community Column */}
          <div>
            <p className="m-0 text-[10px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
              Connect
            </p>
            <div className="mt-5 flex flex-col gap-3 text-[13px] text-[#c7c0b3]">
              {socialLinks.map((item) => (
                <a
                  key={item.id}
                  href={item.linkUrl || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2.5 transition-colors hover:text-[#d8c39a]"
                >
                  {renderSocialIcon(item.category)}
                  <span>{item.title}</span>
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-3 text-[12px] text-[#a69e90] sm:flex-row sm:items-center">
          <p className="m-0">
            © {new Date().getFullYear()} {copyrightBrand}. All rights reserved.
          </p>
          <p className="m-0 uppercase tracking-[0.18em] text-[#7f786b]">{rightNote}</p>
        </div>
      </div>
    </footer>
  );
}

