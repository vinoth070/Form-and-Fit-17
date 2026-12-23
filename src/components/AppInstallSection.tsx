import {
  Check,
  Download,
  Monitor,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useHomepageCms } from '../context/HomepageCmsContext';
import { BRAND } from '../data/brand';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { MagneticButton } from './MagneticLink';

type InstallDevice = 'ios' | 'android' | 'desktop';

function detectDevice(): InstallDevice {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/android/.test(ua)) return 'android';
  return 'desktop';
}

export function AppInstallSection() {
  const { getSectionContent } = useHomepageCms();
  const cms = getSectionContent('app_install');
  const eyebrow = cms?.eyebrow || `${BRAND.name} Web App`;
  const heading = cms?.heading || 'TAKE FORM & FIT WITH YOU';
  const subtitle =
    cms?.subtitle ||
    'Discover our latest styles and access FORM & FIT directly from your home screen.';
  const ctaLabel = cms?.ctaLabel || 'INSTALL APP';
  const iconUrl = cms?.mediaUrl || BRAND.logoUrl;

  const { isInstallable, isInstalled, isIOS, outcome, install } = usePWAInstall();
  const sectionRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  const [visible, setVisible] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [device, setDevice] = useState<InstallDevice>('desktop');

  useEffect(() => {
    setDevice(isIOS ? 'ios' : detectDevice());
  }, [isIOS]);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduced) {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!showInstallModal) return;
    closeRef.current?.focus({ preventScroll: true });
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowInstallModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [showInstallModal]);

  const handleInstallClick = async () => {
    if (isInstalled) return;

    if (isInstallable) {
      await install();
      return;
    }

    setDevice(isIOS ? 'ios' : detectDevice());
    setShowInstallModal(true);
  };

  return (
    <section
      id="install-app"
      ref={sectionRef}
      className="relative overflow-hidden border-t border-[rgba(216,195,154,0.22)] bg-[#050506] py-24 sm:py-32"
      aria-labelledby="install-heading"
    >
      {/* Subtle animated champagne light */}
      <div
        aria-hidden="true"
        className="ff-ambient-glow pointer-events-none absolute left-1/2 top-1/2 h-[540px] w-[540px] -translate-x-1/2 -translate-y-1/2 rounded-full"
      />

      <div className="relative mx-auto max-w-[1040px] px-6 sm:px-10">
        <div className="relative border border-[rgba(216,195,154,0.28)] bg-[#09090b]/92 px-7 py-14 text-center sm:px-14 sm:py-20">
          {/* Corner editorial hairline accents */}
          <span
            aria-hidden="true"
            className="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-[#d8c39a]"
          />
          <span
            aria-hidden="true"
            className="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-[#d8c39a]"
          />
          <span
            aria-hidden="true"
            className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-[#d8c39a]"
          />
          <span
            aria-hidden="true"
            className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-[#d8c39a]"
          />

          {/* Cinematic logo reveal with gold sheen */}
          <div
            className={`mx-auto mb-8 w-[124px] transition-all duration-1000 sm:w-[144px] ${
              visible ? 'scale-100 opacity-100' : 'scale-90 opacity-0'
            }`}
          >
            <div
              className={`ff-app-disc aspect-square w-full border border-[rgba(216,195,154,0.38)] bg-black shadow-[0_24px_60px_rgba(0,0,0,0.8)] ${
                visible ? 'is-visible' : ''
              }`}
            >
              <img
                src={iconUrl}
                alt={`${BRAND.name} app icon`}
                className="h-full w-full scale-[1.07] object-cover object-center"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>

          <p className="m-0 inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.24em] text-[#d8c39a]">
            <Smartphone size={13} strokeWidth={1.7} aria-hidden="true" />
            <span>{eyebrow}</span>
          </p>

          <h2
            id="install-heading"
            className="mt-4 font-display text-[clamp(2.2rem,4.6vw,3.8rem)] font-normal leading-[1.04] tracking-[0.02em] text-[#f3ede2]"
          >
            {heading}
          </h2>

          <p className="mx-auto mt-5 max-w-[52ch] text-[15px] leading-relaxed text-[#a69e90]">
            {subtitle}
          </p>

          <div className="mt-10 flex flex-col items-center justify-center gap-4">
            {isInstalled ? (
              <div
                role="status"
                className="inline-flex min-h-[52px] items-center gap-2.5 border border-[rgba(216,195,154,0.5)] bg-[rgba(216,195,154,0.1)] px-8 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]"
              >
                <Check size={16} strokeWidth={2} aria-hidden="true" />
                <span>App Installed on This Device</span>
              </div>
            ) : (
              <MagneticButton
                onClick={handleInstallClick}
                className="btn-champagne inline-flex min-h-[54px] cursor-pointer items-center justify-center gap-3 px-9 text-[12px] font-semibold uppercase tracking-[0.18em]"
                ariaLabel="Install FORM & FIT web application"
              >
                <Download size={16} strokeWidth={2} aria-hidden="true" />
                <span>{ctaLabel}</span>
              </MagneticButton>
            )}

            {/* Honest prompt outcome feedback — never fake installation success */}
            {!isInstalled && outcome === 'dismissed' && (
              <p role="status" className="m-0 text-[12px] text-[#a69e90]">
                Installation dismissed. You can install anytime from your browser menu.
              </p>
            )}

            {!isInstalled && outcome === 'accepted' && (
              <p role="status" className="m-0 text-[12px] text-[#d8c39a]">
                Install request accepted — confirm completion from your device home screen.
              </p>
            )}

            {!isInstalled && !isInstallable && isIOS && !showInstallModal && (
              <p className="m-0 text-[12px] text-[#a69e90]">
                Tap above for Safari Home Screen instructions.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Custom Installation Instructions Popup Modal */}
      {showInstallModal && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/88 p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ff-install-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowInstallModal(false);
          }}
        >
          <div className="relative w-full max-w-[480px] border border-[rgba(216,195,154,0.38)] bg-[#0e0e11] p-7 text-left shadow-[0_32px_90px_rgba(0,0,0,0.85)] sm:p-9">
            {/* Editorial corner hairlines */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-0 h-4 w-4 border-l-2 border-t-2 border-[#d8c39a]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-0 top-0 h-4 w-4 border-r-2 border-t-2 border-[#d8c39a]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 h-4 w-4 border-b-2 border-l-2 border-[#d8c39a]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 right-0 h-4 w-4 border-b-2 border-r-2 border-[#d8c39a]"
            />

            <button
              ref={closeRef}
              type="button"
              onClick={() => setShowInstallModal(false)}
              aria-label="Close installation popup"
              className="absolute right-4 top-4 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.24)] text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
            >
              <X size={16} strokeWidth={1.6} />
            </button>

            <div className="flex items-center gap-4">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full border border-[rgba(216,195,154,0.4)] bg-black">
                <img
                  src={BRAND.logoUrl}
                  alt={`${BRAND.name} official logo`}
                  className="h-full w-full scale-[1.07] object-cover object-center"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="pr-8">
                <p className="m-0 text-[10px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
                  {BRAND.name} — {BRAND.descriptor}
                </p>
                <h3
                  id="ff-install-modal-title"
                  className="mt-0.5 font-display text-[28px] font-normal leading-tight text-[#f3ede2]"
                >
                  Install App
                </h3>
              </div>
            </div>

            <p className="mt-5 text-[13.5px] leading-relaxed text-[#a69e90]">
              Your browser does not provide an automatic install prompt in this view. Add{' '}
              <strong className="font-medium text-[#f3ede2]">{BRAND.name}</strong> to your home
              screen or desktop in seconds using the steps below.
            </p>

            {/* Device Switcher */}
            <div
              className="mt-5 grid grid-cols-3 border border-[rgba(243,237,226,0.14)] p-1"
              role="tablist"
              aria-label="Choose device installation guide"
            >
              {(
                [
                  { id: 'android', label: 'Android', icon: Smartphone },
                  { id: 'ios', label: 'iPhone', icon: Share },
                  { id: 'desktop', label: 'Desktop', icon: Monitor },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = device === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setDevice(id)}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 border-0 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors ${
                      active
                        ? 'bg-[#d8c39a] text-[#0b0b0c]'
                        : 'bg-transparent text-[#a69e90] hover:text-[#f3ede2]'
                    }`}
                  >
                    <Icon size={13} strokeWidth={1.7} aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Device-Specific Instructions */}
            {device === 'ios' && (
              <ol className="mt-5 space-y-3.5 border-t border-[rgba(243,237,226,0.12)] pt-5 text-[13.5px] text-[#f3ede2]">
                <li className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[rgba(216,195,154,0.45)] text-[#d8c39a]">
                    <Share size={14} strokeWidth={1.7} aria-hidden="true" />
                  </span>
                  <span>
                    Tap the <strong className="font-medium">Share</strong> icon in the Safari
                    toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[rgba(216,195,154,0.45)] text-[#d8c39a]">
                    <PlusSquare size={14} strokeWidth={1.7} aria-hidden="true" />
                  </span>
                  <span>
                    Select <strong className="font-medium">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[rgba(216,195,154,0.45)] text-[12px] font-semibold text-[#d8c39a]">
                    3
                  </span>
                  <span>
                    Tap <strong className="font-medium">Add</strong> in the top-right corner.
                  </span>
                </li>
              </ol>
            )}

            {device === 'android' && (
              <ol className="mt-5 space-y-3.5 border-t border-[rgba(243,237,226,0.12)] pt-5 text-[13.5px] text-[#f3ede2]">
                <li className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[rgba(216,195,154,0.45)] text-[#d8c39a]">
                    <MoreVertical size={14} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span>
                    Open your browser menu (<strong className="font-medium">⋮</strong>) in the
                    top-right corner.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[rgba(216,195,154,0.45)] text-[#d8c39a]">
                    <Download size={14} strokeWidth={1.7} aria-hidden="true" />
                  </span>
                  <span>
                    Tap <strong className="font-medium">Install app</strong> or{' '}
                    <strong className="font-medium">Add to Home screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[rgba(216,195,154,0.45)] text-[12px] font-semibold text-[#d8c39a]">
                    3
                  </span>
                  <span>
                    Confirm when prompted to place {BRAND.name} on your home screen.
                  </span>
                </li>
              </ol>
            )}

            {device === 'desktop' && (
              <ol className="mt-5 space-y-3.5 border-t border-[rgba(243,237,226,0.12)] pt-5 text-[13.5px] text-[#f3ede2]">
                <li className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[rgba(216,195,154,0.45)] text-[#d8c39a]">
                    <Download size={14} strokeWidth={1.7} aria-hidden="true" />
                  </span>
                  <span>
                    Look for the <strong className="font-medium">Install</strong> icon in the right
                    side of Chrome or Edge&apos;s address bar.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[rgba(216,195,154,0.45)] text-[#d8c39a]">
                    <MoreVertical size={14} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span>
                    Or open the browser menu and select{' '}
                    <strong className="font-medium">Save and share → Install {BRAND.name}</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[rgba(216,195,154,0.45)] text-[12px] font-semibold text-[#d8c39a]">
                    3
                  </span>
                  <span>
                    Confirm to launch {BRAND.name} directly in its own app window.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowInstallModal(false)}
              className="btn-champagne mt-7 flex h-12 w-full cursor-pointer items-center justify-center text-[12px] font-semibold uppercase tracking-[0.16em]"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
