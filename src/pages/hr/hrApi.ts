import { apiClient } from '../../services/apiClient';
import type {
  ActivityEvent, Application, AttendanceRow, CallLog, Candidate, CandidateRow, DailyReport, Employee, Evaluation, FollowUp, HrDashboard, HrMember, HrPerformance,
  HrSettings, HrTask, Interview, JobDailyUpdate, JobOpening, LeaveRequest, Offer, OfferStatus, Onboarding, Paged, RecruitAlert, Stage, StatusEvent, Template,
} from './types';
import { normPhone } from './rules';

/* Typed service for the HR module. Every endpoint is PROPOSED (HR_API_REQUIREMENTS.md) — none exists on the backend yet.
   Until it does, calls fall back to the development-only sample store in hrMock.ts, ONLY on the dev server or with
   VITE_HR_MOCK=1. Production builds never show sample data: the page gets the real error. Results carry `sample`. */

export type { Paged } from './types';
export interface Res<T> { data: T; sample: boolean }
const MOCK_ALLOWED = import.meta.env.DEV || import.meta.env.VITE_HR_MOCK === '1';
type M = typeof import('./hrMock');
let mod: Promise<M> | null = null;
const mock = () => (mod ??= import('./hrMock'));

function notLive(err: unknown) {
  const e = err as { response?: { status?: number; headers?: Record<string, string> } };
  const st = e?.response?.status;
  return !e?.response || st === 404 || st === 501 || String(e.response.headers?.['content-type'] || '').includes('text/html');
}
async function call<T>(live: () => Promise<{ data: unknown }>, fallback: (m: M) => T | Promise<T>): Promise<Res<T>> {
  try {
    const r = await live(); const body = r.data as { data?: T } | T;
    if (typeof body === 'string') throw Object.assign(new Error('HTML'), { response: { status: 404 } });
    return { data: ((body as { data?: T })?.data ?? body) as T, sample: false };
  } catch (err) {
    if (MOCK_ALLOWED && notLive(err)) return { data: await fallback(await mock()), sample: true };
    throw err;
  }
}
export const errMsg = (e: unknown) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message || (e as Error)?.message || 'Something went wrong';
const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
const now = () => new Date().toISOString();
const fail = (message: string) => Object.assign(new Error(message), { response: { status: 422, data: { message } } });

/* ---------- mock helpers (sample mode only) ---------- */
function rowsOf(m: M): CandidateRow[] { return m.db.apps.map(a => ({ ...a, candidate: m.db.candidates.find(c => c.id === a.candidateId)! })).filter(r => r.candidate); }
function logEvent(m: M, e: Omit<StatusEvent, 'id' | 'at' | 'by'>) { m.db.events.unshift({ ...e, id: uid('ev'), at: now(), by: m.ME }); }
function logActivity(m: M, type: ActivityEvent['type'], text: string) { m.db.activity.unshift({ id: uid('ac'), at: now(), by: m.ME, type, text }); }
function setStage(m: M, a: Application, to: Stage, remarks?: string) {
  if (a.stage === to) return;
  logEvent(m, { candidateId: a.candidateId, applicationId: a.id, field: 'stage', from: a.stage, to, action: 'Stage changed', remarks });
  a.prevStage = a.stage; a.stage = to; a.stageSince = now();
}
/** One automatic follow-up per rule/event — never duplicates. */
function autoFollowUp(m: M, ruleKey: string, f: Omit<FollowUp, 'id' | 'status' | 'source' | 'ruleKey'>) {
  if (m.db.followUps.some(x => x.ruleKey === ruleKey && x.status === 'pending')) return;
  m.db.followUps.unshift({ ...f, id: uid('f'), status: 'pending', source: 'auto', ruleKey });
}

export interface CandidateParams { tab?: string; q?: string; jobId?: string; department?: string; source?: string; assignedHr?: string; priority?: string; interviewStatus?: string; page?: number; limit?: number }
const TAB_STAGES: Record<string, (r: CandidateRow) => boolean> = {
  new: r => r.stage === 'new' || r.stage === 'screening' || r.stage === 'screened', contacted: r => r.contact !== 'not_contacted' && ['new', 'screening', 'screened', 'shortlisted'].includes(r.stage),
  shortlisted: r => r.stage === 'shortlisted', interview_scheduled: r => ['scheduled', 'awaiting_confirmation', 'confirmed', 'rescheduled'].includes(r.interviewStatus) && !['selected', 'offer', 'onboarding', 'joined', 'rejected'].includes(r.stage),
  interview_completed: r => ['completed', 'feedback_pending'].includes(r.interviewStatus) && ['interview', 'final_review'].includes(r.stage), selected: r => r.stage === 'selected',
  offer: r => r.stage === 'offer', joined: r => r.stage === 'joined' || r.stage === 'onboarding', rejected: r => r.stage === 'rejected', on_hold: r => r.stage === 'on_hold',
};
export const CANDIDATE_TABS = ['all', ...Object.keys(TAB_STAGES)];

