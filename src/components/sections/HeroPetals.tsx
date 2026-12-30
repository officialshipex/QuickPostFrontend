import { useEffect, useRef } from 'react';

/* Christmas snowfall for the landing hero (desktop): crystal snowflakes near, soft snow far.
   - Canvas, absolutely positioned over the hero <section>; never takes pointer events.
   - Petals fall only over the LEFT part of the hero (headline side), never over the console / signup card:
     they spawn there and fade out before reaching the split line.
   - Arrives in gusts at random spots, plus a light steady drizzle, so the shower moves around the hero.
   - Each petal flips in 3D (scaleX follows a cosine), sways, has depth (size, speed, softness)
     and drifts away from the pointer.
   - Pauses when the hero is off-screen or the tab is hidden; respects prefers-reduced-motion. */

type Petal = {
  x: number; y: number; vx: number; vy: number;
  size: number; depth: number;            // depth 0 (far) .. 1 (near)
  rot: number; vrot: number;              // rotation in the plane
  flip: number; vflip: number;            // 3D flip phase
  sway: number; vsway: number; swayAmp: number;
  color: [string, string]; alpha: number; born: number;
};

// winter palette: snow white, frost mint and a little blush, all soft on the brand green
const PALETTE: [string, string][] = [
  ['#FFFFFF', '#E9FFF6'],
  ['#FFFFFF', '#D6FFF0'],
  ['#F4FFFB', '#A3FFE0'],
  ['#FFF5F8', '#FFD9E5'],
  ['#FFFFFF', '#F1F5F9'],
];

const MAX_PETALS = 110;

