import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, animate, motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, ArrowDownRight, ArrowRight, ArrowUpRight, ChevronDown, Lightbulb, RefreshCcw, X } from 'lucide-react';
import { buildRows, summarize, type NdrMetric, type NdrReason, type NdrRow } from './ndrReasons';

/* NDR Reasons card — two columns: ranked bar rows (62%) + detail panel for the selected reason (38%).
   Colours are Tailwind classes so the build-time dark theme maps them (inline colours are not mapped). */

const fmtINR = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`;
const fmtN = (v: number) => Math.round(v).toLocaleString('en-IN');
const fmtPct = (v: number | null, d = 1) => (v == null ? '—' : `${v.toFixed(d)}%`);

/** One suggested next step per standard reason (guidance copy, not data). */
const NEXT_STEP: Record<string, string> = {
  CUSTOMER_UNAVAILABLE: 'Call or WhatsApp the buyer to confirm a delivery slot, then request a re-attempt.',
  CUSTOMER_REFUSED: 'Confirm the order with the buyer before re-attempting; cancel early to save the RTO charge.',
  ADDRESS_ISSUE: 'Collect a corrected address and landmark from the buyer and update it on the re-attempt.',
  PHONE_UNREACHABLE: 'Ask the buyer for an alternate number by SMS or email, then re-attempt.',
  FUTURE_DELIVERY: 'Schedule the re-attempt for the date the buyer asked for.',
  COD_NOT_READY: 'Offer the buyer a prepaid payment link, or re-attempt when they have cash ready.',
  ODA: 'Switch to a courier that serves this pincode, or ask the buyer to collect from the nearest hub.',
  PREMISES_CLOSED: 'Re-attempt during business hours or ask for a delivery time when the premises are open.',
};
const nextStepFor = (code: string) => NEXT_STEP[code] || 'Contact the buyer, confirm the details and request a re-attempt.';

/** Number that tweens between values (respects reduced motion). */
function Tween({ value, format }: { value: number; format: (v: number) => string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (reduce) { setShown(value); return; }
    const c = animate(shown, value, { duration: 0.4, ease: 'easeOut', onUpdate: setShown });
    return () => c.stop();
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{format(shown)}</>;
}

/** Smooth area sparkline (Catmull-Rom → Bézier), sized by its container. */
function Sparkline({ points }: { points: number[] }) {
  const W = 300, H = 64, P = 3;
  if (points.length < 2) return null;
  const max = Math.max(...points, 1), min = Math.min(...points, 0);
  const xy = points.map((v, i) => [P + (i / (points.length - 1)) * (W - 2 * P), H - P - ((v - min) / (max - min || 1)) * (H - 2 * P)] as const);
  let d = `M${xy[0][0]},${xy[0][1]}`;
  for (let i = 0; i < xy.length - 1; i++) {
    const [x0, y0] = xy[i - 1] || xy[i], [x1, y1] = xy[i], [x2, y2] = xy[i + 1], [x3, y3] = xy[i + 2] || xy[i + 1];
    d += ` C${x1 + (x2 - x0) / 6},${y1 + (y2 - y0) / 6} ${x2 - (x3 - x1) / 6},${y2 - (y3 - y1) / 6} ${x2},${y2}`;
  }
  const area = `${d} L${xy[xy.length - 1][0]},${H} L${xy[0][0]},${H} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-16 text-[#00A86B]" aria-hidden>
      <defs>
        <linearGradient id="ndr-spark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" /><stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <motion.path key={d} d={area} fill="url(#ndr-spark)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }} />
      <motion.path key={`l${d}`} d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, ease: 'easeOut' }} />
    </svg>
  );
}

function Change({ v }: { v: number | null }) {
  if (v == null) return <span className="text-[#94A3B8]">—</span>;
  const up = v > 0; // more NDRs is worse
  return (
    <span className={`inline-flex items-center justify-end gap-0.5 tabular-nums ${up ? 'text-red-600' : v < 0 ? 'text-[#047857]' : 'text-[#64748B]'}`}>
      {up ? <ArrowUpRight className="w-3 h-3" /> : v < 0 ? <ArrowDownRight className="w-3 h-3" /> : null}{Math.abs(v).toFixed(0)}%
    </span>
  );
}

