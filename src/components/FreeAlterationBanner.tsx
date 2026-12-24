import { Scissors } from 'lucide-react';

interface FreeAlterationBannerProps {
  compact?: boolean;
  className?: string;
}

export function FreeAlterationBanner({ compact = false, className = '' }: FreeAlterationBannerProps) {
  return (
    <div
      className={`border border-[rgba(216,195,154,0.34)] bg-[linear-gradient(135deg,rgba(216,195,154,0.1)_0%,rgba(15,15,17,0.96)_60%)] ${
        compact ? 'px-4 py-3' : 'px-5 py-4 sm:px-6'
      } ${className}`}
      role="note"
      aria-label="Free alteration service"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center border border-[#d8c39a]/45 bg-[#d8c39a]/12 text-[#d8c39a]">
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
    </div>
  );
}
