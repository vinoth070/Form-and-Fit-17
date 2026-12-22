import { MapPin, Phone } from 'lucide-react';
import { useEffect } from 'react';
import { InstagramGlyph, WhatsAppGlyph } from '../components/Header';
import { useStore } from '../context/StoreContext';
import { BRAND } from '../data/brand';
import { buildWhatsAppLink } from '../lib/format';

export function PolicyPage({ type }: { type: 'privacy' | 'terms' | 'returns' | 'contact' }) {
  const { settings } = useStore();

  const meta = {
    privacy: { title: 'Privacy Policy', body: settings.privacyPolicy || '' },
    terms: { title: 'Terms & Conditions', body: settings.termsPolicy || '' },
    returns: { title: 'Returns & Exchanges', body: settings.returnPolicy || '' },
    contact: { title: 'Contact FORM & FIT', body: settings.deliveryPolicy || '' },
  }[type];

  useEffect(() => {
    document.title = `${meta.title} — FORM & FIT`;
  }, [meta.title]);

  return (
    <div className="min-h-[70vh] bg-[#080809] px-6 py-14 sm:px-10">
      <div className="mx-auto max-w-3xl border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-8 sm:p-10">
        <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
          {BRAND.name} — {BRAND.descriptor}
        </p>
        <h1 className="mt-2 font-display text-[clamp(2rem,4vw,3rem)] font-normal text-[#f3ede2]">
          {meta.title}
        </h1>

        {type === 'contact' ? (
          <div className="mt-6 space-y-5 text-[14px] leading-relaxed text-[#c7c0b3]">
            <p className="m-0">{settings.address || BRAND.address}</p>
            <p className="m-0">Open daily: {settings.hoursLabel || BRAND.hoursLabel}</p>
            <div className="flex flex-wrap gap-3 pt-2">
              <a
                href={buildWhatsAppLink(settings.whatsappNumber, 'Hello FORM & FIT, I have a question.')}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-whatsapp inline-flex h-11 items-center gap-2 px-5 text-[12px] font-semibold"
              >
                <WhatsAppGlyph size={15} />
                <span>WhatsApp Support</span>
              </a>
              <a href={BRAND.phoneHref} className="btn-outline-luxury inline-flex h-11 items-center gap-2 px-5 text-[12px]">
                <Phone size={15} />
                <span>{settings.phoneDisplay || BRAND.phoneDisplay}</span>
              </a>
              <a href={settings.instagramUrl || BRAND.instagramUrl} target="_blank" rel="noopener noreferrer" className="btn-instagram inline-flex h-11 items-center gap-2 px-5 text-[12px]">
                <InstagramGlyph size={15} />
                <span>Instagram</span>
              </a>
              <a href={settings.mapsUrl || BRAND.mapsUrl} target="_blank" rel="noopener noreferrer" className="btn-outline-luxury inline-flex h-11 items-center gap-2 px-5 text-[12px]">
                <MapPin size={15} />
                <span>Google Maps</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="mt-6 whitespace-pre-line text-[14.5px] leading-relaxed text-[#c7c0b3]">
            {meta.body || 'Policy content will be updated by the store owner in Admin > Settings.'}
          </div>
        )}
      </div>
    </div>
  );
}
