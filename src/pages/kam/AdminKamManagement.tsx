import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRightLeft, ExternalLink, UserPlus } from 'lucide-react';
import { kamApi, errMsg } from './kamApi';
import type { CommercialRequest, KamMember, KamSettings } from './types';
import { fmtDate, fmtDateTime, num, pct } from './rules';
import { Empty, ErrorBox, Field, KamPage, Modal, REQUEST_TYPE_LABEL, Spinner, StatCard, StatusChip, TableSkeleton, Tabs, card, fieldCls, ghostBtn, primaryBtn, tdCls, thCls, tnum, useLoad } from './ui';
import { useToast } from '../../hooks/useToast';
import { Toast } from '../../components/ui/Toast';

/* Owner-only: KAM team, unassigned queue, transfers, approvals, rules, audit. */
type Tab = 'team' | 'unassigned' | 'requests' | 'settings' | 'audit';

export function AdminKamManagement() {
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as Tab) || 'team';
  const kams = useLoad(() => kamApi.admin.kams(), []);
  const queue = useLoad(() => kamApi.admin.unassigned(), []);
  const reqs = useLoad(() => kamApi.admin.requests(), []);
  const K = kams.data || [];
  const pendingReq = (reqs.data || []).filter(r => r.status === 'pending' || r.status === 'under_review').length;

  return (
    <KamPage ownerOnly title="KAM Management" subtitle="Key Account Managers and the sellers they look after" sample={kams.sample}
      actions={<Link to="/admin/kam/dashboard" className={ghostBtn}><ExternalLink className="w-3.5 h-3.5" /> Preview KAM panel</Link>}>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <StatCard label="KAMs" value={K.length} sub="Create KAMs in Employees (team: KAM)" accent="#475569" to="/admin/roles" />
        <StatCard label="Sellers under KAMs" value={num(K.reduce((a, k) => a + k.assigned, 0))} accent="#00A86B" />
        <StatCard label="Waiting for a KAM" value={(queue.data || []).length} sub="Crossed 250 shipments" accent="#EF4444" onClick={() => setSp({ tab: 'unassigned' })} active={tab === 'unassigned'} />
        <StatCard label="Requests to approve" value={pendingReq} accent="#F59E0B" onClick={() => setSp({ tab: 'requests' })} active={tab === 'requests'} />
      </div>
      <Tabs tabs={[{ key: 'team', label: 'KAM comparison' }, { key: 'unassigned', label: 'Unassigned queue', count: (queue.data || []).length }, { key: 'requests', label: 'Approvals', count: pendingReq }, { key: 'settings', label: 'Rules & targets' }, { key: 'audit', label: 'Assignment history' }]} value={tab} onChange={k => setSp({ tab: k })} />
      {tab === 'team' && <Team kams={kams} />}
      {tab === 'unassigned' && <Unassigned queue={queue} kams={K} onDone={() => { queue.reload(); kams.reload(); }} />}
      {tab === 'requests' && <Approvals reqs={reqs} />}
      {tab === 'settings' && <Settings />}
      {tab === 'audit' && <Audit />}
    </KamPage>
  );
}

type Load<T> = ReturnType<typeof useLoad<T>>;

