import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { kamApi } from './kamApi';
import type { KamShipment, ShipmentStatus } from './types';
import { fmtDateTime, inr, num } from './rules';
import { Drawer, Empty, ErrorBox, KamPage, StatusChip, TableSkeleton, Tabs, card, fieldCls, ghostBtn, tdCls, thCls, tnum, useLoad } from './ui';

type Key = ShipmentStatus | 'delayed' | '';
const TABS: { key: Key; label: string }[] = [
  { key: '', label: 'All' }, { key: 'pending_pickup', label: 'Pending pickup' }, { key: 'delayed', label: 'Delayed' }, { key: 'in_transit', label: 'In transit' },
  { key: 'ndr', label: 'NDR' }, { key: 'rto', label: 'RTO' }, { key: 'delivered', label: 'Delivered' }, { key: 'exception', label: 'Exceptions' },
];
const STATUS_CHIP: Record<ShipmentStatus, string> = { pending_pickup: 'pending', in_transit: 'in_progress', out_for_delivery: 'in_progress', delivered: 'completed', ndr: 'awaiting_seller', rto: 'rejected', exception: 'reopened' };
const STATUS_TEXT: Record<ShipmentStatus, string> = { pending_pickup: 'Pending pickup', in_transit: 'In transit', out_for_delivery: 'Out for delivery', delivered: 'Delivered', ndr: 'NDR', rto: 'RTO', exception: 'Exception' };
const LIMIT = 25;

export function KamShipments() {
  return (
    <KamPage title="Shipments" subtitle="Shipments of your assigned sellers · read-only">
      <ShipmentsTable />
    </KamPage>
  );
}

/** Shared with the Seller 360 "Shipments" tab (sellerId given). */
export function ShipmentsTable({ sellerId }: { sellerId?: string }) {
  const [sp, setSp] = useSearchParams();
  const [status, setStatus] = useState<Key>(sellerId ? '' : ((sp.get('status') as Key) || ''));
  const [q, setQ] = useState(''); const [dq, setDq] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<KamShipment | null>(null);
  useEffect(() => { const t = setTimeout(() => setDq(q), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => { setPage(1); }, [status, dq]);
  const list = useLoad(() => kamApi.shipments({ status, q: dq, sellerId, page, limit: LIMIT }), [status, dq, sellerId, page]);
  const counts = useLoad(() => kamApi.shipmentCounts(sellerId), [sellerId]);
  const rows = list.data?.rows || []; const total = list.data?.total || 0; const pages = Math.max(1, Math.ceil(total / LIMIT));
  const pick = (k: Key) => { setStatus(k); if (!sellerId) { const n = new URLSearchParams(sp); if (k) n.set('status', k); else n.delete('status'); setSp(n, { replace: true }); } };

  return (
    <>
      <Tabs tabs={TABS.map(t => ({ ...t, count: counts.data?.[t.key] ?? 0 }))} value={status} onChange={pick} />
      <div className={`${card} overflow-hidden`}>
        <div className="p-3 border-b border-[#EEF2F6]">
          <div className="relative max-w-[420px]"><Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder={sellerId ? 'Search AWB or order ID' : 'Search AWB, order ID or seller'} className={`${fieldCls} !rounded-full pl-10`} /></div>
        </div>
        {list.error ? <div className="p-4"><ErrorBox message={list.error} onRetry={list.reload} /></div> : list.loading && !list.data ? <TableSkeleton /> : rows.length === 0 ? <Empty title="No shipments" hint="Nothing matches this status or search." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[980px]">
            <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['AWB / Order', ...(sellerId ? [] : ['Seller']), 'Courier', 'Destination', 'Payment', 'Charge', 'Created', 'Status'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#F1F5F9]">{rows.map(x => (
              <tr key={x.awb} className="hover:bg-[#FAFBFC] cursor-pointer" onClick={() => setOpen(x)}>
                <td className={tdCls}><div className="font-semibold text-[#0F172A]" style={tnum}>{x.awb}</div><div className="text-[11.5px] text-[#94A3B8]">{x.orderId}</div></td>
                {!sellerId && <td className={tdCls}><Link onClick={e => e.stopPropagation()} to={`/admin/kam/sellers/${x.sellerId}`} className="hover:text-[#00A86B]">{x.sellerName}</Link></td>}
                <td className={tdCls}>{x.courier}</td>
                <td className={tdCls}>{x.destination} <span className="text-[#94A3B8]">· Zone {x.zone}</span></td>
                <td className={tdCls}>{x.paymentMode === 'cod' ? <>COD <span className="text-[#94A3B8]" style={tnum}>{inr(x.codAmount)}</span></> : 'Prepaid'}</td>
                <td className={tdCls} style={tnum}>{inr(x.charge)}</td>
                <td className={tdCls}>{fmtDateTime(x.createdAt)}</td>
                <td className={tdCls}><div className="flex items-center gap-1.5"><StatusChip s={STATUS_CHIP[x.status]} />{x.delayed && <span className="text-[11px] font-semibold text-[#B91C1C]">Delayed</span>}</div><div className="mt-0.5 text-[11.5px] text-[#64748B]">{STATUS_TEXT[x.status]}</div></td>
              </tr>
            ))}</tbody>
          </table></div>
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
      <Drawer open={!!open} onClose={() => setOpen(null)} title={open ? `AWB ${open.awb}` : ''}>
        {open && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-[13px]">
              {([['Seller', open.sellerName], ['Order ID', open.orderId], ['Courier', open.courier], ['Status', STATUS_TEXT[open.status]], ['Payment', open.paymentMode === 'cod' ? `COD · ${inr(open.codAmount)}` : 'Prepaid'],
                ['Shipping charge', inr(open.charge)], ['Weight', `${open.weightKg} kg`], ['Destination', `${open.destination} · Zone ${open.zone}`]] as [string, string][]).map(([k, v]) => (
                <div key={k}><div className="text-[11.5px] text-[#94A3B8]">{k}</div><div className="text-[#0F172A]">{v}</div></div>
              ))}
            </div>
            <div>
              <div className="text-[13px] font-semibold text-[#0F172A] mb-2">Tracking</div>
              <ol className="relative ml-2 border-l border-[#E2E8F0]">
                {[...open.events].reverse().map((e, i) => (
                  <li key={i} className="pl-4 pb-3 relative"><span className={`absolute -left-[5px] top-1.5 w-[9px] h-[9px] rounded-full ring-2 ring-white ${i === 0 ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`} />
                    <div className="text-[13px] text-[#0F172A]">{e.text}</div><div className="text-[11.5px] text-[#94A3B8]">{fmtDateTime(e.at)}</div></li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </Drawer>
    </>
  );
}
