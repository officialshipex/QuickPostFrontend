import { useEffect, useRef, type ReactNode } from 'react';
import {
  motion, useInView, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform,
  type MotionValue,
} from 'framer-motion';

/* Desktop-only showcase between the hero and the courier network.
   The stage is pinned (sticky) while the section scrolls past:
   1. tiles fly out from behind the caption when the section enters view
   2. scrolling down, the tiles rotate and fly one after another into a stacked deck at the centre,
      the caption lifts above the deck
   3. scrolling up plays it back: the deck un-stacks and every tile rotates back to its place
   The whole stage also tilts with the pointer; every tile sits at its own depth. Honours prefers-reduced-motion. */

const EASE = [0.16, 1, 0.3, 1] as const;
/** design size of the stage; tiles scale down on smaller screens */
const DESIGN_W = 1320, DESIGN_H = 860;
/** width every tile reaches in the stacked deck */
const DECK_W = 470;

type Tile = {
  key: string;
  src: string;
  alt: string;
  /** resting centre, as a fraction of the stage size from its middle */
  fx: number; fy: number;
  width: number;
  aspect: number;
  /** resting 3D pose */
  rx: number; ry: number; rz: number; z: number;
  /** pose in the deck */
  deckRz: number;
  float: number;
  /** entrance: start offset toward the centre */
  from: { x: number; y: number };
  delay: number;
  frame?: 'mint' | 'forest';
};