/* ── one 40px row ─────────────────────────────────────────────── */
function Row({ row, rank, max, metric, active, hovering, dim, onPick, onHover, firstLoad, reduce, othersOpen }: {
  row: NdrRow; rank: number | null; max: number; metric: NdrMetric; active: boolean; hovering: boolean; dim: boolean;
  onPick: () => void; onHover: (on: boolean) => void; firstLoad: boolean; reduce: boolean; othersOpen?: boolean;
}) {
  const value = metric === 'count' ? row.count : row.codValue;
  const width = max > 0 ? Math.max(1.5, (value / max) * 100) : 0;
  const strong = active || hovering;
  const barCls = row.isOthers ? 'bg-[#CBD5E1]' : strong ? 'bg-gradient-to-r from-[#34D399] to-[#00A86B]' : 'bg-[#BBF7D0]';
  return (
    <div role="listitem" className="relative">
      <button type="button" onClick={onPick} onMouseEnter={() => onHover(true)} onMouseLeave={() => onHover(false)} onFocus={() => onHover(true)} onBlur={() => onHover(false)}
        aria-pressed={row.isOthers ? undefined : active} aria-expanded={row.isOthers ? othersOpen : undefined}
        aria-label={`${row.label}: ${fmtN(row.count)} NDRs, ${row.share.toFixed(1)}% of total`}
        className={`w-full h-10 grid grid-cols-[20px_minmax(0,1fr)_56px] sm:grid-cols-[22px_200px_minmax(0,1fr)_64px_52px_52px] items-center gap-2 sm:gap-3 px-2 rounded-lg text-left transition-[background-color,opacity] duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B] ${active ? 'bg-[#F0FDF4]' : hovering ? 'bg-[#F8FAFC]' : ''} ${dim ? 'opacity-45' : ''}`}>
        <span className="text-[12px] font-semibold text-[#94A3B8] tabular-nums text-center">{rank ?? <ChevronDown className={`w-3.5 h-3.5 mx-auto transition-transform ${othersOpen ? 'rotate-180' : ''}`} />}</span>
        <span className={`truncate text-[13px] ${active ? 'font-semibold text-[#0F172A]' : 'text-[#334155]'}`} title={row.label}>{row.label}</span>
        {/* bar: no track, rounded right end */}
        <span className="hidden sm:block relative h-[18px]">
          <motion.span className={`absolute left-0 top-0 h-full rounded-r-[6px] ${barCls}`}
            initial={reduce ? false : { width: firstLoad ? 0 : `${width}%` }} animate={{ width: `${width}%` }}
            transition={reduce ? { duration: 0 } : { duration: 0.45, ease: 'easeOut', delay: firstLoad ? rank ? rank * 0.04 : 0.28 : 0 }} />
        </span>
        <span className="text-right text-[13px] font-semibold text-[#0F172A] tabular-nums"><Tween value={value} format={metric === 'count' ? fmtN : fmtINR} /></span>
        <span className="hidden sm:block text-right text-[12px] text-[#64748B] tabular-nums">{row.share.toFixed(1)}%</span>
        <span className="hidden sm:block text-right text-[12px]"><Change v={row.change} /></span>
      </button>
      {/* phones: bar under the label */}
      <span className="sm:hidden block mx-2 -mt-1.5 mb-1.5 h-[6px] relative">
        <motion.span className={`absolute left-0 top-0 h-full rounded-r-[6px] ${barCls}`} initial={reduce ? false : { width: 0 }} animate={{ width: `${width}%` }} transition={{ duration: reduce ? 0 : 0.45 }} />
      </span>
      <AnimatePresence>
        {hovering && (
          <motion.div role="tooltip" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}
            className="hidden md:block pointer-events-none absolute z-30 left-[240px] bottom-full mb-1 w-[220px] rounded-xl bg-[#0F172A] text-white shadow-xl px-3 py-2.5 text-[12px]">
            <div className="font-semibold mb-1.5 leading-snug">{row.label}</div>
            {[['NDRs', fmtN(row.count)], ['Share', `${row.share.toFixed(1)}%`], ['COD at risk', fmtINR(row.codValue)], ['Recovery', fmtPct(row.recovery, 0)], ['RTO', fmtN(row.rtoCount)]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3"><span className="text-white/60">{k}</span><span className="tabular-nums">{v}</span></div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── detail panel ─────────────────────────────────────────────── */
function Detail({ row, metric, viewHref }: { row: NdrRow; metric: NdrMetric; viewHref: string }) {
  const trend = (row.dailyTrend || []).map(p => p.count);
  const couriers = row.topCouriers || [];
  return (
    <motion.div key={row.reasonCode} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3 }} className="flex flex-col h-full">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-[#94A3B8]">Selected reason</div>
      <h4 className="mt-1 text-[15px] font-semibold text-[#0F172A] leading-snug">{row.label}</h4>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-[30px] font-bold tracking-[-0.02em] text-[#0F172A] tabular-nums leading-none"><Tween value={metric === 'count' ? row.count : row.codValue} format={metric === 'count' ? fmtN : fmtINR} /></span>
        <span className="text-[12px] text-[#64748B]">{metric === 'count' ? 'NDRs' : 'COD at risk'} · {row.share.toFixed(1)}%</span>
      </div>

      <div className="mt-2">
        {trend.length > 1 ? <Sparkline points={trend} /> : <div className="h-16 flex items-center text-[12px] text-[#94A3B8]">Daily trend not available yet</div>}
      </div>

      <div className="mt-2 grid grid-cols-3 gap-2">
        {[
          ['Recovery', fmtPct(row.recovery, 0)],
          ['RTO', fmtN(row.rtoCount)],
          ['COD at risk', fmtINR(row.codValue)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-[#F8FAFC] border border-[#EEF2F6] px-2.5 py-2 min-w-0">
            <div className="text-[11px] text-[#64748B] truncate">{k}</div>
            <div className="mt-0.5 text-[13px] font-semibold text-[#0F172A] tabular-nums truncate">{v}</div>
          </div>
        ))}
      </div>

      <div className="mt-3">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-[#94A3B8]">Top couriers</div>
        {couriers.length ? (
          <ul className="mt-1.5 space-y-1">
            {couriers.slice(0, 3).map(c => (
              <li key={c.name} className="flex items-center justify-between text-[12.5px]"><span className="text-[#334155] truncate">{c.name}</span><span className="font-semibold text-[#0F172A] tabular-nums">{fmtN(c.count)}</span></li>
            ))}
          </ul>
        ) : <p className="mt-1.5 text-[12px] text-[#94A3B8]">Courier split not available yet</p>}
      </div>

      {!row.isOthers && (
        <p className="mt-3 flex gap-2 rounded-lg bg-[#F0FDF4] border border-[#DCFCE7] px-3 py-2 text-[12px] text-[#065F46] leading-snug">
          <Lightbulb className="w-4 h-4 shrink-0 mt-px" />{nextStepFor(row.reasonCode)}
        </p>
      )}

      <Link to={viewHref} className="mt-auto pt-3">
        <span className="w-full h-10 rounded-lg bg-[#00A86B] hover:bg-[#00965F] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors">
          View these shipments <ArrowRight className="w-4 h-4" />
        </span>
      </Link>
    </motion.div>
  );
}

export function NdrReasonsChart({ reasons, loading, refreshing, error, isSample, onRetry, selected, onSelect, viewHref }: {
  reasons: NdrReason[] | null; loading: boolean; refreshing: boolean; error: string; isSample: boolean; onRetry: () => void;
  selected: string | null; onSelect: (code: string | null) => void; viewHref: (code: string) => string;
}) {
  const reduce = useReducedMotion() ?? false;
  const [metric, setMetric] = useState<NdrMetric>('count');
  const [othersOpen, setOthersOpen] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [drawn, setDrawn] = useState(false);
  const { rows, totalCount } = useMemo(() => buildRows(reasons, metric), [reasons, metric]);
  const flat = rows.flatMap(r => (r.isOthers ? [r, ...(othersOpen ? r.children || [] : [])] : [r]));
  const all = rows.flatMap(r => (r.isOthers ? [r, ...(r.children || [])] : [r]));
  const max = all.reduce((m, r) => Math.max(m, metric === 'count' ? r.count : r.codValue), 0);
  const top = rows.find(r => !r.isOthers) || null;
  const activeCode = selected && all.some(r => r.reasonCode === selected) ? selected : top?.reasonCode ?? null; // top reason by default
  const active = all.find(r => r.reasonCode === activeCode) || null;
  const explicit = !!selected && active?.reasonCode === selected;
  const sentence = summarize(rows, totalCount);
  useEffect(() => { if (!drawn && rows.length && !loading) { const t = setTimeout(() => setDrawn(true), 800); return () => clearTimeout(t); } }, [drawn, rows.length, loading]);
  const firstLoad = !drawn;
  let rank = 0;

  return (
    <section aria-labelledby="ndr-reasons-title" className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm overflow-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-[62fr_38fr] lg:min-h-[380px]">
        {/* ── left: chart ── */}
        <div className="p-4 sm:p-5 min-w-0 flex flex-col">
          <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 id="ndr-reasons-title" className="text-[15px] font-semibold text-[#0F172A]">NDR Reasons</h3>
                {isSample && <span className="h-5 px-2 rounded-full bg-amber-50 border border-amber-200 text-[10.5px] font-bold text-amber-700 inline-flex items-center" title="Backend not connected yet">Sample data</span>}
                {refreshing && <RefreshCcw className="w-3.5 h-3.5 text-[#94A3B8] animate-spin" aria-label="Refreshing" />}
              </div>
              {!loading && !error && <p className="mt-0.5 text-[12.5px] text-[#64748B]" aria-live="polite">{sentence}</p>}
            </div>
            <div role="radiogroup" aria-label="Measure" className="inline-flex self-start p-0.5 rounded-full bg-[#F1F5F9] shrink-0">
              {([['count', 'Count'], ['codValue', 'COD value at risk']] as const).map(([k, l]) => (
                <button key={k} type="button" role="radio" aria-checked={metric === k} onClick={() => setMetric(k)}
                  className={`h-8 px-3.5 rounded-full text-[12px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B] ${metric === k ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#64748B] hover:text-[#0F172A]'}`}>{l}</button>
              ))}
            </div>
          </header>

          {explicit && active && (
            <div className="mt-3">
              <button type="button" onClick={() => onSelect(null)} aria-label={`Remove reason filter: ${active.label}`}
                className="inline-flex items-center gap-1.5 h-7 pl-3 pr-2 rounded-full bg-[#F0FDF4] border border-[#BBF7D0] text-[12px] font-semibold text-[#047857] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B]">
                {active.label}<X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="mt-3 flex-1 min-h-0">
            {loading ? (
              <div className="space-y-[22px] pt-2" aria-busy="true" aria-label="Loading NDR reasons">
                {[88, 66, 50, 38, 28, 20, 12].map((w, i) => (
                  <div key={i} className="grid grid-cols-[22px_120px_minmax(0,1fr)] sm:grid-cols-[22px_200px_minmax(0,1fr)] items-center gap-3">
                    <span className="h-3 w-3 rounded bg-[#EEF2F6]" /><span className="h-3 rounded bg-[#EEF2F6]" style={{ width: `${60 + (i % 3) * 15}%` }} />
                    <span className="h-[18px] rounded-r-[6px] bg-[#EEF2F6] animate-pulse" style={{ width: `${w}%` }} />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div role="alert" className="py-10 flex flex-col items-center text-center">
                <AlertCircle className="w-6 h-6 text-red-500" />
                <p className="mt-2 text-[13px] font-medium text-[#0F172A]">{error}</p>
                <button type="button" onClick={onRetry} className="mt-3 h-9 px-4 rounded-full border border-[#E2E8F0] text-[12.5px] font-semibold text-[#334155] hover:border-[#00A86B] hover:text-[#00A86B]">Retry</button>
              </div>
            ) : rows.length === 0 ? (
              <p className="py-14 text-center text-[13px] text-[#64748B]">No NDRs in this period</p>
            ) : (
              <div className={`transition-opacity duration-300 ${refreshing ? 'opacity-60' : ''}`}>
                <p className="sr-only">{sentence} Rows are sorted from most to fewest. Select a reason to see its details.</p>
                <div className="hidden sm:grid grid-cols-[22px_200px_minmax(0,1fr)_64px_52px_52px] gap-3 px-2 pb-1 text-[10.5px] font-semibold uppercase tracking-wide text-[#94A3B8]">
                  <span>#</span><span>Reason</span><span /><span className="text-right">{metric === 'count' ? 'NDRs' : 'COD'}</span><span className="text-right">Share</span><span className="text-right">vs prev</span>
                </div>
                <div role="list" aria-label="NDR reasons" className="max-h-[300px] overflow-y-auto overflow-x-hidden pr-0.5">
                  {flat.map(r => {
                    const isChild = !r.isOthers && !rows.includes(r);
                    const rk = r.isOthers ? null : isChild ? null : ++rank;
                    return (
                      <div key={r.reasonCode} className={isChild ? 'pl-5' : ''}>
                        <Row row={r} rank={rk} max={max} metric={metric} reduce={reduce} firstLoad={firstLoad}
                          active={r.reasonCode === activeCode} hovering={hover === r.reasonCode} dim={!!hover && hover !== r.reasonCode}
                          othersOpen={othersOpen}
                          onHover={on => setHover(on ? r.reasonCode : null)}
                          onPick={() => (r.isOthers ? setOthersOpen(o => !o) : onSelect(selected === r.reasonCode ? null : r.reasonCode))} />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── right: detail ── */}
        <aside aria-label="Reason details" className="border-t lg:border-t-0 lg:border-l border-[#EEF2F6] bg-[#FCFDFD] p-4 sm:p-5 min-w-0">
          {loading ? (
            <div className="space-y-3" aria-hidden>
              <span className="block h-3 w-24 rounded bg-[#EEF2F6]" /><span className="block h-4 w-44 rounded bg-[#EEF2F6]" /><span className="block h-8 w-24 rounded bg-[#EEF2F6]" />
              <span className="block h-16 w-full rounded bg-[#F1F5F9]" /><div className="grid grid-cols-3 gap-2">{[0, 1, 2].map(i => <span key={i} className="h-12 rounded-lg bg-[#F1F5F9]" />)}</div>
            </div>
          ) : active && !error ? (
            <AnimatePresence mode="wait"><Detail row={active} metric={metric} viewHref={viewHref(active.reasonCode)} /></AnimatePresence>
          ) : (
            <p className="text-[12.5px] text-[#94A3B8]">Select a reason to see its details.</p>
          )}
        </aside>
      </div>
    </section>
  );
}
