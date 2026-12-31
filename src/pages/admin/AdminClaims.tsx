import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Camera, CheckCircle2, FileText, Loader2, RefreshCcw, Search, ShieldAlert, Video, X, XCircle } from 'lucide-react';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { ClaimStatCards, ClaimsEmptyState } from '../../components/claims/ClaimsShared';
import { TAB_TRACK_MD, tabPillCls } from '../../components/ui/tabPillClass';
import { TabCountPill } from '../../components/ui/TabCountPill';
import { CLAIM_CAP, CLAIM_PERCENT, CLAIM_STATUS, PROOF_BOXES, rupees, type ProofField } from '../../config/claims';
import { approveClaim, getAllClaims, openClaimFile, rejectClaim, type Claim } from '../../services/api/claimsService';

/* Admin › Claims (/admin/claims): sellers' lost & damage claims (backend claims/claims.controller.js).
   Check the proofs, then Approve (the amount, at most min(₹2,000, 50% of the shipment value), is credited to the
   seller's wallet and the claim's ticket is closed with a reply) or Reject with a reason the seller sees. */

const TABS: { key: string; label: string }[] = [
  { key: 'submitted', label: 'Under review' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: '', label: 'All' },
];
const fmt = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';
const errMsg = (e: unknown, fallback: string) =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export function AdminClaims() {
  const [tab, setTab] = useState('submitted');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [claims, setClaims] = useState<Claim[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<Claim | null>(null);

  // loading is set by whoever asks for a reload (tab, search, Refresh) — never inside the effect
  const load = useCallback(() => {
    getAllClaims({ status: tab || undefined, search: query || undefined })
      .then(r => { setClaims(r.claims); setCounts(r.counts || {}); setError(''); })
      .catch(e => setError(errMsg(e, 'Could not load claims.')))
      .finally(() => setLoading(false));
  }, [tab, query]);
  useEffect(load, [load]);

  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <AdminLayout>
      <div className="max-w-[1400px] mx-auto pb-10">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h1 className="text-[21px] font-semibold tracking-[-0.02em] text-[#0F172A]">Lost &amp; Damage Claims</h1>
            <p className="mt-0.5 text-[13px] text-[#64748B]">Lost &amp; damage claims. Payout at most {rupees(CLAIM_CAP)} or {CLAIM_PERCENT}% of the shipment value, whichever is lower; credited to the seller's wallet.</p>
          </div>
          <div className="flex items-center gap-2">
            <form onSubmit={e => { e.preventDefault(); setLoading(true); setQuery(search.trim()); }} className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
              <input value={search} onChange={e => { setSearch(e.target.value); if (!e.target.value && query) { setLoading(true); setQuery(''); } }} placeholder="AWB, claim or ticket no."
                className="h-9 w-[230px] pl-9 pr-3 rounded-full border border-[#E2E8F0] text-[13px] focus:outline-none focus:border-[#00A86B]" />
            </form>
            <button onClick={() => { setLoading(true); load(); }} aria-label="Refresh" className={`w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:bg-[#F8FAFC] ${loading ? 'animate-spin' : ''}`}><RefreshCcw className="w-4 h-4" /></button>
          </div>
        </div>

        <ClaimStatCards items={[
          { label: 'Under review', value: (counts.submitted || 0).toLocaleString('en-IN'), accent: '#F59E0B', sub: 'Waiting for a decision', active: tab === 'submitted', onClick: () => { if (tab !== 'submitted') { setLoading(true); setTab('submitted'); } } },
          { label: 'Approved', value: (counts.approved || 0).toLocaleString('en-IN'), accent: '#00A86B', sub: 'Credited to seller wallets', active: tab === 'approved', onClick: () => { if (tab !== 'approved') { setLoading(true); setTab('approved'); } } },
          { label: 'Rejected', value: (counts.rejected || 0).toLocaleString('en-IN'), accent: '#EF4444', sub: 'With a reason to the seller', active: tab === 'rejected', onClick: () => { if (tab !== 'rejected') { setLoading(true); setTab('rejected'); } } },
          { label: 'All claims', value: total.toLocaleString('en-IN'), accent: '#475569', sub: 'Lost & damage', active: tab === '', onClick: () => { if (tab !== '') { setLoading(true); setTab(''); } } },
        ]} />

        <div className={`flex gap-1 rounded-full p-1 w-fit mb-4 ${TAB_TRACK_MD}`}>
          {TABS.map(t => (
            <button key={t.key || 'all'} onClick={() => { if (t.key !== tab) { setLoading(true); setTab(t.key); } }} className={tabPillCls(tab === t.key)}>
              {t.label} <TabCountPill value={t.key ? counts[t.key] || 0 : total} active={tab === t.key} />
            </button>
          ))}
        </div>

        {error && <p className="mb-3 rounded-xl bg-red-50 text-red-700 text-[13px] px-4 py-3">{error}</p>}

        <div className="rounded-2xl border border-[#E5E9EF] bg-white overflow-hidden shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          {loading && !claims.length ? (
            <div className="py-16 flex justify-center text-[#94A3B8]"><Loader2 className="w-5 h-5 animate-spin" /></div>
          ) : !claims.length ? (
            <ClaimsEmptyState title={query ? 'No claims match this search' : tab === 'submitted' ? 'All caught up, nothing to review' : 'No claims here'}
              hint={query ? 'Try another AWB, claim or ticket number.' : 'New lost & damage claims from sellers show up here for review.'} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-[13px]">
                <thead className="bg-[#F8FAFC] text-[#64748B] text-left text-[12px]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Claim</th>
                    <th className="px-4 py-3 font-semibold">Seller</th>
                    <th className="px-4 py-3 font-semibold">AWB / courier</th>
                    <th className="px-4 py-3 font-semibold">Claim type</th>
                    <th className="px-4 py-3 font-semibold text-right">Value</th>
                    <th className="px-4 py-3 font-semibold text-right">Claimed / max</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Ticket</th>
                  </tr>
                </thead>
                <tbody>
                  {claims.map(c => (
                    <tr key={c._id} onClick={() => setOpen(c)} className="border-t border-[#EEF2F6] align-top cursor-pointer hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3"><div className="font-semibold text-[#0F172A]">{c.claimNumber}</div><div className="text-[11.5px] text-[#94A3B8]">{fmt(c.createdAt)}</div></td>
                      <td className="px-4 py-3"><div className="font-medium text-[#0F172A]">{c.seller?.company || c.seller?.fullname || '—'}</div><div className="text-[11.5px] text-[#94A3B8]">{c.seller?.email}</div></td>
                      <td className="px-4 py-3"><div className="font-medium">{c.awbNumber}</div><div className="text-[11.5px] text-[#94A3B8]">{c.courierServiceName}</div></td>
                      <td className="px-4 py-3 text-[#334155]">{c.claimTypeLabel}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{rupees(c.shipmentValue)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{rupees(c.claimAmount)}<div className="text-[11px] text-[#94A3B8]">max {rupees(c.maxClaimable)}</div></td>
                      <td className="px-4 py-3"><span className={`inline-flex px-2.5 py-1 rounded-full text-[11.5px] font-semibold ${CLAIM_STATUS[c.status]?.cls}`}>{CLAIM_STATUS[c.status]?.label}</span>
                        {c.status === 'approved' && <div className="text-[11.5px] text-emerald-700 mt-1">{rupees(c.approvedAmount)} paid</div>}</td>
                      <td className="px-4 py-3 text-[#334155]">{c.ticketNumber ? `#${c.ticketNumber}` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {open && <ClaimPanel claim={open} onClose={() => setOpen(null)} onDecided={c => { setOpen(c); setLoading(true); load(); }} />}
    </AdminLayout>
  );
}

function ClaimPanel({ claim, onClose, onDecided }: { claim: Claim; onClose: () => void; onDecided: (c: Claim) => void }) {
  const [amount, setAmount] = useState(String(claim.claimAmount));
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [mode, setMode] = useState<'' | 'approve' | 'reject'>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const amountNum = Number(amount);
  // never more than the seller claimed (itself at most min(₹2,000, 50% of the value)) — the backend checks the same
  const limit = Math.min(claim.claimAmount, claim.maxClaimable);
  const amountBad = !(amountNum > 0) || amountNum > limit;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const decide = async () => {
    setBusy(true); setError('');
    try {
      const c = mode === 'approve' ? await approveClaim(claim._id, amountNum, note.trim()) : await rejectClaim(claim._id, reason.trim());
      onDecided({ ...claim, ...c, seller: claim.seller });
      setMode('');
    } catch (e) {
      setError(errMsg(e, 'Could not save the decision.'));
    } finally {
      setBusy(false);
    }
  };

  const proofFields = (Object.keys(PROOF_BOXES) as ProofField[]).filter(f => claim.proofs?.[f]?.length);

  return (
    <div className="fixed inset-0 z-[300] flex justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={() => { if (!busy) onClose(); }} />
      <aside role="dialog" aria-modal="true" aria-label={`Claim ${claim.claimNumber}`} className="relative w-full max-w-[560px] h-full bg-white flex flex-col shadow-2xl">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-bold text-[#0F172A]">{claim.claimNumber}</h2>
            <p className="text-[12.5px] text-[#64748B]">{claim.claimTypeLabel} · raised {fmt(claim.createdAt)}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-[13px]">
          <section className="rounded-xl border border-[#E2E8F0] p-4 space-y-2">
            <Row label="Status" value={<span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold ${CLAIM_STATUS[claim.status]?.cls}`}>{CLAIM_STATUS[claim.status]?.label}</span>} />
            <Row label="Seller" value={`${claim.seller?.company || claim.seller?.fullname || '—'}${claim.seller?.phoneNumber ? ` · ${claim.seller.phoneNumber}` : ''}`} />
            <Row label="AWB" value={`${claim.awbNumber}${claim.courierServiceName ? ` · ${claim.courierServiceName}` : ''}`} />
            <Row label="Shipment status (at claim)" value={claim.shipmentStatus || '—'} />
            <Row label="Delivered / marked on" value={fmt(claim.eventAt)} />
            <Row label="Shipment value" value={rupees(claim.shipmentValue)} />
            <Row label="Claimed" value={`${rupees(claim.claimAmount)} (max ${rupees(claim.maxClaimable)})`} />
            <Row label="Ticket" value={claim.ticketNumber ? `#${claim.ticketNumber}` : '—'} />
          </section>

          {claim.description && (
            <section><h3 className="text-[12px] font-bold uppercase tracking-wide text-[#64748B] mb-1.5">Seller's description</h3>
              <p className="rounded-xl bg-[#F8FAFC] px-4 py-3 whitespace-pre-line text-[#334155]">{claim.description}</p></section>
          )}

          <section>
            <h3 className="text-[12px] font-bold uppercase tracking-wide text-[#64748B] mb-1.5">Proofs</h3>
            {!proofFields.length ? <p className="text-[#94A3B8]">No files.</p> : proofFields.map(f => (
              <div key={f} className="mb-3">
                <p className="text-[12.5px] font-semibold text-[#0F172A] mb-1">{PROOF_BOXES[f].label}</p>
                <ul className="space-y-1">
                  {claim.proofs[f].map(file => (
                    <li key={file.index}>
                      <button onClick={() => openClaimFile(claim._id, f, file.index)}
                        className="w-full flex items-center gap-2 rounded-lg border border-[#EEF2F6] px-3 py-2 text-left hover:border-[#00A86B]">
                        {/^video\//.test(file.type) ? <Video className="w-4 h-4 text-[#0284C7]" /> : /^image\//.test(file.type) ? <Camera className="w-4 h-4 text-[#00A86B]" /> : <FileText className="w-4 h-4 text-[#64748B]" />}
                        <span className="flex-1 truncate">{file.name}</span>
                        <span className="text-[#94A3B8] text-[12px]">{(file.size / 1024 / 1024).toFixed(1)} MB · Open</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>

          {claim.status !== 'submitted' && (
            <section className={`rounded-xl px-4 py-3 ${claim.status === 'approved' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>
              <p className="font-semibold">{claim.status === 'approved' ? `Approved: ${rupees(claim.approvedAmount)} credited to the wallet` : 'Rejected'}</p>
              {claim.decisionNote && <p className="mt-1 whitespace-pre-line">{claim.decisionNote}</p>}
              <p className="mt-1 text-[12px] opacity-80">{claim.decidedBy?.name ? `by ${claim.decidedBy.name} · ` : ''}{fmt(claim.decidedAt)}</p>
            </section>
          )}

          {claim.status === 'submitted' && mode === 'approve' && (
            <section className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
              <label className="block text-[12.5px] font-semibold text-[#0F172A]">Amount to credit (max {rupees(limit)})
                <input value={amount} onChange={e => { const v = e.target.value.replace(/[^\d.]/g, ''); if (/^\d{0,7}(\.\d{0,2})?$/.test(v)) setAmount(v); }} inputMode="decimal"
                  className={`mt-1 w-full h-10 px-3 rounded-lg border bg-white ${amountBad ? 'border-red-400' : 'border-[#CBD5E1]'}`} />
              </label>
              <label className="block text-[12.5px] font-semibold text-[#0F172A]">Note to the seller <span className="font-normal text-[#94A3B8]">(optional)</span>
                <textarea value={note} onChange={e => setNote(e.target.value.slice(0, 1000))} rows={2} className="mt-1 w-full px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white" />
              </label>
            </section>
          )}
          {claim.status === 'submitted' && mode === 'reject' && (
            <section className="rounded-xl border border-red-200 bg-red-50/50 p-4">
              <label className="block text-[12.5px] font-semibold text-[#0F172A]">Reason (the seller sees it)
                <textarea value={reason} onChange={e => setReason(e.target.value.slice(0, 1000))} rows={3} autoFocus
                  placeholder="e.g. Unboxing video is cut; AWB label not visible. Courier investigation found no damage."
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white" />
              </label>
            </section>
          )}
          {error && <p className="rounded-xl bg-red-50 text-red-700 px-4 py-3">{error}</p>}
        </div>

        {claim.status === 'submitted' && (
          <div className="p-4 border-t border-[#E2E8F0] flex gap-3">
            {!mode ? (
              <>
                <button onClick={() => setMode('reject')} className="flex-1 h-11 rounded-xl border border-red-200 text-red-700 font-semibold inline-flex items-center justify-center gap-1.5"><XCircle className="w-4 h-4" />Reject</button>
                <button onClick={() => setMode('approve')} className="flex-1 h-11 rounded-xl bg-[#00A86B] text-white font-semibold inline-flex items-center justify-center gap-1.5"><CheckCircle2 className="w-4 h-4" />Approve</button>
              </>
            ) : (
              <>
                <button onClick={() => { setMode(''); setError(''); }} disabled={busy} className="flex-1 h-11 rounded-xl border border-[#E2E8F0] font-semibold text-[#475569]">Back</button>
                <button onClick={decide} disabled={busy || (mode === 'approve' ? amountBad : !reason.trim())}
                  className={`flex-1 h-11 rounded-xl text-white font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1.5 ${mode === 'approve' ? 'bg-[#00A86B]' : 'bg-red-600'}`}>
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  {mode === 'approve' ? `Credit ${rupees(amountNum || 0)} to wallet` : 'Reject claim'}
                </button>
              </>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return <div className="flex justify-between gap-4"><span className="text-[#64748B] shrink-0">{label}</span><span className="text-right text-[#0F172A]">{value}</span></div>;
}
