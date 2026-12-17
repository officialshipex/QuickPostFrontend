import { appConfirm } from '../../components/ui/AppDialog';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, ChevronLeft, ChevronRight, Loader2, X, RefreshCw, Send, UserCheck, Lock, HandCoins, Wallet, BellOff, CircleDollarSign,
  Settings2, ExternalLink, AlertTriangle, Download,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { apiClient } from '../../services/apiClient';
import { useAdminTab } from '../../context/AdminUserContext';
import { hasPermission } from '../../utils/permissions';
import { money2 } from '../../utils/money';
import { useToast } from '../../hooks/useToast';
import { Toast } from '../../components/ui/Toast';

/* Admin → Finance → Wallet Recovery (backend walletRecovery/).
   Sellers whose wallet dues are NOT covered by their pending COD:
     prepaid  → the whole negative balance is due;  postpaid → only the part beyond the credit limit;
     due now  = that amount − pending COD (to be remitted + initiated − recovery due).
   Cases open / update / resolve by themselves from the real wallets (every 30 minutes and seconds after any wallet
   credit). Staff send reminders, assign, add notes and close a case with a reason. Phase 1 lists the in-transit
   shipments; holding them with the courier comes in Phase 2. */

type Status = 'open' | 'resolved' | 'closed';
type WalletLine = { kind: 'main' | 'cargo'; walletId?: string; balance: number; creditLimit: number; outstanding: number };
type PendingCod = { toBeRemitted: number; initiated: number; recoveryDue: number; total: number };
// someone a case can be assigned to (admin only: GET /wallet-recovery/admin/staff)
type Staff = { id: string; kind: 'admin' | 'employee'; name: string; detail?: string; access: 'edit' | 'view' };

type CaseRow = {
  _id: string;
  userId: string;
  sellerCode?: number;
  sellerName?: string;
  company?: string;
  email?: string;
  phone?: string;
  status: Status;
  accountType?: 'prepaid' | 'postpaid';
  wallets: WalletLine[];
  outstanding: number;
  pendingCod: PendingCod;
  recoverable: number;
  openingRecoverable?: number;
  highestRecoverable?: number;
  payments?: { total: number; count: number; lastAt?: string | null };
  paymentStatus?: 'unpaid' | 'partially_paid' | 'paid';
  notices?: { count: number; lastAt?: string | null; lastChannels?: string[]; nextReminderAt?: string | null };
  assignedTo?: { id?: string | null; name?: string };
  holds?: { requested: number; onHold: number; releasing: number; released: number; failed: number; active: number };
  openedAt: string;
  resolvedAt?: string | null;
  resolution?: string;
  closedReason?: string;
  lastCheckedAt?: string;
};
type CaseEvent = { _id: string; at: string; type: string; by?: { kind?: string; name?: string }; note?: string; data?: Record<string, unknown> };
type Detail = {
  case: CaseRow & { events: CaseEvent[] };
  seller: { _id: string; userId: number; fullname: string; company?: string; email?: string; phone?: string; isBlocked: boolean; kycDone: boolean } | null;
  live: { accountType: string; wallets: WalletLine[]; outstanding: number; pendingCod: PendingCod; recoverable: number } | null;
  payments: { _id: string; amount: number; date: string; description?: string; wallet: string }[];
  history: { _id: string; status: Status; openedAt: string; resolvedAt?: string; resolution?: string; openingRecoverable?: number; highestRecoverable?: number; closedReason?: string }[];
};
type HoldStatus = 'hold_requested' | 'on_hold' | 'hold_failed' | 'cancelled' | 'release_requested' | 'released' | 'ended';
type HoldEvent = { _id: string; at: string; type: string; by?: { name?: string }; note?: string; reference?: string };
type Hold = {
  _id: string; caseId: string; orderId: number; awb?: string; courier?: string; provider?: string; courierAccountName?: string;
  payment: 'COD' | 'Prepaid'; value: number; wallet: string; status: HoldStatus; method: string;
  requestedAt: string; requestedBy?: { name?: string }; heldAt?: string; holdReference?: string;
  releaseRequestedAt?: string; releaseReason?: string; releasedAt?: string; releaseReference?: string; endedAt?: string; endReason?: string;
  heldDays: number | null; overdue: boolean; events?: HoldEvent[];
  case?: { _id: string; sellerName?: string; sellerCode?: number; company?: string; status: Status; recoverable: number } | null;
};
type Shipment = {
  _id: string; orderId: number; awb?: string; courier?: string; provider?: string; status: string; payment: 'COD' | 'Prepaid'; value: number; freight: number;
  wallet: 'B2C' | 'Cargo'; shippedAt?: string; edd?: string; destination?: string; holdHint: 'candidate' | 'cod' | 'out_for_delivery';
  hold: { _id: string; status: HoldStatus; heldAt?: string; holdReference?: string } | null;
  holdable: boolean;
};
type ShipTotals = Record<'all' | 'prepaid' | 'cod' | 'candidates' | 'onHold', { count: number; value: number }>;
type Settings = {
  autoNotify: boolean; reminderHours: number; maxReminders: number; minAmount: number; holdAlertDays: number; opsEmails: string;
  updatedBy?: string; updatedAt?: string | null;
};
type Summary = {
  counts: Record<Status, number>;
  open: { recoverable: number; outstanding: number; notNotified: number; partiallyPaid: number };
  holds: { toPlace: number; onHold: number; onHoldValue: number; toRelease: number; overdue: number };
  noticesDueNow: number;
  settings: Settings;
  sendingHours: string;
  whatsappEnabled: boolean;
};

const LIMIT = 20;
const rs = (n: unknown) => `₹${money2(n)}`;
const fmt = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const errMsg = (e: unknown, fallback: string) => {
  const m = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
  return m || fallback;
};

const STATUS_STYLE: Record<Status, string> = {
  open: 'bg-[#FEF2F2] text-[#B91C1C]',
  resolved: 'bg-[#F0FDF4] text-[#0F6B38]',
  closed: 'bg-[#F1F5F9] text-[#475569]',
};
const RESOLUTION_LABEL: Record<string, string> = {
  cleared: 'Paid / cleared',
  covered_by_cod: 'Covered by pending COD',
  closed_by_staff: 'Closed by staff',
};
const PAYMENT_LABEL: Record<string, string> = { unpaid: 'Unpaid', partially_paid: 'Partly paid', paid: 'Paid' };

