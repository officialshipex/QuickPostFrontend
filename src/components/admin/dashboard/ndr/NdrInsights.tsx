import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { dayTotal, fmtDay, reasonSlices, type NdrDay, type NdrInsightsData, type PaymentMode, type ReasonCode } from './ndrInsightsData';

/* NDR tab: Daily NDR Insights table (left) + Top NDR Reasons donut (right); stacks below 1024px. */

const CARD = 'bg-white rounded-xl border border-[#E2E8F0] shadow-sm';
const PAGE = 10;
const Badge = () => <span className="h-5 px-2 rounded-full bg-amber-50 border border-amber-200 text-[10.5px] font-bold text-amber-700 inline-flex items-center" title="Development only — backend not connected">Sample data</span>;

/* ── Daily NDR Insights ───────────────────────────────────────── */
type SortKey = 'date' | 'shipments' | 'open' | 'delivered' | 'rto' | 'total';
const COLS: { key: SortKey; label: string }[] = [
  { key: 'date', label: 'Date' }, { key: 'shipments', label: 'Total Shipment' }, { key: 'open', label: 'Open NDR' },
  { key: 'delivered', label: 'Delivered after NDR' }, { key: 'rto', label: 'RTO after NDR' }, { key: 'total', label: 'Total NDR' },
];

