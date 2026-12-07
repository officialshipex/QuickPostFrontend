import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  motion, useMotionTemplate, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue,
} from 'framer-motion';
import { ArrowRight, Check } from 'lucide-react';

/* Desktop-only brand film, placed just before "Take Full Control of Your Shipping".
   A pinned scroll scene:
     1. the film sits as a 3D-tilted card (it follows the pointer), glass labels float around it at different depths
     2. scrolling, the card straightens and grows until it fills the whole screen; the labels fly outward
     3. full screen, the headline and call to action rise in over a soft scrim
   Scrolling back plays it in reverse. The film plays like part of the page: muted, looping, no controls / PiP / cast /
   right-click, it can't be clicked, and it only plays while on screen. Nothing renders (or loads) below lg.
   The source watermark is removed in the file itself (public/video/quickpost-story.mp4). */

const EASE = [0.16, 1, 0.3, 1] as const;

const CHIPS = [
  { text: '25+ courier partners', x: '-34vw', y: '-24vh', z: 140, delay: 0.1 },
  { text: 'Same-day setup', x: '33vw', y: '-20vh', z: 90, delay: 0.2 },
  { text: 'Live tracking on every order', x: '-31vw', y: '25vh', z: 60, delay: 0.3 },
  { text: 'Rates that drop as you grow', x: '32vw', y: '27vh', z: 120, delay: 0.4 },
];

/** true from the lg breakpoint up, kept live on resize */
function useIsDesktop() {
  const q = '(min-width: 1024px)';
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    on(); mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return m;
}

export function SwitchStory() {
  const isDesktop = useIsDesktop();
  if (!isDesktop) return null;
  return <SwitchStoryDesktop />;
}

