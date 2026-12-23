import { Heart, MapPin, Menu, Shield, User, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useHomepageCms } from '../context/HomepageCmsContext';
import { useStore } from '../context/StoreContext';
import { BRAND } from '../data/brand';
import { fetchVisibleNavigationItems } from '../lib/firestoreService';
import { BagDrawer } from './BagDrawer';

interface HeaderNavItem {
  label: string;
  href: string;
  to: string;
  isRoute?: boolean;
}

const DEFAULT_NAV_ITEMS: HeaderNavItem[] = [
  { label: 'Home', href: '#home', to: '/' },
  { label: 'Runway', href: '#runway', to: '/#runway' },
  { label: 'Shop', href: '/collections', to: '/collections', isRoute: true },
  { label: 'Collections', href: '#collections', to: '/#collections' },
  { label: 'New Arrivals', href: '#new-arrivals', to: '/#new-arrivals' },
  { label: 'Accessories', href: '#accessories', to: '/#accessories' },
  { label: 'Visit Store', href: '#visit', to: '/#visit' },
  { label: 'Contact', href: '#contact', to: '/#contact' },
];

export function BackpackBagIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {/* Top grab handle */}
      <path d="M9.5 6V4.6a2.5 2.5 0 0 1 5 0V6" />
      {/* Backpack main shell */}
      <path d="M6 10.5C6 7.8 8.2 6 12 6s6 1.8 6 4.5v8.2a2.3 2.3 0 0 1-2.3 2.3H8.3A2.3 2.3 0 0 1 6 18.7v-8.2z" />
      {/* Front zipper pocket */}
      <path d="M8.5 14h7v4a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-4z" />
      <path d="M10.2 14h3.6" stroke="#d8c39a" strokeWidth="1.4" />
      {/* Side strap hints */}
      <path d="M6 11.5H4.8a1 1 0 0 0-1 1v4.2a1 1 0 0 0 1 1H6" />
      <path d="M18 11.5h1.2a1 1 0 0 1 1 1v4.2a1 1 0 0 1-1 1H18" />
    </svg>
  );
}

export function WhatsAppGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.04 2C6.51 2 2.02 6.49 2.02 12.02c0 1.77.46 3.5 1.34 5.02L2 22l5.12-1.34a9.97 9.97 0 0 0 4.92 1.26h.01c5.52 0 10.01-4.49 10.01-10.01S17.57 2 12.04 2zm5.83 14.12c-.25.7-1.44 1.34-1.99 1.42-.51.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.28-5.06-4.48-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.6-.37.8-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.84 2.05.91 2.2.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.32.39-.45.52-.15.15-.31.31-.13.61.18.3.78 1.29 1.67 2.09 1.15 1.02 2.11 1.34 2.41 1.49.3.15.47.12.65-.07.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.35.08.13.08.73-.17 1.42z" />
    </svg>
  );
}

