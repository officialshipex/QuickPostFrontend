import type {
  ActivityEvent, Application, AttendanceRow, CallLog, Candidate, DailyReport, Department, Employee, FollowUp, HrMember, HrPerformance, Interview, JobDailyUpdate,
  JobOpening, LeaveRequest, Offer, Onboarding, RecruitAlert, Source, Stage, StatusEvent, Template,
} from './types';
import { DEFAULT_HR_SETTINGS } from './rules';

/* DEVELOPMENT-ONLY sample data for the HR module, used by hrApi.ts while the HR backend is not live (dev server, or
   VITE_HR_MOCK=1). It is a small mutable in-memory store so every workflow can be clicked through; it resets on reload.
   Pages show a "Sample data" badge whenever it is used. */

let seed = 4207;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const int = (a: number, b: number) => Math.floor(a + rnd() * (b - a + 1));
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
const at = (dayOffset: number, h = 11, m = 0) => { const d = new Date(); d.setDate(d.getDate() + dayOffset); d.setHours(h, m, 0, 0); return d.toISOString(); };
const day = (dayOffset: number) => at(dayOffset, 0).slice(0, 10);
export const ME = 'Ritika Sharma';
const HRS = [ME, 'Aditya Rao'];

const JOB_DEFS: [string, Department, JobOpening['employmentType'], number, JobOpening['status'], number][] = [
  ['Sales Intern', 'Sales', 'internship', 10, 'actively_hiring', 642], ['Operations Executive', 'Operations', 'full_time', 4, 'actively_hiring', 318],
  ['Key Account Manager', 'KAM', 'full_time', 2, 'actively_hiring', 156], ['Frontend Developer Intern', 'Development', 'internship', 3, 'actively_hiring', 904],
  ['Customer Support Associate', 'Customer Support', 'full_time', 5, 'published', 211], ['HR Recruiter Intern', 'HR', 'internship', 2, 'on_hold', 388],
  ['Backend Developer', 'Development', 'full_time', 1, 'applications_closed', 466], ['Inside Sales Executive', 'Sales', 'full_time', 3, 'completed', 280],
];
export const db = {
  jobs: [] as JobOpening[], updates: [] as JobDailyUpdate[], candidates: [] as Candidate[], apps: [] as Application[], events: [] as StatusEvent[],
  interviews: [] as Interview[], followUps: [] as FollowUp[], offers: [] as Offer[], onboarding: [] as Onboarding[], employees: [] as Employee[],
  attendance: [] as AttendanceRow[], leaves: [] as LeaveRequest[], calls: [] as CallLog[], templates: [] as Template[], reports: [] as DailyReport[],
  activity: [] as ActivityEvent[], alerts: [] as RecruitAlert[], settings: { ...DEFAULT_HR_SETTINGS },
};

JOB_DEFS.forEach(([title, dept, type, vac, status, received], i) => {
  const reviewed = Math.round(received * (0.55 + rnd() * 0.35));
  db.jobs.push({
    id: `j${i + 1}`, jobCode: `QP-HR-${String(i + 1).padStart(4, '0')}`, title, department: dept, employmentType: type, workMode: pick(['on_site', 'hybrid', 'remote'] as const),
    location: pick(['Noida', 'Gurugram', 'Delhi', 'Remote']), vacancies: vac, priority: pick(['medium', 'high', 'urgent', 'low'] as const), reportingManager: pick(['Shubham Jha', 'Neha Kapoor', 'Arjun Mehta']),
    recruiter: HRS[i % 2], compensationType: type === 'internship' ? 'fixed_incentive' : 'fixed', minPay: type === 'internship' ? 8000 : 22000, maxPay: type === 'internship' ? 15000 : 40000,
    incentives: dept === 'Sales' ? 'Per-seller onboarding incentive' : '', duration: type === 'internship' ? '3 months' : '', probation: type === 'internship' ? '' : '3 months',
    platform: i === 7 ? 'linkedin' : i === 4 ? 'internshala' : 'unstop', postingUrl: `https://unstop.com/jobs/quickpost-${title.toLowerCase().replace(/\s+/g, '-')}-${10234 + i}`, externalId: `${10234 + i}`,
    postedAt: day(-int(8, 30)), applicationDeadline: day(int(-3, 14)), hiringDeadline: day(int(5, 30)), expectedJoining: day(int(10, 35)),
    description: `We are hiring a ${title} to join the ${dept} team at Quickpost.`, skills: 'Communication, MS Excel', qualification: 'Graduate / pursuing graduation', experience: type === 'internship' ? 'Freshers' : '1–3 years',
    rounds: ['HR Screening', 'Initial Interview', 'Final Interview'], instructions: '', status, apps: { received, reviewed, shortlisted: Math.round(reviewed * 0.12) },
    lastUpdateAt: i === 2 ? at(-2, 18) : at(-1, 18), createdAt: at(-30), createdBy: HRS[i % 2],
  });
  // three days of update history per job
  let prevT = received - 60, prevR = reviewed - 50;
  for (let d = -3; d <= -1; d++) {
    const cur = prevT + int(10, 30); const rev = Math.min(cur - prevR, int(10, 25));
    db.updates.push({ id: `u${i}${d}`, jobId: `j${i + 1}`, jobTitle: title, date: day(d), prevTotal: prevT, currentTotal: cur, newApps: cur - prevT, prevReviewed: prevR, reviewedToday: rev,
      totalReviewed: prevR + rev, pending: cur - prevR - rev, shortlistedToday: int(0, 6), challenges: '', remarks: '', submittedBy: HRS[i % 2], submittedAt: at(d, 18, 20) });
    prevT = cur; prevR += rev;
  }
  const last = db.updates[db.updates.length - 1];
  db.jobs[i].apps.received = last.currentTotal; db.jobs[i].apps.reviewed = last.totalReviewed;
});

