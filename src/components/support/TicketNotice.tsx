import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, CalendarClock, Truck, X } from 'lucide-react';

/* Inline notice for the Create Ticket form: icon, short title, one-line explanation, dismiss. Turns the server's
   long rule messages (pickup / delivery not delayed yet) into something a seller can read at a glance. */

export type NoticeKind = 'pickup' | 'delivery' | 'error';

const META: Record<NoticeKind, { icon: typeof Truck; title: string; tone: string; iconTone: string }> = {
  pickup: { icon: CalendarClock, title: 'Pickup is not delayed yet', tone: 'bg-amber-50 border-amber-200', iconTone: 'bg-amber-100 text-amber-700' },
  delivery: { icon: Truck, title: 'Delivery is not delayed yet', tone: 'bg-sky-50 border-sky-200', iconTone: 'bg-sky-100 text-sky-700' },
  error: { icon: AlertCircle, title: 'Couldn’t create the ticket', tone: 'bg-red-50 border-red-200', iconTone: 'bg-red-100 text-red-600' },
};

const SHORT: Record<Exclude<NoticeKind, 'error'>, string> = {
  pickup: 'You can raise a ticket after the expected pickup date has passed.',
  delivery: 'You can raise a ticket after the expected delivery date has passed.',
};

/** The notice for a server refusal, from its reason code (backend services/ticketRules.js): only "not late yet"
 *  refusals get the pickup / delivery card — guessing from the wording mislabelled other messages
 *  ("not picked up yet, choose Delay in Pickup", "not delivered yet"). Anything else is a plain error. */
export function noticeKindFromCode(code?: string | null): NoticeKind {
  if (code === 'PICKUP_NOT_DUE') return 'pickup';
  if (code === 'DELIVERY_NOT_DUE') return 'delivery';
  return 'error';
}

/** Dates the server sends with a "not late yet" refusal (one entry per AWB). */
export interface NoticeWhen { awb?: string; expectedOn?: string; raiseFrom?: string }

function WhenLine({ when, label }: { when?: NoticeWhen[]; label: string }) {
  const w = (when || []).filter((x) => x?.expectedOn);
  if (!w.length) return null;
  return (
    <div className="mt-2 space-y-1">
      {w.map((x, i) => (
        <p key={i} className="text-[12.5px] text-[#334155] leading-snug">
          {w.length > 1 && x.awb && <span className="font-medium text-[#0F172A]">{x.awb}: </span>}
          {label} <span className="font-semibold text-[#0F172A]">{x.expectedOn}</span>
          {x.raiseFrom && <> · raise a ticket from <span className="font-semibold text-[#0F172A]">{x.raiseFrom}</span></>}
        </p>
      ))}
    </div>
  );
}

/* Flat, marketplace-style alert: tinted surface, one plain line icon, title + one line, dismiss. No halos or glow. */
const TONE: Record<NoticeKind, { box: string; icon: string }> = {
  pickup: { box: 'bg-[#FFFBEB] border-[#FDE68A]', icon: 'text-[#B45309]' },
  delivery: { box: 'bg-[#EFF6FF] border-[#BFDBFE]', icon: 'text-[#1D4ED8]' },
  error: { box: 'bg-[#FEF2F2] border-[#FECACA]', icon: 'text-[#B91C1C]' },
};

/* Pickup rider: a QuickPost rider on a scooter with a parcel box, riding toward the seller on a road drawn in
   perspective (rotateX) — wheels turn, the road scrolls, the rider bobs, a soft ground shadow follows. */
