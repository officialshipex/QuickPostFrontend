import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowLeft, BadgePercent, CalendarPlus, ChevronRight, Siren, StickyNote } from 'lucide-react';
import { kamApi } from './kamApi';
import type { KamSeller, TimelineEvent } from './types';
import { ago, fmtDate, fmtDateTime, inr, num, pct } from './rules';
import { CategoryChip, ContactActions, Empty, ErrorBox, HealthChip, KamPage, Skel, StatCard, StatusChip, TableSkeleton, Tabs, card, ghostBtn, primaryBtn, tdCls, thCls, tnum, useLoad } from './ui';
import { useSellerActions } from './actions';
import { ShipmentsTable } from './KamShipments';
import { PanelTitle } from './KamDashboard';

type Tab = 'overview' | 'shipments' | 'analytics' | 'wallet' | 'cod' | 'rates' | 'support' | 'communication' | 'timeline';
const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: 'Overview' }, { key: 'shipments', label: 'Shipments' }, { key: 'analytics', label: 'Analytics' }, { key: 'wallet', label: 'Wallet' },
  { key: 'cod', label: 'COD remittance' }, { key: 'rates', label: 'Rate card' }, { key: 'support', label: 'Support' }, { key: 'communication', label: 'Communication' }, { key: 'timeline', label: 'Timeline' },
];

export function KamSellerProfile() {
  const { id = '' } = useParams();
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as Tab) || 'overview';
  const { data: s, sample, loading, error, reload } = useLoad(() => kamApi.seller(id), [id]);
  const [noteTick, setNoteTick] = useState(0);
  const actions = useSellerActions(() => { reload(); setNoteTick(t => t + 1); });

  return (
    <KamPage title={s?.businessName || 'Seller profile'} sample={sample}
      subtitle={s ? `${s.sellerCode} · ${s.city}, ${s.state}` : undefined}
      actions={<Link to="/admin/kam/sellers" className={ghostBtn}><ArrowLeft className="w-3.5 h-3.5" /> My sellers</Link>}>
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !s ? <Skel className="h-[180px]" /> : !s ? (
        <div className={card}><Empty title="Seller not found" hint="This seller is not in your portfolio, or the link is wrong." /></div>
      ) : (
        <>
          <Header s={s} onAction={k => actions.open(k, s, s.shipments.thisMonth)} />
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
            <StatCard label="Lifetime shipments" value={num(s.shipments.lifetime)} accent="#475569" />
            <StatCard label="Since KAM assignment" value={num(s.shipments.sinceAssignment)} sub={`Assigned ${fmtDate(s.kamAssignedAt)}`} accent="#8B5CF6" />
            <StatCard label="This month" value={num(s.shipments.thisMonth)} sub={s.performance.growthPct == null ? '—' : <span className={s.performance.growthPct >= 0 ? 'text-[#047857]' : 'text-[#B91C1C]'}>{s.performance.growthPct >= 0 ? '▲' : '▼'} {Math.abs(s.performance.growthPct).toFixed(1)}% vs last month</span>} accent="#00A86B" />
            <StatCard label="Monthly recharge" value={inr(s.finance.monthlyRecharge)} sub={`Last ${ago(s.finance.lastRechargeAt).toLowerCase()}`} accent="#0EA5A4" />
            <StatCard label="Wallet balance" value={inr(s.finance.walletBalance)} sub={`Pending COD ${inr(s.finance.pendingCod)}`} accent={s.finance.walletBalance < 1000 ? '#EF4444' : '#F59E0B'} />
          </div>
          <Tabs tabs={TABS} value={tab} onChange={k => { const n = new URLSearchParams(sp); n.set('tab', k); setSp(n, { replace: true }); }} />
          {tab === 'overview' && <Overview s={s} noteTick={noteTick} onNote={() => actions.open('note', s)} />}
          {tab === 'shipments' && <ShipmentsTable sellerId={s.id} />}
          {tab === 'analytics' && <Analytics s={s} />}
          {tab === 'wallet' && <Wallet s={s} />}
          {tab === 'cod' && <Cod s={s} />}
          {tab === 'rates' && <Rates s={s} onRequest={() => actions.open('request', s, s.shipments.thisMonth)} />}
          {tab === 'support' && <Support s={s} onEscalate={() => actions.open('escalation', s)} />}
          {tab === 'communication' && <Communication s={s} />}
          {tab === 'timeline' && <Timeline s={s} />}
        </>
      )}
      {actions.modals}
    </KamPage>
  );
}