const FIRST = ['Aarav', 'Diya', 'Kabir', 'Ananya', 'Vivaan', 'Isha', 'Reyansh', 'Myra', 'Arjun', 'Sara', 'Vihaan', 'Anika', 'Rohan', 'Kiara', 'Ayaan', 'Meera', 'Dev', 'Tara', 'Krish', 'Riya', 'Aditya', 'Nisha', 'Yash', 'Pooja'];
const LAST = ['Sharma', 'Verma', 'Gupta', 'Iyer', 'Reddy', 'Patel', 'Khan', 'Singh', 'Nair', 'Das', 'Joshi', 'Mehta'];
const COLLEGES = ['Delhi University', 'Amity University', 'IP University', 'Sharda University', 'Galgotias University', 'Jamia Millia Islamia', 'Bennett University'];
const STAGE_POOL: Stage[] = ['new', 'new', 'screening', 'shortlisted', 'shortlisted', 'shortlisted', 'interview', 'interview', 'interview', 'final_review', 'selected', 'offer', 'onboarding', 'joined', 'on_hold', 'rejected'];
const SRC: Source[] = ['unstop', 'unstop', 'unstop', 'linkedin', 'referral', 'internshala'];

for (let i = 0; i < 46; i++) {
  const name = `${FIRST[i % FIRST.length]} ${pick(LAST)}`;
  const job = db.jobs[i % 6];
  const stage = STAGE_POOL[i % STAGE_POOL.length];
  const created = at(-int(0, 18), int(9, 18));
  const cand: Candidate = {
    id: `c${i + 1}`, code: `QP-CAN-${String(i + 1).padStart(4, '0')}`, name, phone: `9${int(100000000, 999999999)}`, email: `${name.toLowerCase().replace(' ', '.')}@example.com`,
    city: pick(['Delhi', 'Noida', 'Gurugram', 'Ghaziabad', 'Faridabad', 'Lucknow']), state: 'Delhi NCR',
    education: { college: pick(COLLEGES), degree: pick(['B.Com', 'BBA', 'B.Tech', 'BA', 'BCA']), branch: '', gradYear: String(int(2024, 2027)), currentYear: pick(['2nd year', '3rd year', 'Final year', 'Graduated']) },
    professional: { experience: pick(['Fresher', 'Fresher', '6 months', '1 year']), skills: 'Communication, Excel', expectedComp: job.employmentType === 'internship' ? '₹12,000' : '₹30,000', noticePeriod: 'Immediate', availability: 'Full time' },
    links: { resumeName: `${name.replace(' ', '_')}_Resume.pdf`, linkedin: i % 3 === 0 ? `https://linkedin.com/in/${name.toLowerCase().replace(' ', '-')}` : undefined },
    assignedHr: HRS[i % 2], priority: pick(['medium', 'high', 'low'] as const), createdAt: created,
  };
  db.candidates.push(cand);
  const interviewish = ['interview', 'final_review', 'selected', 'offer', 'onboarding', 'joined'].includes(stage);
  db.apps.push({
    id: `a${i + 1}`, candidateId: cand.id, jobId: job.id, jobTitle: job.title, department: job.department, source: pick(SRC), appliedAt: created,
    stage, stageSince: at(-int(0, 6)), contact: stage === 'new' ? 'not_contacted' : pick(['connected', 'connected', 'interested', 'no_answer', 'callback'] as const),
    lastContactedAt: stage === 'new' ? null : at(-int(0, 4), int(10, 17)), nextFollowUpAt: rnd() < 0.5 ? at(int(-2, 4), int(10, 17)) : null,
    interviewStatus: interviewish ? (['selected', 'offer', 'onboarding', 'joined'].includes(stage) ? 'completed' : pick(['scheduled', 'confirmed', 'feedback_pending', 'completed'] as const)) : 'not_scheduled',
    currentRound: interviewish ? pick(['HR Screening', 'Initial Interview', 'Final Interview']) : undefined,
    decision: ['selected', 'offer', 'onboarding', 'joined'].includes(stage) ? 'selected' : stage === 'rejected' ? 'rejected' : 'pending',
    offerStatus: stage === 'offer' ? pick(['released', 'pending_approval', 'awaiting_response'] as const) : ['onboarding', 'joined'].includes(stage) ? 'accepted' : 'not_initiated',
    joiningStatus: stage === 'onboarding' ? pick(['pending', 'confirmed', 'docs_pending'] as const) : stage === 'joined' ? 'joined' : 'na',
    rating: interviewish ? +(3 + rnd() * 1.8).toFixed(1) : null, recommendation: interviewish ? pick(['hire', 'strong_hire', 'additional_round'] as const) : undefined,
    ...(stage === 'rejected' ? { rejection: { stage: 'Initial Interview', reason: 'Communication below role requirement', remarks: '', futureEligible: true } } : {}),
    ...(stage === 'on_hold' ? { hold: { reason: 'Waiting for hiring manager', reviewDate: day(2), reviewer: 'Neha Kapoor' }, prevStage: 'interview' as Stage } : {}),
  });
  db.events.push({ id: `ev${i}`, at: created, by: cand.assignedHr, candidateId: cand.id, applicationId: `a${i + 1}`, field: 'stage', to: 'new', action: 'Candidate added', related: job.jobCode });
}
// one candidate applied to two openings (no duplicate person)
db.apps.push({ ...db.apps[3], id: 'a99', jobId: 'j4', jobTitle: db.jobs[3].title, department: db.jobs[3].department, stage: 'screening', interviewStatus: 'not_scheduled', decision: 'pending', offerStatus: 'not_initiated', joiningStatus: 'na', rating: null, recommendation: undefined });