export function HeroPetals({ split = 0.5 }: { split?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0, h = 0, dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = parent.clientWidth; h = parent.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(parent);

    // the petals' lane: left part of the hero; fades out over the last 8% before the split
    const laneEnd = () => w * split;
    const fadeStart = () => laneEnd() - w * 0.08;

    const petals: Petal[] = [];
    const rand = (a: number, b: number) => a + Math.random() * (b - a);

    const spawn = (cx: number, spread: number, fromTop = true) => {
      if (petals.length >= MAX_PETALS) return;
      const depth = Math.random() ** 1.6;               // most petals far, a few near
      const size = 4 + depth * 10;
      petals.push({
        x: Math.max(4, Math.min(fadeStart() - 10, cx + rand(-spread, spread))),
        y: fromTop ? rand(-60, -10) : rand(0, h * 0.4),
        vx: rand(-0.15, 0.25), vy: 0.35 + depth * 0.9 + Math.random() * 0.3,
        size, depth,
        rot: rand(0, Math.PI * 2), vrot: rand(-0.02, 0.02),
        flip: rand(0, Math.PI * 2), vflip: rand(0.02, 0.06),
        sway: rand(0, Math.PI * 2), vsway: rand(0.008, 0.02), swayAmp: rand(0.3, 0.9),
        color: PALETTE[(Math.random() * PALETTE.length) | 0],
        alpha: 0.55 + depth * 0.4,
        born: performance.now(),
      });
    };

    // a gust: 8–16 petals around a random spot in the lane
    const gust = () => {
      const cx = rand(w * 0.04, fadeStart() - 30);
      const n = 8 + ((Math.random() * 9) | 0);
      for (let i = 0; i < n; i++) window.setTimeout(() => spawn(cx, rand(40, 110)), i * rand(40, 120));
    };

    // pointer: petals drift away from it
    const mouse = { x: -9999, y: -9999 };
    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
    };
    const onLeave = () => { mouse.x = mouse.y = -9999; };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);

    // Christmas snowfall: crystal snowflakes (six arms with branches) and soft snow dots.
    // Flakes are pre-rendered once per size bucket so each frame only stamps images.
    const flakeCache = new Map<string, HTMLCanvasElement>();
    const flakeSprite = (size: number, kind: number) => {
      const key = `${Math.round(size)}-${kind}`;
      const hit = flakeCache.get(key);
      if (hit) return hit;
      const R = Math.round(size), pad = 4, S = (R + pad) * 2;
      const c = document.createElement('canvas');
      c.width = S * dpr; c.height = S * dpr;
      const g = c.getContext('2d')!;
      g.scale(dpr, dpr); g.translate(S / 2, S / 2);
      g.strokeStyle = '#FFFFFF'; g.lineCap = 'round';
      g.shadowColor = 'rgba(255,255,255,0.9)'; g.shadowBlur = 3;
      g.lineWidth = Math.max(0.9, R / 9);
      for (let a = 0; a < 6; a++) {
        g.save(); g.rotate((a * Math.PI) / 3);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -R); g.stroke();
        // branches: kind 0 = classic, 1 = feathery, 2 = star-tipped
        const pairs = kind === 1 ? [0.35, 0.55, 0.75] : [0.45, 0.72];
        for (const t of pairs) {
          const len = R * (kind === 1 ? 0.28 : 0.32) * (1 - t * 0.35);
          g.beginPath(); g.moveTo(0, -R * t); g.lineTo(len, -R * t - len * 0.9);
          g.moveTo(0, -R * t); g.lineTo(-len, -R * t - len * 0.9); g.stroke();
        }
        if (kind === 2) { g.beginPath(); g.arc(0, -R, Math.max(0.8, R / 10), 0, Math.PI * 2); g.fillStyle = '#FFFFFF'; g.fill(); }
        g.restore();
      }
      g.beginPath(); g.arc(0, 0, Math.max(0.8, R / 8), 0, Math.PI * 2); g.fillStyle = '#FFFFFF'; g.fill();
      flakeCache.set(key, c);
      return c;
    };

    const drawPetal = (p: Petal, fade: number) => {
      ctx.save();
      ctx.globalAlpha = p.alpha * fade;
      if (p.depth < 0.3) {
        // far: soft round snow
        const r = 1.2 + p.depth * 4;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 1.8);
        g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.8, 0, Math.PI * 2); ctx.fill();
      } else {
        // near: a crystal flake that tumbles (3D tilt via scaleX) and spins
        const img = flakeSprite(p.size, (p.born | 0) % 3);
        const S = img.width / dpr;
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.scale(0.55 + 0.45 * Math.abs(Math.cos(p.flip)), 1);
        ctx.drawImage(img, -S / 2, -S / 2, S, S);
      }
      ctx.restore();
    };

    let raf = 0, running = false, last = performance.now();
    let nextGust = last + 400, nextDrizzle = last;

    const frame = (now: number) => {
      const dt = Math.min(3, (now - last) / 16.67);      // frames at 60 fps; capped after tab switches
      last = now;

      if (now >= nextGust) { gust(); nextGust = now + rand(1100, 2800); }
      if (now >= nextDrizzle) { spawn(rand(w * 0.03, fadeStart() - 20), 0); nextDrizzle = now + rand(260, 520); }

      ctx.clearRect(0, 0, w, h);
      const end = laneEnd(), fs = fadeStart();
      for (let i = petals.length - 1; i >= 0; i--) {
        const p = petals[i];
        p.sway += p.vsway * dt; p.flip += p.vflip * dt; p.rot += p.vrot * dt;
        p.x += (p.vx + Math.sin(p.sway) * p.swayAmp) * dt;
        p.y += p.vy * dt;

        // pointer repulsion (stronger for near petals)
        const dx = p.x - mouse.x, dy = p.y - mouse.y, d2 = dx * dx + dy * dy;
        if (d2 < 120 * 120) {
          const d = Math.sqrt(d2) || 1, f = (1 - d / 120) * (0.8 + p.depth * 1.6);
          p.x += (dx / d) * f * dt; p.y += (dy / d) * f * 0.5 * dt;
        }

        // fade in at birth, out near the bottom and before the split line
        const ageFade = Math.min(1, (now - p.born) / 500);
        const bottomFade = Math.max(0, Math.min(1, (h - p.y) / (h * 0.18)));
        const sideFade = p.x <= fs ? 1 : Math.max(0, 1 - (p.x - fs) / (end - fs));
        const fade = ageFade * bottomFade * sideFade;

        if (p.y > h + 20 || p.x > end || p.x < -30 || fade <= 0.01 && now - p.born > 600) { petals.splice(i, 1); continue; }
        drawPetal(p, fade);
      }
      raf = requestAnimationFrame(frame);
    };

    const start = () => { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); };
    const stop = () => { running = false; cancelAnimationFrame(raf); };

    // only animate while the hero is on screen and the tab is visible
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !document.hidden) start(); else stop(); });
    io.observe(parent);
    const onVis = () => { if (document.hidden) stop(); else if (visible) start(); };
    document.addEventListener('visibilitychange', onVis);

    // a first gust right away so the shower is visible on load
    for (let i = 0; i < 14; i++) spawn(rand(w * 0.05, fadeStart() - 30), 0, false);
    start();

    return () => {
      stop(); io.disconnect(); ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [split]);

  return <canvas ref={canvasRef} aria-hidden className="absolute inset-0 pointer-events-none z-0" />;
}
