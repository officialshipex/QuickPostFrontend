import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Camera, Check, Loader2, X } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { DISPUTE_PHOTOS, DISPUTE_WINDOW_HOURS, disputeTimeLeft, formatDisputeDeadline, type DisputePhotoField } from '../../utils/weightDispute';

/* One "Raise dispute" popup for every screen (Weight Discrepancy B2C + Cargo, order tracking).
   A dispute needs a remark and 4 clear photos (utils/weightDispute.ts DISPUTE_PHOTOS), and can only be raised until the
   discrepancy's deadline (48 h from upload); the backend checks both again. */

const MAX_MB = 8;

export function RaiseDisputeModal({ awb, discrepancy, onClose, onDone }: {
  awb: string;
  /** the discrepancy row (for its deadline); optional */
  discrepancy?: { disputeDeadline?: string | null; createdAt?: string | null } | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<Partial<Record<DisputePhotoField, File>>>({});
  const [previews, setPreviews] = useState<Partial<Record<DisputePhotoField, string>>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // free the preview URLs when the popup closes
  useEffect(() => () => { Object.values(previews).forEach(u => u && URL.revokeObjectURL(u)); }, [previews]);

  const window_ = discrepancy ? disputeTimeLeft(discrepancy) : null;
  const closed = !!window_ && !window_.open;
  const count = DISPUTE_PHOTOS.filter(p => files[p.field]).length;
  const ready = !closed && text.trim().length > 0 && count === DISPUTE_PHOTOS.length;

  const pick = (field: DisputePhotoField, f: File | null) => {
    setError('');
    if (!f) return;
    if (!/^image\//i.test(f.type)) { setError('Please choose a photo (JPG, PNG, …).'); return; }
    if (f.size > MAX_MB * 1024 * 1024) { setError(`Each photo must be ${MAX_MB} MB or smaller.`); return; }
    setFiles(p => ({ ...p, [field]: f }));
    setPreviews(p => ({ ...p, [field]: URL.createObjectURL(f) }));
  };

  const submit = async () => {
    if (!ready || loading) return;
    setLoading(true); setError('');
    try {
      const fd = new FormData();
      fd.append('awbNumber', awb);
      fd.append('text', text.trim());
      DISPUTE_PHOTOS.forEach(p => { const f = files[p.field]; if (f) fd.append(p.field, f); });
      await apiClient.post('/dispreancy/raiseDiscrepancies', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      onDone();
      onClose();
    } catch (e: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      setError(e?.response?.data?.message || 'Could not raise the dispute. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[600] flex items-end md:items-center justify-center md:p-4">
      <div className="absolute inset-0 bg-black/50" onClick={loading ? undefined : onClose} />
      <div className="relative bg-white w-full md:max-w-xl rounded-t-2xl md:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E2E8F0] shrink-0">
          <div>
            <h2 className="text-[15px] font-bold text-[#0F172A] flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-orange-500" />Raise Dispute</h2>
            <p className="text-[12px] text-[#64748B] mt-0.5">AWB <strong className="text-[#0F172A]">{awb}</strong></p>
          </div>
          <button onClick={onClose} disabled={loading} className="w-8 h-8 rounded-lg flex items-center justify-center text-[#94A3B8] hover:bg-[#F8FAFC]"><X className="w-4 h-4" /></button>
        </div>

        <div className="px-5 py-4 overflow-y-auto min-h-0 flex flex-col gap-3">
          <div className={`rounded-xl border px-3 py-2 text-[12px] ${closed ? 'border-red-200 bg-red-50 text-red-700' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
            {closed
              ? <>The time to raise a dispute ended on <b>{formatDisputeDeadline(window_?.deadline || null)}</b>. The charge is accepted automatically.</>
              : <>A dispute can be raised within {DISPUTE_WINDOW_HOURS} hours of the discrepancy{window_?.deadline ? <> — until <b>{formatDisputeDeadline(window_.deadline)}</b> ({window_.label})</> : ''}. After that it is accepted automatically. Upload <b>4 clear photos</b>.</>}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {DISPUTE_PHOTOS.map((p, i) => {
              const preview = previews[p.field];
              return (
                <label key={p.field} className={`relative rounded-xl border-2 border-dashed cursor-pointer overflow-hidden flex flex-col ${preview ? 'border-[#00A86B]' : 'border-[#CBD5E1] hover:border-[#00A86B]'} ${closed ? 'opacity-50 pointer-events-none' : ''}`}>
                  <div className="aspect-[4/3] bg-[#F8FAFC] flex items-center justify-center">
                    {preview
                      ? <img src={preview} alt={p.label} className="w-full h-full object-cover" />
                      : <Camera className="w-6 h-6 text-[#94A3B8]" />}
                  </div>
                  <div className="px-2 py-1.5 text-[11px] leading-tight font-semibold text-[#334155] flex items-start gap-1">
                    {preview ? <Check className="w-3 h-3 text-[#00A86B] mt-0.5 shrink-0" /> : <span className="text-[#94A3B8] shrink-0">{i + 1})</span>}
                    <span>{p.label}</span>
                  </div>
                  <input type="file" accept="image/*" className="hidden" disabled={closed}
                    onChange={e => { pick(p.field, e.target.files?.[0] || null); e.target.value = ''; }} />
                </label>
              );
            })}
          </div>

          <div>
            <label className="text-[12px] font-semibold text-[#334155]">Remarks</label>
            <textarea rows={3} disabled={closed} value={text} onChange={e => setText(e.target.value)}
              placeholder="Why is the charged weight wrong? (e.g. the packed weight is 480 g, as in the photo)"
              className="w-full mt-1 border border-[#E2E8F0] rounded-lg p-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/30 focus:border-[#00A86B] disabled:bg-[#F8FAFC]" />
          </div>
          {error && <p className="text-[12px] text-red-600">{error}</p>}
        </div>

        <div className="px-5 py-3 border-t border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:pb-3">
          <span className="text-[11.5px] text-[#64748B]">{count}/{DISPUTE_PHOTOS.length} photos</span>
          <div className="flex gap-2">
            <button onClick={onClose} disabled={loading} className="h-9 px-4 rounded-lg border border-[#E2E8F0] text-[12.5px] font-semibold text-[#64748B] hover:bg-[#F8FAFC]">Cancel</button>
            <button onClick={submit} disabled={!ready || loading}
              className="h-9 px-4 rounded-lg bg-[#00A86B] text-white text-[12.5px] font-semibold hover:bg-[#009B63] disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5">
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}{loading ? 'Uploading…' : 'Submit dispute'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** The seller's remark and dispute photos (4 labelled photos; older disputes have one image). */
export function DisputeEvidence({ text, imageUrl, images }: {
  text?: string; imageUrl?: string; images?: Partial<Record<DisputePhotoField, string>> | null;
}) {
  const labelled = DISPUTE_PHOTOS.filter(p => images?.[p.field]);
  return (
    <div className="flex flex-col gap-3">
      {text && <p className="text-[13px] text-[#334155] whitespace-pre-wrap">{text}</p>}
      {labelled.length > 0 ? (
        <div className="grid grid-cols-2 gap-2">
          {labelled.map(p => (
            <a key={p.field} href={images![p.field]} target="_blank" rel="noreferrer" className="block rounded-lg border border-[#E2E8F0] overflow-hidden hover:border-[#00A86B]">
              <img src={images![p.field]} alt={p.label} className="w-full aspect-[4/3] object-cover bg-[#F8FAFC]" />
              <div className="px-2 py-1 text-[11px] font-semibold text-[#475569]">{p.label}</div>
            </a>
          ))}
        </div>
      ) : imageUrl ? (
        <a href={imageUrl} target="_blank" rel="noreferrer"><img src={imageUrl} alt="Dispute" className="w-full rounded border" /></a>
      ) : null}
      {!text && !imageUrl && labelled.length === 0 && <p className="text-[13px] text-[#94A3B8]">No details available.</p>}
    </div>
  );
}
