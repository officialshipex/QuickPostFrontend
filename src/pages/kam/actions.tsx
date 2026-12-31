import { useEffect, useState } from 'react';
import { kamApi, errMsg } from './kamApi';
import type { CommercialRequest, Disposition, FollowUp, KamSeller, Priority } from './types';
import { DEPARTMENTS, DISPOSITIONS, ESC_CATEGORIES, FU_TYPE_LABEL, Field, Modal, REQUEST_TYPE_LABEL, Spinner, fieldCls, ghostBtn, primaryBtn } from './ui';
import { useToast } from '../../hooks/useToast';
import { Toast } from '../../components/ui/Toast';

/* The KAM's everyday actions (note, follow-up, escalation, commercial request, complete follow-up), usable from any page. */

export type SellerRef = Pick<KamSeller, 'id' | 'businessName'>;

function useSellerOptions(enabled: boolean) {
  const [list, setList] = useState<SellerRef[]>([]);
  useEffect(() => {
    if (!enabled) return;
    kamApi.sellers({ limit: 500, sort: 'businessName' }).then(r => setList(r.data.rows.map(s => ({ id: s.id, businessName: s.businessName })))).catch(() => setList([]));
  }, [enabled]);
  return list;
}

function SellerSelect({ seller, value, onChange, error }: { seller?: SellerRef | null; value: string; onChange: (v: SellerRef | null) => void; error?: string }) {
  const opts = useSellerOptions(!seller);
  if (seller) return <Field label="Seller"><div className={`${fieldCls} flex items-center bg-[#F8FAFC]`}>{seller.businessName}</div></Field>;
  return (
    <Field label="Seller" required error={error}>
      <select className={fieldCls} value={value} onChange={e => onChange(opts.find(o => o.id === e.target.value) || null)}>
        <option value="">Select seller</option>
        {opts.map(o => <option key={o.id} value={o.id}>{o.businessName}</option>)}
      </select>
    </Field>
  );
}

const inLocal = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const tomorrow10 = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return inLocal(d); };

interface Base { open: boolean; onClose: () => void; seller?: SellerRef | null; onDone?: () => void }

export function NoteModal({ open, onClose, seller, onDone }: Base) {
  const { toast, showToast, closeToast } = useToast();
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [sel, setSel] = useState<SellerRef | null>(null);
  useEffect(() => { if (open) { setText(''); setSel(null); } }, [open]);
  const target = seller || sel;
  const save = async () => {
    if (!target || !text.trim()) return;
    setBusy(true);
    try { await kamApi.addNote(target.id, text.trim()); showToast('success', 'Note saved'); onDone?.(); onClose(); } catch (e) { showToast('error', errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <Modal open={open} onClose={onClose} title="Add note"
        footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy || !target || !text.trim()} onClick={save}>{busy && <Spinner />}Save note</button></>}>
        <div className="space-y-3">
          <SellerSelect seller={seller} value={sel?.id || ''} onChange={setSel} />
          <Field label="Note" required><textarea rows={4} maxLength={1000} value={text} onChange={e => setText(e.target.value)} className={`${fieldCls} !h-auto py-2.5`} placeholder="Commitments, preferences, context for the next call…" /></Field>
        </div>
      </Modal>
      <Toast toast={toast} onClose={closeToast} />
    </>
  );
}

