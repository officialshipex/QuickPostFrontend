import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Bell, ChevronLeft, ChevronRight, Clock, Copy, Eye, MessageSquarePlus, Plus, Repeat, RotateCcw, Search, Send, SlidersHorizontal, Truck, UserPlus, X, CheckCircle2, ArrowRightLeft } from 'lucide-react';
import type { BulkAction, Dept, EscStatus, Escalation, ListParams, ListTab } from './types';
import { CATEGORIES, COURIERS, DEPTS, PRIORITIES, PRIORITY_META, SHIP_LABEL, STATUS_META, TRANSITIONS, ago, catOf, fmtDate, isActive } from './config';
import { errMsg, escApi, newKey } from './escApi';
import { RANGE_KEYS, rangeFor } from '../kam/ui';
import { useEscModals, usePeople } from './actions';
import { RaiseDrawer } from './RaiseDrawer';
import { BulkEscalationModal } from './BulkEscalation';
import { DailyCsvButton, ExportMenu } from './Exports';
import { CopyBtn, DotMenu, Drawer, Empty, ErrorBox, EscPage, Field, FilterSelect, Modal, PriorityMark, SlaText, Spinner, StatusBadge, amFollowing, card, fieldCls, ghostBtn, istLocal, fromLocal, primaryBtn, tnum, useEscAccess, useLoad } from './ui';
import { useToast } from '../../hooks/useToast';
import { Toast } from '../../components/ui/Toast';

const TABS: { key: ListTab; label: string }[] = [
  { key: 'open', label: 'Open' }, { key: 'mine', label: 'Raised by Me' }, { key: 'assigned', label: 'Assigned to Me' }, { key: 'following', label: 'Following' },
  { key: 'in_progress', label: 'In Progress' }, { key: 'awaiting', label: 'Awaiting Response' }, { key: 'overdue', label: 'Overdue' }, { key: 'resolved', label: 'Resolved' }, { key: 'all', label: 'All' },
];
/** Advanced filters (label, url key, control). Everything is in the URL so a view survives the detail page and can be shared. */
const ADV: { key: keyof ListParams; label: string; type: 'text' | 'select'; options?: [string, string][] }[] = [
  { key: 'sellerId', label: 'Seller ID', type: 'text' }, { key: 'sellerName', label: 'Seller name', type: 'text' },
  { key: 'raisedBy', label: 'Raised by', type: 'text' }, { key: 'assignee', label: 'Assigned employee', type: 'text' },
  { key: 'category', label: 'Issue category', type: 'select', options: CATEGORIES.map(c => [c.key, c.label]) },
  { key: 'subcategory', label: 'Issue subcategory', type: 'select', options: [] },
  { key: 'status', label: 'Escalation status', type: 'select', options: (Object.keys(STATUS_META) as EscStatus[]).map(s => [s, STATUS_META[s].label]) },
  { key: 'shipStatus', label: 'Shipment status', type: 'select', options: Object.entries(SHIP_LABEL) },
  { key: 'paymentMode', label: 'Payment mode', type: 'select', options: [['Prepaid', 'Prepaid'], ['COD', 'COD']] },
  { key: 'eddBreached', label: 'EDD breached', type: 'select', options: [['1', 'Yes']] }, { key: 'epdBreached', label: 'EPD breached', type: 'select', options: [['1', 'Yes']] },
  { key: 'slaBreached', label: 'SLA breached', type: 'select', options: [['1', 'Yes']] }, { key: 'followUpDue', label: 'Follow-up due', type: 'select', options: [['1', 'Due now']] },
  { key: 'age', label: 'Escalation age', type: 'select', options: [['0-24', 'Under 24 hours'], ['24-48', '24–48 hours'], ['48-72', '48–72 hours'], ['72-168', '3–7 days'], ['168', 'More than 7 days']] },
  { key: 'updatedWithin', label: 'Last updated', type: 'select', options: [['1', 'Last hour'], ['24', 'Last 24 hours'], ['72', 'Last 3 days']] },
  { key: 'noUpdates', label: 'No updates received', type: 'select', options: [['24', 'For 24h+'], ['48', 'For 48h+'], ['72', 'For 72h+']] },
];
const LIST_KEY = 'qp_esc_list_search';