const MODES = ['meet', 'phone', 'meet', 'in_person', 'zoom'] as const;
const INTERVIEWERS: [string, string][] = [['Neha Kapoor', 'Sales Manager'], ['Arjun Mehta', 'Operations Lead'], ['Shubham Jha', 'Founder'], [ME, 'HR Executive']];
db.apps.filter(a => ['interview', 'final_review', 'selected', 'offer', 'onboarding', 'joined', 'shortlisted'].includes(a.stage)).slice(0, 24).forEach((a, i) => {
  const c = db.candidates.find(x => x.id === a.candidateId)!;
  const dayOff = i < 6 ? 0 : i < 12 ? int(1, 5) : -int(1, 6);
  const start = at(dayOff, 10 + (i % 7), i % 2 ? 30 : 0);
  const past = dayOff < 0;
  const [iv, title] = INTERVIEWERS[i % INTERVIEWERS.length];
  const status: Interview['status'] = past ? pick(['completed', 'completed', 'feedback_pending', 'no_show', 'rescheduled'] as const) : i < 6 ? pick(['confirmed', 'scheduled', 'awaiting_confirmation', 'confirmed'] as const) : pick(['scheduled', 'confirmed', 'awaiting_confirmation'] as const);
  const mode = MODES[i % MODES.length];
  const done = status === 'completed';
  db.interviews.push({
    id: `iv${i + 1}`, candidateId: c.id, applicationId: a.id, candidateName: c.name, candidateCode: c.code, phone: c.phone, email: c.email, jobTitle: a.jobTitle, department: a.department,
    round: a.currentRound || 'HR Screening', mode, start, durationMin: pick([20, 30, 30, 45]), interviewer: iv, interviewerTitle: title, panel: [],
    link: mode === 'meet' || mode === 'zoom' ? `https://meet.google.com/abc-${int(1000, 9999)}-xyz` : undefined, location: mode === 'in_person' ? 'Quickpost office, Noida' : undefined,
    status, confirmation: status === 'confirmed' || done ? 'confirmed' : 'pending', ...(done || status === 'feedback_pending' ? { actualStart: start, actualEnd: new Date(new Date(start).getTime() + 24 * 60000).toISOString(), durationSource: 'manual' as const, conductedBy: iv } : {}),
    ...(done ? { evaluation: { template: a.department, ratings: {}, strengths: 'Clear communication', improvements: 'Product knowledge', notes: '', nextStep: 'Final round', compRecommendation: '', recommendation: a.recommendation || 'hire', score: a.rating, assessed: 6, total: 7, submittedAt: at(dayOff, 17), submittedBy: iv }, feedbackAt: at(dayOff, 17) } : {}),
    scheduledBy: c.assignedHr, createdAt: at(dayOff - 2), history: [{ at: at(dayOff - 2), by: c.assignedHr, action: 'Scheduled' }, ...(status === 'rescheduled' ? [{ at: at(dayOff - 1), by: c.assignedHr, action: 'Rescheduled', reason: 'Candidate requested' }] : [])],
  });
});

