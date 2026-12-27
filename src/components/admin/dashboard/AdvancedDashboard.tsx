import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Truck, ArrowDownRight, ArrowUpRight, Check, ChevronDown, Clock, PackageOpen } from 'lucide-react';
import { Sk } from './DashboardSkeleton';
import { currentMonth, last7Range, monthOptions, monthRange, todayRange, useOverviewRange, yesterdayRange } from '../../../hooks/useOverviewRange';

/* Advanced dashboard — compact, month-scoped view.
   Every number comes from /dashboard/getDashboardOverview (per-card month filter; Today / Yesterday / Last 7 days
   share cached requests). Nothing here is mocked. */

const CARD = 'bg-white rounded-xl border border-[#E2E8F0] shadow-[0_1px_2px_rgba(16,24,40,0.04)]';
/* Value colour carries meaning only while there is something to act on: a zero is always neutral.
   Tailwind classes (not inline styles) so the build-time dark theme maps them. */
type Tone = 'neutral' | 'success' | 'warning' | 'critical';
const TONE_VALUE: Record<Tone, string> = { neutral: 'text-[#0F172A]', success: 'text-[#059669]', warning: 'text-[#D97706]', critical: 'text-[#DC2626]' };
const TONE_ICON: Record<Tone, string> = { neutral: 'text-[#94A3B8]', success: 'text-[#10B981]', warning: 'text-[#F59E0B]', critical: 'text-[#EF4444]' };
const toneFor = (tone: Tone, v: number): Tone => (v > 0 ? tone : 'neutral');
const n = (v: unknown) => Number(v) || 0;

