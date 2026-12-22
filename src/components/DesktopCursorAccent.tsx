import { useEffect, useRef } from 'react';

export function DesktopCursorAccent() {
  const dotRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const fine = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (!fine || reduced) return;

    const el = dotRef.current;
    if (!el) return;

    let raf = 0;
    let tx = -100;
    let ty = -100;
    let cx = -100;
    let cy = -100;

    const render = () => {
      raf = 0;
      cx += (tx - cx) * 0.22;
      cy += (ty - cy) * 0.22;
      el.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
      if (Math.hypot(tx - cx, ty - cy) > 0.3) {
        raf = requestAnimationFrame(render);
      }
    };

    const onMove = (e: MouseEvent) => {
      tx = e.clientX;
      ty = e.clientY;
      const target = e.target as HTMLElement | null;
      const inRunwayStage = Boolean(target?.closest('.rw__stage'));
      el.classList.toggle('is-active', !inRunwayStage);
      el.classList.toggle(
        'is-hover',
        !inRunwayStage && Boolean(target?.closest('a, button, [role="tab"]'))
      );
      if (!raf) raf = requestAnimationFrame(render);
    };

    const onLeave = () => el.classList.remove('is-active');

    window.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  return <div ref={dotRef} className="ff-cursor-dot" aria-hidden="true" />;
}
