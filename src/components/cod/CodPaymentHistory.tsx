import { appConfirm } from '../ui/AppDialog';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { History, Loader2, RotateCcw, X } from 'lucide-react';
import { apiClient } from '../../services/apiClient';

/* COD remittance payment trail (admin only).
   - PaidByLine / PaymentHistoryModal: who marked a remittance Paid, when, how, with which UTR, and every step before
     (put in a bank file, cancelled, bank failed/returned, reopened). Backend: remittanceData.paymentHistory.
   - ReopenRemittanceModal: a Paid remittance whose money did NOT reach the seller (bank returned it, or it was
     marked Paid by mistake) goes back to Pending so it can be paid again. Always previewed first.
     Backend: POST /cod/reopenPaidRemittance (COD/cod.controller.js reopenPaidRemittance). */

export type PaymentStep = {
  action: string;
  at?: string;
  by?: { id?: string; name?: string; kind?: string };
  utr?: string;
  amount?: number;
  batchId?: string;
  reference?: string;
  note?: string;
};
export type PaidBy = { id?: string; name?: string; kind?: string } | null | undefined;

const ACTION_LABEL: Record<string, string> = {
  exported: 'Put in a bank file',
  export_cancelled: 'Bank file cancelled',
  bank_failed: 'Bank: failed / returned',
  paid: 'Marked Paid',
  wallet_adjusted: 'Adjusted to wallet',
  returned: 'Reopened — money not received',
};
const VIA_LABEL: Record<string, string> = {
  transfer_cod: 'Transfer COD (UTR typed by hand)',
  excel_upload: 'Excel remittance upload',
  bank_response: 'Bank response file',
  wallet_adjustment: 'Wallet adjustment',
};
const ACTION_COLOR: Record<string, string> = {
  paid: 'text-[#00A86B]',
  returned: 'text-red-600',
  bank_failed: 'text-red-600',
  export_cancelled: 'text-amber-600',
};

