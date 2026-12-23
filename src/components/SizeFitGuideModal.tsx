import { Check, Ruler, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BRAND } from '../data/brand';

export type SizeGuideTab = 'shirts' | 'bottoms' | 'footwear' | 'fits' | 'finder';

interface SizeFitGuideModalProps {
  open: boolean;
  initialTab?: SizeGuideTab;
  onClose: () => void;
}

type Unit = 'in' | 'cm';
type FitPref = 'slim' | 'regular' | 'relaxed';

const SHIRT_ROWS = [
  { size: 'S', chest: 38, neck: 15, shoulder: 17, length: 27, sleeve: 24 },
  { size: 'M', chest: 40, neck: 15.5, shoulder: 17.5, length: 28, sleeve: 24.5 },
  { size: 'L', chest: 42, neck: 16, shoulder: 18.2, length: 29, sleeve: 25 },
  { size: 'XL', chest: 44, neck: 16.5, shoulder: 19, length: 30, sleeve: 25.5 },
  { size: 'XXL', chest: 46, neck: 17.2, shoulder: 19.7, length: 30.5, sleeve: 26 },
];

const BOTTOM_ROWS = [
  { size: '28', waist: 28, hip: 36, thigh: 22, rise: 10, inseam: 30 },
  { size: '30', waist: 30, hip: 38, thigh: 23, rise: 10.2, inseam: 30.5 },
  { size: '32', waist: 32, hip: 40, thigh: 24, rise: 10.5, inseam: 31 },
  { size: '34', waist: 34, hip: 42, thigh: 25, rise: 10.8, inseam: 31.5 },
  { size: '36', waist: 36, hip: 44, thigh: 26, rise: 11.2, inseam: 32 },
  { size: '38', waist: 38, hip: 46, thigh: 27, rise: 11.5, inseam: 32 },
];

const FOOTWEAR_ROWS = [
  { uk: '6', us: '7', eu: '40', lengthCm: 25.0 },
  { uk: '7', us: '8', eu: '41', lengthCm: 25.8 },
  { uk: '8', us: '9', eu: '42', lengthCm: 26.6 },
  { uk: '9', us: '10', eu: '43', lengthCm: 27.5 },
  { uk: '10', us: '11', eu: '44', lengthCm: 28.3 },
  { uk: '11', us: '12', eu: '45', lengthCm: 29.1 },
];

const FIT_SILHOUETTES = [
  {
    name: 'Slim Fit',
    easeLabel: 'Tailored Close',
    easePct: 48,
    summary:
      'Closer through the chest, waist, and leg opening for a sharp, contemporary line.',
    bestFor: 'Structured evening shirts, crisp smart-casual outfits, and sleek layering.',
  },
  {
    name: 'Regular / Classic Fit',
    easeLabel: 'Balanced Drape',
    easePct: 68,
    summary:
      'Balanced ease through the shoulders and torso with a straight, versatile drape.',
    bestFor: 'Everyday button-downs, office wear, and traditional festive pairings.',
  },
  {
    name: 'Relaxed Fit',
    easeLabel: 'Generous Ease',
    easePct: 90,
    summary:
      'Generous volume with soft movement across the chest and thigh for all-day comfort.',
    bestFor: 'Drawstring trousers, pleated silhouettes, and laid-back weekend styling.',
  },
];

const TABS: Array<{ id: SizeGuideTab; label: string }> = [
  { id: 'shirts', label: 'Shirts & Tops' },
  { id: 'bottoms', label: 'Trousers & Denim' },
  { id: 'footwear', label: 'Footwear' },
  { id: 'fits', label: 'Fit Silhouettes' },
  { id: 'finder', label: 'Size Finder' },
];

function formatMeasure(inches: number, unit: Unit): string {
  if (unit === 'in') {
    return `${Number.isInteger(inches) ? inches : inches.toFixed(1)}"`;
  }
  return `${Math.round(inches * 2.54)} cm`;
}

function formatCm(cm: number, unit: Unit): string {
  if (unit === 'cm') return `${cm.toFixed(1)} cm`;
  return `${(cm / 2.54).toFixed(1)}"`;
}

function estimateShirtSize(chestIn: number, fit: FitPref): string {
  const offset = fit === 'slim' ? -0.5 : fit === 'relaxed' ? 1.5 : 0;
  const target = chestIn + offset;
  if (target <= 39) return 'S';
  if (target <= 41) return 'M';
  if (target <= 43) return 'L';
  if (target <= 45) return 'XL';
  return 'XXL';
}

function estimateShoulderSize(shoulderIn: number, fit: FitPref): string {
  const offset = fit === 'slim' ? -0.2 : fit === 'relaxed' ? 0.4 : 0;
  const target = shoulderIn + offset;
  if (target <= 17.2) return 'S';
  if (target <= 17.85) return 'M';
  if (target <= 18.6) return 'L';
  if (target <= 19.35) return 'XL';
  return 'XXL';
}

