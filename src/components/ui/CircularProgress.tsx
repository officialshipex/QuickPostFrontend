import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

/** Native SVG progress ring: starts at 12 o'clock, rounded caps, % centred. Colours are Tailwind stroke classes so the
    build-time dark theme can map them. Animates once from 0 on mount (skipped when the user prefers reduced motion). */
export function CircularProgress({
  value, size = 56, stroke = 5, progressClass, trackClass, label,
}: {
  /** 0–100; null/undefined/NaN render an empty ring with "—" */
  value: number | null | undefined;
  size?: number;
  stroke?: number;
  progressClass: string;
  trackClass: string;
  /** accessible name, e.g. "Verified KYC share" */
  label: string;
}) {
  const valid = typeof value === 'number' && Number.isFinite(value);
  const pct = valid ? Math.max(0, Math.min(100, value as number)) : 0;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? pct : 0);
  // first paint at 0, then move to the value (and follow later changes) with a CSS transition
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(pct));
    return () => cancelAnimationFrame(id);
  }, [pct]);

  const text = valid ? `${pct >= 99.95 || pct === 0 ? pct.toFixed(0) : pct.toFixed(1)}%` : '—';
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}
      role="img" aria-label={valid ? `${label}: ${text}` : `${label}: not available`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className={trackClass} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round"
          className={progressClass}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - shown / 100)}
          style={{ transition: reduce ? 'none' : 'stroke-dashoffset 800ms cubic-bezier(0.22, 1, 0.36, 1)', opacity: shown > 0 ? 1 : 0 }} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[12px] font-semibold text-[#1E293B] tabular-nums">{text}</span>
    </div>
  );
}
