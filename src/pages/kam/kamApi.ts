import { apiClient } from '../../services/apiClient';
import type {
  AssignmentLog, CommercialRequest, Disposition, Escalation, EscalationStatus, FollowUp, KamDashboard, KamMember, KamPerformance,
  KamSeller, KamSettings, Paged, SellerListParams, UnassignedSeller, KamShipment, ShipmentStatus, WalletTxn, CodSummary, RateRow, SupportTicket, CallLog, TimelineEvent,
} from './types';
import { DEFAULT_SETTINGS } from './rules';

/* Typed service for the KAM module. Every endpoint below is PROPOSED (see KAM_API_REQUIREMENTS.md) — none exists on the
   backend yet. Until it does, calls fall back to the development-only sample data in kamMock.ts, but ONLY on the dev
   server or when VITE_KAM_MOCK=1. Production builds never show sample data: the page gets the real error instead.
   Every result carries `sample` so the UI can label sample data clearly. */

export interface Res<T> { data: T; sample: boolean }

const MOCK_ALLOWED = import.meta.env.DEV || import.meta.env.VITE_KAM_MOCK === '1';
let mockMod: Promise<typeof import('./kamMock')> | null = null;
const mock = () => (mockMod ??= import('./kamMock'));

/** "Not built yet" — 404/501, network failure, or the SPA's HTML coming back instead of JSON. */
function notLive(err: unknown): boolean {
  const e = err as { response?: { status?: number; headers?: Record<string, string> }; code?: string };
  const st = e?.response?.status;
  return !e?.response || st === 404 || st === 501 || String(e.response.headers?.['content-type'] || '').includes('text/html');
}

async function call<T>(live: () => Promise<{ data: unknown }>, fallback: (m: typeof import('./kamMock')) => T | Promise<T>): Promise<Res<T>> {
  try {
    const r = await live();
    const body = r.data as { data?: T } | T;
    if (typeof body === 'string') throw Object.assign(new Error('HTML'), { response: { status: 404 } });
    return { data: ((body as { data?: T })?.data ?? body) as T, sample: false };
  } catch (err) {
    if (MOCK_ALLOWED && notLive(err)) return { data: await fallback(await mock()), sample: true };
    throw err;
  }
}

