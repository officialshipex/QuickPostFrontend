import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { kamApi } from './kamApi';
import type { HealthStatus, SellerCategory } from './types';
import { CATEGORY_META, HEALTH_META, num, pct } from './rules';
import { CategoryChip, ErrorBox, HealthChip, KamPage, Skel, StatCard, Tabs, card, tdCls, thCls, tnum, useLoad } from './ui';
import { Bars } from './KamSellerProfile';
import { PanelTitle } from './KamDashboard';

type Tab = 'shipments' | 'health' | 'growth' | 'courier';
const H: HealthStatus[] = ['growing', 'healthy', 'attention', 'at_risk', 'inactive', 'dormant'];
const C: SellerCategory[] = ['bronze', 'silver', 'gold', 'platinum', 'enterprise'];

export function KamAnalytics() {
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as Tab) || 'shipments';
  const sellers = useLoad(() => kamApi.sellers({ limit: 1000 }), []);
  const ships = useLoad(() => kamApi.shipments({ limit: 1000 }), []);
  const S = sellers.data?.rows || [];
  const agg = useMemo(() => {
    const last7 = S.reduce((a, s) => a + s.shipments.last7, 0), prev7 = S.reduce((a, s) => a + s.shipments.prev7, 0);
    const month = S.reduce((a, s) => a + s.shipments.thisMonth, 0), lastMonth = S.reduce((a, s) => a + s.shipments.lastMonth, 0);
    const growers = [...S].filter(s => s.performance.growthPct != null).sort((a, b) => (b.performance.growthPct! - a.performance.growthPct!));
    return { last7, prev7, month, lastMonth, growers };
  }, [S]);
  const couriers = useMemo(() => {
    const m = new Map<string, { total: number; delivered: number; rto: number; ndr: number; delayed: number }>();
    (ships.data?.rows || []).forEach(x => {
      const c = m.get(x.courier) || { total: 0, delivered: 0, rto: 0, ndr: 0, delayed: 0 };
      c.total++; if (x.status === 'delivered') c.delivered++; if (x.status === 'rto') c.rto++; if (x.status === 'ndr') c.ndr++; if (x.delayed) c.delayed++; m.set(x.courier, c);
    });
    return [...m.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.total - a.total);
  }, [ships.data]);

  const loading = sellers.loading || !sellers.data;
  return (
    <KamPage title="Seller Analytics" subtitle="How your portfolio is moving" sample={sellers.sample}>
      <Tabs tabs={[{ key: 'shipments', label: 'Shipment analytics' }, { key: 'health', label: 'Seller health' }, { key: 'growth', label: 'Growth & retention' }, { key: 'courier', label: 'Courier performance' }]} value={tab} onChange={k => setSp({ tab: k })} />
      {sellers.error ? <ErrorBox message={sellers.error} onRetry={sellers.reload} /> : loading ? <Skel className="h-[300px]" /> : (
        <>
          {tab === 'shipments' && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                <StatCard label="Last 7 days" value={num(agg.last7)} sub={agg.prev7 ? `${(((agg.last7 - agg.prev7) / agg.prev7) * 100).toFixed(1)}% vs previous 7` : undefined} accent="#00A86B" />
                <StatCard label="This month" value={num(agg.month)} sub={agg.lastMonth ? `Last month ${num(agg.lastMonth)}` : undefined} accent="#0EA5A4" />
                <StatCard label="Avg per seller / month" value={num(Math.round(agg.month / Math.max(1, S.length)))} accent="#475569" />
                <StatCard label="Sellers shipping today" value={num(S.filter(s => s.shipments.today > 0).length)} sub={`of ${S.length}`} accent="#8B5CF6" />
              </div>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                <div className={`${card} p-4`}><PanelTitle title="Sellers by category" hint="Monthly shipments: Bronze < 500 · Silver < 1,000 · Gold < 3,000 · Platinum < 5,000 · Enterprise 5,000+" /><div className="mt-3 h-[220px]"><Bars data={C.map(c => ({ name: CATEGORY_META[c].label, value: S.filter(s => s.category === c).length }))} color="#475569" /></div></div>
                <div className={`${card} p-4`}><PanelTitle title="Top sellers by monthly volume" /><div className="mt-3 h-[220px]"><Bars data={[...S].sort((a, b) => b.shipments.thisMonth - a.shipments.thisMonth).slice(0, 8).map(s => ({ name: s.businessName.split(' ')[0], value: s.shipments.thisMonth }))} /></div></div>
              </div>
            </>
          )}
          {tab === 'health' && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
                {H.map(h => <StatCard key={h} label={HEALTH_META[h].label} value={S.filter(s => s.health.status === h).length} accent={HEALTH_META[h].color} to={`/admin/kam/sellers?health=${h}`} />)}
              </div>
              <div className={`${card} p-4 text-[12.5px] text-[#475569] leading-6`}>
                <PanelTitle title="How health is decided" />
                <ul className="mt-2 list-disc pl-5">
                  <li><b>Dormant</b>: no shipment for 30+ days · <b>Inactive</b>: no shipment for 7+ days (checked first).</li>
                  <li><b>At risk</b>: last 7 days down 40% or more vs the previous 7 · <b>Attention required</b>: down 20–39%.</li>
                  <li><b>Growing</b>: up 20% or more · <b>Healthy</b>: anything in between.</li>
                  <li>Sellers with fewer than 20 shipments in the previous period are not compared, so a small base never shows as "at risk". Thresholds are set by Admin.</li>
                </ul>
              </div>
              <SellerTable rows={S.filter(s => s.health.status !== 'healthy' && s.health.status !== 'growing')} title="Sellers needing attention" />
            </>
          )}
          {tab === 'growth' && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                <StatCard label="Growing sellers" value={S.filter(s => (s.performance.growthPct ?? 0) > 0).length} accent="#00A86B" />
                <StatCard label="Declining sellers" value={S.filter(s => (s.performance.growthPct ?? 0) < 0).length} accent="#EF4444" />
                <StatCard label="Retained (shipping)" value={pct((S.filter(s => !['inactive', 'dormant'].includes(s.health.status)).length / Math.max(1, S.length)) * 100)} accent="#0EA5A4" />
                <StatCard label="Dormant" value={S.filter(s => s.health.status === 'dormant').length} sub="Reactivation candidates" accent="#475569" to="/admin/kam/sellers?tab=dormant" />
              </div>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                <SellerTable rows={agg.growers.slice(0, 8)} title="Fastest growing (month on month)" growth />
                <SellerTable rows={[...agg.growers].reverse().slice(0, 8)} title="Biggest decline (month on month)" growth />
              </div>
            </>
          )}
          {tab === 'courier' && (
            <div className={`${card} overflow-hidden`}>
              <div className="px-4 pt-4 pb-3"><PanelTitle title="Courier performance" hint="Recent shipments of your sellers" /></div>
              {ships.loading ? <Skel className="h-[200px] m-4" /> : (
                <div className="overflow-x-auto"><table className="w-full min-w-[720px]">
                  <thead className="bg-[#F8FAFC] border-y border-[#EEF2F6]"><tr>{['Courier', 'Shipments', 'Delivered %', 'RTO %', 'NDR %', 'Delayed'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
                  <tbody className="divide-y divide-[#F1F5F9]">{couriers.map(c => (
                    <tr key={c.name}><td className={`${tdCls} font-semibold text-[#0F172A]`}>{c.name}</td><td className={tdCls} style={tnum}>{num(c.total)}</td>
                      <td className={tdCls} style={tnum}>{pct((c.delivered / c.total) * 100)}</td><td className={tdCls} style={tnum}><span className={c.rto / c.total > 0.12 ? 'text-[#B91C1C] font-semibold' : ''}>{pct((c.rto / c.total) * 100)}</span></td>
                      <td className={tdCls} style={tnum}>{pct((c.ndr / c.total) * 100)}</td><td className={tdCls} style={tnum}>{num(c.delayed)}</td></tr>
                  ))}</tbody>
                </table></div>
              )}
            </div>
          )}
        </>
      )}
    </KamPage>
  );
}

