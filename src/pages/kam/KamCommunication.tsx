import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { kamApi } from './kamApi';
import { fmtDateTime, num } from './rules';
import { Empty, ErrorBox, KamPage, StatCard, TableSkeleton, Tabs, card, primaryBtn, tdCls, thCls, tnum, useLoad } from './ui';
import { NoteModal } from './actions';

type Tab = 'calls' | 'whatsapp' | 'notes';
const dur = (s: number | null) => (s == null ? '—' : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`);

export function KamCommunication() {
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as Tab) || 'calls';
  const calls = useLoad(() => kamApi.calls(), []);
  const notes = useLoad(() => kamApi.allNotes(), []);
  const [adding, setAdding] = useState(false);
  const all = calls.data || [];
  const voice = all.filter(c => c.channel === 'call'); const wa = all.filter(c => c.channel === 'whatsapp');
  const connected = voice.filter(c => c.durationSec != null);
  const talk = connected.reduce((a, c) => a + (c.durationSec || 0), 0);
  const rows = tab === 'whatsapp' ? wa : voice;
  const noteRows = (notes.data as { at: string; text: string; by: string; sellerId: string; sellerName: string }[] | null) || [];

  return (
    <KamPage title="Communication" subtitle="Calls, WhatsApp and notes with your sellers" sample={calls.sample}
      actions={<button className={primaryBtn} onClick={() => setAdding(true)}><Plus className="w-3.5 h-3.5" /> Add note</button>}>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <StatCard label="Calls" value={num(voice.length)} accent="#475569" />
        <StatCard label="Connected" value={num(connected.length)} sub={voice.length ? `${((connected.length / voice.length) * 100).toFixed(0)}% connect rate` : undefined} accent="#00A86B" />
        <StatCard label="Talk time" value={`${Math.floor(talk / 3600)}h ${Math.floor((talk % 3600) / 60)}m`} accent="#0EA5A4" />
        <StatCard label="WhatsApp messages" value={num(wa.length)} accent="#8B5CF6" />
      </div>
      <Tabs tabs={[{ key: 'calls', label: 'Call history', count: voice.length }, { key: 'whatsapp', label: 'WhatsApp', count: wa.length }, { key: 'notes', label: 'Seller notes', count: noteRows.length }]} value={tab} onChange={k => setSp({ tab: k })} />
      <div className={`${card} overflow-hidden`}>
        {tab === 'notes' ? (noteRows.length === 0 ? <Empty title="No notes yet" hint="Notes you add on a seller show up here." /> : (
          <div className="divide-y divide-[#F1F5F9]">{noteRows.map((n, i) => (
            <div key={i} className="px-4 py-3"><div className="text-[12.5px]"><Link to={`/admin/kam/sellers/${n.sellerId}`} className="font-semibold text-[#0F172A] hover:text-[#00A86B]">{n.sellerName}</Link> <span className="text-[#94A3B8]">· {fmtDateTime(n.at)}</span></div><p className="mt-0.5 text-[13px] text-[#334155] whitespace-pre-wrap">{n.text}</p></div>
          ))}</div>
        )) : calls.error ? <div className="p-4"><ErrorBox message={calls.error} onRetry={calls.reload} /></div> : calls.loading ? <TableSkeleton /> : rows.length === 0 ? <Empty title="Nothing logged yet" /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[760px]">
            <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['When', 'Seller', tab === 'calls' ? 'Direction' : 'Type', ...(tab === 'calls' ? ['Duration'] : []), 'Outcome', 'Remarks'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#F1F5F9]">{rows.map(c => (
              <tr key={c.id} className="hover:bg-[#FAFBFC]">
                <td className={tdCls}>{fmtDateTime(c.at)}</td>
                <td className={tdCls}><Link to={`/admin/kam/sellers/${c.sellerId}`} className="font-semibold text-[#0F172A] hover:text-[#00A86B]">{c.sellerName}</Link></td>
                <td className={`${tdCls} capitalize`}>{tab === 'calls' ? c.direction : 'Message'}</td>
                {tab === 'calls' && <td className={tdCls} style={tnum}>{dur(c.durationSec)}</td>}
                <td className={tdCls}>{c.outcome}</td>
                <td className={`${tdCls} text-[#64748B]`}>{c.remarks || '—'}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
      <p className="text-[12px] text-[#94A3B8]">Call duration and WhatsApp delivery come from the calling / WhatsApp systems. Nothing is logged here unless those systems report it.</p>
      <NoteModal open={adding} onClose={() => setAdding(false)} onDone={notes.reload} />
    </KamPage>
  );
}