const TILES: Tile[] = [
  {
    key: 'dashboard', src: '/showcase/dashboard.webp', alt: 'QuickPost shipments overview with delivered, in-transit and RTO rates',
    fx: -0.33, fy: -0.22, width: 420, aspect: 960 / 689,
    rx: 6, ry: 16, rz: -3, z: 60, deckRz: -7, float: 9, from: { x: 300, y: 170 }, delay: 0.05, frame: 'mint',
  },
  {
    key: 'tracking', src: '/showcase/tracking.webp', alt: 'Live shipment tracking on a phone with route map and delivery progress',
    fx: 0.33, fy: -0.2, width: 360, aspect: 960 / 840,
    rx: 4, ry: -18, rz: 3, z: 110, deckRz: 5, float: 12, from: { x: -300, y: 190 }, delay: 0.15,
  },
  {
    key: 'pickup', src: '/showcase/pickup.webp', alt: 'Pickup scheduled and AWB generated as a parcel is scanned',
    fx: -0.3, fy: 0.25, width: 410, aspect: 960 / 549,
    rx: -5, ry: 12, rz: 2.5, z: 20, deckRz: -3, float: 8, from: { x: 260, y: -170 }, delay: 0.25, frame: 'forest',
  },
  {
    key: 'delivered', src: '/showcase/delivered.webp', alt: 'Parcel delivered successfully to a customer at her door',
    fx: 0.31, fy: 0.27, width: 460, aspect: 960 / 459,
    rx: -4, ry: -12, rz: -2.5, z: 40, deckRz: 1.5, float: 10, from: { x: -280, y: -180 }, delay: 0.35,
  },
];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
/** smooth bump 0 -> 1 -> 0, flat at both ends (no jolt when a tile starts or lands) */
const bump = (t: number) => Math.pow(Math.sin(Math.PI * t), 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** orbit ellipse around the caption, as fractions of the stage size */
const ORBIT_RX = 0.34, ORBIT_RY = 0.3;

export function AmbitionShowcase() {
  const reduced = !!useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const inView = useInView(stageRef, { once: true, margin: '-15% 0px' });

  /* live stage size, so positions and the deck scale with the screen */
  const stageW = useMotionValue(DESIGN_W), stageH = useMotionValue(DESIGN_H);
  useEffect(() => {
    const el = stageRef.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => { stageW.set(e.contentRect.width); stageH.set(e.contentRect.height); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [stageW, stageH]);

  /* pointer tilt: -0.5..0.5, smoothed */
  const px = useMotionValue(0), py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 35, damping: 20, mass: 1 });
  const sy = useSpring(py, { stiffness: 35, damping: 20, mass: 1 });
  const stageRY = useTransform(sx, [-0.5, 0.5], [-6, 6]);
  const stageRX = useTransform(sy, [-0.5, 0.5], [4, -4]);

  /* pinned-scroll progress 0..1 (0 = stage just pinned, 1 = about to unpin) */
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start start', 'end end'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 240, damping: 40, mass: 0.3, restDelta: 0.0001 });
  const still = useMotionValue(0);
  const progress = reduced ? still : smooth;

  /* caption: lifts above the deck and settles smaller */
  const captionY = useTransform([progress, stageH] as MotionValue<number>[], ([p, h]: number[]) =>
    lerp(0, -h * 0.36, ease(clamp01((p - 0.42) / 0.36))));
  const captionScale = useTransform(progress, p => lerp(1, 0.62, ease(clamp01((p - 0.42) / 0.36))));

  const onMove = (e: React.PointerEvent) => {
    if (reduced) return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5);
    py.set((e.clientY - r.top) / r.height - 0.5);
  };
  const onLeave = () => { px.set(0); py.set(0); };

  const words: { w: string; green?: boolean; br?: boolean }[] = [
    { w: 'Big' }, { w: 'ambitions', br: true },
    { w: 'deserve' }, { w: 'better', green: true, br: true },
    { w: 'shipping.', green: true },
  ];

  return (
    <section ref={sectionRef} aria-label="Big ambitions deserve better shipping"
      className={`hidden lg:block relative bg-white ${reduced ? '' : 'h-[320vh]'}`}>
      <div className="sticky top-0 h-screen min-h-[680px] overflow-hidden" onPointerMove={onMove} onPointerLeave={onLeave}>
        {/* atmosphere: white base with a faint mint floor tint, a fine dot grid, a perspective floor grid the tiles float above,
            mint washes at the edges and the orbit lines */}
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,#FFFFFF_0%,#FFFFFF_45%,#F4FAF7_100%)]">
          {/* dot grid, clear behind the caption and fading out at the edges */}
          <div className="absolute inset-0 bg-[radial-gradient(rgba(15,23,42,0.13)_1px,transparent_1.2px)] [background-size:26px_26px]
            [mask-image:radial-gradient(ellipse_62%_58%_at_50%_46%,transparent_22%,#000_55%,transparent_88%)]" />
          {/* perspective floor */}
          <FloorGrid progress={progress} reduced={reduced} />
          <div className="absolute -left-[12%] top-[18%] w-[46%] h-[70%] rounded-full bg-[radial-gradient(closest-side,rgba(0,168,107,0.14),transparent)]" />
          <div className="absolute -right-[12%] top-[6%] w-[46%] h-[80%] rounded-full bg-[radial-gradient(closest-side,rgba(0,168,107,0.12),transparent)]" />
          {/* soft white halo that keeps the caption crisp */}
          <div className="absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 w-[760px] h-[460px] rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,0.95),rgba(255,255,255,0))]" />
          <Orbits play={inView} reduced={reduced} />
          {/* hairline frame top and bottom, then blend into the courier section below */}
          <div className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(15,23,42,0.08),transparent)]" />
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-[#F8FAFC]" />
        </div>

        <div ref={stageRef} className="relative max-w-[1440px] mx-auto h-full [perspective:1700px]">
          <motion.div className="absolute inset-0 [transform-style:preserve-3d]"
            style={reduced ? undefined : { rotateX: stageRX, rotateY: stageRY }}>

            {/* caption */}
            <motion.div className="absolute inset-0 flex items-center justify-center pointer-events-none will-change-transform"
              style={reduced ? undefined : { y: captionY, scale: captionScale }}>
              <h2 className="text-center text-[60px] xl:text-[76px] font-bold leading-[1.04] tracking-[-0.04em] text-[#0B1220]">
                {words.map((wd, i) => (
                  <span key={i}>
                    <span className="inline-block overflow-hidden align-bottom pb-[0.2em] -mb-[0.2em]">
                      <motion.span className={`inline-block ${wd.green ? 'text-[#00A86B]' : ''}`}
                        initial={reduced ? false : { y: '110%', rotate: 4 }}
                        animate={inView ? { y: '0%', rotate: 0 } : undefined}
                        transition={{ duration: 0.9, ease: EASE, delay: 0.1 + i * 0.07 }}>
                        {wd.w === 'shipping.' ? <Underlined play={inView} reduced={reduced}>{wd.w}</Underlined> : wd.w}
                      </motion.span>
                    </span>
                    {wd.br ? <br /> : ' '}
                  </span>
                ))}
              </h2>
            </motion.div>

            {TILES.map((t, i) => (
              <FloatingTile key={t.key} tile={t} index={i} progress={progress} stageW={stageW} stageH={stageH} play={inView} reduced={reduced} />
            ))}
          </motion.div>
        </div>

        {/* scroll cue, fades once the deck starts forming */}
        {!reduced && <ScrollCue progress={progress} />}
      </div>
    </section>
  );
}

function FloatingTile({ tile: t, index: i, progress, stageW, stageH, play, reduced }: {
  tile: Tile; index: number; progress: MotionValue<number>; stageW: MotionValue<number>; stageH: MotionValue<number>; play: boolean; reduced: boolean;
}) {
  /* One pose function drives every transform, so all of them always agree for a given scroll position
     (no layer can lag behind another). Timeline, scroll-scrubbed and fully reversible:
       phase A  0.02-0.40  all tiles orbit once around the caption, dipping behind it at the top and bottom
       phase B  0.42-0.88  one after another they rotate and fly into the stacked deck */
  const dir = i % 2 ? 1 : -1;
  const theta0 = Math.atan2(t.fy / ORBIT_RY, t.fx / ORBIT_RX);
  const r0 = Math.hypot(t.fx / ORBIT_RX, t.fy / ORBIT_RY);
  const deckStart = 0.42 + i * 0.07, deckSpan = 0.24;

  const pose = (p: number, w: number, h: number) => {
    const k = Math.min(1, w / DESIGN_W, h / DESIGN_H);
    // phase A: orbit
    const a = ease(clamp01((p - 0.02) / 0.38)), ba = bump(a);
    const th = theta0 + a * Math.PI * 2;
    const ox = r0 * ORBIT_RX * w * Math.cos(th);
    const oy = r0 * ORBIT_RY * h * Math.sin(th);
    const oz = t.z - ba * 260 * Math.abs(Math.sin(th));
    const orz = t.rz + ba * 10 * dir;
    const ory = lerp(t.ry, -Math.cos(th) * 20, ba);
    const os = 1 - ba * 0.12;
    // phase B: into the deck
    const l = clamp01((p - deckStart) / deckSpan), e = ease(l), bb = bump(l);
    return {
      x: lerp(ox, (i - 1.5) * 12 * k, e),
      y: lerp(oy, h * 0.1 - i * 12 * k, e) - bb * h * 0.06,
      z: lerp(oz, 160 + i * 34, e) + bb * 110,
      rz: lerp(orz, t.deckRz, e) + bb * 18 * dir,
      ry: lerp(ory, 0, e) + bb * 26 * -dir,
      rx: lerp(t.rx, 8, e) + bb * 12,
      s: k * lerp(os, DECK_W / t.width, e),
    };
  };
  const inputs = [progress, stageW, stageH] as MotionValue<number>[];
  const pick = (key: keyof ReturnType<typeof pose>) => ([p, w, h]: number[]) => pose(p, w, h)[key];
  const x = useTransform(inputs, pick('x'));
  const y = useTransform(inputs, pick('y'));
  const z = useTransform(inputs, pick('z'));
  const rotateZ = useTransform(inputs, pick('rz'));
  const rotateY = useTransform(inputs, pick('ry'));
  const rotateX = useTransform(inputs, pick('rx'));
  const scale = useTransform(inputs, pick('s'));

  const height = t.width / t.aspect;

  return (
    /* zero-size anchor at the stage centre; the tile is centred on it */
    <div className="absolute left-1/2 top-1/2 w-0 h-0 [transform-style:preserve-3d]">
      <motion.div className="absolute [transform-style:preserve-3d] will-change-transform [backface-visibility:hidden]"
        style={{ width: t.width, height, left: -t.width / 2, top: -height / 2, x, y, z, rotateX, rotateY, rotateZ, scale }}>
        {/* entrance: short fade/scale only, so it never fights the scroll-driven pose */}
        <motion.div className="w-full h-full [transform-style:preserve-3d]"
          initial={reduced ? false : { scale: 0.8, opacity: 0 }}
          animate={play || reduced ? { scale: 1, opacity: 1 } : undefined}
          transition={{ duration: 0.7, ease: EASE, delay: t.delay * 0.6 }}>
          {/* idle float */}
          <motion.div className="relative w-full h-full [transform-style:preserve-3d]"
            animate={reduced ? undefined : { y: [0, -t.float, 0] }}
            transition={{ duration: 6 + t.float / 4, repeat: Infinity, ease: 'easeInOut', delay: t.delay * 4 }}>
            {/* contact shadow */}
            <span aria-hidden className="absolute left-[12%] right-[12%] -bottom-8 h-10 rounded-[50%] bg-[radial-gradient(closest-side,rgba(6,61,41,0.22),transparent)]" />

            {t.frame === 'forest' && (
              <span aria-hidden className="absolute -left-5 -bottom-5 w-[62%] h-[70%] rounded-[24px] bg-[#063D29] [transform:translateZ(-30px)] shadow-[0_24px_48px_-24px_rgba(6,61,41,0.6)]" />
            )}

            <motion.div
              className={`group relative w-full h-full ${t.frame === 'mint' ? 'p-2.5 rounded-[28px] bg-[#D7F5E5] ring-1 ring-[#BFEBD3]' : ''}`}
              whileHover={reduced ? undefined : { z: 40, scale: 1.03 }}
              transition={{ type: 'spring', stiffness: 220, damping: 20 }}>
              <div className="relative w-full h-full overflow-hidden rounded-[22px] bg-[#EEF7F2] ring-1 ring-black/[0.04] shadow-[0_40px_70px_-30px_rgba(6,61,41,0.45),0_14px_28px_-14px_rgba(15,23,42,0.22)]">
                <img src={t.src} alt={t.alt} loading="eager" decoding="async" draggable={false}
                  className="absolute inset-0 w-full h-full object-cover select-none transition-transform duration-700 ease-out group-hover:scale-[1.04]" />
                <span aria-hidden className="absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.16)_0%,rgba(255,255,255,0)_38%)]" />
                <span aria-hidden className="absolute inset-0 rounded-[22px] ring-1 ring-inset ring-white/40" />
              </div>
            </motion.div>
          </motion.div>
        </motion.div>
      </motion.div>
    </div>
  );
}

/** a ground plane in perspective under the floating tiles; its lines glide toward the viewer with scroll */
const CELL = 72;
function FloorGrid({ progress, reduced }: { progress: MotionValue<number>; reduced: boolean }) {
  const y = useTransform(progress, p => (p * CELL * 6) % CELL);
  return (
    <div className="absolute inset-x-0 bottom-0 h-[46%] overflow-hidden [perspective:520px] [perspective-origin:50%_0%]
      [mask-image:linear-gradient(180deg,transparent_0%,#000_45%,#000_75%,transparent_100%)]">
      <div className="absolute left-[-50%] right-[-50%] top-0 h-[260%] origin-top [transform:rotateX(62deg)]">
        <motion.div className="absolute inset-x-0 -top-[72px] bottom-0 will-change-transform
          bg-[linear-gradient(rgba(0,168,107,0.16)_1px,transparent_1px),linear-gradient(90deg,rgba(0,168,107,0.16)_1px,transparent_1px)]
          [background-size:72px_72px]"
          style={reduced ? undefined : { y }} />
      </div>
    </div>
  );
}

function ScrollCue({ progress }: { progress: MotionValue<number> }) {
  const opacity = useTransform(progress, [0, 0.05], [1, 0]);
  return (
    <motion.div aria-hidden style={{ opacity }} className="absolute bottom-7 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-none">
      <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#64748B]">Scroll</span>
      <span className="relative w-[22px] h-[34px] rounded-full border-[1.5px] border-[#94A3B8]">
        <motion.span className="absolute left-1/2 top-1.5 -ml-[2px] w-1 h-1.5 rounded-full bg-[#00A86B]"
          animate={{ y: [0, 10, 0], opacity: [1, 0.2, 1] }} transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }} />
      </span>
    </motion.div>
  );
}

/** hand-drawn swoosh under the last word */
function Underlined({ children, play, reduced }: { children: ReactNode; play: boolean; reduced: boolean }) {
  return (
    <span className="relative inline-block">
      {children}
      <svg aria-hidden viewBox="0 0 300 24" preserveAspectRatio="none" className="absolute left-[2%] -bottom-[0.12em] w-[96%] h-[0.28em] overflow-visible">
        <motion.path d="M4 16 C 70 6, 150 4, 296 12" fill="none" stroke="#00A86B" strokeOpacity="0.35" strokeWidth="6" strokeLinecap="round"
          initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: play || reduced ? 1 : 0 }}
          transition={{ duration: 1.1, ease: EASE, delay: 0.9 }} />
      </svg>
    </span>
  );
}