function Team({ kams }: { kams: Load<KamMember[]> }) {
  const [transfer, setTransfer] = useState<KamMember | null>(null);
  const K = kams.data || [];
  return (
    <div className={`${card} overflow-hidden`}>
      {kams.error ? <div className="p-4"><ErrorBox message={kams.error} onRetry={kams.reload} /></div> : kams.loading && !kams.data ? <TableSkeleton /> : K.length === 0 ? <Empty title="No KAMs yet" hint="Create an employee with team KAM in Setup & Manage → Employees." /> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[1180px]">
          <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['KAM', 'Sellers / capacity', 'Active', 'Shipments', 'Growth', 'Retention', 'Reactivated', 'Calls', 'Talk time', 'Pending follow-ups', 'Escalations', 'Score', ''].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#F1F5F9]">{[...K].sort((a, b) => b.score - a.score).map(k => {
            const load = k.assigned / Math.max(1, k.capacity);
            return (
              <tr key={k.id} className="hover:bg-[#FAFBFC]">
                <td className={tdCls}><div className="font-semibold text-[#0F172A]">{k.name}</div><div className="text-[11.5px] text-[#94A3B8]">{k.email}</div></td>
                <td className={tdCls} style={tnum}><span className={load > 1 ? 'text-[#B91C1C] font-semibold' : ''}>{k.assigned}</span> / {k.capacity}<div className="mt-1 w-24 h-1 rounded-full bg-[#F1F5F9] overflow-hidden"><div className="h-full rounded-full" style={{ width: `${Math.min(100, load * 100)}%`, background: load > 1 ? '#EF4444' : load > 0.85 ? '#F59E0B' : '#00A86B' }} /></div></td>
                <td className={tdCls} style={tnum}>{k.active}</td>
                <td className={tdCls} style={tnum}>{num(k.shipments)}</td>
                <td className={tdCls} style={tnum}><span className={k.growthPct >= 0 ? 'text-[#047857]' : 'text-[#B91C1C]'}>{k.growthPct > 0 ? '+' : ''}{k.growthPct.toFixed(1)}%</span></td>
                <td className={tdCls} style={tnum}>{pct(k.retentionPct)}</td>
                <td className={tdCls} style={tnum}>{k.reactivated}</td>
                <td className={tdCls} style={tnum}>{num(k.calls)}</td>
                <td className={tdCls} style={tnum}>{Math.floor(k.talkMinutes / 60)}h {k.talkMinutes % 60}m</td>
                <td className={tdCls} style={tnum}><span className={k.pendingFollowUps > 8 ? 'text-[#B45309] font-semibold' : ''}>{k.pendingFollowUps}</span></td>
                <td className={tdCls} style={tnum}>{k.escalations}</td>
                <td className={tdCls}><span className="inline-flex items-center justify-center min-w-[38px] h-6 px-2 rounded-md bg-[#F1F5F9] text-[12.5px] font-semibold text-[#0F172A]" style={tnum}>{k.score}</span></td>
                <td className={`${tdCls} text-right`}><button className={`${ghostBtn} !h-8`} onClick={() => setTransfer(k)}><ArrowRightLeft className="w-3.5 h-3.5" /> Transfer</button></td>
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
      <TransferModal from={transfer} kams={K} onClose={() => setTransfer(null)} onDone={kams.reload} />
    </div>
  );
}

function TransferModal({ from, kams, onClose, onDone }: { from: KamMember | null; kams: KamMember[]; onClose: () => void; onDone: () => void }) {
  const { toast, showToast, closeToast } = useToast();
  const [to, setTo] = useState(''); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { setTo(''); setNote(''); }, [from]);
  const save = async () => {
    if (!from || !to) return; setBusy(true);
    try { await kamApi.admin.transfer(from.id, to, note); showToast('success', 'Portfolio transferred'); onDone(); onClose(); } catch (e) { showToast('error', errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <Modal open={!!from} onClose={onClose} title={`Transfer ${from?.name || ''}'s portfolio`}
        footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy || !to} onClick={save}>{busy && <Spinner />}Transfer {from?.assigned} sellers</button></>}>
        <div className="space-y-3">
          <Field label="Move all sellers to" required><select className={fieldCls} value={to} onChange={e => setTo(e.target.value)}><option value="">Select KAM</option>{kams.filter(k => k.id !== from?.id).map(k => <option key={k.id} value={k.id}>{k.name} · {k.assigned}/{k.capacity}</option>)}</select></Field>
          <Field label="Reason"><input className={fieldCls} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. KAM on leave, rebalancing" /></Field>
          <p className="text-[12px] text-[#64748B]">Notes, follow-ups, original sales attribution and rate cards stay with each seller. The change is recorded in Assignment history.</p>
        </div>
      </Modal>
      <Toast toast={toast} onClose={closeToast} />
    </>
  );
}

function Unassigned({ queue, kams, onDone }: { queue: Load<import('./types').UnassignedSeller[]>; kams: KamMember[]; onDone: () => void }) {
  const { toast, showToast, closeToast } = useToast();
  const [sel, setSel] = useState<string[]>([]); const [kam, setKam] = useState(''); const [busy, setBusy] = useState(false);
  const rows = queue.data || [];
  const lightest = [...kams].sort((a, b) => a.assigned / a.capacity - b.assigned / b.capacity)[0];
  const assign = async () => {
    if (!sel.length || !kam) return; setBusy(true);
    try { await kamApi.admin.assign(sel, kam); showToast('success', `${sel.length} seller(s) assigned`); setSel([]); onDone(); } catch (e) { showToast('error', errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div className={`${card} overflow-hidden`}>
      <div className="p-3 flex flex-wrap items-center gap-2 border-b border-[#EEF2F6]">
        <span className="text-[13px] text-[#475569]">{sel.length ? `${sel.length} selected` : 'Sellers past 250 shipments with no KAM available'}</span>
        <select className={`${fieldCls} !h-9 !w-auto ml-auto`} value={kam} onChange={e => setKam(e.target.value)}><option value="">Assign to…</option>{kams.map(k => <option key={k.id} value={k.id}>{k.name} · {k.assigned}/{k.capacity}{k.id === lightest?.id ? ' (lightest load)' : ''}</option>)}</select>
        <button className={primaryBtn} disabled={busy || !sel.length || !kam} onClick={assign}>{busy ? <Spinner /> : <UserPlus className="w-3.5 h-3.5" />} Assign</button>
      </div>
      {queue.loading && !queue.data ? <TableSkeleton rows={3} /> : rows.length === 0 ? <Empty title="Queue is empty" hint="Every eligible seller has a KAM." /> : (
        <table className="w-full">
          <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>
            <th className={`${thCls} w-10`}><input type="checkbox" className="accent-[#00A86B]" checked={sel.length === rows.length} onChange={e => setSel(e.target.checked ? rows.map(r => r.id) : [])} aria-label="Select all" /></th>
            {['Seller', 'Lifetime shipments', 'Reached 250 on', 'Sales executive'].map(h => <th key={h} className={thCls}>{h}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-[#F1F5F9]">{rows.map(r => (
            <tr key={r.id} className="hover:bg-[#FAFBFC]">
              <td className={tdCls}><input type="checkbox" className="accent-[#00A86B]" checked={sel.includes(r.id)} onChange={e => setSel(s => (e.target.checked ? [...s, r.id] : s.filter(x => x !== r.id)))} aria-label={`Select ${r.businessName}`} /></td>
              <td className={tdCls}><div className="font-semibold text-[#0F172A]">{r.businessName}</div><div className="text-[11.5px] text-[#94A3B8]">{r.sellerCode}</div></td>
              <td className={tdCls} style={tnum}>{num(r.lifetimeShipments)}</td>
              <td className={tdCls}>{fmtDate(r.reachedAt)}</td>
              <td className={tdCls}>{r.salesExec}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}

function Approvals({ reqs }: { reqs: Load<CommercialRequest[]> }) {
  const { toast, showToast, closeToast } = useToast();
  const [act, setAct] = useState<{ r: CommercialRequest; status: 'approved' | 'rejected' } | null>(null);
  const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  const rows = reqs.data || [];
  const decide = async () => {
    if (!act || !note.trim()) return; setBusy(true);
    try { await kamApi.admin.decide(act.r.id, act.status, note.trim()); showToast('success', act.status === 'approved' ? 'Request approved' : 'Request rejected'); setAct(null); setNote(''); reqs.reload(); }
    catch (e) { showToast('error', errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div className={`${card} overflow-hidden`}>
      {reqs.loading && !reqs.data ? <TableSkeleton /> : rows.length === 0 ? <Empty title="No requests" /> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[1000px]">
          <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['Seller', 'Request', 'Current → requested', 'Volume', 'Justification', 'Status', ''].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#F1F5F9]">{rows.map(r => (
            <tr key={r.id}>
              <td className={`${tdCls} font-semibold text-[#0F172A]`}>{r.sellerName}<div className="text-[11.5px] font-normal text-[#94A3B8]">{fmtDate(r.createdAt)}</div></td>
              <td className={tdCls}>{REQUEST_TYPE_LABEL[r.type]}<div className="text-[11.5px] text-[#94A3B8]">{r.validity}</div></td>
              <td className={tdCls}>{r.currentPricing || '—'} → <b className="text-[#0F172A]">{r.requestedPricing}</b></td>
              <td className={tdCls} style={tnum}>{num(r.currentMonthlyVolume)} → {num(r.expectedMonthlyVolume)}</td>
              <td className={`${tdCls} max-w-[280px] text-[#475569]`}>{r.justification}</td>
              <td className={tdCls}><StatusChip s={r.status} /></td>
              <td className={`${tdCls} text-right whitespace-nowrap`}>{(r.status === 'pending' || r.status === 'under_review') && <>
                <button className="h-7 px-3 rounded-full bg-[#ECFDF5] text-[#047857] text-[12px] font-semibold mr-1.5" onClick={() => setAct({ r, status: 'approved' })}>Approve</button>
                <button className="h-7 px-3 rounded-full bg-[#F1F5F9] text-[#475569] text-[12px] font-semibold" onClick={() => setAct({ r, status: 'rejected' })}>Reject</button></>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <Modal open={!!act} onClose={() => setAct(null)} title={act?.status === 'approved' ? 'Approve request' : 'Reject request'}
        footer={<><button className={ghostBtn} onClick={() => setAct(null)}>Cancel</button><button className={primaryBtn} disabled={busy || !note.trim()} onClick={decide}>{busy && <Spinner />}{act?.status === 'approved' ? 'Approve' : 'Reject'}</button></>}>
        <Field label="Decision note" required><textarea rows={3} className={`${fieldCls} !h-auto py-2.5`} value={note} onChange={e => setNote(e.target.value)} placeholder={act?.status === 'approved' ? 'e.g. Approved for 90 days; Finance will update the rate card' : 'Reason shared with the KAM'} /></Field>
        <p className="mt-2 text-[12px] text-[#64748B]">Approving records the decision. The rate card / cashback itself is applied by Finance.</p>
      </Modal>
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}

function Settings() {
  const { toast, showToast, closeToast } = useToast();
  const s = useLoad(() => kamApi.admin.settings(), []);
  const [f, setF] = useState<KamSettings | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { if (s.data) setF(s.data); }, [s.data]);
  if (!f) return <TableSkeleton rows={4} />;
  const w = f.weights; const wTotal = Object.values(w).reduce((a, b) => a + b, 0);
  const n = (v: string) => Math.max(0, Number(v) || 0);
  const save = async () => {
    if (wTotal !== 100) return showToast('error', 'KPI weights must add up to 100%');
    setBusy(true);
    try { await kamApi.admin.saveSettings(f); showToast('success', 'Rules saved'); } catch (e) { showToast('error', errMsg(e)); } finally { setBusy(false); }
  };
  const num2 = (label: string, value: number, on: (v: number) => void, suffix?: string) => (
    <Field label={label}><div className="relative"><input type="number" min={0} className={fieldCls} value={value} onChange={e => on(n(e.target.value))} />{suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-[#94A3B8]">{suffix}</span>}</div></Field>
  );
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        <div className={`${card} p-4`}>
          <h3 className="text-[14px] font-semibold text-[#0F172A]">Assignment</h3>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {num2('KAM eligibility (lifetime shipments)', f.assignmentThreshold, v => setF({ ...f, assignmentThreshold: v }))}
            {num2('Default seller capacity per KAM', f.defaultCapacity, v => setF({ ...f, defaultCapacity: v }))}
          </div>
          <p className="mt-2 text-[12px] text-[#64748B]">Eligible sellers go to the active KAM with the lightest load. If every KAM is full they wait in the Unassigned queue. Sellers never move back to Sales if volume later drops.</p>
        </div>
        <div className={`${card} p-4`}>
          <h3 className="text-[14px] font-semibold text-[#0F172A]">Seller health thresholds</h3>
          <div className="mt-3 grid grid-cols-3 gap-3">
            {num2('Growing at +', f.health.growingPct, v => setF({ ...f, health: { ...f.health, growingPct: v } }), '%')}
            {num2('Attention at −', f.health.attentionPct, v => setF({ ...f, health: { ...f.health, attentionPct: v } }), '%')}
            {num2('At risk at −', f.health.atRiskPct, v => setF({ ...f, health: { ...f.health, atRiskPct: v } }), '%')}
            {num2('Inactive after', f.health.inactiveDays, v => setF({ ...f, health: { ...f.health, inactiveDays: v } }), 'days')}
            {num2('Dormant after', f.health.dormantDays, v => setF({ ...f, health: { ...f.health, dormantDays: v } }), 'days')}
            {num2('Min. base to compare', f.health.minBaseShipments, v => setF({ ...f, health: { ...f.health, minBaseShipments: v } }))}
          </div>
        </div>
        <div className={`${card} p-4`}>
          <h3 className="text-[14px] font-semibold text-[#0F172A]">Seller categories (monthly shipments)</h3>
          <div className="mt-3 grid grid-cols-4 gap-3">
            {num2('Silver from', f.categories.bronze, v => setF({ ...f, categories: { ...f.categories, bronze: v } }))}
            {num2('Gold from', f.categories.silver, v => setF({ ...f, categories: { ...f.categories, silver: v } }))}
            {num2('Platinum from', f.categories.gold, v => setF({ ...f, categories: { ...f.categories, gold: v } }))}
            {num2('Enterprise from', f.categories.platinum, v => setF({ ...f, categories: { ...f.categories, platinum: v } }))}
          </div>
        </div>
        <div className={`${card} p-4`}>
          <div className="flex items-center justify-between"><h3 className="text-[14px] font-semibold text-[#0F172A]">KPI weightage</h3><span className={`text-[12.5px] font-semibold ${wTotal === 100 ? 'text-[#047857]' : 'text-[#B91C1C]'}`} style={tnum}>Total {wTotal}%</span></div>
          <div className="mt-3 grid grid-cols-3 gap-3">
            {([['shipmentGrowth', 'Shipment growth'], ['retention', 'Retention'], ['revenueGrowth', 'Revenue growth'], ['reactivation', 'Reactivation'], ['resolution', 'Issue resolution'], ['followUps', 'Follow-ups']] as [keyof KamSettings['weights'], string][]).map(([k, l]) =>
              <div key={k}>{num2(l, w[k], v => setF({ ...f, weights: { ...w, [k]: v } }), '%')}</div>)}
          </div>
        </div>
      </div>
      <div className="flex justify-end gap-2"><button className={ghostBtn} onClick={() => s.data && setF(s.data)}>Reset</button><button className={primaryBtn} disabled={busy} onClick={save}>{busy && <Spinner />}Save rules</button></div>
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}

function Audit() {
  const a = useLoad(() => kamApi.admin.audit(), []);
  const rows = a.data || [];
  return (
    <div className={`${card} overflow-hidden`}>
      {a.loading && !a.data ? <TableSkeleton /> : rows.length === 0 ? <Empty title="No assignments yet" /> : (
        <table className="w-full">
          <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['When', 'Seller', 'From', 'To', 'By', 'Type', 'Note'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#F1F5F9]">{rows.map(l => (
            <tr key={l.id}><td className={tdCls}>{fmtDateTime(l.at)}</td><td className={`${tdCls} font-semibold text-[#0F172A]`}>{l.seller}</td><td className={tdCls}>{l.from || 'Sales'}</td><td className={tdCls}>{l.to}</td><td className={tdCls}>{l.by}</td>
              <td className={`${tdCls} capitalize`}>{l.source}</td><td className={`${tdCls} text-[#64748B]`}>{l.note || '—'}</td></tr>
          ))}</tbody>
        </table>
      )}
    </div>
  );
}
