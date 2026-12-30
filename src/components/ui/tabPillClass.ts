/** Shared tab-pill classes for list pages (Orders, NDR, Weight Discrepancy).
    Phones keep the original green underlined text; md+ becomes a segmented control:
    the active tab is a raised white segment, the rest are quiet text on the grey track. */
export const TAB_TRACK_MD = 'md:bg-[#F1F5F9] md:ring-1 md:ring-inset md:ring-[#E9EEF3]';

export function tabPillCls(active: boolean): string {
  const base = 'group relative px-4 py-2 text-[14px] md:text-[13px] font-semibold whitespace-nowrap rounded-full cursor-pointer inline-flex items-center transition-[color,background-color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B]/40';
  return active
    ? `${base} text-[#00A86B] underline underline-offset-4 decoration-2 md:no-underline md:text-[#0F172A] md:bg-white md:shadow-[0_1px_2px_rgba(16,24,40,0.06),0_3px_10px_-3px_rgba(16,24,40,0.10)]`
    : `${base} text-[#64748B] hover:text-[#0F172A] md:font-medium md:hover:bg-white/60`;
}
