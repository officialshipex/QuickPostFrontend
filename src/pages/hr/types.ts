/* HR & Recruitment module — frontend data contracts. They mirror the PROPOSED backend in HR_API_REQUIREMENTS.md;
   nothing here is a confirmed backend schema. */

export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type Department = 'Sales' | 'Operations' | 'KAM' | 'Development' | 'HR' | 'Customer Support' | 'Finance' | 'Marketing';
export type Platform = 'unstop' | 'linkedin' | 'internshala' | 'referral' | 'career_site' | 'other';
export type Source = Platform | 'walk_in';

/* ---------- Job openings ---------- */
export type JobStatus = 'draft' | 'published' | 'actively_hiring' | 'applications_closed' | 'on_hold' | 'completed' | 'expired' | 'cancelled';
export interface JobOpening {
  id: string; jobCode: string; title: string; department: Department;
  employmentType: 'internship' | 'full_time' | 'part_time' | 'contract'; workMode: 'remote' | 'on_site' | 'hybrid'; location: string;
  vacancies: number; priority: Priority; reportingManager: string; recruiter: string;
  compensationType: 'fixed' | 'performance' | 'fixed_incentive' | 'unpaid'; minPay: number | null; maxPay: number | null; incentives: string;
  duration: string; probation: string;
  platform: Platform; postingUrl: string; externalId: string; postedAt: string; applicationDeadline: string; hiringDeadline: string; expectedJoining: string;
  description: string; skills: string; qualification: string; experience: string; rounds: string[]; instructions: string;
  status: JobStatus;
  /** Self-reported cumulative counts from the external platform (latest daily update) */
  apps: { received: number; reviewed: number; shortlisted: number };
  lastUpdateAt: string | null;
  createdAt: string; createdBy: string;
}

export interface JobDailyUpdate {
  id: string; jobId: string; jobTitle: string; date: string;
  prevTotal: number; currentTotal: number; newApps: number;
  prevReviewed: number; reviewedToday: number; totalReviewed: number; pending: number;
  shortlistedToday: number; challenges: string; remarks: string; screenshotName?: string;
  correctionReason?: string; submittedBy: string; submittedAt: string; editedAt?: string;
}

/* ---------- Candidates (person) & applications (person × job) ---------- */
export type Stage = 'new' | 'screening' | 'screened' | 'shortlisted' | 'interview' | 'final_review' | 'selected' | 'offer' | 'onboarding' | 'joined' | 'on_hold' | 'rejected' | 'withdrawn';
export type Disposition = 'not_contacted' | 'connected' | 'no_answer' | 'busy' | 'switched_off' | 'invalid_number' | 'callback' | 'whatsapp_sent' | 'email_sent'
  | 'interested' | 'not_interested' | 'already_employed' | 'salary_mismatch' | 'availability_issue';
export type InterviewStatus = 'not_scheduled' | 'scheduled' | 'awaiting_confirmation' | 'confirmed' | 'in_progress' | 'completed' | 'feedback_pending' | 'rescheduled'
  | 'no_show' | 'interviewer_unavailable' | 'cancelled_candidate' | 'cancelled_company' | 'technical_issue';
export type Decision = 'pending' | 'strongly_recommended' | 'recommended' | 'next_round' | 'on_hold' | 'selected' | 'rejected';
export type OfferStatus = 'not_initiated' | 'draft' | 'pending_approval' | 'approved' | 'released' | 'awaiting_response' | 'accepted' | 'declined' | 'negotiation' | 'expired' | 'withdrawn';
export type JoiningStatus = 'na' | 'pending' | 'confirmed' | 'docs_pending' | 'rescheduled' | 'joined' | 'no_show' | 'dropped';

export interface Candidate {
  id: string; code: string; name: string; phone: string; altPhone?: string; email?: string; city?: string; state?: string;
  education: { college?: string; degree?: string; branch?: string; gradYear?: string; currentYear?: string };
  professional: { experience?: string; prevCompany?: string; currentRole?: string; skills?: string; currentComp?: string; expectedComp?: string; noticePeriod?: string; earliestJoining?: string; availability?: string; preferredMode?: string };
  links: { resumeName?: string; linkedin?: string; portfolio?: string; github?: string };
  assignedHr: string; priority: Priority; remarks?: string; internalNotes?: string; createdAt: string;
}

