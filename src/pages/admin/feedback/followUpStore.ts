import { getToken, getEmployeeFromToken, getUserFromToken } from '../../../utils/session';

/* Support follow-ups on answered seller feedback.
   TODO(backend): store these on the server instead of this browser, e.g.
     GET  /feedback/admin/:id/follow-ups            → { followUps: FollowUp[] }
     POST /feedback/admin/:id/follow-ups { method, outcome, remark, nextFollowUpAt }  → { followUp }
   and return `latestFollowUp` on each row of GET /feedback/admin. Until then they live in localStorage
   and are only visible on this browser. */

export type ContactMethod = 'call' | 'whatsapp' | 'email';
export type FollowUpOutcome = 'connected' | 'no_answer' | 'callback' | 'resolved';

export type FollowUp = {
  id: string;
  method: ContactMethod;
  outcome: FollowUpOutcome;
  remark: string;
  nextFollowUpAt: string | null;
  agent: string;
  at: string;
};

export const METHOD_LABEL: Record<ContactMethod, string> = { call: 'Call', whatsapp: 'WhatsApp', email: 'Email' };

export const OUTCOME: Record<FollowUpOutcome, { label: string; cls: string }> = {
  connected: { label: 'Connected', cls: 'bg-[#E6F9F2] text-[#047857]' },
  no_answer: { label: 'No answer', cls: 'bg-[#F1F5F9] text-[#475569]' },
  callback: { label: 'Callback scheduled', cls: 'bg-[#FFF7ED] text-[#C2410C]' },
  resolved: { label: 'Resolved', cls: 'bg-[#DCFCE7] text-[#15803D]' },
};

const KEY = 'qp_feedback_followups_v1';

function readAll(): Record<string, FollowUp[]> {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; }
}

export function getFollowUps(feedbackId: string): FollowUp[] {
  return readAll()[feedbackId] || [];
}

export function addFollowUp(feedbackId: string, f: FollowUp) {
  const all = readAll();
  all[feedbackId] = [f, ...(all[feedbackId] || [])];
  localStorage.setItem(KEY, JSON.stringify(all));
}

export function currentAgent(): string {
  const t = getToken();
  if (!t) return 'Support team';
  const emp = getEmployeeFromToken(t);
  const u = getUserFromToken(t);
  return emp?.name || emp?.fullName || u?.name || u?.fullname || u?.email || 'Support team';
}

export const fmtWhen = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }) : '—';