function Header({ s, onAction }: { s: KamSeller; onAction: (k: 'note' | 'followup' | 'escalation' | 'request') => void }) {
  const info: [string, React.ReactNode][] = [
    ['Contact person', s.contactPerson], ['Mobile', <span style={tnum}>+91 {s.phone}</span>], ['Email', s.email],
    ['KYC', <span className={s.kycStatus === 'verified' ? 'text-[#047857] font-semibold' : 'text-[#B45309] font-semibold'}>{s.kycStatus === 'verified' ? 'Verified' : s.kycStatus === 'pending' ? 'Pending' : 'Rejected'}</span>],
    ['Joined', fmtDate(s.joinedAt)], ['KAM since', fmtDate(s.kamAssignedAt)], ['Original sales exec', s.originalSalesExec], ['Current KAM', s.currentKam],
  ];
  return (
    <div className={`${card} p-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] text-[#047857] text-[15px] font-semibold flex items-center justify-center shrink-0">{s.businessName.slice(0, 2).toUpperCase()}</div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><span className="text-[15px] font-semibold text-[#0F172A]">{s.registeredName}</span><CategoryChip c={s.category} /></div>
            <div className="mt-1"><HealthChip h={s.health} /> <span className="ml-1 text-[12px] text-[#64748B]">{s.health.reason}</span></div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ContactActions phone={s.phone} />
          <button className={ghostBtn} onClick={() => onAction('note')}><StickyNote className="w-3.5 h-3.5" /> Note</button>
          <button className={ghostBtn} onClick={() => onAction('followup')}><CalendarPlus className="w-3.5 h-3.5" /> Follow-up</button>
          <button className={ghostBtn} onClick={() => onAction('escalation')}><Siren className="w-3.5 h-3.5" /> Escalate</button>
          <button className={primaryBtn} onClick={() => onAction('request')}><BadgePercent className="w-3.5 h-3.5" /> Special pricing</button>
        </div>
      </div>
      <div className="mt-4 pt-3 border-t border-[#F1F5F9] grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-2.5">
        {info.map(([k, v]) => <div key={k} className="min-w-0"><div className="text-[11.5px] text-[#94A3B8]">{k}</div><div className="text-[13px] text-[#0F172A] truncate">{v}</div></div>)}
      </div>
    </div>
  );
}

function Overview({ s, noteTick, onNote }: { s: KamSeller; noteTick: number; onNote: () => void }) {
  const notes = useLoad(() => kamApi.notes(s.id), [s.id, noteTick]);
  const rows: [string, React.ReactNode][] = [
    ['Business name', s.businessName], ['Registered name', s.registeredName], ['Location', `${s.city}, ${s.state}`],
    ['Account status', 'Active'], ['KYC status', s.kycStatus], ['Connected channels', 'Shopify · Manual'],
    ['Assigned services', 'Auto Secure · Early COD'], ['Preferences', 'Prefers WhatsApp, 11 AM – 6 PM'],
    ['Shipments at assignment', num(s.shipmentCountAtAssignment)], ['Delivery % / RTO %', `${pct(s.performance.deliveryPct)} / ${pct(s.performance.rtoPct)}`],
  ];
  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
      <div className={`${card} p-4 xl:col-span-2`}>
        <PanelTitle title="Business information" />
        <dl className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-x-8">
          {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2 border-b border-[#F1F5F9] text-[13px]"><dt className="text-[#64748B]">{k}</dt><dd className="text-[#0F172A] text-right capitalize-first">{v}</dd></div>)}
        </dl>
        <p className="mt-2 text-[11.5px] text-[#94A3B8]">TODO(backend): channels, services and pickup locations come from the seller profile API.</p>
      </div>
      <div className={`${card} p-4`}>
        <div className="flex items-center justify-between"><PanelTitle title="Notes & commitments" /><button onClick={onNote} className="text-[12.5px] font-semibold text-[#00A86B]">+ Add</button></div>
        <div className="mt-2 space-y-2">
          {(notes.data as { at: string; text: string; by: string }[] | null)?.length ? (notes.data as { at: string; text: string; by: string }[]).map((n, i) => (
            <div key={i} className="rounded-xl bg-[#F8FAFC] border border-[#EEF2F6] p-3"><p className="text-[13px] text-[#0F172A] whitespace-pre-wrap">{n.text}</p><p className="mt-1 text-[11.5px] text-[#94A3B8]">{n.by} · {fmtDateTime(n.at)}</p></div>
          )) : <p className="text-[12.5px] text-[#94A3B8] py-6 text-center">No notes yet</p>}
        </div>
      </div>
    </div>
  );
}

function Analytics({ s }: { s: KamSeller }) {
  const ships = useLoad(() => kamApi.shipments({ sellerId: s.id, limit: 500 }), [s.id]);
  const rows = ships.data?.rows || [];
  const by = (f: (x: (typeof rows)[number]) => string) => Object.entries(rows.reduce<Record<string, number>>((a, x) => { a[f(x)] = (a[f(x)] || 0) + 1; return a; }, {})).map(([name, value]) => ({ name, value }));
  const couriers = by(x => x.courier).sort((a, b) => b.value - a.value);
  const zones = by(x => `Zone ${x.zone}`).sort((a, b) => a.name.localeCompare(b.name));
  const pay = by(x => (x.paymentMode === 'cod' ? 'COD' : 'Prepaid'));
  const weights = by(x => (x.weightKg <= 0.5 ? '0–0.5 kg' : x.weightKg <= 1 ? '0.5–1 kg' : x.weightKg <= 2 ? '1–2 kg' : '2 kg+')).sort((a, b) => a.name.localeCompare(b.name));
  const prePost = [{ name: 'Before KAM (avg / month)', value: Math.round(s.shipmentCountAtAssignment / 3) }, { name: 'After KAM (this month)', value: s.shipments.thisMonth }];
  if (ships.loading) return <Skel className="h-[260px]" />;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <StatCard label="Delivery %" value={pct(s.performance.deliveryPct)} accent="#00A86B" />
        <StatCard label="RTO %" value={pct(s.performance.rtoPct)} accent="#EF4444" />
        <StatCard label="NDR %" value={pct(s.performance.ndrPct)} accent="#F97316" />
        <StatCard label="Last 7 vs previous 7" value={`${num(s.shipments.last7)} / ${num(s.shipments.prev7)}`} sub={s.health.reason} accent="#475569" />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        <ChartCard title="Pre vs post KAM assignment"><Bars data={prePost} /></ChartCard>
        <ChartCard title="Courier-wise shipments" hint="Recent shipments"><Bars data={couriers} /></ChartCard>
        <ChartCard title="Zone distribution"><Bars data={zones} /></ChartCard>
        <ChartCard title="Weight slab distribution"><Bars data={weights} /></ChartCard>
        <ChartCard title="Prepaid vs COD"><Donut data={pay} /></ChartCard>
      </div>
    </div>
  );
}
const ChartCard = ({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) => <div className={`${card} p-4`}><PanelTitle title={title} hint={hint} /><div className="mt-3 h-[200px]">{children}</div></div>;
export function Bars({ data, color = '#00A86B' }: { data: { name: string; value: number }[]; color?: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#F1F5F9" />
        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} interval={0} />
        <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip cursor={{ fill: '#F8FAFC' }} contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} formatter={v => [Number(v).toLocaleString('en-IN'), 'Shipments']} />
        <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} maxBarSize={36} />
      </BarChart>
    </ResponsiveContainer>
  );
}
function Donut({ data }: { data: { name: string; value: number }[] }) {
  const colors = ['#00A86B', '#F59E0B']; const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <div className="h-full flex items-center gap-6">
      <div className="w-[170px] h-full"><ResponsiveContainer><PieChart><Pie data={data} dataKey="value" innerRadius={50} outerRadius={75} paddingAngle={2} stroke="#fff">{data.map((d, i) => <Cell key={d.name} fill={colors[i % 2]} />)}</Pie></PieChart></ResponsiveContainer></div>
      <div className="space-y-2">{data.map((d, i) => <div key={d.name} className="text-[13px] flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: colors[i % 2] }} /><span className="text-[#475569] w-16">{d.name}</span><span className="font-semibold text-[#0F172A]" style={tnum}>{total ? ((d.value / total) * 100).toFixed(0) : 0}%</span></div>)}</div>
    </div>
  );
}

const CAT_LABEL: Record<string, string> = { recharge: 'Recharge', shipping: 'Shipping charges', refund: 'Refund', cashback: 'Cashback', rto: 'RTO charges', weight: 'Weight discrepancy', cod_adjust: 'COD adjustment' };
function Wallet({ s }: { s: KamSeller }) {
  const t = useLoad(() => kamApi.transactions(s), [s.id]);
  const [f, setF] = useState<'all' | 'credit' | 'debit'>('all');
  const rows = (t.data || []).filter(x => f === 'all' || x.type === f);
  return (
    <div className={`${card} overflow-hidden`}>
      <div className="p-3 flex items-center justify-between border-b border-[#EEF2F6]">
        <span className="text-[13px] text-[#475569]">Balance <span className="font-semibold text-[#0F172A]" style={tnum}>{inr(s.finance.walletBalance)}</span> · read-only</span>
        <Tabs tabs={[{ key: 'all', label: 'All' }, { key: 'credit', label: 'Credits' }, { key: 'debit', label: 'Debits' }]} value={f} onChange={setF} />
      </div>
      {t.loading ? <TableSkeleton /> : t.error ? <div className="p-4"><ErrorBox message={t.error} onRetry={t.reload} /></div> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[720px]">
          <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['Date', 'Type', 'Reference', 'Amount', 'Balance after'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#F1F5F9]">{rows.map(x => (
            <tr key={x.id}><td className={tdCls}>{fmtDateTime(x.at)}</td><td className={tdCls}>{CAT_LABEL[x.category]}</td><td className={`${tdCls} text-[#64748B]`}>{x.ref}</td>
              <td className={`${tdCls} font-semibold ${x.type === 'credit' ? 'text-[#047857]' : 'text-[#0F172A]'}`} style={tnum}>{x.type === 'credit' ? '+' : '−'}{inr(x.amount)}</td><td className={tdCls} style={tnum}>{inr(x.balanceAfter)}</td></tr>
          ))}</tbody>
        </table></div>
      )}
    </div>
  );
}