const FU_TYPES = ['initial_contact', 'callback', 'interview_confirmation', 'interview_feedback', 'offer_acceptance', 'documents', 'joining_confirmation'] as const;
db.apps.slice(0, 22).forEach((a, i) => {
  const c = db.candidates.find(x => x.id === a.candidateId)!;
  const done = i % 6 === 5;
  db.followUps.push({ id: `f${i + 1}`, candidateId: c.id, candidateName: c.name, jobTitle: a.jobTitle, type: FU_TYPES[i % FU_TYPES.length], dueAt: i % 4 === 0 ? at(-int(1, 3), 11) : i % 4 === 1 ? at(0, 12 + (i % 5)) : at(int(1, 5), 11),
    priority: pick(['medium', 'high', 'low'] as const), assignedHr: c.assignedHr, channel: pick(['call', 'whatsapp', 'call'] as const), remarks: i % 3 === 0 ? 'Auto: shortlisted candidate not contacted within 24 working hours' : 'Confirm availability',
    status: done ? 'completed' : 'pending', source: i % 3 === 0 ? 'auto' : 'manual', ...(done ? { completedAt: at(-1, 15), outcome: 'Connected — confirmed' } : {}), ...(i % 3 === 0 ? { ruleKey: `contact:${a.id}` } : {}) });
});