function SellerTable({ rows, title, growth }: { rows: { id: string; businessName: string; sellerCode: string; category: SellerCategory; health: { status: HealthStatus; reason: string; changePct: number | null }; shipments: { thisMonth: number; lastMonth: number }; performance: { growthPct: number | null } }[]; title: string; growth?: boolean }) {
  return (
    <div className={`${card} overflow-hidden`}>
      <div className="px-4 pt-4 pb-3"><PanelTitle title={title} /></div>
      <table className="w-full">
        <thead className="bg-[#F8FAFC] border-y border-[#EEF2F6]"><tr>{['Seller', growth ? 'Last → this month' : 'Health', growth ? 'Growth' : 'Category'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-[#F1F5F9]">{rows.map(s => (
          <tr key={s.id}><td className={tdCls}><Link to={`/admin/kam/sellers/${s.id}`} className="font-semibold text-[#0F172A] hover:text-[#00A86B]">{s.businessName}</Link><div className="text-[11.5px] text-[#94A3B8]">{s.sellerCode}</div></td>
            {growth ? <><td className={tdCls} style={tnum}>{num(s.shipments.lastMonth)} → {num(s.shipments.thisMonth)}</td><td className={tdCls} style={tnum}><span className={(s.performance.growthPct ?? 0) >= 0 ? 'text-[#047857] font-semibold' : 'text-[#B91C1C] font-semibold'}>{s.performance.growthPct == null ? '—' : `${s.performance.growthPct > 0 ? '+' : ''}${s.performance.growthPct.toFixed(1)}%`}</span></td></>
              : <><td className={tdCls}><HealthChip h={s.health} withReason /></td><td className={tdCls}><CategoryChip c={s.category} /></td></>}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
