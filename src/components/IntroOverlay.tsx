import { useCallback, useEffect, useState } from 'react';
import { BRAND } from '../data/brand';

export const INTRO_SESSION_KEY = 'ff_intro_shown_v1';

export function hasIntroPlayedThisSession(): boolean {
  try {
    return window.sessionStorage.getItem(INTRO_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function markIntroPlayed(): void {
  try {
    window.sessionStorage.setItem(INTRO_SESSION_KEY, '1');
  } catch {
    // Ignore storage access errors in restricted contexts
  }
}

interface IntroOverlayProps {
  onComplete: () => void;
}

export function IntroOverlay({ onComplete }: IntroOverlayProps) {
  const [phase, setPhase] = useState<'idle' | 'entered' | 'hold' | 'seam' | 'split' | 'done'>(
    'idle'
  );
  const [leaving, setLeaving] = useState(false);

  const finish = useCallback(() => {
    markIntroPlayed();
    setLeaving(true);
    setPhase('done');
    onComplete();
  }, [onComplete]);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduced) {
      const t = window.setTimeout(finish, 200);
      return () => window.clearTimeout(t);
    }

    // Slow, deliberate 6.8s international fashion campaign intro:
    // 0.0–0.45s: dark opening & champagne spotlight
    // 0.45–1.9s: logo scale/opacity reveal + metallic sheen
    // 1.9–5.0s: extended cinematic hold with tagline recognition
    // 5.0–5.55s: champagne center seam draws across
    // 5.55–6.8s: horizontal center split reveals live runway behind
    const t1 = window.setTimeout(() => setPhase('entered'), 420);
    const t2 = window.setTimeout(() => setPhase('hold'), 1900);
    const t3 = window.setTimeout(() => setPhase('seam'), 5000);
    const t4 = window.setTimeout(() => {
      setLeaving(true);
      setPhase('split');
    }, 5550);
    const t5 = window.setTimeout(() => finish(), 6800);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(t5);
    };
  }, [finish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish]);

  if (phase === 'done') return null;

  const renderLogoLockup = () => (
    <div className="ff-intro__lockup">
      <div className="ff-intro__spotlight" aria-hidden="true" />
      <div className="ff-intro__disc">
        <img
          src={BRAND.logoUrl}
          alt={`${BRAND.name} logo`}
          draggable={false}
          referrerPolicy="no-referrer"
        />
      </div>
      <div className="ff-intro__caption" aria-hidden="true">
        <span className="ff-intro__wordmark">{BRAND.name}</span>
        <span className="ff-intro__tagline">{BRAND.tagline}</span>
      </div>
    </div>
  );

  const stateClass =
    phase === 'entered'
      ? 'is-entered'
      : phase === 'hold'
      ? 'is-entered is-hold'
      : phase === 'seam'
      ? 'is-entered is-hold is-seam'
      : phase === 'split'
      ? 'is-entered is-hold is-split'
      : '';

  return (
    <div
      className={`ff-intro ${stateClass} ${leaving ? 'is-leaving' : ''}`}
      role="presentation"
      aria-hidden={leaving}
    >
      <div className="ff-intro__half ff-intro__half--top">{renderLogoLockup()}</div>
      <div className="ff-intro__half ff-intro__half--bottom">{renderLogoLockup()}</div>
      <div className="ff-intro__seam" aria-hidden="true" />
      <button
        type="button"
        className="ff-intro__skip"
        onClick={finish}
        aria-label="Skip Intro"
      >
        Skip Intro
      </button>
    </div>
  );
}
