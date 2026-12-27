import { fmtN } from '../../utils/metricFormat';

/* Compact metric card shared by admin list pages (Seller Feedback, Callback Requests): tinted icon tile,
   label, number, one short line and an optional right slot (e.g. a CircularProgress ring). With onClick it is a
   filter button with an active state. */

export function MetricCard({
  icon: Icon, tile, label, value, sub, right, loading, onClick, active, activeCls,
}: {
  icon: React.ElementType; tile: string; label: string; value: number; sub?: string; right?: React.ReactNode;
  loading: boolean; onClick?: () => void; active?: boolean; activeCls?: string;
}) {
  const cls = `group flex flex-col min-w-0 w-full text-left rounded-xl border bg-white px-4 xl:px-5 py-4 justify-center min-h-[96px]
    shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-[border-color,box-shadow,background-color] duration-200
    ${onClick ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B]/40' : ''}
    ${active ? activeCls : `border-[#E2E8F0] ${onClick ? 'hover:border-[#CBD5E1] hover:shadow-[0_4px_14px_-6px_rgba(15,23,42,0.14)]' : ''}`}`;
  const body = (
    <>
      <div className="flex items-center gap-3">
        <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tile}`}>
          <Icon className="w-5 h-5" strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium text-[#64748B] leading-[18px] truncate" title={label}>{label}</div>
          {loading
            ? <div className="mt-1.5 h-7 w-20 rounded-md bg-[#F1F5F9] animate-pulse" />
            : <div className="mt-0.5 text-[26px] leading-8 font-bold tracking-[-0.5px] text-[#0F172A] tabular-nums">{fmtN(value)}</div>}
          {sub && !loading && <div className="text-[11.5px] text-[#94A3B8] leading-4 truncate" title={sub}>{sub}</div>}
        </div>
        {right && <div className="shrink-0">{right}</div>}
      </div>
    </>
  );
  return onClick
    ? <button type="button" onClick={onClick} aria-pressed={active} className={cls}>{body}</button>
    : <div className={cls}>{body}</div>;
}

