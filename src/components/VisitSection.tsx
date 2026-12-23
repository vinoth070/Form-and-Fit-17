import { ExternalLink, MapPin, Star, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useHomepageCms } from '../context/HomepageCmsContext';
import { BRAND, DAYS_OF_WEEK } from '../data/brand';

function getTodayName(): string {
  // JS getDay(): 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  const jsDay = new Date().getDay();
  const idx = (jsDay + 6) % 7;
  return DAYS_OF_WEEK[idx] ?? 'Monday';
}

function isWithinStandardHours(date: Date): boolean {
  const minutes = date.getHours() * 60 + date.getMinutes();
  // 10:00 AM (600) – 10:30 PM (1350)
  return minutes >= 600 && minutes < 1350;
}

export function VisitSection() {
  const { getSectionContent } = useHomepageCms();
  const cms = getSectionContent('visit');
  const eyebrow = cms?.eyebrow || 'Store Location';
  const heading = cms?.heading || `Visit ${BRAND.name}`;
  const exteriorUrl = cms?.mediaUrl || BRAND.storeExteriorUrl;
  const ctaLabel = cms?.ctaLabel || 'Get Directions';
  const mapsUrl = cms?.ctaHref || BRAND.mapsUrl;
  const rating = cms?.extra?.rating || BRAND.rating;
  const reviewCount = cms?.extra?.reviewCount || String(BRAND.reviewCount);
  const address = cms?.extra?.address || BRAND.address;
  const secondaryLocation = cms?.extra?.secondaryLocation || BRAND.secondaryLocation;
  const phoneDisplay = cms?.extra?.phoneDisplay || BRAND.phoneDisplay;
  const phoneHref = cms?.extra?.phoneHref || BRAND.phoneHref;
  const hoursLabel = cms?.extra?.hoursLabel || BRAND.hoursLabel;
  const hoursNote = cms?.extra?.hoursNote || BRAND.hoursNote;

  const [today, setToday] = useState<string>(() => getTodayName());
  const [selectedDay, setSelectedDay] = useState<string>(() => getTodayName());
  const [isOpenNow, setIsOpenNow] = useState<boolean>(() => isWithinStandardHours(new Date()));
  const [exteriorOpen, setExteriorOpen] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  // Auto-refresh today highlight right after midnight and update open status each minute
  useEffect(() => {
    let midnightTimer = 0;

    const scheduleMidnightUpdate = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        2
      );
      const delay = Math.max(1000, nextMidnight.getTime() - now.getTime());
      midnightTimer = window.setTimeout(() => {
        const nextToday = getTodayName();
        setToday(nextToday);
        setSelectedDay(nextToday);
        setIsOpenNow(isWithinStandardHours(new Date()));
        scheduleMidnightUpdate();
      }, delay);
    };

    scheduleMidnightUpdate();
    const minuteInterval = window.setInterval(() => {
      setIsOpenNow(isWithinStandardHours(new Date()));
      const currentDay = getTodayName();
      setToday((prev) => {
        if (prev !== currentDay) {
          setSelectedDay(currentDay);
          return currentDay;
        }
        return prev;
      });
    }, 60_000);

    return () => {
      window.clearTimeout(midnightTimer);
      window.clearInterval(minuteInterval);
    };
  }, []);

  useEffect(() => {
    if (!exteriorOpen) return;
    closeBtnRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExteriorOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [exteriorOpen]);

  return (
    <section
      id="visit"
      className="border-t border-[rgba(243,237,226,0.1)] bg-[#0d0d10] py-24 sm:py-32"
      aria-labelledby="visit-heading"
    >
      <div className="mx-auto max-w-[1380px] px-6 sm:px-10 lg:px-14">
        <div className="mb-12 flex flex-col justify-between gap-6 border-b border-[rgba(243,237,226,0.12)] pb-8 md:flex-row md:items-end">
          <div>
            <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
              {eyebrow}
            </p>
            <h2
              id="visit-heading"
              className="mt-3 font-display text-[clamp(2.4rem,4.4vw,3.7rem)] font-normal leading-[1.03] tracking-[-0.015em] text-[#f3ede2]"
            >
              {heading}
            </h2>
          </div>

          <div className="flex items-center gap-2.5 text-[14px] text-[#f3ede2]">
            <Star size={16} className="fill-[#d8c39a] text-[#d8c39a]" aria-hidden="true" />
            <span className="font-medium tabular-nums">{rating}</span>
            <span className="text-[#a69e90]" aria-hidden="true">
              ·
            </span>
            <span className="text-[#a69e90] tabular-nums">{reviewCount} Google reviews</span>
          </div>
        </div>

        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:gap-14">
          {/* Uploaded real store exterior photograph with click-to-enlarge */}
          <div className="flex flex-col">
            <button
              type="button"
              onClick={() => setExteriorOpen(true)}
              aria-label="Enlarge FORM & FIT store exterior photograph"
              className="group relative flex-1 cursor-pointer overflow-hidden border border-[rgba(216,195,154,0.24)] bg-[#141417] p-0 text-left"
            >
              <div className="relative h-full min-h-[380px] w-full aspect-[4/5] lg:aspect-auto">
                <img
                  src={exteriorUrl}
                  alt="FORM & FIT — MEN'S WEAR store exterior on Dharapuram Main Road, Tiruppur"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-5">
                  <p className="m-0 text-[11px] font-medium uppercase tracking-[0.16em] text-[#d8c39a]">
                    Store Exterior · Click to Enlarge
                  </p>
                  <p className="mt-1 text-[13px] text-[#f3ede2]">
                    {BRAND.name} — {secondaryLocation}
                  </p>
                </div>
              </div>
            </button>
          </div>

          {/* Complete Address, Maps Link & Interactive Opening Hours Panel */}
          <div className="flex flex-col justify-between gap-8 border border-[rgba(243,237,226,0.12)] bg-[#111114] p-7 sm:p-10">
            <div className="space-y-6">
              <div>
                <p className="m-0 text-[10px] font-medium uppercase tracking-[0.2em] text-[#d8c39a]">
                  Full Address
                </p>
                <p className="mt-2.5 text-[16px] leading-relaxed text-[#f3ede2]">{address}</p>
                <p className="mt-2 text-[13px] text-[#a69e90]">{secondaryLocation}</p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-champagne inline-flex min-h-[48px] items-center justify-center gap-2.5 px-6 text-[13px] font-semibold tracking-[0.04em] transition-colors"
                >
                  <MapPin size={17} strokeWidth={1.8} aria-hidden="true" />
                  <span>{ctaLabel}</span>
                  <ExternalLink size={14} strokeWidth={1.7} aria-hidden="true" />
                </a>

                <a
                  href={phoneHref}
                  className="btn-outline-luxury inline-flex min-h-[48px] items-center justify-center gap-2 px-5 text-[13px] font-medium tabular-nums transition-colors"
                >
                  <span>{phoneDisplay}</span>
                </a>
              </div>
            </div>

            {/* Interactive Standard Opening Hours Panel */}
            <div className="border-t border-[rgba(243,237,226,0.12)] pt-7">
              <div className="flex flex-wrap items-baseline justify-between gap-4">
                <div>
                  <p className="m-0 text-[10px] font-medium uppercase tracking-[0.2em] text-[#d8c39a]">
                    Standard Opening Hours
                  </p>
                  <p className="mt-1 text-[13px] text-[#a69e90]">
                    Today ({today}):{' '}
                    <span className={isOpenNow ? 'font-medium text-[#d8c39a]' : 'text-[#f3ede2]'}>
                      {isOpenNow
                        ? 'Open now (standard hours)'
                        : 'Currently outside standard hours'}
                    </span>
                  </p>
                </div>
                <span className="text-[12px] font-medium text-[#f3ede2] tabular-nums">
                  {selectedDay}: {hoursLabel}
                </span>
              </div>

              <div
                className="mt-5 grid grid-cols-1 divide-y divide-[rgba(243,237,226,0.08)] border border-[rgba(243,237,226,0.1)]"
                role="tablist"
                aria-label="Store opening hours by day"
              >
                {DAYS_OF_WEEK.map((day) => {
                  const isToday = day === today;
                  const isActive = day === selectedDay;
                  return (
                    <button
                      key={day}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-current={isToday ? 'date' : undefined}
                      onClick={() => setSelectedDay(day)}
                      className={`flex w-full cursor-pointer items-center justify-between border-l-2 px-4 py-3 text-[13px] transition-colors ${
                        isToday
                          ? 'border-l-[#d8c39a] bg-[rgba(216,195,154,0.14)] text-[#f3ede2]'
                          : isActive
                          ? 'border-l-[rgba(216,195,154,0.5)] bg-[rgba(243,237,226,0.06)] text-[#f3ede2]'
                          : 'border-l-transparent bg-transparent text-[#a69e90] hover:bg-[rgba(243,237,226,0.04)] hover:text-[#f3ede2]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <span
                          className={
                            isToday
                              ? 'font-semibold text-[#d8c39a]'
                              : isActive
                              ? 'font-medium text-[#f3ede2]'
                              : ''
                          }
                        >
                          {day}
                        </span>
                        {isToday && (
                          <span className="border border-[rgba(216,195,154,0.55)] bg-[#d8c39a] px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-[#0b0b0c]">
                            Today
                          </span>
                        )}
                      </span>
                      <span
                        className={`tabular-nums ${
                          isToday ? 'font-medium text-[#f3ede2]' : ''
                        }`}
                      >
                        {hoursLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              <p className="mt-4 text-[12px] leading-relaxed text-[#a69e90]">
                {hoursNote} Status shown is based on your device&apos;s local clock against
                standard hours; please call ahead on holidays to confirm availability.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Store Exterior Full-Screen Lightbox */}
      {exteriorOpen && (
        <div
          className="fixed inset-0 z-[140] flex flex-col items-center justify-center bg-black/92 p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label="FORM & FIT store exterior full view"
          onClick={(e) => {
            if (e.target === e.currentTarget) setExteriorOpen(false);
          }}
        >
          <div className="mb-4 flex w-full max-w-[920px] items-center justify-between gap-4">
            <p className="m-0 text-[12px] uppercase tracking-[0.18em] text-[#d8c39a]">
              {BRAND.name} — Store Exterior, Tiruppur
            </p>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={() => setExteriorOpen(false)}
              aria-label="Close exterior photograph viewer"
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.28)] text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
            >
              <X size={18} strokeWidth={1.6} />
            </button>
          </div>
          <div className="flex max-h-[80vh] w-full max-w-[920px] items-center justify-center overflow-hidden border border-[rgba(243,237,226,0.14)] bg-[#0f0f11]">
            <img
              src={exteriorUrl}
              alt="FORM & FIT — MEN'S WEAR store exterior on Dharapuram Main Road, Tiruppur"
              referrerPolicy="no-referrer"
              className="max-h-[80vh] w-auto max-w-full object-contain"
            />
          </div>
        </div>
      )}
    </section>
  );
}
