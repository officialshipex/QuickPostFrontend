import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowRight, X } from 'lucide-react';
import { DEC_ORDER_CASHBACK_OFFER as OFFER } from '../../config/offers';

/* Offer strip above the landing-page navbar: the December order-cashback campaign.
   Desktop: one line. Mobile: two lines. Terms come from config/offers.ts. */

export const FESTIVE_BAR_HEIGHT = 76;
/** Desktop: one line, so the strip is shorter. */
export const FESTIVE_BAR_HEIGHT_DESKTOP = 52;

const inr = (v: number) => `₹${v.toLocaleString('en-IN')}`;

function useIsDesktop() {
  const q = '(min-width: 768px)';
  const [is, setIs] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setIs(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return is;
}

export function FestiveOfferBar({ hidden, onClose }: { hidden: boolean; onClose: () => void }) {
  const reduced = useReducedMotion() ?? false;
  const desktop = useIsDesktop();
  const [t1, t2] = OFFER.tiers;

  return (
    <motion.div
      className="relative overflow-hidden bg-[#063D29]"
      initial={false}
      animate={{ height: hidden ? 0 : desktop ? FESTIVE_BAR_HEIGHT_DESKTOP : FESTIVE_BAR_HEIGHT }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      role="region"
      aria-label="December cashback offer"
    >
      <div className="relative h-[76px] md:h-[52px]" style={{ fontFamily: 'Roboto, sans-serif' }}>
        {/* quiet texture: a soft light sweep, no glitter */}
        <span aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,#052E20_0%,#0A5A3C_50%,#052E20_100%)]" />
        {!reduced && (
          <motion.span aria-hidden className="absolute inset-y-0 -left-1/3 w-1/3 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.06),transparent)]"
            animate={{ x: ['0%', '400%'] }} transition={{ duration: 6, repeat: Infinity, ease: 'linear', repeatDelay: 2 }} />
        )}

        {/* Desktop: one line */}
        <motion.div className="relative hidden md:flex h-full max-w-7xl mx-auto items-center justify-center gap-5 px-12"
          initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
          <span className="shrink-0 inline-flex items-center h-6 px-2.5 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold uppercase tracking-[0.14em] text-[#86EFAC]">
            December offer
          </span>
          <p className="min-w-0 whitespace-nowrap text-[14.5px] text-white/90">
            Ship <b className="font-semibold text-white">{t1.orders.toLocaleString('en-IN')}</b> orders, get <b className="font-extrabold text-[#FCD34D]">{inr(t1.cashback)}</b> cashback
            <span className="mx-3 text-white/25">|</span>
            Ship <b className="font-semibold text-white">{t2.orders.toLocaleString('en-IN')}</b> orders, get <b className="font-extrabold text-[#FCD34D]">{inr(t2.cashback)}</b> cashback
            <span className="ml-3 text-[12px] text-white/55">Valid {OFFER.periodLabel} · T&amp;C apply</span>
          </p>
          <Link to="/#signup"
            className="shrink-0 h-8 px-4 rounded-full bg-white text-[#063D29] text-[12.5px] font-bold inline-flex items-center gap-1 hover:bg-[#F0FDF4] transition-colors">
            Start shipping <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </motion.div>

        {/* Mobile: two lines */}
        <motion.div className="relative md:hidden h-full flex items-center gap-2.5 pl-4 pr-9"
          initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#86EFAC]">December offer · {OFFER.periodLabel}</p>
            <p className="mt-1 text-[13.5px] text-white truncate">
              Get <b className="font-extrabold text-[#FCD34D]">{inr(t1.cashback)}</b> on {t1.orders.toLocaleString('en-IN')} orders
              <span className="mx-1.5 text-white/30">·</span>
              <b className="font-extrabold text-[#FCD34D]">{inr(t2.cashback)}</b> on {t2.orders.toLocaleString('en-IN')}
            </p>
            <p className="mt-0.5 text-[9.5px] text-white/50 tracking-wide">Cashback on orders shipped · T&amp;C apply</p>
          </div>
          <Link to="/#signup"
            className="shrink-0 h-9 px-3.5 rounded-full bg-white text-[#063D29] text-[12.5px] font-bold inline-flex items-center gap-1 active:scale-[0.97] transition-transform">
            Ship now <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </motion.div>

        <button type="button" onClick={onClose} aria-label="Close offer" className="absolute right-0.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-white/55 hover:text-white active:text-white">
          <X className="w-4 h-4" />
        </button>
      </div>
    </motion.div>
  );
}
