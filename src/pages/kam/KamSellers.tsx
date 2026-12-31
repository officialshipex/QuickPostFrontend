import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BadgePercent, CalendarPlus, ChevronLeft, ChevronRight, Download, Eye, MoreHorizontal, Search, SlidersHorizontal, Siren, StickyNote, X } from 'lucide-react';
import { kamApi } from './kamApi';
import type { HealthStatus, KamSeller, SellerCategory, SellerListParams } from './types';
import { CATEGORY_META, HEALTH_META, ago, fmtDate, inr, num, pct } from './rules';
import { CategoryChip, ContactActions, Empty, ErrorBox, HealthChip, KamPage, TableSkeleton, Tabs, card, downloadCsv, fieldCls, ghostBtn, tdCls, thCls, tnum, useLoad } from './ui';
import { useSellerActions } from './actions';

type Tab = NonNullable<SellerListParams['tab']>;
const TABS: { key: Tab; label: string }[] = [
  { key: 'all', label: 'All sellers' }, { key: 'new', label: 'Newly assigned' }, { key: 'active', label: 'Active' },
  { key: 'at_risk', label: 'At risk' }, { key: 'inactive', label: 'Inactive' }, { key: 'dormant', label: 'Dormant' },
];
const SORTS = [['-shipments.thisMonth', 'Shipments this month'], ['shipments.thisMonth', 'Shipments (low first)'], ['-finance.walletBalance', 'Wallet balance'],
  ['-performance.rtoPct', 'RTO % (high first)'], ['performance.growthPct', 'Growth (lowest first)']] as const;
const LIMIT = 20;

