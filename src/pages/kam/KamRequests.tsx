import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { kamApi } from './kamApi';
import type { CommercialRequest, RequestStatus } from './types';
import { fmtDate, num } from './rules';
import { Empty, ErrorBox, KamPage, REQUEST_TYPE_LABEL, StatCard, StatusChip, TableSkeleton, Tabs, card, primaryBtn, tdCls, thCls, tnum, useLoad } from './ui';
import { RequestModal } from './actions';

type Filter = '' | 'pricing' | 'cashback' | 'vas';
const GROUP: Record<CommercialRequest['type'], Filter> = { rate_card: 'pricing', courier_pricing: 'pricing', early_cod: 'pricing', other: 'pricing', cashback: 'cashback', free_vas: 'vas' };

export function KamRequests() {
  const list = useLoad(() => kamApi.requests(), []);
  const [f, setF] = useState<Filter>('');
  const [st, setSt] = useState<RequestStatus | ''>('');
  const [creating, setCreating] = useState(false);
  const all = list.data || [];
  const rows = all.filter(r => (!f || GROUP[r.type] === f) && (!st || r.status === st));
  const count = (s: RequestStatus) => all.filter(r => r.status === s).length;

  return (
    <KamPage title="Pricing & Requests" subtitle="Special pricing, cashback and VAS requests — approved by Admin" sample={list.sample}
      actions={<button className={primaryBtn} onClick={() => setCreating(true)}><Plus className="w-3.5 h-3.5" /> New request</button>}>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <StatCard label="Pending" value={count('pending')} accent="#F59E0B" onClick={() => setSt(st === 'pending' ? '' : 'pending')} active={st === 'pending'} />
        <StatCard label="Under review" value={count('under_review')} accent="#0EA5A4" onClick={() => setSt(st === 'under_review' ? '' : 'under_review')} active={st === 'under_review'} />
        <StatCard label="Approved" value={count('approved')} accent="#00A86B" onClick={() => setSt(st === 'approved' ? '' : 'approved')} active={st === 'approved'} />
        <StatCard label="Rejected / expired" value={count('rejected') + count('expired')} accent="#94A3B8" onClick={() => setSt(st === 'rejected' ? '' : 'rejected')} active={st === 'rejected'} />
      </div>
      <Tabs tabs={[{ key: '', label: 'All' }, { key: 'pricing', label: 'Rate cards & pricing' }, { key: 'cashback', label: 'Cashback' }, { key: 'vas', label: 'VAS' }]} value={f} onChange={setF} />
      <div className={`${card} overflow-hidden`}>
        {list.error ? <div className="p-4"><ErrorBox message={list.error} onRetry={list.reload} /></div> : list.loading && !list.data ? <TableSkeleton /> : rows.length === 0 ? <Empty title="No requests" hint="Raise a request from a seller's profile or with New request." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[1000px]">
            <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['Seller', 'Request', 'Current → requested', 'Volume (now → expected)', 'Validity', 'Raised', 'Status'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#F1F5F9]">{rows.map(r => (
              <tr key={r.id} className="hover:bg-[#FAFBFC]">
                <td className={tdCls}><Link to={`/admin/kam/sellers/${r.sellerId}?tab=rates`} className="font-semibold text-[#0F172A] hover:text-[#00A86B]">{r.sellerName}</Link></td>
                <td className={tdCls}>{REQUEST_TYPE_LABEL[r.type]}<div className="text-[11.5px] text-[#94A3B8] max-w-[260px] truncate" title={r.justification}>{r.justification}</div></td>
                <td className={tdCls}><span className="text-[#64748B]">{r.currentPricing || '—'}</span> → <span className="font-semibold text-[#0F172A]">{r.requestedPricing}</span>{r.competitorPricing && <div className="text-[11.5px] text-[#94A3B8]">Competitor {r.competitorPricing}</div>}</td>
                <td className={tdCls} style={tnum}>{num(r.currentMonthlyVolume)} → {num(r.expectedMonthlyVolume)}</td>
                <td className={tdCls}>{r.validity}</td>
                <td className={tdCls}>{fmtDate(r.createdAt)}</td>
                <td className={tdCls}><StatusChip s={r.status} />{r.decisionNote && <div className="mt-1 text-[11.5px] text-[#64748B]">{r.decisionNote}</div>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
      <RequestModal open={creating} onClose={() => setCreating(false)} onDone={list.reload} />
    </KamPage>
  );
}
