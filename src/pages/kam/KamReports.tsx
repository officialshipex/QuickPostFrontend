import { useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { kamApi, errMsg } from './kamApi';
import { CATEGORY_META, HEALTH_META, fmtDate, fmtDateTime } from './rules';
import { DISPOSITIONS, KamPage, REQUEST_TYPE_LABEL, Spinner, card, downloadCsv, ghostBtn } from './ui';
import { useToast } from '../../hooks/useToast';
import { Toast } from '../../components/ui/Toast';

/* Reports — CSV exports limited to the KAM's own portfolio. TODO(backend): server-side export (GET /kam/reports/:key). */
const DISP = Object.fromEntries(DISPOSITIONS);

const REPORTS: { key: string; title: string; hint: string; run: () => Promise<void> }[] = [
  { key: 'portfolio', title: 'Seller portfolio', hint: 'Every assigned seller with health, category, volumes and wallet', run: async () => {
    const r = await kamApi.sellers({ limit: 1000 });
    downloadCsv('kam-portfolio', ['Seller ID', 'Business', 'City', 'State', 'Category', 'Health', 'Reason', 'Last 7 days', 'Prev 7 days', 'This month', 'Lifetime', 'Wallet', 'Delivery %', 'RTO %', 'Assigned on', 'Original sales exec'],
      r.data.rows.map(s => [s.sellerCode, s.businessName, s.city, s.state, CATEGORY_META[s.category].label, HEALTH_META[s.health.status].label, s.health.reason, s.shipments.last7, s.shipments.prev7, s.shipments.thisMonth, s.shipments.lifetime,
        Math.round(s.finance.walletBalance), s.performance.deliveryPct.toFixed(1), s.performance.rtoPct.toFixed(1), fmtDate(s.kamAssignedAt), s.originalSalesExec]));
  } },
  { key: 'risk', title: 'At-risk & inactive sellers', hint: 'Sellers whose volume dropped 20%+ or who stopped shipping', run: async () => {
    const r = await kamApi.sellers({ limit: 1000 });
    downloadCsv('kam-at-risk', ['Seller ID', 'Business', 'Health', 'Reason', 'Last shipment', 'Last contacted', 'Phone'],
      r.data.rows.filter(s => ['attention', 'at_risk', 'inactive', 'dormant'].includes(s.health.status)).map(s => [s.sellerCode, s.businessName, HEALTH_META[s.health.status].label, s.health.reason, fmtDate(s.lastShipmentAt), fmtDate(s.lastContactedAt), s.phone]));
  } },
  { key: 'followups', title: 'Follow-ups', hint: 'All follow-ups with due date, outcome and remarks', run: async () => {
    const r = await kamApi.followUps();
    downloadCsv('kam-follow-ups', ['Seller', 'Type', 'Source', 'Priority', 'Due', 'Channel', 'Status', 'Disposition', 'Remarks', 'Outcome'],
      r.data.map(f => [f.sellerName, f.type, f.source, f.priority, fmtDateTime(f.dueAt), f.channel, f.status, f.disposition ? DISP[f.disposition] : '', f.remarks, f.outcomeRemarks || '']));
  } },
  { key: 'escalations', title: 'Escalations', hint: 'Escalations raised, with department, SLA and status', run: async () => {
    const r = await kamApi.escalations();
    downloadCsv('kam-escalations', ['Ticket', 'Seller', 'Category', 'Department', 'AWBs', 'Priority', 'Status', 'Created', 'SLA due'],
      r.data.map(e => [e.ticketNo, e.sellerName, e.category, e.department, e.awbs.join(' '), e.priority, e.status, fmtDateTime(e.createdAt), fmtDateTime(e.slaDueAt)]));
  } },
  { key: 'requests', title: 'Commercial requests', hint: 'Pricing, cashback and VAS requests with their decision', run: async () => {
    const r = await kamApi.requests();
    downloadCsv('kam-requests', ['Seller', 'Type', 'Current', 'Requested', 'Current volume', 'Expected volume', 'Status', 'Raised'],
      r.data.map(q => [q.sellerName, REQUEST_TYPE_LABEL[q.type], q.currentPricing, q.requestedPricing, q.currentMonthlyVolume, q.expectedMonthlyVolume, q.status, fmtDate(q.createdAt)]));
  } },
  { key: 'calls', title: 'Communication log', hint: 'Calls and WhatsApp with outcome and duration', run: async () => {
    const r = await kamApi.calls();
    downloadCsv('kam-communication', ['When', 'Seller', 'Channel', 'Direction', 'Duration (s)', 'Outcome'], r.data.map(c => [fmtDateTime(c.at), c.sellerName, c.channel, c.direction, c.durationSec ?? '', c.outcome]));
  } },
];

export function KamReports() {
  const { toast, showToast, closeToast } = useToast();
  const [busy, setBusy] = useState('');
  const run = async (r: (typeof REPORTS)[number]) => {
    setBusy(r.key);
    try { await r.run(); } catch (e) { showToast('error', errMsg(e)); } finally { setBusy(''); }
  };
  return (
    <KamPage title="Reports" subtitle="Download reports for your own portfolio">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {REPORTS.map(r => (
          <div key={r.key} className={`${card} p-4 flex items-start gap-3`}>
            <div className="w-10 h-10 rounded-xl bg-[#F1F5F9] text-[#334155] flex items-center justify-center shrink-0"><FileSpreadsheet className="w-5 h-5" strokeWidth={1.8} /></div>
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-semibold text-[#0F172A]">{r.title}</div>
              <p className="text-[12.5px] text-[#64748B] mt-0.5">{r.hint}</p>
              <button className={`${ghostBtn} mt-3 !h-8`} disabled={!!busy} onClick={() => run(r)}>{busy === r.key ? <Spinner /> : <Download className="w-3.5 h-3.5" />} Download CSV</button>
            </div>
          </div>
        ))}
      </div>
      <Toast toast={toast} onClose={closeToast} />
    </KamPage>
  );
}