db.apps.filter(a => ['offer', 'onboarding', 'joined', 'selected'].includes(a.stage)).forEach((a, i) => {
  const c = db.candidates.find(x => x.id === a.candidateId)!; const job = db.jobs.find(j => j.id === a.jobId)!;
  const status = a.stage === 'selected' ? 'draft' : a.offerStatus;
  db.offers.push({ id: `o${i + 1}`, offerNo: `QP-OFR-${String(i + 1).padStart(4, '0')}`, candidateId: c.id, candidateName: c.name, applicationId: a.id, jobId: job.id, jobTitle: job.title, designation: job.title,
    department: job.department, employmentType: job.employmentType, fixedPay: job.maxPay || 12000, incentive: job.incentives, joiningDate: day(int(3, 20)), duration: job.duration, probation: job.probation,
    manager: job.reportingManager, hours: '10:00 AM – 7:00 PM', workMode: job.workMode, validTill: day(int(-1, 6)), terms: '', template: job.employmentType === 'internship' ? 'Internship offer' : 'Full-time offer',
    remarks: '', status, version: 1, createdAt: at(-int(1, 6)), createdBy: c.assignedHr, history: [{ at: at(-5), by: c.assignedHr, action: 'Draft created' }] });
});
db.apps.filter(a => ['onboarding', 'joined'].includes(a.stage)).forEach((a, i) => {
  const c = db.candidates.find(x => x.id === a.candidateId)!; const job = db.jobs.find(j => j.id === a.jobId)!;
  const joined = a.stage === 'joined'; const jd = joined ? day(-int(4, 25)) : day(int(1, 10));
  const addDays = (n: number) => { const d = new Date(jd); d.setDate(d.getDate() + n); return d.toISOString(); };
  db.onboarding.push({ id: `ob${i + 1}`, candidateId: c.id, candidateName: c.name, applicationId: a.id, jobTitle: job.title, department: job.department, source: a.source, recruiter: c.assignedHr,
    joiningDate: jd, status: a.joiningStatus, designation: job.title, manager: job.reportingManager, teamLeader: job.reportingManager, employmentType: job.employmentType, compensation: job.maxPay || 12000, workMode: job.workMode,
    ...(joined ? { employeeId: `QP-EMP-${200 + i}`, officialEmail: `${c.name.split(' ')[0].toLowerCase()}@quickpost.in`, trainingStart: jd } : {}),
    checklist: { offer: true, docs: joined || rnd() < 0.5, verify: joined, account: joined, department: joined, leader: joined, training: joined, trainingDone: joined && rnd() < 0.5 },
    postJoin: [['3d', '3-day check-in', 3], ['7d', '7-day feedback', 7], ['15d', '15-day feedback', 15], ['30d', '30-day retention', 30]].map(([k, l, n]) => ({ key: k as '3d', label: l as string, dueAt: addDays(n as number), done: joined && new Date(addDays(n as number)) < new Date() })) });
});

const EMP_NAMES = ['Shubham Jha', 'Neha Kapoor', 'Arjun Mehta', ME, 'Aditya Rao', 'Kavya Menon', 'Rahul Bansal', 'Ankit Verma', 'Ritu Malhotra', 'Sahil Khan', 'Meera Das', 'Priya Nair', 'Vikram Rao', 'Imran Qureshi'];
const EMP_DEPT: Department[] = ['Operations', 'Sales', 'Operations', 'HR', 'HR', 'KAM', 'KAM', 'Sales', 'Sales', 'Sales', 'Sales', 'Customer Support', 'Development', 'KAM'];
EMP_NAMES.forEach((n, i) => {
  db.employees.push({ id: `e${i + 1}`, empId: `QP-EMP-${String(101 + i)}`, name: n, designation: i === 0 ? 'Founder' : i < 3 ? 'Team Lead' : EMP_DEPT[i] === 'Sales' ? 'Sales Intern' : `${EMP_DEPT[i]} Executive`,
    department: EMP_DEPT[i], teamLeader: i < 3 ? '—' : EMP_DEPT[i] === 'Sales' ? 'Neha Kapoor' : 'Arjun Mehta', email: `${n.split(' ')[0].toLowerCase()}@quickpost.in`, phone: `98${int(10000000, 99999999)}`,
    joinedAt: day(-int(20, 500)), status: i > 9 ? 'probation' : 'active', ...(i > 6 ? { recruitedBy: HRS[i % 2], source: pick(SRC) } : {}) });
  for (let d = -6; d <= 0; d++) {
    const dow = new Date(day(d)).getDay(); if (dow === 0) continue;
    const st = d === 0 && i % 7 === 3 ? 'absent' : rnd() < 0.08 ? 'leave' : rnd() < 0.18 ? 'late' : 'present';
    const login = st === 'absent' || st === 'leave' ? null : at(d, st === 'late' ? 10 : 9, st === 'late' ? int(15, 50) : int(30, 58));
    db.attendance.push({ id: `at${i}${d}`, employee: n, department: EMP_DEPT[i], date: day(d), loginAt: login, logoutAt: login && d < 0 ? at(d, 18, int(30, 59)) : null, status: st, activeMin: login ? int(300, 520) : null });
  }
});
db.leaves = [
  { id: 'l1', employee: 'Sahil Khan', department: 'Sales', type: 'sick', from: day(1), to: day(1), days: 1, reason: 'Fever', status: 'pending', appliedAt: at(0, 9) },
  { id: 'l2', employee: 'Priya Nair', department: 'Customer Support', type: 'casual', from: day(3), to: day(4), days: 2, reason: 'Family function', status: 'pending', appliedAt: at(-1, 15) },
  { id: 'l3', employee: 'Vikram Rao', department: 'Development', type: 'earned', from: day(-4), to: day(-2), days: 3, reason: 'Travel', status: 'approved', appliedAt: at(-9) },
  { id: 'l4', employee: 'Meera Das', department: 'Sales', type: 'unpaid', from: day(-1), to: day(-1), days: 1, reason: 'Personal', status: 'rejected', appliedAt: at(-3) },
];

