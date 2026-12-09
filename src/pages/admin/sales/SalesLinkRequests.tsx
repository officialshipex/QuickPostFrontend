import { useEffect, useState } from 'react';
import { Check, X, Loader2, Inbox, UserRound, ArrowRight } from 'lucide-react';
import { TableLoader } from '../../../components/ui/TableLoader';
import { salesApiClient, apiError } from '../../../services/salesApi';

/* Sales Management → Seller requests. A sales person submitted (Sales Dashboard → Add leads) the number of a seller
   who is already linked to ANOTHER sales person. Nothing moved by itself: approve = the seller moves to the
   requester (the same as "Link existing sellers" → Move), reject = stays where it is (with a reason). Both sales
   people are told in their bell. Backend: /sales/admin/link-requests (sales/salesAdmin.controller.js). */

type Status = 'pending' | 'approved' | 'rejected' | 'all';
interface Person { _id: string; name: string; employeeId?: string }
interface LinkRequest {
  _id: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string;
  reason: string;
  note: string;
  seller: { _id: string; name?: string; company?: string; userId?: number; phone?: string; registeredAt?: string } | null;
  requestedBy: Person | null;
  currentSalesPerson: Person | null;
  nowWith: string | null;
}

const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }) : '—');
const STATUS_TONE = { pending: 'bg-amber-50 text-amber-700', approved: 'bg-[#ECFDF5] text-[#047857]', rejected: 'bg-slate-100 text-slate-600' };