const inr = (n?: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const when = (d?: string) =>
  d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const who = (b?: PaidBy) => (b?.name ? `${b.name}${b.kind ? ` (${b.kind})` : ''}` : 'not recorded');

// Small line under the status: "by Ravi · 11 Dec, 5:27 pm" + History link.
export function PaidByLine({ status, paidBy, paidAt, history, onOpen }: {
  status: string; paidBy?: PaidBy; paidAt?: string; history?: PaymentStep[]; onOpen: () => void;
}) {
  const hasHistory = (history?.length || 0) > 0;
  if (status !== 'Paid' && !hasHistory) return null;
  return (
    <div className="mt-1 text-[10.5px] text-[#64748B] leading-tight">
      {status === 'Paid' && <div className="truncate max-w-[160px]" title={paidAt ? when(paidAt) : ''}>by {paidBy?.name || <span className="italic">not recorded</span>}</div>}
      <button onClick={(e) => { e.stopPropagation(); onOpen(); }} className="text-[#2563EB] hover:underline inline-flex items-center gap-0.5">
        <History className="w-3 h-3" />History
      </button>
    </div>
  );
}

export function PaymentHistoryModal({ remittanceId, seller, status, utr, paidBy, paidAt, paidVia, history, onClose }: {
  remittanceId: string; seller: string; status: string; utr?: string; paidBy?: PaidBy; paidAt?: string; paidVia?: string;
  history?: PaymentStep[]; onClose: () => void;
}) {
  const steps = history || [];
  return createPortal(
    <div className="fixed inset-0 z-[600] flex items-end md:items-center justify-center md:p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white w-full md:max-w-lg rounded-t-2xl md:rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E2E8F0] shrink-0">
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold text-[#0F172A] flex items-center gap-2"><History className="w-4 h-4 text-[#00A86B]" />Payment history — {remittanceId}</h3>
            <p className="text-[12px] text-[#64748B] mt-0.5 truncate">{seller}</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center text-[#94A3B8] hover:bg-[#F8FAFC] shrink-0"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-5 py-4 overflow-y-auto min-h-0 flex flex-col gap-3">
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-[12.5px] grid grid-cols-[110px_1fr] gap-y-1">
            <span className="text-[#64748B]">Status</span><span className="font-semibold text-[#0F172A]">{status}</span>
            <span className="text-[#64748B]">UTR</span><span className="font-semibold text-[#0F172A] break-all">{utr && utr !== 'N/A' ? utr : '—'}</span>
            {status === 'Paid' && <>
              <span className="text-[#64748B]">Marked Paid by</span><span className="font-semibold text-[#0F172A]">{who(paidBy)}</span>
              <span className="text-[#64748B]">When</span><span className="text-[#0F172A]">{when(paidAt)}</span>
              <span className="text-[#64748B]">How</span><span className="text-[#0F172A]">{paidVia ? (VIA_LABEL[paidVia] || paidVia) : '—'}</span>
            </>}
          </div>
          {steps.length === 0 ? (
            <p className="text-[12.5px] text-[#94A3B8] text-center py-4">No steps recorded. Payments made before 17 Dec 2026 did not record who did them.</p>
          ) : (
            <ol className="relative border-l-2 border-[#E2E8F0] ml-2 flex flex-col gap-3">
              {steps.map((s, i) => (
                <li key={i} className="pl-4 relative">
                  <span className="absolute -left-[7px] top-1 w-3 h-3 rounded-full bg-white border-2 border-[#CBD5E1]" />
                  <div className={`text-[13px] font-semibold ${ACTION_COLOR[s.action] || 'text-[#0F172A]'}`}>{ACTION_LABEL[s.action] || s.action}{s.amount !== undefined ? ` · ${inr(s.amount)}` : ''}</div>
                  <div className="text-[11.5px] text-[#64748B]">{when(s.at)} · {who(s.by)}</div>
                  {(s.utr || s.reference || s.batchId) && (
                    <div className="text-[11.5px] text-[#475569] break-all">
                      {s.utr ? `UTR ${s.utr}` : ''}{s.reference ? `${s.utr ? ' · ' : ''}Bank ref ${s.reference}` : ''}{s.batchId ? `${s.utr || s.reference ? ' · ' : ''}${s.batchId}` : ''}
                    </div>
                  )}
                  {s.note && <div className="text-[11.5px] text-[#475569]">{s.note}</div>}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

type Preview = { seller: string; utr: string; kind: string; items: { remittanceId: string; amount: number; utr: string }[]; total: number };

export function ReopenRemittanceModal({ remittanceId, seller, onClose, onDone }: {
  remittanceId: string; seller: string; onClose: () => void; onDone: (message: string) => void;
}) {
  const [kind, setKind] = useState<'bank_returned' | 'not_paid'>('bank_returned');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const changeKind = (k: 'bank_returned' | 'not_paid') => { setKind(k); setPreview(null); setError(''); };

  const check = async () => {
    setBusy(true); setError('');
    try {
      const res = await apiClient.post('/cod/reopenPaidRemittance', { remittanceId, kind, preview: true });
      setPreview(res.data as Preview);
    } catch (e: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      setPreview(null);
      setError(e?.response?.data?.message || 'Could not check this remittance.');
    } finally { setBusy(false); }
  };

  const canSubmit = !!preview && note.trim().length >= 5 && (kind === 'not_paid' || reference.trim().length >= 4) && !busy;

  const submit = async () => {
    if (!preview || !canSubmit) return;
    const ok = await appConfirm(
      `Put ${preview.items.length} remittance(s) of ${preview.seller} back to PENDING?\n\n` +
      `${preview.items.map((i) => `• ${i.remittanceId}: ₹${i.amount.toFixed(2)}`).join('\n')}\nTotal ₹${preview.total.toFixed(2)}\n\n` +
      `UTR ${preview.utr || '—'} will be removed from them (kept in their history). ${kind === 'bank_returned' ? 'The bank returned it, so this UTR is then blocked for every seller.' : 'It is released, so the seller it really belongs to can still use it.'}\n` +
      'Do this ONLY after checking the bank statement: the money did not reach the seller.',
      { title: 'Back to Pending?', tone: 'danger', confirmText: 'Yes, back to Pending' }
    );
    if (!ok) return;
    setBusy(true); setError('');
    try {
      const res = await apiClient.post('/cod/reopenPaidRemittance', { remittanceId, kind, reference: reference.trim(), note: note.trim() });
      onDone(res.data?.message || 'Remittance back to Pending.');
    } catch (e: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      setError(e?.response?.data?.message || 'Could not reopen the remittance.');
    } finally { setBusy(false); }
  };

  return createPortal(
    <div className="fixed inset-0 z-[600] flex items-end md:items-center justify-center md:p-4">
      <div className="absolute inset-0 bg-black/40" onClick={busy ? undefined : onClose} />
      <div className="relative bg-white w-full md:max-w-lg rounded-t-2xl md:rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E2E8F0] shrink-0">
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold text-[#0F172A] flex items-center gap-2"><RotateCcw className="w-4 h-4 text-red-500" />Money not received — {remittanceId}</h3>
            <p className="text-[12px] text-[#64748B] mt-0.5 truncate">{seller}</p>
          </div>
          <button onClick={onClose} disabled={busy} className="w-8 h-8 rounded-lg flex items-center justify-center text-[#94A3B8] hover:bg-[#F8FAFC] shrink-0"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-5 py-4 overflow-y-auto min-h-0 flex flex-col gap-3 text-[12.5px]">
          <p className="text-[#475569]">This remittance is <b>Paid</b> in the system but the seller did not get the money. It goes back to <b>Pending</b> so it can be paid again. Check the bank statement first.</p>
          <div className="flex flex-col gap-2">
            <label className={`flex gap-2 items-start rounded-xl border px-3 py-2 cursor-pointer ${kind === 'bank_returned' ? 'border-[#00A86B] bg-[#F0FDF4]' : 'border-[#E2E8F0]'}`}>
              <input type="radio" checked={kind === 'bank_returned'} onChange={() => changeKind('bank_returned')} className="mt-0.5 accent-[#00A86B]" />
              <span><b>The bank returned it</b><br /><span className="text-[#64748B]">e.g. "NEFT RETURN … incorrect account number". All remittances paid with the same UTR come back with it.</span></span>
            </label>
            <label className={`flex gap-2 items-start rounded-xl border px-3 py-2 cursor-pointer ${kind === 'not_paid' ? 'border-[#00A86B] bg-[#F0FDF4]' : 'border-[#E2E8F0]'}`}>
              <input type="radio" checked={kind === 'not_paid'} onChange={() => changeKind('not_paid')} className="mt-0.5 accent-[#00A86B]" />
              <span><b>Marked Paid by mistake</b><br /><span className="text-[#64748B]">No money was sent for it, or a wrong UTR was entered. Only this remittance.</span></span>
            </label>
          </div>

          {!preview ? (
            <button onClick={check} disabled={busy} className="h-9 rounded-lg border border-[#00A86B] text-[#00A86B] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50">
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}Check what will change
            </button>
          ) : (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] mb-1">Will go back to Pending</div>
              {preview.items.map((i) => (
                <div key={i.remittanceId} className="flex justify-between"><span>{i.remittanceId}</span><span className="font-semibold">₹{i.amount.toFixed(2)}</span></div>
              ))}
              <div className="flex justify-between border-t border-[#E2E8F0] mt-1 pt-1 font-bold"><span>Total</span><span>₹{preview.total.toFixed(2)}</span></div>
              <div className="text-[11.5px] text-[#64748B] mt-1 break-all">UTR now on it: {preview.utr || '—'}</div>
            </div>
          )}

          {preview && (
            <>
              {kind === 'bank_returned' && (
                <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60}
                  placeholder="Bank reference of the returned credit (e.g. S16304608)"
                  className="h-9 px-3 rounded-lg border border-[#E2E8F0] focus:outline-none focus:border-[#00A86B]" />
              )}
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2}
                placeholder="What was checked (e.g. 10 Dec statement: NEFT return, incorrect account number)"
                className="px-3 py-2 rounded-lg border border-[#E2E8F0] focus:outline-none focus:border-[#00A86B] resize-none" />
            </>
          )}
          {error && <p className="text-red-600">{error}</p>}
        </div>
        <div className="px-5 py-3 border-t border-[#E2E8F0] flex justify-end gap-2 shrink-0">
          <button onClick={onClose} disabled={busy} className="h-9 px-4 rounded-lg border border-[#E2E8F0] text-[#475569] text-[13px] font-semibold">Close</button>
          <button onClick={submit} disabled={!canSubmit} className="h-9 px-4 rounded-lg bg-red-600 text-white text-[13px] font-semibold disabled:opacity-40 flex items-center gap-1.5">
            {busy && preview && <Loader2 className="w-3.5 h-3.5 animate-spin" />}Back to Pending{preview ? ` (₹${preview.total.toFixed(2)})` : ''}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