export function InstagramGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.5" cy="6.5" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function Header() {
  const { cartCount, wishlistCount, user, isAnyStaff } = useStore();
  const { getSectionContent } = useHomepageCms();
  const headerCms = getSectionContent('header');
  const brandName = headerCms?.heading || BRAND.name;
  const brandDescriptor = headerCms?.subtitle || BRAND.descriptor;
  const brandLogoUrl = headerCms?.mediaUrl || BRAND.logoUrl;

  const location = useLocation();
  const isHome = location.pathname === '/';

  const [menuOpen, setMenuOpen] = useState(false);
  const [bagOpen, setBagOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeHref, setActiveHref] = useState('#runway');
  const [navItems, setNavItems] = useState<HeaderNavItem[]>(DEFAULT_NAV_ITEMS);

  useEffect(() => {
    let active = true;
    fetchVisibleNavigationItems()
      .then((list) => {
        if (!active || list.length === 0) return;
        setNavItems(
          list.map((item) => ({
            label: item.label,
            href: item.href,
            to: item.to,
            isRoute: item.isRoute,
          }))
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
      if (isHome && window.scrollY < 160) setActiveHref('#home');
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isHome]);

  useEffect(() => {
    if (!isHome) {
      setActiveHref(location.pathname.startsWith('/collections') ? '/collections' : '');
      return;
    }
    const ids = navItems
      .filter((i) => !i.isRoute)
      .map((item) => item.href.replace('#', ''))
      .filter((id) => id !== 'home');
    const sections = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (!sections.length) return;

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target?.id) {
          setActiveHref(`#${visible.target.id}`);
        }
      },
      { rootMargin: '-25% 0px -55% 0px', threshold: [0.1, 0.3, 0.5] }
    );

    sections.forEach((sec) => io.observe(sec));
    return () => io.disconnect();
  }, [isHome, location.pathname, navItems]);

  return (
    <>
      <header
        className={`site-header shopify-section-group-header-group ${
          scrolled ? 'is-scrolled' : ''
        }`}
      >
        <Link
          to="/"
          className="brand"
          aria-label={`${brandName} ${brandDescriptor} home`}
        >
          <span className="brand-logo-wrap">
            <img
              src={brandLogoUrl}
              alt={`${brandName} circular mark`}
              width={50}
              height={50}
              referrerPolicy="no-referrer"
            />
          </span>
          <span className="brand-text">
            <span className="brand-wordmark">{brandName}</span>
            <span className="brand-descriptor">{brandDescriptor}</span>
          </span>
        </Link>

        <nav aria-label="Main navigation">
          {navItems.map((item) =>
            item.isRoute || !isHome ? (
              <Link
                key={item.href + item.label}
                to={item.to}
                aria-current={
                  (item.isRoute && location.pathname.startsWith('/collections')) ||
                  activeHref === item.href
                    ? 'page'
                    : undefined
                }
                onClick={() => setActiveHref(item.href)}
              >
                {item.label}
              </Link>
            ) : (
              <a
                key={item.href + item.label}
                href={item.href}
                aria-current={activeHref === item.href ? 'page' : undefined}
                onClick={() => setActiveHref(item.href)}
              >
                {item.label}
              </a>
            )
          )}
        </nav>

        <div className="header-actions" aria-label="Shopping and account links">
          <Link
            to="/wishlist"
            data-wishlist-target
            className="header-icon-link relative"
            aria-label={`Wishlist (${wishlistCount})`}
            title="Wishlist"
          >
            <Heart size={16} strokeWidth={1.7} />
            {wishlistCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#d8c39a] px-1 text-[9px] font-bold text-[#0b0b0c] tabular-nums">
                {wishlistCount}
              </span>
            )}
          </Link>
          <button
            type="button"
            data-bag-target
            onClick={() => setBagOpen(true)}
            className="header-icon-link relative cursor-pointer"
            aria-label={`Bag (${cartCount})`}
            title="Bag"
          >
            <BackpackBagIcon size={17} />
            {cartCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#d8c39a] px-1 text-[9px] font-bold text-[#0b0b0c] tabular-nums">
                {cartCount}
              </span>
            )}
          </button>
          <Link
            to="/account"
            className="header-icon-link"
            aria-label={user ? 'My Account' : 'Sign In'}
            title={user ? 'Account' : 'Sign In'}
          >
            <User size={16} strokeWidth={1.7} />
          </Link>
          {isAnyStaff && (
            <Link
              to="/admin"
              className="header-icon-link border-[#d8c39a]/50 text-[#d8c39a]"
              aria-label="Admin Dashboard"
              title="Admin Dashboard"
            >
              <Shield size={16} strokeWidth={1.8} />
            </Link>
          )}
        </div>

        <button
          type="button"
          className="mobile-menu-btn"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? <X size={20} strokeWidth={1.5} /> : <Menu size={20} strokeWidth={1.5} />}
        </button>
      </header>

      {menuOpen && (
        <div
          className="fixed inset-x-0 top-[68px] z-[60] max-h-[calc(100svh-68px)] overflow-y-auto border-b border-[rgba(243,237,226,0.14)] bg-[#0b0b0c] px-5 py-5 min-[1100px]:hidden"
          role="dialog"
          aria-label="Mobile navigation"
        >
          <nav className="flex flex-col">
            {navItems.map((item) => (
              <Link
                key={item.href + item.label}
                to={item.to}
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[44px] items-center justify-between border-b border-[rgba(243,237,226,0.08)] text-[14px] font-medium tracking-[0.05em] text-[#f3ede2] last:border-b-0 hover:text-[#d8c39a]"
              >
                <span>{item.label}</span>
              </Link>
            ))}
            <Link
              to="/cart"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-[44px] items-center justify-between border-b border-[rgba(243,237,226,0.08)] text-[14px] font-medium text-[#d8c39a]"
            >
              <span>Bag ({cartCount})</span>
            </Link>
            <Link
              to="/wishlist"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-[44px] items-center justify-between border-b border-[rgba(243,237,226,0.08)] text-[14px] font-medium text-[#f3ede2]"
            >
              <span>Wishlist ({wishlistCount})</span>
            </Link>
            <Link
              to="/account"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-[44px] items-center justify-between border-b border-[rgba(243,237,226,0.08)] text-[14px] font-medium text-[#f3ede2]"
            >
              <span>{user ? 'My Account & Orders' : 'Sign In / Create Account'}</span>
            </Link>
            {isAnyStaff && (
              <Link
                to="/admin"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[44px] items-center justify-between text-[14px] font-semibold text-[#d8c39a]"
              >
                <span>Admin Console</span>
              </Link>
            )}
          </nav>

          <div className="mt-5 flex items-center gap-3 border-t border-[rgba(243,237,226,0.12)] pt-4">
            <a
              href={BRAND.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-whatsapp inline-flex h-10 flex-1 items-center justify-center gap-2 text-[12px] font-medium"
            >
              <WhatsAppGlyph size={15} />
              <span>WhatsApp</span>
            </a>
            <a
              href={BRAND.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-instagram inline-flex h-10 flex-1 items-center justify-center gap-2 text-[12px] font-medium"
            >
              <InstagramGlyph size={15} />
              <span>Instagram</span>
            </a>
            <a
              href={BRAND.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open store location in Google Maps"
              className="btn-champagne inline-flex h-10 w-11 shrink-0 items-center justify-center"
            >
              <MapPin size={16} strokeWidth={1.8} />
            </a>
          </div>
        </div>
      )}

      <BagDrawer open={bagOpen} onClose={() => setBagOpen(false)} />
    </>
  );
}
