import type { Decision, Department, Disposition, HrSettings, InterviewStatus, JobStatus, JoiningStatus, Mode, OfferStatus, Platform, Recommendation, Source, Stage } from './types';
export { inr, num, pct, fmtDate, fmtDateTime, ago } from '../kam/rules';

/* Labels, the recruitment state machine, scorecard templates and the daily-update arithmetic.
   The backend is expected to enforce the same transitions (HR_API_REQUIREMENTS.md §Status rules). */

export const DEFAULT_HR_SETTINGS: HrSettings = {
  hiringTargetMonthly: 20, contactWithinHours: 24, feedbackWithinHours: 24, offerResponseDays: 3, pendingReviewThreshold: 50,
  weights: { hiring: 30, retention: 20, screening: 15, coordination: 10, followUps: 10, accuracy: 10, attendance: 5 },
};

export const DEPARTMENTS: Department[] = ['Sales', 'Operations', 'KAM', 'Development', 'HR', 'Customer Support', 'Finance', 'Marketing'];
export const PLATFORM_LABEL: Record<Platform, string> = { unstop: 'Unstop', linkedin: 'LinkedIn', internshala: 'Internshala', referral: 'Referral', career_site: 'Career website', other: 'Other' };
export const SOURCE_LABEL: Record<Source, string> = { ...PLATFORM_LABEL, walk_in: 'Walk-in' };
export const EMP_TYPE_LABEL = { internship: 'Internship', full_time: 'Full time', part_time: 'Part time', contract: 'Contract' } as const;
export const WORK_MODE_LABEL = { remote: 'Remote', on_site: 'On site', hybrid: 'Hybrid' } as const;
export const COMP_LABEL = { fixed: 'Fixed', performance: 'Performance based', fixed_incentive: 'Fixed + incentives', unpaid: 'Unpaid' } as const;
export const MODE_LABEL: Record<Mode, string> = { phone: 'Phone call', meet: 'Google Meet', teams: 'Microsoft Teams', zoom: 'Zoom', in_person: 'In person' };
export const ROUNDS = ['HR Screening', 'Initial Interview', 'Technical Round', 'Practical Assessment', 'Communication Round', 'Managerial Round', 'Final Interview'];

type Meta = { label: string; tone: Tone };
export type Tone = 'green' | 'teal' | 'amber' | 'orange' | 'red' | 'slate' | 'violet' | 'grey';
export const TONE_CLS: Record<Tone, string> = {
  green: 'bg-[#ECFDF5] text-[#047857]', teal: 'bg-[#F0FDFA] text-[#0F766E]', amber: 'bg-[#FFFBEB] text-[#B45309]', orange: 'bg-[#FFF7ED] text-[#C2410C]',
  red: 'bg-[#FEF2F2] text-[#B91C1C]', slate: 'bg-[#E2E8F0] text-[#334155]', violet: 'bg-[#F5F3FF] text-[#6D28D9]', grey: 'bg-[#F1F5F9] text-[#475569]',
};
export const TONE_HEX: Record<Tone, string> = { green: '#00A86B', teal: '#0EA5A4', amber: '#F59E0B', orange: '#F97316', red: '#EF4444', slate: '#475569', violet: '#8B5CF6', grey: '#94A3B8' };

