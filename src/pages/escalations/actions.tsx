import { useEffect, useState } from 'react';
import type { Dept, Escalation, Person, Priority } from './types';
import { DEPTS, PRIORITIES, PRIORITY_META } from './config';
import { errMsg, escApi, newKey } from './escApi';
import { Field, Modal, Spinner, fieldCls, ghostBtn, primaryBtn, istLocal, fromLocal } from './ui';

/* Modals shared by the listing, the detail page and the bulk bar. Each call carries an idempotency key, created when
   the modal opens, so a double click or a network retry never applies twice. */

export function usePeople(dept?: Dept | '') {
  const [list, set] = useState<Person[]>([]);
  useEffect(() => { let live = true; escApi.people(dept || undefined).then(r => live && set(r.data)).catch(() => live && set([])); return () => { live = false; }; }, [dept]);
  return list;
}
const label = (p: Person) => `${p.id === 'me' ? `${p.name} (you)` : p.name} · ${p.dept}`;

type Done = (e?: Escalation, msg?: string) => void;
function useSubmit() {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [key, setKey] = useState(newKey);
  const run = async (fn: (key: string) => Promise<unknown>, after: () => void) => {
    if (busy) return; setBusy(true); setErr('');
    try { await fn(key); setKey(newKey()); after(); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  return { busy, err, setErr, run };
}
const Err = ({ m }: { m: string }) => m ? <p role="alert" className="text-[12px] text-[#B91C1C]">{m}</p> : null;

export function AssignModal({ e, open, onClose, onDone, anyone }: { e: Escalation | null; open: boolean; onClose: () => void; onDone: Done; anyone: boolean }) {
  const people = usePeople(anyone ? '' : e?.assignedDept);
  const [who, setWho] = useState('');
  const s = useSubmit();
  useEffect(() => { if (open) { setWho(e?.assignedTo?.id ?? ''); s.setErr(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!e) return null;
  return (
    <Modal open={open} onClose={onClose} title={`Assign ${e.code}`}
      footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={!who || who === e.assignedTo?.id || s.busy} onClick={() => s.run(() => escApi.assign(e.id, who), () => onDone(undefined, 'Escalation assigned'))}>{s.busy && <Spinner />}Assign</button></>}>
      <div className="space-y-3">
        <p className="text-[12.5px] text-[#64748B]">Currently {e.assignedTo ? <b className="text-[#0F172A]">{e.assignedTo.name}</b> : 'unassigned'} · {e.assignedDept}</p>
        <Field label="Assign to" required>
          <select className={fieldCls} value={who} onChange={x => setWho(x.target.value)}>
            <option value="">Select employee</option>
            {people.map(p => <option key={p.id} value={p.id}>{label(p)}</option>)}
          </select>
        </Field>
        {!anyone && <p className="text-[11.5px] text-[#64748B]">You can assign within {e.assignedDept}. To move it to another team, use Transfer.</p>}
        <Err m={s.err} />
      </div>
    </Modal>
  );
}

export function TransferModal({ e, open, onClose, onDone }: { e: Escalation | null; open: boolean; onClose: () => void; onDone: Done }) {
  const [dept, setDept] = useState<Dept | ''>(''); const [emp, setEmp] = useState(''); const [reason, setReason] = useState(''); const [remarks, setRemarks] = useState('');
  const [prio, setPrio] = useState<Priority | ''>(''); const [fu, setFu] = useState(''); const [files, setFiles] = useState<string[]>([]);
  const people = usePeople(dept);
  const s = useSubmit();
  useEffect(() => { if (open) { setDept(''); setEmp(''); setReason(''); setRemarks(''); setPrio(''); setFu(''); setFiles([]); s.setErr(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!e) return null;
  const ok = dept && reason.trim().length >= 5 && dept !== e.assignedDept || (dept === e.assignedDept && emp && emp !== e.assignedTo?.id && reason.trim().length >= 5);
  return (
    <Modal open={open} onClose={onClose} title={`Transfer ${e.code}`} wide
      footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={!ok || s.busy}
        onClick={() => s.run(k => escApi.transfer(e.id, { toDept: dept as Dept, toEmployee: emp || null, reason: reason.trim(), remarks: remarks.trim() || undefined, priority: prio || undefined, nextFollowUpAt: fromLocal(fu), attachments: files, idempotencyKey: k }), () => onDone(undefined, `Transferred to ${dept}`))}>{s.busy && <Spinner />}Transfer</button></>}>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Current department"><input className={`${fieldCls} bg-[#F8FAFC]`} readOnly value={e.assignedDept} /></Field>
        <Field label="Current assignee"><input className={`${fieldCls} bg-[#F8FAFC]`} readOnly value={e.assignedTo?.name ?? 'Unassigned'} /></Field>
        <Field label="Transfer to department" required>
          <select className={fieldCls} value={dept} onChange={x => { setDept(x.target.value as Dept); setEmp(''); }}>
            <option value="">Select department</option>{DEPTS.map(d => <option key={d} value={d}>{d}{d === e.assignedDept ? ' (reassign within team)' : ''}</option>)}
          </select>
        </Field>
        <Field label="Assign to employee">
          <select className={fieldCls} value={emp} onChange={x => setEmp(x.target.value)} disabled={!dept}>
            <option value="">{dept ? `${dept} queue (unassigned)` : 'Pick a department first'}</option>{people.map(p => <option key={p.id} value={p.id}>{label(p)}</option>)}
          </select>
        </Field>
        <div className="sm:col-span-2"><Field label="Transfer reason" required error={reason && reason.trim().length < 5 ? 'Add a short reason (5+ characters)' : undefined}>
          <input className={fieldCls} value={reason} onChange={x => setReason(x.target.value)} placeholder="e.g. Needs label data check by Technical" maxLength={200} />
        </Field></div>
        <div className="sm:col-span-2"><Field label="Internal remarks"><textarea className={`${fieldCls} !h-20 py-2`} value={remarks} onChange={x => setRemarks(x.target.value)} maxLength={1000} /></Field></div>
        <Field label="Priority">
          <select className={fieldCls} value={prio} onChange={x => setPrio(x.target.value as Priority)}><option value="">Keep {PRIORITY_META[e.priority].label}</option>{PRIORITIES.map(p => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}</select>
        </Field>
        <Field label="Next follow-up"><input type="datetime-local" className={fieldCls} value={fu} min={istLocal(new Date())} onChange={x => setFu(x.target.value)} /></Field>
        <div className="sm:col-span-2"><Field label="Attachments"><input type="file" multiple className="block text-[12.5px] text-[#475569]" onChange={x => setFiles([...(x.target.files ?? [])].map(f => f.name))} /></Field></div>
        <p className="sm:col-span-2 text-[11.5px] text-[#64748B]">The escalation keeps its ID, history, attachments and SLA. The raiser, followers and the receiving team are notified.</p>
        <div className="sm:col-span-2"><Err m={s.err} /></div>
      </div>
    </Modal>
  );
}

export function FollowUpModal({ e, open, onClose, onDone }: { e: Escalation | null; open: boolean; onClose: () => void; onDone: Done }) {
  const [at, setAt] = useState(''); const [remarks, setRemarks] = useState(''); const s = useSubmit();
  useEffect(() => { if (open) { setAt(''); setRemarks(''); s.setErr(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!e) return null;
  const past = !!at && new Date(at).getTime() < Date.now();
  return (
    <Modal open={open} onClose={onClose} title={`Schedule follow-up · ${e.code}`}
      footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={!at || past || s.busy}
        onClick={() => s.run(k => escApi.update(e.id, { type: 'note', remarks: remarks.trim() || 'Follow-up scheduled.', nextFollowUpAt: fromLocal(at), idempotencyKey: k }), () => onDone(undefined, 'Follow-up scheduled'))}>{s.busy && <Spinner />}Schedule</button></>}>
      <div className="space-y-3">
        <Field label="Follow-up date & time" required error={past ? 'Pick a future time' : undefined}><input type="datetime-local" className={fieldCls} min={istLocal(new Date())} value={at} onChange={x => setAt(x.target.value)} /></Field>
        <Field label="Remarks"><input className={fieldCls} value={remarks} onChange={x => setRemarks(x.target.value)} placeholder="What to check" maxLength={300} /></Field>
        <Err m={s.err} />
      </div>
    </Modal>
  );
}

export function QuickUpdateModal({ e, open, onClose, onDone }: { e: Escalation | null; open: boolean; onClose: () => void; onDone: Done }) {
  const [text, setText] = useState(''); const [type, setType] = useState<'note' | 'seller' | 'courier' | 'technical'>('note'); const s = useSubmit();
  useEffect(() => { if (open) { setText(''); setType('note'); s.setErr(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!e) return null;
  return (
    <Modal open={open} onClose={onClose} title={`Add update · ${e.code}`}
      footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={text.trim().length < 3 || s.busy}
        onClick={() => s.run(k => escApi.update(e.id, { type, remarks: text.trim(), idempotencyKey: k }), () => onDone(undefined, 'Update posted'))}>{s.busy && <Spinner />}Post update</button></>}>
      <div className="space-y-3">
        <Field label="Update type">
          <select className={fieldCls} value={type} onChange={x => setType(x.target.value as typeof type)}>
            <option value="note">Internal update</option><option value="seller">Seller communication</option><option value="courier">Courier response</option><option value="technical">Technical investigation</option>
          </select>
        </Field>
        <Field label="Remarks" required><textarea autoFocus className={`${fieldCls} !h-24 py-2`} value={text} onChange={x => setText(x.target.value)} maxLength={2000} /></Field>
        <p className="text-[11.5px] text-[#64748B]">The raiser and everyone following this escalation are notified.</p>
        <Err m={s.err} />
      </div>
    </Modal>
  );
}

export function ReminderModal({ e, open, onClose, onDone }: { e: Escalation | null; open: boolean; onClose: () => void; onDone: Done }) {
  const [note, setNote] = useState(''); const s = useSubmit();
  useEffect(() => { if (open) { setNote(''); s.setErr(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!e) return null;
  return (
    <Modal open={open} onClose={onClose} title={`Send reminder · ${e.code}`}
      footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={s.busy} onClick={() => s.run(() => escApi.remind(e.id, note.trim() || undefined), () => onDone(undefined, 'Reminder sent'))}>{s.busy && <Spinner />}Send reminder</button></>}>
      <div className="space-y-3">
        <p className="text-[12.5px] text-[#475569]">Notifies <b className="text-[#0F172A]">{e.assignedTo?.name ?? `the ${e.assignedDept} queue`}</b>. One reminder per 30 minutes.</p>
        <Field label="Note (optional)"><input className={fieldCls} value={note} onChange={x => setNote(x.target.value)} placeholder="e.g. Seller is waiting for an update" maxLength={200} /></Field>
        <Err m={s.err} />
      </div>
    </Modal>
  );
}

export function ReopenRequestModal({ e, open, onClose, onDone }: { e: Escalation | null; open: boolean; onClose: () => void; onDone: Done }) {
  const [reason, setReason] = useState(''); const s = useSubmit();
  useEffect(() => { if (open) { setReason(''); s.setErr(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!e) return null;
  return (
    <Modal open={open} onClose={onClose} title={`Request reopening · ${e.code}`}
      footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={reason.trim().length < 5 || s.busy} onClick={() => s.run(() => escApi.requestReopen(e.id, reason.trim()), () => onDone(undefined, 'Reopen request sent'))}>{s.busy && <Spinner />}Send request</button></>}>
      <div className="space-y-3">
        <p className="text-[12.5px] text-[#475569]">{e.assignedDept} decides whether to reopen. The request is added to the history.</p>
        <Field label="Why should it be reopened?" required><textarea className={`${fieldCls} !h-20 py-2`} value={reason} onChange={x => setReason(x.target.value)} maxLength={500} /></Field>
        <Err m={s.err} />
      </div>
    </Modal>
  );
}

/** One place that owns the row-level modals: `open(kind, escalation)`. */
export type ModalKind = 'assign' | 'transfer' | 'follow_up' | 'update' | 'remind' | 'reopen_request';
export function useEscModals(onChanged: (msg: string) => void, anyone: boolean) {
  const [state, set] = useState<{ kind: ModalKind | null; e: Escalation | null }>({ kind: null, e: null });
  const close = () => set(s => ({ ...s, kind: null }));
  const done: Done = (_e, msg) => { close(); onChanged(msg ?? 'Saved'); };
  const p = (k: ModalKind) => ({ e: state.e, open: state.kind === k, onClose: close, onDone: done });
  return {
    open: (kind: ModalKind, e: Escalation) => set({ kind, e }),
    modals: (
      <>
        <AssignModal {...p('assign')} anyone={anyone} />
        <TransferModal {...p('transfer')} />
        <FollowUpModal {...p('follow_up')} />
        <QuickUpdateModal {...p('update')} />
        <ReminderModal {...p('remind')} />
        <ReopenRequestModal {...p('reopen_request')} />
      </>
    ),
  };
}
