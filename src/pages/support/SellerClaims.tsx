import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, Camera, CheckCircle2, FileText, FileUp, Loader2, Plus, RefreshCcw, Search, ShieldAlert, Video, X, XCircle, Zap, Info,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { ClaimStatCards, ClaimsEmptyState, ClaimSteps, InsuranceCard } from '../../components/claims/ClaimsShared';
import {
  CLAIM_BOXES, CLAIM_CAP, CLAIM_MAX_FILE_MB, CLAIM_PERCENT, CLAIM_STATUS, CLAIM_VIDEO_ENABLED, PROOF_BOXES, rupees, type ProofField,
} from '../../config/claims';
import {
  createClaim, getMyClaims, lookupClaimShipment, type Claim, type ClaimLookup,
} from '../../services/api/claimsService';

/* Support › Claims (/user/claims): the seller's lost & damage claims, and "Create new claim" (/user/claims?new=1,
   &awb= to start with a shipment). SOP sections 9 + 10: one claim per shipment, within the claim window after
   delivery / the lost scan, at most ₹2,000 or 50% of the shipment value, with proofs. Every claim gets a ticket. */

const fmt = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';
const errMsg = (e: unknown, fallback: string) =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export function SellerClaims() {
  const [params] = useSearchParams();
  const creating = params.get('new') === '1';
  const awbParam = params.get('awb') || '';
  // keyed by the AWB: opening the form for another shipment starts a fresh form
  return creating ? <CreateClaim key={awbParam} initialAwb={awbParam} /> : <ClaimList />;
}

// ─── List ───────────────────────────────────────────────────────────────────────