export const hrApi = {
  dashboard: (from: string, to: string, f: { department?: string; jobId?: string; source?: string }) =>
    call<HrDashboard>(() => apiClient.get('/hr/dashboard', { params: { from, to, ...f } }), m => buildDashboard(m, f)),

  /* ---------- Job openings & daily updates ---------- */
  jobs: () => call<JobOpening[]>(() => apiClient.get('/hr/jobs'), m => m.db.jobs),
  job: (id: string) => call<JobOpening | null>(() => apiClient.get(`/hr/jobs/${id}`), m => m.db.jobs.find(j => j.id === id) ?? null),
  saveJob: (j: Partial<JobOpening>) => call<JobOpening>(() => (j.id ? apiClient.put(`/hr/jobs/${j.id}`, j) : apiClient.post('/hr/jobs', j)), m => {
    if (j.id) { const x = m.db.jobs.find(y => y.id === j.id)!; Object.assign(x, j); logActivity(m, 'job_update', `Edited opening ${x.jobCode} ${x.title}`); return x; }
    const n = m.db.jobs.length + 1;
    const row = { ...(j as JobOpening), id: uid('j'), jobCode: `QP-HR-${String(n).padStart(4, '0')}`, apps: { received: 0, reviewed: 0, shortlisted: 0 }, lastUpdateAt: null, createdAt: now(), createdBy: m.ME };
    m.db.jobs.unshift(row); logActivity(m, 'job_update', `Created opening ${row.jobCode} ${row.title}`); return row;
  }),
  /** Per-opening pipeline counts (server aggregates; never computed from a full candidate download). */
  jobStats: () => call<Record<string, { added: number; scheduled: number; conducted: number; selected: number; joined: number }>>(() => apiClient.get('/hr/jobs/stats'), m => {
    const out: Record<string, { added: number; scheduled: number; conducted: number; selected: number; joined: number }> = {};
    m.db.jobs.forEach(j => { const A = m.db.apps.filter(a => a.jobId === j.id); const ids = new Set(A.map(a => a.id)); const I = m.db.interviews.filter(i => ids.has(i.applicationId));
      out[j.id] = { added: A.length, scheduled: I.length, conducted: I.filter(i => ['completed', 'feedback_pending'].includes(i.status)).length, selected: A.filter(a => ['selected', 'offer', 'onboarding', 'joined'].includes(a.stage)).length, joined: A.filter(a => a.stage === 'joined').length }; });
    return out;
  }),
  setJobStatus: (id: string, status: JobOpening['status'], reason?: string) => call(() => apiClient.post(`/hr/jobs/${id}/status`, { status, reason }), m => {
    const j = m.db.jobs.find(x => x.id === id); if (j) { j.status = status; logActivity(m, 'job_update', `${j.title}: status → ${status.replace(/_/g, ' ')}${reason ? ` (${reason})` : ''}`); } return { ok: true };
  }),
  jobUpdates: (jobId?: string) => call<JobDailyUpdate[]>(() => apiClient.get('/hr/job-updates', { params: { jobId } }), m => m.db.updates.filter(u => !jobId || u.jobId === jobId).sort((a, b) => b.date.localeCompare(a.date) || b.submittedAt.localeCompare(a.submittedAt))),
  submitUpdate: (u: Omit<JobDailyUpdate, 'id' | 'submittedBy' | 'submittedAt' | 'jobTitle'>) => call<JobDailyUpdate>(() => apiClient.post('/hr/job-updates', u), m => {
    const j = m.db.jobs.find(x => x.id === u.jobId)!;
    // idempotent per job + date: a second submit for the same day edits it (keeps the original as history)
    const existing = m.db.updates.find(x => x.jobId === u.jobId && x.date === u.date);
    if (u.totalReviewed > u.currentTotal) throw fail('Reviewed applications cannot exceed total applications');
    if (u.currentTotal < u.prevTotal && !u.correctionReason) throw fail('A lower platform count needs a correction reason');
    const row: JobDailyUpdate = existing ? Object.assign(existing, u, { editedAt: now() }) : { ...u, id: uid('u'), jobTitle: j.title, submittedBy: m.ME, submittedAt: now() };
    if (!existing) m.db.updates.unshift(row);
    j.apps = { received: u.currentTotal, reviewed: u.totalReviewed, shortlisted: j.apps.shortlisted + u.shortlistedToday }; j.lastUpdateAt = now();
    logActivity(m, 'job_update', `Updated ${j.title} applications (${u.currentTotal} total, ${u.reviewedToday} reviewed)`);
    if (u.correctionReason) m.db.alerts.unshift({ id: uid('al'), title: 'Application count corrected', reason: `${j.title}: ${u.prevTotal} → ${u.currentTotal} — "${u.correctionReason}"`, related: j.jobCode, relatedTo: '/admin/hr/jobs', assignedHr: m.ME, triggeredAt: now(), dueAt: now(), priority: 'low', action: 'Review the correction', status: 'open' });
    return row;
  }),

  /* ---------- Candidates ---------- */
  candidates: (p: CandidateParams) => call<Paged<CandidateRow>>(() => apiClient.get('/hr/candidates', { params: p }), m => {
    const q = (p.q || '').trim().toLowerCase(); const qd = normPhone(q);
    let rows = rowsOf(m).filter(r => (!p.tab || p.tab === 'all' || TAB_STAGES[p.tab]?.(r)) && (!p.jobId || r.jobId === p.jobId) && (!p.department || r.department === p.department)
      && (!p.source || r.source === p.source) && (!p.assignedHr || r.candidate.assignedHr === p.assignedHr) && (!p.priority || r.candidate.priority === p.priority)
      && (!p.interviewStatus || r.interviewStatus === p.interviewStatus)
      && (!q || [r.candidate.name, r.candidate.code, r.candidate.email || '', r.jobTitle, r.candidate.education.college || ''].some(v => v.toLowerCase().includes(q)) || (qd.length >= 4 && r.candidate.phone.includes(qd))));
    rows = rows.sort((a, b) => b.stageSince.localeCompare(a.stageSince));
    const page = p.page || 1, limit = p.limit || 20;
    return { rows: rows.slice((page - 1) * limit, page * limit), total: rows.length, page, limit };
  }),
  candidateCounts: () => call<Record<string, number>>(() => apiClient.get('/hr/candidates/counts'), m => {
    const rows = rowsOf(m); const c: Record<string, number> = { all: rows.length };
    Object.entries(TAB_STAGES).forEach(([k, f]) => { c[k] = rows.filter(f).length; }); return c;
  }),
  candidate: (id: string) => call<{ candidate: Candidate; applications: Application[] } | null>(() => apiClient.get(`/hr/candidates/${id}`), m => {
    const c = m.db.candidates.find(x => x.id === id); return c ? { candidate: c, applications: m.db.apps.filter(a => a.candidateId === id) } : null;
  }),
  findDuplicate: (phone: string, email?: string) => call<Candidate | null>(() => apiClient.get('/hr/candidates/duplicate', { params: { phone, email } }), m => {
    const p = normPhone(phone); const e = (email || '').trim().toLowerCase();
    return m.db.candidates.find(c => (p.length === 10 && normPhone(c.phone) === p) || (!!e && (c.email || '').toLowerCase() === e)) ?? null;
  }),
  /** Creates the person if new, then an application for the job. An existing person + same job is rejected. */
  addCandidate: (b: { candidate: Partial<Candidate> & { name: string; phone: string }; existingId?: string; jobId: string; source: Application['source']; stage: Stage; remarks?: string; nextFollowUpAt?: string }) =>
    call<CandidateRow>(() => apiClient.post('/hr/candidates', b), m => {
      const job = m.db.jobs.find(j => j.id === b.jobId)!;
      let c = b.existingId ? m.db.candidates.find(x => x.id === b.existingId) : undefined;
      if (c && m.db.apps.some(a => a.candidateId === c!.id && a.jobId === b.jobId)) throw fail(`${c.name} has already applied for ${job.title}`);
      if (!c) {
        c = { education: {}, professional: {}, links: {}, priority: 'medium', ...b.candidate, id: uid('c'), code: `QP-CAN-${String(m.db.candidates.length + 1).padStart(4, '0')}`, phone: normPhone(b.candidate.phone), assignedHr: m.ME, createdAt: now() } as Candidate;
        m.db.candidates.unshift(c);
      }
      const a: Application = { id: uid('a'), candidateId: c.id, jobId: job.id, jobTitle: job.title, department: job.department, source: b.source, appliedAt: now(), stage: b.stage, stageSince: now(),
        contact: 'not_contacted', lastContactedAt: null, nextFollowUpAt: b.nextFollowUpAt || null, interviewStatus: 'not_scheduled', decision: 'pending', offerStatus: 'not_initiated', joiningStatus: 'na', rating: null };
      m.db.apps.unshift(a);
      logEvent(m, { candidateId: c.id, applicationId: a.id, field: 'stage', to: b.stage, action: 'Candidate added', remarks: b.remarks, related: job.jobCode });
      logActivity(m, 'candidate', `Added candidate ${c.name} for ${job.title}`);
      if (b.stage === 'shortlisted') autoFollowUp(m, `contact:${a.id}`, { candidateId: c.id, candidateName: c.name, jobTitle: job.title, type: 'initial_contact', dueAt: new Date(Date.now() + 24 * 3600000).toISOString(), priority: 'high', assignedHr: m.ME, channel: 'call', remarks: 'Auto: contact the shortlisted candidate within 24 working hours' });
      if (b.nextFollowUpAt) m.db.followUps.unshift({ id: uid('f'), candidateId: c.id, candidateName: c.name, jobTitle: job.title, type: 'callback', dueAt: b.nextFollowUpAt, priority: 'medium', assignedHr: m.ME, channel: 'call', remarks: b.remarks || 'Follow up', status: 'pending', source: 'manual' });
      return { ...a, candidate: c };
    }),
  updateCandidate: (id: string, patch: Partial<Candidate>) => call<Candidate>(() => apiClient.put(`/hr/candidates/${id}`, patch), m => {
    const c = m.db.candidates.find(x => x.id === id)!; Object.assign(c, patch); logEvent(m, { candidateId: id, field: 'profile', action: 'Profile updated' }); return c;
  }),
  /** All stage / disposition changes go through here so the server can enforce the state machine and audit them. */
  transition: (appId: string, b: { action: string; stage?: Stage; contact?: Application['contact']; remarks?: string; correction?: boolean; hold?: Application['hold']; rejection?: Application['rejection']; nextFollowUpAt?: string; decision?: Application['decision'] }) =>
    call(() => apiClient.post(`/hr/applications/${appId}/transition`, b), m => {
      const a = m.db.apps.find(x => x.id === appId)!;
      if (b.contact) { logEvent(m, { candidateId: a.candidateId, applicationId: a.id, field: 'contact', from: a.contact, to: b.contact, action: 'Contact logged', remarks: b.remarks }); a.contact = b.contact; a.lastContactedAt = now(); m.db.followUps.filter(f => f.ruleKey === `contact:${a.id}` && f.status === 'pending').forEach(f => Object.assign(f, { status: 'completed', completedAt: now(), outcome: 'Contacted' })); }
      if (b.decision) a.decision = b.decision;
      if (b.hold) { a.hold = b.hold; const c = m.db.candidates.find(x => x.id === a.candidateId)!; autoFollowUp(m, `hold:${a.id}`, { candidateId: c.id, candidateName: c.name, jobTitle: a.jobTitle, type: 'hold_review', dueAt: new Date(b.hold.reviewDate).toISOString(), priority: 'medium', assignedHr: m.ME, channel: 'call', remarks: `Hold review: ${b.hold.reason}` }); }
      if (b.rejection) a.rejection = b.rejection;
      if (b.stage) setStage(m, a, b.stage === ('__prev' as Stage) ? (a.prevStage || 'screening') : b.stage, b.remarks);
      if (b.nextFollowUpAt) { a.nextFollowUpAt = b.nextFollowUpAt; const c = m.db.candidates.find(x => x.id === a.candidateId)!; m.db.followUps.unshift({ id: uid('f'), candidateId: c.id, candidateName: c.name, jobTitle: a.jobTitle, type: 'callback', dueAt: b.nextFollowUpAt, priority: 'medium', assignedHr: m.ME, channel: 'call', remarks: b.remarks || 'Follow up', status: 'pending', source: 'manual' }); }
      logActivity(m, 'candidate', `${m.db.candidates.find(x => x.id === a.candidateId)?.name}: ${b.action}`);
      return { ok: true };
    }),
  timeline: (candidateId: string) => call<StatusEvent[]>(() => apiClient.get(`/hr/candidates/${candidateId}/timeline`), m => m.db.events.filter(e => e.candidateId === candidateId).sort((a, b) => b.at.localeCompare(a.at))),
  addNote: (candidateId: string, text: string) => call(() => apiClient.post(`/hr/candidates/${candidateId}/notes`, { text }), m => { logEvent(m, { candidateId, field: 'note', action: 'Note added', remarks: text }); return { ok: true }; }),

  /* ---------- Interviews ---------- */
  interviews: () => call<Interview[]>(() => apiClient.get('/hr/interviews'), m => [...m.db.interviews].sort((a, b) => a.start.localeCompare(b.start))),
  /** Validates past time and interviewer / candidate overlaps; mode 'draft' skips notification. */
  scheduleInterview: (b: Omit<Interview, 'id' | 'status' | 'confirmation' | 'history' | 'scheduledBy' | 'createdAt'> & { notify: boolean; draft?: boolean; rescheduleOf?: string }) =>
    call<Interview>(() => apiClient.post('/hr/interviews', b), m => {
      const s = new Date(b.start).getTime(), e = s + b.durationMin * 60000;
      if (s < Date.now() - 60000) throw fail('The interview time is in the past');
      const overlap = m.db.interviews.find(x => x.id !== b.rescheduleOf && !['cancelled_candidate', 'cancelled_company', 'completed', 'no_show', 'rescheduled'].includes(x.status)
        && (x.interviewer === b.interviewer || x.candidateId === b.candidateId) && s < new Date(x.start).getTime() + x.durationMin * 60000 && new Date(x.start).getTime() < e);
      if (overlap) throw fail(`${overlap.interviewer === b.interviewer ? `${b.interviewer} already has an interview` : `${b.candidateName} already has an interview`} at ${new Date(overlap.start).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}`);
      const row: Interview = { ...b, id: uid('iv'), status: b.draft ? 'not_scheduled' : 'awaiting_confirmation', confirmation: 'pending', scheduledBy: m.ME, createdAt: now(), history: [{ at: now(), by: m.ME, action: b.draft ? 'Draft saved' : b.rescheduleOf ? 'Rescheduled (new slot)' : 'Scheduled' }] };
      m.db.interviews.unshift(row);
      const a = m.db.apps.find(x => x.id === b.applicationId);
      if (a && !b.draft) { a.interviewStatus = 'awaiting_confirmation'; a.currentRound = b.round; a.nextInterviewAt = b.start; if (['new', 'screening', 'screened', 'shortlisted'].includes(a.stage)) setStage(m, a, 'interview'); logEvent(m, { candidateId: a.candidateId, applicationId: a.id, field: 'interview', to: 'scheduled', action: `Interview scheduled — ${b.round}`, related: new Date(b.start).toISOString() });
        autoFollowUp(m, `confirm:${row.id}`, { candidateId: a.candidateId, candidateName: b.candidateName, jobTitle: b.jobTitle, type: 'interview_confirmation', dueAt: new Date(Math.min(s - 3600000, Date.now() + 4 * 3600000)).toISOString(), priority: 'high', assignedHr: m.ME, channel: 'whatsapp', remarks: `Confirm ${b.round}` }); }
      logActivity(m, 'interview', `Scheduled an interview — ${b.candidateName} (${b.round})`);
      return row;
    }),
  /** Status changes with their context form (complete, no-show, reschedule, cancel, start, end, confirm). */
  interviewAction: (id: string, b: { action: 'confirm' | 'start' | 'end' | 'complete' | 'no_show' | 'cancel' | 'remind' | 'reschedule_mark'; payload?: Record<string, string | number | boolean | undefined> }) =>
    call(() => apiClient.post(`/hr/interviews/${id}/action`, b), m => {
      const iv = m.db.interviews.find(x => x.id === id)!; const a = m.db.apps.find(x => x.id === iv.applicationId); const p = b.payload || {};
      const set = (to: Interview['status'], reason?: string) => { iv.history.push({ at: now(), by: m.ME, action: b.action.replace('_', ' '), from: iv.status, to, reason }); iv.status = to; if (a) a.interviewStatus = to; };
      switch (b.action) {
        case 'confirm': iv.confirmation = 'confirmed'; set('confirmed'); m.db.followUps.filter(f => f.ruleKey === `confirm:${id}`).forEach(f => Object.assign(f, { status: 'completed', completedAt: now(), outcome: 'Confirmed' })); break;
        case 'remind': iv.history.push({ at: now(), by: m.ME, action: 'Reminder logged (no messaging integration yet)' }); break;
        case 'start': iv.actualStart = now(); iv.durationSource = 'manual'; set('in_progress'); logActivity(m, 'interview', `Interview started — ${iv.candidateName}`); break;
        case 'end': iv.actualEnd = now(); set('feedback_pending'); break;
        case 'complete': iv.actualStart = String(p.actualStart || iv.start); iv.actualEnd = String(p.actualEnd); iv.conductedBy = String(p.conductedBy || iv.interviewer); iv.summary = String(p.summary || ''); iv.durationSource = 'manual';
          set(p.feedbackNow ? 'completed' : 'feedback_pending');
          if (a) autoFollowUp(m, `feedback:${id}`, { candidateId: a.candidateId, candidateName: iv.candidateName, jobTitle: iv.jobTitle, type: 'interview_feedback', dueAt: new Date(Date.now() + 24 * 3600000).toISOString(), priority: 'high', assignedHr: m.ME, channel: 'call', remarks: `Scorecard for ${iv.round}` });
          logActivity(m, 'interview', `Interview completed — ${iv.candidateName} (${p.durationMin} min, manual)`); break;
        case 'no_show': set('no_show', String(p.reason || '')); if (a && p.followUpAt) autoFollowUp(m, `noshow:${id}`, { candidateId: a.candidateId, candidateName: iv.candidateName, jobTitle: iv.jobTitle, type: 'callback', dueAt: new Date(String(p.followUpAt)).toISOString(), priority: 'high', assignedHr: m.ME, channel: 'call', remarks: 'Missed interview — call to reschedule' }); break;
        case 'cancel': set(p.cancelledBy === 'candidate' ? 'cancelled_candidate' : 'cancelled_company', String(p.reason || '')); break;
        case 'reschedule_mark': set('rescheduled', String(p.reason || '')); break;
      }
      if (a) logEvent(m, { candidateId: a.candidateId, applicationId: a.id, field: 'interview', to: iv.status, action: `Interview ${b.action.replace('_', ' ')}`, remarks: String(p.remarks || p.reason || '') || undefined });
      return { ok: true };
    }),
  submitEvaluation: (id: string, ev: Omit<Evaluation, 'submittedAt' | 'submittedBy'>) => call(() => apiClient.post(`/hr/interviews/${id}/evaluation`, ev), m => {
    const iv = m.db.interviews.find(x => x.id === id)!; const a = m.db.apps.find(x => x.id === iv.applicationId);
    iv.evaluation = { ...ev, submittedAt: now(), submittedBy: m.ME }; iv.feedbackAt = now(); iv.history.push({ at: now(), by: m.ME, action: 'Feedback submitted' });
    if (iv.status === 'feedback_pending' || iv.status === 'in_progress') iv.status = 'completed';
    if (a) { a.rating = ev.score; a.recommendation = ev.recommendation; a.interviewStatus = 'completed'; if (a.stage === 'interview' && ev.recommendation !== 'additional_round') setStage(m, a, 'final_review', 'Scorecard submitted');
      logEvent(m, { candidateId: a.candidateId, applicationId: a.id, field: 'evaluation', to: ev.recommendation, action: `Feedback submitted (${ev.score ?? '—'} / 5)` }); }
    m.db.followUps.filter(f => f.ruleKey === `feedback:${id}`).forEach(f => Object.assign(f, { status: 'completed', completedAt: now(), outcome: 'Feedback submitted' }));
    logActivity(m, 'feedback', `Submitted evaluation scorecard — ${iv.candidateName} (${ev.score ?? '—'} / 5)`);
    return { ok: true };
  }),

  /* ---------- Follow-ups ---------- */
  followUps: () => call<FollowUp[]>(() => apiClient.get('/hr/follow-ups'), m => m.db.followUps),
  createFollowUp: (f: Omit<FollowUp, 'id' | 'status' | 'source'>) => call<FollowUp>(() => apiClient.post('/hr/follow-ups', f), m => { const r: FollowUp = { ...f, id: uid('f'), status: 'pending', source: 'manual' }; m.db.followUps.unshift(r); return r; }),
  completeFollowUp: (id: string, outcome: string, next?: string) => call(() => apiClient.post(`/hr/follow-ups/${id}/complete`, { outcome, next }), m => {
    const f = m.db.followUps.find(x => x.id === id)!; Object.assign(f, { status: 'completed', completedAt: now(), outcome });
    if (next) m.db.followUps.unshift({ ...f, id: uid('f'), status: 'pending', source: 'manual', dueAt: next, remarks: `After: ${outcome}`, completedAt: undefined, outcome: undefined, ruleKey: undefined });
    logActivity(m, 'followup', `Follow-up done — ${f.candidateName}`); return { ok: true };
  }),

  /* ---------- Offers ---------- */
  offers: () => call<Offer[]>(() => apiClient.get('/hr/offers'), m => m.db.offers),
  saveOffer: (o: Partial<Offer> & { applicationId: string }) => call<Offer>(() => (o.id ? apiClient.put(`/hr/offers/${o.id}`, o) : apiClient.post('/hr/offers', o)), m => {
    if (o.id) { const x = m.db.offers.find(y => y.id === o.id)!; if (!['draft', 'negotiation'].includes(x.status)) throw fail('Only a draft or a negotiated offer can be edited'); Object.assign(x, o, { version: x.version + 1, status: 'draft' }); x.history.push({ at: now(), by: m.ME, action: `Revised (v${x.version})` }); return x; }
    const a = m.db.apps.find(x => x.id === o.applicationId)!; const c = m.db.candidates.find(x => x.id === a.candidateId)!;
    const row = { ...(o as Offer), id: uid('o'), offerNo: `QP-OFR-${String(m.db.offers.length + 1).padStart(4, '0')}`, candidateId: c.id, candidateName: c.name, jobId: a.jobId, jobTitle: a.jobTitle, status: 'draft' as OfferStatus, version: 1, createdAt: now(), createdBy: m.ME, history: [{ at: now(), by: m.ME, action: 'Draft created' }] };
    m.db.offers.unshift(row); a.offerStatus = 'draft'; setStage(m, a, 'offer'); logActivity(m, 'offer', `Created offer draft — ${c.name}`); return row;
  }),
  /** submit → pending_approval (HR) · approve/reject (Admin) · release (explicit send) · accepted / declined / negotiation (candidate response recorded by HR) */
  offerAction: (id: string, action: 'submit' | 'approve' | 'reject' | 'release' | 'accepted' | 'declined' | 'negotiation' | 'withdraw' | 'expire', note?: string) =>
    call(() => apiClient.post(`/hr/offers/${id}/${action}`, { note }), m => {
      const o = m.db.offers.find(x => x.id === id)!; const a = m.db.apps.find(x => x.id === o.applicationId);
      const allowed: Record<string, OfferStatus[]> = { submit: ['draft'], approve: ['pending_approval'], reject: ['pending_approval'], release: ['approved'], accepted: ['released', 'awaiting_response', 'negotiation'], declined: ['released', 'awaiting_response', 'negotiation'], negotiation: ['released', 'awaiting_response'], withdraw: ['draft', 'pending_approval', 'approved', 'released', 'awaiting_response', 'negotiation'], expire: ['released', 'awaiting_response'] };
      if (!allowed[action].includes(o.status)) throw fail(`Cannot ${action} an offer that is ${o.status.replace(/_/g, ' ')}`);
      const to: Record<string, OfferStatus> = { submit: 'pending_approval', approve: 'approved', reject: 'draft', release: 'awaiting_response', accepted: 'accepted', declined: 'declined', negotiation: 'negotiation', withdraw: 'withdrawn', expire: 'expired' };
      o.status = to[action]; o.history.push({ at: now(), by: m.ME, action: action === 'release' ? 'Released to candidate' : action, note });
      if (a) { a.offerStatus = o.status; logEvent(m, { candidateId: a.candidateId, applicationId: a.id, field: 'offer', to: o.status, action: `Offer ${action}`, remarks: note });
        if (action === 'release') autoFollowUp(m, `offer:${id}`, { candidateId: a.candidateId, candidateName: o.candidateName, jobTitle: o.jobTitle, type: 'offer_acceptance', dueAt: new Date(Date.now() + 2 * 86400000).toISOString(), priority: 'high', assignedHr: m.ME, channel: 'call', remarks: 'Offer released — get a response' });
        if (action === 'accepted') { setStage(m, a, 'onboarding'); a.joiningStatus = 'pending';
          if (!m.db.onboarding.some(x => x.applicationId === a.id)) m.db.onboarding.unshift({ id: uid('ob'), candidateId: a.candidateId, candidateName: o.candidateName, applicationId: a.id, jobTitle: o.jobTitle, department: o.department, source: a.source, recruiter: m.ME,
            joiningDate: new Date(o.joiningDate).toISOString(), status: 'pending', designation: o.designation, manager: o.manager, teamLeader: o.manager, employmentType: o.employmentType, compensation: o.fixedPay, workMode: o.workMode,
            checklist: { offer: true, docs: false, verify: false, account: false, department: false, leader: false, training: false, trainingDone: false }, postJoin: [] }); }
        if (action === 'declined' || action === 'withdraw') setStage(m, a, 'withdrawn', note); }
      logActivity(m, 'offer', `Offer ${action} — ${o.candidateName}`); return { ok: true };
    }),

  /* ---------- Onboarding ---------- */
  onboarding: () => call<Onboarding[]>(() => apiClient.get('/hr/onboarding'), m => m.db.onboarding),
  saveOnboarding: (id: string, patch: Partial<Onboarding>) => call<Onboarding>(() => apiClient.put(`/hr/onboarding/${id}`, patch), m => {
    const o = m.db.onboarding.find(x => x.id === id)!; Object.assign(o, patch);
    const a = m.db.apps.find(x => x.id === o.applicationId);
    if (patch.status) { if (a) { a.joiningStatus = patch.status; if (patch.status === 'joined') setStage(m, a, 'joined'); if (patch.status === 'dropped' || patch.status === 'no_show') setStage(m, a, 'withdrawn', patch.dropReason); }
      if (patch.status === 'joined') { const base = new Date(o.joiningDate); o.postJoin = ([['3d', '3-day check-in', 3], ['7d', '7-day feedback', 7], ['15d', '15-day feedback', 15], ['30d', '30-day retention', 30]] as const).map(([k, l, n]) => ({ key: k, label: l, dueAt: new Date(base.getTime() + n * 86400000).toISOString(), done: false }));
        logActivity(m, 'onboarding', `${o.candidateName} joined as ${o.designation}`); } }
    return o;
  }),

  /* ---------- People ---------- */
  employees: () => call<Employee[]>(() => apiClient.get('/hr/employees'), m => m.db.employees),
  attendance: (date: string) => call<AttendanceRow[]>(() => apiClient.get('/hr/attendance', { params: { date } }), m => m.db.attendance.filter(r => r.date === date)),
  leaves: () => call<LeaveRequest[]>(() => apiClient.get('/hr/leaves'), m => m.db.leaves),
  decideLeave: (id: string, status: 'approved' | 'rejected', note: string) => call(() => apiClient.post(`/hr/leaves/${id}/decision`, { status, note }), m => { const l = m.db.leaves.find(x => x.id === id)!; l.status = status; return { ok: true }; }),

  /* ---------- Communication, reports, tasks, performance ---------- */
  calls: (candidateId?: string) => call<CallLog[]>(() => apiClient.get('/hr/communications', { params: { candidateId } }), m => m.db.calls.filter(c => !candidateId || c.candidateId === candidateId)),
  templates: () => call<Template[]>(() => apiClient.get('/hr/templates'), m => m.db.templates),
  saveTemplate: (t: Template) => call(() => (t.id ? apiClient.put(`/hr/templates/${t.id}`, t) : apiClient.post('/hr/templates', t)), m => { if (t.id) Object.assign(m.db.templates.find(x => x.id === t.id)!, t); else m.db.templates.push({ ...t, id: uid('t') }); return { ok: true }; }),
  reports: () => call<DailyReport[]>(() => apiClient.get('/hr/daily-reports'), m => [...m.db.reports].sort((a, b) => b.date.localeCompare(a.date))),
  /** System-recorded metrics for the day, computed by the server from CRM records — HR never types these. */
  reportDraft: (date: string) => call<DailyReport>(() => apiClient.get('/hr/daily-reports/draft', { params: { date } }), m => {
    const existing = m.db.reports.find(r => r.date === date); if (existing && existing.recruitment.length) return existing;
    const sameDay = (iso?: string | null) => !!iso && iso.slice(0, 10) === date;
    const ups = m.db.updates.filter(u => u.date === date);
    const ivs = m.db.interviews;
    const base: DailyReport = existing || { id: uid('r'), date, status: 'draft', by: m.ME, manual: { completed: '', challenges: '', pending: '', support: '', tomorrow: '', remarks: '' }, corrections: [], recruitment: [], activity: [] };
    base.recruitment = [
      { key: 'received', label: 'Applications received', value: ups.length ? ups.reduce((a, u) => a + u.newApps, 0) : null, source: 'self' },
      { key: 'reviewed', label: 'Applications reviewed', value: ups.length ? ups.reduce((a, u) => a + u.reviewedToday, 0) : null, source: 'self' },
      { key: 'added', label: 'Candidates added', value: m.db.apps.filter(a => sameDay(a.appliedAt)).length, source: 'system' },
      { key: 'contacted', label: 'Candidates contacted', value: new Set(m.db.calls.filter(c => sameDay(c.at)).map(c => c.candidateId)).size, source: 'system' },
      { key: 'shortlisted', label: 'Candidates shortlisted', value: m.db.events.filter(e => sameDay(e.at) && e.to === 'shortlisted').length, source: 'system' },
      { key: 'scheduled', label: 'Interviews scheduled', value: ivs.filter(i => sameDay(i.createdAt)).length, source: 'system' },
      { key: 'conducted', label: 'Interviews conducted', value: ivs.filter(i => sameDay(i.actualStart)).length, source: 'system' },
      { key: 'selected', label: 'Candidates selected', value: m.db.events.filter(e => sameDay(e.at) && e.to === 'selected').length, source: 'system' },
      { key: 'offers', label: 'Offers released', value: m.db.offers.filter(o => o.history.some(h => h.action === 'Released to candidate' && sameDay(h.at))).length, source: 'system' },
      { key: 'joined', label: 'Candidates joined', value: m.db.onboarding.filter(o => o.status === 'joined' && sameDay(o.joiningDate)).length, source: 'system' },
    ];
    const dayCalls = m.db.calls.filter(c => sameDay(c.at) && c.channel === 'call'); const talk = dayCalls.reduce((a, c) => a + (c.durationSec || 0), 0);
    base.activity = [
      { key: 'login', label: 'Login time', value: '09:41 AM', source: 'system' }, { key: 'last', label: 'Last active', value: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }), source: 'system' },
      { key: 'active', label: 'Active working duration', value: '5h 12m', source: 'system' }, { key: 'calls', label: 'Total calls', value: String(dayCalls.length), source: 'integration' },
      { key: 'connected', label: 'Connected calls', value: String(dayCalls.filter(c => c.durationSec).length), source: 'integration' }, { key: 'talk', label: 'Total talk time', value: `${Math.floor(talk / 60)}m`, source: 'integration' },
      { key: 'messages', label: 'Messages sent', value: null, source: 'pending' }, { key: 'emails', label: 'Emails sent', value: null, source: 'pending' },
      { key: 'fuDone', label: 'Follow-ups completed', value: String(m.db.followUps.filter(f => sameDay(f.completedAt)).length), source: 'system' },
      { key: 'fuOverdue', label: 'Overdue follow-ups', value: String(m.db.followUps.filter(f => f.status === 'pending' && new Date(f.dueAt) < new Date(new Date().setHours(0, 0, 0, 0))).length), source: 'system' },
    ];
    return base;
  }),
  saveReport: (r: DailyReport, submit: boolean) => call(() => apiClient.post('/hr/daily-reports', { ...r, submit }), m => {
    const ex = m.db.reports.find(x => x.date === r.date);
    if (ex && ex.status === 'submitted') { ex.corrections.push({ at: now(), by: m.ME, note: 'Edited after submission' }); Object.assign(ex, { manual: r.manual }); }
    else if (ex) Object.assign(ex, r, { status: submit ? 'submitted' : 'draft', submittedAt: submit ? now() : undefined });
    else m.db.reports.unshift({ ...r, status: submit ? 'submitted' : 'draft', submittedAt: submit ? now() : undefined });
    if (submit) logActivity(m, 'report', 'Submitted daily report'); return { ok: true };
  }),
  tasks: () => call<HrTask[]>(() => apiClient.get('/hr/tasks'), m => buildTasks(m)),
  performance: () => call<HrPerformance>(() => apiClient.get('/hr/performance'), m => m.mockPerformance()),

  /* ---------- Admin monitoring ---------- */
  admin: {
    members: () => call<HrMember[]>(() => apiClient.get('/admin/hr/members'), m => m.mockMembers()),
    activity: () => call<ActivityEvent[]>(() => apiClient.get('/admin/hr/activity'), m => m.db.activity),
    alerts: () => call<RecruitAlert[]>(() => apiClient.get('/admin/hr/alerts'), m => m.db.alerts),
    alertAction: (id: string, status: RecruitAlert['status'], remarks: string) => call(() => apiClient.post(`/admin/hr/alerts/${id}`, { status, remarks }), m => { Object.assign(m.db.alerts.find(a => a.id === id)!, { status, remarks }); return { ok: true }; }),
    settings: () => call<HrSettings>(() => apiClient.get('/admin/hr/settings'), m => m.db.settings),
    saveSettings: (s: HrSettings) => call(() => apiClient.put('/admin/hr/settings', s), m => { m.db.settings = s; return { ok: true }; }),
    adjustScore: (memberId: string, score: number, reason: string) => call(() => apiClient.post(`/admin/hr/members/${memberId}/score-adjustment`, { score, reason }), () => ({ ok: true })),
  },
};

