import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, ArrowRight, Info } from 'lucide-react';
import { outcomeSummary, outcomeTree, paymentRates, paymentSummary, type BranchKey, type Mode, type NdrOutcomeData, type OutcomeKey } from './ndrOutcomeData';

/* NDR tab: "NDR Outcome" flow (left) + "COD vs Prepaid NDR %" grouped bars (right); stacked below 1024px.
   Colours are Tailwind classes so the build-time dark theme maps them. */

const CARD = 'bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5 flex flex-col min-h-[360px]';
const pct = (v: number | null, d = 1) => (v == null ? '—' : `${v.toFixed(d)}%`);
const f = (v: number) => v.toLocaleString('en-IN');
const Badge = () => <span className="h-5 px-2 rounded-full bg-amber-50 border border-amber-200 text-[10.5px] font-bold text-amber-700 inline-flex items-center" title="Development only — backend not connected">Sample data</span>;

const OUT: Record<OutcomeKey, { label: string; dot: string; bar: string; text: string }> = {
  delivered: { label: 'Delivered', dot: 'bg-[#00A86B]', bar: 'bg-[#00A86B]', text: 'text-[#047857]' },
  rto: { label: 'RTO', dot: 'bg-[#E8365D]', bar: 'bg-[#E8365D]', text: 'text-[#BE123C]' },
  open: { label: 'Open', dot: 'bg-[#F59E0B]', bar: 'bg-[#F59E0B]', text: 'text-[#B45309]' },
};

function State({ loading, error, onRetry, empty, children }: { loading: boolean; error: string; onRetry: () => void; empty: boolean; children: React.ReactNode }) {
  if (loading) return (
    <div className="flex-1 mt-4 space-y-3" aria-busy="true" aria-label="Loading">
      {[0, 1, 2].map(i => <div key={i} className="h-14 rounded-xl bg-[#F1F5F9] animate-pulse" />)}
    </div>
  );
  if (error) return (
    <div role="alert" className="flex-1 flex flex-col items-center justify-center text-center">
      <AlertCircle className="w-6 h-6 text-red-500" />
      <p className="mt-2 text-[13px] text-[#0F172A]">{error}</p>
      <button type="button" onClick={onRetry} className="mt-3 h-9 px-4 rounded-full border border-[#E2E8F0] text-[12.5px] font-semibold text-[#334155] hover:border-[#00A86B] hover:text-[#00A86B]">Retry</button>
    </div>
  );
  if (empty) return <div className="flex-1 flex items-center justify-center text-[13px] text-[#94A3B8]">No data in this period</div>;
  return <>{children}</>;
}

