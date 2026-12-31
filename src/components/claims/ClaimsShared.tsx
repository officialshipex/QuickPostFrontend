import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ShieldCheck, Check, ArrowRight, Package, X } from 'lucide-react';
import { secureApi } from '../../pages/admin/vas/secure/secureApi';
import { CLAIM_CAP, CLAIM_PERCENT, rupees } from '../../config/claims';

/* Shared pieces for the Lost & Damage claims pages (seller /user/claims, admin /admin/claims):
   accent stat cards, an animated empty state and the shipment-insurance card. */

export type ClaimStat = { label: string; value: string; accent: string; sub?: string; active?: boolean; onClick?: () => void };

/** Accent stat cards: coloured left edge, label, value, optional caption. Same anatomy as the dashboard cards. */
export function ClaimStatCards({ items }: { items: ClaimStat[] }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mb-4">
      {items.map(it => {
        const Tag = it.onClick ? 'button' : 'div';
        return (
          <Tag key={it.label} {...(it.onClick ? { type: 'button' as const, onClick: it.onClick } : {})}
            className={`relative overflow-hidden min-w-0 text-left bg-white rounded-2xl border pl-5 pr-4 py-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-[box-shadow,transform,border-color] duration-200 ${it.onClick ? 'hover:-translate-y-px hover:shadow-[0_2px_4px_rgba(16,24,40,0.05),0_12px_24px_-14px_rgba(16,24,40,0.18)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B]/40' : ''} ${it.active ? 'border-[#B7E4CF]' : 'border-[#E5E9EF]'}`}>
            <span aria-hidden className="absolute left-0 inset-y-0 w-[3px]" style={{ backgroundColor: it.accent }} />
            <div className="text-[13px] font-medium text-[#64748B] truncate">{it.label}</div>
            <div className="mt-2 text-[24px] font-semibold tracking-[-0.025em] text-[#0F172A] tabular-nums leading-none truncate">{it.value}</div>
            {it.sub && <div className="mt-1.5 text-[12px] text-[#94A3B8] truncate">{it.sub}</div>}
          </Tag>
        );
      })}
    </div>
  );
}

/** Empty-state story, played once then idles: a dotted route draws in, a parcel travels along it,
    a shield lands on the parcel with a ripple and a check stamps in. Honours reduced motion (static end frame). */
function ShieldParcel() {
  const reduce = !!useReducedMotion();
  const E = [0.22, 1, 0.36, 1] as const;
  const t = (d: number, dur = 0.5) => (reduce ? { duration: 0 } : { duration: dur, delay: d, ease: E });
  return (
    <div className="relative w-[280px] h-[150px] mx-auto select-none" aria-hidden>
      {/* soft ground */}
      <motion.span className="absolute left-1/2 bottom-3 -translate-x-1/2 w-[220px] h-[18px] rounded-[50%] bg-[#0F172A]/[0.05] blur-[2px]"
        initial={{ scaleX: 0.4, opacity: 0 }} animate={{ scaleX: 1, opacity: 1 }} transition={t(0, 0.6)} />
      {/* route: origin pin → destination ring */}
      <svg viewBox="0 0 280 150" className="absolute inset-0 w-full h-full overflow-visible">
        <motion.path d="M24 112 C 80 112, 96 72, 150 78 S 222 104, 236 96" fill="none" stroke="#B7E4CF" strokeWidth={2.5} strokeLinecap="round" strokeDasharray="2 7"
          initial={{ pathLength: reduce ? 1 : 0 }} animate={{ pathLength: 1 }} transition={t(0.1, 1)} />
        <motion.circle cx={24} cy={112} r={5} fill="#fff" stroke="#94A3B8" strokeWidth={2} initial={{ scale: reduce ? 1 : 0 }} animate={{ scale: 1 }} transition={t(0, 0.3)} />
      </svg>
      {/* destination halo + ripples once the shield lands */}
      <motion.span className="absolute left-[206px] top-[58px] w-[60px] h-[60px] rounded-full bg-[#ECFDF5]"
        initial={{ scale: reduce ? 1 : 0 }} animate={{ scale: 1 }} transition={t(1.05, 0.45)} />
      {!reduce && [0, 1].map(i => (
        <motion.span key={i} className="absolute left-[206px] top-[58px] w-[60px] h-[60px] rounded-full border-2 border-[#00A86B]/30"
          initial={{ scale: 1, opacity: 0 }} animate={{ scale: [1, 1.9], opacity: [0.7, 0] }}
          transition={{ duration: 2.2, delay: 2 + i * 1.1, repeat: Infinity, repeatDelay: 0.4, ease: 'easeOut' }} />
      ))}
      {/* parcel travels the route, then bobs */}
      <motion.div className="absolute top-0 left-0"
        initial={reduce ? { x: 214, y: 70 } : { x: 10, y: 92, opacity: 0 }}
        animate={reduce ? { x: 214, y: 70 } : { x: [10, 70, 130, 214], y: [92, 80, 62, 70], opacity: [0, 1, 1, 1] }}
        transition={reduce ? { duration: 0 } : { duration: 1.25, delay: 0.35, ease: 'easeInOut', times: [0, 0.35, 0.7, 1] }}>
        <motion.div animate={reduce ? {} : { y: [0, -4, 0] }} transition={{ duration: 3, delay: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          className="w-[44px] h-[38px] rounded-[9px] bg-white border border-[#DDE7E2] shadow-[0_10px_18px_-10px_rgba(16,24,40,0.35)] flex items-center justify-center">
          <Package className="w-5 h-5 text-[#64748B]" strokeWidth={1.7} />
        </motion.div>
      </motion.div>
      {/* shield drops onto the parcel */}
      <motion.div className="absolute left-[218px] top-[18px]"
        initial={reduce ? false : { y: -40, opacity: 0, scale: 0.6, rotate: -12 }}
        animate={{ y: 0, opacity: 1, scale: 1, rotate: 0 }}
        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 300, damping: 15, delay: 1.55 }}>
        <motion.div animate={reduce ? {} : { y: [0, -4, 0] }} transition={{ duration: 3, delay: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          className="w-9 h-9 rounded-full bg-[#00A86B] text-white flex items-center justify-center shadow-[0_8px_16px_-6px_rgba(0,168,107,0.6)] ring-4 ring-white">
          <ShieldCheck className="w-5 h-5" strokeWidth={2.1} />
        </motion.div>
      </motion.div>
      {/* check stamp */}
      <motion.span className="absolute left-[250px] top-[16px] w-5 h-5 rounded-full bg-white border border-[#B7E4CF] text-[#00A86B] flex items-center justify-center shadow-sm"
        initial={reduce ? false : { scale: 0, rotate: -45 }} animate={{ scale: 1, rotate: 0 }}
        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 14, delay: 1.95 }}>
        <Check className="w-3 h-3" strokeWidth={3.2} />
      </motion.span>
    </div>
  );
}

