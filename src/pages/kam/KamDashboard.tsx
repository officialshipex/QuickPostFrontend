import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowUpRight, CalendarPlus, ChevronRight, Download, Eye, StickyNote } from 'lucide-react';
import { kamApi } from './kamApi';
import type { HealthStatus, KamDashboard as Dash } from './types';
import { HEALTH_META, ago, inr, num, pct } from './rules';
import { CategoryChip, ContactActions, Delta, ErrorBox, HealthChip, KamPage, RangePicker, Skel, StatCard, card, downloadCsv, ghostBtn, rangeFor, tdCls, thCls, tnum, useLoad } from './ui';
import { useSellerActions } from './actions';

/* KAM Dashboard — answers "who needs me today, who is slipping, and how is my portfolio doing". */

const STATUS_COLORS = { delivered: '#00A86B', inTransit: '#0EA5A4', pendingPickup: '#F59E0B', ndr: '#F97316', rto: '#EF4444', exceptions: '#64748B' };
const STATUS_LABEL = { delivered: 'Delivered', inTransit: 'In transit', pendingPickup: 'Pending pickup', ndr: 'NDR', rto: 'RTO', exceptions: 'Exceptions' };
const HEALTH_ORDER: HealthStatus[] = ['growing', 'healthy', 'attention', 'at_risk', 'inactive', 'dormant'];
const TONE = { critical: '#EF4444', warning: '#F59E0B', neutral: '#64748B' };

