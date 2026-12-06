/** Shipment count inside a tab (desktop only). Solid brand green on the active tab, quiet grey otherwise;
    tabular figures so the width doesn't jitter, compact above 1 lakh, a shimmer while the first count loads. */
export function TabCountPill({ value, active }: { value?: number; active: boolean }) {
  if (value === undefined) {
    return <span aria-hidden className="hidden md:inline-block ml-2 h-[18px] w-7 rounded-full bg-[#E2E8F0] animate-pulse" />;
  }
  const label = value >= 100000
    ? new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
    : value.toLocaleString('en-IN');
  return (
    <span
      title={`${value.toLocaleString('en-IN')} shipment${value === 1 ? '' : 's'}`}
      className={`hidden md:inline-flex ml-2 h-[18px] min-w-[22px] px-[7px] items-center justify-center rounded-full
        text-[11px] font-bold leading-none tabular-nums no-underline transition-colors
        ${active
          ? 'bg-[#00A86B] text-white shadow-[0_1px_2px_rgba(0,168,107,0.35)]'
          : value > 0
            ? 'bg-white text-[#334155] ring-1 ring-[#E2E8F0] group-hover:ring-[#CBD5E1]'
            : 'bg-[#F1F5F9] text-[#94A3B8]'}`}
    >
      {label}
    </span>
  );
}
