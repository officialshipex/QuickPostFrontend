/** Count badge for list-page tabs (Orders, NDR, Weight Discrepancy), desktop only.
    Full en-IN number (no lakh/crore shortening), tabular figures, a quiet neutral badge for other tabs and a soft
    brand tint for the active one. While the count loads it shows a same-sized placeholder so the tab never jumps. */
export function TabCountPill({ value, active }: { value?: number; active: boolean }) {
  const base = 'hidden md:inline-flex ml-2 h-5 min-w-[22px] px-[7px] items-center justify-center rounded-full shrink-0';
  if (value === undefined) {
    return <span aria-hidden className={`${base} w-8 bg-[#E2E8F0] animate-pulse`} />;
  }
  const label = value.toLocaleString('en-IN');
  return (
    <span
      title={`${label} shipment${value === 1 ? '' : 's'}`}
      aria-label={`${label} shipment${value === 1 ? '' : 's'}`}
      className={`${base} text-[11px] font-semibold leading-none tabular-nums tracking-[-0.1px] transition-colors duration-150
        ${active
          ? 'bg-[#00A86B] text-white'
          : value > 0
            ? 'bg-white text-[#475569] ring-1 ring-inset ring-[#E2E8F0] group-hover:text-[#0F172A] group-hover:ring-[#CBD5E1]'
            : 'bg-transparent text-[#94A3B8] ring-1 ring-inset ring-[#E2E8F0]'}`}
    >
      {label}
    </span>
  );
}