export function LinkRequestsTab({ canEdit, notify, onCount }: { canEdit: boolean; notify: (ok: boolean, msg: string) => void; onCount?: (n: number) => void }) {
  const [status, setStatus] = useState<Status>('pending');
  const [bump, setBump] = useState(0);
  const key = `${status}|${bump}`;
  const [result, setResult] = useState<{ key: string; list: LinkRequest[]; error: string } | null>(null);
  const loading = result?.key !== key;
  const list = result?.list || [];
  const [busy, setBusy] = useState('');
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  useEffect(() => {
    let alive = true;
    salesApiClient.get('/admin/link-requests', { params: { status } })
      .then(r => { if (!alive) return; setResult({ key, list: r.data?.requests || [], error: '' }); onCount?.(Number(r.data?.pending) || 0); })
      .catch(e => { if (alive) setResult({ key, list: [], error: apiError(e, 'Could not load the requests.') }); });
    return () => { alive = false; };
  }, [status, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const decide = async (r: LinkRequest, approve: boolean) => {
    if (!approve && reason.trim().length < 3) { notify(false, 'Give a reason so the sales person knows why.'); return; }
    setBusy(r._id);
    try {
      const res = await salesApiClient.post(`/admin/link-requests/${r._id}/${approve ? 'approve' : 'reject'}`, approve ? {} : { reason: reason.trim() });
      notify(true, res.data?.message || 'Done');
      setRejecting(null); setReason('');
      setBump(b => b + 1);
    } catch (e) {
      notify(false, apiError(e, 'Could not save the decision.'));
      setBump(b => b + 1);
    } finally { setBusy(''); }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[12.5px] text-[#64748B] max-w-3xl">
        Sellers a sales person submitted from <b className="text-[#0F172A]">Add leads</b> who are already linked to another sales person. They are not moved until you decide.
        Sellers linked to nobody were linked automatically.
      </p>
      <div className="inline-flex self-start rounded-full border border-[#E2E8F0] bg-white p-0.5">
        {(['pending', 'approved', 'rejected', 'all'] as Status[]).map(s => (
          <button key={s} onClick={() => setStatus(s)}
            className={`h-8 px-3.5 rounded-full text-[12.5px] font-semibold capitalize transition-colors ${status === s ? 'bg-[#00A86B] text-white' : 'text-[#475569] hover:bg-[#F8FAFC]'}`}>
            {s === 'pending' ? 'Waiting' : s}
          </button>
        ))}
      </div>

      <div className="relative bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden min-h-[140px]">
        {loading && <div className="absolute inset-0 z-10"><TableLoader /></div>}
        {result?.error ? <div className="p-6 text-center text-[13px] text-red-600">{result.error}</div>
          : !loading && list.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <span className="mx-auto w-11 h-11 rounded-full bg-[#F0FDF4] flex items-center justify-center"><Inbox className="w-5 h-5 text-[#00A86B]" /></span>
              <p className="mt-3 text-[13.5px] font-semibold text-[#0F172A]">{status === 'pending' ? 'Nothing waiting' : 'No requests here'}</p>
            </div>
          ) : (
            <ul className="divide-y divide-[#F1F5F9]">
              {list.map(r => {
                const moved = r.status === 'pending' && r.nowWith && r.currentSalesPerson && r.nowWith !== r.currentSalesPerson._id;
                return (
                  <li key={r._id} className="px-4 py-3.5 flex flex-col lg:flex-row lg:items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13.5px] font-bold text-[#0F172A]">{r.seller?.company || r.seller?.name || 'Seller account removed'}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold capitalize ${STATUS_TONE[r.status]}`}>{r.status === 'pending' ? 'waiting' : r.status}</span>
                      </div>
                      <div className="text-[12px] text-[#64748B] mt-0.5">
                        {[r.seller?.company ? r.seller?.name : null, r.seller?.userId ? `ID ${r.seller.userId}` : null, r.seller?.phone, r.seller?.registeredAt ? `registered ${new Date(r.seller.registeredAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : null].filter(Boolean).join(' · ')}
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-[#0F172A] flex-wrap">
                        <UserRound className="w-3.5 h-3.5 text-[#94A3B8]" />
                        <span>{r.currentSalesPerson?.name || 'nobody'}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8]" />
                        <b>{r.requestedBy?.name || '—'}</b>
                        <span className="text-[#94A3B8]">asked {when(r.createdAt)}</span>
                      </div>
                      {moved && <div className="mt-1 text-[11.5px] text-amber-700">The seller has changed hands since this was asked.</div>}
                      {r.note && <div className="mt-1 text-[12px] text-[#475569]">“{r.note}”</div>}
                      {r.status !== 'pending' && <div className="mt-1 text-[11.5px] text-[#94A3B8]">{r.status === 'approved' ? 'Approved' : 'Rejected'} by {r.decidedBy || '—'} · {when(r.decidedAt)}{r.reason ? ` · ${r.reason}` : ''}</div>}
                    </div>
                    {canEdit && r.status === 'pending' && (
                      rejecting === r._id ? (
                        <div className="flex items-center gap-2 w-full lg:w-[420px]">
                          <input autoFocus value={reason} onChange={e => setReason(e.target.value)} maxLength={500} placeholder="Reason, e.g. seller came through Soni's call"
                            className="flex-1 h-9 px-3 rounded-full border border-[#E2E8F0] text-[12.5px] focus:outline-none focus:border-[#00A86B]" />
                          <button disabled={busy === r._id} onClick={() => decide(r, false)} className="h-9 px-3.5 rounded-full bg-[#0F172A] text-white text-[12px] font-semibold disabled:opacity-50">{busy === r._id ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Reject'}</button>
                          <button onClick={() => { setRejecting(null); setReason(''); }} className="h-9 px-3 rounded-full border border-[#E2E8F0] text-[12px] font-semibold text-[#475569]">Cancel</button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 shrink-0">
                          <button disabled={busy === r._id} onClick={() => decide(r, true)}
                            className="h-9 px-4 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
                            {busy === r._id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Move to {r.requestedBy?.name?.split(' ')[0] || 'them'}
                          </button>
                          <button onClick={() => { setRejecting(r._id); setReason(''); }}
                            className="h-9 px-3.5 rounded-full border border-[#E2E8F0] text-[12.5px] font-semibold text-[#475569] hover:border-red-200 hover:text-red-600 inline-flex items-center gap-1.5">
                            <X className="w-4 h-4" />Reject
                          </button>
                        </div>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
          )}
      </div>
    </div>
  );
}