db.apps.slice(0, 30).forEach((a, i) => {
  const c = db.candidates.find(x => x.id === a.candidateId)!;
  const ch = i % 5 === 4 ? 'whatsapp' : i % 7 === 6 ? 'email' : 'call';
  const outcome = ch !== 'call' ? (ch === 'whatsapp' ? 'Message sent' : 'Email sent') : pick(['Connected', 'Connected', 'No answer', 'Busy', 'Callback requested']);
  db.calls.push({ id: `cl${i}`, at: at(-Math.floor(i / 6), 10 + (i % 8), int(0, 59)), candidateId: c.id, candidateName: c.name, jobTitle: a.jobTitle, channel: ch, durationSec: outcome === 'Connected' ? int(45, 480) : null, outcome, by: c.assignedHr });
});
db.templates = [
  { id: 't1', channel: 'whatsapp', name: 'Interview invitation', body: 'Hi {{name}}, your {{round}} for {{position}} at Quickpost is on {{date}} at {{time}}. Join: {{link}}. Reply YES to confirm.', usage: 'When scheduling' },
  { id: 't2', channel: 'whatsapp', name: 'Interview reminder', body: 'Hi {{name}}, a reminder that your interview starts at {{time}} today. Link: {{link}}', usage: '1 hour before' },
  { id: 't3', channel: 'whatsapp', name: 'Shortlisted — first contact', body: 'Hi {{name}}, this is {{hr}} from Quickpost. You have been shortlisted for {{position}}. When can we talk today?', usage: 'First contact' },
  { id: 't4', channel: 'email', name: 'Offer letter', subject: 'Offer of {{position}} — Quickpost', body: 'Dear {{name}},\n\nWe are pleased to offer you the role of {{position}}. Please find the offer letter attached and confirm by {{valid_till}}.', usage: 'After approval' },
  { id: 't5', channel: 'email', name: 'Regret', subject: 'Your application for {{position}}', body: 'Dear {{name}},\n\nThank you for your time. We will not be moving forward at this stage, and we will keep your profile for future roles.', usage: 'After rejection' },
];
db.reports = [-3, -2, -1].map((d, i) => ({ id: `r${i}`, date: day(d), status: 'submitted' as const, by: ME, submittedAt: at(d, 18, 40), recruitment: [], activity: [],
  manual: { completed: 'Screened Sales Intern applications; scheduled 4 interviews.', challenges: 'Low response from KAM applicants', pending: 'Offer approval for 2 candidates', support: '', tomorrow: 'Final rounds for Sales Intern', remarks: '' }, corrections: [] }));

const ACT: [ActivityEvent['type'], string][] = [['login', 'Logged into Quickpost'], ['job_update', 'Updated Sales Intern applications (642 total, 38 reviewed)'], ['candidate', 'Added 8 candidates'],
  ['interview', 'Scheduled an interview — Kabir Gupta (HR Screening)'], ['interview', 'Interview started — Ananya Iyer'], ['interview', 'Interview completed — Ananya Iyer (24 min, manual)'],
  ['feedback', 'Submitted evaluation scorecard — Ananya Iyer (4.2 / 5)'], ['offer', 'Initiated an offer approval request — Vivaan Reddy'], ['followup', 'Completed 6 follow-ups'], ['report', 'Submitted daily report']];
