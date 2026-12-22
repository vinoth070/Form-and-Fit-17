import { ArrowUp, MapPin } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BRAND } from '../data/brand';
import { InstagramGlyph, WhatsAppGlyph } from './Header';

export function FloatingActions() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > 420);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-[70] flex flex-col gap-2 sm:bottom-6 sm:right-6"
      aria-label="Quick contact shortcuts"
    >
      <a
        href={BRAND.whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Direct WhatsApp chat"
        title="WhatsApp"
        className="btn-whatsapp flex h-10 w-10 items-center justify-center rounded-full shadow-lg transition-transform hover:scale-105"
      >
        <WhatsAppGlyph size={18} />
      </a>
      <a
        href={BRAND.instagramUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Follow us on Instagram"
        title="Instagram"
        className="btn-instagram flex h-10 w-10 items-center justify-center rounded-full shadow-lg transition-transform hover:scale-105"
      >
        <InstagramGlyph size={17} />
      </a>
      <a
        href={BRAND.mapsUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Get Directions on Google Maps"
        title="Directions"
        className="btn-champagne flex h-10 w-10 items-center justify-center rounded-full shadow-lg transition-transform hover:scale-105"
      >
        <MapPin size={17} strokeWidth={1.8} />
      </a>
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        aria-label="Back to top"
        title="Back to top"
        className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[rgba(216,195,154,0.38)] bg-[#101012] text-[#f3ede2] shadow-lg transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
      >
        <ArrowUp size={16} strokeWidth={1.8} />
      </button>
    </div>
  );
}