/** Empty state: animated illustration, one-line message and hint, optional action. */
export function ClaimsEmptyState({ title, hint, action }: { title: string; hint: string; action?: ReactNode }) {
  return (
    <motion.div className="py-12 px-6 text-center" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
      <ShieldParcel />
      <motion.h3 className="mt-5 text-[16px] font-semibold tracking-[-0.01em] text-[#0F172A]" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.7, duration: 0.4 }}>{title}</motion.h3>
      <motion.p className="mt-1.5 max-w-[420px] mx-auto text-[13px] leading-relaxed text-[#64748B]" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.85, duration: 0.4 }}>{hint}</motion.p>
      {action && <motion.div className="mt-5 flex justify-center" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2, duration: 0.4 }}>{action}</motion.div>}
    </motion.div>
  );
}

/** Three steps of a claim, shown under the seller's empty state. */
export function ClaimSteps() {
  const steps = [
    { n: 1, title: 'Raise a claim', text: 'AWB, claim type and proofs' },
    { n: 2, title: 'We review it', text: 'Proofs checked by our team' },
    { n: 3, title: 'Get paid', text: 'Approved amount to your wallet' },
  ];
  return (
    <ol className="mt-8 mx-auto max-w-[640px] grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
      {steps.map((st, i) => (
        <motion.li key={st.n} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.15 + i * 0.1, duration: 0.35 }}
          className="relative rounded-xl border border-[#EEF2F6] bg-[#FAFBFC] px-4 py-3">
          <span className="w-6 h-6 rounded-full bg-white border border-[#D1F2E2] text-[#047857] text-[11.5px] font-bold inline-flex items-center justify-center">{st.n}</span>
          <div className="mt-2 text-[13px] font-semibold text-[#0F172A]">{st.title}</div>
          <div className="text-[12px] text-[#64748B]">{st.text}</div>
        </motion.li>
      ))}
    </ol>
  );
}

const inr0 = (n: number) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
// Fallbacks match the Auto Secure page's published terms until /vas/secure/info answers
const SECURE_FALLBACK = { threshold: 2500, maxCover: 475000, premiumPercent: 0, minPremium: 0, claimWindowDays: 0 };

/** Auto Secure ad (seller): content and live cover rules from the Secure add-on (VAS → Auto Secure, /user/vas/auto-secure).
    Dismissible for the session. Shows "Active" with a Manage link when the seller already has it. */
