import { getCourierBrandLogo } from '../../../utils/courierLogo';
import { useState } from 'react';
import { Info, Container, PackageCheck, OctagonAlert } from 'lucide-react';
import { motion } from 'framer-motion';
import { PieChart, Pie, Cell } from 'recharts';
import { VsSplit } from './OverviewInsights';

/* Dashboard → Shipments tab: headline cards, same card/type scale as the Overview analytics cards.
   Every figure covers the same shipments (booked with a courier in the selected range), so the splits add up. */

const n = (v: unknown) => Number(v) || 0;
const pctLabel = (p: number, t: number) => `${(t > 0 ? (p / t) * 100 : 0).toFixed(t > 0 ? 1 : 0)}%`;

function Card({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="min-w-0 bg-white rounded-xl border border-[#EEF2F6] shadow-[0_1px_2px_rgba(16,24,40,0.03),0_4px_16px_-6px_rgba(16,24,40,0.06)] p-4 md:p-5 flex flex-col">
      <header className="flex items-start justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">{title}</h3>
        {action}
      </header>
      {children}
    </section>
  );
}

/** Single figure laid out like one column of VsSplit (label · value · %), so heights line up. */
function Figure({ label, value, sub, subColor = '#94A3B8' }: { label: string; value: string; sub?: string; subColor?: string }) {
  return (
    <div className="mt-3">
      <div className="min-h-[30px] flex items-end text-[11.5px] leading-[15px] text-[#64748B]">{label}</div>
      <div className="mt-1 text-[24px] font-semibold text-[#0F172A] tabular-nums leading-none">{value}</div>
      {sub != null && <div className="mt-1.5 text-[11px] font-medium tabular-nums" style={{ color: subColor }}>{sub}</div>}
    </div>
  );
}

const WEIGHT_COLORS = ['#6D4FC2', '#0DB25B', '#2F80ED', '#F5843B', '#38B6F0', '#7C5E4A', '#E8365D', '#94A3B8'];

type Slice = { name: string; value: number; color: string };
/** Shipments tab headline card: neutral white card with soft edges — label, then the full figure, a neutral icon tile on
    the right, and (when given) a slim progress bar for the rate pinned to the bottom. Colour only on the bar. */
const KPI_TONE = {
  green: { bar: 'bg-[#0DB25B]' },
  amber: { bar: 'bg-[#F59E0B]' },
} as const;
function KpiTile({ icon: Icon, tone, label, value, share, hint }: {
  icon: React.ElementType; tone: keyof typeof KPI_TONE; label: string; value: number;
  /** 0–100; shows the progress bar + % when present */ share?: number; hint?: string;
}) {
  const t = KPI_TONE[tone];
  const pct = share == null ? null : Math.max(0, Math.min(100, share));
  return (
    <section title={hint}
      className="min-w-0 h-full flex flex-col bg-white rounded-2xl border border-[#EEF2F6] shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.08)] px-4 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[13px] font-medium text-[#64748B] leading-4 truncate">{label}</h3>
          <div className="mt-1.5 text-[26px] font-bold text-[#0F172A] tabular-nums leading-8 tracking-[-0.02em] truncate">{value.toLocaleString('en-IN')}</div>
        </div>
        <span aria-hidden className="w-12 h-12 rounded-2xl bg-[#F8FAFC] border border-[#EEF2F6] text-[#334155] flex items-center justify-center shrink-0"><Icon className="w-7 h-7" strokeWidth={1.5} fill="currentColor" fillOpacity={0.08} /></span>
      </div>
      {pct != null && (
        <div className="mt-auto pt-3 flex items-center gap-2.5">
          <div className="flex-1 h-1.5 rounded-full bg-[#EEF2F7] overflow-hidden" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={`${label} share`}>
            <motion.div className={`h-full rounded-full ${t.bar}`} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />
          </div>
          <span className="text-[12px] font-semibold tabular-nums text-[#0F172A]">{pct.toFixed(pct > 0 && pct < 99.95 ? 1 : 0)}%</span>
        </div>
      )}
    </section>
  );
}
const CARD_CLS = 'min-w-0 h-full bg-white rounded-xl border border-[#EEF2F6] shadow-[0_1px_2px_rgba(16,24,40,0.03),0_4px_16px_-6px_rgba(16,24,40,0.06)] p-4 md:p-5 flex flex-col';