export function KamSellers() {
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as Tab) || 'all';
  const [q, setQ] = useState(sp.get('q') || '');
  const [dq, setDq] = useState(q);
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(!!(sp.get('health') || sp.get('category') || sp.get('state') || sp.get('minRto') || sp.get('lowWallet')));
  const health = (sp.get('health') || '') as HealthStatus | '';
  const category = (sp.get('category') || '') as SellerCategory | '';
  const state = sp.get('state') || '';
  const minRto = sp.get('minRto') ? Number(sp.get('minRto')) : undefined;
  const lowWallet = sp.get('lowWallet') === '1';
  const [sort, setSort] = useState('-shipments.thisMonth');

  useEffect(() => { const t = setTimeout(() => setDq(q), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => { setPage(1); }, [tab, dq, health, category, state, minRto, lowWallet, sort]);

  const setParam = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  const params: SellerListParams = { tab, q: dq, health, category, state, minRto, lowWallet, sort, page, limit: LIMIT };

  const abort = useRef<AbortController | null>(null);
  const list = useLoad(() => { abort.current?.abort(); abort.current = new AbortController(); return kamApi.sellers(params, abort.current.signal); }, [JSON.stringify(params)]);
  const counts = useLoad(() => kamApi.sellerCounts(), []);
  const actions = useSellerActions(list.reload);
  const rows = list.data?.rows || [];
  const total = list.data?.total || 0;
  const pages = Math.max(1, Math.ceil(total / LIMIT));
  const activeFilters = [health, category, state, minRto != null ? 'rto' : '', lowWallet ? 'w' : ''].filter(Boolean).length;

  const exportCsv = async () => {
    // Export what the KAM is allowed to see: their own sellers, current filters.
    const r = await kamApi.sellers({ ...params, page: 1, limit: 1000 });
    downloadCsv('my-sellers', ['Seller ID', 'Business', 'Contact', 'Phone', 'City', 'State', 'Today', 'Last 7 days', 'This month', 'Wallet', 'Monthly recharge', 'Delivery %', 'RTO %', 'Health', 'Reason', 'Category', 'Last shipment', 'Last contacted'],
      r.data.rows.map(s => [s.sellerCode, s.businessName, s.contactPerson, s.phone, s.city, s.state, s.shipments.today, s.shipments.last7, s.shipments.thisMonth, Math.round(s.finance.walletBalance),
        Math.round(s.finance.monthlyRecharge), s.performance.deliveryPct.toFixed(1), s.performance.rtoPct.toFixed(1), HEALTH_META[s.health.status].label, s.health.reason, CATEGORY_META[s.category].label, fmtDate(s.lastShipmentAt), fmtDate(s.lastContactedAt)]));
  };

  return (
    <KamPage title="My Sellers" subtitle="Sellers assigned to you after they crossed 250 shipments" sample={list.sample}
      actions={<button className={ghostBtn} onClick={exportCsv}><Download className="w-3.5 h-3.5" /> Export</button>}>
      <Tabs tabs={TABS.map(t => ({ ...t, count: counts.data?.[t.key] }))} value={tab} onChange={k => setParam('tab', k === 'all' ? '' : k)} />

      <div className={`${card} overflow-hidden`}>
        <div className="p-3 flex flex-wrap items-center gap-2 border-b border-[#EEF2F6]">
          <div className="relative flex-1 min-w-[240px] max-w-[420px]">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search seller ID, business, name, mobile, email" className={`${fieldCls} !rounded-full pl-10`} />
          </div>
          <button onClick={() => setShowFilters(v => !v)} className={`${ghostBtn} ${showFilters ? '!border-[#00A86B]/40 !text-[#00A86B]' : ''}`}>
            <SlidersHorizontal className="w-3.5 h-3.5" /> Filters{activeFilters > 0 && <span className="min-w-[18px] h-[18px] rounded-full bg-[#00A86B] text-white text-[10.5px] leading-[18px]">{activeFilters}</span>}
          </button>
          <select value={sort} onChange={e => setSort(e.target.value)} className={`${fieldCls} !w-auto !h-9 !rounded-full ml-auto`} aria-label="Sort">
            {SORTS.map(([k, l]) => <option key={k} value={k}>Sort: {l}</option>)}
          </select>
        </div>
        {showFilters && (
          <div className="px-3 py-3 grid grid-cols-2 md:grid-cols-5 gap-2 border-b border-[#EEF2F6] bg-[#FAFBFC]">
            <select className={`${fieldCls} !h-9`} value={health} onChange={e => setParam('health', e.target.value)}><option value="">Any health</option>{Object.entries(HEALTH_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}</select>
            <select className={`${fieldCls} !h-9`} value={category} onChange={e => setParam('category', e.target.value)}><option value="">Any category</option>{Object.entries(CATEGORY_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}</select>
            <input className={`${fieldCls} !h-9`} value={state} onChange={e => setParam('state', e.target.value)} placeholder="State" />
            <select className={`${fieldCls} !h-9`} value={minRto ?? ''} onChange={e => setParam('minRto', e.target.value)}><option value="">Any RTO %</option><option value="10">RTO ≥ 10%</option><option value="15">RTO ≥ 15%</option><option value="20">RTO ≥ 20%</option></select>
            <label className="flex items-center gap-2 text-[13px] text-[#334155] px-1"><input type="checkbox" className="accent-[#00A86B]" checked={lowWallet} onChange={e => setParam('lowWallet', e.target.checked ? '1' : '')} /> Low wallet (&lt; ₹1,000)</label>
            {activeFilters > 0 && (
              <button className="col-span-2 md:col-span-5 justify-self-start text-[12.5px] font-semibold text-[#00A86B] inline-flex items-center gap-1" onClick={() => { const n = new URLSearchParams(); if (tab !== 'all') n.set('tab', tab); setSp(n, { replace: true }); }}>
                <X className="w-3.5 h-3.5" /> Clear filters
              </button>
            )}
          </div>
        )}

        {list.error ? <div className="p-4"><ErrorBox message={list.error} onRetry={list.reload} /></div> : list.loading && !list.data ? <TableSkeleton /> : rows.length === 0 ? (
          <Empty title={dq || activeFilters ? 'No sellers match' : 'No sellers here yet'} hint={dq || activeFilters ? 'Try a different search or clear the filters.' : 'Sellers are assigned automatically once they cross 250 shipments.'} />
        ) : (
          <div className={`overflow-x-auto ${list.loading ? 'opacity-60' : ''} transition-opacity`}>
            <table className="w-full min-w-[1180px]">
              <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6] sticky top-0 z-[1]"><tr>
                {['Seller', 'Contact', 'Shipments', 'Finance', 'Performance', 'Health', 'Activity', ''].map(h => <th key={h} className={thCls}>{h}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {rows.map(s => <Row key={s.id} s={s} onAction={(k) => actions.open(k, s, s.shipments.thisMonth)} />)}
              </tbody>
            </table>
          </div>
        )}
        {total > 0 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-[#EEF2F6] text-[12.5px] text-[#64748B]">
            <span style={tnum}>{(page - 1) * LIMIT + 1}–{Math.min(page * LIMIT, total)} of {num(total)}</span>
            <div className="flex items-center gap-1.5">
              <button className={`${ghostBtn} !h-8 !w-8 !px-0`} disabled={page <= 1} onClick={() => setPage(p => p - 1)} aria-label="Previous page"><ChevronLeft className="w-4 h-4" /></button>
              <span className="px-2" style={tnum}>{page} / {pages}</span>
              <button className={`${ghostBtn} !h-8 !w-8 !px-0`} disabled={page >= pages} onClick={() => setPage(p => p + 1)} aria-label="Next page"><ChevronRight className="w-4 h-4" /></button>
            </div>
          </div>
        )}
      </div>
      {actions.modals}
    </KamPage>
  );
}

const sub = 'block text-[11.5px] text-[#94A3B8] leading-4';
function Row({ s, onAction }: { s: KamSeller; onAction: (k: 'note' | 'followup' | 'escalation' | 'request') => void }) {
  const g = s.performance.growthPct;
  const overdue = s.nextFollowUpAt && new Date(s.nextFollowUpAt) < new Date();
  return (
    <tr className="hover:bg-[#FAFBFC]">
      <td className={tdCls}>
        <Link to={`/admin/kam/sellers/${s.id}`} className="font-semibold text-[#0F172A] hover:text-[#00A86B]">{s.businessName}</Link>
        <span className={sub}>{s.sellerCode} · {s.contactPerson}</span>
        <div className="mt-1 flex items-center gap-1.5"><CategoryChip c={s.category} />{s.isNew && <span className="h-5 px-1.5 rounded text-[10.5px] font-semibold bg-[#F5F3FF] text-[#6D28D9] inline-flex items-center">NEW</span>}</div>
      </td>
      <td className={tdCls}>
        <span className="block" style={tnum}>+91 {s.phone}</span>
        <span className={`${sub} truncate max-w-[180px]`}>{s.email}</span>
        <div className="mt-1.5"><ContactActions phone={s.phone} compact /></div>
      </td>
      <td className={tdCls} style={tnum}>
        <Kv k="Today" v={num(s.shipments.today)} /><Kv k="7 days" v={num(s.shipments.last7)} /><Kv k="Month" v={num(s.shipments.thisMonth)} strong />
      </td>
      <td className={tdCls} style={tnum}>
        <Kv k="Wallet" v={<span className={s.finance.walletBalance < 1000 ? 'text-[#B91C1C] font-semibold' : ''}>{inr(s.finance.walletBalance)}</span>} />
        <Kv k="Recharge" v={inr(s.finance.monthlyRecharge)} /><Kv k="Last" v={ago(s.finance.lastRechargeAt)} />
      </td>
      <td className={tdCls} style={tnum}>
        <Kv k="Delivery" v={pct(s.performance.deliveryPct)} />
        <Kv k="RTO" v={<span className={s.performance.rtoPct >= 15 ? 'text-[#B91C1C] font-semibold' : ''}>{pct(s.performance.rtoPct)}</span>} />
        <Kv k="Growth" v={<span className={g == null ? '' : g >= 0 ? 'text-[#047857]' : 'text-[#B91C1C]'}>{g == null ? '—' : `${g > 0 ? '+' : ''}${g.toFixed(1)}%`}</span>} />
      </td>
      <td className={tdCls}><HealthChip h={s.health} withReason /></td>
      <td className={tdCls}>
        <Kv k="Shipped" v={ago(s.lastShipmentAt)} /><Kv k="Contacted" v={ago(s.lastContactedAt)} />
        <Kv k="Next" v={<span className={overdue ? 'text-[#B91C1C] font-semibold' : ''}>{s.nextFollowUpAt ? fmtDate(s.nextFollowUpAt) : '—'}</span>} />
      </td>
      <td className={`${tdCls} text-right`}><RowMenu s={s} onAction={onAction} /></td>
    </tr>
  );
}
const Kv = ({ k, v, strong }: { k: string; v: React.ReactNode; strong?: boolean }) => (
  <div className="flex items-baseline justify-between gap-3 min-w-[120px] leading-5"><span className="text-[11.5px] text-[#94A3B8]">{k}</span><span className={`text-[12.5px] ${strong ? 'font-semibold text-[#0F172A]' : 'text-[#334155]'}`}>{v}</span></div>
);

function RowMenu({ s, onAction }: { s: KamSeller; onAction: (k: 'note' | 'followup' | 'escalation' | 'request') => void }) {
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const nav = useNavigate();
  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    window.addEventListener('scroll', close, true); window.addEventListener('resize', close);
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  }, [pos]);
  const items: [string, React.ReactNode, () => void][] = [
    ['View seller profile', <Eye className="w-3.5 h-3.5" />, () => nav(`/admin/kam/sellers/${s.id}`)],
    ['Add note', <StickyNote className="w-3.5 h-3.5" />, () => onAction('note')],
    ['Schedule follow-up', <CalendarPlus className="w-3.5 h-3.5" />, () => onAction('followup')],
    ['Raise escalation', <Siren className="w-3.5 h-3.5" />, () => onAction('escalation')],
    ['Request special pricing', <BadgePercent className="w-3.5 h-3.5" />, () => onAction('request')],
    ['Seller dashboard (read-only)', <Eye className="w-3.5 h-3.5" />, () => nav(`/admin/kam/sellers/${s.id}?tab=analytics`)],
  ];
  return (
    <>
      <button ref={btn} aria-label="Seller actions" onClick={() => { const r = btn.current!.getBoundingClientRect(); setPos(p => (p ? null : { top: r.bottom + 6, right: window.innerWidth - r.right })); }}
        className="w-8 h-8 rounded-full border border-[#E2E8F0] text-[#475569] hover:text-[#00A86B] hover:border-[#00A86B]/40 inline-flex items-center justify-center"><MoreHorizontal className="w-4 h-4" /></button>
      {pos && createPortal(
        <>
          <div className="fixed inset-0 z-[100]" onClick={() => setPos(null)} />
          <div className="fixed z-[101] w-[230px] bg-white rounded-xl border border-[#E2E8F0] shadow-[0_12px_32px_rgba(15,23,42,0.14)] py-1" style={pos}>
            {items.map(([l, ic, fn]) => (
              <button key={l} onClick={() => { setPos(null); fn(); }} className="w-full flex items-center gap-2.5 px-3 h-9 text-left text-[13px] text-[#334155] hover:bg-[#F8FAFC] hover:text-[#00A86B]">{ic}{l}</button>
            ))}
          </div>
        </>, document.body)}
    </>
  );
}