export const JOB_STATUS: Record<JobStatus, Meta> = {
  draft: { label: 'Draft', tone: 'grey' }, published: { label: 'Published', tone: 'teal' }, actively_hiring: { label: 'Actively hiring', tone: 'green' },
  applications_closed: { label: 'Applications closed', tone: 'slate' }, on_hold: { label: 'On hold', tone: 'amber' }, completed: { label: 'Hiring completed', tone: 'green' },
  expired: { label: 'Expired', tone: 'red' }, cancelled: { label: 'Cancelled', tone: 'grey' },
};
export const STAGE: Record<Stage, Meta> = {
  new: { label: 'Newly added', tone: 'grey' }, screening: { label: 'Under screening', tone: 'teal' }, screened: { label: 'Screening completed', tone: 'teal' },
  shortlisted: { label: 'Shortlisted', tone: 'violet' }, interview: { label: 'Interview process', tone: 'amber' }, final_review: { label: 'Final review', tone: 'amber' },
  selected: { label: 'Selected', tone: 'green' }, offer: { label: 'Offer process', tone: 'green' }, onboarding: { label: 'Onboarding', tone: 'green' },
  joined: { label: 'Joined', tone: 'green' }, on_hold: { label: 'On hold', tone: 'orange' }, rejected: { label: 'Rejected', tone: 'red' }, withdrawn: { label: 'Withdrawn', tone: 'slate' },
};
export const DISPOSITION: Record<Disposition, Meta> = {
  not_contacted: { label: 'Not contacted', tone: 'grey' }, connected: { label: 'Connected', tone: 'green' }, no_answer: { label: 'No answer', tone: 'amber' },
  busy: { label: 'Busy', tone: 'amber' }, switched_off: { label: 'Switched off', tone: 'amber' }, invalid_number: { label: 'Invalid number', tone: 'red' },
  callback: { label: 'Callback requested', tone: 'teal' }, whatsapp_sent: { label: 'WhatsApp sent', tone: 'teal' }, email_sent: { label: 'Email sent', tone: 'teal' },
  interested: { label: 'Interested', tone: 'green' }, not_interested: { label: 'Not interested', tone: 'red' }, already_employed: { label: 'Already employed', tone: 'slate' },
  salary_mismatch: { label: 'Salary mismatch', tone: 'orange' }, availability_issue: { label: 'Availability issue', tone: 'orange' },
};
export const INTERVIEW_STATUS: Record<InterviewStatus, Meta> = {
  not_scheduled: { label: 'Not scheduled', tone: 'grey' }, scheduled: { label: 'Scheduled', tone: 'teal' }, awaiting_confirmation: { label: 'Awaiting confirmation', tone: 'amber' },
  confirmed: { label: 'Confirmed', tone: 'green' }, in_progress: { label: 'In progress', tone: 'violet' }, completed: { label: 'Completed', tone: 'green' },
  feedback_pending: { label: 'Feedback pending', tone: 'orange' }, rescheduled: { label: 'Rescheduled', tone: 'amber' }, no_show: { label: 'No show', tone: 'red' },
  interviewer_unavailable: { label: 'Interviewer unavailable', tone: 'orange' }, cancelled_candidate: { label: 'Cancelled by candidate', tone: 'slate' },
  cancelled_company: { label: 'Cancelled by company', tone: 'slate' }, technical_issue: { label: 'Technical issue', tone: 'orange' },
};
export const DECISION: Record<Decision, Meta> = {
  pending: { label: 'Pending evaluation', tone: 'grey' }, strongly_recommended: { label: 'Strongly recommended', tone: 'green' }, recommended: { label: 'Recommended', tone: 'green' },
  next_round: { label: 'Next round', tone: 'teal' }, on_hold: { label: 'On hold', tone: 'orange' }, selected: { label: 'Selected', tone: 'green' }, rejected: { label: 'Rejected', tone: 'red' },
};
export const OFFER_STATUS: Record<OfferStatus, Meta> = {
  not_initiated: { label: 'Not initiated', tone: 'grey' }, draft: { label: 'Draft', tone: 'grey' }, pending_approval: { label: 'Pending approval', tone: 'amber' },
  approved: { label: 'Approved', tone: 'teal' }, released: { label: 'Released', tone: 'violet' }, awaiting_response: { label: 'Awaiting response', tone: 'amber' },
  accepted: { label: 'Accepted', tone: 'green' }, declined: { label: 'Declined', tone: 'red' }, negotiation: { label: 'Negotiation requested', tone: 'orange' },
  expired: { label: 'Expired', tone: 'slate' }, withdrawn: { label: 'Withdrawn', tone: 'slate' },
};
export const JOINING_STATUS: Record<JoiningStatus, Meta> = {
  na: { label: 'Not applicable', tone: 'grey' }, pending: { label: 'Joining pending', tone: 'amber' }, confirmed: { label: 'Joining confirmed', tone: 'teal' },
  docs_pending: { label: 'Documentation pending', tone: 'orange' }, rescheduled: { label: 'Joining rescheduled', tone: 'amber' }, joined: { label: 'Joined', tone: 'green' },
  no_show: { label: 'Joining no show', tone: 'red' }, dropped: { label: 'Dropped out', tone: 'red' },
};
export const RECOMMENDATION: Record<Recommendation, Meta> = {
  strong_hire: { label: 'Strong hire', tone: 'green' }, hire: { label: 'Hire', tone: 'green' }, additional_round: { label: 'Additional round', tone: 'teal' },
  on_hold: { label: 'On hold', tone: 'orange' }, do_not_hire: { label: 'Do not hire', tone: 'red' },
};

/* ---------- State machine: which candidate actions are valid in which stage ---------- */
export type CandidateAction = 'contact' | 'screen' | 'shortlist' | 'schedule' | 'hold' | 'resume' | 'reject' | 'select' | 'offer' | 'withdraw' | 'reopen' | 'followup' | 'note';
const ACTIONS: Record<Stage, CandidateAction[]> = {
  new: ['contact', 'screen', 'shortlist', 'hold', 'reject', 'followup', 'note'],
  screening: ['contact', 'shortlist', 'hold', 'reject', 'followup', 'note'],
  screened: ['contact', 'shortlist', 'hold', 'reject', 'followup', 'note'],
  shortlisted: ['contact', 'schedule', 'hold', 'reject', 'withdraw', 'followup', 'note'],
  interview: ['contact', 'schedule', 'select', 'hold', 'reject', 'withdraw', 'followup', 'note'],
  final_review: ['contact', 'select', 'hold', 'reject', 'withdraw', 'followup', 'note'],
  selected: ['contact', 'offer', 'hold', 'withdraw', 'followup', 'note'],
  offer: ['contact', 'withdraw', 'followup', 'note'],
  onboarding: ['contact', 'followup', 'note'],
  joined: ['note'],
  on_hold: ['contact', 'resume', 'reject', 'followup', 'note'],
  rejected: ['reopen', 'note'],
  withdrawn: ['reopen', 'note'],
};
export const actionsFor = (s: Stage) => ACTIONS[s];
export const canDo = (s: Stage, a: CandidateAction) => ACTIONS[s].includes(a);