/* ── Ageing cards (desktop): pending pickups by hours waiting, in-transit shipments past their EDD by days late ──
   TODO(backend): the dashboard API does not send these yet. Expected on the shipments summary (`ship`):
     ship.pendingPickupAging = { h18_36, h36_48, h48plus }               counts of shipments still not picked up
     ship.delayedInTransit   = { d1_2, d2_3, d3_4, d4_5, d5plus }         in-transit shipments by days past EDD
   Until then both cards show the SAMPLE_* figures below (dummy data — remove once the API sends the real ones). */
type AgeSlice = { name: string; value: number; color: string };
const SAMPLE_PICKUP_AGING = { h18_36: 420, h36_48: 180, h48plus: 96 };
const SAMPLE_DELAYED_IN_TRANSIT = { d1_2: 310, d2_3: 220, d3_4: 140, d4_5: 85, d5plus: 60 };
/* TODO(backend): ship.deliveryTat = { d0_2, d3_4, d5_7, d8plus } — delivered shipments by days from pickup to delivery */
const SAMPLE_DELIVERY_TAT = { d0_2: 1240, d3_4: 860, d5_7: 310, d8plus: 95 };


function AgeingCard({ title, slices, half = false }: { title: string; slices: AgeSlice[]; half?: boolean }) {
  const [active, setActive] = useState<string | null>(null);
  const total = slices.reduce((a, x) => a + x.value, 0);
  const shown = total > 0 ? slices.filter(x => x.value > 0) : [];
  const data = shown.length ? shown : [{ name: 'none', value: 1, color: '#EEF2F7' }];
  const R = 72, T = 16, PAD = 6;                       // outer radius, ring thickness, room for the hover "pop"
  const box = 2 * (R + PAD);                           // full chart square
  const cx = half ? PAD : R + PAD;                     // half ring: centre on the left edge, arc to the right
  const cur = active ? slices.find(x => x.name === active) : null;
  const share = (v: number) => (total > 0 ? `${((v / total) * 100).toFixed(1)}%` : '0%');
  return (
    <section className="min-w-0 h-full flex flex-col bg-white rounded-2xl border border-[#EEF2F6] shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.08)] px-4 py-3.5">
      <header className="flex items-center justify-between gap-2">
        <h3 className="text-[14px] font-semibold text-[#0F172A]">{title}</h3>
        <span className="h-6 px-2.5 inline-flex items-center rounded-full bg-[#F8FAFC] border border-[#EEF2F6] text-[12px] font-semibold text-[#475569] tabular-nums">{total.toLocaleString('en-IN')}</span>
      </header>
      <div className="flex-1 flex items-center justify-evenly gap-6 mt-2.5 min-w-0 [&_svg]:outline-none [&_*:focus]:outline-none" onMouseLeave={() => setActive(null)}>
        <div className="relative shrink-0" style={{ width: half ? R + 2 * PAD : box, height: box }}>
          <PieChart accessibilityLayer={false} width={half ? R + 2 * PAD : box} height={box}>
            <Pie data={data} dataKey="value" nameKey="name" cx={cx} cy={R + PAD} innerRadius={R - T} outerRadius={R}
              startAngle={90} endAngle={half ? -90 : -270} cornerRadius={4} paddingAngle={shown.length > 1 ? 2 : 0} stroke="none"
              animationDuration={700}
              onMouseEnter={(_: unknown, idx: number) => shown.length && setActive(data[idx]?.name ?? null)}>
              {data.map(d => (
                <Cell key={d.name} fill={d.color} cursor={shown.length ? 'pointer' : 'default'}
                  style={{ transition: 'opacity 150ms', opacity: active && active !== d.name ? 0.3 : 1 }} />
              ))}
            </Pie>
          </PieChart>
          {/* centre read-out (full ring only; the half ring's hollow is open on the left) */}
          {!half && (
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
              <span className="text-[18px] font-bold text-[#0F172A] tabular-nums leading-6">{(cur ? cur.value : total).toLocaleString('en-IN')}</span>
              <span className="text-[11px] text-[#64748B] leading-4 max-w-[96px] truncate">{cur ? `${cur.name} · ${share(cur.value)}` : 'Total'}</span>
            </div>
          )}
        </div>
        <ul className="w-[184px] min-w-0 shrink space-y-0.5">
          {slices.map(x => {
            const on = active === x.name;
            return (
              <li key={x.name} onMouseEnter={() => x.value > 0 && setActive(x.name)}
                className={`flex items-center gap-2 h-7 px-2 -mx-2 rounded-lg text-[13px] cursor-default transition-colors ${on ? 'bg-[#F1F5F9]' : ''} ${active && !on ? 'opacity-50' : ''}`}>
                <span aria-hidden className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: x.color }} />
                <span className="text-[#475569] truncate">{x.name}</span>
                <span className="ml-auto font-semibold text-[#0F172A] tabular-nums">{x.value.toLocaleString('en-IN')}</span>
                <span className={`w-11 text-right text-[11px] tabular-nums ${on ? 'text-[#0F172A] font-semibold' : 'text-[#94A3B8]'}`}>{share(x.value)}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/** Fixed-size ring (never clipped by a narrow card), total in the centre; hover a slab or legend row to focus it.
    Sits beside its legend only when the card itself is wide enough (container query), stacked otherwise. */
function RingWithLegend({ data, centerLabel, empty }: { data: Slice[]; centerLabel: string; empty: string }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  const [hi, setHi] = useState<number | null>(null);
  const share = (v: number) => (total > 0 ? (v / total) * 100 : 0);
  const ring = total > 0 ? data : [{ name: 'empty', value: 1, color: '#EEF2F7' }];
  const live = data.filter(d => d.value > 0).length;
  return (
    <div className="@container flex-1 flex flex-col justify-center">
      <div className="flex flex-col @[520px]:flex-row items-center gap-4 @[520px]:gap-6">
        <div className="relative w-[200px] h-[200px] shrink-0">
          <PieChart width={200} height={200}>
            <Pie data={ring} dataKey="value" nameKey="name" cx={100} cy={100} innerRadius={70} outerRadius={92}
              paddingAngle={total > 0 && live > 1 ? 1.5 : 0} cornerRadius={4} stroke="none" startAngle={90} endAngle={-270}
              isAnimationActive onMouseLeave={() => setHi(null)}>
              {ring.map((d, i) => (
                <Cell key={d.name} fill={d.color} onMouseEnter={() => total > 0 && setHi(i)}
                  style={{ outline: 'none', transition: 'opacity 200ms ease', opacity: hi == null || hi === i ? 1 : 0.4, cursor: total > 0 ? 'pointer' : 'default' }} />
              ))}
            </Pie>
          </PieChart>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-10 text-center">
            <span className="text-[22px] font-semibold text-[#0F172A] tabular-nums leading-none">{(hi != null ? data[hi].value : total).toLocaleString('en-IN')}</span>
            <span className="mt-1 text-[11px] leading-tight text-[#94A3B8] line-clamp-2">{hi != null ? data[hi].name : centerLabel}</span>
            {hi != null && <span className="mt-0.5 text-[11px] font-semibold text-[#475569] tabular-nums">{share(data[hi].value).toFixed(1)}%</span>}
          </div>
        </div>
        <ul className="w-full @[520px]:flex-1 min-w-0">
          {data.length === 0 && <li className="py-2 text-center text-[12.5px] text-[#94A3B8]">{empty}</li>}
          {data.map((d, i) => (
            <li key={d.name} onMouseEnter={() => total > 0 && setHi(i)} onMouseLeave={() => setHi(null)}
              className={`flex items-center gap-2.5 px-2 py-[7px] -mx-2 rounded-lg transition-colors ${hi === i ? 'bg-[#F8FAFC]' : ''}`}>
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: d.color }} />
              <span className="flex-1 min-w-0 truncate text-[13px] text-[#334155]">{d.name}</span>
              <span className="text-[12.5px] font-semibold text-[#0F172A] tabular-nums">{d.value.toLocaleString('en-IN')}</span>
              <span className="w-12 text-right text-[11.5px] text-[#94A3B8] tabular-nums">{share(d.value).toFixed(1)}%</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Three read-outs pinned to the bottom of a card. */
function FooterStats({ cells }: { cells: { label: string; value: string; sub: string }[] }) {
  return (
    <div className="mt-4 pt-4 border-t border-[#F1F5F9] grid grid-cols-3 divide-x divide-[#F1F5F9]">
      {cells.map(c => (
        <div key={c.label} className="min-w-0 px-3 first:pl-0 last:pr-0">
          <div className="text-[11px] text-[#94A3B8] truncate">{c.label}</div>
          <div className="mt-1 text-[15px] font-semibold text-[#0F172A] tabular-nums truncate">{c.value}</div>
          <div className="mt-0.5 text-[11px] text-[#64748B] truncate" title={c.sub}>{c.sub}</div>
        </div>
      ))}
    </div>
  );
}

function WeightCard({ split }: { split: { range: string; count: number }[] }) {
  const data = split.map((w, i) => ({ name: w.range, value: Number(w.count) || 0, color: WEIGHT_COLORS[i % WEIGHT_COLORS.length] }));
  const total = data.reduce((a, d) => a + d.value, 0);
  const share = (v: number) => (total > 0 ? (v / total) * 100 : 0);
  const top = data.reduce<Slice | null>((m, d) => (!m || d.value > m.value ? d : m), null);
  const firstTwo = data.slice(0, 2).reduce((a, d) => a + d.value, 0);
  const heavy = data.slice(-2).reduce((a, d) => a + d.value, 0);
  return (
    <section className={CARD_CLS}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">Shipments by Weight</h3>
        <span className="text-[12px] text-[#64748B]">{data.length} slab{data.length === 1 ? '' : 's'}</span>
      </div>
      <div className="mt-3 flex-1 flex flex-col">
        <RingWithLegend data={data} centerLabel="Shipments" empty="No weight data for this range yet." />
      </div>
      <FooterStats cells={[
        { label: 'Most shipped slab', value: total > 0 && top ? top.name : '—', sub: total > 0 && top ? `${share(top.value).toFixed(1)}% of shipments` : 'No data yet' },
        { label: 'Lightweight share', value: total > 0 ? `${share(firstTwo).toFixed(1)}%` : '—', sub: data.length ? data.slice(0, 2).map(d => d.name).join(' + ') : 'First two slabs' },
        { label: 'Heavy share', value: total > 0 ? `${share(heavy).toFixed(1)}%` : '—', sub: data.length ? data.slice(-2).map(d => d.name).join(' + ') : 'Last two slabs' },
      ]} />
    </section>
  );
}

/** Delivered shipments by the attempt they were delivered on. */
function AttemptsCard({ rows }: { rows: Slice[] }) {
  const total = rows.reduce((a, r) => a + r.value, 0);
  const pct = (v: number) => (total > 0 ? `${((v / total) * 100).toFixed(1)}%` : '—');
  const first = rows[0]?.value || 0;
  const reattempts = total - first;
  // "> 3rd" is counted as 4 attempts, so the average is a floor ("≈")
  const avg = total > 0 ? rows.reduce((a, r, i) => a + r.value * (i + 1), 0) / total : 0;
  return (
    <section className={CARD_CLS}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">Delivery Attempts</h3>
        <span className="text-[12px] text-[#64748B]">Delivered: <span className="font-semibold text-[#0F172A] tabular-nums">{total.toLocaleString('en-IN')}</span></span>
      </div>
      <div className="mt-3 flex-1 flex flex-col">
        <RingWithLegend data={rows} centerLabel="Delivered" empty="No deliveries in this range yet." />
      </div>
      <FooterStats cells={[
        { label: 'First-attempt rate', value: pct(first), sub: `${first.toLocaleString('en-IN')} on the 1st try` },
        { label: 'Needed re-attempts', value: total > 0 ? reattempts.toLocaleString('en-IN') : '—', sub: total > 0 ? `${pct(reattempts)} of delivered` : 'No data yet' },
        { label: 'Avg. attempts', value: total > 0 ? `≈ ${avg.toFixed(2)}` : '—', sub: 'per delivered shipment' },
      ]} />
    </section>
  );
}

/** Courier split: ranked list with brand logo, share bar, count and %; leader called out on top. */
function CourierSplitCard({ split, courierIcon }: { split: { name: string; value: number }[]; courierIcon?: (n: string) => string | null | undefined }) {
  const rows = [...split].map(c => ({ name: c.name, value: Number(c.value) || 0 })).sort((a, b) => b.value - a.value);
  const total = rows.reduce((a, r) => a + r.value, 0);
  const max = rows[0]?.value || 0;
  const share = (v: number) => (total > 0 ? (v / total) * 100 : 0);
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? rows : rows.slice(0, 7);
  const initials = (n: string) => n.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const Logo = ({ name, size = 'w-9 h-9' }: { name: string; size?: string }) => {
    const icon = courierIcon?.(name) || getCourierBrandLogo(name); // brand logo even when the dashboard map has none
    return (
      <span className={`${size} rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center shrink-0 overflow-hidden p-1`}>
        {icon ? <img src={icon} alt="" className="w-full h-full object-contain" /> : <span className="text-[10px] font-bold text-[#475569]">{initials(name)}</span>}
      </span>
    );
  };
  return (
    <section className="min-w-0 bg-white rounded-xl border border-[#EEF2F6] shadow-[0_1px_2px_rgba(16,24,40,0.03),0_4px_16px_-6px_rgba(16,24,40,0.06)] p-4 md:p-5 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">Courier Split</h3>
        <span className="text-[12px] text-[#64748B]">{rows.length} courier{rows.length === 1 ? '' : 's'} · <span className="font-semibold text-[#0F172A] tabular-nums">{total.toLocaleString('en-IN')}</span> shipments</span>
      </div>

      {rows.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-10 text-[12.5px] text-[#94A3B8]">No shipments in this range yet.</div>
      ) : (
        <>
          {/* Leader */}
          <div className="mt-4 flex items-center gap-3 rounded-xl bg-[#F0FDF4] border border-[#DCFCE7] px-3.5 py-3">
            <Logo name={rows[0].name} size="w-10 h-10" />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#047857]">Most used courier</div>
              <div className="text-[14px] font-semibold text-[#0F172A] leading-snug break-words sm:truncate">{rows[0].name}</div>
            </div>
            <div className="text-right">
              <div className="text-[18px] font-semibold text-[#0F172A] tabular-nums leading-none">{share(rows[0].value).toFixed(1)}%</div>
              <div className="mt-1 text-[11px] text-[#64748B] tabular-nums">{rows[0].value.toLocaleString('en-IN')} shipments</div>
            </div>
          </div>

          {/* Ranked list */}
          <ul className="mt-3 flex-1 flex flex-col justify-evenly divide-y divide-[#F1F5F9]">
            {visible.map((r, i) => (
              <li key={r.name} className="py-2.5 flex items-center gap-2.5 sm:gap-3">
                <span className="hidden sm:block w-5 text-[12px] font-semibold text-[#94A3B8] tabular-nums text-center">{i + 1}</span>
                <Logo name={r.name} />
                <div className="min-w-0 flex-1">
                  {/* phones: name on its own line (never cut), count · % under it; sm+: one line */}
                  <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-2">
                    <span className="text-[13px] font-medium text-[#0F172A] leading-snug break-words sm:truncate">{r.name}</span>
                    <span className="text-[12px] sm:text-[12.5px] tabular-nums shrink-0"><span className="font-semibold text-[#0F172A]">{r.value.toLocaleString('en-IN')}</span> <span className="text-[#94A3B8]">· {share(r.value).toFixed(1)}%</span></span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-[#F1F5F9] overflow-hidden">
                    <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${max > 0 ? (r.value / max) * 100 : 0}%`, background: i === 0 ? '#00A86B' : '#2F80ED' }} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {rows.length > 7 && (
            <button type="button" onClick={() => setShowAll(v => !v)} className="mt-2 self-start text-[12.5px] font-semibold text-[#00A86B] hover:underline">
              {showAll ? 'Show less' : `Show all ${rows.length}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

/** Compact semi-circle meter: gradient arc sweeps to the value, end marker, % in the centre. */
function Meter({ id, value, color, light, label, sub }: { id: string; value: number; color: string; light: string; label: string; sub: string }) {
  const v = Math.max(0, Math.min(100, value));
  const R = 54, CX = 66, CY = 70, C = Math.PI * R;
  const ang = Math.PI * (1 - v / 100);
  return (
    <div className="flex flex-col items-center min-w-0">
      <div className="relative w-full max-w-[200px] aspect-[200/118] shrink-0">
        <svg viewBox="0 0 132 80" className="w-full h-full" aria-label={`${label} ${v.toFixed(1)}%`}>
          <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor={light} /><stop offset="100%" stopColor={color} /></linearGradient></defs>
          <path d="M12 70 A54 54 0 0 1 120 70" fill="none" stroke="#EEF2F7" strokeWidth={11} strokeLinecap="round" />
          <motion.path d="M12 70 A54 54 0 0 1 120 70" fill="none" stroke={`url(#${id})`} strokeWidth={11} strokeLinecap="round"
            strokeDasharray={C} initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - v / 100) }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }} />
          {v > 0 && <motion.circle r={4.5} fill="#fff" stroke={color} strokeWidth={3} initial={{ cx: 12, cy: 70 }} animate={{ cx: CX + R * Math.cos(ang), cy: CY - R * Math.sin(ang) }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }} />}
        </svg>
        <span className="absolute inset-x-0 bottom-0 text-center text-[clamp(18px,5.5vw,28px)] sm:text-[28px] font-bold tabular-nums leading-none" style={{ color }}>{v.toFixed(1)}%</span>
      </div>
      <div className="mt-2 text-center min-w-0">
        <div className="text-[14px] font-semibold text-[#0F172A]">{label}</div>
        <div className="mt-0.5 text-[12.5px] text-[#64748B] tabular-nums">{sub}</div>
      </div>
    </div>
  );
}

/** On-time pickup / delivery of the shipments booked in the range (backend dashboard.controller.js onTimeFacet):
    picked up on or before the estimated pickup day; delivered on or before the EDD day. "Due" = what can already
    be judged (done, or still not done after its day). */
export interface OnTimeStats { pickupOnTime?: number; pickupDue?: number; deliveryOnTime?: number; deliveryDue?: number }

/** Pickup & Delivery Performance — compact: one journey strip (Booked › Picked up › In transit › Delivered)
    and the on-time pickup / delivery rate meters. */
function PickupDeliveryCard({ ship, onTime = {} }: { ship: any; onTime?: OnTimeStats }) {
  // ship.total = shipments booked in the range (never-shipped and cancelled orders excluded)
  const total = n(ship.total);
  const notPicked = n(ship.readyToShip) + n(ship.processing);
  const pickedUp = Math.max(total - notPicked, 0);
  const inFlight = n(ship.inTransit) + n(ship.outForDelivery);
  const delivered = n(ship.delivered);
  const rto = n(ship.rtoInitiated) + n(ship.rtoInTransitInRange) + n(ship.rto);   // same shipments, RTO at any stage
  const pickupDue = n(onTime.pickupDue);
  const deliveryDue = n(onTime.deliveryDue);
  const pickupRate = pickupDue > 0 ? (n(onTime.pickupOnTime) / pickupDue) * 100 : 0;
  const deliveryRate = deliveryDue > 0 ? (n(onTime.deliveryOnTime) / deliveryDue) * 100 : 0;
  const stages = [
    { label: 'Booked', value: total, color: '#475569' },
    { label: 'Picked up', value: pickedUp, color: '#6D4FC2' },
    { label: 'In transit', value: inFlight, color: '#2F80ED' },
    { label: 'Delivered', value: delivered, color: '#0DB25B' },
  ];
  // no counts under the meters: only the on-time percentage and what it means
  const meters = [
    { sub: pickupDue > 0 ? 'Picked up by the pickup date' : 'No pickups due yet' },
    { sub: deliveryDue > 0 ? 'Delivered by the EDD' : 'No deliveries due yet' },
  ];
  return (
    <section className="min-w-0 h-full bg-white rounded-xl border border-[#EEF2F6] shadow-[0_1px_2px_rgba(16,24,40,0.03),0_4px_16px_-6px_rgba(16,24,40,0.06)] p-4 md:p-5 flex flex-col">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">Pickup &amp; Delivery Performance</h3>
        <div className="flex flex-wrap gap-2 text-[12px]">
          <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-amber-50 text-amber-700">Not yet picked <b className="font-semibold tabular-nums">{notPicked.toLocaleString('en-IN')}</b></span>
          <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-red-50 text-red-700">RTO <b className="font-semibold tabular-nums">{rto.toLocaleString('en-IN')}</b></span>
        </div>
      </div>

      {/* Journey strip */}
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 rounded-xl border border-[#EEF2F6] overflow-hidden">
        {stages.map((st, i) => (
          <div key={st.label} className={`relative min-w-0 px-4 py-3 ${i > 0 ? 'sm:border-l border-[#EEF2F6]' : ''} ${i >= 2 ? 'border-t sm:border-t-0 border-[#EEF2F6]' : ''} ${i % 2 === 1 ? 'border-l border-[#EEF2F6]' : ''}`}>
            <div className="flex items-center justify-center gap-1.5 text-[12px] font-medium text-[#64748B]">
              <span className="w-2 h-2 rounded-full" style={{ background: st.color }} />{st.label}
            </div>
            <div className="mt-1 text-center text-[22px] font-bold text-[#0F172A] tabular-nums leading-tight">{st.value.toLocaleString('en-IN')}</div>
            {i < stages.length - 1 && (
              <span aria-hidden className="hidden sm:flex absolute -right-[9px] top-1/2 -translate-y-1/2 z-10 w-[18px] h-[18px] rounded-full bg-white border border-[#E2E8F0] items-center justify-center text-[#94A3B8] text-[11px] leading-none">›</span>
            )}
          </div>
        ))}
      </div>

      {/* Rate meters */}
      <div className="mt-4 flex-1 grid grid-cols-2 items-start content-center gap-2 sm:gap-4 rounded-xl bg-[#FAFBFC] border border-[#EEF2F6] px-2 sm:px-0 py-4 sm:py-5">
        <Meter id="m-pickup" value={pickupRate} color="#6D4FC2" light="#C4B5FD" label="On-time pickup rate" sub={meters[0].sub} />
        <Meter id="m-delivery" value={deliveryRate} color="#0DB25B" light="#86EFAC" label="On-time delivery rate" sub={meters[1].sub} />
      </div>
    </section>
  );
}

export function ShipmentsTab({ ship = {}, fmt, weightSplit = [], couriersSplit = [], courierIcon, attempts = {}, onTime }: { ship?: any; fmt: (v: any) => string; weightSplit?: { range: string; count: number }[]; couriersSplit?: { name: string; value: number }[]; courierIcon?: (n: string) => string | null | undefined; attempts?: { first?: number; second?: number; third?: number; more?: number }; onTime?: OnTimeStats }) {
  const total = n(ship.total);
  const delivered = n(ship.delivered);
  // Exceptions = shipments that left the happy path: NDR still open, RTO at any stage, lost (OverviewInsights buckets)
  const pickupAging = ship.pendingPickupAging ?? SAMPLE_PICKUP_AGING;          // TODO(backend): drop the sample
  const delayedTransit = ship.delayedInTransit ?? SAMPLE_DELAYED_IN_TRANSIT;   // TODO(backend): drop the sample
  const deliveryTat = ship.deliveryTat ?? SAMPLE_DELIVERY_TAT;                 // TODO(backend): drop the sample
  const exceptions = n(ship.undelivered) + n(ship.actionRequested)
    + n(ship.rtoInitiated) + n(ship.rtoInTransitInRange) + n(ship.rto) + n(ship.lost);
  // Delivered shipments by attempt (1 + NDR rounds before delivery); adds up to Delivered
  const attemptRows = [
    { name: '1st attempt delivery', value: n(attempts.first), color: '#0DB25B' },
    { name: '2nd attempt delivery', value: n(attempts.second), color: '#6D4FC2' },
    { name: '3rd attempt delivery', value: n(attempts.third), color: '#F5843B' },
    { name: '> 3rd attempt delivery', value: n(attempts.more), color: '#E8365D' },
  ];

  return (
    <div className="space-y-3">
    {/* Headline KPIs stacked on the left (a row on smaller screens), journey/performance card on the right */}
    <div className="grid grid-cols-1 xl:grid-cols-[280px_minmax(0,1fr)] gap-3">
    <div className="grid grid-cols-1 sm:grid-cols-3 xl:grid-cols-1 gap-3 items-stretch">
      <KpiTile icon={Container} tone="green" label="Total Shipments" value={total} />
      <KpiTile icon={PackageCheck} tone="green" label="Delivery Metrics" value={delivered}
        share={total > 0 ? (delivered / total) * 100 : 0} hint="Delivered shipments and delivery rate" />
      <KpiTile icon={OctagonAlert} tone="amber" label="Exceptions" value={exceptions}
        share={total > 0 ? (exceptions / total) * 100 : 0}
        hint="NDR still open + RTO at any stage + lost — the same buckets as Shipments by Status" />
    </div>
    <PickupDeliveryCard ship={ship} onTime={onTime} />
    </div>
    {/* Ageing & delivery time (desktop only): Pending Pickups · Delayed In-Transit · Delivery TAT */}
    <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 gap-3 items-stretch">
      <AgeingCard title="Pending Pickups" slices={[
        { name: '18–36 Hrs', value: n(pickupAging.h18_36), color: '#059669' },
        { name: '36–48 Hrs', value: n(pickupAging.h36_48), color: '#FBBF24' },
        { name: '48+ Hrs', value: n(pickupAging.h48plus), color: '#EA580C' },
      ]} />
      <AgeingCard title="Delayed In-Transit" half slices={[
        { name: '1–2 Days', value: n(delayedTransit.d1_2), color: '#A7F3D0' },
        { name: '2–3 Days', value: n(delayedTransit.d2_3), color: '#059669' },
        { name: '3–4 Days', value: n(delayedTransit.d3_4), color: '#EAB308' },
        { name: '4–5 Days', value: n(delayedTransit.d4_5), color: '#EA580C' },
        { name: '5+ Days', value: n(delayedTransit.d5plus), color: '#DC2626' },
      ]} />
      <AgeingCard title="Delivery TAT" slices={[
        { name: '0–2 Days', value: n(deliveryTat.d0_2), color: '#059669' },
        { name: '3–4 Days', value: n(deliveryTat.d3_4), color: '#34D399' },
        { name: '5–7 Days', value: n(deliveryTat.d5_7), color: '#FBBF24' },
        { name: '8+ Days', value: n(deliveryTat.d8plus), color: '#EA580C' },
      ]} />
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3 items-stretch">
      <WeightCard split={weightSplit} />
      <CourierSplitCard split={couriersSplit} courierIcon={courierIcon} />
      <AttemptsCard rows={attemptRows} />
    </div>
    </div>
  );
}
