import { apiClient } from '../../services/apiClient';
import type {
  Activity, BulkAction, BulkResult, BulkRow, CreateInput, DailyScope, Dept, EscStatus, Escalation, ExportKind, ListParams, ListResult, ListTab, Lookup, Notice,
  Person, Priority, TransferInput, UpdateInput,
} from './types';
import {
  IN_PROGRESS, SLA, STATUS_META, TERMINAL, TRANSITIONS, WAITING, catOf, checkDates, daysSince, followUpDue, isActive, issueKey, normAwb, slaBreached, ymdIst,
} from './config';
import { COURIER_HEADER, INTERNAL_HEADER, courierRow, internalRow, safeName, saveBlob, toCsv, today } from './csv';

/* Typed service for the centralized escalation module (Operations, Sales, KAM, Technical share it).
   Every /escalations endpoint is PROPOSED — see ESCALATION_API_REQUIREMENTS.md. Until the backend serves them, calls
   fall back to the development-only sample store (escMock.ts) — ONLY on the dev server or with VITE_ESC_MOCK=1.
   Production builds never show sample data: the page shows the real error. Results carry `sample`. */

export interface Res<T> { data: T; sample: boolean }
const MOCK_ALLOWED = import.meta.env.DEV || import.meta.env.VITE_ESC_MOCK === '1';
type M = typeof import('./escMock');
let mod: Promise<M> | null = null;
const mock = () => (mod ??= import('./escMock'));
let me: Person = { id: 'me', name: 'You', dept: 'Operations' };

function notLive(err: unknown) {
  const e = err as { response?: { status?: number; headers?: Record<string, string> } };
  const st = e?.response?.status;
  // None of the /escalations endpoints exist on the backend yet: in dummy mode any server error falls back to the
  // sample store (a 4xx/5xx from a route that isn't there must not block testing). Validation errors from the sample
  // store itself are thrown inside the fallback and still reach the form.
  if (MOCK_ALLOWED) return true;
  return !e?.response || st === 404 || st === 501 || String(e.response.headers?.['content-type'] || '').includes('text/html');
}
async function call<T>(live: () => Promise<{ data: unknown }>, fallback: (m: M) => T | Promise<T>): Promise<Res<T>> {
  try {
    const r = await live(); const body = r.data as { data?: T } | T;
    if (typeof body === 'string' && body.trimStart().startsWith('<')) throw Object.assign(new Error('HTML'), { response: { status: 404 } });
    return { data: ((body as { data?: T })?.data ?? body) as T, sample: false };
  } catch (err) {
    if (MOCK_ALLOWED && notLive(err)) { const m = await mock(); Object.assign(m.db.me, me); return { data: await fallback(m), sample: true }; }
    throw err;
  }
}
export const errMsg = (e: unknown) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message || (e as Error)?.message || 'Something went wrong';
export const newKey = () => (crypto?.randomUUID?.() ?? `k${Date.now()}${Math.random()}`);
const fail = (message: string, status = 422, extra?: object) => Object.assign(new Error(message), { response: { status, data: { message, ...extra } } });
const now = () => new Date().toISOString();
const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

/* ---------- sample-store helpers ---------- */
function act(m: M, e: Escalation, a: Omit<Activity, 'id' | 'escId' | 'at' | 'by'> & { by?: Activity['by'] }) {
  const row: Activity = { id: uid('ac'), escId: e.id, at: now(), by: a.by === undefined ? m.db.me : a.by, ...a } as Activity;
  m.db.activity.push(row);
  if (row.type !== 'warning' && row.type !== 'follow') { e.latest = { text: row.text, at: row.at, by: row.by?.name ?? 'System' }; e.updatedAt = row.at; }
  return row;
}
/** Original raiser + followers + assignee hear about it — never the person who did it. */
function notify(m: M, e: Escalation, text: string, also: string[] = []) {
  const to = new Set([e.raisedBy.id, ...e.followers, ...(e.assignedTo ? [e.assignedTo.id] : []), ...also]);
  to.delete(m.db.me.id);
  // the sample store has one signed-in person: only notices meant for "me" are kept
  if (to.has('me')) m.db.notices.unshift({ id: uid('n'), escId: e.id, code: e.code, awb: e.awb, text, at: now(), read: false });
}
function idem<T>(m: M, key: string | undefined, run: () => T): T {
  if (key && m.db.idem.has(key)) return m.db.idem.get(key) as T;
  const r = run(); if (key) m.db.idem.set(key, r); return r;
}
const byId = (m: M, id: string) => { const e = m.db.escalations.find(x => x.id === id || x.code === id); if (!e) throw fail('Escalation not found', 404); return e; };

