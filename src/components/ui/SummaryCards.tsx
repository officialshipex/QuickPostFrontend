import type React from 'react';

/* Desktop summary cards (md+), shared by list pages (COD, Users, …): equal-width white cards across the row,
   label · figure · one-line caption on the left and a large icon tile on the right, so every card reads full.
   Colours are Tailwind classes so the build-time dark theme maps them. Phones keep each page's own Summary. */
export const SUMMARY_TONE = {
  brand:   'bg-[#F0FDF4] text-[#00A86B]',
  success: 'bg-[#ECFDF5] text-[#059669]',
  warning: 'bg-[#FFFBEB] text-[#D97706]',
  neutral: 'bg-[#F1F5F9] text-[#475569]',
} as const;

/** "tint" style: soft colour fill (no outline), 2px accent line on top, white icon tile. */
const TINT = {
  brand:   { card: 'bg-[#F3FBF7]', line: 'bg-[#00A86B]', tile: 'text-[#00A86B]' },
  success: { card: 'bg-[#F0FBF6]', line: 'bg-[#059669]', tile: 'text-[#059669]' },
  warning: { card: 'bg-[#FFFAEB]', line: 'bg-[#D97706]', tile: 'text-[#D97706]' },
  neutral: { card: 'bg-[#F8FAFC]', line: 'bg-[#94A3B8]', tile: 'text-[#475569]' },
} as const;

export interface SummaryCardItem {
  label: string;
  value: string;
  caption: string;
  icon: React.ElementType;
  tone: keyof typeof SUMMARY_TONE;
}

/** variant "outline" (default): white card with a light border. "tint": soft colour fill, accent line, white icon tile. */
export function SummaryCards({ items, loading = false, variant = 'outline' }: { items: SummaryCardItem[]; loading?: boolean; variant?: 'outline' | 'tint' }) {
  const tint = variant === 'tint';
  return (
    <div className="hidden md:flex flex-wrap gap-3 p-4 border-b border-[#E2E8F0]" aria-busy={loading}>
      {items.map(it => (
        <div key={it.label} className={`relative overflow-hidden flex-1 basis-0 min-w-[220px] flex items-center justify-between gap-4 rounded-xl px-5 py-4 ${tint ? TINT[it.tone].card : 'border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]'}`}>
          {tint && <span aria-hidden className={`absolute inset-x-0 top-0 h-[2px] ${TINT[it.tone].line}`} />}
          <div className="min-w-0">
            <div className="text-[12.5px] font-medium text-[#64748B] truncate">{it.label}</div>
            {loading ? (
              <>
                <div className={`mt-2 h-[22px] w-24 rounded-md animate-pulse ${tint ? 'bg-white/80' : 'bg-[#EEF2F6]'}`} />
                <div className={`mt-2 h-3 w-28 rounded animate-pulse ${tint ? 'bg-white/60' : 'bg-[#F1F5F9]'}`} />
              </>
            ) : (
              <>
                <div className="mt-1.5 text-[22px] font-bold tracking-[-0.02em] text-[#0F172A] tabular-nums leading-none whitespace-nowrap">{it.value}</div>
                <div className={`mt-1.5 text-[11.5px] truncate ${tint ? 'text-[#64748B]' : 'text-[#94A3B8]'}`}>{it.caption}</div>
              </>
            )}
          </div>
          <span aria-hidden className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${tint ? `bg-white shadow-[0_1px_3px_rgba(16,24,40,0.08)] ${TINT[it.tone].tile}` : SUMMARY_TONE[it.tone]}`}>
            <it.icon className="w-6 h-6" strokeWidth={1.8} />
          </span>
        </div>
      ))}
    </div>
  );
}