export function KamDashboard() {
  const [rk, setRk] = useState('30d');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const range = rangeFor(rk, custom);
  const [gran, setGran] = useState<'day' | 'week' | 'month'>('day');
  const { data, sample, loading, error, reload } = useLoad(() => kamApi.dashboard(range.from, range.to, range.days), [range.from, range.to]);
  const actions = useSellerActions(reload);

  const exportCsv = () => {
    if (!data) return;
    const b = data.business, p = data.portfolio;
    downloadCsv(`kam-dashboard-${range.from}-to-${range.to}`, ['Metric', 'Value'], [
      ['Range', `${range.from} to ${range.to}`], ['Total assigned sellers', p.total], ['Newly assigned', p.newlyAssigned], ['Active', p.active], ['At risk', p.atRisk],
      ['Inactive', p.inactive], ['Retention %', p.retentionPct], ['Total shipments', b.totalShipments], ['Previous period shipments', b.prevTotalShipments],
      ['Total recharge', Math.round(b.totalRecharge)], ['Shipping revenue', Math.round(b.shippingRevenue)], ['Delivery %', b.deliveryPct], ['RTO %', b.rtoPct],
    ]);
  };

  return (
    <KamPage title="KAM Dashboard" subtitle={`Your assigned seller portfolio · ${range.label}`} sample={sample}
      actions={<><RangePicker value={rk} onChange={setRk} custom={custom} onCustom={setCustom} /><button className={ghostBtn} onClick={exportCsv} disabled={!data}><Download className="w-3.5 h-3.5" /> Export</button></>}>
      {error ? <ErrorBox message={error} onRetry={reload} /> : !data || loading ? <DashSkeleton /> : (
        <>
          {/* A — portfolio */}
          <Section title="Portfolio overview">
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
              <StatCard label="Total assigned sellers" value={num(data.portfolio.total)} accent="#475569" to="/admin/kam/sellers" />
              <StatCard label="Newly assigned" value={num(data.portfolio.newlyAssigned)} sub="Last 14 days" accent="#8B5CF6" to="/admin/kam/sellers?tab=new" />
              <StatCard label="Active sellers" value={num(data.portfolio.active)} accent="#00A86B" to="/admin/kam/sellers?tab=active" />
              <StatCard label="At risk" value={num(data.portfolio.atRisk)} sub="Volume down 20%+" accent="#EF4444" to="/admin/kam/sellers?tab=at_risk" />
              <StatCard label="Inactive / dormant" value={num(data.portfolio.inactive)} sub="No shipment 7+ days" accent="#94A3B8" to="/admin/kam/sellers?tab=inactive" />
              <StatCard label="Seller retention" value={pct(data.portfolio.retentionPct)} accent="#0EA5A4" />
            </div>
          </Section>

          {/* B — business */}
          <Section title="Business performance" hint="vs the previous equal period">
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5">
              <StatCard label="Total shipments" value={num(data.business.totalShipments)} sub={<Delta cur={data.business.totalShipments} prev={data.business.prevTotalShipments} />} accent="#00A86B" />
              <StatCard label="Total recharge" value={inr(data.business.totalRecharge)} sub={<Delta cur={data.business.totalRecharge} prev={data.business.prevTotalRecharge} fmt={inr} />} accent="#0EA5A4" />
              <StatCard label="Shipping revenue" value={inr(data.business.shippingRevenue)} sub={<Delta cur={data.business.shippingRevenue} prev={data.business.prevShippingRevenue} fmt={inr} />} accent="#475569" />
              <StatCard label="Today's shipments" value={num(data.business.todayShipments)} sub={`Avg ${num(Math.round(data.business.avgDailyShipments))} / day in range`} accent="#8B5CF6" />
            </div>
            <div className="grid grid-cols-2 gap-2.5 mt-2.5 xl:w-1/2">
              <StatCard label="Delivery %" value={pct(data.business.deliveryPct)} sub={<Delta points cur={data.business.deliveryPct} prev={data.business.prevDeliveryPct} fmt={n => n.toFixed(1)} />} accent="#00A86B" />
              <StatCard label="RTO %" value={pct(data.business.rtoPct)} sub={<Delta points goodWhenUp={false} cur={data.business.rtoPct} prev={data.business.prevRtoPct} fmt={n => n.toFixed(1)} />} accent="#EF4444" />
            </div>
          </Section>

          {/* C — analytics */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
            <div className={`${card} p-4 xl:col-span-2`}>
              <div className="flex items-center justify-between gap-2">
                <PanelTitle title="Shipment trend" hint="Current vs previous period" />
                <div className="flex gap-1 p-0.5 rounded-full bg-[#F1F5F9]">
                  {(['day', 'week', 'month'] as const).map(g => (
                    <button key={g} onClick={() => setGran(g)} className={`h-7 px-3 rounded-full text-[12px] font-semibold capitalize ${gran === g ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#64748B]'}`}>{g === 'day' ? 'Daily' : g === 'week' ? 'Weekly' : 'Monthly'}</button>
                  ))}
                </div>
              </div>
              <TrendChart data={data.trend} gran={gran} />
            </div>
            <HealthPanel dist={data.healthDistribution} />
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
            <StatusPanel dist={data.statusDistribution} />
            <TargetsPanel targets={data.targets} />
            <PriorityPanel items={data.priority} />
          </div>

          {/* E — attention */}
          <div className={`${card} overflow-hidden`}>
            <div className="px-4 pt-4 pb-3 flex items-center justify-between">
              <PanelTitle title="Sellers requiring attention" hint="Biggest volume drops and stopped sellers first" />
              <Link to="/admin/kam/sellers?tab=at_risk" className="text-[12.5px] font-semibold text-[#00A86B] inline-flex items-center gap-0.5">View all <ChevronRight className="w-3.5 h-3.5" /></Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px]">
                <thead className="bg-[#F8FAFC] border-y border-[#EEF2F6]"><tr>
                  {['Seller', 'Prev 7 days', 'Last 7 days', 'Change', 'Last shipment', 'Issue', 'Last contacted', 'Priority', ''].map(h => <th key={h} className={thCls}>{h}</th>)}
                </tr></thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {data.attention.map(s => {
                    const ch = s.shipments.prev7 ? ((s.shipments.last7 - s.shipments.prev7) / s.shipments.prev7) * 100 : null;
                    const pr = s.health.status === 'at_risk' || s.health.status === 'dormant' ? 'High' : 'Medium';
                    return (
                      <tr key={s.id} className="hover:bg-[#FAFBFC]">
                        <td className={tdCls}><Link to={`/admin/kam/sellers/${s.id}`} className="font-semibold text-[#0F172A] hover:text-[#00A86B]">{s.businessName}</Link><div className="text-[11.5px] text-[#94A3B8]">{s.sellerCode}</div></td>
                        <td className={tdCls} style={tnum}>{num(s.shipments.prev7)}</td>
                        <td className={tdCls} style={tnum}>{num(s.shipments.last7)}</td>
                        <td className={tdCls} style={tnum}><span className={ch != null && ch < 0 ? 'text-[#B91C1C] font-semibold' : 'text-[#047857] font-semibold'}>{ch == null ? '—' : `${ch > 0 ? '+' : ''}${ch.toFixed(0)}%`}</span></td>
                        <td className={tdCls}>{ago(s.lastShipmentAt)}</td>
                        <td className={tdCls}><HealthChip h={s.health} withReason /></td>
                        <td className={tdCls}>{ago(s.lastContactedAt)}</td>
                        <td className={tdCls}><span className={`text-[12px] font-semibold ${pr === 'High' ? 'text-[#B91C1C]' : 'text-[#B45309]'}`}>{pr}</span></td>
                        <td className={tdCls}>
                          <div className="flex items-center gap-1.5 justify-end">
                            <ContactActions phone={s.phone} compact />
                            <IconBtn title="Add note" onClick={() => actions.open('note', s)}><StickyNote className="w-3.5 h-3.5" /></IconBtn>
                            <IconBtn title="Schedule follow-up" onClick={() => actions.open('followup', s)}><CalendarPlus className="w-3.5 h-3.5" /></IconBtn>
                            <Link to={`/admin/kam/sellers/${s.id}`} title="View profile" className="w-7 h-7 rounded-full border border-[#E2E8F0] text-[#475569] hover:text-[#00A86B] hover:border-[#00A86B]/40 flex items-center justify-center"><Eye className="w-3.5 h-3.5" /></Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* F — top */}
          <div className={`${card} overflow-hidden`}>
            <div className="px-4 pt-4 pb-3"><PanelTitle title="Top performing sellers" hint="By shipments this month" /></div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px]">
                <thead className="bg-[#F8FAFC] border-y border-[#EEF2F6]"><tr>
                  {['Seller', 'Shipments', 'Growth', 'Recharge', 'Delivery %', 'RTO %', 'Category'].map(h => <th key={h} className={thCls}>{h}</th>)}
                </tr></thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {data.top.map((s, i) => (
                    <tr key={s.id} className="hover:bg-[#FAFBFC]">
                      <td className={tdCls}><div className="flex items-center gap-2.5"><span className="w-5 text-[12px] font-semibold text-[#94A3B8]" style={tnum}>{i + 1}</span><Link to={`/admin/kam/sellers/${s.id}`} className="font-semibold text-[#0F172A] hover:text-[#00A86B]">{s.businessName}</Link></div></td>
                      <td className={tdCls} style={tnum}>{num(s.shipments.thisMonth)}</td>
                      <td className={tdCls} style={tnum}><span className={(s.performance.growthPct ?? 0) >= 0 ? 'text-[#047857]' : 'text-[#B91C1C]'}>{s.performance.growthPct == null ? '—' : `${s.performance.growthPct > 0 ? '+' : ''}${s.performance.growthPct.toFixed(1)}%`}</span></td>
                      <td className={tdCls} style={tnum}>{inr(s.finance.monthlyRecharge)}</td>
                      <td className={tdCls} style={tnum}>{pct(s.performance.deliveryPct)}</td>
                      <td className={tdCls} style={tnum}>{pct(s.performance.rtoPct)}</td>
                      <td className={tdCls}><CategoryChip c={s.category} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {actions.modals}
    </KamPage>
  );
}

export function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="flex items-baseline gap-2 mb-2"><h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#0F172A]">{title}</h2>{hint && <span className="text-[12px] text-[#94A3B8]">{hint}</span>}</div>
      {children}
    </section>
  );
}
export const PanelTitle = ({ title, hint }: { title: string; hint?: string }) => (
  <div><h3 className="text-[14px] font-semibold text-[#0F172A]">{title}</h3>{hint && <p className="text-[12px] text-[#94A3B8]">{hint}</p>}</div>
);
const IconBtn = ({ title, onClick, children }: { title: string; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" title={title} aria-label={title} onClick={onClick} className="w-7 h-7 rounded-full border border-[#E2E8F0] text-[#475569] hover:text-[#00A86B] hover:border-[#00A86B]/40 flex items-center justify-center">{children}</button>
);

function bucket(rows: Dash['trend'], gran: 'day' | 'week' | 'month') {
  if (gran === 'day') return rows.map(r => ({ ...r, label: new Date(r.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) }));
  const map = new Map<string, { label: string; current: number; previous: number }>();
  rows.forEach((r, i) => {
    const d = new Date(r.date);
    const key = gran === 'week' ? `W${Math.floor(i / 7) + 1}` : d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
    const b = map.get(key) || { label: gran === 'week' ? `Week of ${d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}` : key, current: 0, previous: 0 };
    b.current += r.current; b.previous += r.previous; map.set(key, b);
  });
  return [...map.values()];
}

function TrendChart({ data, gran }: { data: Dash['trend']; gran: 'day' | 'week' | 'month' }) {
  const rows = useMemo(() => bucket(data, gran), [data, gran]);
  return (
    <div className="mt-3">
      <div className="flex items-center gap-4 text-[12px] text-[#475569] mb-1">
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-[2px] rounded bg-[#00A86B]" /> Current period</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-[2px] rounded bg-[#94A3B8]" /> Previous period</span>
      </div>
      <div className="h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <defs><linearGradient id="kamCur" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#00A86B" stopOpacity={0.16} /><stop offset="100%" stopColor="#00A86B" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid vertical={false} stroke="#F1F5F9" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} tickLine={false} axisLine={false} minTickGap={24} />
            <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} tickLine={false} axisLine={false} width={48} tickFormatter={v => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v))} />
            <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} formatter={(v, n) => [Number(v).toLocaleString('en-IN'), n === 'current' ? 'Current' : 'Previous']} />
            <Area type="monotone" dataKey="previous" stroke="#94A3B8" strokeWidth={2} strokeDasharray="4 4" fill="none" dot={false} />
            <Area type="monotone" dataKey="current" stroke="#00A86B" strokeWidth={2} fill="url(#kamCur)" dot={false} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function HealthPanel({ dist }: { dist: Dash['healthDistribution'] }) {
  const nav = useNavigate();
  const total = Object.values(dist).reduce((a, b) => a + b, 0) || 1;
  const tabFor: Record<HealthStatus, string> = { growing: 'active', healthy: 'active', attention: 'at_risk', at_risk: 'at_risk', inactive: 'inactive', dormant: 'dormant' };
  return (
    <div className={`${card} p-4`}>
      <PanelTitle title="Seller health" hint="Rule-based, from shipment activity" />
      <div className="mt-3 flex h-2.5 rounded-full overflow-hidden gap-[2px]">
        {HEALTH_ORDER.map(h => dist[h] > 0 && <div key={h} style={{ width: `${(dist[h] / total) * 100}%`, background: HEALTH_META[h].color }} />)}
      </div>
      <div className="mt-3 divide-y divide-[#F1F5F9]">
        {HEALTH_ORDER.map(h => (
          <button key={h} onClick={() => nav(`/admin/kam/sellers?tab=${tabFor[h]}&health=${h}`)} className="w-full flex items-center justify-between py-2 text-left group">
            <span className="inline-flex items-center gap-2 text-[13px] text-[#334155]"><span className="w-2 h-2 rounded-full" style={{ background: HEALTH_META[h].color }} />{HEALTH_META[h].label}</span>
            <span className="inline-flex items-center gap-2 text-[13px]" style={tnum}><span className="font-semibold text-[#0F172A]">{dist[h]}</span><span className="w-10 text-right text-[#94A3B8]">{((dist[h] / total) * 100).toFixed(0)}%</span><ChevronRight className="w-3.5 h-3.5 text-[#CBD5E1] group-hover:text-[#00A86B]" /></span>
          </button>
        ))}
      </div>
    </div>
  );
}

function StatusPanel({ dist }: { dist: Dash['statusDistribution'] }) {
  const rows = (Object.keys(STATUS_LABEL) as (keyof typeof STATUS_LABEL)[]).map(k => ({ k, name: STATUS_LABEL[k], value: dist[k], color: STATUS_COLORS[k] }));
  const total = rows.reduce((a, r) => a + r.value, 0);
  const [hover, setHover] = useState<number | null>(null);
  const h = hover != null ? rows[hover] : null;
  return (
    <div className={`${card} p-4`}>
      <PanelTitle title="Shipment status" hint="Shipments in the selected range" />
      <div className="mt-2 flex items-center gap-4">
        <div className="relative w-[132px] h-[132px] shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={rows} dataKey="value" innerRadius={44} outerRadius={64} paddingAngle={1.5} stroke="#fff" strokeWidth={2} onMouseEnter={(_, i) => setHover(i)} onMouseLeave={() => setHover(null)} isAnimationActive>
                {rows.map((r, i) => <Cell key={r.k} fill={r.color} opacity={hover == null || hover === i ? 1 : 0.35} />)}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-[16px] font-semibold text-[#0F172A]" style={tnum}>{num(h ? h.value : total)}</span>
            <span className="text-[10.5px] text-[#94A3B8]">{h ? h.name : 'Total'}</span>
          </div>
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          {rows.map((r, i) => (
            <div key={r.k} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className="flex items-center justify-between text-[12.5px]">
              <span className="inline-flex items-center gap-2 text-[#475569] truncate"><span className="w-2 h-2 rounded-sm shrink-0" style={{ background: r.color }} />{r.name}</span>
              <span className="text-[#0F172A] font-semibold" style={tnum}>{total ? ((r.value / total) * 100).toFixed(1) : 0}%</span>
            </div>
          ))}
        </div>
      </div>
      <Link to="/admin/kam/shipments" className="mt-3 inline-flex items-center gap-0.5 text-[12.5px] font-semibold text-[#00A86B]">Open shipments <ChevronRight className="w-3.5 h-3.5" /></Link>
    </div>
  );
}

function TargetsPanel({ targets }: { targets: Dash['targets'] }) {
  const fmt = (v: number, u: string) => (u === 'inr' ? inr(v) : u === 'pct' ? pct(v) : num(Math.round(v)));
  return (
    <div className={`${card} p-4`}>
      <PanelTitle title="Monthly target achievement" hint="Set by Admin" />
      <div className="mt-3 space-y-3.5">
        {targets.map(t => {
          const p = t.target ? Math.min(100, (t.achieved / t.target) * 100) : 0;
          const color = p >= 90 ? '#00A86B' : p >= 60 ? '#F59E0B' : '#EF4444';
          return (
            <div key={t.key}>
              <div className="flex items-baseline justify-between text-[12.5px]">
                <span className="text-[#334155] font-medium">{t.label}</span>
                <span className="text-[#64748B]" style={tnum}><span className="font-semibold text-[#0F172A]">{fmt(t.achieved, t.unit)}</span> / {fmt(t.target, t.unit)}</span>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-[#F1F5F9] overflow-hidden"><div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${p}%`, background: color }} /></div>
              <div className="mt-0.5 text-right text-[11px] font-semibold" style={{ color, ...tnum }}>{p.toFixed(0)}%</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PriorityPanel({ items }: { items: Dash['priority'] }) {
  return (
    <div className={`${card} p-4`}>
      <PanelTitle title="Priority actions" hint="Open the filtered list" />
      <div className="mt-2 divide-y divide-[#F1F5F9]">
        {items.map(it => (
          <Link key={it.key} to={it.to} className="flex items-center justify-between py-2 group">
            <span className="inline-flex items-center gap-2 text-[13px] text-[#334155]"><span className="w-1.5 h-4 rounded-full" style={{ background: it.count ? TONE[it.tone] : '#E2E8F0' }} />{it.label}</span>
            <span className="inline-flex items-center gap-1.5"><span className={`text-[13px] font-semibold ${it.count ? 'text-[#0F172A]' : 'text-[#CBD5E1]'}`} style={tnum}>{it.count}</span><ArrowUpRight className="w-3.5 h-3.5 text-[#CBD5E1] group-hover:text-[#00A86B]" /></span>
          </Link>
        ))}
      </div>
    </div>
  );
}

function DashSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">{Array.from({ length: 6 }).map((_, i) => <Skel key={i} className="h-[86px]" />)}</div>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5">{Array.from({ length: 4 }).map((_, i) => <Skel key={i} className="h-[86px]" />)}</div>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3"><Skel className="h-[300px] xl:col-span-2" /><Skel className="h-[300px]" /></div>
    </div>
  );
}