const TAB_TEST: Record<ListTab, (e: Escalation, meId: string) => boolean> = {
  open: e => isActive(e.status),
  mine: (e, id) => e.raisedBy.id === id,
  assigned: (e, id) => e.assignedTo?.id === id && isActive(e.status),
  following: (e, id) => e.followers.includes(id) && e.raisedBy.id !== id,
  in_progress: e => IN_PROGRESS.includes(e.status),
  awaiting: e => WAITING.includes(e.status),
  overdue: e => slaBreached(e) || followUpDue(e),
  resolved: e => e.status === 'resolved' || e.status === 'closed',
  all: () => true,
};
const SORTS: Record<string, (e: Escalation) => string | number> = {
  createdAt: e => e.createdAt, updatedAt: e => e.updatedAt, priority: e => ['critical', 'high', 'medium', 'low'].indexOf(e.priority),
  sla: e => e.resolvedAt ? 9e15 : new Date(e.resolutionDueAt).getTime(), awb: e => e.awb ?? '', status: e => STATUS_META[e.status].label,
};
function filterRows(m: M, p: Partial<ListParams>, ignoreTab = false) {
  const q = (p.q || '').trim().toUpperCase();
  const exact = !!q && m.db.escalations.some(e => [e.awb, e.orderId, e.code].some(v => (v || '').toUpperCase() === q));
  const inRange = (e: Escalation) => exact || ((!p.from || ymdIst(e.createdAt) >= p.from) && (!p.to || ymdIst(e.createdAt) <= p.to));
  const has = (v: string | null | undefined, n?: string) => !n || (v || '').toLowerCase().includes(n.toLowerCase());
  const hoursSince = (iso: string) => (Date.now() - new Date(iso).getTime()) / 3600000;
  const rows = m.db.escalations.filter(e => {
    if (!ignoreTab && p.tab && !TAB_TEST[p.tab](e, m.db.me.id)) return false;
    if (q && ![e.awb, e.orderId, e.code, e.reference].some(v => (v || '').toUpperCase().includes(q))) return false;
    if (!inRange(e)) return false;
    if (p.courier && e.courier !== p.courier) return false;
    if (p.priority && e.priority !== p.priority) return false;
    if (p.dept && e.assignedDept !== p.dept) return false;
    if (p.category && e.category !== p.category) return false;
    if (p.subcategory && e.subcategory !== p.subcategory) return false;
    if (p.status && e.status !== p.status) return false;
    if (p.shipStatus && e.shipment?.status !== p.shipStatus) return false;
    if (p.paymentMode && e.shipment?.paymentMode !== p.paymentMode) return false;
    if (!has(e.sellerId, p.sellerId) || !has(e.sellerName, p.sellerName) || !has(e.raisedBy.name, p.raisedBy)) return false;
    if (p.assignee && !(p.assignee === 'unassigned' ? !e.assignedTo : has(e.assignedTo?.name, p.assignee))) return false;
    if (p.eddBreached === '1' && !(e.shipment?.edd && daysSince(e.shipment.edd) > 0 && e.shipment.status !== 'delivered')) return false;
    if (p.epdBreached === '1' && !(e.shipment?.epd && daysSince(e.shipment.epd) > 0 && e.shipment.status === 'pickup_pending')) return false;
    if (p.slaBreached === '1' && !slaBreached(e)) return false;
    if (p.followUpDue === '1' && !followUpDue(e)) return false;
    if (p.noUpdates && isActive(e.status) && hoursSince(e.updatedAt) < Number(p.noUpdates)) return false;
    if (p.noUpdates && !isActive(e.status)) return false;
    if (p.updatedWithin && hoursSince(e.updatedAt) > Number(p.updatedWithin)) return false;
    if (p.age) { const h = hoursSince(e.createdAt); const [lo, hi] = p.age.split('-').map(Number); if (h < lo || (hi && h >= hi)) return false; }
    return true;
  });
  const bypassed = exact && !!(p.from || p.to) && rows.some(e => (p.from && ymdIst(e.createdAt) < p.from) || (p.to && ymdIst(e.createdAt) > p.to));
  return { rows, bypassed };
}
function sorted(rows: Escalation[], sort = 'createdAt', dir: 'asc' | 'desc' = 'desc') {
  const f = SORTS[sort] ?? SORTS.createdAt; const k = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => (f(a) > f(b) ? k : f(a) < f(b) ? -k : 0));
}
function applyStatus(m: M, e: Escalation, to: EscStatus) {
  if (!TRANSITIONS[e.status].includes(to)) throw fail(`Cannot move from ${STATUS_META[e.status].label} to ${STATUS_META[to].label}`);
  const from = e.status; e.status = to;
  if (to === 'acknowledged' || (!e.acknowledgedAt && IN_PROGRESS.includes(to))) e.acknowledgedAt ??= now();
  if (to === 'resolved') e.resolvedAt = now();
  if (to === 'closed') e.closedAt = now();
  if (to === 'reopened') { e.reopenCount++; e.resolvedAt = null; e.closedAt = null; e.resolution = null; }
  if (TERMINAL.includes(to)) e.nextFollowUpAt = null;
  return from;
}
function shipmentLookup(m: M, q: string) {
  const n = normAwb(q);
  const hit = m.db.shipments.filter(s => s.awb === n || s.orderId.toUpperCase() === n);
  if (hit.length || n.length < 6) return hit;
  // dummy mode: any AWB / order id the tester types gets a sample shipment, so the full raise flow can be tried
  const s = m.dummyShipment(n); m.db.shipments.push(s); return [s];
}
function buildCsv(rows: Escalation[], kind: ExportKind) {
  return kind === 'courier' ? toCsv(COURIER_HEADER, rows.map(courierRow)) : toCsv(INTERNAL_HEADER, rows.map(internalRow));
}
const DAILY: Record<DailyScope, (e: Escalation) => boolean> = {
  pending: e => isActive(e.status),
  new_today: e => isActive(e.status) && ymdIst(e.createdAt) === today(),
  follow_up_today: e => isActive(e.status) && !!e.nextFollowUpAt && ymdIst(e.nextFollowUpAt) <= today(),
  overdue: e => slaBreached(e),
};
const courierPending = (m: M, scope: DailyScope, courier?: string) => m.db.escalations.filter(e => !!e.awb && !!e.courier && catOf(e.category).courier && DAILY[scope](e) && (!courier || e.courier === courier));

