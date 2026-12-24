import { ExternalLink, MapPin, Scissors } from 'lucide-react';

export const STORE_GOOGLE_MAPS_URL = 'https://maps.app.goo.gl/UVxwV2DiFdWT6BrF9';

interface FreeAlterationBannerProps {
  compact?: boolean;
  className?: string;
}

export function FreeAlterationBanner({ compact = false, className = '' }: FreeAlterationBannerProps) {
  return (
    <a
      href={STORE_GOOGLE_MAPS_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Free alteration available at FORM & FIT — open store location in Google Maps"
      className={`group block border border-[rgba(216,195,154,0.34)] bg-[linear-gradient(135deg,rgba(216,195,154,0.1)_0%,rgba(15,15,17,0.96)_60%)] no-underline transition-colors hover:border-[rgba(216,195,154,0.68)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d8c39a] ${
        compact ? 'px-4 py-3' : 'px-5 py-4 sm:px-6'
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center border border-[#d8c39a]/45 bg-[#d8c39a]/12 text-[#d8c39a] transition-colors group-hover:bg-[#d8c39a]/22">
            <Scissors size={15} strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="m-0 text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[#d8c39a]">
              Free Alteration Available
            </p>
            <p className="m-0 mt-1 text-[13px] leading-relaxed text-[#e6dfd3]">
              Shop at FORM &amp; FIT and enjoy free alteration on eligible clothing purchased from our store.
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 border border-[rgba(216,195,154,0.38)] bg-[#d8c39a]/10 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#d8c39a] transition-colors group-hover:bg-[#d8c39a] group-hover:text-[#0b0b0c]">
          <MapPin size={12} aria-hidden="true" />
          <span>View Store Map</span>
          <ExternalLink size={11} aria-hidden="true" />
        </span>
      </div>
    </a>
  );
}