/* ---------- dashboard & task builders (sample mode) ---------- */
function buildDashboard(m: M, f: { department?: string; jobId?: string; source?: string }): HrDashboard {
  const J = m.db.jobs.filter(j => (!f.department || j.department === f.department) && (!f.jobId || j.id === f.jobId) && (!f.source || j.platform === f.source));
  const ids = new Set(J.map(j => j.id));
  const A = m.db.apps.filter(a => ids.has(a.jobId) && (!f.source || a.source === f.source));
  const I = m.db.interviews.filter(i => A.some(a => a.id === i.applicationId));
  const today = new Date().toISOString().slice(0, 10);
  const active = J.filter(j => ['published', 'actively_hiring'].includes(j.status));
  const joined = A.filter(a => a.stage === 'joined').length;
  const vac = active.reduce((s, j) => s + j.vacancies, 0);
  const filledByJob = (j: JobOpening) => A.filter(a => a.jobId === j.id && a.stage === 'joined').length;
  const received = J.reduce((s, j) => s + j.apps.received, 0), reviewed = J.reduce((s, j) => s + j.apps.reviewed, 0);
  const offersReleased = m.db.offers.filter(o => ids.has(o.jobId) && ['released', 'awaiting_response', 'accepted', 'declined', 'negotiation'].includes(o.status)).length;
  const offersAccepted = m.db.offers.filter(o => ids.has(o.jobId) && o.status === 'accepted').length + A.filter(a => ['onboarding', 'joined'].includes(a.stage)).length;
  const daysInMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
  const pendingFu = m.db.followUps.filter(x => x.status === 'pending');
  const sod = new Date(); sod.setHours(0, 0, 0, 0);
  const deptMap = new Map<string, { required: number; filled: number }>();
  J.forEach(j => { const d = deptMap.get(j.department) || { required: 0, filled: 0 }; d.required += j.vacancies; d.filled += filledByJob(j); deptMap.set(j.department, d); });
  return {
    overview: { activeJobs: active.length, vacancies: vac, filled: joined, remaining: Math.max(0, vac - joined), received, reviewed, added: A.length, contacted: A.filter(a => a.contact !== 'not_contacted').length },
    interviews: { today: I.filter(i => i.start.slice(0, 10) === today).length, upcoming: I.filter(i => new Date(i.start) > new Date() && ['scheduled', 'confirmed', 'awaiting_confirmation'].includes(i.status)).length,
      conducted: I.filter(i => ['completed', 'feedback_pending'].includes(i.status)).length, rescheduled: I.filter(i => i.status === 'rescheduled').length, noShow: I.filter(i => i.status === 'no_show').length,
      pendingFeedback: I.filter(i => i.status === 'feedback_pending').length, selected: A.filter(a => ['selected', 'offer', 'onboarding', 'joined'].includes(a.stage)).length, rejected: A.filter(a => a.stage === 'rejected').length },
    hiring: { offersReleased, offersAccepted, joined, joiningPending: A.filter(a => a.stage === 'onboarding').length, dropouts: m.db.onboarding.filter(o => o.status === 'dropped' || o.status === 'no_show').length, target: m.db.settings.hiringTargetMonthly, retention30: null },
    funnel: [
      { key: 'received', label: 'Applications received', value: received, kind: 'aggregate' }, { key: 'reviewed', label: 'Applications reviewed', value: reviewed, kind: 'aggregate' },
      { key: 'shortlisted', label: 'Shortlisted', value: A.filter(a => !['new', 'screening', 'screened'].includes(a.stage)).length, kind: 'crm', to: '/admin/hr/candidates?tab=shortlisted' },
      { key: 'contacted', label: 'Contacted', value: A.filter(a => a.contact !== 'not_contacted').length, kind: 'crm', to: '/admin/hr/candidates?tab=contacted' },
      { key: 'scheduled', label: 'Interviews scheduled', value: I.length, kind: 'crm', to: '/admin/hr/interviews' },
      { key: 'conducted', label: 'Interviews conducted', value: I.filter(i => ['completed', 'feedback_pending'].includes(i.status)).length, kind: 'crm', to: '/admin/hr/interviews?tab=completed' },
      { key: 'selected', label: 'Selected', value: A.filter(a => ['selected', 'offer', 'onboarding', 'joined'].includes(a.stage)).length, kind: 'crm', to: '/admin/hr/candidates?tab=selected' },
      { key: 'offers', label: 'Offers released', value: offersReleased + offersAccepted, kind: 'crm', to: '/admin/hr/offers' },
      { key: 'accepted', label: 'Offers accepted', value: offersAccepted, kind: 'crm', to: '/admin/hr/offers?tab=accepted' },
      { key: 'joined', label: 'Joined', value: joined, kind: 'crm', to: '/admin/hr/onboarding?tab=joined' },
    ],
    activity: Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (13 - i)); const k = d.toISOString().slice(0, 10);
      const ups = m.db.updates.filter(u => u.date === k);
      return { date: k, reviewed: ups.reduce((s, u) => s + u.reviewedToday, 0) || Math.round(20 + Math.sin(i) * 8 + i), contacted: m.db.calls.filter(c => c.at.slice(0, 10) === k).length || Math.round(6 + Math.cos(i) * 3),
        interviews: I.filter(x => x.actualStart?.slice(0, 10) === k).length, offers: Math.round(Math.max(0, Math.sin(i / 2))), joined: m.db.onboarding.filter(o => o.status === 'joined' && o.joiningDate.slice(0, 10) === k).length }; }),
    departments: [...deptMap.entries()].map(([name, v]) => ({ name: name as JobOpening['department'], ...v })),
    todayInterviews: I.filter(i => i.start.slice(0, 10) === today).sort((a, b) => a.start.localeCompare(b.start)),
    queue: [
      { key: 'soon', label: 'Interviews starting within 1 hour', count: I.filter(i => { const t = new Date(i.start).getTime() - Date.now(); return t > 0 && t < 3600000; }).length, to: '/admin/hr/interviews?tab=today', tone: 'critical' },
      { key: 'overdue', label: 'Overdue follow-ups', count: pendingFu.filter(x => new Date(x.dueAt) < sod).length, to: '/admin/hr/follow-ups?tab=overdue', tone: 'critical' },
      { key: 'feedback', label: 'Pending interview feedback', count: I.filter(i => i.status === 'feedback_pending').length, to: '/admin/hr/interviews?tab=feedback', tone: 'warning' },
      { key: 'uncontacted', label: 'Shortlisted, not contacted', count: A.filter(a => a.stage === 'shortlisted' && a.contact === 'not_contacted').length, to: '/admin/hr/candidates?tab=shortlisted', tone: 'warning' },
      { key: 'approval', label: 'Offers pending approval', count: m.db.offers.filter(o => o.status === 'pending_approval').length, to: '/admin/hr/offers?tab=pending_approval', tone: 'neutral' },
      { key: 'joining', label: 'Joining confirmations', count: m.db.onboarding.filter(o => ['pending', 'docs_pending'].includes(o.status)).length, to: '/admin/hr/onboarding', tone: 'neutral' },
      { key: 'updates', label: 'Missing daily job updates', count: active.filter(j => !j.lastUpdateAt || Date.now() - new Date(j.lastUpdateAt).getTime() > 30 * 3600000).length, to: '/admin/hr/jobs?tab=active', tone: 'warning' },
      { key: 'deadline', label: 'Hiring deadlines within 7 days', count: active.filter(j => (new Date(j.hiringDeadline).getTime() - Date.now()) / 86400000 < 7).length, to: '/admin/hr/jobs?tab=active', tone: 'neutral' },
    ],
    jobs: active,
    pendingActions: [
      { key: 'review', label: 'Applications pending review', count: Math.max(0, received - reviewed), to: '/admin/hr/jobs?tab=active' },
      { key: 'confirm', label: 'Interviews awaiting confirmation', count: I.filter(i => i.status === 'awaiting_confirmation').length, to: '/admin/hr/interviews?tab=upcoming' },
      { key: 'hold', label: 'Candidates on hold', count: A.filter(a => a.stage === 'on_hold').length, to: '/admin/hr/candidates?tab=on_hold' },
      { key: 'docs', label: 'Documentation pending', count: m.db.onboarding.filter(o => o.status === 'docs_pending' || !o.checklist.docs).length, to: '/admin/hr/onboarding?tab=docs' },
    ],
    daysLeftInMonth: daysInMonth - new Date().getDate(),
  };
}