/* ── Chart 1: NDR Outcome ─────────────────────────────────────── */
function OutcomeFlow({ data, loading, error, onRetry, isSample, onPick }: {
  data: NdrOutcomeData | null; loading: boolean; error: string; onRetry: () => void; isSample: boolean;
  onPick: (branch: BranchKey | null, outcome: OutcomeKey | null) => void;
}) {
  const reduce = useReducedMotion();
  const { total, branches } = outcomeTree(data?.outcome);
  const summary = outcomeSummary(branches);
  const tr = { duration: reduce ? 0 : 0.4, ease: 'easeOut' as const };
  return (
    <section className={CARD} aria-labelledby="ndr-outcome-title">
      <div className="flex items-center gap-2">
        <h3 id="ndr-outcome-title" className="text-[15px] font-semibold text-[#0F172A]">NDR Outcome</h3>
        {isSample && <Badge />}
      </div>
      <State loading={loading} error={error} onRetry={onRetry} empty={!loading && !error && total === 0}>
        {summary && <p className="mt-2 inline-flex self-start items-center gap-1.5 rounded-lg bg-[#F0FDF4] border border-[#DCFCE7] px-2.5 py-1 text-[12.5px] font-medium text-[#065F46]">{summary}</p>}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-[132px_minmax(0,1fr)] gap-3 items-stretch">
          {/* Total */}
          <button type="button" onClick={() => onPick(null, null)} aria-label={`Total NDR ${f(total)}: show all NDRs`}
            className="rounded-xl border border-[#D1FAE5] bg-[#F6FBF8] px-4 py-3 text-left sm:flex sm:flex-col sm:justify-center hover:border-[#00A86B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B] transition-colors">
            <span className="text-[12px] font-medium text-[#047857]">Total NDR</span>
            <span className="block text-[28px] font-bold text-[#0F172A] tabular-nums leading-tight tracking-[-0.02em]">{f(total)}</span>
            <span className="text-[11px] text-[#94A3B8]">shipments, once each</span>
          </button>
          {/* Branches */}
          <div className="space-y-3">
            {branches.map(b => (
              <div key={b.key} className="rounded-xl border border-[#EEF2F6] bg-white p-3 hover:border-[#E2E8F0] transition-colors">
                <button type="button" onClick={() => onPick(b.key, null)} aria-label={`${b.label}: ${f(b.count)}, ${pct(b.pctOfTotal, 0)} of total NDR`}
                  className="w-full flex items-center justify-between gap-2 rounded-lg -m-1 p-1 hover:bg-[#F8FAFC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B]">
                  <span className="flex items-center gap-2 min-w-0">
                    <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] hidden sm:block" />
                    <span className={`w-2.5 h-2.5 rounded-full ${b.key === 'noAction' ? 'bg-[#94A3B8]' : 'bg-[#00A86B]'}`} />
                    <span className="text-[13px] font-semibold text-[#0F172A]">{b.label}</span>
                  </span>
                  <span className="text-[13px] tabular-nums"><b className="text-[#0F172A]">{f(b.count)}</b> <span className="text-[#64748B]">· {pct(b.pctOfTotal, 0)} of total</span></span>
                </button>
                {/* stacked split */}
                <div className="mt-2.5 flex h-3 rounded-full overflow-hidden bg-[#F1F5F9] gap-[2px]" aria-hidden>
                  {b.outcomes.filter(o => o.count > 0).map(o => (
                    <motion.span key={o.key} className={`h-full ${OUT[o.key].bar}`} initial={{ width: 0 }} animate={{ width: `${o.pctOfBranch ?? 0}%` }} transition={tr} />
                  ))}
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {b.outcomes.map(o => (
                    <button key={o.key} type="button" onClick={() => onPick(b.key, o.key)}
                      aria-label={`${b.label}, ${OUT[o.key].label}: ${f(o.count)}, ${pct(o.pctOfBranch, 0)} of ${b.label}`}
                      className="text-left rounded-lg px-2.5 py-2 bg-[#F8FAFC] hover:bg-[#F1F5F9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B] transition-colors">
                      <span className="flex items-center gap-1.5 text-[11.5px] text-[#64748B]"><span className={`w-2 h-2 rounded-full ${OUT[o.key].dot}`} />{OUT[o.key].label}</span>
                      <span className="block mt-0.5 text-[17px] font-bold text-[#0F172A] tabular-nums leading-tight">{f(o.count)}</span>
                      <span className={`text-[11px] tabular-nums ${OUT[o.key].text}`}>{pct(o.pctOfBranch, 0)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <p className="mt-3 flex gap-1.5 text-[11.5px] text-[#94A3B8] leading-snug">
          <Info className="w-3.5 h-3.5 shrink-0 mt-px" />
          Branch % is of Total NDR; outcome % is of its branch. Recovery = Delivered ÷ (Delivered + RTO). A higher recovery with action doesn’t prove the action caused the delivery.
        </p>
      </State>
    </section>
  );
}

/* ── Chart 2: COD vs Prepaid NDR % ────────────────────────────── */
function PaymentBars({ data, loading, error, onRetry, isSample, onPick }: {
  data: NdrOutcomeData | null; loading: boolean; error: string; onRetry: () => void; isSample: boolean; onPick: (mode: Mode) => void;
}) {
  const reduce = useReducedMotion();
  const rates = paymentRates(data?.paymentNdr);
  const summary = paymentSummary(rates);
  const max = Math.max(...rates.flatMap(r => [r.current ?? 0, r.previous ?? 0]), 1);
  const scale = Math.max(10, Math.ceil((max * 1.15) / 5) * 5); // headroom for labels
  const empty = rates.every(r => r.cur.attempted === 0 && r.prev.attempted === 0);
  const tr = { duration: reduce ? 0 : 0.4, ease: 'easeOut' as const };

  return (
    <section className={CARD} aria-labelledby="ndr-pay-title">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 id="ndr-pay-title" className="text-[15px] font-semibold text-[#0F172A]">COD vs Prepaid NDR %</h3>
          {isSample && <Badge />}
        </div>
        <div className="flex items-center gap-3 text-[11.5px] text-[#64748B]">
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#CBD5E1]" />Previous</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#00A86B]" />Current</span>
        </div>
      </div>
      <State loading={loading} error={error} onRetry={onRetry} empty={!loading && !error && empty}>
        {summary && <p className="mt-0.5 text-[12.5px] text-[#475569]">{summary}</p>}
        <div className="mt-4 flex-1 grid grid-cols-2 gap-4 sm:gap-8 items-end min-h-[220px]">
          {rates.map(r => (
            <div key={r.mode} className="flex flex-col h-full">
              <div className="flex-1 flex items-end justify-center gap-3 border-b border-[#E2E8F0] pb-0">
                {([['previous', r.previous, r.prev, 'bg-[#CBD5E1]'], ['current', r.current, r.cur, 'bg-gradient-to-t from-[#00A86B] to-[#34D399]']] as const).map(([k, v, c, cls]) => (
                  <button key={k} type="button" onClick={() => onPick(r.mode)}
                    title={`${r.label} ${k}: ${pct(v)} — ${f(c.ndr)} NDR of ${f(c.attempted)} attempted`}
                    aria-label={`${r.label} ${k} period: ${pct(v)}, ${f(c.ndr)} NDR of ${f(c.attempted)} attempted. Filter NDR list by ${r.label}.`}
                    className="group relative w-10 sm:w-14 h-full flex flex-col justify-end focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B] rounded-t-md">
                    <span className={`mb-1 text-center text-[12px] font-bold tabular-nums ${k === 'current' ? 'text-[#047857]' : 'text-[#64748B]'}`}>{pct(v)}</span>
                    {v != null && (
                      <motion.span className={`block w-full rounded-t-md ${cls} group-hover:opacity-80`} initial={{ height: 0 }} animate={{ height: `${(v / scale) * 100}%` }} transition={tr} />
                    )}
                  </button>
                ))}
              </div>
              <div className="mt-2 text-center">
                <div className="text-[13px] font-semibold text-[#0F172A] flex items-center justify-center gap-1.5">
                  {r.label}{r.lowData && <span className="h-5 px-1.5 rounded-full bg-[#F1F5F9] text-[10.5px] font-semibold text-[#64748B] inline-flex items-center" title={`Fewer than 30 attempted shipments`}>Low data</span>}
                </div>
                <div className="text-[11.5px] tabular-nums">
                  {r.deltaPts == null ? <span className="text-[#94A3B8]">— vs previous</span>
                    : <span className={r.deltaPts > 0.05 ? 'text-red-600' : r.deltaPts < -0.05 ? 'text-[#047857]' : 'text-[#64748B]'}>
                        {r.deltaPts > 0 ? '+' : ''}{r.deltaPts.toFixed(1)} pts vs previous
                      </span>}
                </div>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11.5px] text-[#94A3B8] leading-snug">NDR % = shipments with at least one NDR ÷ shipments with at least one delivery attempt. Higher is worse.</p>
      </State>
    </section>
  );
}

export function NdrOutcomeCharts({ data, loading, error, onRetry, isSample, onPickOutcome, onPickMode }: {
  data: NdrOutcomeData | null; loading: boolean; error: string; onRetry: () => void; isSample: boolean;
  onPickOutcome: (branch: BranchKey | null, outcome: OutcomeKey | null) => void; onPickMode: (mode: Mode) => void;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <OutcomeFlow data={data} loading={loading} error={error} onRetry={onRetry} isSample={isSample} onPick={onPickOutcome} />
      <PaymentBars data={data} loading={loading} error={error} onRetry={onRetry} isSample={isSample} onPick={onPickMode} />
    </div>
  );
}