/* ── Month select (portal popover, never clipped) ─────────────────── */
function MonthSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const opts = useMemo(() => monthOptions(), []);
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  useEffect(() => {
    if (!open) return;
    const place = () => { const r = btn.current!.getBoundingClientRect(); setPos({ top: r.bottom + 6, right: window.innerWidth - r.right }); };
    place();
    const down = (e: MouseEvent) => { const t = e.target as Node; if (!btn.current?.contains(t) && !panel.current?.contains(t)) setOpen(false); };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  const label = opts.find(o => o.value === value)?.label || value;
  return (
    <>
      <button ref={btn} type="button" onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open}
        className={`inline-flex items-center gap-1.5 h-8 pl-3 pr-2.5 rounded-full border text-[12px] font-medium whitespace-nowrap transition-all ${open ? 'border-[#00A86B] text-[#0F172A] ring-4 ring-[#00A86B]/10' : 'border-[#E2E8F0] text-[#475569] hover:border-[#CBD5E1]'}`}>
        {label}<ChevronDown className={`w-3.5 h-3.5 text-[#94A3B8] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {createPortal(
        <AnimatePresence>
          {open && pos && (
            <motion.div ref={panel} role="listbox" initial={{ opacity: 0, y: -4, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.14 }}
              style={{ position: 'fixed', top: pos.top, right: pos.right }}
              className="z-[600] w-[200px] max-h-[300px] overflow-y-auto bg-white rounded-2xl border border-[#EEF2F6] shadow-[0_20px_44px_-14px_rgba(15,23,42,0.3)] p-1.5">
              {opts.map(o => {
                const on = o.value === value;
                return (
                  <button key={o.value} type="button" role="option" aria-selected={on} onClick={() => { onChange(o.value); setOpen(false); }}
                    className={`w-full flex items-center justify-between h-9 px-3 rounded-xl text-[12.5px] transition-colors ${on ? 'bg-[#ECFDF5] text-[#047857] font-semibold' : 'text-[#334155] hover:bg-[#F8FAFC]'}`}>
                    {o.label}{on && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

/* ── KPI card: month total, growth, and Today / Yesterday / Last 7 days ─ */
type Pick = (d: any) => number;
function KpiCard({ title, pick, growth, format, userId, refreshKey }: {
  title: string; pick: Pick; growth?: (d: any) => number | null; format: (v: number) => string; userId: string; refreshKey: number;
}) {
  const [month, setMonth] = useState(currentMonth());
  const mr = useMemo(() => monthRange(month), [month]);
  const t = useMemo(todayRange, []), y = useMemo(yesterdayRange, []), w = useMemo(last7Range, []);
  const M = useOverviewRange(mr.start, mr.end, userId, refreshKey);
  const T = useOverviewRange(t.start, t.end, userId, refreshKey);
  const Y = useOverviewRange(y.start, y.end, userId, refreshKey);
  const W = useOverviewRange(w.start, w.end, userId, refreshKey);
  const g = M.data && growth ? growth(M.data) : null;
  const monthLabel = monthOptions().find(o => o.value === month)?.label || '';
  const rows = [['Today', T], ['Yesterday', Y], ['Last 7 days', W]] as const;

  return (
    <section className="min-w-0 p-5 border-b md:border-b-0 md:border-r border-[#EEF2F6] last:border-0 flex flex-col">
      <header className="flex items-center justify-between gap-3">
        <h3 className="text-[13px] font-medium text-[#64748B]">{title}</h3>
        <MonthSelect value={month} onChange={setMonth} />
      </header>
      <div className="mt-3 flex items-baseline flex-wrap gap-x-2 gap-y-1 min-h-[34px]">
        {M.loading ? <Sk className="h-8 w-32" /> : (
          <span className="text-[28px] font-bold tracking-[-0.025em] text-[#0F172A] tabular-nums leading-none">{format(M.data ? pick(M.data) : 0)}</span>
        )}
        {!M.loading && g != null && Number.isFinite(g) && (
          <span className={`inline-flex items-center text-[12px] font-semibold tabular-nums ${g >= 0 ? 'text-[#059669]' : 'text-[#DC2626]'}`} title="vs previous period">
            {g >= 0 ? <ArrowUpRight className="w-3.5 h-3.5" aria-hidden /> : <ArrowDownRight className="w-3.5 h-3.5" aria-hidden />}
            <span className="sr-only">{g >= 0 ? 'Up' : 'Down'} </span>{Math.abs(g).toFixed(1)}%
          </span>
        )}
      </div>
      {!M.loading && <p className="mt-1.5 text-[11.5px] text-[#94A3B8]">{monthLabel}</p>}
      <dl className="mt-4 pt-3 border-t border-dashed border-[#E2E8F0] space-y-2">
        {rows.map(([label, r]) => (
          <div key={label} className="flex items-center justify-between text-[12.5px]">
            <dt className="text-[#64748B]">{label}</dt>
            <dd className="font-semibold text-[#0F172A] tabular-nums">{r.loading ? <Sk className="h-3.5 w-12" /> : format(r.data ? pick(r.data) : 0)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ── Today's action items ───────────────────────────────────────── */
function ActionItems({ userId, refreshKey }: { userId: string; refreshKey: number }) {
  const t = useMemo(todayRange, []);
  const { data, loading } = useOverviewRange(t.start, t.end, userId, refreshKey);
  const ship = data?.shipmentStats || {}, ndr = data?.ndrStats || {}, delay = data?.delayStats || {};
  const items = [
    { label: 'Orders in Ready to Ship', value: n(ship.readyToShip), icon: PackageOpen, tone: 'neutral' as Tone },
    { label: 'NDR needing action', value: n(ndr.actionRequired), icon: AlertTriangle, tone: 'critical' as Tone },
    { label: 'Pickup delays', value: n(delay.pickupDelays), icon: Clock, tone: 'warning' as Tone },
    { label: 'Delayed deliveries', value: n(delay.delayedDeliveries), icon: Truck, tone: 'warning' as Tone },
  ];
  return (
    <div className="h-full flex flex-col">
      <h3 className="mb-3 text-[15px] font-semibold text-[#0F172A]">Today’s Action Items</h3>
      {/* one grouped 2 × 2 container that fills the column to the Overview card's bottom */}
      <div className={`${CARD} flex-1 overflow-hidden`}>
        <div className="-mb-px -mr-px h-full grid grid-cols-2 auto-rows-fr">
          {items.map(it => {
            const t = toneFor(it.tone, it.value);
            return (
              <div key={it.label} className="min-w-0 p-4 xl:p-5 border-b border-r border-[#EEF2F6] flex flex-col justify-between gap-4 min-h-[112px]">
                <div className="flex items-start gap-2 min-w-0">
                  <it.icon className={`w-[18px] h-[18px] mt-px shrink-0 ${TONE_ICON[t]}`} strokeWidth={1.9} aria-hidden />
                  <span className="text-[13.5px] font-medium text-[#475569] leading-snug">{it.label}</span>
                </div>
                <div className={`text-[28px] font-bold tracking-[-0.025em] tabular-nums leading-none ${TONE_VALUE[t]}`}>
                  {loading ? <Sk className="h-7 w-12" /> : String(it.value).padStart(2, '0')}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ── Overview grid (month filter) ───────────────────────────────── */
function OverviewGrid({ userId, refreshKey }: { userId: string; refreshKey: number }) {
  const [month, setMonth] = useState(currentMonth());
  const r = useMemo(() => monthRange(month), [month]);
  const { data, loading } = useOverviewRange(r.start, r.end, userId, refreshKey);
  const s = data?.shipmentStats || {}, ndr = data?.ndrStats || {};
  const total = n(s.total), pending = n(s.readyToShip);
  const tiles = [
    { label: 'Total Shipments', value: total, tone: 'neutral' as Tone },
    { label: 'Pickup Pending', value: pending, tone: 'neutral' as Tone },
    { label: 'Pickup Done', value: total > 0 ? total - pending : 0, tone: 'neutral' as Tone },
    { label: 'In Transit', value: n(s.inTransit) + n(s.outForDelivery), tone: 'neutral' as Tone },
    { label: 'Delivered', value: n(s.delivered), tone: 'success' as Tone },
    { label: 'Undelivered', value: n(ndr.undelivered), tone: 'critical' as Tone },
    { label: 'RTO In Transit', value: n(s.rtoInTransit), tone: 'warning' as Tone },
    { label: 'RTO Delivered', value: n(s.rto), tone: 'critical' as Tone },
  ];
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">Overview</h3>
        <MonthSelect value={month} onChange={setMonth} />
      </div>
      <div className={`${CARD} overflow-hidden`}>
        <div className="-mb-px -mr-px grid grid-cols-2 sm:grid-cols-4">
          {tiles.map(t => (
            <div key={t.label} className="min-w-0 px-4 py-4 xl:px-5 border-b border-r border-[#EEF2F6]">
              <div className="text-[12.5px] font-medium text-[#64748B] truncate">{t.label}</div>
              <div className={`mt-2 text-[22px] font-bold tracking-[-0.02em] tabular-nums leading-none ${TONE_VALUE[toneFor(t.tone, t.value)]}`}>
                {loading ? <Sk className="h-6 w-14" /> : t.value.toLocaleString('en-IN')}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AdvancedDashboard({ userId = '', refreshKey = 0, fmt, fmtN }: { userId?: string; refreshKey?: number; fmt: (v: number) => string; fmtN: (v: number) => string }) {
  const pct = (v: unknown) => { const x = parseFloat(String(v ?? '')); return Number.isFinite(x) ? x : null; };
  return (
    <div className="mt-4 space-y-6">
      <div className={`${CARD} grid grid-cols-1 md:grid-cols-3`}>
        <KpiCard title="Orders" pick={d => n(d?.orders?.count)} growth={d => pct(d?.orders?.countGrowth)} format={fmtN} userId={userId} refreshKey={refreshKey} />
        <KpiCard title="Revenue" pick={d => n(d?.todaysRevenue)} format={fmt} userId={userId} refreshKey={refreshKey} />
        <KpiCard title="Avg. Shipping Cost" pick={d => n(d?.avgShippingCost)} format={fmt} userId={userId} refreshKey={refreshKey} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <ActionItems userId={userId} refreshKey={refreshKey} />
        <OverviewGrid userId={userId} refreshKey={refreshKey} />
      </div>
    </div>
  );
}