export function FollowUpModal({ open, onClose, seller, onDone }: Base) {
  const { toast, showToast, closeToast } = useToast();
  const blank = { type: 'check_in' as FollowUp['type'], priority: 'medium' as Priority, dueAt: tomorrow10(), channel: 'call' as FollowUp['channel'], remarks: '', relatedRef: '', reminder: true };
  const [f, setF] = useState(blank); const [sel, setSel] = useState<SellerRef | null>(null); const [busy, setBusy] = useState(false); const [tried, setTried] = useState(false);
  useEffect(() => { if (open) { setF({ ...blank, dueAt: tomorrow10() }); setSel(null); setTried(false); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const target = seller || sel;
  const pastDue = new Date(f.dueAt).getTime() < Date.now() - 60000;
  const save = async () => {
    setTried(true);
    if (!target || !f.dueAt || pastDue || !f.remarks.trim()) return;
    setBusy(true);
    try {
      await kamApi.createFollowUp({ sellerId: target.id, sellerName: target.businessName, type: f.type, priority: f.priority, dueAt: new Date(f.dueAt).toISOString(), channel: f.channel, remarks: f.remarks.trim(), relatedRef: f.relatedRef || undefined });
      showToast('success', 'Follow-up scheduled'); onDone?.(); onClose();
    } catch (e) { showToast('error', errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <Modal open={open} onClose={onClose} title="Schedule follow-up"
        footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy} onClick={save}>{busy && <Spinner />}Schedule</button></>}>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><SellerSelect seller={seller} value={sel?.id || ''} onChange={setSel} error={tried && !target ? 'Select a seller' : undefined} /></div>
          <Field label="Follow-up type"><select className={fieldCls} value={f.type} onChange={e => setF({ ...f, type: e.target.value as FollowUp['type'] })}>{Object.entries(FU_TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Priority"><select className={fieldCls} value={f.priority} onChange={e => setF({ ...f, priority: e.target.value as Priority })}>{['low', 'medium', 'high', 'critical'].map(p => <option key={p} value={p} className="capitalize">{p[0].toUpperCase() + p.slice(1)}</option>)}</select></Field>
          <Field label="Date & time" required error={tried && pastDue ? 'Pick a time in the future' : undefined}><input type="datetime-local" className={fieldCls} value={f.dueAt} onChange={e => setF({ ...f, dueAt: e.target.value })} /></Field>
          <Field label="Channel"><select className={fieldCls} value={f.channel} onChange={e => setF({ ...f, channel: e.target.value as FollowUp['channel'] })}><option value="call">Call</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option><option value="visit">Visit</option></select></Field>
          <div className="col-span-2"><Field label="Related ticket / AWB"><input className={fieldCls} value={f.relatedRef} onChange={e => setF({ ...f, relatedRef: e.target.value })} placeholder="Optional" /></Field></div>
          <div className="col-span-2"><Field label="Remarks" required error={tried && !f.remarks.trim() ? 'Add a short agenda' : undefined}><textarea rows={3} maxLength={500} className={`${fieldCls} !h-auto py-2.5`} value={f.remarks} onChange={e => setF({ ...f, remarks: e.target.value })} placeholder="What is this follow-up about?" /></Field></div>
          <label className="col-span-2 flex items-center gap-2 text-[13px] text-[#334155]"><input type="checkbox" checked={f.reminder} onChange={e => setF({ ...f, reminder: e.target.checked })} className="accent-[#00A86B]" /> Remind me 15 minutes before</label>
        </div>
      </Modal>
      <Toast toast={toast} onClose={closeToast} />
    </>
  );
}

export function CompleteFollowUpModal({ open, onClose, followUp, onDone }: { open: boolean; onClose: () => void; followUp: FollowUp | null; onDone?: () => void }) {
  const { toast, showToast, closeToast } = useToast();
  const [disp, setDisp] = useState<Disposition>('connected'); const [remarks, setRemarks] = useState(''); const [next, setNext] = useState(false);
  const [nextAt, setNextAt] = useState(tomorrow10()); const [channel, setChannel] = useState<FollowUp['channel']>('call'); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setDisp('connected'); setRemarks(''); setNext(false); setNextAt(tomorrow10()); setChannel(followUp?.channel || 'call'); } }, [open, followUp]);
  // These outcomes usually need another touchpoint — pre-tick "schedule next".
  useEffect(() => { setNext(['not_answered', 'busy', 'callback', 'pricing', 'pickup_issue', 'delivery_issue', 'cod_concern', 'technical', 'temp_inactive'].includes(disp)); }, [disp]);
  const save = async () => {
    if (!followUp || !remarks.trim()) return;
    setBusy(true);
    try {
      await kamApi.completeFollowUp(followUp.id, { disposition: disp, remarks: remarks.trim(), next: next ? { dueAt: new Date(nextAt).toISOString(), channel } : undefined });
      showToast('success', next ? 'Done — next follow-up scheduled' : 'Follow-up completed'); onDone?.(); onClose();
    } catch (e) { showToast('error', errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <Modal open={open} onClose={onClose} title={`Complete follow-up${followUp ? ` · ${followUp.sellerName}` : ''}`}
        footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy || !remarks.trim()} onClick={save}>{busy && <Spinner />}Save outcome</button></>}>
        <div className="space-y-3">
          <Field label="Call disposition" required>
            <div className="flex flex-wrap gap-1.5">
              {DISPOSITIONS.map(([k, l]) => (
                <button key={k} type="button" onClick={() => setDisp(k)}
                  className={`h-8 px-3 rounded-full border text-[12.5px] font-medium transition-colors ${disp === k ? 'border-[#00A86B] bg-[#ECFDF5] text-[#047857]' : 'border-[#E2E8F0] text-[#475569] hover:border-[#CBD5E1]'}`}>{l}</button>
              ))}
            </div>
          </Field>
          <Field label="Remarks" required><textarea rows={3} maxLength={500} className={`${fieldCls} !h-auto py-2.5`} value={remarks} onChange={e => setRemarks(e.target.value)} placeholder="What was discussed / agreed" /></Field>
          <label className="flex items-center gap-2 text-[13px] font-medium text-[#334155]"><input type="checkbox" checked={next} onChange={e => setNext(e.target.checked)} className="accent-[#00A86B]" /> Schedule the next follow-up</label>
          {next && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Next date & time"><input type="datetime-local" className={fieldCls} value={nextAt} onChange={e => setNextAt(e.target.value)} /></Field>
              <Field label="Channel"><select className={fieldCls} value={channel} onChange={e => setChannel(e.target.value as FollowUp['channel'])}><option value="call">Call</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option><option value="visit">Visit</option></select></Field>
            </div>
          )}
        </div>
      </Modal>
      <Toast toast={toast} onClose={closeToast} />
    </>
  );
}

export function EscalationModal({ open, onClose, seller, onDone }: Base) {
  const { toast, showToast, closeToast } = useToast();
  const blank = { category: ESC_CATEGORIES[0], department: 'Operations', awbs: '', orderId: '', priority: 'high' as Priority, subject: '', description: '', expected: '' };
  const [f, setF] = useState(blank); const [sel, setSel] = useState<SellerRef | null>(null); const [busy, setBusy] = useState(false); const [tried, setTried] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  useEffect(() => { if (open) { setF(blank); setSel(null); setTried(false); setFiles([]); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const target = seller || sel;
  const awbs = f.awbs.split(/[\s,]+/).map(a => a.trim()).filter(Boolean);
  const badAwb = awbs.find(a => !/^[A-Za-z0-9-]{6,30}$/.test(a));
  const save = async () => {
    setTried(true);
    if (!target || !f.subject.trim() || f.description.trim().length < 10 || badAwb) return;
    setBusy(true);
    try {
      // TODO(backend): upload `files` as attachments (multipart) once POST /kam/escalations accepts them.
      await kamApi.createEscalation({ sellerId: target.id, sellerName: target.businessName, category: f.category, department: f.department, awbs, orderId: f.orderId || undefined,
        priority: f.priority, subject: f.subject.trim(), description: f.description.trim(), expectedResolutionAt: f.expected ? new Date(f.expected).toISOString() : undefined });
      showToast('success', 'Escalation raised'); onDone?.(); onClose();
    } catch (e) { showToast('error', errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <Modal wide open={open} onClose={onClose} title="Raise escalation"
        footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy} onClick={save}>{busy && <Spinner />}Raise escalation</button></>}>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><SellerSelect seller={seller} value={sel?.id || ''} onChange={setSel} error={tried && !target ? 'Select a seller' : undefined} /></div>
          <Field label="Issue category"><select className={fieldCls} value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{ESC_CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Assign to department"><select className={fieldCls} value={f.department} onChange={e => setF({ ...f, department: e.target.value })}>{DEPARTMENTS.map(c => <option key={c}>{c}</option>)}</select></Field>
          <Field label="AWB number(s)" error={tried && badAwb ? `"${badAwb}" doesn't look like an AWB` : undefined}><input className={fieldCls} value={f.awbs} onChange={e => setF({ ...f, awbs: e.target.value })} placeholder="Comma or space separated" /></Field>
          <Field label="Order ID"><input className={fieldCls} value={f.orderId} onChange={e => setF({ ...f, orderId: e.target.value })} placeholder="Optional" /></Field>
          <Field label="Priority"><select className={fieldCls} value={f.priority} onChange={e => setF({ ...f, priority: e.target.value as Priority })}>{['low', 'medium', 'high', 'critical'].map(p => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</select></Field>
          <Field label="Expected resolution"><input type="date" className={fieldCls} value={f.expected} onChange={e => setF({ ...f, expected: e.target.value })} /></Field>
          <div className="col-span-2"><Field label="Subject" required error={tried && !f.subject.trim() ? 'Add a subject' : undefined}><input maxLength={120} className={fieldCls} value={f.subject} onChange={e => setF({ ...f, subject: e.target.value })} /></Field></div>
          <div className="col-span-2"><Field label="Description" required error={tried && f.description.trim().length < 10 ? 'Describe the issue (at least 10 characters)' : undefined}><textarea rows={4} maxLength={2000} className={`${fieldCls} !h-auto py-2.5`} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></Field></div>
          <div className="col-span-2"><Field label="Attachments">
            <input type="file" multiple accept="image/*,.pdf" onChange={e => setFiles(Array.from(e.target.files || []).slice(0, 5))} className="block w-full text-[12.5px] text-[#475569] file:mr-3 file:h-8 file:px-3 file:rounded-full file:border-0 file:bg-[#F1F5F9] file:text-[12.5px] file:font-semibold file:text-[#334155]" />
            {files.length > 0 && <span className="block mt-1 text-[11.5px] text-[#64748B]">{files.length} file(s) selected · up to 5</span>}
          </Field></div>
        </div>
      </Modal>
      <Toast toast={toast} onClose={closeToast} />
    </>
  );
}

export function RequestModal({ open, onClose, seller, onDone, monthly }: Base & { monthly?: number }) {
  const { toast, showToast, closeToast } = useToast();
  const blank = { type: 'rate_card' as CommercialRequest['type'], currentPricing: '', requestedPricing: '', currentMonthlyVolume: monthly || 0, expectedMonthlyVolume: 0, competitorPricing: '', justification: '', validity: '90 days' };
  const [f, setF] = useState(blank); const [sel, setSel] = useState<SellerRef | null>(null); const [busy, setBusy] = useState(false); const [tried, setTried] = useState(false);
  useEffect(() => { if (open) { setF({ ...blank, currentMonthlyVolume: monthly || 0 }); setSel(null); setTried(false); } }, [open, monthly]); // eslint-disable-line react-hooks/exhaustive-deps
  const target = seller || sel;
  const save = async () => {
    setTried(true);
    if (!target || !f.requestedPricing.trim() || f.justification.trim().length < 15 || f.expectedMonthlyVolume <= 0) return;
    setBusy(true);
    try {
      await kamApi.createRequest({ ...f, sellerId: target.id, sellerName: target.businessName, competitorPricing: f.competitorPricing || undefined });
      showToast('success', 'Request sent for approval'); onDone?.(); onClose();
    } catch (e) { showToast('error', errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <Modal wide open={open} onClose={onClose} title="Special pricing / commercial request"
        footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy} onClick={save}>{busy && <Spinner />}Submit for approval</button></>}>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><SellerSelect seller={seller} value={sel?.id || ''} onChange={setSel} error={tried && !target ? 'Select a seller' : undefined} /></div>
          <div className="col-span-2"><Field label="Request type"><select className={fieldCls} value={f.type} onChange={e => setF({ ...f, type: e.target.value as CommercialRequest['type'] })}>{Object.entries(REQUEST_TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field></div>
          <Field label="Current pricing"><input className={fieldCls} value={f.currentPricing} onChange={e => setF({ ...f, currentPricing: e.target.value })} placeholder="e.g. ₹38 / 0.5 kg, Zone A" /></Field>
          <Field label="Requested pricing / benefit" required error={tried && !f.requestedPricing.trim() ? 'Required' : undefined}><input className={fieldCls} value={f.requestedPricing} onChange={e => setF({ ...f, requestedPricing: e.target.value })} /></Field>
          <Field label="Current monthly volume"><input type="number" min={0} className={fieldCls} value={f.currentMonthlyVolume} onChange={e => setF({ ...f, currentMonthlyVolume: Number(e.target.value) })} /></Field>
          <Field label="Expected monthly volume" required error={tried && f.expectedMonthlyVolume <= 0 ? 'Enter the expected volume' : undefined}><input type="number" min={0} className={fieldCls} value={f.expectedMonthlyVolume || ''} onChange={e => setF({ ...f, expectedMonthlyVolume: Number(e.target.value) })} /></Field>
          <Field label="Competitor pricing"><input className={fieldCls} value={f.competitorPricing} onChange={e => setF({ ...f, competitorPricing: e.target.value })} placeholder="Optional" /></Field>
          <Field label="Requested validity"><select className={fieldCls} value={f.validity} onChange={e => setF({ ...f, validity: e.target.value })}>{['30 days', '60 days', '90 days', '180 days', '1 year'].map(v => <option key={v}>{v}</option>)}</select></Field>
          <div className="col-span-2"><Field label="Business justification" required error={tried && f.justification.trim().length < 15 ? 'At least 15 characters' : undefined}><textarea rows={3} maxLength={1500} className={`${fieldCls} !h-auto py-2.5`} value={f.justification} onChange={e => setF({ ...f, justification: e.target.value })} /></Field></div>
          <p className="col-span-2 text-[12px] text-[#64748B]">Requests go to Admin for approval. KAMs cannot change rate cards or approve their own requests.</p>
        </div>
      </Modal>
      <Toast toast={toast} onClose={closeToast} />
    </>
  );
}

/** One place that owns the four seller action modals; pages call `open('note', seller)`. */
export type ActionKind = 'note' | 'followup' | 'escalation' | 'request';
export function useSellerActions(onDone?: () => void) {
  const [state, setState] = useState<{ kind: ActionKind | null; seller: SellerRef | null; monthly?: number }>({ kind: null, seller: null });
  const close = () => setState({ kind: null, seller: null });
  const open = (kind: ActionKind, seller?: SellerRef | null, monthly?: number) => setState({ kind, seller: seller ? { id: seller.id, businessName: seller.businessName } : null, monthly });
  const modals = (
    <>
      <NoteModal open={state.kind === 'note'} onClose={close} seller={state.seller} onDone={onDone} />
      <FollowUpModal open={state.kind === 'followup'} onClose={close} seller={state.seller} onDone={onDone} />
      <EscalationModal open={state.kind === 'escalation'} onClose={close} seller={state.seller} onDone={onDone} />
      <RequestModal open={state.kind === 'request'} onClose={close} seller={state.seller} onDone={onDone} monthly={state.monthly} />
    </>
  );
  return { open, modals };
}