HRS.forEach((h, hi) => ACT.forEach(([type, text], i) => db.activity.push({ id: `ac${hi}${i}`, at: at(0, 10 + Math.floor(i * 0.8), (i * 13 + hi * 7) % 60), by: h, type, text, department: 'Sales' })));
db.activity.sort((a, b) => b.at.localeCompare(a.at));
db.alerts = [
  { id: 'al1', title: 'Daily job update not submitted', reason: 'No update for Key Account Manager since 2 days', related: 'QP-HR-0003', relatedTo: '/admin/hr/jobs', assignedHr: 'Aditya Rao', triggeredAt: at(0, 10), dueAt: at(0, 19), priority: 'high', action: 'Submit the daily update', status: 'open' },
  { id: 'al2', title: 'Interview feedback overdue', reason: '2 completed interviews have no scorecard after 24 hours', related: 'Interviews', relatedTo: '/admin/hr/interviews?tab=feedback', assignedHr: ME, triggeredAt: at(-1, 17), dueAt: at(0, 12), priority: 'high', action: 'Submit evaluation', status: 'open' },
  { id: 'al3', title: 'Shortlisted candidates not contacted', reason: '4 shortlisted candidates not contacted within 24 working hours', related: 'Sales Intern', relatedTo: '/admin/hr/candidates?tab=shortlisted', assignedHr: ME, triggeredAt: at(0, 9), dueAt: at(0, 18), priority: 'medium', action: 'Call the candidates', status: 'acknowledged' },
  { id: 'al4', title: 'Unexplained drop in application count', reason: 'HR Recruiter Intern count went 412 → 388 with reason "platform recount"', related: 'QP-HR-0006', relatedTo: '/admin/hr/jobs', assignedHr: 'Aditya Rao', triggeredAt: at(-1, 18), dueAt: at(1, 18), priority: 'low', action: 'Review the correction', status: 'open' },
  { id: 'al5', title: 'Hiring target behind schedule', reason: '7 of 20 hires with 40% of the month left', related: 'Monthly target', relatedTo: '/admin/hr-monitoring?tab=performance', assignedHr: 'All HR', triggeredAt: at(0, 8), dueAt: at(7, 18), priority: 'critical', action: 'Review pipeline with HR', status: 'open' },
];

export const mockPerformance = (): HrPerformance => ({
  period: 'This month', score: 3.8, prevScore: 3.5, targetPct: 70,
  kpis: [
    { key: 'hiring', label: 'Hiring target achievement', weight: 30, achievedPct: 70, detail: '7 joined of 10 target (pro-rated for paused openings)' },
    { key: 'retention', label: '30-day employee retention', weight: 20, achievedPct: null, detail: 'Not enough data: no hire has completed 30 days yet this period' },
    { key: 'screening', label: 'Application screening timeliness', weight: 15, achievedPct: 82, detail: 'Daily updates on 23 of 28 working days' },
    { key: 'coordination', label: 'Interview coordination', weight: 10, achievedPct: 88, detail: '2 reschedules caused by HR out of 26 interviews' },
    { key: 'followUps', label: 'Follow-up completion', weight: 10, achievedPct: 91, detail: '64 of 70 due follow-ups done on time' },
    { key: 'accuracy', label: 'Recruitment data accuracy', weight: 10, achievedPct: 95, detail: '1 unexplained correction out of 22 updates' },
    { key: 'attendance', label: 'Attendance and punctuality', weight: 5, achievedPct: 90, detail: '2 late logins, approved leaves excluded' },
  ],
  trend: ['W1', 'W2', 'W3', 'W4'].map((l, i) => ({ label: l, score: [3.4, 3.6, 3.9, 3.8][i] })),
  pending: ['2 interview scorecards overdue', '1 offer awaiting approval', 'Key Account Manager daily update missing'],
  improve: ['Contact shortlisted candidates within 24 hours', 'Submit feedback the same day'],
});

export const mockMembers = (): HrMember[] => HRS.map((name, i) => ({
  id: `h${i + 1}`, name, attendance: i ? 'late' : 'present', loginAt: at(0, i ? 10 : 9, i ? 22 : 41), lastActiveAt: at(0, 13, 5 + i * 9), activeMin: [212, 168][i], idleMin: [24, 51][i],
  currentPage: i ? 'Interviews' : 'Recruitment CRM', crmActions: [48, 31][i], lastActivity: i ? 'Scheduled an interview' : 'Added a candidate',
  reviewed: [86, 54][i], added: [14, 9][i], contacted: [22, 15][i], scheduled: [6, 4][i], conducted: [4, 3][i], feedback: [3, 1][i], selected: [2, 1][i], offers: [1, 1][i], joined: [4, 3][i],
  pendingFollowUps: [5, 9][i], overdue: [1, 4][i], activeJobs: [3, 3][i], target: [12, 8][i], retained: [3, 2][i], followUpPct: [91, 78][i], attendancePct: [96, 88][i], score: [3.8, 3.2][i],
}));
