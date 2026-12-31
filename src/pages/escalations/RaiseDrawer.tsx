import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Bell, BellOff, ChevronDown, ChevronUp, Clock, ExternalLink, Info, Layers, Search, ShieldAlert } from 'lucide-react';
import type { CreateInput, Dept, Escalation, Lookup, Priority, Shipment } from './types';
import { CATEGORIES, DEPTS, PRIORITIES, PRIORITY_META, catOf, checkDates, fmtDate, fmtDateTime, ago, isActive, suggestPriority, daysSince } from './config';
import { errMsg, escApi, newKey } from './escApi';
import { usePeople, useEscModals } from './actions';
import { CopyBtn, Drawer, Field, PriorityMark, SlaText, Spinner, StatusBadge, amFollowing, fieldCls, ghostBtn, istLocal, fromLocal, labelCls, primaryBtn, tnum, useEscAccess } from './ui';

/* Raise Escalation: find the shipment first, show what already exists for it, then (only if needed) the form. */

export function RaiseDrawer({ open, onClose, onBulk, initialQuery }: { open: boolean; onClose: () => void; onBulk?: () => void; initialQuery?: string }) {
  const nav = useNavigate();
  const acc = useEscAccess();
  const [q, setQ] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [res, setRes] = useState<Lookup | null>(null); const [ship, setShip] = useState<Shipment | null>(null);
  const [noAwb, setNoAwb] = useState(false); const [showForm, setShowForm] = useState(false); const [toast, setToast] = useState('');
  const reqId = useRef(0);
  const input = useRef<HTMLInputElement>(null);

  const reset = () => { setQ(''); setErr(''); setRes(null); setShip(null); setNoAwb(false); setShowForm(false); setToast(''); };
  useEffect(() => { if (open) { reset(); if (initialQuery) { setQ(initialQuery); void search(initialQuery); } setTimeout(() => input.current?.focus(), 120); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  async function search(v = q) {
    const term = v.trim(); if (!term) return;
    const id = ++reqId.current; setBusy(true); setErr(''); setRes(null); setShip(null); setShowForm(false);
    try {
      const r = await escApi.lookup(term);
      if (id !== reqId.current) return; // a newer search started
      setRes(r.data);
      if (r.data.shipments.length === 1) pickShipment(r.data.shipments[0], r.data);
    } catch (e) { if (id === reqId.current) setErr(errMsg(e)); } finally { if (id === reqId.current) setBusy(false); }
  }
  function pickShipment(s: Shipment, r = res) {
    setShip(s);
    const active = (r?.existing ?? []).filter(e => e.awb === s.awb && isActive(e.status));
    setShowForm(active.length === 0);
  }
  const existing = useMemo(() => (res?.existing ?? []).filter(e => !ship || e.awb === ship.awb), [res, ship]);
  const active = existing.filter(e => isActive(e.status));
  const refresh = (msg: string) => { setToast(msg); if (ship) void search(ship.awb); };
  const modals = useEscModals(refresh, acc.canAssignAnyone);

  return (
    <Drawer open={open} onClose={onClose} title="Raise Escalation">
      <div className="space-y-4 -mt-1">
        {!noAwb && (
          <div>
            <form onSubmit={e => { e.preventDefault(); void search(); }} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input ref={input} value={q} onChange={e => setQ(e.target.value)} placeholder="Enter AWB number or Quickpost order ID" aria-label="AWB number or order ID"
                  className={`${fieldCls} !pl-10 !rounded-full`} style={tnum} />
              </div>
              <button type="submit" className={primaryBtn} disabled={!q.trim() || busy}>{busy ? <Spinner /> : null}Search</button>
            </form>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
              {acc.canBulk && onBulk && <button type="button" onClick={onBulk} className="inline-flex items-center gap-1 font-semibold text-[#00A86B] hover:underline"><Layers className="w-3.5 h-3.5" />Bulk AWB escalation</button>}
              <button type="button" onClick={() => { setNoAwb(true); setShowForm(true); setRes(null); setShip(null); }} className="text-[#475569] hover:text-[#0F172A]">No AWB? Raise a technical or account issue</button>
            </div>
          </div>
        )}
        {noAwb && <button type="button" onClick={() => { setNoAwb(false); setShowForm(false); }} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#475569] hover:text-[#0F172A]"><ArrowLeft className="w-3.5 h-3.5" />Back to AWB search</button>}

        {toast && <p className="text-[12.5px] text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg px-3 py-2">{toast}</p>}
        {err && <div role="alert" className="flex gap-2 text-[12.5px] text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3 py-2.5"><AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />{err}</div>}
        {busy && <div className="space-y-2">{[0, 1, 2].map(i => <div key={i} className="h-14 rounded-xl bg-[#F1F5F9] animate-pulse" />)}</div>}

        {res && res.shipments.length > 1 && (
          <div>
            <p className={labelCls}>This order has {res.shipments.length} shipments — select one</p>
            <div className="rounded-xl border border-[#E2E8F0] divide-y divide-[#EEF2F6]">
              {res.shipments.map(s => {
                const n = res.existing.filter(e => e.awb === s.awb && isActive(e.status)).length;
                return (
                  <button key={s.awb} type="button" onClick={() => pickShipment(s)} className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-[#F8FAFC] ${ship?.awb === s.awb ? 'bg-[#F0FDF4]' : ''}`}>
                    <span><span className="block text-[13px] font-semibold text-[#0F172A]" style={tnum}>{s.awb}</span><span className="text-[11.5px] text-[#64748B]">{s.courier} · {s.statusLabel}</span></span>
                    {n > 0 && <span className="text-[11px] font-semibold text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-md px-1.5 h-5 inline-flex items-center">{n} active</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {ship && <ShipmentCard s={ship} />}
        {ship && existing.length > 0 && (
          <ExistingPanel list={existing} onOpen={id => { onClose(); nav(`/admin/escalations/${id}`); }} onAction={(k, e) => modals.open(k, e)}
            onFollow={async e => { try { await escApi.follow(e.id, !amFollowing(e)); refresh(amFollowing(e) ? 'Stopped following' : 'You will be notified of every update'); } catch (x) { setErr(errMsg(x)); } }}
            onReopen={e => { onClose(); nav(`/admin/escalations/${e.id}?status=reopened`); }} canReopen={acc.canReopen}
            onRaiseOther={() => setShowForm(true)} formShown={showForm} />
        )}

        {(showForm && (ship || noAwb)) && (
          <RaiseForm ship={ship} noAwb={noAwb} existing={existing} onCreated={e => { onClose(); nav(`/admin/escalations/${e.id}`, { state: { toast: `${e.code} raised` } }); }}
            onDuplicate={id => { onClose(); nav(`/admin/escalations/${id}`); }} onCancel={onClose} />
        )}
        {ship && !showForm && active.length > 0 && <p className="text-[12px] text-[#64748B]">An active escalation already covers this shipment. Add an update or follow it instead of raising a new one.</p>}
      </div>
      {modals.modals}
    </Drawer>
  );
}

/* ---------- shipment summary ---------- */
function KV({ k, v, copy }: { k: string; v: ReactNode; copy?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] text-[#64748B]">{k}</div>
      <div className="flex items-center gap-1 text-[12.5px] font-semibold text-[#0F172A] min-w-0"><span className="truncate" style={tnum}>{v ?? '—'}</span>{copy && <CopyBtn text={copy} />}</div>
    </div>
  );
}
export function ShipmentCard({ s }: { s: Shipment }) {
  const [more, setMore] = useState(false);
  const age = daysSince(s.createdAt);
  return (
    <div className="rounded-xl border border-[#E2E8F0]">
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-[#EEF2F6]">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-[#0F172A] flex items-center gap-1" style={tnum}>{s.awb}<CopyBtn text={s.awb} label="Copy AWB" /></div>
          <div className="text-[11.5px] text-[#64748B]">{s.courier} · {s.orderId}</div>
        </div>
        <span className="text-[11.5px] font-semibold text-[#334155] bg-[#F1F5F9] rounded-md px-2 h-[22px] inline-flex items-center whitespace-nowrap">{s.statusLabel}</span>
      </div>
      <div className="p-3.5 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
        <KV k="Seller" v={s.businessName} />
        <KV k="Payment" v={`${s.paymentMode}${s.orderValue != null ? ` · ₹${s.orderValue.toLocaleString('en-IN')}` : ''}`} />
        <KV k="Last tracking" v={s.lastTrackingAt ? ago(s.lastTrackingAt) : 'Not available'} />
        <KV k="EPD" v={fmtDate(s.epd)} />
        <KV k="EDD" v={fmtDate(s.edd)} />
        <KV k="Route" v={s.pickupCity && s.destinationCity ? `${s.pickupCity} → ${s.destinationCity}` : '—'} />
      </div>
      {more && (
        <div className="px-3.5 pb-3.5 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 border-t border-[#EEF2F6] pt-3">
          <KV k="Shipment type" v={s.shipmentType} />
          <KV k="Created" v={fmtDate(s.createdAt)} />
          <KV k="Shipment age" v={`${age} day${age === 1 ? '' : 's'}`} />
          <KV k="Picked up" v={fmtDateTime(s.pickedAt)} />
          <KV k="Attempts" v={s.attempts} />
          <KV k="Last attempt" v={fmtDateTime(s.lastAttemptAt)} />
          <KV k="Last location" v={s.lastLocation ?? 'Not available'} />
          <KV k="Seller ID" v={s.sellerId} copy={s.sellerId} />
          <KV k="Seller name" v={s.sellerName} />
          <KV k="Sales executive" v={s.salesExec ?? '—'} />
          <KV k="KAM" v={s.kam ?? '—'} />
          <KV k="Days overdue" v={s.edd && daysSince(s.edd) > 0 && s.status !== 'delivered' ? daysSince(s.edd) : '—'} />
        </div>
      )}
      <div className="px-3.5 py-2 border-t border-[#EEF2F6] flex items-center justify-between">
        <button type="button" onClick={() => setMore(m => !m)} className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#475569] hover:text-[#0F172A]">{more ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}{more ? 'View less' : 'View more'}</button>
        <Link to={`/admin/tracking?awb=${encodeURIComponent(s.awb)}`} target="_blank" className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#00A86B] hover:underline">Tracking timeline<ExternalLink className="w-3 h-3" /></Link>
      </div>
    </div>
  );
}

/* ---------- existing escalations for the AWB ---------- */
function ExistingPanel({ list, onOpen, onAction, onFollow, onReopen, canReopen, onRaiseOther, formShown }: {
  list: Escalation[]; onOpen: (id: string) => void; onAction: (k: 'update' | 'remind' | 'reopen_request', e: Escalation) => void; onFollow: (e: Escalation) => void;
  onReopen: (e: Escalation) => void; canReopen: (e: Escalation) => boolean; onRaiseOther: () => void; formShown: boolean;
}) {
  const active = list.filter(e => isActive(e.status)); const past = list.filter(e => !isActive(e.status));
  return (
    <div className="space-y-3">
      {active.length > 0 && (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB]/60">
          <div className="px-3.5 py-2.5 flex items-center gap-2 border-b border-[#FDE68A]">
            <ShieldAlert className="w-4 h-4 text-[#B45309]" />
            <p className="text-[13px] font-semibold text-[#78350F]">{active.length === 1 ? 'An active escalation already exists for this AWB.' : `${active.length} active escalations exist for this AWB.`}</p>
          </div>
          <div className="divide-y divide-[#FDE68A]/70">
            {active.map(e => <ActiveRow key={e.id} e={e} onOpen={onOpen} onAction={onAction} onFollow={onFollow} />)}
          </div>
          {!formShown && <div className="px-3.5 py-2.5 border-t border-[#FDE68A]"><button type="button" onClick={onRaiseOther} className="text-[12.5px] font-semibold text-[#00A86B] hover:underline">Raise a different issue for this AWB</button></div>}
        </div>
      )}
      {past.length > 0 && (
        <div className="rounded-xl border border-[#E2E8F0]">
          <p className="px-3.5 py-2 text-[12px] font-semibold text-[#475569] border-b border-[#EEF2F6]">Previous escalations ({past.length})</p>
          <div className="divide-y divide-[#EEF2F6]">
            {past.map(e => (
              <div key={e.id} className="px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button type="button" onClick={() => onOpen(e.id)} className="text-[12.5px] font-semibold text-[#0F172A] hover:text-[#00A86B]">{e.code} · {catOf(e.category).label}</button>
                  <StatusBadge s={e.status} />
                </div>
                {e.resolution && <p className="mt-1 text-[12px] text-[#475569]"><span className="font-semibold">{e.resolution.category}:</span> {e.resolution.summary}</p>}
                <div className="mt-1.5 flex flex-wrap gap-x-3 text-[12px]">
                  <button type="button" onClick={() => onOpen(e.id)} className="font-semibold text-[#475569] hover:text-[#0F172A]">View resolution</button>
                  {e.status !== 'cancelled' && (canReopen(e)
                    ? <button type="button" onClick={() => onReopen(e)} className="font-semibold text-[#C2410C] hover:underline">Reopen</button>
                    : <button type="button" onClick={() => onAction('reopen_request', e)} className="font-semibold text-[#C2410C] hover:underline">Request reopening</button>)}
                  {!formShown && !active.length && <button type="button" onClick={onRaiseOther} className="font-semibold text-[#00A86B] hover:underline">Raise new occurrence</button>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
const Row = ({ k, v }: { k: string; v: ReactNode }) => <div className="flex justify-between gap-3 text-[12px]"><span className="text-[#64748B] shrink-0">{k}</span><span className="text-[#0F172A] font-medium text-right min-w-0">{v}</span></div>;
function ActiveRow({ e, onOpen, onAction, onFollow }: { e: Escalation; onOpen: (id: string) => void; onAction: (k: 'update' | 'remind', e: Escalation) => void; onFollow: (e: Escalation) => void }) {
  const following = amFollowing(e);
  return (
    <div className="px-3.5 py-3 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <button type="button" onClick={() => onOpen(e.id)} className="text-[13px] font-semibold text-[#0F172A] hover:text-[#00A86B]">{e.code}</button>
          <div className="text-[12px] text-[#475569]">{catOf(e.category).label} · {e.subcategory}</div>
        </div>
        <div className="flex items-center gap-2 shrink-0"><PriorityMark p={e.priority} /><StatusBadge s={e.status} /></div>
      </div>
      <div className="grid gap-1">
        <Row k="Raised by" v={`${e.raisedBy.name} · ${e.raisedBy.dept} · ${fmtDateTime(e.createdAt)}`} />
        <Row k="Assigned" v={`${e.assignedTo?.name ?? 'Unassigned'} · ${e.assignedDept}`} />
        <Row k="Next follow-up" v={fmtDateTime(e.nextFollowUpAt)} />
        <Row k="SLA" v={<SlaText e={e} compact />} />
      </div>
      {e.latest && (
        <div className="rounded-lg bg-white border border-[#FDE68A]/70 px-3 py-2">
          <div className="text-[11px] text-[#64748B]">Latest update · {e.latest.by} · {ago(e.latest.at)}</div>
          <p className="text-[12.5px] text-[#0F172A] mt-0.5">{e.latest.text}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-1.5 pt-0.5">
        <button type="button" className={`${primaryBtn} !h-8 !px-3 !text-[12px]`} onClick={() => onOpen(e.id)}>View escalation</button>
        <button type="button" className={`${ghostBtn} !h-8 !px-3 !text-[12px]`} onClick={() => onAction('update', e)}>Add update</button>
        <button type="button" className={`${ghostBtn} !h-8 !px-3 !text-[12px]`} onClick={() => onFollow(e)}>{following ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}{following ? 'Following' : 'Follow'}</button>
        <button type="button" className={`${ghostBtn} !h-8 !px-3 !text-[12px]`} onClick={() => onAction('remind', e)}><Clock className="w-3.5 h-3.5" />Send reminder</button>
        <button type="button" className={`${ghostBtn} !h-8 !px-3 !text-[12px]`} onClick={() => onAction('update', e)}>Add evidence</button>
      </div>
    </div>
  );
}

/* ---------- the form ---------- */
function RaiseForm({ ship, noAwb, existing, onCreated, onDuplicate, onCancel }: {
  ship: Shipment | null; noAwb: boolean; existing: Escalation[]; onCreated: (e: Escalation) => void; onDuplicate: (id: string) => void; onCancel: () => void;
}) {
  const blocked = new Set(existing.filter(e => isActive(e.status)).map(e => e.category));
  const cats = CATEGORIES.filter(c => noAwb ? c.noAwb : (ship?.status === 'delivered' ? c.afterDelivery : true));
  const [category, setCategory] = useState(''); const [sub, setSub] = useState('');
  const [priority, setPriority] = useState<Priority>('medium'); const [prioTouched, setPrioTouched] = useState(false);
  const [subject, setSubject] = useState(''); const [subjectTouched, setSubjectTouched] = useState(false);
  const [description, setDescription] = useState(''); const [sellerRemarks, setSellerRemarks] = useState(''); const [files, setFiles] = useState<string[]>([]);
  const [dept, setDept] = useState<Dept>('Operations'); const [deptTouched, setDeptTouched] = useState(false); const [emp, setEmp] = useState('');
  const [eta, setEta] = useState(''); const [fu, setFu] = useState(''); const [followers, setFollowers] = useState<string[]>([]);
  const [internal, setInternal] = useState(''); const [avail, setAvail] = useState(''); const [requested, setRequested] = useState(''); const [courierRemarks, setCourierRemarks] = useState('');
  const [reference, setReference] = useState('');
  const [confirmWarn, setConfirmWarn] = useState(false); const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [dupId, setDupId] = useState<string | null>(null);
  const key = useRef(newKey());
  const people = usePeople(dept); const everyone = usePeople('');
  const cat = category ? catOf(category) : null;
  const verdict = ship ? checkDates(ship, category || null) : null;
  const sugg = useMemo(() => category ? suggestPriority(ship, category, { previousUnresolved: existing.some(e => isActive(e.status)) }) : null, [category, ship, existing]);

  useEffect(() => { if (sugg && !prioTouched) setPriority(sugg.p); }, [sugg, prioTouched]);
  useEffect(() => { if (cat && !deptTouched) setDept(cat.dept); setEmp(''); }, [category]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!subjectTouched) setSubject(sub ? `${sub}${ship ? ` — ${ship.awb}` : reference ? ` — ${reference}` : ''}` : ''); }, [sub, ship, reference, subjectTouched]);

  const errors = {
    category: !category ? 'Select a category' : blocked.has(category) ? 'An active escalation for this issue already exists' : '',
    sub: !sub ? 'Select a subcategory' : '',
    subject: subject.trim().length < 5 ? 'Subject is too short' : '',
    description: description.trim().length < 10 ? 'Describe the complaint (10+ characters)' : '',
    reference: noAwb && !reference.trim() ? 'Enter a Seller ID, order ID or reference' : '',
    fu: fu && new Date(fu).getTime() < Date.now() ? 'Pick a future time' : '',
    eta: eta && new Date(eta).getTime() < Date.now() - 86400000 ? 'Pick a future date' : '',
  };
  const valid = Object.values(errors).every(x => !x);
  const needsConfirm = verdict?.kind === 'within';

  async function submit() {
    setTried(true); if (!valid || busy) return;
    if (needsConfirm && !confirmWarn) { setConfirmWarn(true); return; }
    setBusy(true); setErr(''); setDupId(null);
    const body: CreateInput = {
      awb: ship?.awb ?? null, orderId: ship?.orderId ?? null, reference: noAwb ? reference.trim() : null, category, subcategory: sub, priority, subject: subject.trim(),
      description: description.trim(), sellerRemarks: sellerRemarks.trim() || undefined, courierRemarks: courierRemarks.trim() || undefined, requestedAction: requested || undefined,
      customerAvailability: avail.trim() || undefined, internalRemarks: internal.trim() || undefined, assignedDept: dept, assignedTo: emp || null,
      expectedResolutionAt: eta ? new Date(eta).toISOString() : null, nextFollowUpAt: fromLocal(fu), followers, attachments: files,
      acknowledgedWarning: needsConfirm ? verdict!.text : verdict?.kind === 'unavailable' ? verdict.text : null, idempotencyKey: key.current,
    };
    try { const r = await escApi.create(body); onCreated(r.data); }
    catch (e) {
      const d = (e as { response?: { status?: number; data?: { escalationId?: string } } }).response;
      if (d?.status === 409 && d.data?.escalationId) setDupId(d.data.escalationId);
      setErr(errMsg(e));
    } finally { setBusy(false); }
  }
  const E = (k: keyof typeof errors) => (tried ? errors[k] || undefined : undefined);

  return (
    <div className="space-y-4">
      {verdict && verdict.kind !== 'none' && <VerdictBanner v={verdict} />}

      <section className="space-y-3">
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[#64748B]">Issue details</h3>
        {noAwb && <Field label="Seller ID / Order ID / reference" required error={E('reference')}><input className={fieldCls} value={reference} onChange={e => setReference(e.target.value)} placeholder="e.g. QP10231 or QP-ORD-48210" /></Field>}
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Issue category" required error={E('category')}>
            <select className={fieldCls} value={category} onChange={e => { setCategory(e.target.value); setSub(''); }}>
              <option value="">Select category</option>
              {cats.map(c => <option key={c.key} value={c.key} disabled={blocked.has(c.key)}>{c.label}{blocked.has(c.key) ? ' — active escalation exists' : ''}</option>)}
            </select>
          </Field>
          <Field label="Subcategory" required error={E('sub')}>
            <select className={fieldCls} value={sub} onChange={e => setSub(e.target.value)} disabled={!cat}>
              <option value="">{cat ? 'Select subcategory' : 'Pick a category first'}</option>{cat?.subs.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
        </div>
        <div>
          <span className={labelCls}>Priority <span className="text-[#B91C1C]">*</span></span>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Priority">
            {PRIORITIES.map(p => (
              <button key={p} type="button" role="radio" aria-checked={priority === p} onClick={() => { setPriority(p); setPrioTouched(true); }}
                className={`h-8 px-3 rounded-full border text-[12px] font-semibold inline-flex items-center gap-1.5 ${priority === p ? 'border-[#0F172A] bg-[#0F172A] text-white' : 'border-[#E2E8F0] text-[#475569] hover:border-[#CBD5E1]'}`}>
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: PRIORITY_META[p].dot }} />{PRIORITY_META[p].label}
              </button>
            ))}
          </div>
          {sugg && <p className="mt-1 text-[11.5px] text-[#64748B]">Suggested: <b className="text-[#334155]">{PRIORITY_META[sugg.p].label}</b> · {sugg.why}{prioTouched && priority !== sugg.p ? ' (changed by you)' : ''}</p>}
        </div>
        <Field label="Subject" required error={E('subject')}><input className={fieldCls} value={subject} onChange={e => { setSubject(e.target.value); setSubjectTouched(true); }} maxLength={160} /></Field>
        <Field label="Complaint description" required error={E('description')}><textarea className={`${fieldCls} !h-24 py-2`} value={description} onChange={e => setDescription(e.target.value)} maxLength={3000} placeholder="What did the seller report? What has been checked so far?" /></Field>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Seller remarks"><input className={fieldCls} value={sellerRemarks} onChange={e => setSellerRemarks(e.target.value)} maxLength={500} /></Field>
          <Field label="Attachments"><input type="file" multiple accept="image/*,.pdf" className="block w-full text-[12px] text-[#475569] pt-2" onChange={e => setFiles([...(e.target.files ?? [])].map(f => f.name))} /></Field>
        </div>
      </section>

      <section className="space-y-3 pt-1">
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[#64748B]">Assignment</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Department" required>
            <select className={fieldCls} value={dept} onChange={e => { setDept(e.target.value as Dept); setDeptTouched(true); setEmp(''); }}>
              {DEPTS.map(d => <option key={d} value={d}>{d}{cat?.dept === d ? ' (suggested)' : ''}</option>)}
            </select>
          </Field>
          <Field label="Employee (optional)">
            <select className={fieldCls} value={emp} onChange={e => setEmp(e.target.value)}>
              <option value="">{dept} queue</option>{people.map(p => <option key={p.id} value={p.id}>{p.id === 'me' ? `${p.name} (you)` : p.name}</option>)}
            </select>
          </Field>
          <Field label="Expected resolution" error={E('eta')}><input type="date" className={fieldCls} value={eta} min={new Date().toISOString().slice(0, 10)} onChange={e => setEta(e.target.value)} /></Field>
          <Field label="Next follow-up" error={E('fu')}><input type="datetime-local" className={fieldCls} value={fu} min={istLocal(new Date())} onChange={e => setFu(e.target.value)} /></Field>
        </div>
        <div>
          <span className={labelCls}>Followers</span>
          <div className="flex flex-wrap gap-1.5">
            {followers.map(id => { const p = everyone.find(x => x.id === id); return p ? <span key={id} className="h-7 pl-2.5 pr-1 rounded-full bg-[#F1F5F9] text-[12px] text-[#334155] inline-flex items-center gap-1">{p.name}<button type="button" aria-label={`Remove ${p.name}`} onClick={() => setFollowers(f => f.filter(x => x !== id))} className="w-5 h-5 rounded-full hover:bg-white text-[#64748B]">×</button></span> : null; })}
            <select aria-label="Add follower" value="" onChange={e => e.target.value && setFollowers(f => [...new Set([...f, e.target.value])])} className="h-7 px-2 rounded-full border border-dashed border-[#CBD5E1] text-[12px] text-[#475569] bg-white">
              <option value="">+ Add follower</option>{everyone.filter(p => p.id !== 'me' && !followers.includes(p.id)).map(p => <option key={p.id} value={p.id}>{p.name} · {p.dept}</option>)}
            </select>
          </div>
          <p className="mt-1 text-[11.5px] text-[#64748B]">You are subscribed automatically as the person raising it.</p>
        </div>
      </section>

      {cat && (
        <section className="space-y-3 pt-1">
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[#64748B]">Additional information</h3>
          {cat.courier && (
            <>
              <Field label="Requested action">
                <select className={fieldCls} value={requested} onChange={e => setRequested(e.target.value)}>
                  <option value="">Select</option>{['Expedite pickup', 'Reattempt delivery', 'Update tracking', 'Share POD', 'Hold at hub', 'Return to origin', 'Investigate & confirm status'].map(x => <option key={x}>{x}</option>)}
                </select>
              </Field>
              <Field label="Remarks for the courier"><textarea className={`${fieldCls} !h-16 py-2`} value={courierRemarks} onChange={e => setCourierRemarks(e.target.value)} maxLength={500} placeholder="Shared in courier reports. Do not add internal notes or seller details." /></Field>
            </>
          )}
          {['delivery', 'ndr', 'pickup'].includes(cat.key) && <Field label="Customer availability"><input className={fieldCls} value={avail} onChange={e => setAvail(e.target.value)} placeholder="e.g. Available after 4 PM, alternate number shared" maxLength={200} /></Field>}
          <Field label="Internal remarks"><textarea className={`${fieldCls} !h-16 py-2`} value={internal} onChange={e => setInternal(e.target.value)} maxLength={1000} placeholder="Visible to Quickpost teams only" /></Field>
        </section>
      )}

      {confirmWarn && needsConfirm && (
        <div role="alertdialog" className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-3">
          <p className="text-[12.5px] text-[#78350F]">{verdict!.text}</p>
          <div className="mt-2 flex gap-2">
            <button type="button" className={`${ghostBtn} !h-8`} onClick={() => setConfirmWarn(false)}>Cancel</button>
            <button type="button" className={`${primaryBtn} !h-8`} onClick={submit} disabled={busy}>{busy && <Spinner />}{catOf(category).check === 'epd' ? 'Continue anyway' : 'Raise anyway'}</button>
          </div>
        </div>
      )}
      {err && <div role="alert" className="text-[12.5px] text-[#B91C1C]">{err}{dupId && <> <button type="button" className="font-semibold underline" onClick={() => onDuplicate(dupId)}>Open it</button></>}</div>}

      <div className="sticky bottom-0 -mx-5 px-5 py-3 bg-white border-t border-[#EEF2F6] flex justify-end gap-2">
        <button type="button" className={ghostBtn} onClick={onCancel}>Cancel</button>
        <button type="button" className={primaryBtn} onClick={submit} disabled={busy || (tried && !valid) || (confirmWarn && needsConfirm)}>{busy && <Spinner />}{emp ? 'Raise & Assign' : 'Raise Escalation'}</button>
      </div>
    </div>
  );
}

export function VerdictBanner({ v }: { v: ReturnType<typeof checkDates> }) {
  if (v.kind === 'overdue') return <div className="flex items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#B91C1C]"><AlertTriangle className="w-4 h-4" />{v.text}</div>;
  if (v.kind === 'within') return <div className="flex gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-[12.5px] text-[#78350F]"><Clock className="w-4 h-4 mt-0.5 shrink-0 text-[#B45309]" />{v.text}</div>;
  if (v.kind === 'delivered') return <div className="flex gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-[12.5px] text-[#065F46]"><Info className="w-4 h-4 mt-0.5 shrink-0" />{v.text} Only post-delivery issues are listed.</div>;
  return <div className="flex gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-[12.5px] text-[#475569]"><Info className="w-4 h-4 mt-0.5 shrink-0" />{v.text}</div>;
}