export interface ExportRequest { kind: ExportKind; params?: Partial<ListParams>; ids?: string[]; courier?: string; scope?: DailyScope; fileName: string }

export const escApi = {
  setMe: (p: Person) => { me = p; },

  people: (dept?: Dept) => call<Person[]>(() => apiClient.get('/escalations/people', { params: { dept } }), m => m.people().filter(p => !dept || p.dept === dept)),

  list: (p: ListParams) => call<ListResult>(() => apiClient.get('/escalations', { params: p }), m => {
    const { rows, bypassed } = filterRows(m, p);
    const base = filterRows(m, { ...p, tab: undefined }, true).rows;
    const counts = Object.fromEntries((Object.keys(TAB_TEST) as ListTab[]).map(t => [t, base.filter(e => TAB_TEST[t](e, m.db.me.id)).length])) as Record<ListTab, number>;
    const all = sorted(rows, p.sort, p.dir);
    const start = (p.page - 1) * p.limit;
    return { rows: all.slice(start, start + p.limit), total: all.length, page: p.page, limit: p.limit, counts, bypassed };
  }),

  get: (id: string) => call<{ escalation: Escalation; activity: Activity[]; related: Escalation[] }>(() => apiClient.get(`/escalations/${id}`), m => {
    const e = byId(m, id);
    return { escalation: { ...e }, activity: m.db.activity.filter(a => a.escId === e.id).sort((a, b) => b.at.localeCompare(a.at)), related: m.db.escalations.filter(x => x.awb && x.awb === e.awb && x.id !== e.id) };
  }),

  /** AWB or order id → shipment(s) + every escalation (active and historical) for them. */
  lookup: (q: string) => call<Lookup>(() => apiClient.get('/escalations/lookup', { params: { q: q.trim() } }), m => {
    const shipments = shipmentLookup(m, q);
    if (!shipments.length) throw fail('No shipment found for this AWB or order ID.', 404, { code: 'NOT_FOUND' });
    const awbs = new Set(shipments.map(s => s.awb));
    return { query: q, shipments, existing: m.db.escalations.filter(e => e.awb && awbs.has(e.awb)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) };
  }),

  create: (input: CreateInput) => call<Escalation>(() => apiClient.post('/escalations', input, { headers: { 'Idempotency-Key': input.idempotencyKey } }), m => idem(m, input.idempotencyKey, () => {
    if (input.awb) {
      const dup = m.db.escalations.find(e => isActive(e.status) && issueKey(e.awb, e.category) === issueKey(input.awb, input.category));
      if (dup) throw fail(`An active ${catOf(dup.category).label.toLowerCase()} escalation already exists for this AWB (${dup.code}).`, 409, { code: 'DUPLICATE', escalationId: dup.id });
    }
    const s = input.awb ? m.db.shipments.find(x => x.awb === input.awb) : null;
    const t = now(); const assignee = input.assignedTo ? m.people().find(p => p.id === input.assignedTo) ?? null : null;
    const e: Escalation = {
      id: uid('esc'), code: `QP-ESC-${m.db.seq++}`, awb: input.awb, orderId: input.orderId ?? s?.orderId ?? null, reference: input.reference,
      sellerId: s?.sellerId ?? input.reference ?? '—', sellerName: s?.businessName ?? '—', courier: s?.courier ?? null, category: input.category, subcategory: input.subcategory,
      subject: input.subject, description: input.description, sellerRemarks: input.sellerRemarks || null, courierRemarks: input.courierRemarks || null,
      requestedAction: input.requestedAction || null, customerAvailability: input.customerAvailability || null, priority: input.priority,
      status: assignee ? 'assigned' : 'open', raisedBy: { ...m.db.me }, assignedDept: input.assignedDept, assignedTo: assignee,
      followers: [...new Set([m.db.me.id, ...(input.followers ?? [])])],
      shipment: s ? { status: s.status, statusLabel: s.statusLabel, epd: s.epd, edd: s.edd, pickedAt: s.pickedAt, lastTrackingAt: s.lastTrackingAt, createdAt: s.createdAt, paymentMode: s.paymentMode, deliveredAt: s.deliveredAt } : null,
      courierTicketId: null, nextFollowUpAt: input.nextFollowUpAt || null, expectedResolutionAt: input.expectedResolutionAt || null,
      ackDueAt: new Date(Date.now() + SLA[input.priority].ack * 60000).toISOString(), resolutionDueAt: new Date(Date.now() + SLA[input.priority].resolve * 60000).toISOString(),
      acknowledgedAt: null, resolvedAt: null, closedAt: null, createdAt: t, updatedAt: t, latest: null, resolution: null, reopenCount: 0, transferCount: 0, suggestion: null,
    };
    m.db.escalations.unshift(e);
    act(m, e, { type: 'created', text: input.description, to: e.status, attachments: input.attachments });
    if (input.acknowledgedWarning) act(m, e, { type: 'warning', text: `${input.acknowledgedWarning} Warning acknowledged.` });
    if (input.internalRemarks) act(m, e, { type: 'update', text: input.internalRemarks, fields: { Visibility: 'Internal' } });
    if (assignee) act(m, e, { type: 'assign', text: `Assigned to ${assignee.name} (${input.assignedDept}).`, to: assignee.name });
    return e;
  })),

  update: (id: string, u: UpdateInput) => call<Escalation>(() => apiClient.post(`/escalations/${id}/updates`, u, { headers: { 'Idempotency-Key': u.idempotencyKey } }), m => idem(m, u.idempotencyKey, () => {
    const e = byId(m, id);
    if (u.courierTicketId) e.courierTicketId = u.courierTicketId;
    if (u.courierRemarks != null && u.courierRemarks !== '') e.courierRemarks = u.courierRemarks;
    if (u.nextFollowUpAt !== undefined) e.nextFollowUpAt = u.nextFollowUpAt || null;
    if (u.priority && u.priority !== e.priority) { const from = e.priority; e.priority = u.priority; act(m, e, { type: 'priority', from, to: u.priority, text: `Priority changed from ${from} to ${u.priority}.` }); }
    if (u.status && u.status !== e.status) {
      const from = applyStatus(m, e, u.status);
      if (u.status === 'resolved' && u.resolution) e.resolution = u.resolution;
      if (u.status === 'reopened' && u.assignedDept && u.assignedDept !== e.assignedDept) { e.assignedDept = u.assignedDept; e.assignedTo = null; }
      act(m, e, { type: u.status === 'resolved' ? 'resolution' : u.status === 'reopened' ? 'reopen' : 'status', from, to: u.status, text: u.remarks, fields: u.fields, attachments: u.attachments });
      notify(m, e, u.status === 'resolved' ? `Your escalation #${e.code} has been resolved.` : `${m.db.me.name} moved #${e.code} to ${STATUS_META[u.status].label}.`);
    } else {
      const type = u.type === 'courier' ? 'courier' : u.type === 'seller' ? 'seller' : 'update';
      act(m, e, { type, text: u.remarks, fields: u.fields, attachments: u.attachments });
      if (!e.acknowledgedAt && e.assignedTo?.id === m.db.me.id) e.acknowledgedAt = now(); // first response by the assignee
      notify(m, e, u.type === 'courier' ? `${m.db.me.name} has received a courier response for AWB ${e.awb ?? e.code}.` : `${m.db.me.name} updated escalation #${e.code}${e.awb ? ` for AWB ${e.awb}` : ''}.`);
    }
    if (u.nextFollowUpAt) act(m, e, { type: 'follow_up', text: `Next follow-up set for ${new Date(u.nextFollowUpAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}.` });
    return { ...e };
  })),

  /** Same record moves; id, raiser, history, attachments and SLA clock are kept. */
  transfer: (id: string, t: TransferInput) => call<Escalation>(() => apiClient.post(`/escalations/${id}/transfer`, t, { headers: { 'Idempotency-Key': t.idempotencyKey } }), m => idem(m, t.idempotencyKey, () => {
    const e = byId(m, id);
    if (!isActive(e.status)) throw fail('Only active escalations can be transferred.');
    const from = e.assignedDept; const to = t.toEmployee ? m.people().find(p => p.id === t.toEmployee) ?? null : null;
    e.assignedDept = t.toDept; e.assignedTo = to; e.transferCount++;
    if (t.priority) e.priority = t.priority;
    if (t.nextFollowUpAt) e.nextFollowUpAt = t.nextFollowUpAt;
    act(m, e, { type: 'transfer', from, to: t.toDept, text: `Transferred from ${from} to ${t.toDept}${to ? ` (${to.name})` : ''}. Reason: ${t.reason}${t.remarks ? ` — ${t.remarks}` : ''}`, attachments: t.attachments });
    notify(m, e, `Your escalation #${e.code} has been transferred to ${t.toDept}.`);
    return { ...e };
  })),

  assign: (id: string, employeeId: string) => call<Escalation>(() => apiClient.post(`/escalations/${id}/assign`, { employeeId }), m => {
    const e = byId(m, id); const p = m.people().find(x => x.id === employeeId); if (!p) throw fail('Employee not found');
    const prev = e.assignedTo?.name ?? 'Unassigned';
    e.assignedTo = p; if (p.dept !== e.assignedDept) e.assignedDept = p.dept;
    if (e.status === 'open') e.status = 'assigned';
    act(m, e, { type: 'assign', from: prev, to: p.name, text: `${prev === 'Unassigned' ? 'Assigned' : 'Reassigned'} to ${p.name} (${p.dept}).` });
    notify(m, e, `#${e.code} was assigned to ${p.name}.`, [p.id]);
    return { ...e };
  }),

  follow: (id: string, on: boolean) => call<Escalation>(() => (on ? apiClient.post(`/escalations/${id}/follow`) : apiClient.delete(`/escalations/${id}/follow`)), m => {
    const e = byId(m, id);
    if (e.raisedBy.id === m.db.me.id && !on) throw fail('The person who raised an escalation always receives its updates.');
    e.followers = on ? [...new Set([...e.followers, m.db.me.id])] : e.followers.filter(x => x !== m.db.me.id);
    act(m, e, { type: 'follow', text: `${m.db.me.name} ${on ? 'started' : 'stopped'} following.` });
    return { ...e };
  }),

  remind: (id: string, note?: string) => call<{ ok: true }>(() => apiClient.post(`/escalations/${id}/remind`, { note }), m => {
    const e = byId(m, id);
    const last = [...m.db.activity].reverse().find(a => a.escId === e.id && a.type === 'reminder' && a.by?.id === m.db.me.id);
    if (last && Date.now() - new Date(last.at).getTime() < 30 * 60000) throw fail('You sent a reminder less than 30 minutes ago.', 429);
    act(m, e, { type: 'reminder', text: `Reminder sent to ${e.assignedTo?.name ?? `${e.assignedDept} queue`}${note ? `: ${note}` : '.'}` });
    return { ok: true as const };
  }),

  requestReopen: (id: string, reason: string) => call<{ ok: true }>(() => apiClient.post(`/escalations/${id}/reopen-request`, { reason }), m => {
    const e = byId(m, id); act(m, e, { type: 'reopen_request', text: `Reopening requested: ${reason}` }); return { ok: true as const };
  }),

  /* ---------- bulk ---------- */
  bulkValidate: (awbs: string[]) => call<BulkRow[]>(() => apiClient.post('/escalations/bulk/validate', { awbs }), m => awbs.map(awb => {
    const s = shipmentLookup(m, awb)[0];
    if (!s) return { awb, state: 'invalid', reason: 'AWB not found', shipment: null, existing: null };
    const ex = m.db.escalations.find(e => e.awb === awb && isActive(e.status));
    if (ex) return { awb, state: 'existing', reason: `${ex.code} · ${STATUS_META[ex.status].label}`, shipment: s, existing: ex };
    const v = checkDates(s, null);
    if (v.kind === 'within') return { awb, state: 'within', reason: `Within ${s.status === 'pickup_pending' ? 'EPD' : 'EDD'} (${new Date(v.date!).toLocaleDateString('en-IN')})`, shipment: s, existing: null };
    return { awb, state: 'ready', reason: v.kind === 'overdue' ? v.text : v.kind === 'delivered' ? 'Delivered' : 'Ready', shipment: s, existing: null };
  })),

  bulkCreate: (rows: { awb: string; category: string; subcategory: string; acknowledgedWarning?: string | null }[], common: Omit<CreateInput, 'awb' | 'orderId' | 'reference' | 'category' | 'subcategory' | 'subject' | 'idempotencyKey'>, key: string) =>
    call<BulkResult[]>(() => apiClient.post('/escalations/bulk', { rows, common }, { headers: { 'Idempotency-Key': key } }), async m => {
      const out: BulkResult[] = [];
      for (const r of rows) {
        try {
          const res = await escApi.create({ ...common, awb: r.awb, orderId: null, reference: null, category: r.category, subcategory: r.subcategory, subject: `${r.subcategory} — ${r.awb}`, acknowledgedWarning: r.acknowledgedWarning, idempotencyKey: `${key}:${r.awb}` });
          out.push({ id: res.data.id, code: res.data.code, ok: true, message: 'Created' });
        } catch (err) { out.push({ id: r.awb, code: r.awb, ok: false, message: errMsg(err) }); }
      }
      void m; return out;
    }),

  /** Applies to each record separately; incompatible records are skipped and reported, never forced. */
  bulkAction: (target: { ids?: string[]; filter?: Partial<ListParams> }, a: BulkAction, key: string) =>
    call<BulkResult[]>(() => apiClient.post('/escalations/bulk-action', { ...target, action: a }, { headers: { 'Idempotency-Key': key } }), m => idem(m, key, () => {
      const list = target.ids ? m.db.escalations.filter(e => target.ids!.includes(e.id)) : filterRows(m, target.filter ?? {}).rows;
      return list.map(e => {
        try {
          if (a.kind === 'assign') { const p = m.people().find(x => x.id === a.employeeId)!; e.assignedTo = p; e.assignedDept = p.dept; if (e.status === 'open') e.status = 'assigned'; act(m, e, { type: 'assign', to: p.name, text: `Assigned to ${p.name} (bulk).` }); }
          else if (a.kind === 'transfer') { if (!isActive(e.status)) throw fail('Not active'); const from = e.assignedDept; e.assignedDept = a.dept; e.assignedTo = null; e.transferCount++; act(m, e, { type: 'transfer', from, to: a.dept, text: `Transferred from ${from} to ${a.dept} (bulk). Reason: ${a.reason}` }); }
          else if (a.kind === 'status') { const from = applyStatus(m, e, a.status); act(m, e, { type: 'status', from, to: a.status, text: a.remarks }); }
          else if (a.kind === 'remark') act(m, e, { type: 'update', text: a.remarks });
          else if (a.kind === 'follow_up') { if (!isActive(e.status)) throw fail('Not active'); e.nextFollowUpAt = a.at; act(m, e, { type: 'follow_up', text: a.remarks || 'Follow-up scheduled (bulk).' }); }
          else if (a.kind === 'courier') { if (!catOf(e.category).courier) throw fail('Not a courier issue'); const from = applyStatus(m, e, 'escalated_courier'); if (a.ticketId) e.courierTicketId = a.ticketId; act(m, e, { type: 'status', from, to: 'escalated_courier', text: a.remarks }); }
          return { id: e.id, code: e.code, ok: true, message: 'Done' };
        } catch (err) { return { id: e.id, code: e.code, ok: false, message: errMsg(err) }; }
      });
    })),

  /* ---------- exports (server-generated; all matching authorized rows, never just the page) ---------- */
  courierCounts: (scope: DailyScope) => call<{ courier: string; count: number }[]>(() => apiClient.get('/escalations/export/courier-counts', { params: { scope } }), m => {
    const map = new Map<string, number>(); courierPending(m, scope).forEach(e => map.set(e.courier!, (map.get(e.courier!) ?? 0) + 1));
    return [...map.entries()].map(([courier, count]) => ({ courier, count })).sort((a, b) => b.count - a.count);
  }),

  exportCsv: async (r: ExportRequest): Promise<{ rows: number; sample: boolean }> => {
    try {
      const res = await apiClient.get('/escalations/export', { params: { kind: r.kind, ids: r.ids?.join(','), courier: r.courier, scope: r.scope, ...r.params, page: undefined, limit: undefined }, responseType: 'blob' });
      const blob = res.data as Blob;
      if (blob.type.includes('text/html')) throw Object.assign(new Error('HTML'), { response: { status: 404 } });
      saveBlob(blob, r.fileName); return { rows: Number(res.headers?.['x-row-count'] ?? 0), sample: false };
    } catch (err) {
      if (!(MOCK_ALLOWED && notLive(err))) throw err;
      const m = await mock(); Object.assign(m.db.me, me);
      let rows: Escalation[];
      if (r.ids) rows = m.db.escalations.filter(e => r.ids!.includes(e.id));
      else if (r.scope) rows = courierPending(m, r.scope, r.courier);
      else rows = sorted(filterRows(m, r.params ?? {}).rows, r.params?.sort, r.params?.dir);
      if (r.kind === 'courier') rows = rows.filter(e => !!e.awb && (!r.courier || e.courier === r.courier));
      if (!rows.length) throw fail('No escalations match this export.');
      saveBlob(new Blob([buildCsv(rows, r.kind)], { type: 'text/csv;charset=utf-8' }), r.fileName);
      return { rows: rows.length, sample: true };
    }
  },
  /** One ZIP with one CSV per courier — generated by the server (no zip library on the client). */
  courierZip: (scope: DailyScope) => apiClient.get('/escalations/export/courier-zip', { params: { scope }, responseType: 'blob' }),

  /* ---------- notifications (existing polling pattern, like the Sales bell) ---------- */
  notices: () => call<Notice[]>(() => apiClient.get('/escalations/notifications'), m => m.db.notices.slice(0, 30)),
  markRead: (ids: string[] | 'all') => call<{ ok: true }>(() => apiClient.post('/escalations/notifications/read', { ids }), m => {
    m.db.notices.forEach(n => { if (ids === 'all' || ids.includes(n.id)) n.read = true; }); return { ok: true as const };
  }),
};
export type { Priority };
export const fileDate = today;
export const courierFile = (courier: string | null, scope: DailyScope) => `Quickpost_${courier ? safeName(courier) : 'AllCouriers'}_${scope === 'pending' ? 'Pending' : scope === 'new_today' ? 'NewToday' : scope === 'follow_up_today' ? 'FollowUpDue' : 'Overdue'}_${today()}.csv`;