export interface Application {
  id: string; candidateId: string; jobId: string; jobTitle: string; department: Department; source: Source; appliedAt: string;
  stage: Stage; stageSince: string; prevStage?: Stage;
  contact: Disposition; lastContactedAt: string | null; nextFollowUpAt: string | null;
  interviewStatus: InterviewStatus; currentRound?: string; nextInterviewAt?: string | null;
  decision: Decision; offerStatus: OfferStatus; joiningStatus: JoiningStatus;
  rating: number | null; recommendation?: Recommendation;
  rejection?: { stage: string; reason: string; remarks: string; futureEligible: boolean };
  hold?: { reason: string; reviewDate: string; reviewer: string };
}
/** One CRM row = an application with its candidate */
export type CandidateRow = Application & { candidate: Candidate };

export interface StatusEvent { id: string; at: string; by: string; candidateId: string; applicationId?: string; field: string; from?: string; to?: string; action: string; remarks?: string; related?: string }

/* ---------- Interviews ---------- */
export type Round = 'HR Screening' | 'Initial Interview' | 'Technical Round' | 'Practical Assessment' | 'Communication Round' | 'Managerial Round' | 'Final Interview' | string;
export type Mode = 'phone' | 'meet' | 'teams' | 'zoom' | 'in_person';
export type Recommendation = 'strong_hire' | 'hire' | 'additional_round' | 'on_hold' | 'do_not_hire';
export interface Evaluation {
  template: Department; ratings: Record<string, number | null>; strengths: string; improvements: string; notes: string;
  nextStep: string; compRecommendation: string; recommendation: Recommendation; score: number | null; assessed: number; total: number;
  submittedAt: string; submittedBy: string;
}
export interface Interview {
  id: string; candidateId: string; applicationId: string; candidateName: string; candidateCode: string; phone: string; email?: string;
  jobTitle: string; department: Department; round: Round; mode: Mode; start: string; durationMin: number;
  interviewer: string; interviewerTitle: string; panel: string[]; link?: string; location?: string; instructions?: string; agenda?: string; skills?: string;
  status: InterviewStatus; confirmation: 'pending' | 'confirmed' | 'declined';
  actualStart?: string; actualEnd?: string; durationSource?: 'manual' | 'integration'; conductedBy?: string; summary?: string;
  evaluation?: Evaluation; scheduledBy: string; createdAt: string; feedbackAt?: string;
  history: { at: string; by: string; action: string; from?: string; to?: string; reason?: string }[];
}

/* ---------- Follow-ups ---------- */
export type FollowUpType = 'initial_contact' | 'callback' | 'interview_confirmation' | 'interview_reminder' | 'interview_feedback' | 'salary' | 'offer_acceptance'
  | 'documents' | 'joining_confirmation' | 'post_joining' | 'hold_review';
export interface FollowUp {
  id: string; candidateId: string; candidateName: string; jobTitle: string; type: FollowUpType; dueAt: string; priority: Priority;
  assignedHr: string; channel: 'call' | 'whatsapp' | 'email'; remarks: string; status: 'pending' | 'completed'; source: 'auto' | 'manual';
  completedAt?: string; outcome?: string; ruleKey?: string;
}

/* ---------- Offers & onboarding ---------- */
export interface Offer {
  id: string; offerNo: string; candidateId: string; candidateName: string; applicationId: string; jobId: string; jobTitle: string;
  designation: string; department: Department; employmentType: JobOpening['employmentType']; fixedPay: number; incentive: string;
  joiningDate: string; duration: string; probation: string; manager: string; hours: string; workMode: JobOpening['workMode'];
  validTill: string; terms: string; template: string; remarks: string; status: OfferStatus; version: number; createdAt: string; createdBy: string;
  history: { at: string; by: string; action: string; note?: string }[];
}
export interface Onboarding {
  id: string; candidateId: string; candidateName: string; applicationId: string; jobTitle: string; department: Department; source: Source; recruiter: string;
  joiningDate: string; status: JoiningStatus; designation: string; manager: string; teamLeader: string; employmentType: string; compensation: number; workMode: string;
  employeeId?: string; officialEmail?: string; trainingStart?: string;
  checklist: Record<'offer' | 'docs' | 'verify' | 'account' | 'department' | 'leader' | 'training' | 'trainingDone', boolean>;
  postJoin: { key: '3d' | '7d' | '15d' | '30d' | 'completion' | 'exit'; label: string; dueAt: string; done: boolean; note?: string }[];
  dropReason?: string;
}