export function EscalationsList() {
  const acc = useEscAccess();
  const nav = useNavigate(); const loc = useLocation();
  const [sp, setSp] = useSearchParams();
  const { toast, showToast, closeToast } = useToast();
  const get = (k: string, d = '') => sp.get(k) ?? d;
  const set = (patch: Record<string, string | null>, keepPage = false) => {
    const n = new URLSearchParams(sp);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    if (!keepPage) n.delete('page');
    setSp(n, { replace: true });
  };
  useEffect(() => { sessionStorage.setItem(LIST_KEY, sp.toString()); }, [sp]);
  useEffect(() => { const t = (loc.state as { toast?: string } | null)?.toast; if (t) { showToast('success', t); nav(loc.pathname + loc.search, { replace: true, state: null }); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* search box: debounced into the URL */
  const [qInput, setQInput] = useState(get('q'));
  useEffect(() => { const t = setTimeout(() => { if (qInput.trim() !== get('q')) set({ q: qInput.trim() || null }); }, 350); return () => clearTimeout(t); }, [qInput]); // eslint-disable-line react-hooks/exhaustive-deps

  const rangeKey = get('range', 'all');
  const range = rangeKey === 'all' ? null : rangeFor(rangeKey, { from: get('from'), to: get('to') });
  const params: ListParams = useMemo(() => {
    const p: ListParams = { tab: get('tab', 'open') as ListTab, page: Number(get('page', '1')) || 1, limit: Number(get('limit', '25')) || 25, sort: get('sort', 'createdAt'), dir: (get('dir', 'desc') as 'asc' | 'desc') };
    (['q', 'courier', 'priority', 'dept', ...ADV.map(a => a.key)] as (keyof ListParams)[]).forEach(k => { const v = sp.get(k as string); if (v) (p as unknown as Record<string, string>)[k] = v; });
    if (range) { p.from = range.from; p.to = range.to; }
    return p;
  }, [sp]); // eslint-disable-line react-hooks/exhaustive-deps

  const [tick, setTick] = useState(0);
  const list = useLoad(() => escApi.list(params), [JSON.stringify(params), tick]);
  const reload = (msg?: string) => { if (msg) showToast('success', msg); setTick(t => t + 1); };
  const modals = useEscModals(m => reload(m), acc.canAssignAnyone);
  const [raise, setRaise] = useState(false); const [bulk, setBulk] = useState(false); const [adv, setAdv] = useState(false);

  /* selection: ids on this page, or "all matching" (sent to the server as the filter) */
  const [sel, setSel] = useState<Set<string>>(new Set()); const [allMatching, setAllMatching] = useState(false);
  useEffect(() => { setSel(new Set()); setAllMatching(false); }, [JSON.stringify({ ...params, page: 0 })]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = list.data?.rows ?? [];
  const pageAll = rows.length > 0 && rows.every(r => sel.has(r.id));
  const selCount = allMatching ? list.data?.total ?? 0 : sel.size;

  const activeChips = [
    ...(['courier', 'priority', 'dept'] as const).filter(k => get(k)).map(k => ({ k, label: `${k === 'dept' ? 'Department' : k[0].toUpperCase() + k.slice(1)}: ${k === 'priority' ? PRIORITY_META[get(k) as keyof typeof PRIORITY_META]?.label : get(k)}` })),
    ...(range ? [{ k: 'range', label: `Date: ${range.label}${rangeKey === 'custom' ? ` ${fmtDate(range.from)} – ${fmtDate(range.to)}` : ''}` }] : []),
    ...ADV.filter(a => get(a.key as string)).map(a => ({ k: a.key as string, label: `${a.label}: ${a.options?.find(o => o[0] === get(a.key as string))?.[1] ?? (a.key === 'category' ? catOf(get('category')).label : get(a.key as string))}` })),
  ];
  const clearAll = () => { setQInput(''); const n = new URLSearchParams(); n.set('tab', params.tab); setSp(n, { replace: true }); };
  const sortBy = (k: string) => set({ sort: k, dir: params.sort === k && params.dir === 'desc' ? 'asc' : 'desc' }, true);

  const open = (e: Escalation) => nav(`/admin/escalations/${e.id}`);
  const follow = async (e: Escalation) => { try { await escApi.follow(e.id, !amFollowing(e)); reload(amFollowing(e) ? 'Stopped following' : 'Following — you will be notified of updates'); } catch (x) { showToast('error', errMsg(x)); } };
  const menu = (e: Escalation) => [
    { label: 'View escalation', icon: Eye, onClick: () => open(e) },
    { label: 'Add update', icon: MessageSquarePlus, onClick: () => modals.open('update', e) },
    { label: amFollowing(e) ? 'Unfollow' : 'Follow escalation', icon: Bell, onClick: () => follow(e), hidden: e.raisedBy.id === 'me' },
    { label: 'Assign employee', icon: UserPlus, onClick: () => modals.open('assign', e), hidden: !acc.canManage(e) || !isActive(e.status) },
    { label: 'Transfer department', icon: ArrowRightLeft, onClick: () => modals.open('transfer', e), hidden: !acc.canTransfer(e) },
    { label: 'Schedule follow-up', icon: Clock, onClick: () => modals.open('follow_up', e), hidden: !isActive(e.status) },
    { label: 'View shipment', icon: Truck, onClick: () => window.open(`/admin/tracking?awb=${encodeURIComponent(e.awb!)}`, '_blank'), hidden: !e.awb },
    { label: 'Send reminder', icon: Send, onClick: () => modals.open('remind', e), hidden: !isActive(e.status) || e.assignedTo?.id === 'me' },
    { label: 'Resolve', icon: CheckCircle2, onClick: () => nav(`/admin/escalations/${e.id}?status=resolved`), hidden: !acc.canManage(e) || !TRANSITIONS[e.status].includes('resolved') },
    { label: acc.canReopen(e) ? 'Reopen' : 'Request reopening', icon: RotateCcw, onClick: () => acc.canReopen(e) ? nav(`/admin/escalations/${e.id}?status=reopened`) : modals.open('reopen_request', e), hidden: !(e.status === 'resolved' || e.status === 'closed') },
    { label: 'Copy escalation ID', icon: Copy, onClick: () => { navigator.clipboard?.writeText(e.code); showToast('success', `${e.code} copied`); } },
  ];

  return (
    <EscPage title="Escalations" sample={list.sample}
      actions={<>
        {acc.canExport && <DailyCsvButton onMsg={showToast} />}
        {acc.canExport && <ExportMenu params={params} selected={allMatching ? 'all' : sel.size ? [...sel] : null} onMsg={showToast} />}
        <button type="button" className={primaryBtn} onClick={() => setRaise(true)}><Plus className="w-4 h-4" />Raise Escalation</button>
      </>}>
      <div className={card}>
        {/* tabs */}
        <div className="px-3 pt-1 border-b border-[#F1F5F9] overflow-x-auto">
          <div role="tablist" aria-label="Escalation views" className="flex gap-1 min-w-max">
            {TABS.map(t => {
              const on = params.tab === t.key; const n = list.data?.counts?.[t.key];
              return (
                <button key={t.key} role="tab" aria-selected={on} type="button" onClick={() => set({ tab: t.key })}
                  className={`relative h-11 px-3 text-[13px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 ${on ? 'text-[#0F172A]' : 'text-[#64748B] hover:text-[#0F172A]'}`}>
                  {t.label}
                  {n != null && <span className={`min-w-[22px] h-5 px-1.5 rounded-full text-[11px] leading-5 text-center ${on ? 'bg-[#00A86B] text-white' : t.key === 'overdue' && n > 0 ? 'bg-[#FEF2F2] text-[#B91C1C]' : 'bg-[#F1F5F9] text-[#475569]'}`} style={tnum}>{n > 999 ? '999+' : n}</span>}
                  {on && <span className="absolute left-2 right-2 -bottom-px h-[2px] rounded-full bg-[#00A86B]" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* search & filters */}
        <div className="p-3 flex flex-wrap items-center gap-2 border-b border-[#F1F5F9]">
          <div className="relative w-full sm:w-[300px]">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input value={qInput} onChange={e => setQInput(e.target.value)} placeholder="Search AWB, Order ID or Escalation ID" aria-label="Search escalations"
              className="w-full h-9 pl-10 pr-8 rounded-full border border-[#E2E8F0] text-[12.5px] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B]" style={tnum} />
            {qInput && <button type="button" aria-label="Clear search" onClick={() => setQInput('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#0F172A]"><X className="w-3.5 h-3.5" /></button>}
          </div>
          <FilterSelect label="Courier partner" value={get('courier')} onChange={v => set({ courier: v || null })}><option value="">All couriers</option>{COURIERS.map(c => <option key={c}>{c}</option>)}</FilterSelect>
          <FilterSelect label="Priority" value={get('priority')} onChange={v => set({ priority: v || null })}><option value="">All priorities</option>{PRIORITIES.map(p => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}</FilterSelect>
          <FilterSelect label="Department" value={get('dept')} onChange={v => set({ dept: v || null })}><option value="">All departments</option>{DEPTS.map(d => <option key={d}>{d}</option>)}</FilterSelect>
          <FilterSelect label="Date range" value={rangeKey === 'all' ? '' : rangeKey} onChange={v => set({ range: v || null, ...(v !== 'custom' ? { from: null, to: null } : {}) })}>
            <option value="">All dates</option>{RANGE_KEYS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </FilterSelect>
          {rangeKey === 'custom' && (
            <span className="inline-flex items-center gap-1.5">
              <input type="date" aria-label="From date" value={get('from')} max={get('to') || undefined} onChange={e => set({ from: e.target.value || null })} className="h-9 px-3 rounded-full border border-[#E2E8F0] text-[12.5px]" />
              <input type="date" aria-label="To date" value={get('to')} min={get('from') || undefined} onChange={e => set({ to: e.target.value || null })} className="h-9 px-3 rounded-full border border-[#E2E8F0] text-[12.5px]" />
            </span>
          )}
          <button type="button" onClick={() => setAdv(true)} className={`${ghostBtn} ${ADV.some(a => get(a.key as string)) ? '!border-[#00A86B]/50 !text-[#0F172A]' : ''}`}>
            <SlidersHorizontal className="w-4 h-4" />More filters{ADV.filter(a => get(a.key as string)).length > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#00A86B] text-white text-[10.5px] leading-[18px]">{ADV.filter(a => get(a.key as string)).length}</span>}
          </button>
          {(activeChips.length > 0 || qInput) && <button type="button" onClick={clearAll} className="h-9 px-2 text-[12.5px] font-semibold text-[#64748B] hover:text-[#0F172A] inline-flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" />Reset filters</button>}
        </div>
        {activeChips.length > 0 && (
          <div className="px-3 py-2 flex flex-wrap items-center gap-1.5 border-b border-[#F1F5F9]">
            {activeChips.map(c => (
              <span key={c.k} className="h-7 pl-2.5 pr-1 rounded-full bg-[#F1F5F9] text-[12px] text-[#334155] inline-flex items-center gap-1">{c.label}
                <button type="button" aria-label={`Remove ${c.label}`} onClick={() => set(c.k === 'range' ? { range: null, from: null, to: null } : c.k === 'category' ? { category: null, subcategory: null } : { [c.k]: null })} className="w-5 h-5 rounded-full hover:bg-white inline-flex items-center justify-center text-[#64748B]"><X className="w-3 h-3" /></button>
              </span>
            ))}
            <button type="button" onClick={clearAll} className="text-[12px] font-semibold text-[#00A86B] hover:underline ml-1">Clear all</button>
          </div>
        )}
        {list.data?.bypassed && <div className="px-3 py-2 text-[12px] text-[#1D4ED8] bg-[#EFF6FF] border-b border-[#DBEAFE]">Exact match found outside the selected date range — the date filter was ignored for this search.</div>}

        {/* bulk bar */}
        {selCount > 0 && (
          <BulkBar count={selCount} total={list.data?.total ?? 0} allMatching={allMatching} pageAll={pageAll} canBulk={acc.canBulk}
            onAllMatching={() => setAllMatching(true)} onClear={() => { setSel(new Set()); setAllMatching(false); }}
            target={allMatching ? { filter: params } : { ids: [...sel] }} rows={rows.filter(r => sel.has(r.id))}
            onDone={msg => { setSel(new Set()); setAllMatching(false); reload(msg); }} onError={m => showToast('error', m)}
            onExport={async () => { try { const r = await escApi.exportCsv({ kind: 'internal', ...(allMatching ? { params } : { ids: [...sel] }), fileName: `Quickpost_Internal_Selected_${new Date().toISOString().slice(0, 10)}.csv` }); showToast('success', `Downloaded ${r.rows || ''} rows`); } catch (e) { showToast('error', errMsg(e)); } }} />
        )}

        {/* table */}
        {list.error ? <div className="p-4"><ErrorBox message={list.error} onRetry={list.reload} /></div> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] text-left">
              <thead className="sticky top-0 z-10 bg-[#F8FAFC]">
                <tr className="border-b border-[#F1F5F9]">
                  <th className="w-10 pl-4 pr-1 py-2.5"><input type="checkbox" aria-label="Select page" className="accent-[#00A86B] w-3.5 h-3.5" checked={pageAll} onChange={e => { setAllMatching(false); setSel(s => { const n = new Set(s); rows.forEach(r => e.target.checked ? n.add(r.id) : n.delete(r.id)); return n; }); }} /></th>
                  <Th label="Shipment" k="awb" p={params} onSort={sortBy} />
                  <Th label="Issue" k="priority" p={params} onSort={sortBy} />
                  <Th label="Raised by" k="createdAt" p={params} onSort={sortBy} />
                  <Th label="Assigned to" />
                  <Th label="Status" k="status" p={params} onSort={sortBy} />
                  <Th label="Latest update" k="updatedAt" p={params} onSort={sortBy} className="w-[26%]" />
                  <Th label="SLA" k="sla" p={params} onSort={sortBy} />
                  <th className="w-12 pr-3" aria-label="Actions" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {list.loading && !list.data ? Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>{Array.from({ length: 9 }).map((__, j) => <td key={j} className="px-3 py-3.5"><div className={`h-3.5 rounded bg-[#F1F5F9] animate-pulse ${j === 0 ? 'w-3.5' : j === 6 ? 'w-full' : 'w-3/4'}`} /><div className={`mt-1.5 h-3 rounded bg-[#F8FAFC] animate-pulse ${j === 0 ? 'hidden' : 'w-1/2'}`} /></td>)}</tr>
                )) : rows.map(e => (
                  <tr key={e.id} onClick={() => open(e)} className={`group cursor-pointer hover:bg-[#FAFBFC] ${sel.has(e.id) || allMatching ? 'bg-[#F0FDF4]/60' : ''} ${list.loading ? 'opacity-60' : ''}`}>
                    <td className="pl-4 pr-1 py-3 align-top" onClick={x => x.stopPropagation()}><input type="checkbox" aria-label={`Select ${e.code}`} className="accent-[#00A86B] w-3.5 h-3.5 mt-0.5" checked={allMatching || sel.has(e.id)} onChange={x => { setAllMatching(false); setSel(s => { const n = new Set(s); if (x.target.checked) n.add(e.id); else n.delete(e.id); return n; }); }} /></td>
                    <td className="px-3 py-3 align-top">
                      {e.awb ? (
                        <div className="flex items-center gap-0.5">
                          <button type="button" onClick={x => { x.stopPropagation(); open(e); }} className="text-[13px] font-semibold text-[#00A86B] hover:underline" style={tnum}>{e.awb}</button>
                          <CopyBtn text={e.awb} label="Copy AWB" className="opacity-0 group-hover:opacity-100 focus:opacity-100" />
                        </div>
                      ) : <span className="text-[12.5px] font-semibold text-[#475569]">{e.reference ?? 'No AWB'}</span>}
                      <div className="text-[11.5px] text-[#64748B] leading-snug">{e.courier ?? 'Account / technical'}{e.orderId ? <> · <span style={tnum}>{e.orderId}</span></> : null}</div>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className="flex items-center gap-1.5"><PriorityMark p={e.priority} withLabel={false} /><span className="text-[13px] font-medium text-[#0F172A]">{e.subcategory}</span></div>
                      <div className="text-[11.5px] text-[#64748B] leading-snug pl-3" style={tnum}>{e.code}{e.reopenCount ? ` · Reopened ${e.reopenCount}×` : ''}</div>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className="text-[13px] text-[#0F172A]">{e.raisedBy.id === 'me' ? 'You' : e.raisedBy.name}</div>
                      <div className="text-[11.5px] text-[#64748B] leading-snug whitespace-nowrap">{e.raisedBy.dept} · {fmtDate(e.createdAt)}</div>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className={`text-[13px] ${e.assignedTo ? 'text-[#0F172A]' : 'text-[#94A3B8] italic'}`}>{e.assignedTo ? (e.assignedTo.id === 'me' ? 'You' : e.assignedTo.name) : 'Unassigned'}</div>
                      <div className="text-[11.5px] text-[#64748B] leading-snug">{e.assignedDept}{e.transferCount ? <span title={`Transferred ${e.transferCount}×`}> · <Repeat className="w-3 h-3 inline -mt-0.5" /></span> : null}</div>
                    </td>
                    <td className="px-3 py-3 align-top"><StatusBadge s={e.status} /></td>
                    <td className="px-3 py-3 align-top max-w-0">
                      <p className="text-[12.5px] text-[#334155] truncate" title={e.latest?.text}>{e.latest?.text ?? '—'}</p>
                      <div className="text-[11.5px] text-[#64748B] leading-snug">{e.latest ? `${e.latest.by} · ${ago(e.latest.at)}` : ''}</div>
                    </td>
                    <td className="px-3 py-3 align-top"><SlaText e={e} /></td>
                    <td className="pr-3 py-2.5 align-top text-right" onClick={x => x.stopPropagation()}><DotMenu items={menu(e)} label={`Actions for ${e.code}`} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!list.loading && rows.length === 0 && (
              <Empty title={activeChips.length || params.q ? 'No escalations match these filters' : params.tab === 'overdue' ? 'Nothing overdue' : 'No escalations here'}
                hint={activeChips.length || params.q ? 'Try removing a filter, or search the exact AWB.' : 'Escalations raised by any team appear here.'}
                action={activeChips.length || params.q ? <button className={ghostBtn} onClick={clearAll}>Clear filters</button> : <button className={primaryBtn} onClick={() => setRaise(true)}><Plus className="w-4 h-4" />Raise Escalation</button>} />
            )}
          </div>
        )}

        {/* pagination */}
        {list.data && list.data.total > 0 && (
          <div className="px-4 py-2.5 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#475569]">
            <div className="flex items-center gap-2">
              <span>Rows per page</span>
              <select aria-label="Rows per page" value={params.limit} onChange={e => set({ limit: e.target.value })} className="h-8 px-2 rounded-lg border border-[#E2E8F0] bg-white">{[25, 50, 100].map(n => <option key={n} value={n}>{n}</option>)}</select>
            </div>
            <div className="flex items-center gap-2" style={tnum}>
              <span>{(params.page - 1) * params.limit + 1}–{Math.min(params.page * params.limit, list.data.total)} of {list.data.total.toLocaleString('en-IN')}</span>
              <button type="button" aria-label="Previous page" disabled={params.page <= 1} onClick={() => set({ page: String(params.page - 1) }, true)} className="w-8 h-8 rounded-lg border border-[#E2E8F0] inline-flex items-center justify-center disabled:opacity-40 hover:border-[#CBD5E1]"><ChevronLeft className="w-4 h-4" /></button>
              <button type="button" aria-label="Next page" disabled={params.page * params.limit >= list.data.total} onClick={() => set({ page: String(params.page + 1) }, true)} className="w-8 h-8 rounded-lg border border-[#E2E8F0] inline-flex items-center justify-center disabled:opacity-40 hover:border-[#CBD5E1]"><ChevronRight className="w-4 h-4" /></button>
            </div>
          </div>
        )}
      </div>

      <AdvancedFilters open={adv} onClose={() => setAdv(false)} values={Object.fromEntries(ADV.map(a => [a.key, get(a.key as string)]))} onApply={v => { set(v); setAdv(false); }} />
      <RaiseDrawer open={raise} onClose={() => { setRaise(false); reload(); }} onBulk={() => { setRaise(false); setBulk(true); }} />
      <BulkEscalationModal open={bulk} onClose={() => { setBulk(false); reload(); }} onDone={m => showToast('success', m)} />
      {modals.modals}
      <Toast toast={toast} onClose={closeToast} />
    </EscPage>
  );
}

function Th({ label, k, p, onSort, className = '' }: { label: string; k?: string; p?: ListParams; onSort?: (k: string) => void; className?: string }) {
  const on = k && p?.sort === k;
  return (
    <th className={`px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B] whitespace-nowrap ${className}`} aria-sort={on ? (p!.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
      {k ? <button type="button" onClick={() => onSort!(k)} className="inline-flex items-center gap-1 hover:text-[#0F172A] uppercase">{label}{on ? (p!.dir === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />) : null}</button> : label}
    </th>
  );
}

function AdvancedFilters({ open, onClose, values, onApply }: { open: boolean; onClose: () => void; values: Record<string, string>; onApply: (v: Record<string, string | null>) => void }) {
  const [v, setV] = useState(values);
  useEffect(() => { if (open) setV(values); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const subs = v.category ? catOf(v.category).subs : [];
  return (
    <Drawer open={open} onClose={onClose} title="More filters">
      <div className="grid sm:grid-cols-2 gap-3">
        {ADV.map(a => (
          <Field key={a.key} label={a.label}>
            {a.type === 'text' ? <input className={fieldCls} value={v[a.key] ?? ''} onChange={e => setV(x => ({ ...x, [a.key]: e.target.value }))} placeholder={a.key === 'assignee' ? 'Name, or "unassigned"' : ''} />
              : <select className={fieldCls} value={v[a.key] ?? ''} disabled={a.key === 'subcategory' && !v.category} onChange={e => setV(x => ({ ...x, [a.key]: e.target.value, ...(a.key === 'category' ? { subcategory: '' } : {}) }))}>
                <option value="">Any</option>{(a.key === 'subcategory' ? subs.map(s => [s, s] as [string, string]) : a.options!).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>}
          </Field>
        ))}
      </div>
      <div className="sticky bottom-0 -mx-5 -mb-5 mt-5 px-5 py-3 bg-white border-t border-[#F1F5F9] flex justify-between gap-2">
        <button type="button" className="text-[12.5px] font-semibold text-[#64748B] hover:text-[#0F172A]" onClick={() => setV(Object.fromEntries(ADV.map(a => [a.key, ''])))}>Clear these</button>
        <div className="flex gap-2"><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} onClick={() => onApply(Object.fromEntries(ADV.map(a => [a.key, (v[a.key] ?? '').trim() || null])))}>Apply filters</button></div>
      </div>
    </Drawer>
  );
}

/* ---------- bulk actions ---------- */
type BulkKind = BulkAction['kind'];
function BulkBar({ count, total, allMatching, pageAll, canBulk, onAllMatching, onClear, target, rows, onDone, onError, onExport }: {
  count: number; total: number; allMatching: boolean; pageAll: boolean; canBulk: boolean; onAllMatching: () => void; onClear: () => void;
  target: { ids?: string[]; filter?: Partial<ListParams> }; rows: Escalation[]; onDone: (msg: string) => void; onError: (m: string) => void; onExport: () => void;
}) {
  const [kind, setKind] = useState<BulkKind | null>(null);
  const btn = 'h-8 px-3 rounded-full text-[12px] font-semibold text-[#334155] bg-white border border-[#E2E8F0] hover:border-[#00A86B]/40 hover:text-[#00A86B] inline-flex items-center gap-1.5';
  return (
    <div className="px-3 py-2 bg-[#F0FDF4] border-b border-[#BBF7D0] flex flex-wrap items-center gap-2">
      <span className="text-[12.5px] font-semibold text-[#065F46]" style={tnum}>{count.toLocaleString('en-IN')} selected</span>
      {pageAll && !allMatching && total > count && <button type="button" onClick={onAllMatching} className="text-[12px] font-semibold text-[#00A86B] hover:underline">Select all {total.toLocaleString('en-IN')} matching</button>}
      <button type="button" onClick={onClear} className="text-[12px] text-[#475569] hover:text-[#0F172A]">Clear</button>
      <span className="flex-1" />
      {canBulk && <>
        <button type="button" className={btn} onClick={() => setKind('assign')}><UserPlus className="w-3.5 h-3.5" />Assign</button>
        <button type="button" className={btn} onClick={() => setKind('transfer')}><ArrowRightLeft className="w-3.5 h-3.5" />Transfer</button>
        <button type="button" className={btn} onClick={() => setKind('status')}>Update status</button>
        <button type="button" className={btn} onClick={() => setKind('courier')}><Truck className="w-3.5 h-3.5" />Escalated to courier</button>
        <button type="button" className={btn} onClick={() => setKind('follow_up')}><Clock className="w-3.5 h-3.5" />Follow-up</button>
      </>}
      <button type="button" className={btn} onClick={() => setKind('remark')}><MessageSquarePlus className="w-3.5 h-3.5" />Add remark</button>
      <button type="button" className={btn} onClick={onExport}>Export selected</button>
      <BulkActionModal kind={kind} onClose={() => setKind(null)} count={count} target={target} rows={rows} onDone={m => { setKind(null); onDone(m); }} onError={onError} />
    </div>
  );
}

function BulkActionModal({ kind, onClose, count, target, rows, onDone, onError }: { kind: BulkKind | null; onClose: () => void; count: number; target: { ids?: string[]; filter?: Partial<ListParams> }; rows: Escalation[]; onDone: (m: string) => void; onError: (m: string) => void }) {
  const [emp, setEmp] = useState(''); const [dept, setDept] = useState<Dept | ''>(''); const [status, setStatus] = useState<EscStatus | ''>('');
  const [remarks, setRemarks] = useState(''); const [at, setAt] = useState(''); const [ticket, setTicket] = useState('');
  const [busy, setBusy] = useState(false); const [key, setKey] = useState(newKey); const [results, setResults] = useState<{ ok: number; skipped: { code: string; message: string }[] } | null>(null);
  const people = usePeople('');
  useEffect(() => { if (kind) { setEmp(''); setDept(''); setStatus(''); setRemarks(''); setAt(''); setTicket(''); setResults(null); setKey(newKey()); } }, [kind]);
  // statuses every selected row (on this page) can move to; rows outside the page are checked by the server
  const common = useMemo(() => {
    const sets = rows.map(r => new Set(TRANSITIONS[r.status]));
    const all = Object.keys(STATUS_META) as EscStatus[];
    return all.filter(s => s !== 'reopened' && (sets.length === 0 || sets.some(x => x.has(s))));
  }, [rows]);
  const compatible = status ? rows.filter(r => TRANSITIONS[r.status].includes(status)).length : rows.length;
  if (!kind) return null;
  const valid = kind === 'assign' ? !!emp : kind === 'transfer' ? !!dept && remarks.trim().length >= 5 : kind === 'status' ? !!status && remarks.trim().length >= 5
    : kind === 'remark' ? remarks.trim().length >= 3 : kind === 'follow_up' ? !!at && new Date(at).getTime() > Date.now() : remarks.trim().length >= 5;
  async function go() {
    const a: BulkAction = kind === 'assign' ? { kind, employeeId: emp } : kind === 'transfer' ? { kind, dept: dept as Dept, reason: remarks.trim() } : kind === 'status' ? { kind, status: status as EscStatus, remarks: remarks.trim() }
      : kind === 'remark' ? { kind, remarks: remarks.trim() } : kind === 'follow_up' ? { kind, at: fromLocal(at)!, remarks: remarks.trim() || undefined } : { kind: 'courier', ticketId: ticket.trim() || undefined, remarks: remarks.trim() };
    setBusy(true);
    try {
      const r = await escApi.bulkAction(target, a, key);
      const ok = r.data.filter(x => x.ok).length; const skipped = r.data.filter(x => !x.ok);
      if (!skipped.length) onDone(`Applied to ${ok} escalation${ok === 1 ? '' : 's'}`); else setResults({ ok, skipped });
    } catch (e) { onError(errMsg(e)); } finally { setBusy(false); }
  }
  const titles: Record<BulkKind, string> = { assign: 'Assign employee', transfer: 'Transfer department', status: 'Update status', remark: 'Add common remarks', follow_up: 'Schedule follow-up', courier: 'Mark escalated to courier' };
  return (
    <Modal open onClose={onClose} title={`${titles[kind]} · ${count} selected`}
      footer={results ? <button className={primaryBtn} onClick={() => onDone(`Applied to ${results.ok}; ${results.skipped.length} skipped`)}>Done</button>
        : <><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={!valid || busy} onClick={go}>{busy && <Spinner />}Apply to {count}</button></>}>
      {results ? (
        <div className="space-y-2">
          <p className="text-[13px] text-[#0F172A]">Applied to <b>{results.ok}</b>. <b>{results.skipped.length}</b> skipped (not compatible):</p>
          <div className="max-h-56 overflow-y-auto rounded-lg border border-[#E2E8F0] divide-y divide-[#F1F5F9]">{results.skipped.map(s => <div key={s.code} className="px-3 py-1.5 text-[12px] flex justify-between gap-3"><span className="font-medium">{s.code}</span><span className="text-[#64748B] text-right">{s.message}</span></div>)}</div>
        </div>
      ) : (
        <div className="space-y-3">
          {kind === 'assign' && <Field label="Employee" required><select className={fieldCls} value={emp} onChange={e => setEmp(e.target.value)}><option value="">Select</option>{people.map(p => <option key={p.id} value={p.id}>{p.name} · {p.dept}</option>)}</select></Field>}
          {kind === 'transfer' && <Field label="Department" required><select className={fieldCls} value={dept} onChange={e => setDept(e.target.value as Dept)}><option value="">Select</option>{DEPTS.map(d => <option key={d}>{d}</option>)}</select></Field>}
          {kind === 'status' && <Field label="New status" required><select className={fieldCls} value={status} onChange={e => setStatus(e.target.value as EscStatus)}><option value="">Select</option>{common.map(s => <option key={s} value={s}>{STATUS_META[s].label}</option>)}</select></Field>}
          {kind === 'status' && status && rows.length > 0 && compatible < rows.length && <p className="text-[12px] text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2">{rows.length - compatible} selected escalation{rows.length - compatible === 1 ? '' : 's'} cannot move to {STATUS_META[status].label} and will be skipped.</p>}
          {kind === 'follow_up' && <Field label="Follow-up date & time" required><input type="datetime-local" className={fieldCls} min={istLocal(new Date())} value={at} onChange={e => setAt(e.target.value)} /></Field>}
          {kind === 'courier' && <Field label="Courier ticket ID"><input className={fieldCls} value={ticket} onChange={e => setTicket(e.target.value)} /></Field>}
          {kind !== 'assign' && <Field label={kind === 'transfer' ? 'Transfer reason' : kind === 'follow_up' ? 'Remarks' : 'Remarks'} required={kind !== 'follow_up'}><textarea className={`${fieldCls} !h-20 py-2`} value={remarks} onChange={e => setRemarks(e.target.value)} maxLength={1000} /></Field>}
          <p className="text-[11.5px] text-[#64748B]">Each escalation gets its own history entry. Records that can't take this change are skipped and listed.</p>
        </div>
      )}
    </Modal>
  );
}