function buildTasks(m: M): HrTask[] {
  const t: HrTask[] = [];
  m.db.interviews.filter(i => i.status === 'feedback_pending').forEach(i => t.push({ id: `tf${i.id}`, title: `Submit feedback — ${i.candidateName}`, detail: `${i.round} · ${i.jobTitle}`, dueAt: new Date(new Date(i.start).getTime() + 86400000).toISOString(), priority: 'high', kind: 'feedback', to: `/admin/hr/interviews?open=${i.id}`, done: false }));
  m.db.interviews.filter(i => i.status === 'awaiting_confirmation').forEach(i => t.push({ id: `tc${i.id}`, title: `Confirm interview — ${i.candidateName}`, detail: `${i.round} on ${new Date(i.start).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}`, dueAt: i.start, priority: 'medium', kind: 'interview', to: `/admin/hr/interviews?open=${i.id}`, done: false }));
  m.db.followUps.filter(f => f.status === 'pending').forEach(f => t.push({ id: `tu${f.id}`, title: `Follow up — ${f.candidateName}`, detail: f.remarks, dueAt: f.dueAt, priority: f.priority, kind: 'followup', to: '/admin/hr/follow-ups', done: false }));
  m.db.offers.filter(o => o.status === 'approved').forEach(o => t.push({ id: `to${o.id}`, title: `Release approved offer — ${o.candidateName}`, detail: o.jobTitle, dueAt: new Date().toISOString(), priority: 'high', kind: 'offer', to: '/admin/hr/offers?tab=approved', done: false }));
  m.db.jobs.filter(j => ['published', 'actively_hiring'].includes(j.status) && (!j.lastUpdateAt || Date.now() - new Date(j.lastUpdateAt).getTime() > 30 * 3600000)).forEach(j => t.push({ id: `tj${j.id}`, title: `Submit daily update — ${j.title}`, detail: j.jobCode, dueAt: new Date().toISOString(), priority: 'medium', kind: 'report', to: `/admin/hr/jobs?update=${j.id}`, done: false }));
  if (!m.db.reports.some(r => r.date === new Date().toISOString().slice(0, 10) && r.status === 'submitted')) t.push({ id: 'trep', title: 'Submit today’s daily work report', detail: 'Before you log out', dueAt: new Date(new Date().setHours(19, 0, 0, 0)).toISOString(), priority: 'medium', kind: 'report', to: '/admin/hr/reports?tab=daily', done: false });
  return t.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}
