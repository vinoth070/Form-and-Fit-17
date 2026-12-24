/**
 * Tiny non-destructive cloned-image flight animation targeting header Bag or Wishlist icons.
 * Never mutates, scales, or moves the original product <img>.
 * Automatically skipped when prefers-reduced-motion: reduce is active.
 */
export function flyImageToTarget(
  sourceEl: HTMLImageElement | null,
  targetSelector: '[data-bag-target]' | '[data-wishlist-target]'
): void {
  if (typeof window === 'undefined' || !sourceEl) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const target = Array.from(document.querySelectorAll<HTMLElement>(targetSelector)).find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
  if (!target) return;

  const srcRect = sourceEl.getBoundingClientRect();
  const dstRect = target.getBoundingClientRect();
  if (srcRect.width === 0 || srcRect.height === 0) return;

  const clone = document.createElement('img');
  clone.src = sourceEl.currentSrc || sourceEl.src;
  clone.alt = '';
  clone.setAttribute('aria-hidden', 'true');
  clone.style.position = 'fixed';
  clone.style.left = `${srcRect.left + srcRect.width * 0.5 - 32}px`;
  clone.style.top = `${srcRect.top + srcRect.height * 0.5 - 40}px`;
  clone.style.width = '64px';
  clone.style.height = '80px';
  clone.style.objectFit = 'cover';
  clone.style.borderRadius = '2px';
  clone.style.border = '1px solid rgba(216,195,154,0.8)';
  clone.style.boxShadow = '0 10px 30px rgba(0,0,0,0.6)';
  clone.style.pointerEvents = 'none';
  clone.style.zIndex = '9999';
  clone.style.opacity = '0.96';
  document.body.appendChild(clone);

  const dx = dstRect.left + dstRect.width * 0.5 - (srcRect.left + srcRect.width * 0.5);
  const dy = dstRect.top + dstRect.height * 0.5 - (srcRect.top + srcRect.height * 0.5);

  const anim = clone.animate(
    [
      { transform: 'translate3d(0,0,0) scale(1) rotate(0deg)', opacity: 0.96 },
      { transform: `translate3d(${dx * 0.45}px, ${dy * 0.45 - 42}px, 0) scale(0.72) rotate(8deg)`, opacity: 0.85, offset: 0.5 },
      { transform: `translate3d(${dx}px, ${dy}px, 0) scale(0.24) rotate(14deg)`, opacity: 0.15 },
    ],
    {
      duration: 620,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    }
  );

  // Subtle target pulse
  target.animate(
    [
      { transform: 'scale(1)' },
      { transform: 'scale(1.2)' },
      { transform: 'scale(1)' },
    ],
    { duration: 360, delay: 440, easing: 'ease-out' }
  );

  const cleanupTimer = window.setTimeout(() => clone.remove(), 900);
  const cleanup = () => {
    window.clearTimeout(cleanupTimer);
    clone.remove();
  };
  anim.onfinish = cleanup;
  anim.oncancel = cleanup;
}
