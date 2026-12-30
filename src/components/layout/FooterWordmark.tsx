import { useEffect, useRef } from 'react';

/* Full-width dotted "QuickPost" wordmark in the desktop footer (above the © line).
   The letters are filled with a fine dot grid. A soft light glides over them — following the pointer
   when it is over the word, drifting slowly on its own otherwise — and the dots it passes glow brighter.
   Driven through CSS variables on one element (no React re-render per frame); paused off-screen.
   prefers-reduced-motion: dots shown evenly lit, no movement. */

const WORD = 'Quickpost';
// every layer shares the same type so they line up exactly
const TYPE = 'block text-center font-extrabold leading-[0.8] tracking-[-0.045em] whitespace-nowrap select-none text-[21vw]';
const DOTS = (color: string) => `radial-gradient(circle, ${color} 1.5px, transparent 2px)`;
const DOT_SIZE = '5px 5px';

export function FooterWordmark() {
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const target = { x: 0.3, y: 0.5 }, cur = { x: 0.3, y: 0.5 };
    let hovering = false, raf = 0;
    const t0 = performance.now();

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      target.x = (e.clientX - r.left) / r.width; target.y = (e.clientY - r.top) / r.height;
      hovering = true;
    };
    const onLeave = () => { hovering = false; };

    const tick = (now: number) => {
      if (!hovering) {
        const s = (now - t0) / 1000;              // slow, smooth drift across the word
        target.x = 0.5 + Math.sin(s * 0.32) * 0.4;
        target.y = 0.5 + Math.sin(s * 0.64) * 0.18;
      }
      cur.x += (target.x - cur.x) * 0.06;         // gentle easing = smooth light
      cur.y += (target.y - cur.y) * 0.06;
      el.style.setProperty('--qp-x', `${(cur.x * 100).toFixed(2)}%`);
      el.style.setProperty('--qp-y', `${(cur.y * 100).toFixed(2)}%`);
      raf = requestAnimationFrame(tick);
    };

    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf);
      if (e.isIntersecting) raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(raf); io.disconnect();
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  const lightMask = 'radial-gradient(circle 20vw at var(--qp-x) var(--qp-y), rgba(0,0,0,0.8) 0%, rgba(0,0,0,0.4) 40%, transparent 75%)';

  return (
    <div
      ref={wrap}
      role="img"
      aria-label="Quickpost"
      className="relative overflow-hidden -mt-4 pt-0 pb-0"
      style={{ ['--qp-x' as string]: '30%', ['--qp-y' as string]: '50%' }}
    >
      {/* the word dissolves downward into the footer line */}
      <div className="relative" style={{ WebkitMaskImage: "linear-gradient(180deg, #000 0%, #000 68%, rgba(0,0,0,0.55) 100%)", maskImage: "linear-gradient(180deg, #000 0%, #000 68%, rgba(0,0,0,0.55) 100%)" }}>
        {/* base: a faint solid letter shape so the word always reads, with the dot grid on top */}
        <span aria-hidden className={`${TYPE} absolute inset-x-0 top-0`} style={{ color: 'rgba(255,255,255,0.03)' }}>
          {WORD}
        </span>
        <span aria-hidden className={`${TYPE} relative`}
          style={{ backgroundImage: DOTS('rgba(255,255,255,0.30)'), backgroundSize: DOT_SIZE, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>
          {WORD}
        </span>

        {/* glow: blurred solid letters, faint, only under the light — gives the dots a lit-from-behind feel */}
        <span aria-hidden className={`${TYPE} absolute inset-x-0 top-0 motion-reduce:hidden`}
          style={{ color: 'rgba(163,255,224,0.06)', filter: 'blur(14px)', WebkitMaskImage: lightMask, maskImage: lightMask }}>
          {WORD}
        </span>

        {/* lit: bright white dots, only where the light is */}
        <span aria-hidden className={`${TYPE} absolute inset-x-0 top-0 motion-reduce:hidden`}
          style={{
            backgroundImage: DOTS('rgba(255,255,255,0.62)'),
            backgroundSize: DOT_SIZE,
            WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
            filter: 'drop-shadow(0 0 3px rgba(255,255,255,0.25))',
            WebkitMaskImage: lightMask, maskImage: lightMask,
          }}>
          {WORD}
        </span>
      </div>
    </div>
  );
}