function SwitchStoryDesktop() {
  const reduced = !!useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  /* play only while the scene is on screen. Also with "reduced motion" on (Windows: Settings > Accessibility >
     Animation effects off — common on office PCs): that setting only drops the 3D / scroll effects below; the film
     itself still plays (it used to stay on its poster for those visitors). */
  useEffect(() => {
    const v = videoRef.current, el = stickyRef.current; if (!v || !el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().catch(() => { /* autoplay blocked: poster stays */ });
      else v.pause();
    }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  /* scroll progress through the pinned scene */
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start start', 'end end'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 220, damping: 38, mass: 0.3, restDelta: 0.0001 });
  const still = useMotionValue(1);
  const p = reduced ? still : smooth;

  /* expand: 0 -> 0.55 of the scroll */
  const grow = useTransform(p, [0.02, 0.55], [0, 1], { clamp: true });
  const scale = useTransform(grow, [0, 1], [0.6, 1]);
  const rotateX = useTransform(grow, [0, 1], [16, 0]);
  const radius = useTransform(grow, [0, 0.85, 1], [30, 14, 0]);
  const innerZoom = useTransform(grow, [0, 1], [1.18, 1]);       // the picture zooms out as the frame grows: depth
  const shadowA = useTransform(grow, [0, 1], [0.55, 0]);
  const shadow = useMotionTemplate`0 60px 120px -40px rgba(6,61,41,${shadowA})`;

  /* pointer tilt, fades out as the card becomes the screen */
  const px = useMotionValue(0), py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 60, damping: 18 }), sy = useSpring(py, { stiffness: 60, damping: 18 });
  const tiltY = useTransform([sx, grow] as MotionValue<number>[], ([x, g]: number[]) => x * 10 * (1 - g));
  const tiltX = useTransform([sy, grow, rotateX] as MotionValue<number>[], ([y, g, r]: number[]) => r - y * 8 * (1 - g));
  const glareX = useTransform(sx, [-0.5, 0.5], ['20%', '80%']);
  const glareY = useTransform(sy, [-0.5, 0.5], ['15%', '85%']);
  const glareA = useTransform(grow, [0, 0.8], [0.22, 0]);
  const glare = useMotionTemplate`radial-gradient(520px circle at ${glareX} ${glareY}, rgba(255,255,255,${glareA}), transparent 60%)`;

  const onMove = (e: React.PointerEvent) => {
    if (reduced) return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5);
    py.set((e.clientY - r.top) / r.height - 0.5);
  };
  const onLeave = () => { px.set(0); py.set(0); };

  /* intro heading above the card fades as it grows; overlay copy rises in once full screen */
  const introOpacity = useTransform(p, [0, 0.18], [1, 0]);
  const introY = useTransform(p, [0, 0.18], [0, -40]);
  const copyOpacity = useTransform(p, [0.56, 0.72], [0, 1]);
  const copyY = useTransform(p, [0.56, 0.75], [40, 0]);
  const scrim = useTransform(p, [0.5, 0.72], [0, 1]);

  return (
    <section ref={sectionRef} aria-label="Switch to QuickPost" className={`relative bg-white ${reduced ? '' : 'h-[260vh]'}`}>
      <div ref={stickyRef} className="sticky top-0 h-screen overflow-hidden" onPointerMove={onMove} onPointerLeave={onLeave}>
        {/* backdrop seen around the card before it fills the screen */}
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,#FFFFFF_0%,#F4FAF7_100%)]">
          <div className="absolute inset-0 bg-[radial-gradient(rgba(15,23,42,0.10)_1px,transparent_1.2px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_50%,transparent_30%,#000_70%,transparent_95%)]" />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[80vw] h-[80vh] rounded-full bg-[radial-gradient(closest-side,rgba(0,168,107,0.14),transparent)]" />
        </div>

        {/* intro heading */}
        {!reduced && (
          <motion.div style={{ opacity: introOpacity, y: introY }} className="absolute inset-x-0 top-[7vh] z-20 text-center pointer-events-none">
            <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-[#00A86B]">Switch to QuickPost</p>
            <p className="mt-3 text-[34px] xl:text-[40px] font-bold tracking-[-0.03em] text-[#0B1220]">Some breakups are good for business.</p>
          </motion.div>
        )}

        {/* 3D stage */}
        <div className="absolute inset-0 [perspective:1400px]">
          {/* floating glass labels */}
          {!reduced && CHIPS.map(c => <Chip key={c.text} chip={c} grow={grow} />)}

          <motion.div className="absolute inset-0 will-change-transform [transform-style:preserve-3d] overflow-hidden"
            style={reduced ? undefined : { scale, rotateX: tiltX, rotateY: tiltY, borderRadius: radius, boxShadow: shadow }}
            onContextMenu={e => e.preventDefault()}>
            <motion.video
              ref={videoRef}
              src="/video/quickpost-story.mp4"
              poster="/video/quickpost-story-poster.jpg"
              muted loop playsInline autoPlay preload="auto"
              disablePictureInPicture disableRemotePlayback controls={false}
              controlsList="nodownload nofullscreen noremoteplayback noplaybackrate"
              aria-label="QuickPost brand film: some breakups are good for business. Time to move on."
              tabIndex={-1}
              style={reduced ? undefined : { scale: innerZoom }}
              className="absolute inset-0 w-full h-full object-cover bg-[#1F8F62] pointer-events-none select-none"
            />
            {/* pointer glare while it is still a card */}
            {!reduced && <motion.span aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: glare }} />}
            {/* scrim for the overlay copy */}
            <motion.span aria-hidden className="absolute inset-0 pointer-events-none bg-[linear-gradient(90deg,rgba(3,32,22,0.78)_0%,rgba(3,32,22,0.45)_38%,rgba(3,32,22,0)_62%),linear-gradient(0deg,rgba(3,32,22,0.45)_0%,rgba(3,32,22,0)_35%)]"
              style={reduced ? undefined : { opacity: scrim }} />

            {/* our own mark in the bottom-right corner */}
            <div className="absolute right-6 bottom-6 inline-flex items-center h-10 px-4 rounded-full bg-white/95 shadow-[0_8px_20px_-10px_rgba(15,23,42,0.45)] ring-1 ring-black/[0.04] pointer-events-none">
              <img src="/logo-color.png" alt="QuickPost" className="h-5 w-auto" draggable={false} />
            </div>
          </motion.div>
        </div>

        {/* full-screen copy */}
        <motion.div className="absolute inset-0 z-30 flex items-center pointer-events-none"
          style={reduced ? undefined : { opacity: copyOpacity, y: copyY }}>
          <div className="w-full max-w-[1280px] mx-auto px-10 xl:px-12">
            <div className="max-w-[560px] pointer-events-auto">
              <p className="flex items-center gap-3 text-[12px] font-bold uppercase tracking-[0.2em] text-[#86EFAC]">
                <span aria-hidden className="h-px w-8 bg-[#86EFAC]" />
                Switch to QuickPost
              </p>
              <h2 className="mt-5 text-[52px] xl:text-[64px] font-bold leading-[1.02] tracking-[-0.04em] text-white">
                Outgrown your courier?<br />
                It&rsquo;s time to <span className="text-[#86EFAC]">move on.</span>
              </h2>
              <p className="mt-6 max-w-[470px] text-[17px] leading-[1.65] text-white/80">
                Moving your shipping shouldn&rsquo;t slow your business down. Set up once and start shipping the same day.
              </p>
              <ul className="mt-7 space-y-3">
                {['Bring your orders across from your current panel or channels', 'Compare 25+ courier partners on every shipment'].map(t => (
                  <li key={t} className="flex items-start gap-3 text-[15px] text-white/90">
                    <span className="mt-[1px] w-5 h-5 rounded-full bg-white/15 ring-1 ring-white/25 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[#86EFAC]" strokeWidth={3} />
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
              <div className="mt-9 flex items-center gap-6">
                <Link to="/#signup"
                  className="group inline-flex items-center gap-2 h-12 px-6 rounded-full bg-white text-[#063D29] text-[15px] font-semibold hover:bg-[#F0FDF4] shadow-[0_12px_28px_-12px_rgba(0,0,0,0.5)] transition-colors">
                  Start shipping
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <Link to="/rate-calculator" className="text-[15px] font-semibold text-white underline decoration-white/40 underline-offset-[6px] hover:decoration-white transition-colors">
                  Compare rates
                </Link>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

/** a glass label floating in front of the card; flies outward and fades as the card grows */
function Chip({ chip: c, grow }: { chip: typeof CHIPS[number]; grow: MotionValue<number> }) {
  const spread = useTransform(grow, [0, 0.6], [1, 1.9]);
  const x = useTransform(spread, s => `calc(${c.x} * ${s})`);
  const y = useTransform(spread, s => `calc(${c.y} * ${s})`);
  const opacity = useTransform(grow, [0, 0.45], [1, 0]);
  return (
    <motion.div aria-hidden className="absolute left-1/2 top-1/2 z-10 pointer-events-none"
      style={{ x, y, z: c.z, opacity }}>
      {/* static centring wrapper: framer owns transform on the motion layers, so the translate lives here */}
      <div className="-translate-x-1/2 -translate-y-1/2">
        <motion.div className="inline-flex items-center gap-2 h-11 px-4 rounded-2xl whitespace-nowrap
            bg-white/85 backdrop-blur-md ring-1 ring-black/[0.05] shadow-[0_20px_40px_-20px_rgba(6,61,41,0.45)]
            text-[14px] font-semibold text-[#0F172A]"
          animate={{ y: [0, -8, 0] }}
          transition={{ duration: 5 + c.delay * 4, repeat: Infinity, ease: 'easeInOut', delay: c.delay }}>
          <span className="w-5 h-5 rounded-full bg-[#00A86B] flex items-center justify-center">
            <Check className="w-3 h-3 text-white" strokeWidth={3} />
          </span>
          {c.text}
        </motion.div>
      </div>
    </motion.div>
  );
}