function DailyTable({ days, loading, error, onRetry, isSample }: { days: NdrDay[]; loading: boolean; error: string; onRetry: () => void; isSample: boolean }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'date', dir: -1 });
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [days, sort]);
  const val = (d: NdrDay, k: SortKey) => (k === 'date' ? d.date : k === 'total' ? dayTotal(d) : Number(d[k]) || 0);
  const sorted = useMemo(() => [...days].sort((a, b) => {
    const x = val(a, sort.key), y = val(b, sort.key);
    return (typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number)) * sort.dir;
  }), [days, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE));
  const rows = sorted.slice(page * PAGE, page * PAGE + PAGE);
  const toggle = (k: SortKey) => setSort(s => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : -1 }));

  return (
    <section className={`${CARD} p-5 flex flex-col min-h-[332px]`} aria-labelledby="ndr-daily-title">
      <div className="flex items-center gap-2">
        <h3 id="ndr-daily-title" className="text-[15px] font-semibold text-[#0F172A]">Daily NDR Insights</h3>
        {isSample && <Badge />}
      </div>
      <div className="mt-4 overflow-x-auto -mx-5 px-5 flex-1">
        <table className="w-full min-w-[560px] text-[13px]">
          <thead>
            <tr className="border-b border-[#E2E8F0] text-[12.5px] text-[#64748B]">
              {COLS.map((c, i) => {
                const on = sort.key === c.key;
                const Icon = !on ? ArrowUpDown : sort.dir === 1 ? ArrowUp : ArrowDown;
                return (
                  <th key={c.key} className={`py-2.5 font-semibold ${i === 0 ? 'text-left' : 'text-center'}`} aria-sort={on ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                    <button type="button" onClick={() => toggle(c.key)} className={`inline-flex items-center gap-1 whitespace-nowrap hover:text-[#0F172A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B] rounded ${on ? 'text-[#0F172A]' : ''}`}>
                      {c.label}<Icon className={`w-3 h-3 ${on ? 'text-[#00A86B]' : 'text-[#CBD5E1]'}`} />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading ? Array.from({ length: 4 }).map((_, r) => (
              <tr key={r} className="border-b border-[#F1F5F9]">{COLS.map((c, i) => <td key={c.key} className="py-3"><span className={`block h-3.5 rounded bg-[#EEF2F6] animate-pulse ${i === 0 ? 'w-14' : 'w-8 mx-auto'}`} /></td>)}</tr>
            )) : error ? null : rows.map(d => (
              <tr key={d.date} className="border-b border-[#F1F5F9] last:border-0 hover:bg-[#FAFBFC] transition-colors">
                <td className="py-3 text-left font-medium text-[#0F172A] whitespace-nowrap">{fmtDay(d.date)}</td>
                <td className="py-3 text-center tabular-nums text-[#334155]">{(Number(d.shipments) || 0).toLocaleString('en-IN')}</td>
                <td className="py-3 text-center tabular-nums text-[#334155]">{d.open}</td>
                <td className="py-3 text-center tabular-nums text-[#334155]">{d.delivered}</td>
                <td className="py-3 text-center tabular-nums text-[#334155]">{d.rto}</td>
                <td className="py-3 text-center tabular-nums font-semibold text-[#0F172A]">{dayTotal(d)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && error && (
          <div role="alert" className="py-10 flex flex-col items-center text-center">
            <AlertCircle className="w-6 h-6 text-red-500" />
            <p className="mt-2 text-[13px] text-[#0F172A]">{error}</p>
            <button type="button" onClick={onRetry} className="mt-3 h-9 px-4 rounded-full border border-[#E2E8F0] text-[12.5px] font-semibold text-[#334155] hover:border-[#00A86B] hover:text-[#00A86B]">Retry</button>
          </div>
        )}
        {!loading && !error && days.length === 0 && <p className="py-12 text-center text-[13px] text-[#94A3B8]">No NDRs in this period</p>}
      </div>
      {!loading && !error && pages > 1 && (
        <div className="mt-3 pt-3 border-t border-[#F1F5F9] flex items-center justify-between text-[12px] text-[#64748B]">
          <span className="tabular-nums">{page * PAGE + 1}–{Math.min(sorted.length, page * PAGE + PAGE)} of {sorted.length} days</span>
          <div className="flex items-center gap-1">
            <button type="button" disabled={page === 0} onClick={() => setPage(p => p - 1)} aria-label="Previous page" className="w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center disabled:opacity-40 hover:border-[#00A86B]"><ChevronLeft className="w-4 h-4" /></button>
            <span className="px-2 tabular-nums">{page + 1} / {pages}</span>
            <button type="button" disabled={page >= pages - 1} onClick={() => setPage(p => p + 1)} aria-label="Next page" className="w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center disabled:opacity-40 hover:border-[#00A86B]"><ChevronRight className="w-4 h-4" /></button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ── Top NDR Reasons ──────────────────────────────────────────── */
function ReasonsDonut({ data, loading, error, onRetry, isSample, onReasonClick }: {
  data: NdrInsightsData | null; loading: boolean; error: string; onRetry: () => void; isSample: boolean;
  onReasonClick?: (code: ReasonCode, payment: PaymentMode) => void;
}) {
  const [payment, setPayment] = useState<PaymentMode>('all');
  const [hi, setHi] = useState<number | null>(null);
  const { total, rows } = reasonSlices(data?.reasons?.[payment]);
  const slices = rows.filter(r => r.value > 0);
  const RAD = Math.PI / 180;
  const label = ({ cx, cy, midAngle, outerRadius, index }: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const d = slices[index]; if (!d || d.share < 3) return null;
    const cos = Math.cos(-midAngle * RAD), sin = Math.sin(-midAngle * RAD);
    const sx = cx + (outerRadius + 3) * cos, sy = cy + (outerRadius + 3) * sin, mx = cx + (outerRadius + 11) * cos, my = cy + (outerRadius + 11) * sin;
    const ex = mx + (cos >= 0 ? 8 : -8);
    return (
      <g>
        <path d={`M${sx},${sy}L${mx},${my}L${ex},${my}`} stroke={d.color} strokeWidth={1.5} fill="none" />
        <text x={ex + (cos >= 0 ? 3 : -3)} y={my} dy={4} textAnchor={cos >= 0 ? 'start' : 'end'} fontSize={11} className="fill-[#475569]">{d.share.toFixed(0)}%</text>
      </g>
    );
  };
  const click = (code: ReasonCode) => onReasonClick?.(code, payment);

  return (
    <section className={`${CARD} p-5 min-h-[332px] flex flex-col`} aria-labelledby="ndr-reasons-title">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h3 id="ndr-reasons-title" className="text-[15px] font-semibold text-[#0F172A]">Top NDR Reasons</h3>
          {isSample && <Badge />}
        </div>
        <div className="relative">
          <select value={payment} onChange={e => setPayment(e.target.value as PaymentMode)} aria-label="Payment mode"
            className="appearance-none h-9 pl-3.5 pr-9 rounded-full border border-[#E2E8F0] bg-white text-[12.5px] font-medium text-[#334155] focus:outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10 cursor-pointer">
            <option value="all">All</option><option value="cod">COD</option><option value="prepaid">Prepaid</option>
          </select>
          <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8] pointer-events-none" />
        </div>
      </div>

      {error && !loading ? (
        <div role="alert" className="flex-1 flex flex-col items-center justify-center text-center">
          <AlertCircle className="w-6 h-6 text-red-500" />
          <p className="mt-2 text-[13px] text-[#0F172A]">{error}</p>
          <button type="button" onClick={onRetry} className="mt-3 h-9 px-4 rounded-full border border-[#E2E8F0] text-[12.5px] font-semibold text-[#334155] hover:border-[#00A86B] hover:text-[#00A86B]">Retry</button>
        </div>
      ) : (
        <div className="flex-1 mt-1 flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-8">
          <div className="relative w-[280px] h-[280px] max-w-full shrink-0">
            {loading ? (
              <div className="absolute inset-[32px] rounded-full border-[28px] border-[#EEF2F6] animate-pulse" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={total > 0 ? slices : [{ value: 1, color: '#EEF2F6' }]} dataKey="value" innerRadius={80} outerRadius={108}
                    paddingAngle={total > 0 && slices.length > 1 ? 1.5 : 0} stroke="none" startAngle={90} endAngle={-270}
                    label={total > 0 ? label : false} labelLine={false} onMouseLeave={() => setHi(null)}
                    onClick={(_: unknown, i: number) => total > 0 && click(slices[i].code)}>
                    {(total > 0 ? slices : [{ color: '#EEF2F6' }]).map((d, i) => (
                      <Cell key={i} fill={d.color} cursor={total > 0 ? 'pointer' : 'default'} onMouseEnter={() => total > 0 && setHi(i)}
                        style={{ outline: 'none', opacity: hi == null || hi === i ? 1 : 0.45, transition: 'opacity 200ms' }} />
                    ))}
                  </Pie>
                  {total > 0 && <Tooltip formatter={(v: any, _n: any, it: any) => [`${v} (${it.payload.share.toFixed(1)}%)`, it.payload.label]} contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />}
                </PieChart>
              </ResponsiveContainer>
            )}
            {!loading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-[28px] font-bold text-[#0F172A] tabular-nums leading-none">{hi != null ? slices[hi].value : total}</span>
                <span className="mt-1 text-[11px] text-[#94A3B8] text-center max-w-[100px] leading-tight">{hi != null ? slices[hi].label : total > 0 ? 'Total NDRs' : 'No NDRs yet'}</span>
              </div>
            )}
          </div>
          <ul className="w-full sm:w-auto sm:min-w-[260px] space-y-0.5" aria-label="NDR reasons">
            {rows.map(r => {
              const idx = slices.findIndex(s => s.code === r.code);
              return (
                <li key={r.code}>
                  <button type="button" onClick={() => r.value > 0 && click(r.code)} disabled={r.value === 0 || loading}
                    onMouseEnter={() => idx >= 0 && setHi(idx)} onMouseLeave={() => setHi(null)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[13.5px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B] ${r.value > 0 ? 'hover:bg-[#F8FAFC] text-[#334155]' : 'text-[#94A3B8] cursor-default'}`}
                    aria-label={`${r.label}: ${r.value} NDRs${r.value > 0 ? ', filter the NDR list' : ''}`}>
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: r.color }} />
                    <span className="flex-1 min-w-0">{r.label}</span>
                    {total > 0 && <span className="ml-3 text-[12.5px] font-semibold text-[#0F172A] tabular-nums">{r.value}</span>}
                    {total > 0 && <span className="w-10 text-right text-[11.5px] text-[#94A3B8] tabular-nums">{r.share.toFixed(0)}%</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

export function NdrInsights({ data, loading, error, onRetry, isSample, onReasonClick }: {
  data: NdrInsightsData | null; loading: boolean; error: string; onRetry: () => void; isSample: boolean;
  onReasonClick?: (code: ReasonCode, payment: PaymentMode) => void;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4">
      <DailyTable days={data?.daily || []} loading={loading} error={error} onRetry={onRetry} isSample={isSample} />
      <ReasonsDonut data={data} loading={loading} error={error} onRetry={onRetry} isSample={isSample} onReasonClick={onReasonClick} />
    </div>
  );
}