function PickupRider() {
  const reduce = useReducedMotion();
  const spin = reduce ? undefined : { rotate: 360 };
  const spinT = { duration: 0.5, repeat: Infinity, ease: 'linear' as const };
  return (
    <div aria-hidden className="relative w-[168px] h-[104px] shrink-0 [perspective:420px]">
      {/* road plane in perspective */}
      <div className="absolute left-0 right-0 bottom-0 h-[46px] origin-bottom [transform:rotateX(58deg)] rounded-[6px] bg-[#E2E8F0] overflow-hidden">
        <motion.div className="absolute left-0 right-[-40px] top-1/2 -translate-y-1/2 h-[4px] bg-[repeating-linear-gradient(90deg,#FFFFFF_0_18px,transparent_18px_34px)]"
          animate={reduce ? undefined : { x: [0, -34] }} transition={{ duration: 0.45, repeat: Infinity, ease: 'linear' }} />
      </div>
      {/* ground shadow */}
      <motion.span className="absolute left-[38px] bottom-[14px] w-[92px] h-[10px] rounded-full bg-[#0F172A]/20 blur-[3px]"
        animate={reduce ? undefined : { scaleX: [1, 0.94, 1] }} transition={{ duration: 0.6, repeat: Infinity }} />
      {/* rider + scooter */}
      <motion.svg viewBox="0 0 120 84" className="absolute left-[28px] bottom-[16px] w-[112px] h-[78px] overflow-visible"
        animate={reduce ? undefined : { y: [0, -1.5, 0], rotate: [0, -0.6, 0] }} transition={{ duration: 0.6, repeat: Infinity, ease: 'easeInOut' }}>
        {/* speed lines */}
        {!reduce && [0, 1, 2].map(i => (
          <motion.line key={i} x1={-2} x2={14} y1={34 + i * 9} y2={34 + i * 9} stroke="#94A3B8" strokeWidth="1.6" strokeLinecap="round"
            animate={{ x: [6, -10], opacity: [0, 0.9, 0] }} transition={{ duration: 0.7, delay: i * 0.18, repeat: Infinity }} />
        ))}
        {/* parcel box on the rear rack */}
        <rect x="14" y="26" width="26" height="22" rx="3" fill="#00A86B" />
        <rect x="14" y="26" width="26" height="6" rx="2" fill="#0F6B38" />
        <path d="M27 26 V48" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="2" />
        {/* scooter body */}
        <path d="M18 56 H62 Q70 56 74 48 L80 34 H88 L84 50 Q82 58 74 60 H22 Z" fill="#0F172A" />
        <path d="M78 34 L86 18" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
        <path d="M82 18 H94" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
        <circle cx="96" cy="30" r="2.6" fill="#FDE68A" />
        {/* rider */}
        <path d="M44 54 L52 40 L64 40 L70 52" fill="none" stroke="#1E293B" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M50 42 Q52 24 62 20 Q70 18 74 26 L80 24" fill="none" stroke="#00A86B" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="66" cy="11" r="7.5" fill="#0F6B38" />
        <path d="M60 11 A7.5 7.5 0 0 1 73.5 9 L73.5 12 H60 Z" fill="#00A86B" />
        <rect x="67" y="9.5" width="7" height="3.2" rx="1.2" fill="#BAE6FD" />
        {/* wheels */}
        <g><circle cx="26" cy="64" r="11" fill="#111827" /><circle cx="26" cy="64" r="5" fill="#CBD5E1" />
          <motion.g style={{ transformOrigin: '26px 64px' }} animate={spin} transition={spinT}>
            <path d="M21 64 H31 M26 59 V69" stroke="#475569" strokeWidth="1.6" strokeLinecap="round" />
          </motion.g></g>
        <g><circle cx="84" cy="64" r="11" fill="#111827" /><circle cx="84" cy="64" r="5" fill="#CBD5E1" />
          <motion.g style={{ transformOrigin: '84px 64px' }} animate={spin} transition={spinT}>
            <path d="M79 64 H89 M84 59 V69" stroke="#475569" strokeWidth="1.6" strokeLinecap="round" />
          </motion.g></g>
      </motion.svg>
    </div>
  );
}

function PickupNotice({ awb, when, onClose }: { awb?: string; when?: NoticeWhen[]; onClose: () => void }) {
  return (
    <motion.div role="status" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}
      className="relative w-full overflow-hidden rounded-2xl border border-[#E2E8F0] bg-gradient-to-b sm:bg-gradient-to-r from-[#F0FDF4] via-white to-white">
      <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-4 px-4 pt-3 pb-4 sm:pl-3 sm:pr-12 sm:py-3 text-center sm:text-left">
        <PickupRider />
        <div className="min-w-0 max-w-[340px] sm:max-w-none">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#047857]">Pickup on the way</p>
          <p className="mt-1 text-[16px] sm:text-[15px] font-semibold text-[#0F172A] leading-snug">Your pickup is not delayed yet</p>
          <p className="mt-1 text-[12.5px] sm:text-[13px] text-[#475569] leading-relaxed sm:leading-snug">The courier will reach you by the expected pickup date. If it is missed, you can raise a ticket after that date.</p>
          <WhenLine when={when} label="Expected pickup" />
          {awb && <p className="mt-2 sm:mt-1.5 inline-flex sm:inline items-center h-6 sm:h-auto px-2.5 sm:px-0 rounded-full sm:rounded-none bg-[#F1F5F9] sm:bg-transparent text-[12px] text-[#64748B]">AWB <span className="ml-1 font-medium text-[#0F172A]">{awb}</span></p>}
        </div>
      </div>
      <button type="button" onClick={onClose} aria-label="Dismiss"
        className="absolute right-2.5 top-2.5 w-8 h-8 rounded-full flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors">
        <X className="w-4 h-4" />
      </button>
    </motion.div>
  );
}