export const errMsg = (e: unknown) =>
  (e as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message || (e as Error)?.message || 'Something went wrong';

/* ---------- local (sample-mode) mutations so actions feel real during development ---------- */
const local = { followUps: null as FollowUp[] | null, escalations: null as Escalation[] | null, requests: null as CommercialRequest[] | null,
  notes: {} as Record<string, { at: string; text: string; by: string }[]>, settings: { ...DEFAULT_SETTINGS } as KamSettings };
async function fus() { return (local.followUps ??= [...(await mock()).MOCK_FOLLOWUPS]); }
async function escs() { return (local.escalations ??= [...(await mock()).MOCK_ESCALATIONS]); }
async function reqs() { return (local.requests ??= [...(await mock()).MOCK_REQUESTS]); }
const uid = (p: string) => `${p}${Date.now().toString(36)}`;

function filterSellers(all: KamSeller[], p: SellerListParams): Paged<KamSeller> {
  const q = (p.q || '').trim().toLowerCase();
  let rows = all.filter(s => {
    if (p.tab === 'new' && !s.isNew) return false;
    if (p.tab === 'active' && ['inactive', 'dormant'].includes(s.health.status)) return false;
    if (p.tab === 'at_risk' && !['at_risk', 'attention'].includes(s.health.status)) return false;
    if (p.tab === 'inactive' && s.health.status !== 'inactive') return false;
    if (p.tab === 'dormant' && s.health.status !== 'dormant') return false;
    if (p.health && s.health.status !== p.health) return false;
    if (p.category && s.category !== p.category) return false;
    if (p.state && s.state !== p.state) return false;
    if (p.minRto != null && s.performance.rtoPct < p.minRto) return false;
    if (p.lowWallet && s.finance.walletBalance >= 1000) return false;
    if (q && ![s.sellerCode, s.businessName, s.registeredName, s.phone, s.email, s.contactPerson].some(v => v.toLowerCase().includes(q))) return false;
    return true;
  });
  if (p.sort) {
    const desc = p.sort.startsWith('-'); const path = p.sort.replace(/^-/, '').split('.');
    const get = (o: unknown) => path.reduce<unknown>((a, k) => (a as Record<string, unknown>)?.[k], o);
    const cmp = (x: unknown, y: unknown) => (typeof x === 'string' || typeof y === 'string' ? String(x ?? '').localeCompare(String(y ?? '')) : (Number(x ?? -Infinity) - Number(y ?? -Infinity)));
    rows = [...rows].sort((a, b) => (desc ? cmp(get(b), get(a)) : cmp(get(a), get(b))));
  }
  const page = p.page || 1, limit = p.limit || 20;
  return { rows: rows.slice((page - 1) * limit, page * limit), total: rows.length, page, limit };
}

export const kamApi = {
  dashboard: (from: string, to: string, days: number) =>
    call<KamDashboard>(() => apiClient.get('/kam/dashboard', { params: { from, to } }), m => m.mockDashboard(days)),

  sellers: (p: SellerListParams, signal?: AbortSignal) =>
    call<Paged<KamSeller>>(() => apiClient.get('/kam/sellers', { params: p, signal }), m => filterSellers(m.MOCK_SELLERS, p)),

  sellerCounts: () =>
    call<Record<NonNullable<SellerListParams['tab']>, number>>(() => apiClient.get('/kam/sellers/counts'), m => {
      const S = m.MOCK_SELLERS; const c = (f: (s: KamSeller) => boolean) => S.filter(f).length;
      return { all: S.length, new: c(s => s.isNew), active: c(s => !['inactive', 'dormant'].includes(s.health.status)),
        at_risk: c(s => ['at_risk', 'attention'].includes(s.health.status)), inactive: c(s => s.health.status === 'inactive'), dormant: c(s => s.health.status === 'dormant') };
    }),

  seller: (id: string) =>
    call<KamSeller | null>(() => apiClient.get(`/kam/sellers/${id}`), m => m.MOCK_SELLERS.find(s => s.id === id) ?? null),

  notes: (sellerId: string) =>
    call(() => apiClient.get(`/kam/sellers/${sellerId}/notes`), () => local.notes[sellerId] ?? []),
  addNote: (sellerId: string, text: string) =>
    call(() => apiClient.post(`/kam/sellers/${sellerId}/notes`, { text }), m => {
      (local.notes[sellerId] ??= []).unshift({ at: new Date().toISOString(), text, by: m.ME }); return { ok: true };
    }),

  followUps: () => call<FollowUp[]>(() => apiClient.get('/kam/follow-ups'), () => fus()),
  createFollowUp: (f: Omit<FollowUp, 'id' | 'status' | 'source'>) =>
    call<FollowUp>(() => apiClient.post('/kam/follow-ups', f), async () => {
      const row: FollowUp = { ...f, id: uid('f'), status: 'pending', source: 'manual' }; (await fus()).unshift(row); return row;
    }),
  completeFollowUp: (id: string, body: { disposition: Disposition; remarks: string; next?: { dueAt: string; channel: FollowUp['channel'] } }) =>
    call(() => apiClient.post(`/kam/follow-ups/${id}/complete`, body), async () => {
      const list = await fus(); const f = list.find(x => x.id === id);
      if (f) Object.assign(f, { status: 'completed', disposition: body.disposition, outcomeRemarks: body.remarks, completedAt: new Date().toISOString() });
      if (f && body.next) list.unshift({ ...f, id: uid('f'), status: 'pending', source: 'manual', dueAt: body.next.dueAt, channel: body.next.channel,
        remarks: `Follow-up after: ${body.remarks}`, disposition: undefined, completedAt: undefined, outcomeRemarks: undefined });
      return { ok: true };
    }),

  escalations: () => call<Escalation[]>(() => apiClient.get('/kam/escalations'), () => escs()),
  createEscalation: (e: Pick<Escalation, 'sellerId' | 'sellerName' | 'category' | 'department' | 'awbs' | 'orderId' | 'priority' | 'subject' | 'description' | 'expectedResolutionAt'>) =>
    call<Escalation>(() => apiClient.post('/kam/escalations', e), async m => {
      const now = new Date().toISOString(); const list = await escs();
      const row: Escalation = { ...e, id: uid('e'), ticketNo: `ESC-${24180 + list.length + 1}`, status: 'open', createdAt: now, updatedAt: now,
        slaDueAt: new Date(Date.now() + 48 * 3600000).toISOString(), history: [{ at: now, by: m.ME, text: 'Escalation raised', kind: 'status' }] };
      list.unshift(row); return row;
    }),
  commentEscalation: (id: string, text: string, status?: EscalationStatus) =>
    call(() => apiClient.post(`/kam/escalations/${id}/comments`, { text, status }), async m => {
      const e = (await escs()).find(x => x.id === id); const at = new Date().toISOString();
      if (e) { e.history.push({ at, by: m.ME, text, kind: 'comment' }); if (status && status !== e.status) { e.status = status; e.history.push({ at, by: m.ME, text: `Status → ${status.replace(/_/g, ' ')}`, kind: 'status' }); } e.updatedAt = at; }
      return { ok: true };
    }),

  requests: () => call<CommercialRequest[]>(() => apiClient.get('/kam/requests'), () => reqs()),
  createRequest: (r: Omit<CommercialRequest, 'id' | 'status' | 'createdAt'>) =>
    call<CommercialRequest>(() => apiClient.post('/kam/requests', r), async () => {
      const row: CommercialRequest = { ...r, id: uid('r'), status: 'pending', createdAt: new Date().toISOString() }; (await reqs()).unshift(row); return row;
    }),

  performance: () => call<KamPerformance>(() => apiClient.get('/kam/performance'), m => m.MOCK_PERFORMANCE),

  /* ---------- Seller 360 & portfolio lists ---------- */
  shipments: (p: { status?: ShipmentStatus | 'delayed' | ''; q?: string; sellerId?: string; page?: number; limit?: number }) =>
    call<Paged<KamShipment>>(() => apiClient.get('/kam/shipments', { params: p }), m => {
      const q = (p.q || '').trim().toLowerCase();
      const all = m.allShipments().filter(x => (!p.sellerId || x.sellerId === p.sellerId) && (!p.status || (p.status === 'delayed' ? x.delayed : x.status === p.status))
        && (!q || x.awb.includes(q) || x.orderId.toLowerCase().includes(q) || x.sellerName.toLowerCase().includes(q)));
      const page = p.page || 1, limit = p.limit || 25;
      return { rows: all.slice((page - 1) * limit, page * limit), total: all.length, page, limit };
    }),
  shipmentCounts: (sellerId?: string) =>
    call<Record<string, number>>(() => apiClient.get('/kam/shipments/counts', { params: { sellerId } }), m => {
      const all = m.allShipments().filter(x => !sellerId || x.sellerId === sellerId); const c: Record<string, number> = { '': all.length, delayed: all.filter(x => x.delayed).length };
      all.forEach(x => { c[x.status] = (c[x.status] || 0) + 1; }); return c;
    }),
  transactions: (s: KamSeller) => call<WalletTxn[]>(() => apiClient.get(`/kam/sellers/${s.id}/wallet/transactions`), m => m.mockTransactions(s)),
  cod: (s: KamSeller) => call<CodSummary>(() => apiClient.get(`/kam/sellers/${s.id}/cod`), m => m.mockCod(s)),
  rateCard: (id: string) => call<RateRow[]>(() => apiClient.get(`/kam/sellers/${id}/rate-card`), m => m.mockRateCard()),
  tickets: (s: KamSeller) => call<SupportTicket[]>(() => apiClient.get(`/kam/sellers/${s.id}/tickets`), m => m.mockTickets(s)),
  timeline: (s: KamSeller) => call<TimelineEvent[]>(() => apiClient.get(`/kam/sellers/${s.id}/timeline`), m => m.mockTimeline(s)),
  calls: (sellerId?: string) => call<CallLog[]>(() => apiClient.get('/kam/communications', { params: { sellerId } }), m => m.mockCalls().filter(c => !sellerId || c.sellerId === sellerId)),
  allNotes: () => call(() => apiClient.get('/kam/notes'), async m => {
    const mine = Object.entries(local.notes).flatMap(([sid, list]) => list.map(n => ({ ...n, sellerId: sid, sellerName: m.MOCK_SELLERS.find(s => s.id === sid)?.businessName || sid })));
    return mine.sort((a, b) => b.at.localeCompare(a.at));
  }),

  /* ---------- Admin ---------- */
  admin: {
    kams: () => call<KamMember[]>(() => apiClient.get('/admin/kam/members'), m => m.MOCK_KAMS),
    unassigned: () => call<UnassignedSeller[]>(() => apiClient.get('/admin/kam/unassigned'), m => m.MOCK_UNASSIGNED),
    assign: (sellerIds: string[], kamId: string, note?: string) =>
      call(() => apiClient.post('/admin/kam/assign', { sellerIds, kamId, note }), m => {
        const k = m.MOCK_KAMS.find(x => x.id === kamId);
        sellerIds.forEach(id => {
          const i = m.MOCK_UNASSIGNED.findIndex(u => u.id === id);
          if (i >= 0) { const [u] = m.MOCK_UNASSIGNED.splice(i, 1); m.MOCK_AUDIT.unshift({ id: uid('a'), at: new Date().toISOString(), seller: u.businessName, from: null, to: k?.name || kamId, by: 'Admin', source: 'manual', note }); }
        });
        if (k) k.assigned += sellerIds.length;
        return { ok: true };
      }),
    transfer: (fromKamId: string, toKamId: string, note?: string) =>
      call(() => apiClient.post('/admin/kam/transfer', { fromKamId, toKamId, note }), m => {
        const a = m.MOCK_KAMS.find(x => x.id === fromKamId), b = m.MOCK_KAMS.find(x => x.id === toKamId);
        if (a && b) { m.MOCK_AUDIT.unshift({ id: uid('a'), at: new Date().toISOString(), seller: `${a.assigned} sellers (portfolio)`, from: a.name, to: b.name, by: 'Admin', source: 'transfer', note }); b.assigned += a.assigned; a.assigned = 0; a.active = 0; }
        return { ok: true };
      }),
    audit: () => call<AssignmentLog[]>(() => apiClient.get('/admin/kam/audit'), m => m.MOCK_AUDIT),
    settings: () => call<KamSettings>(() => apiClient.get('/admin/kam/settings'), () => local.settings),
    saveSettings: (s: KamSettings) => call(() => apiClient.put('/admin/kam/settings', s), () => { local.settings = s; return { ok: true }; }),
    requests: () => call<CommercialRequest[]>(() => apiClient.get('/admin/kam/requests'), () => reqs()),
    decide: (id: string, status: 'approved' | 'rejected', note: string) =>
      call(() => apiClient.post(`/admin/kam/requests/${id}/decision`, { status, note }), async () => {
        const r = (await reqs()).find(x => x.id === id); if (r) Object.assign(r, { status, decisionNote: note, decidedAt: new Date().toISOString() }); return { ok: true };
      }),
  },
};