/** two faint orbit arcs crossing the stage, with a light travelling along one */
function Orbits({ play, reduced }: { play: boolean; reduced: boolean }) {
  const a = 'M -40 520 C 260 300, 620 250, 760 330 S 1240 470, 1480 260';
  const b = 'M -40 220 C 300 420, 640 470, 820 410 S 1200 260, 1480 480';
  return (
    <svg className="absolute inset-0 w-full h-full" viewBox="0 0 1440 800" preserveAspectRatio="none">
      <defs>
        <linearGradient id="qp-orbit" x1="0" x2="1">
          <stop offset="0" stopColor="#00A86B" stopOpacity="0" />
          <stop offset="0.5" stopColor="#00A86B" stopOpacity="0.22" />
          <stop offset="1" stopColor="#00A86B" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="qp-spark">
          <stop offset="0" stopColor="#00A86B" stopOpacity="0.9" />
          <stop offset="1" stopColor="#00A86B" stopOpacity="0" />
        </radialGradient>
      </defs>
      {[a, b].map((d, i) => (
        <motion.path key={i} d={d} fill="none" stroke="url(#qp-orbit)" strokeWidth={1.25}
          initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: play || reduced ? 1 : 0 }}
          transition={{ duration: 2.2, ease: EASE, delay: 0.2 + i * 0.25 }} />
      ))}
      {play && !reduced && (
        <circle r="7" fill="url(#qp-spark)">
          <animateMotion dur="9s" repeatCount="indefinite" path={a} rotate="auto" />
        </circle>
      )}
    </svg>
  );
}