/* ---------- People, attendance, communication ---------- */
export interface Employee { id: string; empId: string; name: string; designation: string; department: Department; teamLeader: string; email: string; phone: string; joinedAt: string; status: 'active' | 'probation' | 'notice' | 'exited'; recruitedBy?: string; source?: Source }
export interface AttendanceRow { id: string; employee: string; department: Department; date: string; loginAt: string | null; logoutAt: string | null; status: 'present' | 'late' | 'absent' | 'leave' | 'half_day'; activeMin: number | null }
export interface LeaveRequest { id: string; employee: string; department: Department; type: 'casual' | 'sick' | 'earned' | 'unpaid'; from: string; to: string; days: number; reason: string; status: 'pending' | 'approved' | 'rejected'; appliedAt: string }
export interface CallLog { id: string; at: string; candidateId: string; candidateName: string; jobTitle: string; channel: 'call' | 'whatsapp' | 'email'; durationSec: number | null; outcome: string; by: string }
export interface Template { id: string; channel: 'whatsapp' | 'email'; name: string; subject?: string; body: string; usage: string }

/* ---------- Reports, tasks, performance ---------- */
export type MetricSource = 'system' | 'integration' | 'self' | 'pending';
export interface DailyReport {
  id: string; date: string; status: 'draft' | 'submitted'; by: string; submittedAt?: string;
  recruitment: { key: string; label: string; value: number | null; source: MetricSource }[];
  activity: { key: string; label: string; value: string | null; source: MetricSource }[];
  manual: { completed: string; challenges: string; pending: string; support: string; tomorrow: string; remarks: string };
  corrections: { at: string; by: string; note: string }[];
}
export interface HrTask { id: string; title: string; detail: string; dueAt: string; priority: Priority; kind: 'interview' | 'followup' | 'feedback' | 'contact' | 'offer' | 'joining' | 'report' | 'deadline'; to: string; done: boolean }
export interface HrPerformance {
  period: string; score: number; prevScore: number | null; targetPct: number;
  kpis: { key: string; label: string; weight: number; achievedPct: number | null; detail: string }[];
  trend: { label: string; score: number }[];
  pending: string[]; improve: string[];
}

/* ---------- Admin monitoring ---------- */
export interface HrMember {
  id: string; name: string; attendance: 'present' | 'late' | 'absent' | 'leave'; loginAt: string | null; lastActiveAt: string | null; activeMin: number | null; idleMin: number | null;
  currentPage: string | null; crmActions: number; lastActivity: string | null;
  reviewed: number; added: number; contacted: number; scheduled: number; conducted: number; feedback: number; selected: number; offers: number; joined: number;
  pendingFollowUps: number; overdue: number; activeJobs: number; target: number; retained: number; followUpPct: number; attendancePct: number; score: number | null;
}
export interface ActivityEvent { id: string; at: string; by: string; type: 'login' | 'job_update' | 'candidate' | 'interview' | 'feedback' | 'offer' | 'followup' | 'report' | 'onboarding'; text: string; job?: string; candidate?: string; department?: Department }
export interface RecruitAlert { id: string; title: string; reason: string; related: string; relatedTo: string; assignedHr: string; triggeredAt: string; dueAt: string; priority: 'low' | 'medium' | 'high' | 'critical'; action: string; status: 'open' | 'acknowledged' | 'resolved' | 'dismissed'; remarks?: string }

export interface HrDashboard {
  overview: { activeJobs: number; vacancies: number; filled: number; remaining: number; received: number; reviewed: number; added: number; contacted: number };
  interviews: { today: number; upcoming: number; conducted: number; rescheduled: number; noShow: number; pendingFeedback: number; selected: number; rejected: number };
  hiring: { offersReleased: number; offersAccepted: number; joined: number; joiningPending: number; dropouts: number; target: number; retention30: number | null };
  funnel: { key: string; label: string; value: number; kind: 'aggregate' | 'crm'; to?: string }[];
  activity: { date: string; reviewed: number; contacted: number; interviews: number; offers: number; joined: number }[];
  departments: { name: Department; required: number; filled: number }[];
  todayInterviews: Interview[];
  queue: { key: string; label: string; count: number; to: string; tone: 'critical' | 'warning' | 'neutral' }[];
  jobs: JobOpening[];
  pendingActions: { key: string; label: string; count: number; to: string }[];
  daysLeftInMonth: number;
}
export interface HrSettings {
  hiringTargetMonthly: number; contactWithinHours: number; feedbackWithinHours: number; offerResponseDays: number; pendingReviewThreshold: number;
  weights: { hiring: number; retention: number; screening: number; coordination: number; followUps: number; accuracy: number; attendance: number };
}

export interface Paged<T> { rows: T[]; total: number; page: number; limit: number }