interface ShirtFitResult {
  recommended: string;
  chestSize: string;
  shoulderSize: string;
  note: string;
  alternateSize: string | null;
  scores: Array<{ size: string; pct: number; chestDiff: number; shoulderDiff: number }>;
}

function calculateShirtFit(chestIn: number, shoulderIn: number, fit: FitPref): ShirtFitResult {
  const chestOffset = fit === 'slim' ? -0.5 : fit === 'relaxed' ? 1.5 : 0;
  const shoulderOffset = fit === 'slim' ? -0.2 : fit === 'relaxed' ? 0.4 : 0;
  const targetChest = chestIn + chestOffset;
  const targetShoulder = shoulderIn + shoulderOffset;

  const chestSize = estimateShirtSize(chestIn, fit);
  const shoulderSize = estimateShoulderSize(shoulderIn, fit);

  const scores = SHIRT_ROWS.map((row) => {
    const chestDiff = Number((row.chest - targetChest).toFixed(1));
    const shoulderDiff = Number((row.shoulder - targetShoulder).toFixed(1));
    // Shoulder fit is weighted strongly because shoulders are hardest to alter.
    const penalty = Math.abs(chestDiff) * 9 + Math.abs(shoulderDiff) * 18;
    const pct = Math.max(15, Math.min(99, Math.round(100 - penalty)));
    return { size: row.size, pct, chestDiff, shoulderDiff };
  });

  const bestIdx = SHIRT_ROWS.findIndex(
    (r) => r.size === scores.reduce((a, b) => (b.pct > a.pct ? b : a)).size
  );
  const chestIdx = SHIRT_ROWS.findIndex((r) => r.size === chestSize);
  const shoulderIdx = SHIRT_ROWS.findIndex((r) => r.size === shoulderSize);

  let recommendedIdx = bestIdx;
  let note = 'Balanced match across both your chest and shoulder measurements.';
  let alternateSize: string | null = null;

  if (shoulderIdx > chestIdx) {
    recommendedIdx = shoulderIdx;
    alternateSize = chestSize;
    note = `Your shoulders align with ${shoulderSize} while your chest aligns with ${chestSize}. We recommend ${shoulderSize} for natural shoulder drape — it can be lightly tapered at the waist if needed.`;
  } else if (chestIdx > shoulderIdx) {
    recommendedIdx = chestIdx;
    alternateSize = shoulderSize;
    note = `Your chest aligns with ${chestSize} while your shoulders align with ${shoulderSize}. We recommend ${chestSize} so buttons sit flat without pulling.`;
  } else if (fit === 'slim') {
    note = 'Tailored close match across chest and shoulders. Consider sizing up one step if you prefer extra movement.';
  } else if (fit === 'relaxed') {
    note = 'Comfortable relaxed ease across shoulders and torso for effortless everyday wear.';
  }

  return {
    recommended: SHIRT_ROWS[recommendedIdx]?.size || 'M',
    chestSize,
    shoulderSize,
    note,
    alternateSize,
    scores,
  };
}

function estimateBottomSize(waistIn: number, fit: FitPref): string {
  const offset = fit === 'slim' ? 0 : fit === 'relaxed' ? 1.2 : 0.4;
  const target = waistIn + offset;
  if (target <= 29) return '28';
  if (target <= 31) return '30';
  if (target <= 33) return '32';
  if (target <= 35) return '34';
  if (target <= 37) return '36';
  return '38';
}