export function InsuranceCard() {
  const [hidden, setHidden] = useState(() => { try { return sessionStorage.getItem('qp_ins_ad_closed') === '1'; } catch { return false; } });
  const [rules, setRules] = useState(SECURE_FALLBACK);
  const [active, setActive] = useState(false);
  const reduce = !!useReducedMotion();
  useEffect(() => {
    if (hidden) return;
    let alive = true;
    secureApi.info().then(r => {
      if (!alive) return;
      const svc = r.services.find(x => x.key === 'auto-secure-above-2500') || r.services[0];
      if (svc?.rules) setRules({ ...SECURE_FALLBACK, ...svc.rules });
      setActive(r.services.some(x => x.access?.status === 'active'));
    }).catch(() => { /* keep the published terms */ });
    return () => { alive = false; };
  }, [hidden]);
  if (hidden) return null;

  const E = [0.22, 1, 0.36, 1] as const;
  const premium = rules.premiumPercent > 0 ? `${rules.premiumPercent}% premium` : 'Small % premium';

  // Slim promo strip: shield · pitch · two proof points · CTA · close
  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: E }}
      aria-label="Auto Secure"
      className="group/ad relative overflow-hidden rounded-2xl bg-[#0B3B2E] text-white mb-4">
      <span aria-hidden className="absolute -right-10 -top-16 w-[220px] h-[220px] rounded-full bg-[#00A86B]/25" />
      <span aria-hidden className="absolute right-0 inset-y-0 w-[42%] opacity-[0.12]" style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,0.7) 1px, transparent 1px)', backgroundSize: '12px 12px', maskImage: 'linear-gradient(90deg, transparent, #000)', WebkitMaskImage: 'linear-gradient(90deg, transparent, #000)' }} />
      {/* one soft sheen that sweeps across once */}
      {!reduce && <motion.span aria-hidden className="absolute inset-y-0 w-24 -skew-x-12 bg-white/10"
        initial={{ x: '-30%' }} animate={{ x: '1400%' }} transition={{ duration: 1.6, delay: 0.6, ease: 'easeInOut' }} />}

      <div className="relative flex flex-col md:flex-row md:items-center gap-3 md:gap-5 pl-4 pr-12 py-3.5 md:pl-5">
        <motion.span className="hidden sm:flex w-11 h-11 rounded-xl bg-[#00A86B] items-center justify-center shrink-0 shadow-[0_8px_18px_-8px_rgba(0,0,0,0.5)]"
          initial={reduce ? false : { scale: 0.7, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 280, damping: 16, delay: 0.15 }}>
          <ShieldCheck className="w-6 h-6" strokeWidth={1.9} />
        </motion.span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#86EFAC]">
            Auto Secure
            {active && <span className="h-[18px] px-1.5 inline-flex items-center gap-0.5 rounded-full bg-[#00A86B] text-white text-[10px] tracking-[0.06em]"><Check className="w-2.5 h-2.5" strokeWidth={3.5} />Active</span>}
          </div>
          <p className="mt-0.5 text-[15.5px] md:text-[16.5px] font-semibold tracking-[-0.015em] leading-snug truncate">
            Protect high-value shipments against loss &amp; damage
          </p>
        </div>

        <ul className="flex items-center gap-2 shrink-0">
          <li className="h-8 px-3 inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] ring-1 ring-inset ring-white/15 text-[12px] whitespace-nowrap">
            Cover up to <b className="font-semibold tabular-nums">{inr0(rules.maxCover)}</b>
          </li>
          <li className="hidden xl:inline-flex h-8 px-3 items-center gap-1.5 rounded-full bg-white/[0.08] ring-1 ring-inset ring-white/15 text-[12px] whitespace-nowrap">
            Auto on orders above <b className="font-semibold tabular-nums">{inr0(rules.threshold)}</b>
          </li>
          <li className="hidden 2xl:inline-flex h-8 px-3 items-center rounded-full bg-white/[0.08] ring-1 ring-inset ring-white/15 text-[12px] whitespace-nowrap">{premium}</li>
        </ul>

        <Link to="/user/vas/auto-secure" className="group shrink-0 self-start md:self-auto h-9 px-4 rounded-full bg-white text-[#0B3B2E] text-[12.5px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#ECFDF5] transition-colors">
          {active ? 'Manage' : 'Activate'} <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>

      <button type="button" onClick={() => { setHidden(true); try { sessionStorage.setItem('qp_ins_ad_closed', '1'); } catch { /* ignore */ } }}
        aria-label="Hide" className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center text-white/60 hover:text-white transition-colors">
        <X className="w-3.5 h-3.5" />
      </button>
    </motion.section>
  );
}
