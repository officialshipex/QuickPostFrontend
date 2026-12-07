import React, { useRef, useEffect } from 'react';
import {
  motion, useMotionTemplate, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue,
} from 'framer-motion';

// --- HELPER: DYNAMIC FONT LOADER ---
const useGlobalSetup = () => {
  useEffect(() => {
    const link = document.createElement('link');
    link.href = 'https://fonts.googleapis.com/css2?family=Kanit:wght@300;400;500;600;700;800;900&display=swap';
    link.rel = 'stylesheet';
    document.head.appendChild(link);
    return () => { document.head.removeChild(link); };
  }, []);
};

/* How it works: the same sticky stacking cards, now in colour and in depth.
   - every step has its own palette (emerald, indigo, amber, violet) on a deep ink-green stage
   - as the next card slides over, the ones behind tilt back in 3D, shrink and dim, so the stack reads as real depth
   - each card's picture tilts toward the pointer with a moving glare and drifts with scroll
   - prefers-reduced-motion keeps the plain sticky stack */

type Accent = {
  /** bar / key colours */ from: string; to: string;
  /** the card surface: deep colour with a light pool in one corner */ surface: string;
  /** button text on the white button */ deep: string;
};

const mesh = (light: string, c1: string, c2: string, c3: string, at: string) =>
  `radial-gradient(120% 90% at ${at}, ${light} 0%, transparent 55%), linear-gradient(140deg, ${c1} 0%, ${c2} 55%, ${c3} 100%)`;

const ACCENTS: Accent[] = [
  { from: '#10B981', to: '#6EE7B7', deep: '#065F46', surface: mesh('rgba(110,231,183,0.55)', '#059669', '#047857', '#064E3B', '0% 0%') },     // connect: emerald
  { from: '#3B82F6', to: '#93C5FD', deep: '#1E40AF', surface: mesh('rgba(147,197,253,0.50)', '#2563EB', '#1D4ED8', '#1E1B4B', '100% 0%') },   // courier: royal blue
  { from: '#F97316', to: '#FDBA74', deep: '#C2410C', surface: mesh('rgba(253,186,116,0.55)', '#EA580C', '#C2410C', '#881337', '0% 0%') },     // ndr: sunset
  { from: '#8B5CF6', to: '#C4B5FD', deep: '#5B21B6', surface: mesh('rgba(196,181,253,0.50)', '#7C3AED', '#5B21B6', '#2E1065', '100% 0%') },   // cod: violet
];

const STATS = ['5-second sync', '9+ courier partners', '40% RTO reduction', '24-hr settlement'];