/* Excel export of the user list (selected rows, or everything the filters match) */
const exportDateTime = (d?: string | null) => (d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const num2 = (n: unknown) => Math.round((Number(n) || 0) * 100) / 100;
function exportCases(rows: CaseRow[]) {
  const sheet = XLSX.utils.json_to_sheet(rows.map((r) => {
    const main = (r.wallets || []).find((w) => w.kind === 'main');
    const cargo = (r.wallets || []).find((w) => w.kind === 'cargo');
    return {
      'User ID': r.sellerCode ?? '',
      'Name': r.sellerName || '',
      'Company': r.company || '',
      'Email': r.email || '',
      'Phone': r.phone || '',
      'Account type': r.accountType || '',
      'Due now (Rs)': num2(r.recoverable),
      'Owes (Rs)': num2(r.outstanding),
      'Pending COD (Rs)': num2(r.pendingCod?.total),
      'Wallet balance (Rs)': main ? num2(main.balance) : '',
      'Credit limit (Rs)': main ? num2(main.creditLimit) : '',
      'Cargo wallet balance (Rs)': cargo ? num2(cargo.balance) : '',
      'Payment': PAYMENT_LABEL[r.paymentStatus || 'unpaid'],
      'Paid since opened (Rs)': num2(r.payments?.total),
      'Notices sent': r.notices?.count || 0,
      'Last notice': exportDateTime(r.notices?.lastAt),
      'Assigned to': r.assignedTo?.name || '',
      'Shipments on hold': r.holds?.onHold || 0,
      'Opened': exportDateTime(r.openedAt),
      'Status': r.status,
      'Outcome': r.status !== 'open' && r.resolution ? (RESOLUTION_LABEL[r.resolution] || r.resolution) : '',
    };
  }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Wallet Recovery');
  XLSX.writeFile(book, `wallet-recovery-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
const EVENT_LABEL: Record<string, string> = {
  opened: 'Case opened', reopened: 'Case reopened', amount_changed: 'Amount changed', payment: 'Payment received',
  notified: 'Notice sent', reminder: 'Reminder sent', notify_failed: 'Message not sent', assigned: 'Assignment',
  note: 'Note', resolved: 'Resolved', closed: 'Closed', account_type: 'Account type',
  hold_requested: 'Hold requested', hold_confirmed: 'Hold confirmed by courier', hold_failed: 'Courier refused the hold',
  hold_cancelled: 'Hold withdrawn', release_requested: 'Release requested', hold_released: 'Release confirmed by courier', hold_ended: 'Hold ended',
};
const HOLD_LABEL: Record<HoldStatus, string> = {
  hold_requested: 'Hold requested', on_hold: 'On hold', hold_failed: 'Courier refused', cancelled: 'Withdrawn',
  release_requested: 'Release requested', released: 'Released', ended: 'Ended',
};
const HOLD_STYLE: Record<HoldStatus, string> = {
  hold_requested: 'bg-[#FEF3C7] text-[#92400E]', on_hold: 'bg-[#FEE2E2] text-[#991B1B]', hold_failed: 'bg-[#F1F5F9] text-[#475569]',
  cancelled: 'bg-[#F1F5F9] text-[#475569]', release_requested: 'bg-[#E0F2FE] text-[#075985]', released: 'bg-[#DCFCE7] text-[#166534]',
  ended: 'bg-[#F1F5F9] text-[#475569]',
};
const HOLD_EVENT_LABEL: Record<string, string> = {
  requested: 'Requested', confirmed: 'Courier confirmed the hold', failed: 'Courier refused', cancelled: 'Withdrawn',
  release_requested: 'Release requested', released: 'Courier confirmed the release', ended: 'Ended', note: 'Note',
};
const HINT: Record<Shipment['holdHint'], { label: string; style: string; tip: string }> = {
  candidate: { label: 'Can be held', style: 'bg-[#FEF3C7] text-[#92400E]', tip: 'Prepaid and still in transit' },
  cod: { label: 'COD', style: 'bg-[#E0F2FE] text-[#075985]', tip: 'Its COD pays the dues through the COD run once delivered: holding it delays your own recovery' },
  out_for_delivery: { label: 'Out for delivery', style: 'bg-[#F1F5F9] text-[#475569]', tip: 'Usually too late to hold' },
};

function WalletLines({ wallets }: { wallets: WalletLine[] }) {
  return (
    <div className="flex flex-col gap-0.5">
      {wallets.map((w) => (
        <div key={w.kind} className="text-[11px] whitespace-nowrap">
          <span className="text-[#94A3B8]">{w.kind === 'cargo' ? 'Cargo' : 'B2C'}:</span>{' '}
          <span className={w.balance < 0 ? 'text-[#DC2626] font-semibold' : 'text-[#0F172A]'}>{rs(w.balance)}</span>
          {w.creditLimit > 0 && <span className="text-[#94A3B8]"> · limit {rs(w.creditLimit)}</span>}
        </div>
      ))}
    </div>
  );
}

/* ─── One hold: what was done + the next step with the courier ─────────────────────────────────────
   A hold / release only counts once the courier confirms it: staff type the courier's confirmation (ticket number,
   email subject, panel reference) — the backend refuses a confirmation without one. */
type HoldMode = '' | 'confirm' | 'fail' | 'cancel' | 'release' | 'confirmRelease';
const MODE_TEXT: Record<Exclude<HoldMode, ''>, { title: string; field: string; placeholder: string; url: string; button: string; danger?: boolean; needsRef?: boolean }> = {
  confirm: { title: 'The courier confirmed the hold', field: 'Courier confirmation', placeholder: 'Ticket no. / email subject / panel reference', url: 'confirm', button: 'Mark on hold', needsRef: true },
  fail: { title: 'The courier could not hold it', field: 'What the courier said', placeholder: 'e.g. already out for delivery', url: 'fail', button: 'Record refusal', danger: true },
  cancel: { title: 'Withdraw this hold request', field: 'Note (optional)', placeholder: 'e.g. picked by mistake', url: 'cancel', button: 'Withdraw', danger: true },
  release: { title: 'Release this shipment now', field: 'Why', placeholder: 'e.g. seller promised to pay today', url: 'release', button: 'Request release' },
  confirmRelease: { title: 'The courier confirmed the release', field: 'Courier confirmation', placeholder: 'Ticket no. / email subject / panel reference', url: 'confirm-release', button: 'Mark released', needsRef: true },
};

function HoldActions({ hold, canEdit, onDone, notify }: {
  hold: Hold; canEdit: boolean; onDone: () => void; notify: (type: 'success' | 'error', text: string) => void;
}) {
  const [mode, setMode] = useState<HoldMode>('');
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (!canEdit) return null;
  const options: HoldMode[] =
    hold.status === 'hold_requested' ? ['confirm', 'fail', 'cancel'] :
    hold.status === 'on_hold' ? ['release'] :
    hold.status === 'release_requested' ? ['confirmRelease'] : [];
  if (!options.length) return null;

  const submit = async () => {
    if (!mode) return;
    const m = MODE_TEXT[mode];
    setBusy(true);
    try {
      const body = m.needsRef ? { reference: text.trim(), note: note.trim() } : mode === 'cancel' ? { note: text.trim() } : { reason: text.trim() };
      const { data } = await apiClient.post(`/wallet-recovery/admin/holds/${hold._id}/${m.url}`, body);
      notify('success', data?.message || 'Done');
      setMode(''); setText(''); setNote('');
      onDone();
    } catch (e) {
      notify('error', errMsg(e, 'Could not do that. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const minLen = mode === 'cancel' ? 0 : 3;
  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button key={o} type="button" onClick={() => { setMode(mode === o ? '' : o); setText(''); setNote(''); }}
            className={`h-7 px-2.5 rounded-md border text-[11px] font-semibold transition-colors ${mode === o ? 'border-[#0F172A] bg-[#0F172A] text-white' : MODE_TEXT[o as Exclude<HoldMode, ''>].danger ? 'border-[#FECACA] text-[#B91C1C] bg-white hover:bg-[#FEF2F2]' : 'border-[#E2E8F0] text-[#334155] bg-white hover:border-[#00A86B] hover:text-[#00A86B]'}`}>
            {o === 'confirm' ? 'Courier confirmed' : o === 'fail' ? 'Courier refused' : o === 'cancel' ? 'Withdraw' : o === 'release' ? 'Release now' : 'Courier released it'}
          </button>
        ))}
      </div>
      {mode && (
        <div className="mt-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
          <div className="text-[11.5px] font-semibold text-[#0F172A]">{MODE_TEXT[mode].title}</div>
          <label className="block mt-1.5 text-[10.5px] text-[#64748B]">{MODE_TEXT[mode].field}
            <input value={text} onChange={(e) => setText(e.target.value.slice(0, MODE_TEXT[mode].needsRef ? 200 : 500))} placeholder={MODE_TEXT[mode].placeholder}
              className="mt-0.5 w-full h-8 px-2 rounded-md border border-[#E2E8F0] bg-white text-[12px] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]" />
          </label>
          {MODE_TEXT[mode].needsRef && (
            <label className="block mt-1.5 text-[10.5px] text-[#64748B]">Note (optional)
              <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} placeholder="Who confirmed, anything to remember"
                className="mt-0.5 w-full h-8 px-2 rounded-md border border-[#E2E8F0] bg-white text-[12px] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]" />
            </label>
          )}
          <div className="mt-2 flex gap-2">
            <button type="button" disabled={busy || text.trim().length < minLen} onClick={submit}
              className={`h-7 px-3 rounded-md text-white text-[11px] font-semibold disabled:opacity-50 inline-flex items-center gap-1.5 ${MODE_TEXT[mode].danger ? 'bg-[#B91C1C]' : 'bg-[#00A86B]'}`}>
              {busy && <Loader2 className="w-3 h-3 animate-spin" />}{MODE_TEXT[mode].button}
            </button>
            <button type="button" onClick={() => setMode('')} className="h-7 px-3 rounded-md border border-[#E2E8F0] text-[11px] font-semibold text-[#475569] bg-white">Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

function HoldCard({ hold, canEdit, onDone, notify, showSeller }: {
  hold: Hold; canEdit: boolean; onDone: () => void; notify: (type: 'success' | 'error', text: string) => void; showSeller?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`rounded-xl border p-3 bg-white ${hold.overdue ? 'border-[#FCA5A5]' : 'border-[#E2E8F0]'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[12.5px] font-bold text-[#0F172A]">{hold.awb || '—'}</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${HOLD_STYLE[hold.status]}`}>{HOLD_LABEL[hold.status]}</span>
            {hold.overdue && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#DC2626] text-white">Held {hold.heldDays} days</span>}
            {hold.payment === 'COD' && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E0F2FE] text-[#075985]">COD</span>}
          </div>
          <div className="text-[11px] text-[#64748B] mt-0.5">
            Order {hold.orderId} · {rs(hold.value)} · {hold.courier || 'Courier'}
            {hold.provider && <span className="text-[#94A3B8]"> · booked via {hold.provider}{hold.courierAccountName ? ` (${hold.courierAccountName})` : ''}</span>}
          </div>
          {showSeller && hold.case && (
            <div className="text-[11px] text-[#0F172A] mt-0.5">
              {hold.case.sellerName}{hold.case.sellerCode ? ` · ID ${hold.case.sellerCode}` : ''}{hold.case.company ? ` · ${hold.case.company}` : ''}
              <span className="text-[#94A3B8]"> · case {hold.case.status}{hold.case.status === 'open' ? `, due ${rs(hold.case.recoverable)}` : ''}</span>
            </div>
          )}
        </div>
        <div className="text-[10.5px] text-[#94A3B8] text-right leading-relaxed">
          Requested {fmt(hold.requestedAt)}{hold.requestedBy?.name ? ` by ${hold.requestedBy.name}` : ''}
          {hold.heldAt && <><br />On hold {fmt(hold.heldAt)}{hold.holdReference ? ` · ref ${hold.holdReference}` : ''}</>}
          {hold.releaseRequestedAt && <><br />Release asked {fmt(hold.releaseRequestedAt)}</>}
          {hold.releasedAt && <><br />Released {fmt(hold.releasedAt)}{hold.releaseReference ? ` · ref ${hold.releaseReference}` : ''}</>}
        </div>
      </div>
      {hold.status === 'release_requested' && hold.releaseReason && <div className="mt-1.5 text-[11px] text-[#075985]">Release: {hold.releaseReason}</div>}
      {(hold.status === 'ended' || hold.status === 'hold_failed' || hold.status === 'cancelled') && hold.endReason && <div className="mt-1.5 text-[11px] text-[#475569]">{hold.endReason}</div>}
      <HoldActions hold={hold} canEdit={canEdit} onDone={onDone} notify={notify} />
      {!!hold.events?.length && (
        <button type="button" onClick={() => setOpen((v) => !v)} className="mt-2 text-[11px] font-semibold text-[#00A86B]">{open ? 'Hide steps' : `Steps (${hold.events.length})`}</button>
      )}
      {open && (
        <ol className="mt-1.5 flex flex-col gap-1">
          {hold.events!.map((e) => (
            <li key={e._id} className="text-[11px] text-[#475569]">
              <span className="font-semibold text-[#0F172A]">{HOLD_EVENT_LABEL[e.type] || e.type}</span> · {fmt(e.at)} · {e.by?.name || 'System'}
              {e.reference && <> · ref {e.reference}</>}{e.note && <> — {e.note}</>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/* ─── Case drawer ────────────────────────────────────────────────────────────────────────────────── */
function CaseDrawer({ id, canEdit, staff, onClose, onChanged }: {
  id: string; canEdit: boolean; staff: Staff[] | null; onClose: () => void; onChanged: () => void;
}) {
  const navigate = useNavigate();
  const { toast, showToast, closeToast } = useToast();
  const [reload, setReload] = useState(0);
  // what was loaded, and for which request: loading = the answer for the current one has not come yet
  const detailKey = `${id}|${reload}`;
  const [loaded, setLoaded] = useState<{ key: string; data: Detail | null; error: string } | null>(null);
  const data = loaded?.data ?? null;
  const loading = !loaded || loaded.key !== detailKey;
  const error = loaded?.key === detailKey ? loaded.error : '';
  const [tab, setTab] = useState<'shipments' | 'holds' | 'payments' | 'history' | 'earlier'>('shipments');
  const [ships, setShips] = useState<{ rows: Shipment[]; totals: ShipTotals; truncated: boolean; caseOpen: boolean } | null>(null);
  const [shipsError, setShipsError] = useState('');
  // Phase 2: shipments picked for a hold, and this case's holds
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [holdNote, setHoldNote] = useState('');
  const [holdList, setHoldList] = useState<Hold[] | null>(null);
  const [holdsReload, setHoldsReload] = useState(0);
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [closing, setClosing] = useState(false);
  const [reason, setReason] = useState('');

  useEffect(() => {
    let alive = true;
    apiClient.get(`/wallet-recovery/admin/cases/${id}`)
      .then(({ data: res }) => { if (alive) setLoaded({ key: detailKey, data: res.data, error: '' }); })
      // keep showing what was loaded before; say what went wrong
      .catch((e) => { if (alive) setLoaded((prev) => ({ key: detailKey, data: prev?.data ?? null, error: errMsg(e, 'Could not load the case') })); });
    return () => { alive = false; };
  }, [id, detailKey]);

  useEffect(() => {
    let alive = true;
    apiClient.get(`/wallet-recovery/admin/cases/${id}/shipments`)
      .then(({ data: res }) => { if (alive) { setShips(res.data); setShipsError(''); setPicked(new Set()); } })
      .catch((e) => { if (alive) setShipsError(errMsg(e, 'Could not load the shipments')); });
    return () => { alive = false; };
  }, [id, holdsReload]);

  useEffect(() => {
    let alive = true;
    apiClient.get(`/wallet-recovery/admin/cases/${id}/holds`)
      .then(({ data: res }) => { if (alive) setHoldList(res.data.rows || []); })
      .catch(() => { if (alive) setHoldList([]); });
    return () => { alive = false; };
  }, [id, holdsReload]);

  // a hold changed: shipments, holds, the case (history, counts) and the list behind
  const holdsChanged = () => { setHoldsReload((n) => n + 1); setReload((n) => n + 1); onChanged(); };

  const requestHolds = async () => {
    const rows = (ships?.rows || []).filter((s) => picked.has(s._id));
    if (!rows.length) return;
    const cod = rows.filter((s) => s.payment === 'COD').length;
    const ofd = rows.filter((s) => s.status === 'Out for Delivery').length;
    const warn = [
      cod ? `${cod} of them COD: once delivered, their COD pays the dues through the COD run — holding them delays your own recovery.` : '',
      ofd ? `${ofd} out for delivery: usually too late for the courier to hold.` : '',
    ].filter(Boolean).join('\n');
    if (!await appConfirm(`Request a hold on ${rows.length} shipment(s)?${warn ? `\n\n${warn}` : ''}\n\nNext: ask the courier, then record its confirmation on the Holds tab.`)) return;
    const ok = await act('hold', () => apiClient.post(`/wallet-recovery/admin/cases/${id}/holds`, { orderIds: rows.map((s) => s._id), note: holdNote.trim() }));
    if (ok) { setHoldNote(''); setHoldsReload((n) => n + 1); setTab('holds'); }
  };

  const act = async (key: string, fn: () => Promise<{ data: { message?: string } }>, okText?: string) => {
    setBusy(key);
    try {
      const { data: res } = await fn();
      showToast('success', okText || res?.message || 'Done');
      setReload((n) => n + 1);
      onChanged();
      return true;
    } catch (e) {
      showToast('error', errMsg(e, 'Could not do that. Please try again.'));
      return false;
    } finally {
      setBusy('');
    }
  };

  const c = data?.case;
  const live = data?.live;
  // the list shows the last check; the drawer always shows the wallets now
  const drift = !!(c && live && c.status === 'open' && Math.abs((live.recoverable || 0) - (c.recoverable || 0)) >= 0.01);
  const assignedId = c?.assignedTo?.id ? String(c.assignedTo.id) : '';
  // the current assignee may have lost access meanwhile: still show them in the list
  const staffOptions = staff && assignedId && !staff.some((s) => s.id === assignedId)
    ? [{ id: assignedId, kind: 'employee' as const, name: c?.assignedTo?.name || 'Staff', detail: 'no longer has access', access: 'view' as const }, ...staff]
    : staff || [];
  const assignTo = (staffId: string) => {
    const who = staffOptions.find((s) => s.id === staffId);
    act('assign', () => apiClient.post(`/wallet-recovery/admin/cases/${id}/assign`, { staffId: staffId || null, kind: who?.kind }),
      who ? `Assigned to ${who.name}` : 'Unassigned');
  };

  return (
    <div className="fixed inset-0 z-[300] flex justify-end bg-black/30" onClick={onClose}>
      <Toast toast={toast} onClose={closeToast} />
      <div className="h-full w-full max-w-[920px] bg-[#F8FAFC] shadow-2xl overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 bg-white border-b border-[#E2E8F0] px-5 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-[16px] font-bold text-[#0F172A] truncate">{c?.sellerName || data?.seller?.fullname || 'Seller'}</h3>
              {c && <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${STATUS_STYLE[c.status]}`}>{c.status}</span>}
              {c?.accountType && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EEF2FF] text-[#4338CA] capitalize">{c.accountType}</span>}
              {data?.seller?.isBlocked && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF2F2] text-[#B91C1C]">Blocked</span>}
            </div>
            <div className="text-[12px] text-[#64748B] mt-0.5 truncate">
              {c?.sellerCode ? `ID ${c.sellerCode}` : ''}{c?.company ? ` · ${c.company}` : ''}{c?.email ? ` · ${c.email}` : ''}{c?.phone ? ` · ${c.phone}` : ''}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {data?.seller && (
              <button type="button" onClick={() => navigate('/admin/profile', { state: { user: { id: data.seller!._id, userId: data.seller!.userId, name: data.seller!.fullname, email: data.seller!.email, phone: data.seller!.phone, company: data.seller!.company } } })}
                className="h-8 px-3 rounded-lg border border-[#E2E8F0] bg-white text-[12px] font-semibold text-[#334155] hover:border-[#00A86B] hover:text-[#00A86B] inline-flex items-center gap-1.5">
                <ExternalLink className="w-3.5 h-3.5" /> Profile
              </button>
            )}
            <button type="button" onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-lg hover:bg-[#F1F5F9] flex items-center justify-center text-[#64748B]"><X className="w-4 h-4" /></button>
          </div>
        </div>

        {loading && !data ? (
          <div className="p-10 text-center text-[#94A3B8] text-sm">Loading…</div>
        ) : error && !data ? (
          <div className="p-10 text-center text-[#DC2626] text-sm">{error}</div>
        ) : c && (
          <div className="p-5 flex flex-col gap-4">
            {/* figures */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
                <div className="text-[11px] font-semibold text-[#64748B]">Due now (to recharge)</div>
                <div className="text-[22px] font-bold text-[#DC2626] mt-1">{rs(live ? live.recoverable : c.recoverable)}</div>
                <div className="text-[11px] text-[#94A3B8] mt-1">Outstanding {rs(live ? live.outstanding : c.outstanding)} − pending COD {rs(live ? live.pendingCod.total : c.pendingCod.total)}</div>
              </div>
              <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
                <div className="text-[11px] font-semibold text-[#64748B]">Wallets now</div>
                <div className="mt-1.5"><WalletLines wallets={live ? live.wallets : c.wallets} /></div>
                <div className="text-[11px] text-[#94A3B8] mt-1.5">
                  {(live?.accountType || c.accountType) === 'prepaid' ? 'Prepaid: the whole negative balance is due' : 'Postpaid: only the part beyond the credit limit is due'}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
                <div className="text-[11px] font-semibold text-[#64748B]">Pending COD</div>
                <div className="text-[13px] text-[#0F172A] mt-1.5 leading-relaxed">
                  To be remitted {rs(live?.pendingCod.toBeRemitted ?? c.pendingCod.toBeRemitted)}<br />
                  Initiated {rs(live?.pendingCod.initiated ?? c.pendingCod.initiated)}<br />
                  {(live?.pendingCod.recoveryDue ?? c.pendingCod.recoveryDue) > 0 && <>Recovery due −{rs(live?.pendingCod.recoveryDue ?? c.pendingCod.recoveryDue)}<br /></>}
                </div>
              </div>
            </div>

            {drift && (
              <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-[12px] text-[#92400E] flex items-center justify-between gap-3">
                <span>The wallets changed since the last check ({rs(c.recoverable)} → {rs(live!.recoverable)}). Check now to update the case.</span>
                <button type="button" disabled={!!busy} onClick={() => act('refresh', () => apiClient.post(`/wallet-recovery/admin/cases/${id}/refresh`), 'Checked')}
                  className="h-7 px-3 rounded-md bg-[#92400E] text-white text-[11px] font-semibold disabled:opacity-60">Check now</button>
              </div>
            )}

            <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-[12px]">
              <div><div className="text-[#94A3B8]">Opened</div><div className="font-semibold text-[#0F172A]">{fmt(c.openedAt)}</div></div>
              <div><div className="text-[#94A3B8]">Payment</div><div className="font-semibold text-[#0F172A]">{PAYMENT_LABEL[c.paymentStatus || 'unpaid']}{c.payments?.total ? ` · ${rs(c.payments.total)}` : ''}</div></div>
              <div><div className="text-[#94A3B8]">Seller told</div><div className="font-semibold text-[#0F172A]">{c.notices?.count ? `${c.notices.count}× · last ${fmt(c.notices.lastAt)}` : 'Not yet'}</div></div>
              <div><div className="text-[#94A3B8]">{c.status === 'open' ? 'Next reminder' : 'Ended'}</div><div className="font-semibold text-[#0F172A]">{c.status === 'open' ? (c.notices?.nextReminderAt ? fmt(c.notices.nextReminderAt) : 'None planned') : `${fmt(c.resolvedAt)} · ${RESOLUTION_LABEL[c.resolution || ''] || c.resolution || ''}`}</div></div>
              {c.status === 'closed' && c.closedReason && <div className="col-span-2 md:col-span-4"><div className="text-[#94A3B8]">Reason</div><div className="font-semibold text-[#0F172A]">{c.closedReason}</div></div>}
              <div className="col-span-2 md:col-span-4">
                <div className="text-[#94A3B8]">Assigned to</div>
                {staff && c.status === 'open' ? (
                  /* admin only: pick any staff member with Wallet Recovery access */
                  <div className="flex items-center gap-2 mt-0.5">
                    <UserCheck className="w-3.5 h-3.5 text-[#64748B]" />
                    <select value={assignedId} disabled={!!busy} onChange={(e) => assignTo(e.target.value)}
                      className="h-8 px-2 rounded-lg border border-[#E2E8F0] bg-white text-[12px] font-semibold text-[#0F172A] min-w-[220px] disabled:opacity-60">
                      <option value="">Nobody</option>
                      {staffOptions.map((s) => (
                        <option key={`${s.kind}-${s.id}`} value={s.id}>
                          {s.name}{s.detail ? ` (${s.detail})` : ''}{s.access === 'view' ? ' · view only' : ''}
                        </option>
                      ))}
                    </select>
                    {busy === 'assign' && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#64748B]" />}
                  </div>
                ) : (
                  <div className="font-semibold text-[#0F172A]">{c.assignedTo?.name || 'Nobody'}</div>
                )}
              </div>
            </div>

            {/* actions */}
            {c.status === 'open' && (
              canEdit ? (
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={!!busy} onClick={() => act('notify', () => apiClient.post(`/wallet-recovery/admin/cases/${id}/notify`))}
                    className="h-9 px-4 rounded-lg bg-[#00A86B] text-white text-[12px] font-semibold disabled:opacity-60 inline-flex items-center gap-1.5">
                    {busy === 'notify' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    {c.notices?.count ? 'Send reminder now' : 'Send dues notice'}
                  </button>
                  <button type="button" disabled={!!busy} onClick={() => act('refresh', () => apiClient.post(`/wallet-recovery/admin/cases/${id}/refresh`), 'Checked')}
                    className="h-9 px-4 rounded-lg border border-[#E2E8F0] bg-white text-[12px] font-semibold text-[#334155] hover:border-[#00A86B] hover:text-[#00A86B] disabled:opacity-60 inline-flex items-center gap-1.5">
                    {busy === 'refresh' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} Check wallet now
                  </button>
                  <button type="button" disabled={!!busy} onClick={() => setClosing((v) => !v)}
                    className="h-9 px-4 rounded-lg border border-[#FECACA] bg-white text-[12px] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-60 inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" /> Close case
                  </button>
                </div>
              ) : (
                <div className="text-[12px] text-[#94A3B8]">View only — you can't send reminders or change this case.</div>
              )
            )}
            {closing && canEdit && c.status === 'open' && (
              <div className="bg-white rounded-xl border border-[#FECACA] p-4">
                <div className="text-[12px] font-semibold text-[#0F172A]">Close this case</div>
                <p className="text-[11px] text-[#64748B] mt-0.5">The seller stays out of the queue for these dues. A new case opens only if the dues grow, or after the seller was once clear of dues.</p>
                <textarea value={reason} onChange={(e) => setReason(e.target.value.slice(0, 500))} rows={2} placeholder="Why (e.g. dues waived by management, legal follow-up)"
                  className="mt-2 w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-[12px] resize-none focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]" />
                <div className="mt-2 flex gap-2">
                  <button type="button" disabled={!!busy || reason.trim().length < 5}
                    onClick={async () => { if (await act('close', () => apiClient.post(`/wallet-recovery/admin/cases/${id}/close`, { reason: reason.trim() }), 'Case closed')) { setClosing(false); setReason(''); } }}
                    className="h-8 px-4 rounded-lg bg-[#B91C1C] text-white text-[12px] font-semibold disabled:opacity-50">Close case</button>
                  <button type="button" onClick={() => setClosing(false)} className="h-8 px-4 rounded-lg border border-[#E2E8F0] text-[12px] font-semibold text-[#475569]">Cancel</button>
                </div>
              </div>
            )}

            {/* tabs */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
              <div className="flex border-b border-[#E2E8F0] overflow-x-auto">
                {([
                  ['shipments', `In-transit shipments${ships ? ` (${ships.totals.all.count})` : ''}`],
                  ['holds', `Holds${holdList ? ` (${holdList.filter((h) => ['hold_requested', 'on_hold', 'release_requested'].includes(h.status)).length} active)` : ''}`],
                  ['payments', `Payments (${data?.payments.length || 0})`],
                  ['history', 'History'],
                  ['earlier', `Earlier cases (${data?.history.length || 0})`],
                ] as const).map(([k, label]) => (
                  <button key={k} type="button" onClick={() => setTab(k)}
                    className={`px-4 h-10 text-[12px] font-semibold whitespace-nowrap border-b-2 ${tab === k ? 'border-[#00A86B] text-[#00A86B]' : 'border-transparent text-[#64748B] hover:text-[#0F172A]'}`}>{label}</button>
                ))}
              </div>

              {tab === 'shipments' && (
                <div className="p-4">
                  <p className="text-[11px] text-[#64748B] mb-3">
                    Shipments on the way for this seller. Tick the ones to hold, request the hold, ask the courier, then record the courier's confirmation on the Holds tab — a shipment shows "On hold" only after that.
                    COD shipments pay the dues through the COD run once delivered, so holding them delays your own recovery.
                  </p>
                  {shipsError ? <div className="text-[12px] text-[#DC2626]">{shipsError}</div> : !ships ? <div className="text-[12px] text-[#94A3B8]">Loading…</div> : (
                    <>
                      {canEdit && ships.caseOpen && picked.size > 0 && (
                        <div className="mb-3 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-2.5 flex flex-col md:flex-row md:items-center gap-2">
                          <span className="text-[12px] font-semibold text-[#92400E] whitespace-nowrap">{picked.size} picked · {rs((ships.rows || []).filter((s) => picked.has(s._id)).reduce((t, s) => t + (s.value || 0), 0))}</span>
                          <input value={holdNote} onChange={(e) => setHoldNote(e.target.value.slice(0, 500))} placeholder="Note for the hold (optional)"
                            className="flex-1 h-8 px-2 rounded-md border border-[#E2E8F0] bg-white text-[12px] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]" />
                          <button type="button" disabled={!!busy} onClick={requestHolds}
                            className="h-8 px-3 rounded-md bg-[#B45309] text-white text-[11.5px] font-semibold disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap">
                            {busy === 'hold' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Lock className="w-3 h-3" />} Request hold
                          </button>
                          <button type="button" onClick={() => setPicked(new Set())} className="h-8 px-3 rounded-md border border-[#E2E8F0] bg-white text-[11.5px] font-semibold text-[#475569]">Clear</button>
                        </div>
                      )}
                      {!ships.caseOpen && <div className="mb-3 text-[11px] text-[#94A3B8]">The case is not open: no new holds.</div>}
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-3 text-[11px]">
                        {([['all', 'All on the way'], ['candidates', 'Can be held'], ['onHold', 'On hold'], ['prepaid', 'Prepaid'], ['cod', 'COD']] as const).map(([k, l]) => (
                          <div key={k} className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2">
                            <div className="text-[#64748B]">{l}</div>
                            <div className="font-bold text-[#0F172A] text-[13px]">{ships.totals[k].count} · {rs(ships.totals[k].value)}</div>
                          </div>
                        ))}
                      </div>
                      {ships.rows.length === 0 ? <div className="text-[12px] text-[#94A3B8] py-4 text-center">No shipments on the way.</div> : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-[11.5px] min-w-[760px]">
                            <thead><tr className="text-[10px] uppercase tracking-wider text-[#64748B] border-b border-[#E2E8F0]">
                              {canEdit && ships.caseOpen && (
                                <th className="py-2 pr-2 w-6">
                                  <input type="checkbox" aria-label="Pick every shipment that can be held" title="Pick every shipment that can be held" className="accent-[#B45309]"
                                    checked={ships.rows.some((s) => s.holdable) && ships.rows.filter((s) => s.holdable).every((s) => picked.has(s._id))}
                                    onChange={(e) => setPicked(e.target.checked ? new Set(ships.rows.filter((s) => s.holdable).map((s) => s._id)) : new Set())} />
                                </th>
                              )}
                              <th className="py-2 pr-3">Order / AWB</th><th className="py-2 pr-3">Courier</th><th className="py-2 pr-3">Status</th><th className="py-2 pr-3">Payment</th><th className="py-2 pr-3">Value</th><th className="py-2 pr-3">Shipped</th><th className="py-2 pr-3">To</th><th className="py-2">Hold</th>
                            </tr></thead>
                            <tbody>
                              {ships.rows.map((s) => (
                                <tr key={s._id} className="border-b border-[#F1F5F9] align-top">
                                  {canEdit && ships.caseOpen && (
                                    <td className="py-2 pr-2">
                                      {s.holdable && (
                                        <input type="checkbox" aria-label={`Pick ${s.awb || s.orderId}`} className="accent-[#B45309]" checked={picked.has(s._id)}
                                          onChange={(e) => setPicked((prev) => { const n = new Set(prev); if (e.target.checked) n.add(s._id); else n.delete(s._id); return n; })} />
                                      )}
                                    </td>
                                  )}
                                  <td className="py-2 pr-3">
                                    <button type="button" className="font-semibold text-[#00A86B] hover:underline" onClick={() => navigate(`/admin/order-tracking?id=${s.orderId}`)}>{s.orderId}</button>
                                    <div className="text-[#94A3B8]">{s.awb || '—'}</div>
                                  </td>
                                  <td className="py-2 pr-3">{s.courier || '—'}<div className="text-[#94A3B8]">{s.wallet}</div></td>
                                  <td className="py-2 pr-3">{s.status}</td>
                                  <td className="py-2 pr-3">{s.payment}</td>
                                  <td className="py-2 pr-3">{rs(s.value)}</td>
                                  <td className="py-2 pr-3 whitespace-nowrap">{fmtDate(s.shippedAt)}</td>
                                  <td className="py-2 pr-3">{s.destination || '—'}</td>
                                  <td className="py-2">
                                    {s.hold && ['hold_requested', 'on_hold', 'release_requested'].includes(s.hold.status)
                                      ? <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${HOLD_STYLE[s.hold.status]}`}>{HOLD_LABEL[s.hold.status]}</span>
                                      : <span title={HINT[s.holdHint].tip} className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${HINT[s.holdHint].style}`}>{HINT[s.holdHint].label}</span>}
                                    {s.hold && !['hold_requested', 'on_hold', 'release_requested'].includes(s.hold.status) && (
                                      <div className="text-[10px] text-[#94A3B8] mt-0.5">last hold: {HOLD_LABEL[s.hold.status].toLowerCase()}</div>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          {ships.truncated && <div className="text-[11px] text-[#94A3B8] mt-2">Showing the latest 500.</div>}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {tab === 'holds' && (
                <div className="p-4">
                  <p className="text-[11px] text-[#64748B] mb-3">
                    Every hold for this seller. Ask the courier (call, email or its panel) and record its confirmation here: only then is a shipment "On hold" / "Released".
                    When the dues are paid (or the case ends) every hold becomes "Release requested" by itself.
                  </p>
                  {!holdList ? <div className="text-[12px] text-[#94A3B8]">Loading…</div> : holdList.length === 0 ? (
                    <div className="text-[12px] text-[#94A3B8] py-4 text-center">No holds yet. Pick shipments on the In-transit shipments tab.</div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {holdList.map((h) => <HoldCard key={h._id} hold={h} canEdit={canEdit} onDone={holdsChanged} notify={showToast} />)}
                    </div>
                  )}
                </div>
              )}

              {tab === 'payments' && (
                <div className="p-4">
                  <p className="text-[11px] text-[#64748B] mb-3">Money that came into the seller's wallets since this case opened (recharges, COD adjustments, refunds, admin credits), from the passbook. Transfers between the seller's own two wallets are not counted.</p>
                  {!data?.payments.length ? <div className="text-[12px] text-[#94A3B8] py-4 text-center">No payments yet.</div> : (
                    <table className="w-full text-left text-[12px]">
                      <thead><tr className="text-[10px] uppercase tracking-wider text-[#64748B] border-b border-[#E2E8F0]"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Wallet</th><th className="py-2 pr-3">Description</th><th className="py-2 text-right">Amount</th></tr></thead>
                      <tbody>
                        {data.payments.map((p) => (
                          <tr key={p._id} className="border-b border-[#F1F5F9]">
                            <td className="py-2 pr-3 whitespace-nowrap">{fmt(p.date)}</td>
                            <td className="py-2 pr-3">{p.wallet === 'cargo' ? 'Cargo' : 'B2C'}</td>
                            <td className="py-2 pr-3">{p.description || '—'}</td>
                            <td className="py-2 text-right font-semibold text-[#0F6B38]">{rs(p.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {tab === 'history' && (
                <div className="p-4">
                  {canEdit && (
                    <div className="mb-4">
                      <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 1000))} rows={2} placeholder="Add a note (call made, promise to pay on…)"
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-[12px] resize-none focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]" />
                      <button type="button" disabled={!!busy || !note.trim()}
                        onClick={async () => { if (await act('note', () => apiClient.post(`/wallet-recovery/admin/cases/${id}/note`, { note: note.trim() }), 'Note saved')) setNote(''); }}
                        className="mt-1.5 h-8 px-3 rounded-md bg-[#0F172A] text-white text-[11px] font-semibold disabled:opacity-50 inline-flex items-center gap-1.5">
                        {busy === 'note' && <Loader2 className="w-3 h-3 animate-spin" />}Save note
                      </button>
                    </div>
                  )}
                  <ol className="flex flex-col gap-3">
                    {c.events.map((e) => (
                      <li key={e._id} className="flex gap-3">
                        <div className={`mt-1 w-2 h-2 rounded-full shrink-0 ${e.type === 'notify_failed' ? 'bg-[#DC2626]' : e.type === 'payment' || e.type === 'resolved' ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`} />
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold text-[#0F172A]">{EVENT_LABEL[e.type] || e.type}<span className="font-normal text-[#94A3B8]"> · {fmt(e.at)} · {e.by?.name || 'System'}</span></div>
                          {e.note && <div className="text-[12px] text-[#475569] whitespace-pre-wrap break-words">{e.note}</div>}
                          {Array.isArray(e.data?.errors) && (e.data!.errors as string[]).length > 0 && (
                            <div className="text-[11px] text-[#DC2626]">{(e.data!.errors as string[]).join('; ')}</div>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {tab === 'earlier' && (
                <div className="p-4">
                  {!data?.history.length ? <div className="text-[12px] text-[#94A3B8] py-4 text-center">No earlier cases for this seller.</div> : (
                    <table className="w-full text-left text-[12px]">
                      <thead><tr className="text-[10px] uppercase tracking-wider text-[#64748B] border-b border-[#E2E8F0]"><th className="py-2 pr-3">Opened</th><th className="py-2 pr-3">Ended</th><th className="py-2 pr-3">Highest due</th><th className="py-2">Outcome</th></tr></thead>
                      <tbody>
                        {data.history.map((h) => (
                          <tr key={h._id} className="border-b border-[#F1F5F9]">
                            <td className="py-2 pr-3">{fmtDate(h.openedAt)}</td>
                            <td className="py-2 pr-3">{h.status === 'open' ? 'Open' : fmtDate(h.resolvedAt)}</td>
                            <td className="py-2 pr-3">{rs(h.highestRecoverable ?? h.openingRecoverable)}</td>
                            <td className="py-2">{RESOLUTION_LABEL[h.resolution || ''] || h.status}{h.closedReason ? ` — ${h.closedReason}` : ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Settings (admin only) ──────────────────────────────────────────────────────────────────────── */
function SettingsPanel({ summary, onSaved }: { summary: Summary; onSaved: () => void }) {
  const { toast, showToast, closeToast } = useToast();
  // the page re-mounts this panel (key) when the saved settings change, so the form always starts from them
  const [form, setForm] = useState<Settings>(summary.settings);
  const [saving, setSaving] = useState(false);
  const pick = (s: Settings) => JSON.stringify([s.autoNotify, Number(s.reminderHours), Number(s.maxReminders), Number(s.minAmount), Number(s.holdAlertDays), String(s.opsEmails || '').trim()]);
  const changed = pick(form) !== pick(summary.settings);

  const save = async () => {
    if (form.autoNotify && !summary.settings.autoNotify && summary.counts.open > 0) {
      const ok = await appConfirm(`Turning on automatic notices: ${summary.noticesDueNow} seller(s) in the queue will be emailed in the next run (${summary.sendingHours}). Continue?`);
      if (!ok) return;
    }
    setSaving(true);
    try {
      await apiClient.put('/wallet-recovery/admin/settings', {
        autoNotify: form.autoNotify, reminderHours: Number(form.reminderHours), maxReminders: Number(form.maxReminders), minAmount: Number(form.minAmount),
        holdAlertDays: Number(form.holdAlertDays), opsEmails: String(form.opsEmails || ''),
      });
      showToast('success', 'Settings saved');
      onSaved();
    } catch (e) {
      showToast('error', errMsg(e, 'Could not save the settings'));
    } finally {
      setSaving(false);
    }
  };

  const input = 'h-9 w-24 px-2 rounded-lg border border-[#E2E8F0] bg-white text-[12px] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]';
  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-4 mb-5">
      <Toast toast={toast} onClose={closeToast} />
      <div className="flex items-center gap-2 mb-3">
        <Settings2 className="w-4 h-4 text-[#64748B]" />
        <span className="text-[13px] font-bold text-[#0F172A]">Notices to sellers</span>
        {summary.settings.updatedBy && <span className="text-[11px] text-[#94A3B8]">· last changed by {summary.settings.updatedBy} {summary.settings.updatedAt ? `on ${fmt(summary.settings.updatedAt)}` : ''}</span>}
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={form.autoNotify} onChange={(e) => setForm({ ...form, autoNotify: e.target.checked })} className="w-4 h-4 accent-[#00A86B]" />
          <span className="text-[12px] font-semibold text-[#0F172A]">Send notices and reminders automatically</span>
        </label>
        <label className="text-[11px] text-[#64748B] flex flex-col gap-1">Reminder every (hours)
          <input type="number" min={12} max={720} value={form.reminderHours} onChange={(e) => setForm({ ...form, reminderHours: Number(e.target.value) })} className={input} />
        </label>
        <label className="text-[11px] text-[#64748B] flex flex-col gap-1">Reminders at most
          <input type="number" min={0} max={30} value={form.maxReminders} onChange={(e) => setForm({ ...form, maxReminders: Number(e.target.value) })} className={input} />
        </label>
        <label className="text-[11px] text-[#64748B] flex flex-col gap-1">Queue sellers owing at least (₹)
          <input type="number" min={0} value={form.minAmount} onChange={(e) => setForm({ ...form, minAmount: Number(e.target.value) })} className={input} />
        </label>
        <label className="text-[11px] text-[#64748B] flex flex-col gap-1" title="Couriers return long-held shipments to the seller, often with charges">Flag holds older than (days)
          <input type="number" min={1} max={30} value={form.holdAlertDays} onChange={(e) => setForm({ ...form, holdAlertDays: Number(e.target.value) })} className={input} />
        </label>
        <label className="text-[11px] text-[#64748B] flex flex-col gap-1 min-w-[240px] flex-1">Ops emails for releases (comma separated)
          <input type="text" value={form.opsEmails || ''} onChange={(e) => setForm({ ...form, opsEmails: e.target.value })} placeholder="ops@yourcompany.com"
            className="h-9 w-full px-2 rounded-lg border border-[#E2E8F0] bg-white text-[12px] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]" />
        </label>
        <button type="button" disabled={!changed || saving} onClick={save}
          className="h-9 px-4 rounded-lg bg-[#0F172A] text-white text-[12px] font-semibold disabled:opacity-40 inline-flex items-center gap-1.5">
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}Save
        </button>
      </div>
      <p className="text-[11px] text-[#94A3B8] mt-2">
        Automatic messages go out {summary.sendingHours}: by email{summary.whatsappEnabled ? ' and WhatsApp' : ''}. Staff can always send one from a case.
        {!summary.settings.autoNotify && ' Automatic sending is off: review the queue first, then turn it on.'}
      </p>
    </div>
  );
}

/* ─── Hold desk: every hold of the company that needs the courier ──────────────────────────────────── */
const DESK_TABS: { key: string; label: string }[] = [
  { key: 'todo', label: 'To do with courier' },
  { key: 'hold_requested', label: 'Holds to place' },
  { key: 'release_requested', label: 'Releases to do' },
  { key: 'on_hold', label: 'On hold' },
  { key: 'overdue', label: 'Held too long' },
  { key: 'done', label: 'Done' },
  { key: 'all', label: 'All' },
];

function HoldDesk({ summary, canEdit, onOpenCase, onChanged }: {
  summary: Summary | null; canEdit: boolean; onOpenCase: (caseId: string) => void; onChanged: () => void;
}) {
  const { toast, showToast, closeToast } = useToast();
  const [tab, setTab] = useState('todo');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const key = JSON.stringify([tab, query, page, reload]);
  const [res, setRes] = useState<{ key: string; rows: Hold[]; total: number; error: string } | null>(null);
  const loading = !res || res.key !== key;

  useEffect(() => {
    const t = window.setTimeout(() => { setQuery(search.trim()); setPage(1); }, 350);
    return () => window.clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let alive = true;
    const params = tab === 'overdue' ? { overdue: '1' } : { status: tab };
    apiClient.get('/wallet-recovery/admin/holds', { params: { ...params, search: query || undefined, page, limit: LIMIT } })
      .then(({ data }) => { if (alive) setRes({ key, rows: data.data.rows || [], total: data.data.total || 0, error: '' }); })
      .catch((e) => { if (alive) setRes({ key, rows: [], total: 0, error: errMsg(e, 'Could not load the hold desk') }); });
    return () => { alive = false; };
  }, [tab, query, page, key]);

  const h = summary?.holds;
  const pages = Math.max(1, Math.ceil((res?.total || 0) / LIMIT));
  return (
    <div>
      <Toast toast={toast} onClose={closeToast} />
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 mb-4">
        {[
          { label: 'Holds to place', value: h?.toPlace, hint: 'Requested — ask the courier, record its confirmation', tab: 'hold_requested' },
          { label: 'On hold', value: h?.onHold, hint: h ? `Worth ${rs(h.onHoldValue)}` : '', tab: 'on_hold' },
          { label: 'Releases to do', value: h?.toRelease, hint: 'Dues paid / case ended — tell the courier', tab: 'release_requested' },
          { label: 'Held too long', value: h?.overdue, hint: `On hold ${summary?.settings.holdAlertDays ?? 5}+ days: couriers may return them`, tab: 'overdue' },
        ].map((c) => (
          <button key={c.label} type="button" onClick={() => { setTab(c.tab); setPage(1); }}
            className={`text-left bg-white rounded-2xl border shadow-sm p-4 transition-colors ${tab === c.tab ? 'border-[#00A86B]' : 'border-[#E2E8F0] hover:border-[#CBD5E1]'}`}>
            <div className="text-[12px] font-semibold text-[#64748B]">{c.label}</div>
            <div className={`mt-1 text-[22px] font-bold ${c.tab === 'overdue' && (c.value || 0) > 0 ? 'text-[#DC2626]' : 'text-[#0F172A]'}`}>{summary ? c.value ?? 0 : '—'}</div>
            <div className="mt-1 text-[11px] text-[#94A3B8] leading-snug">{c.hint}</div>
          </button>
        ))}
      </div>
      <div className="flex flex-col lg:flex-row lg:items-center gap-3 mb-4">
        <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5 w-fit max-w-full overflow-x-auto">
          {DESK_TABS.map((t) => (
            <button key={t.key} type="button" onClick={() => { setTab(t.key); setPage(1); }}
              className={`h-8 px-3 rounded-md text-[12px] font-semibold whitespace-nowrap transition-colors ${tab === t.key ? 'bg-[#00A86B] text-white' : 'text-[#475569] hover:bg-[#F8FAFC]'}`}>{t.label}</button>
          ))}
        </div>
        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search AWB, order, courier, seller"
            className="w-full h-9 pl-9 pr-4 rounded-lg border border-[#E2E8F0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]" />
        </div>
      </div>
      {loading ? <div className="p-8 text-center text-[#94A3B8] text-sm">Loading…</div>
        : res?.error ? <div className="p-8 text-center text-[#DC2626] text-sm">{res.error}</div>
        : !res?.rows.length ? <div className="p-8 text-center text-[#94A3B8] text-sm bg-white rounded-2xl border border-[#E2E8F0]">Nothing here.</div>
        : (
          <div className="flex flex-col gap-2">
            {res.rows.map((hold) => (
              <div key={hold._id}>
                <HoldCard hold={hold} canEdit={canEdit} showSeller notify={showToast}
                  onDone={() => { setReload((n) => n + 1); onChanged(); }} />
                <button type="button" onClick={() => onOpenCase(String(hold.caseId))} className="mt-1 ml-1 text-[11px] font-semibold text-[#00A86B] hover:underline">Open the seller's case →</button>
              </div>
            ))}
          </div>
        )}
      <div className="flex justify-between items-center mt-3">
        <span className="text-xs text-[#64748B]">{res?.total || 0} hold{res?.total === 1 ? '' : 's'}</span>
        <div className="flex items-center gap-2">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"
            className="w-8 h-8 rounded-lg border border-[#E2E8F0] bg-white flex items-center justify-center text-[#64748B] disabled:opacity-40"><ChevronLeft className="w-4 h-4" /></button>
          <span className="text-xs font-semibold text-[#475569]">{page} / {pages}</span>
          <button type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Next page"
            className="w-8 h-8 rounded-lg border border-[#E2E8F0] bg-white flex items-center justify-center text-[#64748B] disabled:opacity-40"><ChevronRight className="w-4 h-4" /></button>
        </div>
      </div>
    </div>
  );
}

/* ─── Page ───────────────────────────────────────────────────────────────────────────────────────── */
export function AdminWalletRecovery() {
  const { isEmployee, employeeAccessRights } = useAdminTab();
  const canEdit = !isEmployee || hasPermission(employeeAccessRights, 'walletRecovery', 'edit');
  const { toast, showToast, closeToast } = useToast();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [status, setStatus] = useState<Status | 'all'>('open');
  const [payment, setPayment] = useState('');
  const [notified, setNotified] = useState('');
  // '' anyone · 'me' · 'none' unassigned · a staff id (admin only)
  const [assigned, setAssigned] = useState('');
  // admin only (employees cannot assign): who cases can be assigned to
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  // the list answer and the request it belongs to (loading = the current request has not answered yet)
  const listKey = JSON.stringify([status, query, payment, notified, assigned, page, reload]);
  const [list, setList] = useState<{ key: string; rows: CaseRow[]; total: number; error: string } | null>(null);
  const rows = list?.rows ?? [];
  const total = list?.total ?? 0;
  const loading = !list || list.key !== listKey;
  const error = list?.key === listKey ? list.error : '';
  const [openId, setOpenId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [view, setView] = useState<'sellers' | 'desk'>('sellers');
  // users ticked for export (kept across pages; cleared when the filters change)
  const [selected, setSelected] = useState<Map<string, CaseRow>>(new Map());
  const [exporting, setExporting] = useState(false);
  const filterKey = JSON.stringify([status, query, payment, notified, assigned]);
  const [selectedFor, setSelectedFor] = useState(filterKey);
  if (selectedFor !== filterKey) { setSelectedFor(filterKey); setSelected(new Map()); }
  const pageAllPicked = rows.length > 0 && rows.every((r) => selected.has(r._id));
  const togglePage = (on: boolean) => setSelected((prev) => {
    const n = new Map(prev);
    for (const r of rows) { if (on) n.set(r._id, r); else n.delete(r._id); }
    return n;
  });
  const toggleRow = (r: CaseRow, on: boolean) => setSelected((prev) => {
    const n = new Map(prev);
    if (on) n.set(r._id, r); else n.delete(r._id);
    return n;
  });
  const runExport = async () => {
    if (selected.size) { exportCases([...selected.values()]); return; }
    // nothing ticked: everything the filters match
    setExporting(true);
    try {
      const all: CaseRow[] = [];
      for (let p = 1; p <= 50; p++) {
        const { data } = await apiClient.get('/wallet-recovery/admin/cases', {
          params: { status, search: query || undefined, payment: payment || undefined, notified: notified || undefined, assigned: assigned || undefined, page: p, limit: 100 },
        });
        const got: CaseRow[] = data.data.rows || [];
        all.push(...got);
        if (got.length < 100 || all.length >= (data.data.total || 0)) break;
      }
      if (!all.length) { showToast('error', 'Nothing to export.'); return; }
      exportCases(all);
    } catch (e) {
      showToast('error', errMsg(e, 'Could not export'));
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    const t = window.setTimeout(() => { setQuery(search.trim()); setPage(1); }, 350);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadSummary = useCallback(() => {
    apiClient.get('/wallet-recovery/admin/summary').then(({ data }) => setSummary(data.data)).catch(() => {});
  }, []);
  useEffect(() => { loadSummary(); }, [loadSummary, reload]);

  useEffect(() => {
    if (isEmployee) return undefined;
    let alive = true;
    apiClient.get('/wallet-recovery/admin/staff')
      .then(({ data }) => { if (alive) setStaff(data.data || []); })
      .catch(() => { if (alive) setStaff([]); });
    return () => { alive = false; };
  }, [isEmployee]);

  useEffect(() => {
    let alive = true;
    apiClient.get('/wallet-recovery/admin/cases', {
      params: { status, search: query || undefined, payment: payment || undefined, notified: notified || undefined, assigned: assigned || undefined, page, limit: LIMIT },
    })
      .then(({ data }) => { if (alive) setList({ key: listKey, rows: data.data.rows || [], total: data.data.total || 0, error: '' }); })
      .catch((e) => { if (alive) setList({ key: listKey, rows: [], total: 0, error: errMsg(e, 'Could not load the queue') }); });
    return () => { alive = false; };
  }, [status, query, payment, notified, assigned, page, listKey]);

  const runScan = async () => {
    setScanning(true);
    try {
      const { data } = await apiClient.post('/wallet-recovery/admin/scan');
      const s = data.data || {};
      showToast('success', `Checked ${s.checked || 0} seller(s): ${s.opened || 0} new, ${s.resolved || 0} resolved, ${s.open || 0} open.`);
      setReload((n) => n + 1);
    } catch (e) {
      showToast('error', errMsg(e, 'Could not run the check'));
    } finally {
      setScanning(false);
    }
  };

  const pages = Math.max(1, Math.ceil(total / LIMIT));
  const cards = [
    { label: 'Open cases', value: summary ? String(summary.counts.open) : '—', hint: 'Sellers who must recharge', icon: HandCoins },
    { label: 'To recover', value: summary ? rs(summary.open.recoverable) : '—', hint: summary ? `Outstanding ${rs(summary.open.outstanding)} before pending COD` : '', icon: CircleDollarSign },
    { label: 'Not told yet', value: summary ? String(summary.open.notNotified) : '—', hint: 'Open cases with no notice sent', icon: BellOff },
    { label: 'Partly paid', value: summary ? String(summary.open.partiallyPaid) : '—', hint: 'Paid something since the case opened', icon: Wallet },
  ];

  return (
    <AdminLayout>
      <Toast toast={toast} onClose={closeToast} />
      <div className="mb-5 flex flex-col md:flex-row md:items-end md:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">Wallet Recovery</h2>
          <p className="text-xs text-[#64748B] mt-1 max-w-[760px]">
            Sellers whose wallet dues their pending COD cannot cover. Prepaid: the whole negative balance is due; postpaid: only the part beyond the credit limit.
            The list keeps itself up to date from the wallets (every 30 minutes, and seconds after any payment).
          </p>
        </div>
        {canEdit && (
          <button type="button" disabled={scanning} onClick={runScan}
            className="h-9 px-4 rounded-lg border border-[#E2E8F0] bg-white text-[12px] font-semibold text-[#334155] hover:border-[#00A86B] hover:text-[#00A86B] disabled:opacity-60 inline-flex items-center gap-1.5 self-start md:self-auto">
            {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} Check all wallets now
          </button>
        )}
      </div>

      {summary && !isEmployee && (
        <SettingsPanel
          key={JSON.stringify([summary.settings.autoNotify, summary.settings.reminderHours, summary.settings.maxReminders, summary.settings.minAmount, summary.settings.holdAlertDays, summary.settings.opsEmails])}
          summary={summary}
          onSaved={() => setReload((n) => n + 1)}
        />
      )}
      {summary && isEmployee && !summary.settings.autoNotify && (
        <div className="mb-4 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-[12px] text-[#92400E] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> Automatic notices are off: sellers are told only when someone sends a notice from a case.
        </div>
      )}

      <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5 w-fit mb-4">
        {([['sellers', 'Sellers with dues'], ['desk', 'Hold desk']] as const).map(([k, l]) => {
          const todo = (summary?.holds?.toPlace || 0) + (summary?.holds?.toRelease || 0);
          return (
            <button key={k} type="button" onClick={() => setView(k)}
              className={`h-9 px-4 rounded-md text-[12.5px] font-semibold transition-colors inline-flex items-center gap-2 ${view === k ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:bg-[#F8FAFC]'}`}>
              {l}
              {k === 'desk' && todo > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center">{todo}</span>}
            </button>
          );
        })}
      </div>

      {view === 'desk' ? (
        <HoldDesk summary={summary} canEdit={canEdit} onOpenCase={(id) => setOpenId(id)} onChanged={() => setReload((n) => n + 1)} />
      ) : (<>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 mb-5">
        {cards.map((c) => (
          <div key={c.label} className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-4">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#64748B]">{c.label}</span>
              <span className="w-8 h-8 rounded-lg bg-[#E6F9F2] flex items-center justify-center"><c.icon className="w-4 h-4 text-[#00A86B]" /></span>
            </div>
            <div className="mt-2 text-[22px] font-bold text-[#0F172A]">{c.value}</div>
            <div className="mt-1 text-[11px] text-[#94A3B8] leading-snug">{c.hint}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center gap-3 mb-4 flex-wrap">
        <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5 w-fit">
          {(['open', 'resolved', 'closed', 'all'] as const).map((s) => (
            <button key={s} type="button" onClick={() => { setStatus(s); setPage(1); }}
              className={`h-8 px-3 rounded-md text-[12px] font-semibold capitalize transition-colors ${status === s ? 'bg-[#00A86B] text-white' : 'text-[#475569] hover:bg-[#F8FAFC]'}`}>
              {s}{summary && s !== 'all' ? <span className={`ml-1.5 tabular-nums ${status === s ? 'text-white/70' : 'text-[#94A3B8]'}`}>{summary.counts[s]}</span> : null}
            </button>
          ))}
        </div>
        <select value={payment} onChange={(e) => { setPayment(e.target.value); setPage(1); }} className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white text-[12px]">
          <option value="">Any payment</option><option value="unpaid">Unpaid</option><option value="partially_paid">Partly paid</option><option value="paid">Paid</option>
        </select>
        <select value={notified} onChange={(e) => { setNotified(e.target.value); setPage(1); }} className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white text-[12px]">
          <option value="">Told or not</option><option value="no">Not told yet</option><option value="yes">Told</option>
        </select>
        {isEmployee ? (
          <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#475569] cursor-pointer">
            <input type="checkbox" checked={assigned === 'me'} onChange={(e) => { setAssigned(e.target.checked ? 'me' : ''); setPage(1); }} className="w-4 h-4 accent-[#00A86B]" /> Assigned to me
          </label>
        ) : (
          <select value={assigned} onChange={(e) => { setAssigned(e.target.value); setPage(1); }} className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white text-[12px]">
            <option value="">Assigned to anyone</option>
            <option value="none">Not assigned</option>
            {(staff || []).map((s) => <option key={`${s.kind}-${s.id}`} value={s.id}>{s.name}</option>)}
          </select>
        )}
        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search seller, ID, company, email, phone"
            className="w-full h-9 pl-9 pr-4 rounded-lg border border-[#E2E8F0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]" />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 mb-3">
        {selected.size > 0 && (
          <>
            <span className="text-[12px] font-semibold text-[#475569]">{selected.size} user{selected.size === 1 ? '' : 's'} selected</span>
            <button type="button" onClick={() => setSelected(new Map())} className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white text-[12px] font-semibold text-[#475569]">Clear</button>
          </>
        )}
        <button type="button" onClick={runExport} disabled={exporting}
          className="h-9 px-4 rounded-lg bg-[#00A86B] text-white text-[12px] font-semibold disabled:opacity-60 inline-flex items-center gap-1.5">
          {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
          {selected.size ? `Export selected (${selected.size})` : 'Export all'}
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1180px]">
            <thead>
              <tr className="bg-[#E6F9F2] border-b border-[#E2E8F0] text-[10px] uppercase tracking-wider font-bold text-[#64748B]">
                <th className="p-4 w-10">
                  <input type="checkbox" aria-label="Select all users on this page" className="w-4 h-4 accent-[#00A86B] cursor-pointer"
                    checked={pageAllPicked} disabled={loading || rows.length === 0} onChange={(e) => togglePage(e.target.checked)} />
                </th>
                <th className="p-4">User Details</th>
                <th className="p-4">Type</th>
                <th className="p-4">Due now</th>
                <th className="p-4">Wallets</th>
                <th className="p-4">Payment</th>
                <th className="p-4">Seller told</th>
                <th className="p-4">Opened</th>
                <th className="p-4">Status</th>
                <th className="p-4"></th>
              </tr>
            </thead>
            <tbody className="text-xs font-medium text-[#475569]">
              {loading ? (
                <tr><td colSpan={10} className="p-8 text-center text-[#94A3B8]">Loading…</td></tr>
              ) : error ? (
                <tr><td colSpan={10} className="p-8 text-center text-[#DC2626]">{error}</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={10} className="p-8 text-center text-[#94A3B8]">{status === 'open' ? 'No seller has unpaid dues right now.' : 'Nothing here.'}</td></tr>
              ) : rows.map((r) => (
                <tr key={r._id} className={`border-b border-[#E2E8F0] hover:bg-[#F8FAFC] transition-colors align-top cursor-pointer ${selected.has(r._id) ? 'bg-[#F0FDF7]' : ''}`} onClick={() => setOpenId(r._id)}>
                  <td className="p-4" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" aria-label={`Select ${r.sellerName || r.sellerCode || 'user'}`} className="w-4 h-4 accent-[#00A86B] cursor-pointer"
                      checked={selected.has(r._id)} onChange={(e) => toggleRow(r, e.target.checked)} />
                  </td>
                  <td className="p-4 max-w-[240px]">
                    <div className="text-[#0F172A] font-bold truncate">{r.sellerName || '—'}</div>
                    <div className="text-[11px] text-[#94A3B8] truncate">{r.sellerCode ? `ID ${r.sellerCode}` : ''}{r.company ? ` · ${r.company}` : ''}</div>
                    {r.assignedTo?.name && <div className="text-[10.5px] text-[#4338CA] mt-0.5">→ {r.assignedTo.name}</div>}
                  </td>
                  <td className="p-4 capitalize">{r.accountType || '—'}</td>
                  <td className="p-4 whitespace-nowrap">
                    <div className="text-[13px] font-bold text-[#DC2626]">{rs(r.recoverable)}</div>
                    <div className="text-[10.5px] text-[#94A3B8]">owes {rs(r.outstanding)}{r.pendingCod?.total ? ` · COD ${rs(r.pendingCod.total)}` : ''}</div>
                  </td>
                  <td className="p-4"><WalletLines wallets={r.wallets || []} /></td>
                  <td className="p-4 whitespace-nowrap">
                    <div>{PAYMENT_LABEL[r.paymentStatus || 'unpaid']}</div>
                    {!!r.payments?.total && <div className="text-[10.5px] text-[#0F6B38]">{rs(r.payments.total)} in</div>}
                  </td>
                  <td className="p-4 whitespace-nowrap">
                    {r.notices?.count ? <><div>{r.notices.count}×</div><div className="text-[10.5px] text-[#94A3B8]">{fmtDate(r.notices.lastAt)}</div></> : <span className="text-[#B45309]">Not yet</span>}
                  </td>
                  <td className="p-4 whitespace-nowrap">{fmtDate(r.openedAt)}</td>
                  <td className="p-4">
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                    {r.status !== 'open' && r.resolution && <div className="text-[10.5px] text-[#94A3B8] mt-1">{RESOLUTION_LABEL[r.resolution] || r.resolution}</div>}
                    {!!r.holds?.active && (
                      <div className="text-[10.5px] mt-1 font-semibold text-[#991B1B] whitespace-nowrap">
                        {[r.holds.onHold ? `${r.holds.onHold} on hold` : '', r.holds.requested ? `${r.holds.requested} to hold` : '', r.holds.releasing ? `${r.holds.releasing} to release` : ''].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </td>
                  <td className="p-4"><span className="text-[#00A86B] font-semibold">Open</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex justify-between items-center p-4 border-t border-[#E2E8F0] bg-[#F8FAFC]">
          <span className="text-xs text-[#64748B]">{total} case{total === 1 ? '' : 's'}</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"
              className="w-8 h-8 rounded-lg border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:bg-white disabled:opacity-40"><ChevronLeft className="w-4 h-4" /></button>
            <span className="text-xs font-semibold text-[#475569]">{page} / {pages}</span>
            <button type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Next page"
              className="w-8 h-8 rounded-lg border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:bg-white disabled:opacity-40"><ChevronRight className="w-4 h-4" /></button>
          </div>
        </div>
      </div>
      </>)}

      {openId && <CaseDrawer id={openId} canEdit={canEdit} staff={isEmployee ? null : staff} onClose={() => setOpenId(null)} onChanged={() => setReload((n) => n + 1)} />}
    </AdminLayout>
  );
}