function ClaimList() {
  const navigate = useNavigate();
  const [claims, setClaims] = useState<Claim[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // loading is set by the caller (true at first render, the Refresh button) — never inside the effect
  const load = useCallback(() => {
    getMyClaims().then(c => { setClaims(c); setError(''); }).catch(e => setError(errMsg(e, 'Could not load your claims.'))).finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  return (
    <AdminLayout>
      <div className="max-w-[1200px] mx-auto pb-10">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h1 className="text-[21px] font-semibold tracking-[-0.02em] text-[#0F172A]">Lost &amp; Damage Claims</h1>
            <p className="mt-0.5 text-[13px] text-[#64748B]">
              Claim within the time limit after delivery, up to {rupees(CLAIM_CAP)} or {CLAIM_PERCENT}% of the shipment value (whichever is lower).{' '}
              <Link to="/user/support/sop#sop-claims" className="font-semibold text-[#00A86B] hover:underline">Claim rules</Link>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => { setLoading(true); load(); }} className={`w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:bg-[#F8FAFC] ${loading ? 'animate-spin' : ''}`} aria-label="Refresh">
              <RefreshCcw className="w-4 h-4" />
            </button>
            <button onClick={() => navigate('/user/claims?new=1')} className="h-9 px-4 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Create new claim
            </button>
          </div>
        </div>

        <InsuranceCard />

        {error && <p className="mb-3 rounded-xl bg-red-50 text-red-700 text-[13px] px-4 py-3">{error}</p>}

        {claims.length > 0 && (
          <ClaimStatCards items={[
            { label: 'Total claims', value: claims.length.toLocaleString('en-IN'), accent: '#475569' },
            { label: 'Under review', value: claims.filter(c => c.status === 'submitted').length.toLocaleString('en-IN'), accent: '#F59E0B' },
            { label: 'Approved', value: claims.filter(c => c.status === 'approved').length.toLocaleString('en-IN'), accent: '#00A86B' },
            { label: 'Credited to wallet', value: rupees(claims.reduce((a, c) => a + (c.status === 'approved' ? Number(c.approvedAmount) || 0 : 0), 0)), accent: '#0EA5A4' },
          ]} />
        )}

        <div className="rounded-2xl border border-[#E5E9EF] bg-white overflow-hidden shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          {loading && !claims.length ? (
            <div className="py-16 flex justify-center text-[#94A3B8]"><Loader2 className="w-5 h-5 animate-spin" /></div>
          ) : !claims.length ? (
            <ClaimsEmptyState title="No claims, all your shipments are safe"
              hint="Received a damaged, wrong or empty package, or was a shipment lost? Raise a claim with its AWB and proofs."
              action={<div className="w-full"><button onClick={() => navigate('/user/claims?new=1')} className="h-10 px-5 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors"><Plus className="w-4 h-4" /> Create new claim</button><ClaimSteps /></div>} />
          ) : (
            <>
            {/* mobile: one card per claim */}
            <ul className="md:hidden divide-y divide-[#EEF2F6]">
              {claims.map(c => (
                <li key={c._id} className="px-4 py-3.5 text-[13px]">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0F172A]">{c.claimNumber}</p>
                      <p className="text-[12px] text-[#64748B] truncate">AWB {c.awbNumber} · {fmt(c.createdAt)}</p>
                    </div>
                    <span className={`shrink-0 inline-flex px-2.5 py-1 rounded-full text-[11.5px] font-semibold ${CLAIM_STATUS[c.status]?.cls}`}>{CLAIM_STATUS[c.status]?.label || c.status}</span>
                  </div>
                  <p className="mt-1.5 text-[#334155]">{c.claimTypeLabel} · claimed <b>{rupees(c.claimAmount)}</b></p>
                  {c.status === 'approved' && <p className="mt-1 font-semibold text-emerald-700">{rupees(c.approvedAmount)} credited to wallet</p>}
                  {c.decisionNote && <p className="mt-1 text-[12.5px] text-[#64748B] whitespace-pre-line break-words">{c.decisionNote}</p>}
                  {c.ticketNumber && <Link to="/user/support" className="mt-1 inline-block text-[12.5px] text-[#00A86B] font-semibold">Ticket #{c.ticketNumber}</Link>}
                </li>
              ))}
            </ul>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[860px] text-[13px]">
                <thead className="bg-[#F8FAFC] text-[#64748B] text-left text-[12px]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Claim</th>
                    <th className="px-4 py-3 font-semibold">AWB</th>
                    <th className="px-4 py-3 font-semibold">Claim type</th>
                    <th className="px-4 py-3 font-semibold text-right">Claimed</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Decision</th>
                    <th className="px-4 py-3 font-semibold">Ticket</th>
                  </tr>
                </thead>
                <tbody>
                  {claims.map(c => (
                    <tr key={c._id} className="border-t border-[#EEF2F6] align-top">
                      <td className="px-4 py-3"><div className="font-semibold text-[#0F172A]">{c.claimNumber}</div><div className="text-[11.5px] text-[#94A3B8]">{fmt(c.createdAt)}</div></td>
                      <td className="px-4 py-3 font-medium text-[#0F172A]">{c.awbNumber}</td>
                      <td className="px-4 py-3 text-[#334155]">{c.claimTypeLabel}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{rupees(c.claimAmount)}<div className="text-[11px] text-[#94A3B8]">value {rupees(c.shipmentValue)}</div></td>
                      <td className="px-4 py-3"><span className={`inline-flex px-2.5 py-1 rounded-full text-[11.5px] font-semibold ${CLAIM_STATUS[c.status]?.cls}`}>{CLAIM_STATUS[c.status]?.label || c.status}</span></td>
                      <td className="px-4 py-3 text-[12.5px] text-[#334155] max-w-[260px]">
                        {c.status === 'approved' && <div className="font-semibold text-emerald-700">{rupees(c.approvedAmount)} credited to wallet</div>}
                        {c.decisionNote && <div className="text-[#64748B] whitespace-pre-line break-words">{c.decisionNote}</div>}
                        {c.status === 'submitted' && <span className="text-[#94A3B8]">—</span>}
                      </td>
                      <td className="px-4 py-3">{c.ticketNumber ? <Link to="/user/support" className="text-[#00A86B] font-semibold hover:underline">#{c.ticketNumber}</Link> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}

// ─── Create new claim ───────────────────────────────────────────────────────────

const VIDEO_RX = /^video\//i;
const IMAGE_RX = /^image\//i;
const fileOk = (box: ProofField, f: File) => {
  if (f.size > CLAIM_MAX_FILE_MB * 1024 * 1024) return `"${f.name}" is larger than ${CLAIM_MAX_FILE_MB} MB.`;
  const t = f.type || '';
  const allowed = PROOF_BOXES[box].accept.split(',').some(a => (a.endsWith('/*') ? t.startsWith(a.slice(0, -1)) : t === a));
  return allowed ? '' : `"${f.name}" can't go in "${PROOF_BOXES[box].label}" (${PROOF_BOXES[box].hint}).`;
};

function CreateClaim({ initialAwb }: { initialAwb: string }) {
  const navigate = useNavigate();
  const [awb, setAwb] = useState(initialAwb);
  const [lookup, setLookup] = useState<ClaimLookup | null>(null);
  const [looking, setLooking] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [claimType, setClaimType] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<Partial<Record<ProofField, File[]>>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState<Claim | null>(null);
  // "Submit & add new": the last claim, shown above the emptied form
  const [added, setAdded] = useState<Claim | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const lookedUp = useRef('');

  const reset = () => { setLookup(null); setClaimType(''); setAmount(''); setFiles({}); setError(''); setLookupError(''); lookedUp.current = ''; };

  // only the latest search may fill the form (a slow earlier answer must not overwrite a newer AWB)
  const searchSeq = useRef(0);
  const doLookup = useCallback(async (value: string) => {
    const v = value.trim();
    if (!v || v === lookedUp.current) return;
    lookedUp.current = v;
    const seq = ++searchSeq.current;
    setLooking(true); setLookupError(''); setLookup(null); setClaimType(''); setFiles({}); setError('');
    try {
      const r = await lookupClaimShipment(v);
      if (seq !== searchSeq.current) return;
      setLookup(r);
      setAmount(r.maxClaimable > 0 ? String(r.maxClaimable) : '');
      if (r.claimTypes.length === 1) setClaimType(r.claimTypes[0].key);
    } catch (e) {
      if (seq !== searchSeq.current) return;
      lookedUp.current = ''; // the same AWB can be searched again (e.g. after a network error)
      setLookupError(errMsg(e, 'Could not find this shipment. Check the AWB number and try again.'));
    } finally {
      if (seq === searchSeq.current) setLooking(false);
    }
  }, []);
  useEffect(() => {
    if (!initialAwb) return;
    const t = setTimeout(() => doLookup(initialAwb), 0);
    return () => clearTimeout(t);
  }, [initialAwb, doLookup]);
  // search by itself once the seller stops typing (AWBs are at least 6 characters)
  useEffect(() => {
    const v = awb.trim();
    if (v.length < 6 || v === lookedUp.current) return;
    const t = setTimeout(() => doLookup(v), 700);
    return () => clearTimeout(t);
  }, [awb, doLookup]);

  const type = lookup?.claimTypes.find(t => t.key === claimType);
  const boxes = claimType ? (CLAIM_BOXES[claimType] || []) : [];
  const required = useMemo(() => new Set(type?.required || []), [type]);
  const amountNum = Number(amount);
  const max = lookup?.maxClaimable || 0;
  const amountBad = !!amount && (!(amountNum > 0) || amountNum > max);

  const missing = [...required].filter(f => !(files[f]?.length));
  const unboxingWeak = required.has('unboxing') && !!files.unboxing?.length
    && !(CLAIM_VIDEO_ENABLED && files.unboxing.some(f => VIDEO_RX.test(f.type))) && files.unboxing.filter(f => IMAGE_RX.test(f.type)).length < 2;
  const canSubmit = !!lookup?.canClaim && !!claimType && amountNum > 0 && !amountBad && !missing.length && !unboxingWeak && !submitting;

  const addFiles = (box: ProofField, list: FileList | null) => {
    if (!list?.length) return;
    const current = files[box] || [];
    const incoming = Array.from(list);
    for (const f of incoming) { const bad = fileOk(box, f); if (bad) { setError(bad); return; } }
    if (current.length + incoming.length > PROOF_BOXES[box].max) { setError(`"${PROOF_BOXES[box].label}" takes at most ${PROOF_BOXES[box].max} file(s).`); return; }
    setError('');
    setFiles({ ...files, [box]: [...current, ...incoming] });
  };
  const removeFile = (box: ProofField, i: number) => setFiles({ ...files, [box]: (files[box] || []).filter((_, j) => j !== i) });

  // leaving the page mid-upload loses it: ask first
  useEffect(() => {
    if (!submitting) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [submitting]);

  const submit = async (addNew: boolean) => {
    if (!lookup || !canSubmit) return;
    setSubmitting(true); setError(''); setProgress(0);
    try {
      const claim = await createClaim({ awbNumber: lookup.shipment.awbNumber, claimType, claimAmount: amountNum, description: description.trim() }, files, setProgress);
      if (addNew) { setAwb(''); setDescription(''); reset(); setAdded(claim); window.scrollTo({ top: 0 }); }
      else setDone(claim);
    } catch (e) {
      setError(errMsg(e, 'Could not submit the claim. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <AdminLayout>
        <div className="max-w-[560px] mx-auto py-10 text-center">
          <CheckCircle2 className="w-12 h-12 mx-auto text-[#00A86B]" />
          <h1 className="mt-3 text-[19px] font-bold text-[#0F172A]">Claim submitted</h1>
          <p className="mt-1 text-[13.5px] text-[#475569]">
            Claim <b>{done.claimNumber}</b> on AWB <b>{done.awbNumber}</b> for {rupees(done.claimAmount)} is under review
            {done.ticketNumber ? <> (ticket <b>#{done.ticketNumber}</b>)</> : null}. Approved amounts are credited to your QuickPost wallet.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <button onClick={() => navigate('/user/claims')} className="h-10 px-5 rounded-full border border-[#E2E8F0] text-[13px] font-semibold text-[#475569]">My claims</button>
            <button onClick={() => { setDone(null); setAdded(null); setAwb(''); setDescription(''); reset(); }} className="h-10 px-5 rounded-full bg-[#00A86B] text-white text-[13px] font-semibold">Create another</button>
          </div>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="max-w-[720px] mx-auto">
        <button onClick={() => navigate('/user/claims')} className="inline-flex items-center gap-2 text-[15px] font-semibold text-[#0F172A] mb-4">
          <ArrowLeft className="w-4 h-4" /> Create new claim
        </button>

        {added && (
          <p className="mb-4 rounded-xl bg-emerald-50 text-emerald-800 text-[13px] px-4 py-3">
            Claim <b>{added.claimNumber}</b> on AWB {added.awbNumber} submitted{added.ticketNumber ? ` (ticket #${added.ticketNumber})` : ''}. Add the next one below.
          </p>
        )}

        {/* the whole form is locked while the claim uploads */}
        <fieldset disabled={submitting} className="min-w-0 disabled:opacity-70">
        {/* AWB */}
        <label className="block text-[13.5px] font-semibold text-[#0F172A] mb-1.5">AWB number</label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            {looking
              ? <Loader2 className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#00A86B] animate-spin" aria-hidden />
              : <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" />}
            <input value={awb} onChange={e => { setAwb(e.target.value); searchSeq.current++; setLooking(false); if (lookup || lookupError) reset(); }}
              onBlur={() => doLookup(awb)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); doLookup(awb); } }}
              placeholder="Enter AWB number" inputMode="text" autoFocus={!initialAwb} aria-busy={looking}
              className="w-full h-12 pl-10 pr-10 rounded-xl border border-[#CBD5E1] text-[15px] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/15 focus:border-[#00A86B]" />
            {awb && !looking && (
              <button type="button" onClick={() => { setAwb(''); searchSeq.current++; reset(); }} aria-label="Clear" className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475569]"><X className="w-4 h-4" /></button>
            )}
          </div>
          <button type="button" onClick={() => { lookedUp.current = ''; doLookup(awb); }} disabled={!awb.trim() || looking}
            className="h-12 px-5 rounded-xl bg-[#00A86B] hover:bg-[#009B63] text-white text-[14px] font-semibold disabled:opacity-50 inline-flex items-center gap-2">
            {looking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />} {looking ? 'Searching' : 'Search'}
          </button>
        </div>
        {looking && (
          <div role="status" aria-live="polite" className="mt-5">
            <p className="text-[13px] font-medium text-[#047857] inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Fetching shipment details for {awb.trim()}…</p>
            <div className="mt-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-4 space-y-3 animate-pulse">
              {[0, 1, 2].map(i => <div key={i} className="flex justify-between gap-4"><div className="h-3 w-24 rounded bg-[#E2E8F0]" /><div className="h-3 w-40 rounded bg-[#E2E8F0]" /></div>)}
            </div>
          </div>
        )}
        {lookupError && <p role="alert" className="mt-2 rounded-xl bg-red-50 text-red-700 text-[13px] px-3.5 py-2.5">{lookupError}</p>}

        {lookup && (
          <>
            {/* Shipment details */}
            <h2 className="mt-5 mb-1.5 text-[13.5px] font-semibold text-[#0F172A]">Shipment Details</h2>
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 space-y-2 text-[13px]">
              <Row label="Status" value={lookup.shipment.status} />
              {lookup.shipment.eventAt && <Row label={/lost|damaged|destroyed/i.test(lookup.shipment.status) ? 'Marked on' : 'Delivered on'} value={fmt(lookup.shipment.eventAt)} />}
              {lookup.shipment.lastUpdate && <Row label="Order update" value={lookup.shipment.lastUpdate} />}
              {lookup.shipment.consignee && <Row label="Consignee" value={lookup.shipment.consignee} />}
              {lookup.canClaim && lookup.deadline && <Row label="Claim by" value={`${fmt(lookup.deadline)} (${lookup.windowHours} h window)`} strong />}
            </div>

            {!lookup.canClaim && (
              <p className="mt-3 rounded-xl bg-red-50 text-red-700 text-[13px] px-3.5 py-2.5 flex gap-2"><XCircle className="w-4 h-4 mt-0.5 shrink-0" />{lookup.reason}</p>
            )}

            {lookup.canClaim && (
              <>
                {/* Claim type */}
                <label className="block mt-5 mb-1.5 text-[13.5px] font-semibold text-[#0F172A]">Claim type <span className="text-red-500">*</span></label>
                <select value={claimType} onChange={e => { setClaimType(e.target.value); setFiles({}); setError(''); }}
                  className="w-full h-12 px-3.5 rounded-xl border border-[#CBD5E1] bg-white text-[14.5px] focus:outline-none focus:border-[#00A86B]">
                  <option value="">Select claim type</option>
                  {lookup.claimTypes.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>

                {/* Value + amount */}
                <label className="block mt-5 mb-1.5 text-[13.5px] font-semibold text-[#0F172A]">Shipment value</label>
                <input value={rupees(lookup.shipment.shipmentValue)} readOnly className="w-full h-12 px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] text-[14.5px] text-[#334155]" />

                <label className="block mt-5 mb-1.5 text-[13.5px] font-semibold text-[#0F172A]">Claim amount <span className="text-red-500">*</span></label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[14.5px] text-[#334155]">₹</span>
                  <input value={amount} onChange={e => { const v = e.target.value.replace(/[^\d.]/g, ''); if (/^\d{0,7}(\.\d{0,2})?$/.test(v)) setAmount(v); }} inputMode="decimal" aria-invalid={amountBad}
                    className={`w-full h-12 pl-8 pr-3.5 rounded-xl border text-[14.5px] focus:outline-none ${amountBad ? 'border-red-400 bg-red-50' : 'border-[#CBD5E1] focus:border-[#00A86B]'}`} />
                </div>
                <p className={`mt-1 text-[12px] ${amountBad ? 'text-red-600 font-semibold' : 'text-[#64748B]'}`}>
                  At most {rupees(max)}: {rupees(CLAIM_CAP)} or {CLAIM_PERCENT}% of the shipment value, whichever is lower.
                </p>

                <label className="block mt-5 mb-1.5 text-[13.5px] font-semibold text-[#0F172A]">What happened? <span className="font-normal text-[#94A3B8]">(optional)</span></label>
                <textarea value={description} onChange={e => setDescription(e.target.value.slice(0, 1000))} rows={3}
                  placeholder="e.g. Customer received the box torn open, one of the 2 items missing."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-[13.5px] focus:outline-none focus:border-[#00A86B] resize-y" />

                {/* Proofs */}
                {claimType && (
                  <>
                    <div className="mt-6 mb-2 flex items-center justify-between">
                      <h2 className="text-[13.5px] font-semibold text-[#0F172A]">Upload Proofs</h2>
                      <button type="button" onClick={() => setShowGuide(true)} className="text-[13px] text-[#0284C7] hover:underline">View upload guidelines</button>
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] border border-[#EEF2F6] p-4 space-y-5">
                      {boxes.map(box => (
                        <ProofBox key={box} box={box} required={required.has(box)} files={files[box] || []}
                          onAdd={l => addFiles(box, l)} onRemove={i => removeFile(box, i)}
                          tip={box === 'unboxing' ? (CLAIM_VIDEO_ENABLED ? 'Video with clear product and AWB is reviewed faster' : 'Clear photos of the product, the defect and the AWB label are reviewed faster') : box === 'invoice' && !required.has('invoice') ? "Optional, but recommended if you're claiming a high-value shipment." : undefined} />
                      ))}
                    </div>
                    {unboxingWeak && <p className="mt-2 text-[12.5px] text-amber-700">{CLAIM_VIDEO_ENABLED ? 'Add an unboxing video, or at least 2 photos' : 'Add at least 2 unboxing photos'} (one with the AWB label clearly readable).</p>}
                  </>
                )}
              </>
            )}
          </>
        )}

        </fieldset>

        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 text-red-700 text-[13px] px-3.5 py-2.5">{error}</p>}

      {/* footer: stays at the bottom of the screen while the form scrolls */}
      <div className="sticky bottom-0 mt-6 -mx-4 md:mx-0 bg-white border-t border-[#E2E8F0] z-40 md:rounded-t-xl">
        {submitting && <div className="h-1 bg-[#E2E8F0]"><div className="h-1 bg-[#00A86B] transition-all" style={{ width: `${progress}%` }} /></div>}
        <div className="px-4 py-3 flex gap-3">
          <button type="button" disabled={!canSubmit} onClick={() => submit(true)}
            className="flex-1 h-12 rounded-xl border border-[#CBD5E1] text-[14px] font-semibold text-[#334155] disabled:opacity-40">Submit &amp; add new</button>
          <button type="button" disabled={!canSubmit} onClick={() => submit(false)}
            className="flex-1 h-12 rounded-xl bg-[#00A86B] hover:bg-[#009B63] text-white text-[14px] font-semibold disabled:bg-[#E2E8F0] disabled:text-[#94A3B8] inline-flex items-center justify-center gap-2">
            {submitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Uploading {progress}%</> : 'Submit'}
          </button>
        </div>
      </div>
      </div>

      {showGuide && <UploadGuidelines onClose={() => setShowGuide(false)} />}
    </AdminLayout>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-[#64748B] shrink-0">{label}</span>
      <span className={`text-right ${strong ? 'font-semibold text-[#B45309]' : 'text-[#0F172A]'}`}>{value}</span>
    </div>
  );
}

function ProofBox({ box, required, files, onAdd, onRemove, tip }: {
  box: ProofField; required: boolean; files: File[]; onAdd: (l: FileList | null) => void; onRemove: (i: number) => void; tip?: string;
}) {
  const cfg = PROOF_BOXES[box];
  const input = useRef<HTMLInputElement>(null);
  return (
    <div>
      <p className="text-[13.5px] font-medium text-[#0F172A] mb-1.5">
        {cfg.label} {required ? <span className="text-red-500">*</span> : <span className="text-[#94A3B8] font-normal">(optional)</span>}
      </p>
      {files.length < cfg.max && (
        <button type="button" onClick={() => input.current?.click()}
          className="w-full rounded-xl border border-dashed border-[#CBD5E1] bg-white px-4 py-3.5 flex items-center gap-3 text-left hover:border-[#00A86B]">
          <FileUp className="w-6 h-6 text-[#94A3B8]" />
          <span><span className="block text-[14px] font-medium text-[#0F172A]">Upload {box === 'invoice' || box === 'manifest' || box === 'confirmation' ? 'document' : CLAIM_VIDEO_ENABLED ? 'photo/video' : 'photos'}</span>
            <span className="block text-[12px] text-[#64748B]">{cfg.hint} · up to {CLAIM_MAX_FILE_MB} MB · {files.length}/{cfg.max}</span></span>
        </button>
      )}
      <input ref={input} type="file" accept={cfg.accept} multiple={cfg.max > 1} className="hidden"
        onChange={e => { onAdd(e.target.files); e.target.value = ''; }} />
      {!!files.length && (
        <ul className="mt-2 space-y-1.5">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-2 rounded-lg bg-white border border-[#EEF2F6] px-3 py-2 text-[12.5px]">
              {VIDEO_RX.test(f.type) ? <Video className="w-4 h-4 text-[#0284C7]" /> : IMAGE_RX.test(f.type) ? <Camera className="w-4 h-4 text-[#00A86B]" /> : <FileText className="w-4 h-4 text-[#64748B]" />}
              <span className="flex-1 truncate">{f.name}</span>
              <span className="text-[#94A3B8] tabular-nums">{(f.size / 1024 / 1024).toFixed(1)} MB</span>
              <button type="button" onClick={() => onRemove(i)} aria-label={`Remove ${f.name}`} className="text-[#94A3B8] hover:text-red-600"><X className="w-4 h-4" /></button>
            </li>
          ))}
        </ul>
      )}
      {tip && <p className="mt-1.5 text-[12.5px] text-[#0284C7] flex items-center gap-1.5">{box === 'unboxing' && <Zap className="w-3.5 h-3.5 text-amber-500" />}{tip}</p>}
    </div>
  );
}

function UploadGuidelines({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[300] flex justify-end md:items-center md:justify-center md:p-6">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Supporting files guidelines"
        className="relative bg-white w-full h-full md:h-auto md:max-h-[90vh] md:max-w-[560px] md:rounded-2xl flex flex-col">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-start gap-3">
          <button onClick={onClose} aria-label="Back" className="mt-0.5"><ArrowLeft className="w-5 h-5" /></button>
          <div><h2 className="text-[16px] font-semibold text-[#0F172A]">Supporting files guidelines</h2><p className="text-[12.5px] text-[#64748B]">Clear evidence helps us review your claim faster</p></div>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-[13.5px]">
          <h3 className="text-[15px] font-semibold text-[#334155]">What to attach</h3>
          {CLAIM_VIDEO_ENABLED && <GuideCard icon={<Video className="w-5 h-5" />} title="Video evidence" badge="Faster review" tone="sky"
            items={['Unboxing video preferred', 'Show item detail, shipping label in same clip', 'Continuous recording, no cuts', `MP4 / MOV, max ${CLAIM_MAX_FILE_MB} MB`]}
            note="No separate shipping label photo needed if the AWB is visible in the video" />}
          <GuideCard icon={<Camera className="w-5 h-5" />} title="Photo evidence" tone="slate"
            items={['Minimum 2 photos', 'Show item & defect clearly', 'AWB & barcode no. readable on the shipping label', '1 photo with the AWB clearly visible', `JPG, PNG or WebP, up to ${CLAIM_MAX_FILE_MB} MB`]} />
          <p className="rounded-xl bg-[#F8FAFC] border border-[#EEF2F6] px-4 py-3 flex gap-2 text-[#475569]"><FileText className="w-4 h-4 mt-0.5 shrink-0" />GST invoice is optional for damage claims (required for lost shipments), but adding it strengthens the claim. PDF or image.</p>
          <h3 className="pt-2 text-[15px] font-semibold text-[#334155]">Helpful additional media speeds up review</h3>
          <p className="rounded-xl bg-[#F8FAFC] border border-[#EEF2F6] px-4 py-3"><b className="block text-[#0F172A]">{CLAIM_VIDEO_ENABLED ? 'Packaging video' : 'Packing photos'}</b>{CLAIM_VIDEO_ENABLED ? 'Short clip of the package being packed verifies packaging quality.' : 'Photos of the product and the package before dispatch verify packaging quality.'}</p>
          <p className="rounded-xl bg-[#F8FAFC] border border-[#EEF2F6] px-4 py-3"><b className="block text-[#0F172A]">POD with damage remarks</b>If the parcel was accepted damaged or tampered, the remarks recorded on the proof of delivery are mandatory for the claim.</p>
          <h3 className="pt-2 text-[15px] font-semibold text-[#334155]">Good vs bad proof</h3>
          <div className="grid grid-cols-2 gap-3">
            <ProofExample good title="Readable AWB" desc="Barcode and AWB number in focus" />
            <ProofExample good title="Return pickup" desc="Flyer barcode & number in focus" />
            <ProofExample title="Defaced label" desc="Scratched-out AWB, unreadable" />
            <ProofExample title="Blurry or too far" desc="AWB out of focus in the image" />
          </div>
          <p className="flex gap-2 text-[12.5px] text-[#64748B]"><Info className="w-4 h-4 shrink-0" />Claims are settled as per the courier partner's investigation, up to {rupees(CLAIM_CAP)} or {CLAIM_PERCENT}% of the shipment value, and credited to your QuickPost wallet.</p>
        </div>
        <div className="p-4 border-t border-[#E2E8F0]"><button onClick={onClose} className="w-full h-12 rounded-xl bg-[#0F172A] text-white text-[14px] font-semibold">Got it</button></div>
      </div>
    </div>
  );
}

function GuideCard({ icon, title, badge, items, note, tone }: { icon: ReactNode; title: string; badge?: string; items: string[]; note?: string; tone: 'sky' | 'slate' }) {
  return (
    <div className={`rounded-xl border ${tone === 'sky' ? 'border-sky-100 bg-sky-50/60' : 'border-[#EEF2F6] bg-[#F8FAFC]'}`}>
      <div className="px-4 py-3 flex items-center justify-between border-b border-white">
        <span className="flex items-center gap-2 font-semibold text-[#0F172A]">{icon}{title}</span>
        {badge && <span className="px-2 py-0.5 rounded-md bg-[#0F766E] text-white text-[11.5px] font-semibold inline-flex items-center gap-1">{badge}<Zap className="w-3 h-3 text-amber-300" /></span>}
      </div>
      <ul className="px-4 py-3 space-y-1.5 text-[#475569]">{items.map(i => <li key={i} className="flex gap-2"><CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[#00A86B]" />{i}</li>)}</ul>
      {note && <p className="mx-4 mb-3 rounded-lg bg-sky-100/70 text-sky-800 text-[12.5px] px-3 py-2 flex gap-2"><Info className="w-4 h-4 shrink-0" />{note}</p>}
    </div>
  );
}

function ProofExample({ good, title, desc }: { good?: boolean; title: string; desc: string }) {
  return (
    <div className={`rounded-xl p-3 ${good ? 'bg-emerald-50/70' : 'bg-red-50/70'}`}>
      <div className="flex items-center justify-between font-semibold text-[#0F172A] text-[13px]">{title}{good ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <XCircle className="w-4 h-4 text-red-500" />}</div>
      <p className="text-[12px] text-[#64748B] mt-0.5">{desc}</p>
    </div>
  );
}