/** Interview actions shown for each interview status */
export type InterviewAction = 'confirm' | 'remind' | 'reschedule' | 'cancel' | 'join' | 'start' | 'no_show' | 'end' | 'complete' | 'feedback' | 'summary' | 'next_round' | 'offer' | 'followup' | 'close';
export function interviewActions(st: InterviewStatus, hasLink: boolean): InterviewAction[] {
  switch (st) {
    case 'scheduled': case 'awaiting_confirmation': return ['confirm', 'remind', 'reschedule', 'cancel'];
    case 'confirmed': return [...(hasLink ? ['join' as const] : []), 'start', 'complete', 'reschedule', 'no_show'];
    case 'in_progress': return ['end'];
    case 'completed': return ['feedback', 'summary'];
    case 'feedback_pending': return ['feedback'];
    case 'no_show': return ['reschedule', 'followup', 'close'];
    case 'rescheduled': case 'interviewer_unavailable': case 'technical_issue': return ['reschedule', 'cancel'];
    default: return ['summary'];
  }
}

/* ---------- Scorecards ---------- */
export const SCORECARDS: Record<Department, string[]> = {
  Sales: ['Communication skills', 'Listening skills', 'Sales pitch', 'Objection handling', 'Customer handling', 'Product understanding', 'Learning ability', 'Role availability'],
  Operations: ['Communication', 'Problem solving', 'Attention to detail', 'Customer handling', 'Escalation management', 'Logistics understanding', 'Decision making'],
  KAM: ['Client relationship management', 'Negotiation skills', 'Seller retention strategy', 'Business understanding', 'Analytical skills', 'Conflict resolution', 'Communication'],
  Development: ['Technical fundamentals', 'Programming knowledge', 'Problem solving', 'Code quality', 'Debugging', 'Project understanding', 'System design', 'Communication'],
  HR: ['Recruitment knowledge', 'Candidate communication', 'Interview coordination', 'Documentation accuracy', 'Conflict resolution', 'Organisational skills'],
  'Customer Support': ['Communication', 'Empathy', 'Problem solving', 'Product understanding', 'Escalation handling', 'Typing & documentation'],
  Finance: ['Accounting fundamentals', 'Attention to detail', 'Excel / tools', 'Reconciliation', 'Communication'],
  Marketing: ['Communication', 'Creativity', 'Channel knowledge', 'Analytical skills', 'Execution'],
};
export const RATING_LABEL = ['', 'Poor', 'Below expectations', 'Meets expectations', 'Strong', 'Excellent'];
/** Average of assessed competencies only; null when nothing was assessed. Never decides the outcome by itself. */
export function scoreOf(ratings: Record<string, number | null>) {
  const vals = Object.values(ratings).filter((v): v is number => v != null);
  return { score: vals.length ? +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2) : null, assessed: vals.length, total: Object.keys(ratings).length };
}

/* ---------- Daily job update arithmetic ---------- */
export interface UpdateCalc { newApps: number; totalReviewed: number; pending: number; errors: string[]; needsCorrection: boolean }
export function calcUpdate(prev: { total: number; reviewed: number }, currentTotal: number | null, reviewedToday: number | null, correctionReason: string): UpdateCalc {
  const cur = currentTotal ?? prev.total; const rev = reviewedToday ?? 0;
  const errors: string[] = [];
  const needsCorrection = cur < prev.total;
  if (needsCorrection && !correctionReason.trim()) errors.push(`The platform count went down (${prev.total} → ${cur}). Add a correction reason to continue.`);
  if (rev < 0) errors.push('Reviewed today cannot be negative.');
  const totalReviewed = prev.reviewed + rev;
  if (totalReviewed > cur) errors.push(`Total reviewed (${totalReviewed}) would exceed total applications (${cur}).`);
  return { newApps: Math.max(0, cur - prev.total), totalReviewed, pending: Math.max(0, cur - totalReviewed), errors, needsCorrection };
}

/** Phone normalisation for duplicate detection (Indian mobiles). */
export const normPhone = (p: string) => p.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
export const validPhone = (p: string) => /^[6-9]\d{9}$/.test(normPhone(p));
export const validEmail = (e: string) => !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
export const validUrl = (u: string) => !u || /^https?:\/\/[^\s.]+\.[^\s]+$/i.test(u);
export const daysBetween = (a: string | Date, b: string | Date = new Date()) => Math.floor((new Date(b).getTime() - new Date(a).getTime()) / 86400000);