function Cod({ s }: { s: KamSeller }) {
  const c = useLoad(() => kamApi.cod(s), [s.id]);
  if (c.loading || !c.data) return c.error ? <ErrorBox message={c.error} onRetry={c.reload} /> : <Skel className="h-[200px]" />;
  const d = c.data;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
        <StatCard label="Total COD collected" value={inr(d.collected)} accent="#475569" />
        <StatCard label="Pending remittance" value={inr(d.pending)} accent="#F59E0B" />
        <StatCard label="Released" value={inr(d.released)} accent="#00A86B" />
        <StatCard label="On hold" value={inr(d.hold)} accent={d.hold ? '#EF4444' : '#94A3B8'} />
        <StatCard label="Next expected" value={fmtDate(d.nextDate)} accent="#0EA5A4" />
      </div>
      <div className={`${card} overflow-hidden`}>
        <div className="px-4 pt-4 pb-3"><PanelTitle title="Settlement history" /></div>
        <table className="w-full"><thead className="bg-[#F8FAFC] border-y border-[#EEF2F6]"><tr>{['Date', 'UTR', 'Shipments', 'Amount', 'Status'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#F1F5F9]">{d.settlements.map(x => <tr key={x.id}><td className={tdCls}>{fmtDate(x.at)}</td><td className={`${tdCls} text-[#64748B]`} style={tnum}>{x.utr}</td><td className={tdCls} style={tnum}>{num(x.shipments)}</td><td className={`${tdCls} font-semibold`} style={tnum}>{inr(x.amount)}</td><td className={tdCls}><StatusChip s={x.status === 'paid' ? 'completed' : x.status === 'hold' ? 'rejected' : 'pending'} /></td></tr>)}</tbody></table>
      </div>
    </div>
  );
}

function Rates({ s, onRequest }: { s: KamSeller; onRequest: () => void }) {
  const r = useLoad(() => kamApi.rateCard(s.id), [s.id]);
  const req = useLoad(() => kamApi.requests(), []);
  const mine = (req.data || []).filter(x => x.sellerId === s.id);
  return (
    <div className="space-y-3">
      <div className={`${card} overflow-hidden`}>
        <div className="px-4 pt-4 pb-3 flex items-center justify-between"><PanelTitle title="Applicable rate card" hint="Forward rate per 0.5 kg, by zone · read-only" /><button onClick={onRequest} className={ghostBtn}><BadgePercent className="w-3.5 h-3.5" /> Request special pricing</button></div>
        {r.loading ? <TableSkeleton rows={4} /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[760px]">
            <thead className="bg-[#F8FAFC] border-y border-[#EEF2F6]"><tr>{['Courier', 'Mode', 'Zone A', 'Zone B', 'Zone C', 'Zone D', 'Zone E', 'Addl. 0.5 kg', 'RTO', 'COD charge'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#F1F5F9]">{(r.data || []).map(x => (
              <tr key={x.courier}><td className={`${tdCls} font-semibold text-[#0F172A]`}>{x.courier}</td><td className={tdCls}>{x.mode}</td>
                {(['A', 'B', 'C', 'D', 'E'] as const).map(z => <td key={z} className={tdCls} style={tnum}>{inr(x.zones[z])}</td>)}
                <td className={tdCls} style={tnum}>{inr(x.addlPerHalfKg)}</td><td className={tdCls}>{x.rtoPct}% of forward</td><td className={tdCls}>{x.codCharge}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
      <div className={`${card} p-4`}>
        <PanelTitle title="Special pricing history" />
        {mine.length ? <div className="mt-2 divide-y divide-[#F1F5F9]">{mine.map(x => <div key={x.id} className="py-2.5 flex items-center justify-between gap-3 text-[13px]"><div><div className="text-[#0F172A] font-medium">{x.requestedPricing}</div><div className="text-[11.5px] text-[#94A3B8]">Requested {fmtDate(x.createdAt)} · {x.validity}</div></div><StatusChip s={x.status} /></div>)}</div>
          : <p className="mt-2 text-[12.5px] text-[#94A3B8]">No special pricing requested for this seller.</p>}
      </div>
    </div>
  );
}

function Support({ s, onEscalate }: { s: KamSeller; onEscalate: () => void }) {
  const t = useLoad(() => kamApi.tickets(s), [s.id]);
  const e = useLoad(() => kamApi.escalations(), []);
  const escs = (e.data || []).filter(x => x.sellerId === s.id);
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
      <div className={`${card} overflow-hidden`}>
        <div className="px-4 pt-4 pb-3"><PanelTitle title="Support tickets" hint="Raised by the seller" /></div>
        {t.loading ? <TableSkeleton rows={3} /> : <table className="w-full"><thead className="bg-[#F8FAFC] border-y border-[#EEF2F6]"><tr>{['Ticket', 'Department', 'SLA', 'Status'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#F1F5F9]">{(t.data || []).map(x => {
            const breached = !x.resolvedAt && new Date(x.slaDueAt) < new Date();
            return <tr key={x.id}><td className={tdCls}><div className="font-semibold text-[#0F172A]">{x.ticketNo}</div><div className="text-[11.5px] text-[#94A3B8]">{x.subject}</div></td><td className={tdCls}>{x.department}</td>
              <td className={tdCls}><span className={breached ? 'text-[#B91C1C] font-semibold' : ''}>{x.resolvedAt ? `Resolved ${fmtDate(x.resolvedAt)}` : breached ? 'Breached' : `Due ${fmtDateTime(x.slaDueAt)}`}</span></td><td className={tdCls}><StatusChip s={x.status} /></td></tr>;
          })}</tbody></table>}
      </div>
      <div className={`${card} overflow-hidden`}>
        <div className="px-4 pt-4 pb-3 flex items-center justify-between"><PanelTitle title="Escalations" hint="Raised by you" /><button onClick={onEscalate} className="text-[12.5px] font-semibold text-[#00A86B]">+ Raise</button></div>
        {escs.length === 0 ? <Empty title="No escalations" hint="Raise one when an issue needs another team." /> : (
          <div className="divide-y divide-[#F1F5F9] border-t border-[#EEF2F6]">{escs.map(x => (
            <Link key={x.id} to={`/admin/kam/escalations?open=${x.id}`} className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAFBFC]">
              <div className="min-w-0"><div className="text-[13px] font-semibold text-[#0F172A]">{x.ticketNo} · {x.category}</div><div className="text-[11.5px] text-[#94A3B8] truncate">{x.department} · {fmtDateTime(x.createdAt)}</div></div>
              <span className="flex items-center gap-1.5"><StatusChip s={x.status} /><ChevronRight className="w-3.5 h-3.5 text-[#CBD5E1]" /></span>
            </Link>
          ))}</div>
        )}
      </div>
    </div>
  );
}

const fmtDur = (sec: number | null) => (sec == null ? '—' : `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, '0')}s`);
function Communication({ s }: { s: KamSeller }) {
  const c = useLoad(() => kamApi.calls(s.id), [s.id]);
  const f = useLoad(() => kamApi.followUps(), []);
  const fus = (f.data || []).filter(x => x.sellerId === s.id);
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
      <div className={`${card} overflow-hidden`}>
        <div className="px-4 pt-4 pb-3"><PanelTitle title="Calls & WhatsApp" hint="Durations come from the calling system" /></div>
        {c.loading ? <TableSkeleton rows={3} /> : (c.data || []).length === 0 ? <Empty title="No communication logged" /> : (
          <table className="w-full"><thead className="bg-[#F8FAFC] border-y border-[#EEF2F6]"><tr>{['When', 'Channel', 'Duration', 'Outcome'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#F1F5F9]">{(c.data || []).map(x => <tr key={x.id}><td className={tdCls}>{fmtDateTime(x.at)}</td><td className={`${tdCls} capitalize`}>{x.channel === 'call' ? `${x.direction} call` : 'WhatsApp'}</td><td className={tdCls} style={tnum}>{fmtDur(x.durationSec)}</td><td className={tdCls}>{x.outcome}</td></tr>)}</tbody></table>
        )}
      </div>
      <div className={`${card} overflow-hidden`}>
        <div className="px-4 pt-4 pb-3"><PanelTitle title="Follow-ups" /></div>
        {fus.length === 0 ? <Empty title="No follow-ups" /> : <div className="divide-y divide-[#F1F5F9] border-t border-[#EEF2F6]">{fus.map(x => (
          <div key={x.id} className="px-4 py-3 flex items-center justify-between gap-3"><div className="min-w-0"><div className="text-[13px] text-[#0F172A]">{x.remarks}</div><div className="text-[11.5px] text-[#94A3B8]">{fmtDateTime(x.dueAt)} · {x.channel}{x.outcomeRemarks ? ` · ${x.outcomeRemarks}` : ''}</div></div><StatusChip s={x.status} /></div>
        ))}</div>}
      </div>
    </div>
  );
}

const KIND_COLOR: Record<TimelineEvent['kind'], string> = { onboarding: '#475569', kyc: '#0EA5A4', recharge: '#0EA5A4', shipment: '#00A86B', milestone: '#00A86B', assignment: '#8B5CF6', pricing: '#F59E0B', escalation: '#EF4444', communication: '#64748B' };
function Timeline({ s }: { s: KamSeller }) {
  const t = useLoad(() => kamApi.timeline(s), [s.id]);
  const [kind, setKind] = useState<string>('');
  const kinds = useMemo(() => [...new Set((t.data || []).map(e => e.kind))], [t.data]);
  const rows = (t.data || []).filter(e => !kind || e.kind === kind);
  return (
    <div className={`${card} p-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PanelTitle title="Activity timeline" />
        <select value={kind} onChange={e => setKind(e.target.value)} className="h-9 px-3 rounded-full border border-[#E2E8F0] text-[12.5px] text-[#334155] capitalize"><option value="">All activity</option>{kinds.map(k => <option key={k} value={k}>{k}</option>)}</select>
      </div>
      {t.loading ? <TableSkeleton rows={4} /> : (
        <ol className="mt-4 relative ml-2 border-l border-[#E2E8F0]">
          {rows.map((e, i) => (
            <li key={i} className="pl-5 pb-4 relative">
              <span className="absolute -left-[5px] top-1.5 w-[9px] h-[9px] rounded-full ring-2 ring-white" style={{ background: KIND_COLOR[e.kind] }} />
              <div className="text-[13px] font-semibold text-[#0F172A]">{e.title}</div>
              <div className="text-[12px] text-[#64748B]">{e.detail ? `${e.detail} · ` : ''}{fmtDateTime(e.at)}</div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
