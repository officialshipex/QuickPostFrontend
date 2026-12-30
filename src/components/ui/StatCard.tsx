import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { useReducedMotion } from 'framer-motion';

/** Counts up to `target` once, the first time a real value arrives (never on later re-renders or refetches).
    Skipped when the user prefers reduced motion. */
function useCountUp(target: number, ready: boolean, duration = 700) {
  const reduce = useReducedMotion();
  const done = useRef(false);
  const [anim, setAnim] = useState<number | null>(null);
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    if (reduce || target <= 0) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / duration);
      setAnim(k < 1 ? Math.round(target * (1 - Math.pow(1 - k, 3))) : null);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ready, reduce, duration]);
  return anim ?? target;
}

export type StatTone = 'success' | 'warning' | 'neutral';
const TONE: Record<StatTone, { icon: string; activeCard: string; ring: string }> = {
  success: { icon: 'bg-[#ECFDF5] text-[#059669]', activeCard: 'border-[#6EE7B7] bg-[#F7FDFA]', ring: 'focus-visible:ring-[#059669]/40' },
  warning: { icon: 'bg-[#FFFBEB] text-[#D97706]', activeCard: 'border-[#FCD34D] bg-[#FFFDF5]', ring: 'focus-visible:ring-[#D97706]/40' },
  neutral: { icon: 'bg-[#F1F5F9] text-[#475569]', activeCard: 'border-[#CBD5E1] bg-[#FAFBFC]', ring: 'focus-visible:ring-[#64748B]/40' },
};

/** Enterprise stat card: icon tile · divider · label over a large figure · a right-hand slot (ring, action…).
    Clickable (button) with hover elevation, an "active" state and a keyboard focus ring; skeleton while loading,
    sized like the real content so nothing shifts. */
export function StatCard({
  icon: Icon, label, value, tone, right, active = false, loading = false, onClick, ariaLabel,
}: {
  icon: React.ElementType;
  label: string;
  value: number | null | undefined;
  tone: StatTone;
  right?: React.ReactNode;
  active?: boolean;
  loading?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}) {
  const known = typeof value === 'number' && Number.isFinite(value);
  const shown = useCountUp(known ? (value as number) : 0, !loading && known);
  const t = TONE[tone];
  const interactive = !!onClick;
  const cls = `group min-w-0 w-full text-left flex items-center gap-3 xl:gap-4 h-[100px] xl:h-[104px] px-4 xl:px-6 rounded-xl border bg-white
    shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-[border-color,box-shadow,background-color] duration-200 ease-out
    ${interactive ? `cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${t.ring}` : ''}
    ${active ? t.activeCard : `border-[#E2E8F0] ${interactive ? 'hover:border-[#CBD5E1] hover:shadow-[0_4px_14px_-6px_rgba(15,23,42,0.14)]' : ''}`}`;
  const body = (
    <>
      <span aria-hidden className={`w-11 h-11 xl:w-12 xl:h-12 rounded-xl flex items-center justify-center shrink-0 ${t.icon}`}>
        <Icon className="w-[22px] h-[22px] xl:w-6 xl:h-6" strokeWidth={1.8} />
      </span>
      <span aria-hidden className="self-stretch my-6 w-px bg-[#EEF2F6] shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] xl:text-[14px] font-medium text-[#64748B] truncate">{label}</span>
        {loading ? (
          <span className="mt-1.5 block h-7 w-24 rounded-md bg-[#EEF2F6] animate-pulse" />
        ) : (
          <span className="mt-1 block text-[24px] xl:text-[28px] font-bold leading-[1.15] tracking-[-0.5px] text-[#0F172A] tabular-nums whitespace-nowrap">
            {known ? shown.toLocaleString('en-IN') : '—'}
          </span>
        )}
      </span>
      {right && <span className="shrink-0 flex items-center justify-end">{right}</span>}
    </>
  );
  if (!interactive) return <div className={cls} aria-label={ariaLabel}>{body}</div>;
  return <button type="button" onClick={onClick} aria-pressed={active} aria-label={ariaLabel} className={cls}>{body}</button>;
}
