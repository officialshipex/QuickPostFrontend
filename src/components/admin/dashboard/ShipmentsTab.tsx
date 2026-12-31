import { getCourierBrandLogo } from '../../../utils/courierLogo';
import { useState } from 'react';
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


type Slice = { name: string; value: number; color: string };
/** Shipments tab headline card: neutral white card with soft edges — label, then the full figure, a neutral icon tile on
    the right, and (when given) a slim progress bar for the rate pinned to the bottom. Colour only on the bar. */
const KPI_TONE = {
  green: { bar: 'bg-[#0DB25B]' },
  amber: { bar: 'bg-[#F59E0B]' },
} as const;
const CARD_CLS = 'min-w-0 h-full bg-white rounded-2xl border border-[#E9EEF3] shadow-[0_1px_2px_rgba(16,24,40,0.03),0_8px_24px_-16px_rgba(16,24,40,0.10)] px-5 py-4 flex flex-col';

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

/** Shipments by weight: animated column histogram, one bar per slab (one hue; the busiest slab in brand green).
    Hover a column for its count and share. */
function WeightCard({ split }: { split: { range: string; count: number }[] }) {
  const data = split.map(w => ({ name: w.range, value: Number(w.count) || 0 }));
  const total = data.reduce((a, d) => a + d.value, 0);
  const max = Math.max(0, ...data.map(d => d.value));
  const peak = data.findIndex(d => d.value === max && max > 0);
  const [hi, setHi] = useState<number | null>(null);
  const cur = hi ?? peak;
  const share = (v: number) => (total > 0 ? (v / total) * 100 : 0);
  return (
    <section className={CARD_CLS}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">Shipments by Weight</h3>
        <span className="text-[12px] text-[#64748B]">{data.length} slab{data.length === 1 ? '' : 's'} · <span className="font-semibold text-[#0F172A] tabular-nums">{total.toLocaleString('en-IN')}</span></span>
      </div>

      {total === 0 ? (
        <div className="flex-1 flex items-center justify-center py-8 text-[12.5px] text-[#94A3B8]">No weight data for this range yet.</div>
      ) : (
        <>
          {/* read-out: busiest slab by default, the hovered one otherwise */}
          <div className="mt-3 flex items-baseline gap-2 min-w-0">
            <span className="text-[28px] font-semibold tracking-[-0.02em] text-[#0F172A] tabular-nums leading-none">{share(data[cur].value).toFixed(1)}%</span>
            <span className="text-[12.5px] text-[#64748B] truncate">{hi == null ? 'most shipped · ' : ''}<span className="font-medium text-[#334155]">{data[cur].name}</span> · {data[cur].value.toLocaleString('en-IN')}</span>
          </div>

          <div className="mt-4 flex-1 min-h-[150px] flex items-end gap-2 border-b border-[#E2E8F0]" onMouseLeave={() => setHi(null)}>
            {data.map((d, i) => {
              const h = max > 0 ? (d.value / max) * 100 : 0;
              const isPeak = i === peak;
              const active = hi === i;
              return (
                <button key={d.name} type="button" onMouseEnter={() => setHi(i)} onFocus={() => setHi(i)} onBlur={() => setHi(null)}
                  aria-label={`${d.name}: ${d.value} shipments (${share(d.value).toFixed(1)}%)`}
                  className="relative flex-1 min-w-0 h-full flex flex-col justify-end items-center focus:outline-none group">
                  <span className={`mb-1 text-[11px] font-semibold tabular-nums transition-colors ${active || isPeak ? 'text-[#0F172A]' : 'text-[#94A3B8]'}`}>{share(d.value).toFixed(0)}%</span>
                  <motion.span className="w-full max-w-[44px] rounded-t-[6px] transition-colors duration-200"
                    style={{ background: active ? '#008F5B' : isPeak ? '#00A86B' : '#BFEBD7' }}
                    initial={{ height: 0 }} animate={{ height: `calc(${Math.max(h, d.value > 0 ? 3 : 0)}% - 18px)` }}
                    transition={{ duration: 0.8, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }} />
                </button>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-2">
            {data.map((d, i) => (
              <span key={d.name} className={`flex-1 min-w-0 text-center text-[10.5px] leading-tight truncate ${hi === i || (hi == null && i === peak) ? 'text-[#0F172A] font-medium' : 'text-[#94A3B8]'}`} title={d.name}>{d.name}</span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/** Delivery attempt funnel (delivered shipments only): how many needed each attempt, and how many were
    delivered on it. reached(k) = delivered on attempt k or later; converted(k) = delivered on attempt k. */
function AttemptsCard({ rows }: { rows: Slice[] }) {
  const total = rows.reduce((a, r) => a + r.value, 0);
  const steps = rows.map((r, i) => {
    const reached = rows.slice(i).reduce((a, x) => a + x.value, 0);
    return { label: ['1st attempt', '2nd attempt', '3rd attempt', '4th+ attempt'][i] ?? r.name, reached, converted: r.value, color: r.color };
  });
  const firstRate = total > 0 ? (steps[0].converted / total) * 100 : 0;
  const [hi, setHi] = useState<number | null>(null);
  return (
    <section className={CARD_CLS}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">Delivery Attempts</h3>
        <span className="text-[12px] text-[#64748B]">Delivered: <span className="font-semibold text-[#0F172A] tabular-nums">{total.toLocaleString('en-IN')}</span></span>
      </div>

      {total === 0 ? (
        <div className="flex-1 flex items-center justify-center py-8 text-[12.5px] text-[#94A3B8]">No deliveries in this range yet.</div>
      ) : (
        <>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-[28px] font-semibold tracking-[-0.02em] text-[#0F172A] tabular-nums leading-none">{firstRate.toFixed(1)}%</span>
            <span className="text-[12.5px] text-[#64748B]">delivered on the first attempt</span>
          </div>

          <ul className="mt-4 flex-1 flex flex-col justify-center gap-3">
            {steps.map((st, i) => {
              const w = (st.reached / total) * 100;                       // funnel width: share still in play
              const conv = st.reached > 0 ? (st.converted / st.reached) * 100 : 0; // delivered at this step
              const dim = hi != null && hi !== i;
              return (
                <li key={st.label} onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)}
                  className={`transition-opacity duration-200 ${dim ? 'opacity-45' : ''}`}
                  title={`${st.label}: ${st.reached.toLocaleString('en-IN')} reached · ${st.converted.toLocaleString('en-IN')} delivered (${conv.toFixed(1)}%)`}>
                  <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                    <span className="font-medium text-[#334155]">{st.label}</span>
                    <span className="tabular-nums text-[#64748B]"><span className="font-semibold text-[#0F172A]">{st.converted.toLocaleString('en-IN')}</span> of {st.reached.toLocaleString('en-IN')} · <span className="font-semibold" style={{ color: st.color }}>{conv.toFixed(0)}%</span></span>
                  </div>
                  {/* track = all delivered; lighter bar = reached this attempt; solid = delivered on it */}
                  <div className="mt-1.5 h-3 rounded-md bg-[#F1F5F9] overflow-hidden">
                    <motion.div className="h-full rounded-md relative overflow-hidden" style={{ background: `${st.color}33` }}
                      initial={{ width: 0 }} animate={{ width: `${w}%` }} transition={{ duration: 0.8, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}>
                      <motion.div className="absolute inset-y-0 left-0 rounded-md" style={{ background: st.color }}
                        initial={{ width: 0 }} animate={{ width: `${conv}%` }} transition={{ duration: 0.8, delay: 0.25 + i * 0.08, ease: [0.22, 1, 0.36, 1] }} />
                    </motion.div>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#0DB25B]" />Delivered on that attempt</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#0DB25B]/20" />Reached that attempt</span>
          </div>
        </>
      )}
    </section>
  );
}

/** Courier split: compact ranked list — logo, name, share bar, count and %; the leader gets a "Top" tag. */
function CourierSplitCard({ split, courierIcon }: { split: { name: string; value: number }[]; courierIcon?: (n: string) => string | null | undefined }) {
  const rows = [...split].map(c => ({ name: c.name, value: Number(c.value) || 0 })).sort((a, b) => b.value - a.value);
  const total = rows.reduce((a, r) => a + r.value, 0);
  const max = rows[0]?.value || 0;
  const share = (v: number) => (total > 0 ? (v / total) * 100 : 0);
  const initials = (n: string) => n.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const Logo = ({ name }: { name: string }) => {
    const icon = courierIcon?.(name) || getCourierBrandLogo(name); // brand logo even when the dashboard map has none
    return (
      <span className="w-[60px] h-9 rounded-lg bg-white border border-[#E9EEF3] flex items-center justify-center shrink-0 overflow-hidden px-1.5 py-1">
        {icon ? <img src={icon} alt="" className="w-full h-full object-contain" /> : <span className="text-[10px] font-bold text-[#475569]">{initials(name)}</span>}
      </span>
    );
  };
  return (
    <section className={CARD_CLS}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-[#0F172A]">Courier Split</h3>
        <span className="text-[12px] text-[#64748B]">{rows.length} courier{rows.length === 1 ? '' : 's'} · <span className="font-semibold text-[#0F172A] tabular-nums">{total.toLocaleString('en-IN')}</span></span>
      </div>

      {rows.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-8 text-[12.5px] text-[#94A3B8]">No shipments in this range yet.</div>
      ) : (
        <>
          <ul className="qp-thin-scroll mt-2.5 -mr-2 pr-2 max-h-[292px] overflow-y-auto overscroll-contain">
            {rows.map((r, i) => (
              <li key={r.name} className="group flex items-center gap-3 py-[7px] -mx-2 px-2 rounded-lg hover:bg-[#F8FAFC] transition-colors">
                <Logo name={r.name} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 flex items-center gap-1.5">
                      <span className="text-[13px] font-medium text-[#0F172A] truncate">{r.name}</span>
                      {i === 0 && <span className="shrink-0 h-[18px] px-1.5 inline-flex items-center rounded-full bg-[#ECFDF5] text-[10.5px] font-semibold text-[#047857]">Top</span>}
                    </span>
                    <span className="shrink-0 text-[12.5px] tabular-nums"><span className="font-semibold text-[#0F172A]">{r.value.toLocaleString('en-IN')}</span> <span className="text-[#94A3B8]">{share(r.value).toFixed(1)}%</span></span>
                  </div>
                  <div className="mt-1 h-1 rounded-full bg-[#F1F5F9] overflow-hidden">
                    <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${max > 0 ? (r.value / max) * 100 : 0}%`, background: i === 0 ? '#00A86B' : '#94A3B8' }} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** On-time pickup / delivery of the shipments booked in the range (backend dashboard.controller.js onTimeFacet):
    picked up on or before the estimated pickup day; delivered on or before the EDD day. "Due" = what can already
    be judged (done, or still not done after its day). */
export interface OnTimeStats { pickupOnTime?: number; pickupDue?: number; deliveryOnTime?: number; deliveryDue?: number }

/** Pickup & Delivery Performance — compact: one journey strip (Booked › Picked up › In transit › Delivered)
    and the on-time pickup / delivery rate meters. */
function PickupDeliveryCard({ ship }: { ship: any }) {
  // ship.total = shipments booked in the range (never-shipped and cancelled orders excluded)
  const total = n(ship.total);
  const notPicked = n(ship.readyToShip) + n(ship.processing);
  const pickedUp = Math.max(total - notPicked, 0);
  const inFlight = n(ship.inTransit) + n(ship.outForDelivery);
  const delivered = n(ship.delivered);
  const stages = [
    { label: 'Booked', value: total, color: '#475569' },
    { label: 'Picked up', value: pickedUp, color: '#6D4FC2' },
    { label: 'In transit', value: inFlight, color: '#2F80ED' },
    { label: 'Delivered', value: delivered, color: '#0DB25B' },
  ];
  return (
    <section className="flex-1 min-w-0 bg-white rounded-2xl border border-[#E9EEF3] shadow-[0_1px_2px_rgba(16,24,40,0.03),0_8px_24px_-16px_rgba(16,24,40,0.10)] px-5 py-4 flex flex-col">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0F172A]">Pickup &amp; Delivery Performance</h3>
        </div>
      </div>

      {/* Journey: one card per stage — label, number, share-of-booked pill */}
      <div className="mt-3 flex-1 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {stages.map((st, i) => {
          const share = total > 0 ? (st.value / total) * 100 : 0;
          return (
            <div key={st.label} className="min-w-0 rounded-xl bg-white border border-[#E9EEF3] px-4 py-2.5 flex flex-col justify-center transition-shadow hover:shadow-[0_6px_18px_-10px_rgba(16,24,40,0.18)]">
              <div className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B] truncate">{st.label}</div>
              <div className="mt-1.5 flex items-center justify-between gap-2 min-w-0">
                <span className="text-[24px] font-semibold tracking-[-0.02em] text-[#0F172A] tabular-nums leading-none truncate">{st.value.toLocaleString('en-IN')}</span>
                {i === 0
                  ? <span className="shrink-0 inline-flex items-center h-6 px-2.5 rounded-full bg-[#F1F5F9] text-[12px] font-medium text-[#475569]">In range</span>
                  : <span className="shrink-0 inline-flex items-center gap-1 h-6 px-2.5 rounded-full bg-[#ECFDF5] text-[12px] font-semibold text-[#047857] tabular-nums" title="Share of booked shipments"><span aria-hidden className="text-[9px]">▲</span>{share.toFixed(1)}%</span>}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** On-time delivery is hidden on the Shipments tab for now (set false to show it again). */
const HIDE_ONTIME_DELIVERY = false;

/** On-time pickup / delivery rate cards (soft mint): caps label, big rate, one line of context. */
function OnTimeCards({ onTime = {} }: { onTime?: OnTimeStats }) {
  const pickupDue = n(onTime.pickupDue);
  const deliveryDue = n(onTime.deliveryDue);
  const pickupRate = pickupDue > 0 ? (n(onTime.pickupOnTime) / pickupDue) * 100 : 0;
  const deliveryRate = deliveryDue > 0 ? (n(onTime.deliveryOnTime) / deliveryDue) * 100 : 0;
  const perf = [
    { label: 'On-time pickup', rate: pickupRate, done: n(onTime.pickupOnTime), due: pickupDue, color: '#6D4FC2',
      sub: pickupDue > 0 ? 'Picked up by the pickup date' : 'No pickups due yet' },
    { label: 'On-time delivery', rate: deliveryRate, done: n(onTime.deliveryOnTime), due: deliveryDue, color: '#0DB25B',
      sub: deliveryDue > 0 ? 'Delivered by the EDD' : 'No deliveries due yet' },
  ];
  // soft mint cards: caps label, big rate, one line of context
  return (
    <>
      {perf.filter(p => !HIDE_ONTIME_DELIVERY || p.label !== 'On-time delivery').map(p => (
        <div key={p.label} className="min-w-0 rounded-2xl bg-[#F3FCF7] border border-[#DDF5E7] px-5 py-4 flex flex-col justify-center">
          <div className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#047857]">{p.label}</div>
          <div className={`mt-2 text-[28px] font-semibold tracking-[-0.03em] tabular-nums leading-none ${p.due > 0 ? 'text-[#059669]' : 'text-[#94A3B8]'}`}>{p.due > 0 ? `${p.rate.toFixed(1)}%` : '—'}</div>
          <div className="mt-1.5 text-[12.5px] text-[#047857]/80">
            {p.due > 0 ? <><span className="font-semibold tabular-nums">{p.done.toLocaleString('en-IN')}</span> of <span className="tabular-nums">{p.due.toLocaleString('en-IN')}</span> on time</> : p.sub}
          </div>
        </div>
      ))}
    </>
  );
}

export function ShipmentsTab({ ship = {}, fmt, weightSplit = [], couriersSplit = [], courierIcon, attempts = {}, onTime }: { ship?: any; fmt: (v: any) => string; weightSplit?: { range: string; count: number }[]; couriersSplit?: { name: string; value: number }[]; courierIcon?: (n: string) => string | null | undefined; attempts?: { first?: number; second?: number; third?: number; more?: number }; onTime?: OnTimeStats }) {
  const pickupAging = ship.pendingPickupAging ?? SAMPLE_PICKUP_AGING;          // TODO(backend): drop the sample
  const delayedTransit = ship.delayedInTransit ?? SAMPLE_DELAYED_IN_TRANSIT;   // TODO(backend): drop the sample
  const deliveryTat = ship.deliveryTat ?? SAMPLE_DELIVERY_TAT;                 // TODO(backend): drop the sample
  // Delivered shipments by attempt (1 + NDR rounds before delivery); adds up to Delivered
  const attemptRows = [
    { name: '1st attempt delivery', value: n(attempts.first), color: '#0DB25B' },
    { name: '2nd attempt delivery', value: n(attempts.second), color: '#6D4FC2' },
    { name: '3rd attempt delivery', value: n(attempts.third), color: '#F5843B' },
    { name: '> 3rd attempt delivery', value: n(attempts.more), color: '#E8365D' },
  ];

  return (
    <div className="space-y-3">
    {/* On-time pickup / delivery stacked on the left (a row on smaller screens), shipment journey on the right */}
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_220px_220px] gap-3">
      <div className="sm:col-span-2 xl:col-span-1 min-w-0 flex"><PickupDeliveryCard ship={ship} /></div>
      <OnTimeCards onTime={onTime} />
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
