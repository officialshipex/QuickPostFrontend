import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { kamApi, errMsg } from './kamApi';
import type { Escalation, EscalationStatus } from './types';
import { fmtDateTime } from './rules';
import { Drawer, Empty, ErrorBox, KamPage, PriorityChip, Spinner, StatCard, StatusChip, TableSkeleton, Tabs, card, fieldCls, primaryBtn, tdCls, thCls, useLoad } from './ui';
import { EscalationModal } from './actions';
import { useToast } from '../../hooks/useToast';
import { Toast } from '../../components/ui/Toast';

type Tab = 'all' | 'pending' | 'resolved';
const DONE: EscalationStatus[] = ['resolved', 'closed'];
const STATUSES: EscalationStatus[] = ['open', 'assigned', 'in_progress', 'awaiting_seller', 'awaiting_courier', 'resolved', 'closed', 'reopened'];

function slaLeft(e: Escalation) {
  if (DONE.includes(e.status)) return { text: 'Met', cls: 'text-[#047857]' };
  const ms = new Date(e.slaDueAt).getTime() - Date.now();
  if (ms < 0) return { text: `Breached ${Math.ceil(-ms / 3600000)}h ago`, cls: 'text-[#B91C1C] font-semibold' };
  const h = Math.floor(ms / 3600000);
  return { text: h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h left` : `${h}h left`, cls: h < 6 ? 'text-[#B45309] font-semibold' : 'text-[#334155]' };
}

export function KamEscalations() {
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as Tab) || 'all';
  const slaBreached = sp.get('sla') === 'breached';
  const list = useLoad(() => kamApi.escalations(), []);
  const [creating, setCreating] = useState(sp.get('new') === '1');
  const [openId, setOpenId] = useState<string | null>(sp.get('open'));
  const [q, setQ] = useState('');
  const all = list.data || [];
  const pending = all.filter(e => !DONE.includes(e.status));
  const breached = pending.filter(e => new Date(e.slaDueAt) < new Date());
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (tab === 'pending' ? pending : tab === 'resolved' ? all.filter(e => DONE.includes(e.status)) : all)
      .filter(e => !slaBreached || breached.includes(e))
      .filter(e => !s || [e.ticketNo, e.sellerName, e.category, ...e.awbs].some(v => v.toLowerCase().includes(s)));
  }, [all, tab, q, slaBreached]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = all.find(e => e.id === openId) || null;

  return (
    <KamPage title="Escalations" subtitle="Issues you raised with Operations, Finance and other teams" sample={list.sample}
      actions={<button className={primaryBtn} onClick={() => setCreating(true)}><Plus className="w-3.5 h-3.5" /> Create escalation</button>}>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <StatCard label="All escalations" value={all.length} accent="#475569" onClick={() => setSp({})} active={tab === 'all' && !slaBreached} />
        <StatCard label="Pending" value={pending.length} accent="#F59E0B" onClick={() => setSp({ tab: 'pending' })} active={tab === 'pending' && !slaBreached} />
        <StatCard label="SLA breached" value={breached.length} accent="#EF4444" onClick={() => setSp({ tab: 'pending', sla: 'breached' })} active={slaBreached} />
        <StatCard label="Resolved" value={all.length - pending.length} accent="#00A86B" onClick={() => setSp({ tab: 'resolved' })} active={tab === 'resolved'} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs tabs={[{ key: 'all', label: 'All', count: all.length }, { key: 'pending', label: 'Pending', count: pending.length }, { key: 'resolved', label: 'Resolved', count: all.length - pending.length }]} value={tab} onChange={k => setSp(k === 'all' ? {} : { tab: k })} />
        <div className="relative w-full sm:w-[320px]"><Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Ticket, seller, AWB" className={`${fieldCls} !rounded-full !h-9 pl-10`} /></div>
      </div>
      <div className={`${card} overflow-hidden`}>
        {list.error ? <div className="p-4"><ErrorBox message={list.error} onRetry={list.reload} /></div> : list.loading && !list.data ? <TableSkeleton /> : rows.length === 0 ? <Empty title="No escalations" hint="Raise one when an issue needs another team's action." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[1040px]">
            <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['Ticket', 'Seller', 'Issue', 'AWB', 'Department', 'Priority', 'Created', 'Updated', 'SLA', 'Status'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#F1F5F9]">{rows.map(e => {
              const sla = slaLeft(e);
              return (
                <tr key={e.id} className="hover:bg-[#FAFBFC] cursor-pointer" onClick={() => setOpenId(e.id)}>
                  <td className={`${tdCls} font-semibold text-[#0F172A]`}>{e.ticketNo}</td>
                  <td className={tdCls}><Link onClick={ev => ev.stopPropagation()} to={`/admin/kam/sellers/${e.sellerId}`} className="hover:text-[#00A86B]">{e.sellerName}</Link></td>
                  <td className={tdCls}>{e.category}</td>
                  <td className={`${tdCls} text-[#64748B]`}>{e.awbs[0] || '—'}{e.awbs.length > 1 && ` +${e.awbs.length - 1}`}</td>
                  <td className={tdCls}>{e.department}</td>
                  <td className={tdCls}><PriorityChip p={e.priority} /></td>
                  <td className={tdCls}>{fmtDateTime(e.createdAt)}</td>
                  <td className={tdCls}>{fmtDateTime(e.updatedAt)}</td>
                  <td className={tdCls}><span className={sla.cls}>{sla.text}</span></td>
                  <td className={tdCls}><StatusChip s={e.status} /></td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </div>
      <EscalationModal open={creating} onClose={() => setCreating(false)} onDone={list.reload} />
      <EscalationDrawer e={open} onClose={() => setOpenId(null)} onDone={list.reload} />
    </KamPage>
  );
}

function EscalationDrawer({ e, onClose, onDone }: { e: Escalation | null; onClose: () => void; onDone: () => void }) {
  const { toast, showToast, closeToast } = useToast();
  const [text, setText] = useState(''); const [status, setStatus] = useState<EscalationStatus>('open'); const [busy, setBusy] = useState(false);
  useEffect(() => { if (e) { setText(''); setStatus(e.status); } }, [e]);
  const save = async () => {
    if (!e || (!text.trim() && status === e.status)) return;
    setBusy(true);
    try { await kamApi.commentEscalation(e.id, text.trim() || `Status changed to ${status.replace(/_/g, ' ')}`, status !== e.status ? status : undefined); setText(''); onDone(); showToast('success', 'Update added'); }
    catch (err) { showToast('error', errMsg(err)); } finally { setBusy(false); }
  };
  return (
    <>
      <Drawer open={!!e} onClose={onClose} title={e ? <span>{e.ticketNo} <span className="font-normal text-[#64748B]">· {e.sellerName}</span></span> : ''}>
        {e && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2"><StatusChip s={e.status} /><PriorityChip p={e.priority} /><span className={`text-[12.5px] ${slaLeft(e).cls}`}>SLA: {slaLeft(e).text}</span></div>
            <div><div className="text-[14px] font-semibold text-[#0F172A]">{e.subject}</div><p className="mt-1 text-[13px] text-[#334155] whitespace-pre-wrap">{e.description}</p></div>
            <div className="grid grid-cols-2 gap-3 text-[13px]">
              {([['Category', e.category], ['Department', e.department], ['AWB(s)', e.awbs.join(', ') || '—'], ['Order ID', e.orderId || '—'], ['Created', fmtDateTime(e.createdAt)], ['Expected resolution', fmtDateTime(e.expectedResolutionAt)]] as [string, string][]).map(([k, v]) => (
                <div key={k}><div className="text-[11.5px] text-[#94A3B8]">{k}</div><div className="text-[#0F172A] break-words">{v}</div></div>
              ))}
            </div>
            <div>
              <div className="text-[13px] font-semibold text-[#0F172A] mb-2">History</div>
              <ol className="relative ml-2 border-l border-[#E2E8F0]">
                {[...e.history].reverse().map((h, i) => (
                  <li key={i} className="pl-4 pb-3 relative"><span className={`absolute -left-[5px] top-1.5 w-[9px] h-[9px] rounded-full ring-2 ring-white ${h.kind === 'status' ? 'bg-[#8B5CF6]' : 'bg-[#00A86B]'}`} />
                    <div className="text-[13px] text-[#0F172A]">{h.text}</div><div className="text-[11.5px] text-[#94A3B8]">{h.by} · {fmtDateTime(h.at)}</div></li>
                ))}
              </ol>
            </div>
            <div className="rounded-xl border border-[#EEF2F6] p-3 space-y-2 bg-[#FAFBFC]">
              <textarea rows={3} maxLength={1500} value={text} onChange={ev => setText(ev.target.value)} placeholder="Add an internal comment" className={`${fieldCls} !h-auto py-2.5`} />
              <div className="flex items-center gap-2">
                <select value={status} onChange={ev => setStatus(ev.target.value as EscalationStatus)} className={`${fieldCls} !h-9 !w-auto capitalize`}>{STATUSES.map(s => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}</select>
                <button className={`${primaryBtn} ml-auto`} disabled={busy || (!text.trim() && status === e.status)} onClick={save}>{busy && <Spinner />}Update</button>
              </div>
            </div>
          </div>
        )}
      </Drawer>
      <Toast toast={toast} onClose={closeToast} />
    </>
  );
}