export function SizeFitGuideModal({
  open,
  initialTab = 'shirts',
  onClose,
}: SizeFitGuideModalProps) {
  const [unit, setUnit] = useState<Unit>('in');
  const [tab, setTab] = useState<SizeGuideTab>(initialTab);
  const [highlightedSize, setHighlightedSize] = useState<string | null>(null);

  // Interactive Size Finder state (stored internally in inches)
  const [finderGarment, setFinderGarment] = useState<'shirt' | 'bottom'>('shirt');
  const [chestIn, setChestIn] = useState<number>(40);
  const [shoulderIn, setShoulderIn] = useState<number>(17.5);
  const [waistIn, setWaistIn] = useState<number>(32);
  const [fitPref, setFitPref] = useState<FitPref>('regular');

  const closeRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setHighlightedSize(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Capture phase ensures Escape closes only the Size Guide when stacked over a lightbox
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey, true);
      previousFocusRef.current?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  const shirtFit = useMemo(
    () => calculateShirtFit(chestIn, shoulderIn, fitPref),
    [chestIn, shoulderIn, fitPref]
  );

  const suggestedSize = useMemo(() => {
    return finderGarment === 'shirt'
      ? shirtFit.recommended
      : estimateBottomSize(waistIn, fitPref);
  }, [finderGarment, shirtFit.recommended, waistIn, fitPref]);

  if (!open) return null;

  const viewInChart = () => {
    setHighlightedSize(suggestedSize);
    setTab(finderGarment === 'shirt' ? 'shirts' : 'bottoms');
  };

  return (
    <div
      className="fixed inset-0 z-[160] flex items-center justify-center bg-black/90 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="size-guide-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex max-h-[92vh] w-full max-w-[840px] flex-col overflow-hidden border border-[rgba(216,195,154,0.36)] bg-[#0f0f11] text-[#f3ede2] shadow-[0_32px_90px_rgba(0,0,0,0.85)]">
        {/* Corner editorial hairlines */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 h-4 w-4 border-l-2 border-t-2 border-[#d8c39a]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-0 h-4 w-4 border-r-2 border-t-2 border-[#d8c39a]"
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] px-5 py-5 sm:px-8 sm:py-6">
          <div>
            <p className="m-0 inline-flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
              <Ruler size={13} strokeWidth={1.6} aria-hidden="true" />
              <span>{BRAND.name} Reference Guide</span>
            </p>
            <h2
              id="size-guide-title"
              className="mt-1.5 font-display text-[clamp(1.85rem,3.4vw,2.6rem)] font-normal leading-tight text-[#f3ede2]"
            >
              Size &amp; Fit Guide
            </h2>
          </div>

          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close size and fit guide"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.24)] text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
          >
            <X size={16} strokeWidth={1.6} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto px-5 py-5 sm:px-8 sm:py-7">
          {/* Controls: Tabs + Unit Toggle */}
          <div className="flex flex-col justify-between gap-4 border-b border-[rgba(243,237,226,0.1)] pb-5 lg:flex-row lg:items-center">
            <div
              role="tablist"
              aria-label="Size guide sections"
              className="flex flex-wrap gap-2"
            >
              {TABS.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setTab(item.id);
                      setHighlightedSize(null);
                    }}
                    className={`cursor-pointer border px-3.5 py-2 text-[11px] font-medium uppercase tracking-[0.11em] transition-colors ${
                      active
                        ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]'
                        : 'border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3] hover:border-[#d8c39a] hover:text-[#d8c39a]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {tab !== 'fits' && (
              <div
                className="inline-flex self-start border border-[rgba(243,237,226,0.18)] p-0.5 lg:self-auto"
                role="group"
                aria-label="Measurement unit"
              >
                <button
                  type="button"
                  onClick={() => setUnit('in')}
                  aria-pressed={unit === 'in'}
                  className={`cursor-pointer border-0 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors ${
                    unit === 'in'
                      ? 'bg-[#d8c39a] text-[#0b0b0c]'
                      : 'bg-transparent text-[#a69e90] hover:text-[#f3ede2]'
                  }`}
                >
                  Inches
                </button>
                <button
                  type="button"
                  onClick={() => setUnit('cm')}
                  aria-pressed={unit === 'cm'}
                  className={`cursor-pointer border-0 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors ${
                    unit === 'cm'
                      ? 'bg-[#d8c39a] text-[#0b0b0c]'
                      : 'bg-transparent text-[#a69e90] hover:text-[#f3ede2]'
                  }`}
                >
                  CM
                </button>
              </div>
            )}
          </div>

          <p className="mt-4 text-[12px] leading-relaxed text-[#a69e90]">
            Standard general reference measurements for men&apos;s wear. Actual garment fit can
            vary by cut and fabric — visit {BRAND.name}, Tiruppur, to try pieces on in store for
            your exact fit.
          </p>

          {/* Shirts & Tops Table */}
          {tab === 'shirts' && (
            <div className="mt-5 space-y-5">
              <div className="overflow-x-auto border border-[rgba(243,237,226,0.12)]">
                <table className="w-full min-w-[520px] border-collapse text-left text-[13px]">
                  <thead className="bg-[#161619] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
                    <tr>
                      <th className="px-4 py-3">Size</th>
                      <th className="px-4 py-3">Chest</th>
                      <th className="px-4 py-3">Collar / Neck</th>
                      <th className="px-4 py-3">Shoulder</th>
                      <th className="px-4 py-3">Length</th>
                      <th className="px-4 py-3">Sleeve</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(243,237,226,0.08)] tabular-nums">
                    {SHIRT_ROWS.map((row) => {
                      const isMatch = highlightedSize === row.size;
                      return (
                        <tr
                          key={row.size}
                          className={`transition-colors ${
                            isMatch
                              ? 'bg-[rgba(216,195,154,0.16)]'
                              : 'hover:bg-[rgba(216,195,154,0.06)]'
                          }`}
                        >
                          <td className="px-4 py-3 font-semibold text-[#f3ede2]">
                            <span className="inline-flex items-center gap-2">
                              <span>{row.size}</span>
                              {isMatch && (
                                <Check
                                  size={14}
                                  strokeWidth={2.2}
                                  className="text-[#d8c39a]"
                                  aria-label="Suggested size"
                                />
                              )}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[#d4cec3]">
                            {formatMeasure(row.chest, unit)}
                          </td>
                          <td className="px-4 py-3 text-[#d4cec3]">
                            {formatMeasure(row.neck, unit)}
                          </td>
                          <td className="px-4 py-3 text-[#d4cec3]">
                            {formatMeasure(row.shoulder, unit)}
                          </td>
                          <td className="px-4 py-3 text-[#d4cec3]">
                            {formatMeasure(row.length, unit)}
                          </td>
                          <td className="px-4 py-3 text-[#d4cec3]">
                            {formatMeasure(row.sleeve, unit)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="border-l-2 border-[#d8c39a] bg-[#141417] px-4 py-3 text-[12.5px] leading-relaxed text-[#a69e90]">
                  <strong className="block font-medium text-[#f3ede2]">
                    Shoulder Guideline (Shirts, Kurtas &amp; Jackets)
                  </strong>
                  Measure straight across the upper back from one outer shoulder bone seam to the
                  other while standing relaxed. Seam should sit squarely on the shoulder edge —
                  never drooping past the arm or pulling inward. Because shoulders are the hardest
                  area to alter, always prioritize shoulder fit first for structured shirts and
                  blazers.
                </div>
                <div className="border-l-2 border-[#d8c39a] bg-[#141417] px-4 py-3 text-[12.5px] leading-relaxed text-[#a69e90]">
                  <strong className="block font-medium text-[#f3ede2]">
                    Chest Guideline (Ease by Fit)
                  </strong>
                  Wrap the tape horizontally around the fullest part of the chest, snug beneath the
                  arms without compressing your breath. Allow{' '}
                  <span className="text-[#f3ede2]">+2&quot; to +3&quot;</span> garment ease for
                  Slim Fit shirts, <span className="text-[#f3ede2]">+3.5&quot; to +4.5&quot;</span>{' '}
                  for Regular Fit, and <span className="text-[#f3ede2]">+5&quot;+</span> for
                  Relaxed Fit or festive kurtas. Buttons should lie flat with zero gapping.
                </div>
              </div>

              <div className="border-l-2 border-[rgba(216,195,154,0.5)] bg-[#141417] px-4 py-3 text-[12.5px] leading-relaxed text-[#a69e90]">
                <strong className="font-medium text-[#f3ede2]">
                  Traditional Veshti, T-Shirts &amp; Festive Pairing:
                </strong>{' '}
                Standard single and double veshtis use free-size draping — pair with your regular
                shirt size above for balanced shoulder ease. For knits and tees, a softer seam may
                sit up to <span className="text-[#f3ede2]">0.25&quot;</span> off the bone for a
                relaxed drape.
              </div>
            </div>
          )}

          {/* Trousers & Denim Table */}
          {tab === 'bottoms' && (
            <div className="mt-5 space-y-5">
              <div className="overflow-x-auto border border-[rgba(243,237,226,0.12)]">
                <table className="w-full min-w-[520px] border-collapse text-left text-[13px]">
                  <thead className="bg-[#161619] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
                    <tr>
                      <th className="px-4 py-3">Waist Size</th>
                      <th className="px-4 py-3">Waist</th>
                      <th className="px-4 py-3">Hip</th>
                      <th className="px-4 py-3">Thigh</th>
                      <th className="px-4 py-3">Front Rise</th>
                      <th className="px-4 py-3">Inseam</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(243,237,226,0.08)] tabular-nums">
                    {BOTTOM_ROWS.map((row) => {
                      const isMatch = highlightedSize === row.size;
                      return (
                        <tr
                          key={row.size}
                          className={`transition-colors ${
                            isMatch
                              ? 'bg-[rgba(216,195,154,0.16)]'
                              : 'hover:bg-[rgba(216,195,154,0.06)]'
                          }`}
                        >
                          <td className="px-4 py-3 font-semibold text-[#f3ede2]">
                            <span className="inline-flex items-center gap-2">
                              <span>{row.size}</span>
                              {isMatch && (
                                <Check
                                  size={14}
                                  strokeWidth={2.2}
                                  className="text-[#d8c39a]"
                                  aria-label="Suggested size"
                                />
                              )}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[#d4cec3]">
                            {formatMeasure(row.waist, unit)}
                          </td>
                          <td className="px-4 py-3 text-[#d4cec3]">
                            {formatMeasure(row.hip, unit)}
                          </td>
                          <td className="px-4 py-3 text-[#d4cec3]">
                            {formatMeasure(row.thigh, unit)}
                          </td>
                          <td className="px-4 py-3 text-[#d4cec3]">
                            {formatMeasure(row.rise, unit)}
                          </td>
                          <td className="px-4 py-3 text-[#d4cec3]">
                            {formatMeasure(row.inseam, unit)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="border-l-2 border-[#d8c39a] bg-[#141417] px-4 py-3 text-[12.5px] leading-relaxed text-[#a69e90]">
                <strong className="font-medium text-[#f3ede2]">
                  Proportion Pairing (Trousers &amp; Denim with Shirts):
                </strong>{' '}
                For a clean athletic silhouette, match trouser rise and taper to your upper-body
                shoulder &amp; chest build. Men with broader chests (42&quot;+ / shoulder 18.5&quot;+)
                typically balance best with mid-rise straight or relaxed-tapered cuts rather than
                ultra-skinny legs.
              </div>
            </div>
          )}

          {/* Footwear Table */}
          {tab === 'footwear' && (
            <div className="mt-5 space-y-5">
              <div className="overflow-x-auto border border-[rgba(243,237,226,0.12)]">
                <table className="w-full min-w-[440px] border-collapse text-left text-[13px]">
                  <thead className="bg-[#161619] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
                    <tr>
                      <th className="px-4 py-3">India / UK</th>
                      <th className="px-4 py-3">US</th>
                      <th className="px-4 py-3">EU</th>
                      <th className="px-4 py-3">Foot Length</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(243,237,226,0.08)] tabular-nums">
                    {FOOTWEAR_ROWS.map((row) => (
                      <tr
                        key={row.uk}
                        className="transition-colors hover:bg-[rgba(216,195,154,0.06)]"
                      >
                        <td className="px-4 py-3 font-semibold text-[#f3ede2]">UK {row.uk}</td>
                        <td className="px-4 py-3 text-[#d4cec3]">US {row.us}</td>
                        <td className="px-4 py-3 text-[#d4cec3]">EU {row.eu}</td>
                        <td className="px-4 py-3 text-[#d4cec3]">
                          {formatCm(row.lengthCm, unit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="border-l-2 border-[#d8c39a] bg-[#141417] px-4 py-3 text-[12.5px] leading-relaxed text-[#a69e90]">
                <strong className="font-medium text-[#f3ede2]">Footwear Fit Note:</strong>{' '}
                Measure both feet standing in the afternoon when slightly expanded, from heel to
                longest toe. Allow ~0.5&quot; (1.2 cm) of toe room in formal loafers or derbies; if
                between sizes, size up when pairing with medium dress socks. (Shoulder &amp; chest
                measurements apply to tops and tailored layering only.)
              </div>
            </div>
          )}

          {/* Fit Silhouettes */}
          {tab === 'fits' && (
            <div className="mt-5 space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {FIT_SILHOUETTES.map((fit) => (
                  <div
                    key={fit.name}
                    className="flex flex-col border border-[rgba(243,237,226,0.12)] bg-[#141417] p-5"
                  >
                    <p className="m-0 text-[10px] font-medium uppercase tracking-[0.18em] text-[#a69e90]">
                      {fit.easeLabel}
                    </p>
                    <h3 className="mt-1 font-display text-[24px] font-normal text-[#d8c39a]">
                      {fit.name}
                    </h3>
                    <div
                      className="mt-3 h-[3px] w-full bg-[rgba(243,237,226,0.1)]"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full bg-[#d8c39a]"
                        style={{ width: `${fit.easePct}%` }}
                      />
                    </div>
                    <p className="mt-3.5 text-[13px] leading-relaxed text-[#f3ede2]">
                      {fit.summary}
                    </p>
                    <p className="mt-auto border-t border-[rgba(243,237,226,0.09)] pt-3 text-[12px] leading-relaxed text-[#a69e90]">
                      <span className="font-medium text-[#d4cec3]">Best for:</span> {fit.bestFor}
                    </p>
                  </div>
                ))}
              </div>

              {/* Shoulder & Chest Ease Comparison Table */}
              <div className="overflow-x-auto border border-[rgba(243,237,226,0.12)]">
                <table className="w-full min-w-[520px] border-collapse text-left text-[12.5px]">
                  <thead className="bg-[#161619] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
                    <tr>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Shoulder Fit Guideline</th>
                      <th className="px-4 py-3">Chest Ease Guideline</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(243,237,226,0.08)] text-[#d4cec3]">
                    <tr>
                      <td className="px-4 py-3 font-medium text-[#f3ede2]">Formal &amp; Dress Shirts</td>
                      <td className="px-4 py-3">Exact seam on shoulder bone; zero droop past armhead.</td>
                      <td className="px-4 py-3">Slim: +2.5&quot; · Regular: +4&quot; · Placket lies flat.</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium text-[#f3ede2]">Casual &amp; Linen Shirts</td>
                      <td className="px-4 py-3">On the bone or up to +0.25&quot; relaxed drop.</td>
                      <td className="px-4 py-3">Regular: +4&quot;–5&quot; · Relaxed: +5.5&quot; breathable ease.</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium text-[#f3ede2]">Kurtas &amp; Festive Wear</td>
                      <td className="px-4 py-3">Natural shoulder edge with free arm lift.</td>
                      <td className="px-4 py-3">Add +4&quot; to +6&quot; ease over bare chest for crisp drape.</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium text-[#f3ede2]">Blazers &amp; Overshirts</td>
                      <td className="px-4 py-3">Size for layered shirt beneath (+0.25&quot;–0.5&quot;).</td>
                      <td className="px-4 py-3">Single button fastens smoothly with no X-pull lines.</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium text-[#f3ede2]">T-Shirts &amp; Polos</td>
                      <td className="px-4 py-3">Slim hugs bone; boxy/relaxed drops 0.5&quot;–1&quot;.</td>
                      <td className="px-4 py-3">Slim: +1.5&quot;–2&quot; · Regular: +3&quot; · Relaxed: +4.5&quot;+.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Interactive Size Finder */}
          {tab === 'finder' && (
            <div className="mt-5 grid grid-cols-1 gap-6 border border-[rgba(243,237,226,0.12)] bg-[#141417] p-5 sm:grid-cols-[1.2fr_0.8fr] sm:p-7">
              <div className="space-y-5">
                <div>
                  <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#d8c39a]">
                    1. Garment Type
                  </p>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFinderGarment('shirt')}
                      aria-pressed={finderGarment === 'shirt'}
                      className={`cursor-pointer border px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.11em] transition-colors ${
                        finderGarment === 'shirt'
                          ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]'
                          : 'border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3] hover:border-[#d8c39a]'
                      }`}
                    >
                      Shirts &amp; Tops
                    </button>
                    <button
                      type="button"
                      onClick={() => setFinderGarment('bottom')}
                      aria-pressed={finderGarment === 'bottom'}
                      className={`cursor-pointer border px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.11em] transition-colors ${
                        finderGarment === 'bottom'
                          ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]'
                          : 'border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3] hover:border-[#d8c39a]'
                      }`}
                    >
                      Trousers &amp; Denim
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <label
                      htmlFor="ff-size-slider"
                      className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#d8c39a]"
                    >
                      2. {finderGarment === 'shirt' ? 'Chest Measurement' : 'Waist Measurement'}
                    </label>
                    <span className="text-[15px] font-semibold text-[#f3ede2] tabular-nums">
                      {finderGarment === 'shirt'
                        ? formatMeasure(chestIn, unit)
                        : formatMeasure(waistIn, unit)}
                    </span>
                  </div>
                  <input
                    id="ff-size-slider"
                    type="range"
                    min={finderGarment === 'shirt' ? 35 : 27}
                    max={finderGarment === 'shirt' ? 48 : 40}
                    step={0.5}
                    value={finderGarment === 'shirt' ? chestIn : waistIn}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (finderGarment === 'shirt') setChestIn(val);
                      else setWaistIn(val);
                    }}
                    className="mt-3 w-full cursor-pointer accent-[#d8c39a]"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-[#a69e90] tabular-nums">
                    <span>
                      {formatMeasure(finderGarment === 'shirt' ? 35 : 27, unit)}
                    </span>
                    <span>
                      {formatMeasure(finderGarment === 'shirt' ? 48 : 40, unit)}
                    </span>
                  </div>
                </div>

                {finderGarment === 'shirt' && (
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <label
                        htmlFor="ff-shoulder-slider"
                        className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#d8c39a]"
                      >
                        2b. Shoulder Width
                      </label>
                      <span className="text-[15px] font-semibold text-[#f3ede2] tabular-nums">
                        {formatMeasure(shoulderIn, unit)}
                      </span>
                    </div>
                    <input
                      id="ff-shoulder-slider"
                      type="range"
                      min={16}
                      max={21}
                      step={0.1}
                      value={shoulderIn}
                      onChange={(e) => setShoulderIn(Number(e.target.value))}
                      className="mt-3 w-full cursor-pointer accent-[#d8c39a]"
                    />
                    <div className="mt-1 flex justify-between text-[11px] text-[#a69e90] tabular-nums">
                      <span>{formatMeasure(16, unit)}</span>
                      <span>{formatMeasure(21, unit)}</span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-[11.5px]">
                      <div className="border border-[rgba(243,237,226,0.1)] bg-[#0c0c0f] px-3 py-2">
                        <span className="text-[#7f786b]">Chest match:</span>{' '}
                        <strong className="text-[#f3ede2]">{shirtFit.chestSize}</strong>
                      </div>
                      <div className="border border-[rgba(243,237,226,0.1)] bg-[#0c0c0f] px-3 py-2">
                        <span className="text-[#7f786b]">Shoulder match:</span>{' '}
                        <strong className="text-[#f3ede2]">{shirtFit.shoulderSize}</strong>
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#d8c39a]">
                    3. Preferred Fit
                  </p>
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'slim', label: 'Slim' },
                        { id: 'regular', label: 'Regular' },
                        { id: 'relaxed', label: 'Relaxed' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFitPref(opt.id)}
                        aria-pressed={fitPref === opt.id}
                        className={`cursor-pointer border px-2 py-2.5 text-[11px] font-medium uppercase tracking-[0.1em] transition-colors ${
                          fitPref === opt.id
                            ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]'
                            : 'border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3] hover:border-[#d8c39a]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between border border-[rgba(216,195,154,0.3)] bg-[#0c0c0f] p-6 text-center">
                <div>
                  <p className="m-0 text-[10px] font-medium uppercase tracking-[0.2em] text-[#d8c39a]">
                    Recommended Fit Size
                  </p>
                  <p className="mt-3 font-display text-[64px] font-normal leading-none text-[#f3ede2] tabular-nums">
                    {suggestedSize}
                  </p>
                  <p className="mt-2 text-[12px] leading-relaxed text-[#a69e90]">
                    {finderGarment === 'shirt'
                      ? shirtFit.note
                      : `Based on ${fitPref} fit preference. Standard reference only.`}
                  </p>
                  {finderGarment === 'shirt' && shirtFit.alternateSize && (
                    <p className="mt-2 text-[11px] uppercase tracking-[0.12em] text-[#d8c39a]">
                      Alternate close size: {shirtFit.alternateSize}
                    </p>
                  )}

                  {finderGarment === 'shirt' && (
                    <div className="mt-4 space-y-2 border-t border-[rgba(243,237,226,0.08)] pt-4 text-left">
                      <p className="m-0 text-[10px] uppercase tracking-[0.14em] text-[#7f786b]">
                        Size Match Score
                      </p>
                      {shirtFit.scores.map((s) => (
                        <div key={s.size} className="flex items-center gap-2 text-[11px] tabular-nums">
                          <span className={`w-8 font-semibold ${s.size === suggestedSize ? 'text-[#d8c39a]' : 'text-[#a69e90]'}`}>
                            {s.size}
                          </span>
                          <div className="h-1.5 flex-1 bg-[#1b1b22]">
                            <div
                              className={s.size === suggestedSize ? 'h-full bg-[#d8c39a]' : 'h-full bg-[rgba(243,237,226,0.28)]'}
                              style={{ width: `${s.pct}%` }}
                            />
                          </div>
                          <span className="w-8 text-right text-[#a69e90]">{s.pct}%</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={viewInChart}
                  className="btn-outline-luxury mt-5 inline-flex h-10 w-full cursor-pointer items-center justify-center text-[11px] font-medium uppercase tracking-[0.12em]"
                >
                  Highlight in Chart
                </button>
              </div>
            </div>
          )}

          {/* Visual Measuring Diagrams + Tips */}
          <div className="mt-7 border-t border-[rgba(243,237,226,0.12)] pt-6">
            <h3 className="m-0 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#d8c39a]">
              How to Measure
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-[260px_1fr] md:items-center">
              {/* Minimal Architectural Shirt & Trouser Diagrams */}
              <div className="grid grid-cols-2 gap-3 border border-[rgba(243,237,226,0.1)] bg-[#141417] p-4">
                <svg
                  viewBox="0 0 120 130"
                  className="h-auto w-full"
                  role="img"
                  aria-label="Shirt measurement diagram showing shoulder, chest, sleeve, and length"
                >
                  <path
                    d="M42 18 L22 30 L12 64 L26 70 L32 48 L32 114 L88 114 L88 48 L94 70 L108 64 L98 30 L78 18 L68 24 L52 24 Z"
                    fill="none"
                    stroke="rgba(243,237,226,0.45)"
                    strokeWidth="1.4"
                  />
                  {/* Shoulder line */}
                  <line x1="25" y1="28" x2="95" y2="28" stroke="#d8c39a" strokeWidth="1.2" strokeDasharray="3 2" />
                  <circle cx="60" cy="28" r="7" fill="#0f0f11" stroke="#d8c39a" strokeWidth="1" />
                  <text x="60" y="31" textAnchor="middle" fill="#d8c39a" fontSize="8" fontWeight="600">1</text>
                  {/* Chest line */}
                  <line x1="32" y1="54" x2="88" y2="54" stroke="#d8c39a" strokeWidth="1.2" strokeDasharray="3 2" />
                  <circle cx="60" cy="54" r="7" fill="#0f0f11" stroke="#d8c39a" strokeWidth="1" />
                  <text x="60" y="57" textAnchor="middle" fill="#d8c39a" fontSize="8" fontWeight="600">2</text>
                  {/* Length line */}
                  <line x1="78" y1="24" x2="78" y2="112" stroke="rgba(216,195,154,0.7)" strokeWidth="1" strokeDasharray="2 2" />
                  <circle cx="78" cy="86" r="7" fill="#0f0f11" stroke="#d8c39a" strokeWidth="1" />
                  <text x="78" y="89" textAnchor="middle" fill="#d8c39a" fontSize="8" fontWeight="600">3</text>
                </svg>

                <svg
                  viewBox="0 0 120 130"
                  className="h-auto w-full"
                  role="img"
                  aria-label="Trouser measurement diagram showing waist, hip, and inseam"
                >
                  <path
                    d="M34 16 L86 16 L90 116 L66 116 L60 54 L54 116 L30 116 Z"
                    fill="none"
                    stroke="rgba(243,237,226,0.45)"
                    strokeWidth="1.4"
                  />
                  {/* Waist line */}
                  <line x1="34" y1="22" x2="86" y2="22" stroke="#d8c39a" strokeWidth="1.2" strokeDasharray="3 2" />
                  <circle cx="60" cy="22" r="7" fill="#0f0f11" stroke="#d8c39a" strokeWidth="1" />
                  <text x="60" y="25" textAnchor="middle" fill="#d8c39a" fontSize="8" fontWeight="600">4</text>
                  {/* Hip line */}
                  <line x1="33" y1="42" x2="87" y2="42" stroke="rgba(216,195,154,0.7)" strokeWidth="1" strokeDasharray="2 2" />
                  <circle cx="60" cy="42" r="7" fill="#0f0f11" stroke="#d8c39a" strokeWidth="1" />
                  <text x="60" y="45" textAnchor="middle" fill="#d8c39a" fontSize="8" fontWeight="600">5</text>
                  {/* Inseam line */}
                  <line x1="59" y1="58" x2="54" y2="114" stroke="#d8c39a" strokeWidth="1.2" strokeDasharray="3 2" />
                  <circle cx="44" cy="86" r="7" fill="#0f0f11" stroke="#d8c39a" strokeWidth="1" />
                  <text x="44" y="89" textAnchor="middle" fill="#d8c39a" fontSize="8" fontWeight="600">6</text>
                </svg>
              </div>

              <div className="grid grid-cols-1 gap-3.5 text-[12.5px] leading-relaxed text-[#a69e90] sm:grid-cols-2">
                <p className="m-0">
                  <strong className="font-medium text-[#f3ede2]">1. Shoulder:</strong> Across the
                  upper back between outer shoulder seams.
                </p>
                <p className="m-0">
                  <strong className="font-medium text-[#f3ede2]">2. Chest:</strong> Fullest part of
                  the chest, tape level under the arms.
                </p>
                <p className="m-0">
                  <strong className="font-medium text-[#f3ede2]">3. Length:</strong> Straight down
                  from the collar base to the bottom hem.
                </p>
                <p className="m-0">
                  <strong className="font-medium text-[#f3ede2]">4. Waist:</strong> Around your
                  natural waistline where trousers sit comfortably.
                </p>
                <p className="m-0">
                  <strong className="font-medium text-[#f3ede2]">5. Hip:</strong> Around the
                  fullest part of the seat with feet together.
                </p>
                <p className="m-0">
                  <strong className="font-medium text-[#f3ede2]">6. Inseam:</strong> Inside of the
                  leg from the crotch seam to the ankle hem.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col justify-between gap-3 border-t border-[rgba(243,237,226,0.12)] bg-[#0b0b0d] px-5 py-4 sm:flex-row sm:items-center sm:px-8">
          <div className="space-y-1">
            <p className="m-0 text-[12px] text-[#d4cec3]">
              Enjoy complimentary alterations on purchases made at Form &amp; Fit. We also offer
              alteration services for garments purchased elsewhere.
            </p>
            <p className="m-0 text-[11px] text-[#a69e90]">
              In-store fitting available daily · {BRAND.hoursLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-champagne inline-flex h-10 shrink-0 cursor-pointer items-center justify-center px-6 text-[11px] font-semibold uppercase tracking-[0.14em]"
          >
            Close Guide
          </button>
        </div>
      </div>
    </div>
  );
}