/* Delivery scene (front view, different from the side-view pickup rider): a road vanishing to the horizon with the
   customer's home and a bouncing location pin at the end. Lane marks stream toward the viewer, the QuickPost van
   rolls forward with headlights on and gentle suspension bounce. */
function DeliveryRoute() {
  const reduce = useReducedMotion();
  return (
    <div aria-hidden className="relative w-[168px] h-[110px] shrink-0 overflow-hidden rounded-xl bg-gradient-to-b from-[#EFF6FF] to-[#F8FAFC]">
      {/* horizon hills */}
      <span className="absolute left-[-10px] right-[-10px] top-[34px] h-[22px] rounded-[50%] bg-[#DCFCE7]" />
      {/* home + pin at the vanishing point */}
      <svg viewBox="0 0 40 34" className="absolute left-1/2 top-[14px] -translate-x-1/2 w-[30px] h-[26px]">
        <path d="M6 18 L20 7 L34 18 V31 H6 Z" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.2" />
        <path d="M3 19 L20 5 L37 19" fill="none" stroke="#2563EB" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="16" y="22" width="8" height="9" rx="1" fill="#2563EB" />
      </svg>
      <motion.div className="absolute left-1/2 top-[-2px] -translate-x-1/2"
        animate={reduce ? undefined : { y: [0, -4, 0] }} transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}>
        <svg viewBox="0 0 20 26" className="w-[14px] h-[18px]">
          <path d="M10 25 C10 25 2 15.5 2 9.5 A8 8 0 0 1 18 9.5 C18 15.5 10 25 10 25 Z" fill="#E11D48" />
          <circle cx="10" cy="9.5" r="3" fill="#FFFFFF" />
        </svg>
      </motion.div>
      {!reduce && (
        <motion.span className="absolute left-1/2 top-[38px] -translate-x-1/2 w-3 h-1 rounded-full bg-[#E11D48]/40"
          animate={{ scale: [0.6, 1.8], opacity: [0.7, 0] }} transition={{ duration: 1.1, repeat: Infinity }} />
      )}
      {/* road in perspective: a trapezoid narrowing to the horizon */}
      <div className="absolute inset-x-0 bottom-0 top-[44px] [clip-path:polygon(44%_0,56%_0,100%_100%,0_100%)] bg-[#475569]">
        {/* centre lane marks streaming toward the viewer */}
        {[0, 1, 2, 3].map(i => (
          <motion.span key={i} className="absolute left-1/2 -translate-x-1/2 w-[3px] rounded-full bg-[#F8FAFC]"
            style={{ height: 10 }}
            initial={{ top: '0%', scaleY: 0.3, opacity: 0 }}
            animate={reduce ? { top: `${20 + i * 22}%`, opacity: 1, scaleY: 0.6 + i * 0.2 } : { top: ['0%', '100%'], scaleY: [0.3, 1.6], opacity: [0, 1, 1] }}
            transition={reduce ? undefined : { duration: 1.4, delay: i * 0.35, repeat: Infinity, ease: 'easeIn' }} />
        ))}
      </div>
      {/* van, front view */}
      <motion.svg viewBox="0 0 80 62" className="absolute left-1/2 bottom-[4px] -translate-x-1/2 w-[74px] h-[57px] overflow-visible"
        animate={reduce ? undefined : { y: [0, -1.2, 0, -0.6, 0], scale: [1, 1.015, 1] }} transition={{ duration: 0.8, repeat: Infinity, ease: 'easeInOut' }}>
        {/* headlight beams */}
        {!reduce && (
          <motion.path d="M18 44 L2 62 H30 Z M62 44 L50 62 H78 Z" fill="#FDE68A"
            animate={{ opacity: [0.25, 0.45, 0.25] }} transition={{ duration: 1.6, repeat: Infinity }} />
        )}
        <ellipse cx="40" cy="58" rx="30" ry="3.5" fill="#0F172A" opacity="0.25" />
        {/* body */}
        <rect x="10" y="10" width="60" height="42" rx="7" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.4" />
        <rect x="10" y="10" width="60" height="9" rx="4" fill="#00A86B" />
        {/* windscreen */}
        <path d="M16 22 H64 L60 34 H20 Z" fill="#BFDBFE" />
        <path d="M22 23 L30 23 L26 33 H22 Z" fill="#FFFFFF" opacity="0.5" />
        {/* grille, lights, plate */}
        <rect x="30" y="38" width="20" height="6" rx="2" fill="#334155" />
        <circle cx="18" cy="42" r="4" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.2" />
        <circle cx="62" cy="42" r="4" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.2" />
        <rect x="33" y="46" width="14" height="4" rx="1" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="0.8" />
        {/* wheels (front view) */}
        <rect x="12" y="50" width="10" height="8" rx="2" fill="#111827" />
        <rect x="58" y="50" width="10" height="8" rx="2" fill="#111827" />
        {/* mirrors */}
        <rect x="4" y="24" width="6" height="5" rx="1.5" fill="#00A86B" />
        <rect x="70" y="24" width="6" height="5" rx="1.5" fill="#00A86B" />
      </motion.svg>
    </div>
  );
}