export function HowItWorks() {
  useGlobalSetup();
  const reduced = !!useReducedMotion();

  const cards = [
    {
      num: "01",
      category: "CONNECT YOUR STORE",
      title: "Sync Orders in One Click",
      desc: "Integrate your Shopify, WooCommerce, or any custom storefront via API. Every new order is automatically pulled into the QuickPost dashboard in under 5 seconds — no CSV uploads, no manual entries.",
      bullets: [
        "Shopify, WooCommerce & custom API webhooks",
        "Auto-sync within 5 seconds of checkout",
        "Bulk import for existing order backlogs"
      ],
      btnLabel: "Connect Store",
      img: "/store_sync.webp"
    },
    {
      num: "02",
      category: "SMART COURIER SELECTION",
      title: "Picks the Best Courier",
      desc: "QuickPost's allocation engine compares 9+ courier partners in real time — evaluating delivery speed, zone pricing, RTO history, and serviceability — then auto-assigns the optimal carrier for every single shipment.",
      bullets: [
        "Real-time rate comparison across 9+ couriers",
        "Pin-code level serviceability checks",
        "RTO risk scoring before dispatch"
      ],
      btnLabel: "View Couriers",
      img: "/routing_boxes.webp"
    },
    {
      num: "03",
      category: "NDR & RTO PREVENTION",
      title: "Rescue Failed Deliveries",
      desc: "When a delivery attempt fails, QuickPost automatically triggers WhatsApp messages and IVR calls to the customer to confirm their address, reschedule delivery, or update their contact number — reducing RTO by up to 40%.",
      bullets: [
        "Automated WhatsApp & IVR follow-ups",
        "Customer self-serve address correction",
        "Re-attempt scheduling within 2 hours"
      ],
      btnLabel: "See NDR Flow",
      img: "/phone_ndr.webp"
    },
    {
      num: "04",
      category: "GET PAID FASTER",
      title: "Early COD Remittance",
      desc: "Stop waiting 7–15 days for your money. QuickPost settles your COD collections within 24–48 hours of delivery confirmation directly into your bank account, keeping your working capital healthy.",
      bullets: [
        "COD settlement in 24–48 hours",
        "Transparent ledger with per-order tracking",
        "Instant withdrawals to any bank account"
      ],
      btnLabel: "View Wallet",
      img: "/payout_ledger.webp"
    }
  ];

  /* desktop stack progress */
  const stackRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: stackRef, offset: ['start start', 'end end'] });
  const progress = useSpring(scrollYProgress, { stiffness: 200, damping: 36, mass: 0.3, restDelta: 0.0001 });

  return (
    <section
      id="how-it-works"
      className="relative z-20 -mt-10 sm:-mt-12 md:-mt-14 rounded-t-[40px] sm:rounded-t-[50px] md:rounded-t-[60px] overflow-clip
        bg-[linear-gradient(180deg,#05080F_0%,#070B16_50%,#0A0F1C_100%)] px-5 sm:px-8 md:px-10 py-14 md:py-20 pb-14 md:pb-40"
      style={{ fontFamily: "'Kanit', sans-serif" }}
    >
      {/* stage: coloured light pools, a fine grid, a top hairline */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute top-[8%] -left-[20%] w-[45%] h-[30%] rounded-full bg-[radial-gradient(closest-side,rgba(0,168,107,0.12),transparent)]" />
        <div className="absolute top-[25%] -right-[15%] w-[60%] h-[40%] rounded-full bg-[radial-gradient(closest-side,rgba(79,70,229,0.20),transparent)]" />
        <div className="absolute top-[55%] -left-[15%] w-[55%] h-[35%] rounded-full bg-[radial-gradient(closest-side,rgba(245,158,11,0.13),transparent)]" />
        <div className="absolute bottom-[-5%] right-[-10%] w-[60%] h-[35%] rounded-full bg-[radial-gradient(closest-side,rgba(139,92,246,0.18),transparent)]" />
        <div className="absolute inset-0 opacity-[0.07] bg-[linear-gradient(rgba(255,255,255,0.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.6)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:linear-gradient(180deg,#000,transparent_70%)]" />
        <div className="absolute inset-x-[10%] top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.25),transparent)]" />
      </div>

      {/* heading: solid white fading to mint, high contrast on the dark stage */}
      <style dangerouslySetInnerHTML={{__html: `
        .hiw-heading {
          background: linear-gradient(180deg, #FFFFFF 0%, #FFFFFF 45%, #BFEFD9 100%);
          -webkit-background-clip: text; background-clip: text;
          -webkit-text-fill-color: transparent;
          text-shadow: none;
          filter: drop-shadow(0 10px 30px rgba(0,0,0,0.45));
        }
      `}} />

      {/* Title (desktop) */}
      <motion.div className="relative hidden md:block mb-16 md:mb-24 text-center"
        initial={reduced ? false : { opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}>
        <h2 className="hiw-heading font-black uppercase text-[clamp(3rem,12vw,160px)] tracking-tight leading-none">
          How it works
        </h2>
        <p className="text-[#CBD5E1] mt-6 text-[clamp(0.9rem,1.6vw,1.15rem)] font-light max-w-xl mx-auto leading-relaxed">
          From order placement to cash in your bank — four steps, fully automated.
        </p>
        {/* four-colour step key */}
        <div className="mt-8 inline-flex items-center gap-2">
          {ACCENTS.map((a, i) => (
            <span key={i} className="h-1.5 w-10 rounded-full" style={{ background: `linear-gradient(90deg, ${a.from}, ${a.to})` }} />
          ))}
        </div>
      </motion.div>

      {/* Mobile: same sticky stacking cards, in each step's colours */}
      <div className="relative md:hidden">
        <div className="mb-10 text-center">
          <h2 className="hiw-heading font-black uppercase text-[clamp(2.6rem,14vw,4rem)] tracking-tight leading-none">
            How it works
          </h2>
          <p className="text-[#CBD5E1] mt-4 text-[14px] font-light max-w-xs mx-auto leading-relaxed">
            From order placement to cash in your bank — four steps, fully automated.
          </p>
        </div>

        <div className="space-y-6 max-w-md mx-auto">
          {cards.map((card, index) => {
            const a = ACCENTS[index];
            return (
              <div key={index} className="sticky top-[84px]" style={{ paddingTop: `${index * 14}px` }}>
                <motion.div
                  initial={{ opacity: 0, y: 40, scale: 0.96 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 - (cards.length - 1 - index) * 0.03 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                  className="relative overflow-hidden rounded-[32px] p-5 shadow-2xl ring-1 ring-white/10"
                  style={{ background: a.surface }}
                >
                  <span aria-hidden className="absolute inset-0 bg-[repeating-radial-gradient(circle_at_100%_100%,rgba(255,255,255,0.07)_0_1px,transparent_1px_40px)]" />
                                    <div className="relative flex items-center gap-3 border-b border-white/20 pb-3.5">
                    <span className="text-[26px] font-black leading-none font-mono text-white/90">{card.num}</span>
                    <div className="min-w-0">
                      <span className="text-[9px] font-extrabold tracking-widest uppercase block text-white/75">{card.category}</span>
                      <span className="text-[15px] font-bold text-white uppercase leading-tight">{card.title}</span>
                    </div>
                  </div>

                  <div className="relative w-full rounded-[20px] overflow-hidden aspect-video mt-4 ring-1 ring-white/25 shadow-[0_16px_30px_-16px_rgba(0,0,0,0.6)]">
                    <img src={card.img} alt={card.title} className="w-full h-full object-cover" />
                  </div>

                  <p className="relative text-white/85 text-[13px] font-light leading-relaxed mt-4">{card.desc}</p>

                  <ul className="relative space-y-2 mt-3">
                    {card.bullets.map((bullet, i) => (
                      <li key={i} className="flex items-start gap-2.5 text-white">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 bg-white" />
                        <span className="text-[12.5px] leading-snug">{bullet}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="relative mt-4 inline-flex rounded-xl px-3.5 py-1.5 bg-white/15 ring-1 ring-white/30">
                    <span className="text-[10.5px] font-extrabold tracking-wider uppercase text-white">{STATS[index]}</span>
                  </div>
                </motion.div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Desktop: sticky stacking cards in 3D */}
      <div ref={stackRef} className="relative hidden md:block space-y-24 max-w-5xl mx-auto [perspective:1600px]">
        {cards.map((card, index) => (
          <StackCard key={index} card={card} index={index} total={cards.length} progress={progress} reduced={reduced} />
        ))}
      </div>
    </section>
  );
}

type Card = { num: string; category: string; title: string; desc: string; bullets: string[]; btnLabel: string; img: string };

function StackCard({ card, index, total, progress, reduced }: {
  card: Card; index: number; total: number; progress: MotionValue<number>; reduced: boolean;
}) {
  const a = ACCENTS[index];
  const behind = total - 1 - index;                 // how many cards will land on top of this one
  const start = index / total;
  /* once the next card starts arriving, this one recedes: smaller, tilted back, dimmer */
  const scale = useTransform(progress, [start, 1], [1, 1 - behind * 0.05]);
  const rotateX = useTransform(progress, [start, 1], [0, behind * 5]);
  const y = useTransform(progress, [start, 1], [0, -behind * 14]);
  const dim = useTransform(progress, [start, 1], [0, behind * 0.16]);
  /* picture drift while this card is the active one */
  const imgY = useTransform(progress, [Math.max(0, start - 1 / total), start + 1 / total], [30, -30]);

  return (
    <div className="sticky top-24 md:top-32 h-[85vh] flex items-start justify-center [transform-style:preserve-3d]"
      style={{ paddingTop: `${index * 28}px` }}>
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 80, rotateX: -12 }}
        whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
        viewport={{ once: true, margin: '-10% 0px' }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        className="w-full h-full [transform-style:preserve-3d]">
        <motion.div
          style={reduced ? { scale: 1 - behind * 0.03 } : { scale, rotateX, y, transformOrigin: '50% 0%' }}
          className="relative w-full h-full rounded-[40px] sm:rounded-[50px] md:rounded-[60px] p-6 md:p-8 flex flex-col justify-between overflow-hidden will-change-transform
            ring-1 ring-white/10 shadow-[0_40px_90px_-30px_rgba(0,0,0,0.75)]"
        >
          {/* card surface: step tint into ink, a coloured light pool, a gradient top edge */}
          <span aria-hidden className="absolute inset-0" style={{ background: a.surface }} />
          {/* fine concentric rings from the far corner: depth without clutter */}
          <span aria-hidden className="absolute inset-0 bg-[repeating-radial-gradient(circle_at_100%_100%,rgba(255,255,255,0.06)_0_1px,transparent_1px_56px)]" />
          <span aria-hidden className="absolute inset-0 rounded-[inherit] shadow-[inset_0_1px_0_rgba(255,255,255,0.35),inset_0_0_0_1px_rgba(255,255,255,0.12)]" />

          {/* Card Header */}
          <div className="relative flex flex-wrap justify-between items-center gap-4 border-b border-white/20 pb-4">
            <div className="flex items-center gap-4">
              <span className="text-[44px] font-black leading-none font-mono text-white/95 [text-shadow:0_6px_24px_rgba(0,0,0,0.25)]">
                {card.num}
              </span>
              <div>
                <span className="text-[10px] font-extrabold tracking-[0.2em] uppercase block text-white/75">
                  {card.category}
                </span>
                <span className="text-[16px] md:text-[22px] font-bold text-white uppercase tracking-wide">
                  {card.title}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {/* step progress */}
              <div className="hidden lg:flex items-center gap-1.5" aria-label={`Step ${index + 1} of ${total}`}>
                {Array.from({ length: total }).map((_, i) => (
                  <span key={i} className="h-1.5 rounded-full transition-all"
                    style={{ width: i === index ? 28 : 10, background: i <= index ? '#FFFFFF' : 'rgba(255,255,255,0.28)' }} />
                ))}
              </div>
              <span className="cursor-default rounded-full bg-white font-semibold uppercase tracking-widest text-xs sm:text-sm px-6 py-2.5 shadow-[0_10px_24px_-12px_rgba(0,0,0,0.5)]"
                style={{ color: a.deep }}>
                {card.btnLabel}
              </span>
            </div>
          </div>

          {/* Card Body: Text Left + Image Right */}
          <div className="relative grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-10 flex-1 mt-6 items-center">
            <div className="flex flex-col justify-center gap-6">
              <p className="text-white/85 text-[clamp(0.85rem,1.5vw,1.1rem)] font-light leading-relaxed">
                {card.desc}
              </p>

              <ul className="space-y-3">
                {card.bullets.map((bullet, i) => (
                  <motion.li key={i} className="flex items-start gap-3 text-white"
                    initial={reduced ? false : { opacity: 0, x: -14 }} whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.15 + i * 0.08, ease: [0.16, 1, 0.3, 1] }}>
                    <span className="mt-1 w-4 h-4 rounded-full shrink-0 flex items-center justify-center bg-white/15 ring-1 ring-white/35">
                      <span className="w-1.5 h-1.5 rounded-full bg-white" />
                    </span>
                    <span className="text-[clamp(0.8rem,1.3vw,1rem)] font-normal leading-snug">{bullet}</span>
                  </motion.li>
                ))}
              </ul>

              {/* Mini stat badge */}
              <div className="flex items-center gap-3 mt-2">
                <div className="rounded-xl px-4 py-2 bg-white/15 ring-1 ring-white/30">
                  <span className="text-[11px] font-extrabold tracking-wider uppercase text-white">
                    {STATS[index]}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Image, tilting in 3D toward the pointer */}
            <TiltImage src={card.img} alt={card.title} accent={a} drift={imgY} reduced={reduced} />
          </div>

          {/* receding cards darken as the stack builds */}
          {!reduced && <motion.span aria-hidden className="absolute inset-0 bg-black pointer-events-none rounded-[inherit]" style={{ opacity: dim }} />}
        </motion.div>
      </motion.div>
    </div>
  );
}

function TiltImage({ src, alt, accent: a, drift, reduced }: { src: string; alt: string; accent: Accent; drift: MotionValue<number>; reduced: boolean }) {
  const px = useMotionValue(0), py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 120, damping: 16 }), sy = useSpring(py, { stiffness: 120, damping: 16 });
  const rotateY = useTransform(sx, [-0.5, 0.5], [-10, 10]);
  const rotateX = useTransform(sy, [-0.5, 0.5], [8, -8]);
  const gx = useTransform(sx, [-0.5, 0.5], ['0%', '100%']);
  const gy = useTransform(sy, [-0.5, 0.5], ['0%', '100%']);
  const glare = useMotionTemplate`radial-gradient(420px circle at ${gx} ${gy}, rgba(255,255,255,0.18), transparent 55%)`;

  return (
    <div className="relative w-full h-full [perspective:1000px]"
      onPointerMove={e => {
        if (reduced) return;
        const r = e.currentTarget.getBoundingClientRect();
        px.set((e.clientX - r.left) / r.width - 0.5); py.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => { px.set(0); py.set(0); }}>
      {/* coloured plate behind, offset for depth */}
      <span aria-hidden className="absolute inset-0 translate-x-3 translate-y-3 rounded-[24px] sm:rounded-[32px] bg-white/15 ring-1 ring-white/20" />
      <motion.div className="relative w-full h-full rounded-[24px] sm:rounded-[32px] overflow-hidden ring-1 ring-white/30 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.8)] [transform-style:preserve-3d]"
        style={reduced ? undefined : { rotateX, rotateY }}>
        <motion.img src={src} alt={alt} className="absolute inset-0 w-full h-[115%] -top-[7.5%] object-cover"
          style={reduced ? undefined : { y: drift }} />
        {!reduced && <motion.span aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: glare }} />}
      </motion.div>
    </div>
  );
}
