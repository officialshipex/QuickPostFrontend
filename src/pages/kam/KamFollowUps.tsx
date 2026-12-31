import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Plus } from 'lucide-react';
import { kamApi } from './kamApi';
import type { FollowUp } from './types';
import { fmtDateTime } from './rules';
import { ContactActions, DISPOSITIONS, Empty, ErrorBox, FU_TYPE_LABEL, KamPage, PriorityChip, StatCard, TableSkeleton, Tabs, card, primaryBtn, tdCls, thCls, useLoad } from './ui';
import { CompleteFollowUpModal, FollowUpModal } from './actions';

type Tab = 'today' | 'upcoming' | 'overdue' | 'completed';
const DISP = Object.fromEntries(DISPOSITIONS);

export function KamFollowUps() {
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as Tab) || 'today';
  const [src, setSrc] = useState<'' | 'auto' | 'manual'>('');
  const list = useLoad(() => kamApi.followUps(), []);
  const sellers = useLoad(() => kamApi.sellers({ limit: 500 }), []);
  const phoneOf = useMemo(() => Object.fromEntries((sellers.data?.rows || []).map(s => [s.id, s.phone])), [sellers.data]);
  const [creating, setCreating] = useState(false);
  const [completing, setCompleting] = useState<FollowUp | null>(null);

  const groups = useMemo(() => {
    const sod = new Date(); sod.setHours(0, 0, 0, 0); const eod = new Date(sod); eod.setDate(eod.getDate() + 1);
    const g: Record<Tab, FollowUp[]> = { today: [], upcoming: [], overdue: [], completed: [] };
    (list.data || []).forEach(f => {
      if (f.status === 'completed') return g.completed.push(f);
      const d = new Date(f.dueAt);
      if (d < sod) g.overdue.push(f); else if (d < eod) g.today.push(f); else g.upcoming.push(f);
    });
    (Object.keys(g) as Tab[]).forEach(k => g[k].sort((a, b) => (k === 'completed' ? (b.completedAt || '').localeCompare(a.completedAt || '') : a.dueAt.localeCompare(b.dueAt))));
    return g;
  }, [list.data]);
  const rows = groups[tab].filter(f => !src || f.source === src);

  return (
    <KamPage title="Follow-ups" subtitle="Calls and check-ins with your sellers" sample={list.sample}
      actions={<button className={primaryBtn} onClick={() => setCreating(true)}><Plus className="w-3.5 h-3.5" /> New follow-up</button>}>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <StatCard label="Due today" value={groups.today.length} accent="#00A86B" onClick={() => setSp({ tab: 'today' })} active={tab === 'today'} />
        <StatCard label="Overdue" value={groups.overdue.length} accent="#EF4444" onClick={() => setSp({ tab: 'overdue' })} active={tab === 'overdue'} />
        <StatCard label="Upcoming" value={groups.upcoming.length} accent="#0EA5A4" onClick={() => setSp({ tab: 'upcoming' })} active={tab === 'upcoming'} />
        <StatCard label="Completed" value={groups.completed.length} accent="#475569" onClick={() => setSp({ tab: 'completed' })} active={tab === 'completed'} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs tabs={[{ key: 'today', label: "Today's", count: groups.today.length }, { key: 'upcoming', label: 'Upcoming', count: groups.upcoming.length }, { key: 'overdue', label: 'Overdue', count: groups.overdue.length }, { key: 'completed', label: 'Completed', count: groups.completed.length }]} value={tab} onChange={k => setSp({ tab: k })} />
        <Tabs tabs={[{ key: '', label: 'All' }, { key: 'auto', label: 'Automatic' }, { key: 'manual', label: 'Manual' }]} value={src} onChange={setSrc} />
      </div>
      <div className={`${card} overflow-hidden`}>
        {list.error ? <div className="p-4"><ErrorBox message={list.error} onRetry={list.reload} /></div> : list.loading && !list.data ? <TableSkeleton /> : rows.length === 0 ? (
          <Empty title={tab === 'overdue' ? 'Nothing overdue' : tab === 'today' ? 'No follow-ups due today' : 'Nothing here'} hint={tab === 'completed' ? undefined : 'Automatic follow-ups appear when a seller is newly assigned or their volume drops.'} />
        ) : (
          <div className="overflow-x-auto"><table className="w-full min-w-[960px]">
            <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['Seller', 'Type', tab === 'completed' ? 'Completed' : 'Due', 'Channel', 'Priority', tab === 'completed' ? 'Outcome' : 'Agenda', ''].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#F1F5F9]">{rows.map(f => (
              <tr key={f.id} className="hover:bg-[#FAFBFC]">
                <td className={tdCls}><Link to={`/admin/kam/sellers/${f.sellerId}`} className="font-semibold text-[#0F172A] hover:text-[#00A86B]">{f.sellerName}</Link>{f.relatedRef && <div className="text-[11.5px] text-[#94A3B8]">Ref {f.relatedRef}</div>}</td>
                <td className={tdCls}>{FU_TYPE_LABEL[f.type]}<div className="text-[11.5px] text-[#94A3B8]">{f.source === 'auto' ? 'Automatic' : 'Manual'}</div></td>
                <td className={tdCls}><span className={tab === 'overdue' ? 'text-[#B91C1C] font-semibold' : ''}>{fmtDateTime(f.status === 'completed' ? f.completedAt : f.dueAt)}</span></td>
                <td className={`${tdCls} capitalize`}>{f.channel === 'whatsapp' ? 'WhatsApp' : f.channel}</td>
                <td className={tdCls}><PriorityChip p={f.priority} /></td>
                <td className={`${tdCls} max-w-[320px]`}>{f.status === 'completed' ? <><span className="font-medium text-[#0F172A]">{f.disposition ? DISP[f.disposition] : '—'}</span><div className="text-[12px] text-[#64748B]">{f.outcomeRemarks}</div></> : f.remarks}</td>
                <td className={`${tdCls} text-right`}>
                  {f.status === 'pending' && (
                    <div className="flex items-center justify-end gap-1.5">
                      {phoneOf[f.sellerId] && <ContactActions phone={phoneOf[f.sellerId]} compact />}
                      <button onClick={() => setCompleting(f)} className="h-7 px-3 rounded-full bg-[#ECFDF5] text-[#047857] text-[12px] font-semibold inline-flex items-center gap-1 hover:bg-[#D1FAE5]"><CheckCircle2 className="w-3.5 h-3.5" /> Complete</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
      <FollowUpModal open={creating} onClose={() => setCreating(false)} onDone={list.reload} />
      <CompleteFollowUpModal open={!!completing} onClose={() => setCompleting(null)} followUp={completing} onDone={list.reload} />
    </KamPage>
  );
}