function DeliveryNotice({ awb, when, onClose }: { awb?: string; when?: NoticeWhen[]; onClose: () => void }) {
  return (
    <motion.div role="status" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}
      className="relative w-full overflow-hidden rounded-2xl border border-[#E2E8F0] bg-gradient-to-b sm:bg-gradient-to-r from-[#EFF6FF] via-white to-white">
      <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 px-4 pt-3 pb-4 sm:pl-3 sm:pr-12 sm:py-3 text-center sm:text-left">
        <DeliveryRoute />
        <div className="min-w-0 max-w-[340px] sm:max-w-none">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#1D4ED8]">Out on the road</p>
          <p className="mt-1 text-[16px] sm:text-[15px] font-semibold text-[#0F172A] leading-snug">Your delivery is not delayed yet</p>
          <p className="mt-1 text-[12.5px] sm:text-[13px] text-[#475569] leading-relaxed sm:leading-snug">The shipment is within its expected delivery date. If it isn’t delivered by then, you can raise a ticket after that date.</p>
          <WhenLine when={when} label="Expected delivery" />
          {awb && <p className="mt-2 sm:mt-1.5 inline-flex sm:inline items-center h-6 sm:h-auto px-2.5 sm:px-0 rounded-full sm:rounded-none bg-[#F1F5F9] sm:bg-transparent text-[12px] text-[#64748B]">AWB <span className="ml-1 font-medium text-[#0F172A]">{awb}</span></p>}
        </div>
      </div>
      <button type="button" onClick={onClose} aria-label="Dismiss"
        className="absolute right-2.5 top-2.5 w-8 h-8 rounded-full flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors">
        <X className="w-4 h-4" />
      </button>
    </motion.div>
  );
}

export function TicketNotice({ kind, message, awb, when, onClose }: { kind: NoticeKind; message?: string; awb?: string; when?: NoticeWhen[]; onClose: () => void }) {
  if (kind === 'pickup') return <AnimatePresence><PickupNotice awb={awb} when={when} onClose={onClose} /></AnimatePresence>;
  if (kind === 'delivery') return <AnimatePresence><DeliveryNotice awb={awb} when={when} onClose={onClose} /></AnimatePresence>;
  const meta = META[kind];
  const tone = TONE[kind];
  const text = kind === 'error' ? message : SHORT[kind];
  return (
    <AnimatePresence>
      <motion.div role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
        className={`relative w-full flex items-start gap-3 rounded-xl border px-4 py-3 pr-11 ${tone.box}`}>
        <meta.icon className={`w-5 h-5 mt-px shrink-0 ${tone.icon}`} strokeWidth={1.9} />
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-[#0F172A] leading-5">
            {meta.title}
            {awb && <span className="ml-2 text-[12.5px] font-normal text-[#64748B]">AWB {awb}</span>}
          </p>
          {text && <p className="mt-0.5 text-[13px] text-[#334155] leading-5">{text}</p>}
        </div>
        <button type="button" onClick={onClose} aria-label="Dismiss"
          className="absolute right-2.5 top-2.5 w-7 h-7 rounded-md flex items-center justify-center text-[#64748B] hover:bg-black/5 hover:text-[#0F172A] transition-colors">
          <X className="w-4 h-4" />
        </button>
      </motion.div>
    </AnimatePresence>
  );
}
