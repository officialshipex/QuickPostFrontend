import { motion, type MotionValue, useTransform } from 'framer-motion';

/* Side-view QuickPost delivery truck (box body + cab). Wheels turn with the distance travelled (`x`, px),
   so they roll in step with the truck and stop when it stops. */

const WHEEL_R = 12; // rendered radius in px at the default size

export function DeliveryTruck({ x, className = 'w-[220px] h-[100px]' }: { x: MotionValue<number>; className?: string }) {
  const spin = useTransform(x, v => (v / WHEEL_R) * (180 / Math.PI));
  const wheel = (cx: number) => (
    <g key={cx}>
      <circle cx={cx} cy="98" r="13" fill="#111827" />
      <circle cx={cx} cy="98" r="7.5" fill="#CBD5E1" />
      <motion.g style={{ rotate: spin, transformBox: 'fill-box', transformOrigin: 'center' }}>
        <circle cx={cx} cy="98" r="7.5" fill="none" />
        <path d={`M${cx - 6} 98 H${cx + 6} M${cx} 92 V104`} stroke="#64748B" strokeWidth="1.6" strokeLinecap="round" />
        <path d={`M${cx - 4.2} 93.8 L${cx + 4.2} 102.2 M${cx + 4.2} 93.8 L${cx - 4.2} 102.2`} stroke="#94A3B8" strokeWidth="1" strokeLinecap="round" />
      </motion.g>
      <circle cx={cx} cy="98" r="2.4" fill="#475569" />
    </g>
  );
  return (
    <svg viewBox="0 0 250 116" className={`${className} overflow-visible`} aria-hidden>
      <ellipse cx="124" cy="112" rx="120" ry="4" fill="#0F172A" opacity="0.12" />
      {/* box body */}
      <rect x="4" y="12" width="160" height="74" rx="5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.4" />
      {Array.from({ length: 9 }).map((_, i) => <line key={i} x1={20 + i * 16} y1="16" x2={20 + i * 16} y2="82" stroke="#EEF2F6" strokeWidth="2" />)}
      <rect x="4" y="60" width="160" height="11" fill="#00A86B" />
      <text x="84" y="45" textAnchor="middle" fontSize="18" fontWeight="800" fill="#0F172A" fontFamily="Inter, system-ui, sans-serif">Quick<tspan fill="#00A86B">Post</tspan></text>
      {/* cab */}
      <path d="M168 34 h38 a8 8 0 0 1 6.6 3.5 l20 29 a8 8 0 0 1 1.4 4.5 V90 H168 Z" fill="#00A86B" />
      <path d="M176 40 h24 a3 3 0 0 1 2.5 1.3 l13 19 a1.5 1.5 0 0 1 -1.2 2.4 H176 Z" fill="#E0F2FE" />
      <path d="M178 41 l7 0 l-5 20 h-2 Z" fill="#FFFFFF" opacity="0.5" />
      <rect x="228" y="78" width="6" height="6" rx="1.5" fill="#FDE68A" />
      <rect x="168" y="64" width="3" height="26" fill="#0F172A" opacity="0.15" />
      <rect x="2" y="74" width="4" height="9" rx="1.5" fill="#DC2626" />
      {/* chassis + exhaust */}
      <rect x="2" y="86" width="234" height="7" rx="3" fill="#334155" />
      <rect x="-6" y="88" width="10" height="3.5" rx="1.5" fill="#475569" />
      <rect x="232" y="80" width="8" height="12" rx="2.5" fill="#475569" />
      {[32, 62, 136, 208].map(wheel)}
    </svg>
  );
}
