import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Info } from 'lucide-react';
import { hrApi, errMsg } from './hrApi';
import type { Application, Candidate, CandidateRow, Disposition, FollowUp, FollowUpType, Interview, JobDailyUpdate, JobOpening, Mode, Offer, Onboarding, Priority, Recommendation, Source, Stage } from './types';
import {
  COMP_LABEL, DEPARTMENTS, DISPOSITION, EMP_TYPE_LABEL, JOINING_STATUS, MODE_LABEL, PLATFORM_LABEL, RATING_LABEL, RECOMMENDATION, ROUNDS, SCORECARDS, SOURCE_LABEL, WORK_MODE_LABEL,
  calcUpdate, fmtDate, fmtDateTime, normPhone, scoreOf, validEmail, validPhone, validUrl, type CandidateAction,
} from './rules';
import { Drawer, Field, Modal, Spinner, fieldCls, ghostBtn, primaryBtn, tnum, useLoad, istInput, todayYmd } from './ui';
import { useToast } from '../../hooks/useToast';
import { Toast } from '../../components/ui/Toast';

/* All HR forms. Each one validates inline, blocks double submits (busy), and shows the API message on failure.
   Nothing here fakes success: a toast only appears after the service resolves. */

const ta = `${fieldCls} !h-auto py-2.5 min-h-[76px] resize-y`;
const sel = `${fieldCls} pr-8`;
const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent'];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
type Done = (msg?: string) => void;

const SectionHead = ({ n, title }: { n: string; title: string }) => (
  <div className="flex items-center gap-2 pt-2 pb-1">
    <span className="w-5 h-5 rounded-md bg-[#ECFDF5] text-[#047857] text-[11px] font-bold flex items-center justify-center">{n}</span>
    <h4 className="text-[12.5px] font-semibold uppercase tracking-[0.04em] text-[#475569]">{title}</h4>
  </div>
);
const Grid = ({ children }: { children: React.ReactNode }) => <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{children}</div>;
const Note = ({ children, tone = 'info' }: { children: React.ReactNode; tone?: 'info' | 'warn' }) => (
  <div className={`flex gap-2 rounded-xl px-3 py-2.5 text-[12.5px] ${tone === 'warn' ? 'bg-[#FFFBEB] text-[#92400E]' : 'bg-[#F8FAFC] text-[#475569]'}`}>
    {tone === 'warn' ? <AlertTriangle className="w-4 h-4 shrink-0 mt-px" /> : <Info className="w-4 h-4 shrink-0 mt-px" />}<div>{children}</div>
  </div>
);
const DrawerFooter = ({ children }: { children: React.ReactNode }) => <div className="sticky bottom-0 -mx-5 -mb-5 mt-5 px-5 py-3 bg-white border-t border-[#EEF2F6] flex flex-wrap justify-end gap-2">{children}</div>;
const confirmLeave = (dirty: boolean) => !dirty || window.confirm('You have unsaved changes. Discard them?');

/* =====================================================================
   Job opening — create / edit (sections A–D)
   ===================================================================== */
const emptyJob = (): Partial<JobOpening> => ({
  title: '', department: 'Sales', employmentType: 'internship', workMode: 'on_site', location: 'Noida', vacancies: 1, priority: 'medium', reportingManager: '', recruiter: '',
  compensationType: 'fixed', minPay: null, maxPay: null, incentives: '', duration: '3 months', probation: '',
  platform: 'unstop', postingUrl: '', externalId: '', postedAt: todayYmd(), applicationDeadline: '', hiringDeadline: '', expectedJoining: '',
  description: '', skills: '', qualification: '', experience: 'Freshers', rounds: ['HR Screening', 'Final Interview'], instructions: '', status: 'draft',
});

export function JobDrawer({ open, job, onClose, onSaved }: { open: boolean; job?: JobOpening | null; onClose: () => void; onSaved: (j: JobOpening) => void }) {
  const [f, setF] = useState<Partial<JobOpening>>(emptyJob());
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  const [apiErr, setApiErr] = useState('');
  useEffect(() => { if (open) { setF(job ? { ...job, postedAt: job.postedAt.slice(0, 10), applicationDeadline: job.applicationDeadline.slice(0, 10), hiringDeadline: job.hiringDeadline.slice(0, 10), expectedJoining: job.expectedJoining?.slice(0, 10) || '' } : emptyJob()); setDirty(false); setErr({}); setApiErr(''); } }, [open, job]);
  const set = <K extends keyof JobOpening>(k: K, v: JobOpening[K]) => { setF(p => ({ ...p, [k]: v })); setDirty(true); };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!f.title?.trim()) e.title = 'Job title is required';
    if (!f.vacancies || f.vacancies < 1) e.vacancies = 'At least 1 vacancy';
    if (f.minPay != null && f.maxPay != null && f.minPay > f.maxPay) e.maxPay = 'Maximum must be at least the minimum';
    if (!validUrl(f.postingUrl || '')) e.postingUrl = 'Enter a valid https:// link';
    if (!f.postedAt) e.postedAt = 'Posting date is required';
    if (!f.applicationDeadline) e.applicationDeadline = 'Application deadline is required';
    else if (f.postedAt && f.applicationDeadline < f.postedAt) e.applicationDeadline = 'Must be on or after the posting date';
    if (!f.hiringDeadline) e.hiringDeadline = 'Hiring deadline is required';
    else if (f.applicationDeadline && f.hiringDeadline < f.applicationDeadline) e.hiringDeadline = 'Must be on or after the application deadline';
    setErr(e); return !Object.keys(e).length;
  };
  const save = async (status: JobOpening['status']) => {
    if (busy || !validate()) return;
    setBusy(true); setApiErr('');
    try { const r = await hrApi.saveJob({ ...f, status: job ? f.status : status }); setDirty(false); onSaved(r.data); }
    catch (e) { setApiErr(errMsg(e)); } finally { setBusy(false); }
  };
  const close = () => { if (confirmLeave(dirty)) onClose(); };
  const toggleRound = (r: string) => set('rounds', (f.rounds || []).includes(r) ? (f.rounds || []).filter(x => x !== r) : [...(f.rounds || []), r]);

  return (
    <Drawer open={open} onClose={close} title={job ? `Edit opening · ${job.jobCode}` : 'Create job opening'}>
      <div className="space-y-3">
        {!job && <Note>A Job ID (QP-HR-xxxx) is generated when you save. Applicants stay on the hiring platform — you'll submit daily counts from there.</Note>}
        <SectionHead n="A" title="Job information" />
        <Field label="Job title" required error={err.title}><input className={fieldCls} value={f.title} onChange={e => set('title', e.target.value)} placeholder="e.g. Sales Intern" /></Field>
        <Grid>
          <Field label="Department" required><select className={sel} value={f.department} onChange={e => set('department', e.target.value as JobOpening['department'])}>{DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</select></Field>
          <Field label="Employment type" required><select className={sel} value={f.employmentType} onChange={e => set('employmentType', e.target.value as JobOpening['employmentType'])}>{Object.entries(EMP_TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Work mode" required><select className={sel} value={f.workMode} onChange={e => set('workMode', e.target.value as JobOpening['workMode'])}>{Object.entries(WORK_MODE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Location"><input className={fieldCls} value={f.location} onChange={e => set('location', e.target.value)} /></Field>
          <Field label="Number of vacancies" required error={err.vacancies}><input type="number" min={1} className={fieldCls} value={f.vacancies ?? ''} onChange={e => set('vacancies', Number(e.target.value))} /></Field>
          <Field label="Hiring priority"><select className={sel} value={f.priority} onChange={e => set('priority', e.target.value as Priority)}>{PRIORITIES.map(p => <option key={p} value={p}>{cap(p)}</option>)}</select></Field>
          <Field label="Reporting manager"><input className={fieldCls} value={f.reportingManager} onChange={e => set('reportingManager', e.target.value)} /></Field>
          <Field label="Assigned recruiter"><input className={fieldCls} value={f.recruiter} onChange={e => set('recruiter', e.target.value)} placeholder="Defaults to you" /></Field>
        </Grid>

        <SectionHead n="B" title="Compensation" />
        <Grid>
          <Field label="Compensation type"><select className={sel} value={f.compensationType} onChange={e => set('compensationType', e.target.value as JobOpening['compensationType'])}>{Object.entries(COMP_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label={f.employmentType === 'internship' ? 'Internship duration' : 'Contract / tenure'}><input className={fieldCls} value={f.duration} onChange={e => set('duration', e.target.value)} /></Field>
          {f.compensationType !== 'unpaid' && <>
            <Field label="Minimum (₹ / month)"><input type="number" min={0} className={fieldCls} value={f.minPay ?? ''} onChange={e => set('minPay', e.target.value === '' ? null : Number(e.target.value))} /></Field>
            <Field label="Maximum (₹ / month)" error={err.maxPay}><input type="number" min={0} className={fieldCls} value={f.maxPay ?? ''} onChange={e => set('maxPay', e.target.value === '' ? null : Number(e.target.value))} /></Field>
          </>}
          {(f.compensationType === 'fixed_incentive' || f.compensationType === 'performance') && <Field label="Incentives"><input className={fieldCls} value={f.incentives} onChange={e => set('incentives', e.target.value)} /></Field>}
          <Field label="Probation period"><input className={fieldCls} value={f.probation} onChange={e => set('probation', e.target.value)} placeholder="e.g. 3 months" /></Field>
        </Grid>

        <SectionHead n="C" title="Recruitment source" />
        <Grid>
          <Field label="Hiring platform" required><select className={sel} value={f.platform} onChange={e => set('platform', e.target.value as JobOpening['platform'])}>{Object.entries(PLATFORM_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="External job ID"><input className={fieldCls} value={f.externalId} onChange={e => set('externalId', e.target.value)} /></Field>
        </Grid>
        <Field label="Job posting URL" error={err.postingUrl}><input className={fieldCls} value={f.postingUrl} onChange={e => set('postingUrl', e.target.value)} placeholder="https://unstop.com/jobs/…" /></Field>
        <Grid>
          <Field label="Posting date" required error={err.postedAt}><input type="date" className={fieldCls} value={f.postedAt} onChange={e => set('postedAt', e.target.value)} /></Field>
          <Field label="Application deadline" required error={err.applicationDeadline}><input type="date" className={fieldCls} value={f.applicationDeadline} min={f.postedAt} onChange={e => set('applicationDeadline', e.target.value)} /></Field>
          <Field label="Hiring deadline" required error={err.hiringDeadline}><input type="date" className={fieldCls} value={f.hiringDeadline} min={f.applicationDeadline} onChange={e => set('hiringDeadline', e.target.value)} /></Field>
          <Field label="Expected joining"><input type="date" className={fieldCls} value={f.expectedJoining} onChange={e => set('expectedJoining', e.target.value)} /></Field>
        </Grid>

        <SectionHead n="D" title="Requirements" />
        <Field label="Job description"><textarea className={ta} value={f.description} onChange={e => set('description', e.target.value)} /></Field>
        <Grid>
          <Field label="Required skills"><input className={fieldCls} value={f.skills} onChange={e => set('skills', e.target.value)} placeholder="Comma separated" /></Field>
          <Field label="Minimum qualification"><input className={fieldCls} value={f.qualification} onChange={e => set('qualification', e.target.value)} /></Field>
          <Field label="Experience"><input className={fieldCls} value={f.experience} onChange={e => set('experience', e.target.value)} /></Field>
        </Grid>
        <div>
          <span className="block text-[12px] font-semibold text-[#475569] mb-1.5">Interview rounds</span>
          <div className="flex flex-wrap gap-1.5">{ROUNDS.map(r => { const on = (f.rounds || []).includes(r); return (
            <button type="button" key={r} onClick={() => toggleRound(r)} aria-pressed={on} className={`h-8 px-3 rounded-full border text-[12px] font-medium inline-flex items-center gap-1 ${on ? 'border-[#00A86B] bg-[#ECFDF5] text-[#047857]' : 'border-[#E2E8F0] text-[#475569] hover:border-[#CBD5E1]'}`}>{on && <Check className="w-3 h-3" />}{r}</button>); })}</div>
        </div>
        <Field label="Additional instructions"><textarea className={ta} value={f.instructions} onChange={e => set('instructions', e.target.value)} /></Field>
        {apiErr && <Note tone="warn">{apiErr}</Note>}
        <DrawerFooter>
          <button className={ghostBtn} onClick={close}>Cancel</button>
          {job ? <button className={primaryBtn} disabled={busy} onClick={() => save(job.status)}>{busy && <Spinner />}Save changes</button> : <>
            <button className={ghostBtn} disabled={busy} onClick={() => save('draft')}>Save as draft</button>
            <button className={primaryBtn} disabled={busy} onClick={() => save('actively_hiring')}>{busy && <Spinner />}Publish opening</button>
          </>}
        </DrawerFooter>
      </div>
    </Drawer>
  );
}

/* =====================================================================
   Daily job update — cumulative counts from the external platform
   ===================================================================== */
export function DailyUpdateModal({ open, job, jobs, onClose, onSaved }: { open: boolean; job?: JobOpening | null; jobs: JobOpening[]; onClose: () => void; onSaved: (u: JobDailyUpdate) => void }) {
  const [jobId, setJobId] = useState('');
  const [date, setDate] = useState(todayYmd());
  const [current, setCurrent] = useState<string>('');
  const [reviewed, setReviewed] = useState<string>('');
  const [shortlisted, setShortlisted] = useState<string>('');
  const [challenges, setChallenges] = useState(''); const [remarks, setRemarks] = useState(''); const [correction, setCorrection] = useState('');
  const [file, setFile] = useState<string>('');
  const [busy, setBusy] = useState(false); const [apiErr, setApiErr] = useState('');
  useEffect(() => { if (open) { setJobId(job?.id || jobs[0]?.id || ''); setDate(todayYmd()); setCurrent(''); setReviewed(''); setShortlisted(''); setChallenges(''); setRemarks(''); setCorrection(''); setFile(''); setApiErr(''); } }, [open, job, jobs]);
  const { data: history } = useLoad(() => (jobId ? hrApi.jobUpdates(jobId) : Promise.resolve({ data: [] as JobDailyUpdate[], sample: false })), [jobId, open]);
  const sameDay = history?.find(u => u.date === date);
  const before = history?.filter(u => u.date < date).sort((a, b) => b.date.localeCompare(a.date))[0];
  const prev = sameDay ? { total: sameDay.prevTotal, reviewed: sameDay.prevReviewed } : before ? { total: before.currentTotal, reviewed: before.totalReviewed } : { total: 0, reviewed: 0 };
  useEffect(() => { if (sameDay) { setCurrent(String(sameDay.currentTotal)); setReviewed(String(sameDay.reviewedToday)); setShortlisted(String(sameDay.shortlistedToday)); setChallenges(sameDay.challenges); setRemarks(sameDay.remarks); } }, [sameDay?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const calc = calcUpdate(prev, current === '' ? null : Number(current), reviewed === '' ? null : Number(reviewed), correction);
  const sel_ = jobs.find(j => j.id === jobId);
  const ready = jobId && current !== '' && reviewed !== '' && !calc.errors.length;

  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true); setApiErr('');
    try {
      const r = await hrApi.submitUpdate({ jobId, date, prevTotal: prev.total, currentTotal: Number(current), newApps: calc.newApps, prevReviewed: prev.reviewed, reviewedToday: Number(reviewed), totalReviewed: calc.totalReviewed, pending: calc.pending, shortlistedToday: Number(shortlisted || 0), challenges, remarks, screenshotName: file || undefined, correctionReason: calc.needsCorrection ? correction : undefined });
      onSaved(r.data);
    } catch (e) { setApiErr(errMsg(e)); } finally { setBusy(false); }
  };
  const Calc = ({ label, value, hint }: { label: string; value: number; hint: string }) => (
    <div className="rounded-xl bg-[#F8FAFC] px-3 py-2.5"><div className="text-[11.5px] text-[#64748B]">{label}</div><div className="text-[18px] font-semibold text-[#0F172A]" style={tnum}>{value.toLocaleString('en-IN')}</div><div className="text-[10.5px] text-[#94A3B8]">{hint}</div></div>
  );
  return (
    <Modal open={open} onClose={onClose} wide title="Daily job update" footer={<>
      <button className={ghostBtn} onClick={onClose}>Cancel</button>
      <button className={primaryBtn} disabled={!ready || busy} onClick={submit}>{busy && <Spinner />}{sameDay ? 'Update today’s entry' : 'Submit update'}</button>
    </>}>
      <div className="space-y-3">
        <Grid>
          <Field label="Job opening" required><select className={sel} value={jobId} onChange={e => setJobId(e.target.value)} disabled={!!job}>{jobs.map(j => <option key={j.id} value={j.id}>{j.jobCode} · {j.title}</option>)}</select></Field>
          <Field label="Report date" required><input type="date" className={fieldCls} value={date} max={todayYmd()} onChange={e => setDate(e.target.value)} /></Field>
        </Grid>
        {sel_ && <div className="text-[12px] text-[#64748B]">{PLATFORM_LABEL[sel_.platform]}{sel_.externalId ? ` · ${sel_.externalId}` : ''}{sel_.postingUrl && <> · <a className="text-[#00A86B] font-semibold" href={sel_.postingUrl} target="_blank" rel="noreferrer">Open listing</a></>}</div>}
        {sameDay && <Note>An update for this date already exists ({fmtDateTime(sameDay.submittedAt)}). Submitting again edits it — the change is kept in the history.</Note>}
        <Grid>
          <Field label="Previous total applications"><input className={`${fieldCls} bg-[#F8FAFC]`} readOnly value={prev.total} /></Field>
          <Field label={`Current total on ${sel_ ? PLATFORM_LABEL[sel_.platform] : 'platform'}`} required><input type="number" min={0} className={fieldCls} value={current} onChange={e => setCurrent(e.target.value)} placeholder="Cumulative count shown on the platform" /></Field>
          <Field label="Applications reviewed today" required><input type="number" min={0} className={fieldCls} value={reviewed} onChange={e => setReviewed(e.target.value)} /></Field>
          <Field label="Candidates shortlisted today"><input type="number" min={0} className={fieldCls} value={shortlisted} onChange={e => setShortlisted(e.target.value)} /></Field>
        </Grid>
        <div className="grid grid-cols-3 gap-2">
          <Calc label="New applications" value={calc.newApps} hint="Current − previous" />
          <Calc label="Total reviewed" value={calc.totalReviewed} hint={`${prev.reviewed} + today`} />
          <Calc label="Pending review" value={calc.pending} hint="Total − reviewed" />
        </div>
        {calc.needsCorrection && <Field label="Correction reason" required><input className={fieldCls} value={correction} onChange={e => setCorrection(e.target.value)} placeholder="Why did the platform count go down?" /></Field>}
        {calc.errors.map(e => <Note key={e} tone="warn">{e}</Note>)}
        <Field label="Recruitment challenges"><textarea className={ta} value={challenges} onChange={e => setChallenges(e.target.value)} /></Field>
        <Field label="Additional remarks"><input className={fieldCls} value={remarks} onChange={e => setRemarks(e.target.value)} /></Field>
        <Field label="Supporting screenshot (optional)"><input type="file" accept="image/*" className="block text-[12.5px] text-[#475569] file:mr-3 file:h-8 file:px-3 file:rounded-full file:border file:border-[#E2E8F0] file:bg-white file:text-[12px] file:font-semibold" onChange={e => setFile(e.target.files?.[0]?.name || '')} /></Field>
        {apiErr && <Note tone="warn">{apiErr}</Note>}
      </div>
    </Modal>
  );
}

/* =====================================================================
   Quick add candidate — 5 required fields, duplicate detection
   ===================================================================== */
export type AfterAdd = 'close' | 'another' | 'schedule';
export function QuickAddDrawer({ open, jobs, jobId: presetJob, onClose, onSaved }: { open: boolean; jobs: JobOpening[]; jobId?: string; onClose: () => void; onSaved: (r: CandidateRow, next: AfterAdd) => void }) {
  const init = () => ({ name: '', phone: '', email: '', jobId: presetJob || jobs[0]?.id || '', source: (jobs.find(j => j.id === (presetJob || jobs[0]?.id))?.platform || 'unstop') as Source, stage: 'shortlisted' as Stage, college: '', degree: '', gradYear: '', resume: '', remarks: '', next: '' });
  const [f, setF] = useState(init);
  const [dup, setDup] = useState<Candidate | null>(null); const [linkDup, setLinkDup] = useState(true);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<Record<string, string>>({}); const [apiErr, setApiErr] = useState('');
  useEffect(() => { if (open) { setF(init()); setDup(null); setErr({}); setApiErr(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof ReturnType<typeof init>, v: string) => setF(p => ({ ...p, [k]: v, ...(k === 'jobId' ? { source: (jobs.find(j => j.id === v)?.platform || p.source) as Source } : {}) }));
  // duplicate check on a valid phone or e-mail (debounced)
  useEffect(() => {
    if (!open) return; const ph = normPhone(f.phone);
    if (ph.length !== 10 && !(f.email && validEmail(f.email))) { setDup(null); return; }
    const t = setTimeout(() => hrApi.findDuplicate(ph, f.email).then(r => { setDup(r.data); setLinkDup(true); }).catch(() => setDup(null)), 350);
    return () => clearTimeout(t);
  }, [f.phone, f.email, open]);

  const save = async (next: AfterAdd) => {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = 'Name is required';
    if (!validPhone(f.phone)) e.phone = 'Enter a valid 10-digit mobile number';
    if (!validEmail(f.email)) e.email = 'Enter a valid e-mail';
    if (!f.jobId) e.jobId = 'Select a job opening';
    setErr(e); if (Object.keys(e).length || busy) return;
    setBusy(true); setApiErr('');
    try {
      const r = await hrApi.addCandidate({ candidate: { name: f.name.trim(), phone: f.phone, email: f.email || undefined, education: { college: f.college || undefined, degree: f.degree || undefined, gradYear: f.gradYear || undefined }, links: { resumeName: f.resume || undefined } },
        existingId: dup && linkDup ? dup.id : undefined, jobId: f.jobId, source: f.source, stage: f.stage, remarks: f.remarks || undefined, nextFollowUpAt: f.next ? new Date(f.next).toISOString() : undefined });
      onSaved(r.data, next);
      if (next === 'another') setF(p => ({ ...init(), jobId: p.jobId, source: p.source, stage: p.stage }));
    } catch (er) { setApiErr(errMsg(er)); } finally { setBusy(false); }
  };
  return (
    <Drawer open={open} onClose={onClose} title="Add candidate">
      <div className="space-y-3">
        <Note>Only the five starred fields are needed now — the rest can be completed later from the profile.</Note>
        <Field label="Candidate name" required error={err.name}><input autoFocus className={fieldCls} value={f.name} onChange={e => set('name', e.target.value)} /></Field>
        <Grid>
          <Field label="Mobile number" required error={err.phone}><input inputMode="numeric" className={fieldCls} value={f.phone} onChange={e => set('phone', e.target.value)} placeholder="10-digit mobile" /></Field>
          <Field label="E-mail" error={err.email}><input type="email" className={fieldCls} value={f.email} onChange={e => set('email', e.target.value)} /></Field>
        </Grid>
        {dup && (
          <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[12.5px] text-[#92400E]">
            <div className="font-semibold flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" />Existing candidate found</div>
            <div className="mt-1">{dup.name} · {dup.code} · added {fmtDate(dup.createdAt)} by {dup.assignedHr}</div>
            <label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={linkDup} onChange={e => setLinkDup(e.target.checked)} className="accent-[#00A86B]" />Add this as a new application on the existing profile (recommended)</label>
          </div>
        )}
        <Grid>
          <Field label="Job opening" required error={err.jobId}><select className={sel} value={f.jobId} onChange={e => set('jobId', e.target.value)}>{jobs.map(j => <option key={j.id} value={j.id}>{j.title} · {j.jobCode}</option>)}</select></Field>
          <Field label="Source" required><select className={sel} value={f.source} onChange={e => set('source', e.target.value)}>{Object.entries(SOURCE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Current stage" required><select className={sel} value={f.stage} onChange={e => set('stage', e.target.value)}><option value="new">Newly added</option><option value="screening">Under screening</option><option value="shortlisted">Shortlisted</option></select></Field>
          <Field label="Next follow-up"><input type="datetime-local" className={fieldCls} value={f.next} min={istInput(new Date())} onChange={e => set('next', e.target.value)} /></Field>
          <Field label="College"><input className={fieldCls} value={f.college} onChange={e => set('college', e.target.value)} /></Field>
          <Field label="Degree"><input className={fieldCls} value={f.degree} onChange={e => set('degree', e.target.value)} /></Field>
          <Field label="Graduation year"><input inputMode="numeric" className={fieldCls} value={f.gradYear} onChange={e => set('gradYear', e.target.value)} /></Field>
          <Field label="Resume"><input type="file" accept=".pdf,.doc,.docx" className="block w-full text-[12px] text-[#475569] file:mr-2 file:h-8 file:px-3 file:rounded-full file:border file:border-[#E2E8F0] file:bg-white file:text-[12px] file:font-semibold" onChange={e => set('resume', e.target.files?.[0]?.name || '')} /></Field>
        </Grid>
        <Field label="Initial remarks"><textarea className={ta} value={f.remarks} onChange={e => set('remarks', e.target.value)} /></Field>
        {f.stage === 'shortlisted' && <div className="text-[11.5px] text-[#64748B]">A follow-up to contact this candidate within 24 hours is created automatically.</div>}
        {apiErr && <Note tone="warn">{apiErr}</Note>}
        <DrawerFooter>
          <button className={ghostBtn} disabled={busy} onClick={() => save('another')}>Save & add another</button>
          <button className={ghostBtn} disabled={busy} onClick={() => save('schedule')}>Save & schedule</button>
          <button className={primaryBtn} disabled={busy} onClick={() => save('close')}>{busy && <Spinner />}Save</button>
        </DrawerFooter>
      </div>
    </Drawer>
  );
}

/* =====================================================================
   Candidate profile edit — sections A–E
   ===================================================================== */
export function CandidateEditDrawer({ open, candidate, onClose, onSaved }: { open: boolean; candidate: Candidate | null; onClose: () => void; onSaved: Done }) {
  const [c, setC] = useState<Candidate | null>(candidate);
  const [dirty, setDirty] = useState(false); const [busy, setBusy] = useState(false); const [apiErr, setApiErr] = useState(''); const [err, setErr] = useState<Record<string, string>>({});
  useEffect(() => { if (open) { setC(candidate ? JSON.parse(JSON.stringify(candidate)) : null); setDirty(false); setApiErr(''); setErr({}); } }, [open, candidate]);
  if (!c) return null;
  const top = (k: keyof Candidate, v: string) => { setC({ ...c, [k]: v }); setDirty(true); };
  const nest = <G extends 'education' | 'professional' | 'links'>(g: G, k: keyof Candidate[G], v: string) => { setC({ ...c, [g]: { ...c[g], [k]: v } }); setDirty(true); };
  const save = async () => {
    const e: Record<string, string> = {};
    if (!c.name.trim()) e.name = 'Name is required'; if (!validPhone(c.phone)) e.phone = 'Invalid mobile'; if (c.altPhone && !validPhone(c.altPhone)) e.altPhone = 'Invalid mobile';
    if (!validEmail(c.email || '')) e.email = 'Invalid e-mail'; (['linkedin', 'portfolio', 'github'] as const).forEach(k => { if (!validUrl(c.links[k] || '')) e[k] = 'Invalid link'; });
    setErr(e); if (Object.keys(e).length || busy) return;
    setBusy(true); setApiErr('');
    try { await hrApi.updateCandidate(c.id, c); setDirty(false); onSaved('Profile updated'); } catch (er) { setApiErr(errMsg(er)); } finally { setBusy(false); }
  };
  const close = () => { if (confirmLeave(dirty)) onClose(); };
  const I = ({ label, v, on, error, type = 'text' }: { label: string; v?: string; on: (s: string) => void; error?: string; type?: string }) => <Field label={label} error={error}><input type={type} className={fieldCls} value={v || ''} onChange={e => on(e.target.value)} /></Field>;
  return (
    <Drawer open={open} onClose={close} title={`Edit profile · ${c.code}`}>
      <div className="space-y-3">
        <SectionHead n="A" title="Personal information" />
        <Grid>
          {I({ label: 'Full name *', v: c.name, on: s => top('name', s), error: err.name })}
          {I({ label: 'Mobile *', v: c.phone, on: s => top('phone', s), error: err.phone })}
          {I({ label: 'Alternate mobile', v: c.altPhone, on: s => top('altPhone', s), error: err.altPhone })}
          {I({ label: 'E-mail', v: c.email, on: s => top('email', s), error: err.email })}
          {I({ label: 'City', v: c.city, on: s => top('city', s) })}
          {I({ label: 'State', v: c.state, on: s => top('state', s) })}
        </Grid>
        <SectionHead n="B" title="Education" />
        <Grid>
          {I({ label: 'College / university', v: c.education.college, on: s => nest('education', 'college', s) })}
          {I({ label: 'Degree', v: c.education.degree, on: s => nest('education', 'degree', s) })}
          {I({ label: 'Branch / specialisation', v: c.education.branch, on: s => nest('education', 'branch', s) })}
          {I({ label: 'Graduation year', v: c.education.gradYear, on: s => nest('education', 'gradYear', s) })}
          {I({ label: 'Current year of study', v: c.education.currentYear, on: s => nest('education', 'currentYear', s) })}
        </Grid>
        <SectionHead n="C" title="Professional" />
        <Grid>
          {I({ label: 'Experience', v: c.professional.experience, on: s => nest('professional', 'experience', s) })}
          {I({ label: 'Previous company', v: c.professional.prevCompany, on: s => nest('professional', 'prevCompany', s) })}
          {I({ label: 'Current role', v: c.professional.currentRole, on: s => nest('professional', 'currentRole', s) })}
          {I({ label: 'Skills', v: c.professional.skills, on: s => nest('professional', 'skills', s) })}
          {I({ label: 'Current compensation', v: c.professional.currentComp, on: s => nest('professional', 'currentComp', s) })}
          {I({ label: 'Expected compensation', v: c.professional.expectedComp, on: s => nest('professional', 'expectedComp', s) })}
          {I({ label: 'Notice period', v: c.professional.noticePeriod, on: s => nest('professional', 'noticePeriod', s) })}
          {I({ label: 'Earliest joining', v: c.professional.earliestJoining, on: s => nest('professional', 'earliestJoining', s), type: 'date' })}
          {I({ label: 'Availability', v: c.professional.availability, on: s => nest('professional', 'availability', s) })}
          {I({ label: 'Preferred work mode', v: c.professional.preferredMode, on: s => nest('professional', 'preferredMode', s) })}
        </Grid>
        <SectionHead n="D" title="Documents & links" />
        <Grid>
          <Field label="Resume"><input type="file" accept=".pdf,.doc,.docx" className="block w-full text-[12px] text-[#475569] file:mr-2 file:h-8 file:px-3 file:rounded-full file:border file:border-[#E2E8F0] file:bg-white file:text-[12px] file:font-semibold" onChange={e => nest('links', 'resumeName', e.target.files?.[0]?.name || c.links.resumeName || '')} />{c.links.resumeName && <span className="block mt-1 text-[11.5px] text-[#64748B]">Current: {c.links.resumeName}</span>}</Field>
          {I({ label: 'LinkedIn', v: c.links.linkedin, on: s => nest('links', 'linkedin', s), error: err.linkedin })}
          {I({ label: 'Portfolio', v: c.links.portfolio, on: s => nest('links', 'portfolio', s), error: err.portfolio })}
          {I({ label: 'GitHub', v: c.links.github, on: s => nest('links', 'github', s), error: err.github })}
        </Grid>
        <SectionHead n="E" title="Assignment & notes" />
        <Grid>
          {I({ label: 'Assigned HR', v: c.assignedHr, on: s => top('assignedHr', s) })}
          <Field label="Priority"><select className={sel} value={c.priority} onChange={e => top('priority', e.target.value)}>{PRIORITIES.map(p => <option key={p} value={p}>{cap(p)}</option>)}</select></Field>
        </Grid>
        <Field label="Remarks (visible to the hiring team)"><textarea className={ta} value={c.remarks || ''} onChange={e => top('remarks', e.target.value)} /></Field>
        <Field label="Internal notes (HR only)"><textarea className={ta} value={c.internalNotes || ''} onChange={e => top('internalNotes', e.target.value)} /></Field>
        {apiErr && <Note tone="warn">{apiErr}</Note>}
        <DrawerFooter><button className={ghostBtn} onClick={close}>Cancel</button><button className={primaryBtn} disabled={busy} onClick={save}>{busy && <Spinner />}Save profile</button></DrawerFooter>
      </div>
    </Drawer>
  );
}

/* =====================================================================
   Schedule / reschedule interview
   ===================================================================== */
const ONLINE: Mode[] = ['meet', 'teams', 'zoom'];
export function ScheduleDrawer({ open, row, rescheduleOf, onClose, onDone }: { open: boolean; row: CandidateRow | null; rescheduleOf?: Interview | null; onClose: () => void; onDone: Done }) {
  const { data: emps } = useLoad(() => hrApi.employees(), [open]);
  const next = () => { const d = new Date(Date.now() + 24 * 3600000); d.setHours(11, 0, 0, 0); return istInput(d); };
  const init = () => ({ round: rescheduleOf?.round || row?.currentRound || ROUNDS[0], mode: (rescheduleOf?.mode || 'meet') as Mode, start: next(), duration: String(rescheduleOf?.durationMin || 30), interviewer: rescheduleOf?.interviewer || '', panel: rescheduleOf?.panel.join(', ') || '', link: rescheduleOf?.link || '', location: rescheduleOf?.location || '', instructions: rescheduleOf?.instructions || '', agenda: rescheduleOf?.agenda || '', skills: rescheduleOf?.skills || '', notify: true, r24: true, r1: true, reason: '' });
  const [f, setF] = useState(init);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<Record<string, string>>({}); const [apiErr, setApiErr] = useState('');
  useEffect(() => { if (open) { setF(init()); setErr({}); setApiErr(''); } }, [open, row?.id, rescheduleOf?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!row) return null;
  const set = (k: keyof ReturnType<typeof init>, v: string | boolean) => setF(p => ({ ...p, [k]: v }));
  const end = new Date(new Date(f.start).getTime() + Number(f.duration || 0) * 60000);
  const interviewers = (emps || []).map(e => ({ name: e.name, title: `${e.designation} · ${e.department}` }));

  const submit = async (draft: boolean) => {
    const e: Record<string, string> = {};
    if (!f.start) e.start = 'Pick a date and time'; else if (new Date(f.start).getTime() < Date.now()) e.start = 'This time is in the past';
    if (!f.interviewer) e.interviewer = 'Select the interviewer';
    if (!Number(f.duration) || Number(f.duration) < 10) e.duration = 'At least 10 minutes';
    if (ONLINE.includes(f.mode) && !draft) { if (!f.link) e.link = 'A meeting link is required for online interviews'; else if (!validUrl(f.link)) e.link = 'Enter a valid https:// link'; }
    if (f.mode === 'in_person' && !f.location.trim() && !draft) e.location = 'Add the interview location';
    if (rescheduleOf && !f.reason.trim()) e.reason = 'Give a reason for rescheduling';
    setErr(e); if (Object.keys(e).length || busy) return;
    setBusy(true); setApiErr('');
    try {
      const iv = interviewers.find(i => i.name === f.interviewer);
      await hrApi.scheduleInterview({ candidateId: row.candidateId, applicationId: row.id, candidateName: row.candidate.name, candidateCode: row.candidate.code, phone: row.candidate.phone, email: row.candidate.email,
        jobTitle: row.jobTitle, department: row.department, round: f.round, mode: f.mode, start: new Date(f.start).toISOString(), durationMin: Number(f.duration), interviewer: f.interviewer, interviewerTitle: iv?.title || '',
        panel: f.panel.split(',').map(s => s.trim()).filter(Boolean), link: f.link || undefined, location: f.location || undefined, instructions: f.instructions || undefined, agenda: f.agenda || undefined, skills: f.skills || undefined,
        notify: f.notify && !draft, draft, rescheduleOf: rescheduleOf?.id });
      if (rescheduleOf) await hrApi.interviewAction(rescheduleOf.id, { action: 'reschedule_mark', payload: { reason: f.reason } });
      onDone(draft ? 'Draft saved' : rescheduleOf ? 'Interview rescheduled' : 'Interview scheduled');
    } catch (er) { setApiErr(errMsg(er)); } finally { setBusy(false); }
  };
  return (
    <Drawer open={open} onClose={onClose} title={rescheduleOf ? 'Reschedule interview' : 'Schedule interview'}>
      <div className="space-y-3">
        <div className="rounded-xl bg-[#F8FAFC] px-3 py-2.5 text-[12.5px]"><span className="font-semibold text-[#0F172A]">{row.candidate.name}</span><span className="text-[#64748B]"> · {row.candidate.code} · {row.jobTitle}</span></div>
        {rescheduleOf && <Note>Current slot: {fmtDateTime(rescheduleOf.start)} with {rescheduleOf.interviewer}. The old slot is kept in history as “Rescheduled”.</Note>}
        <Grid>
          <Field label="Interview round" required><select className={sel} value={f.round} onChange={e => set('round', e.target.value)}>{ROUNDS.map(r => <option key={r}>{r}</option>)}</select></Field>
          <Field label="Mode" required><select className={sel} value={f.mode} onChange={e => set('mode', e.target.value)}>{Object.entries(MODE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Date & time (IST)" required error={err.start}><input type="datetime-local" className={fieldCls} min={istInput(new Date())} value={f.start} onChange={e => set('start', e.target.value)} /></Field>
          <Field label="Duration (minutes)" required error={err.duration}><select className={sel} value={f.duration} onChange={e => set('duration', e.target.value)}>{[15, 20, 30, 45, 60, 90].map(n => <option key={n} value={n}>{n} min</option>)}</select></Field>
        </Grid>
        {f.start && <div className="text-[12px] text-[#64748B]">Ends at <span className="font-semibold text-[#0F172A]">{end.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}</span>. Interviewer and candidate overlaps are checked when you save.</div>}
        <Field label="Interviewer" required error={err.interviewer}><select className={sel} value={f.interviewer} onChange={e => set('interviewer', e.target.value)}><option value="">Select…</option>{interviewers.map(i => <option key={i.name} value={i.name}>{i.name} — {i.title}</option>)}</select></Field>
        <Field label="Panel members (optional)"><input className={fieldCls} value={f.panel} onChange={e => set('panel', e.target.value)} placeholder="Comma separated names" /></Field>
        {ONLINE.includes(f.mode) && <Field label="Meeting link" required error={err.link}><input className={fieldCls} value={f.link} onChange={e => set('link', e.target.value)} placeholder="https://meet.google.com/…" /></Field>}
        {f.mode === 'in_person' && <Field label="Location" required error={err.location}><input className={fieldCls} value={f.location} onChange={e => set('location', e.target.value)} /></Field>}
        {f.mode === 'phone' && <div className="text-[12px] text-[#64748B]">The interviewer calls {row.candidate.phone}.</div>}
        <Field label="Agenda / focus skills"><input className={fieldCls} value={f.skills} onChange={e => set('skills', e.target.value)} /></Field>
        <Field label="Instructions for the candidate"><textarea className={ta} value={f.instructions} onChange={e => set('instructions', e.target.value)} /></Field>
        {rescheduleOf && <Field label="Reason for rescheduling" required error={err.reason}><input className={fieldCls} value={f.reason} onChange={e => set('reason', e.target.value)} /></Field>}
        <div className="rounded-xl border border-[#EEF2F6] p-3 space-y-1.5 text-[12.5px] text-[#334155]">
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-[#00A86B]" checked={f.notify} onChange={e => set('notify', e.target.checked)} />Notify candidate and interviewer</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-[#00A86B]" checked={f.r24} onChange={e => set('r24', e.target.checked)} />Reminder 24 hours before</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-[#00A86B]" checked={f.r1} onChange={e => set('r1', e.target.checked)} />Reminder 1 hour before</label>
          <div className="text-[11px] text-[#94A3B8]">Notifications are sent once the messaging integration is connected; until then they are logged only.</div>
        </div>
        {apiErr && <Note tone="warn">{apiErr}</Note>}
        <DrawerFooter>
          <button className={ghostBtn} onClick={onClose}>Cancel</button>
          {!rescheduleOf && <button className={ghostBtn} disabled={busy} onClick={() => submit(true)}>Save draft</button>}
          <button className={primaryBtn} disabled={busy} onClick={() => submit(false)}>{busy && <Spinner />}{rescheduleOf ? 'Reschedule' : 'Schedule interview'}</button>
        </DrawerFooter>
      </div>
    </Drawer>
  );
}

/* =====================================================================
   Interview context forms: complete · no show · cancel
   ===================================================================== */
export function InterviewOutcomeModal({ kind, iv, onClose, onDone, onFeedback }: { kind: 'complete' | 'no_show' | 'cancel' | null; iv: Interview | null; onClose: () => void; onDone: Done; onFeedback?: (iv: Interview) => void }) {
  const [f, setF] = useState({ actualStart: '', actualEnd: '', conductedBy: '', attended: true, summary: '', feedbackNow: true, reason: '', contacted: false, followUpAt: '', remarks: '', cancelledBy: 'candidate' });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { if (iv && kind) { const s = new Date(iv.actualStart || iv.start); setF({ actualStart: istInput(s), actualEnd: istInput(new Date(iv.actualEnd ? new Date(iv.actualEnd) : new Date(s.getTime() + iv.durationMin * 60000))), conductedBy: iv.interviewer, attended: true, summary: '', feedbackNow: true, reason: '', contacted: false, followUpAt: '', remarks: '', cancelledBy: 'candidate' }); setErr(''); } }, [iv?.id, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!iv || !kind) return null;
  const set = (k: keyof typeof f, v: string | boolean) => setF(p => ({ ...p, [k]: v }));
  const dur = Math.round((new Date(f.actualEnd).getTime() - new Date(f.actualStart).getTime()) / 60000);
  const submit = async () => {
    if (busy) return;
    if (kind === 'complete') { if (!(dur > 0)) return setErr('End time must be after the start time'); if (new Date(f.actualEnd).getTime() > Date.now() + 60000) return setErr('End time cannot be in the future'); if (!f.attended) return setErr('Confirm the candidate attended, or mark the interview as a no show'); }
    if ((kind === 'no_show' || kind === 'cancel') && !f.reason) return setErr('Select a reason');
    setBusy(true); setErr('');
    try {
      if (kind === 'complete') await hrApi.interviewAction(iv.id, { action: 'complete', payload: { actualStart: new Date(f.actualStart).toISOString(), actualEnd: new Date(f.actualEnd).toISOString(), conductedBy: f.conductedBy, summary: f.summary, durationMin: dur, feedbackNow: false } });
      if (kind === 'no_show') await hrApi.interviewAction(iv.id, { action: 'no_show', payload: { reason: f.reason, contacted: f.contacted, followUpAt: f.followUpAt ? new Date(f.followUpAt).toISOString() : undefined, remarks: f.remarks } });
      if (kind === 'cancel') await hrApi.interviewAction(iv.id, { action: 'cancel', payload: { cancelledBy: f.cancelledBy, reason: f.reason, remarks: f.remarks } });
      onDone(kind === 'complete' ? 'Interview marked completed' : kind === 'no_show' ? 'Marked as no show' : 'Interview cancelled');
      if (kind === 'complete' && f.feedbackNow) onFeedback?.(iv);
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  const title = kind === 'complete' ? 'Mark interview completed' : kind === 'no_show' ? 'Mark candidate no show' : 'Cancel interview';
  return (
    <Modal open onClose={onClose} title={title} footer={<><button className={ghostBtn} onClick={onClose}>Back</button><button className={primaryBtn} disabled={busy} onClick={submit}>{busy && <Spinner />}Confirm</button></>}>
      <div className="space-y-3">
        <div className="text-[12.5px] text-[#64748B]"><span className="font-semibold text-[#0F172A]">{iv.candidateName}</span> · {iv.round} · {fmtDateTime(iv.start)}</div>
        {kind === 'complete' && <>
          <Grid>
            <Field label="Actual start" required><input type="datetime-local" className={fieldCls} value={f.actualStart} onChange={e => set('actualStart', e.target.value)} /></Field>
            <Field label="Actual end" required><input type="datetime-local" className={fieldCls} value={f.actualEnd} onChange={e => set('actualEnd', e.target.value)} /></Field>
          </Grid>
          <div className="text-[12px] text-[#64748B]">Duration: <span className="font-semibold text-[#0F172A]">{dur > 0 ? `${dur} min` : '—'}</span> · recorded as <span className="font-semibold">manual entry</span> (no meeting integration).</div>
          <Field label="Conducted by"><input className={fieldCls} value={f.conductedBy} onChange={e => set('conductedBy', e.target.value)} /></Field>
          <Field label="Short summary"><textarea className={ta} value={f.summary} onChange={e => set('summary', e.target.value)} /></Field>
          <label className="flex items-center gap-2 text-[12.5px] text-[#334155]"><input type="checkbox" className="accent-[#00A86B]" checked={f.attended} onChange={e => set('attended', e.target.checked)} />The candidate attended this interview</label>
          <label className="flex items-center gap-2 text-[12.5px] text-[#334155]"><input type="checkbox" className="accent-[#00A86B]" checked={f.feedbackNow} onChange={e => set('feedbackNow', e.target.checked)} />Open the scorecard next</label>
        </>}
        {kind === 'no_show' && <>
          <Field label="Reason" required><select className={sel} value={f.reason} onChange={e => set('reason', e.target.value)}><option value="">Select…</option>{['Did not join / no response', 'Phone switched off', 'Declined at the last minute', 'Joined too late', 'Technical issue at candidate end', 'Other'].map(r => <option key={r}>{r}</option>)}</select></Field>
          <label className="flex items-center gap-2 text-[12.5px] text-[#334155]"><input type="checkbox" className="accent-[#00A86B]" checked={f.contacted} onChange={e => set('contacted', e.target.checked)} />I tried to contact the candidate</label>
          <Field label="Follow up on"><input type="datetime-local" className={fieldCls} min={istInput(new Date())} value={f.followUpAt} onChange={e => set('followUpAt', e.target.value)} /></Field>
          <Field label="Remarks"><input className={fieldCls} value={f.remarks} onChange={e => set('remarks', e.target.value)} /></Field>
        </>}
        {kind === 'cancel' && <>
          <Field label="Cancelled by" required><select className={sel} value={f.cancelledBy} onChange={e => set('cancelledBy', e.target.value)}><option value="candidate">Candidate</option><option value="company">Company</option></select></Field>
          <Field label="Reason" required><select className={sel} value={f.reason} onChange={e => set('reason', e.target.value)}><option value="">Select…</option>{['Candidate not available', 'Candidate withdrew', 'Interviewer unavailable', 'Position on hold', 'Duplicate booking', 'Other'].map(r => <option key={r}>{r}</option>)}</select></Field>
          <Field label="Remarks"><input className={fieldCls} value={f.remarks} onChange={e => set('remarks', e.target.value)} /></Field>
        </>}
        {err && <Note tone="warn">{err}</Note>}
      </div>
    </Modal>
  );
}

/* =====================================================================
   Evaluation scorecard
   ===================================================================== */
export function EvaluationDrawer({ iv, onClose, onDone }: { iv: Interview | null; onClose: () => void; onDone: Done }) {
  const comps = iv ? SCORECARDS[iv.department] || SCORECARDS.Sales : [];
  const [ratings, setRatings] = useState<Record<string, number | null>>({});
  const [f, setF] = useState({ strengths: '', improvements: '', notes: '', nextStep: '', comp: '', rec: '' as Recommendation | '' });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { if (iv) { const ev = iv.evaluation; setRatings(ev?.ratings || Object.fromEntries(comps.map(c => [c, null]))); setF({ strengths: ev?.strengths || '', improvements: ev?.improvements || '', notes: ev?.notes || '', nextStep: ev?.nextStep || '', comp: ev?.compRecommendation || '', rec: ev?.recommendation || '' }); setErr(''); } }, [iv?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = useMemo(() => scoreOf(ratings), [ratings]);
  if (!iv) return null;
  const submit = async () => {
    if (busy) return;
    if (!s.assessed) return setErr('Rate at least one competency');
    if (!f.rec) return setErr('Choose a final recommendation');
    if (!f.strengths.trim() && !f.improvements.trim()) return setErr('Add strengths or areas of improvement so the decision is traceable');
    setBusy(true); setErr('');
    try { await hrApi.submitEvaluation(iv.id, { template: iv.department, ratings, strengths: f.strengths, improvements: f.improvements, notes: f.notes, nextStep: f.nextStep, compRecommendation: f.comp, recommendation: f.rec, score: s.score, assessed: s.assessed, total: s.total }); onDone('Scorecard submitted'); }
    catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Drawer open onClose={onClose} title={`Scorecard · ${iv.candidateName}`}>
      <div className="space-y-3">
        <div className="text-[12.5px] text-[#64748B]">{iv.jobTitle} · {iv.round} · {iv.department} template</div>
        <div className="rounded-xl border border-[#EEF2F6] divide-y divide-[#EEF2F6]">
          {comps.map(c => (
            <div key={c} className="px-3 py-2.5">
              <div className="flex items-center justify-between gap-2"><span className="text-[13px] font-medium text-[#0F172A]">{c}</span><span className="text-[11.5px] text-[#64748B]">{ratings[c] ? RATING_LABEL[ratings[c]!] : 'Not assessed'}</span></div>
              <div className="mt-1.5 flex flex-wrap gap-1" role="radiogroup" aria-label={c}>
                {[1, 2, 3, 4, 5].map(n => <button key={n} type="button" role="radio" aria-checked={ratings[c] === n} onClick={() => setRatings(r => ({ ...r, [c]: n }))} className={`w-9 h-8 rounded-lg border text-[12.5px] font-semibold ${ratings[c] === n ? 'border-[#00A86B] bg-[#00A86B] text-white' : 'border-[#E2E8F0] text-[#475569] hover:border-[#CBD5E1]'}`}>{n}</button>)}
                <button type="button" role="radio" aria-checked={ratings[c] == null} onClick={() => setRatings(r => ({ ...r, [c]: null }))} className={`h-8 px-2.5 rounded-lg border text-[11.5px] font-semibold ${ratings[c] == null ? 'border-[#94A3B8] bg-[#F1F5F9] text-[#334155]' : 'border-[#E2E8F0] text-[#64748B]'}`}>N/A</button>
              </div>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between rounded-xl bg-[#F8FAFC] px-3 py-2.5">
          <div className="text-[12.5px] text-[#64748B]">Average of assessed ({s.assessed}/{s.total})</div>
          <div className="text-[20px] font-semibold text-[#0F172A]" style={tnum}>{s.score ?? '—'}<span className="text-[12px] text-[#94A3B8]"> / 5</span></div>
        </div>
        <Field label="Key strengths"><textarea className={ta} value={f.strengths} onChange={e => setF({ ...f, strengths: e.target.value })} /></Field>
        <Field label="Areas of improvement"><textarea className={ta} value={f.improvements} onChange={e => setF({ ...f, improvements: e.target.value })} /></Field>
        <Grid>
          <Field label="Recommended next step"><input className={fieldCls} value={f.nextStep} onChange={e => setF({ ...f, nextStep: e.target.value })} /></Field>
          <Field label="Compensation recommendation"><input className={fieldCls} value={f.comp} onChange={e => setF({ ...f, comp: e.target.value })} /></Field>
        </Grid>
        <Field label="Interviewer notes (internal)"><textarea className={ta} value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} /></Field>
        <Field label="Final recommendation" required><select className={sel} value={f.rec} onChange={e => setF({ ...f, rec: e.target.value as Recommendation })}><option value="">Select…</option>{Object.entries(RECOMMENDATION).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}</select></Field>
        <div className="text-[11.5px] text-[#64748B]">The score supports the decision; it never selects or rejects the candidate by itself.</div>
        {err && <Note tone="warn">{err}</Note>}
        <DrawerFooter><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy} onClick={submit}>{busy && <Spinner />}Submit scorecard</button></DrawerFooter>
      </div>
    </Drawer>
  );
}

/* =====================================================================
   Candidate status forms (contact / shortlist / hold / reject / select / …)
   ===================================================================== */
type StatusKind = Exclude<CandidateAction, 'schedule' | 'offer' | 'followup' | 'note'>;
const REJECT_REASONS = ['Communication skills', 'Role fit', 'Technical skills', 'Salary expectations', 'Availability / location', 'Did not respond', 'Failed assessment', 'Other'];
export function StatusModal({ kind, row, onClose, onDone }: { kind: StatusKind | null; row: CandidateRow | null; onClose: () => void; onDone: Done }) {
  const [f, setF] = useState({ contact: 'connected' as Disposition, remarks: '', next: '', reason: '', reviewDate: '', reviewer: '', future: true });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { setF({ contact: 'connected', remarks: '', next: '', reason: '', reviewDate: '', reviewer: '', future: true }); setErr(''); }, [kind, row?.id]);
  if (!kind || !row) return null;
  const T: Record<StatusKind, string> = { contact: 'Log contact', screen: 'Move to screening', shortlist: 'Shortlist candidate', hold: 'Put on hold', resume: 'Resume from hold', reject: 'Reject candidate', select: 'Select candidate', withdraw: 'Mark withdrawn', reopen: 'Reopen candidate' };
  const submit = async () => {
    if (busy) return;
    if (kind === 'contact' && f.contact === 'callback' && !f.next) return setErr('A callback needs a follow-up time');
    if (kind === 'hold' && (!f.reason.trim() || !f.reviewDate)) return setErr('Add a hold reason and a review date');
    if (kind === 'reject' && !f.reason) return setErr('Select a rejection reason');
    if ((kind === 'withdraw' || kind === 'reopen') && !f.reason.trim()) return setErr('A reason is required');
    if (kind === 'select' && !f.remarks.trim()) return setErr('Add a short selection note');
    setBusy(true); setErr('');
    const next = f.next ? new Date(f.next).toISOString() : undefined;
    try {
      const b: Parameters<typeof hrApi.transition>[1] =
        kind === 'contact' ? { action: `Contact — ${DISPOSITION[f.contact].label}`, contact: f.contact, remarks: f.remarks, nextFollowUpAt: next, stage: f.contact === 'not_interested' ? 'withdrawn' : undefined }
        : kind === 'screen' ? { action: 'Moved to screening', stage: 'screening', remarks: f.remarks }
        : kind === 'shortlist' ? { action: 'Shortlisted', stage: 'shortlisted', remarks: f.remarks, nextFollowUpAt: next }
        : kind === 'hold' ? { action: 'Put on hold', stage: 'on_hold', remarks: f.reason, hold: { reason: f.reason, reviewDate: f.reviewDate, reviewer: f.reviewer || row.candidate.assignedHr } }
        : kind === 'resume' ? { action: 'Resumed from hold', stage: '__prev' as Stage, remarks: f.remarks }
        : kind === 'reject' ? { action: 'Rejected', stage: 'rejected', decision: 'rejected', remarks: f.remarks, rejection: { stage: row.stage, reason: f.reason, remarks: f.remarks, futureEligible: f.future } }
        : kind === 'select' ? { action: 'Selected', stage: 'selected', decision: 'selected', remarks: f.remarks }
        : kind === 'withdraw' ? { action: 'Withdrawn', stage: 'withdrawn', remarks: f.reason }
        : { action: 'Reopened (correction)', stage: 'screening', remarks: f.reason, correction: true };
      await hrApi.transition(row.id, b); onDone(`${T[kind]} — done`);
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={T[kind]} footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy} onClick={submit}>{busy && <Spinner />}Save</button></>}>
      <div className="space-y-3">
        <div className="text-[12.5px] text-[#64748B]"><span className="font-semibold text-[#0F172A]">{row.candidate.name}</span> · {row.jobTitle}</div>
        {kind === 'contact' && <Field label="Outcome" required><select className={sel} value={f.contact} onChange={e => setF({ ...f, contact: e.target.value as Disposition })}>{Object.entries(DISPOSITION).filter(([k]) => k !== 'not_contacted').map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}</select></Field>}
        {(kind === 'contact' || kind === 'shortlist') && <Field label={kind === 'contact' && f.contact === 'callback' ? 'Callback at *' : 'Next follow-up'}><input type="datetime-local" className={fieldCls} min={istInput(new Date())} value={f.next} onChange={e => setF({ ...f, next: e.target.value })} /></Field>}
        {kind === 'hold' && <>
          <Field label="Hold reason" required><input className={fieldCls} value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} /></Field>
          <Grid>
            <Field label="Review date" required><input type="date" className={fieldCls} min={todayYmd()} value={f.reviewDate} onChange={e => setF({ ...f, reviewDate: e.target.value })} /></Field>
            <Field label="Reviewer"><input className={fieldCls} value={f.reviewer} onChange={e => setF({ ...f, reviewer: e.target.value })} placeholder={row.candidate.assignedHr} /></Field>
          </Grid>
        </>}
        {kind === 'reject' && <>
          <Field label="Reason" required><select className={sel} value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })}><option value="">Select…</option>{REJECT_REASONS.map(r => <option key={r}>{r}</option>)}</select></Field>
          <label className="flex items-center gap-2 text-[12.5px] text-[#334155]"><input type="checkbox" className="accent-[#00A86B]" checked={f.future} onChange={e => setF({ ...f, future: e.target.checked })} />Eligible for future openings</label>
        </>}
        {(kind === 'withdraw' || kind === 'reopen') && <Field label="Reason" required><input className={fieldCls} value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} /></Field>}
        {kind === 'reopen' && <Note>Reopening is recorded as a correction in the audit history.</Note>}
        {kind !== 'hold' && kind !== 'withdraw' && kind !== 'reopen' && <Field label={kind === 'select' ? 'Selection note *' : 'Remarks'}><textarea className={ta} value={f.remarks} onChange={e => setF({ ...f, remarks: e.target.value })} /></Field>}
        {err && <Note tone="warn">{err}</Note>}
      </div>
    </Modal>
  );
}

/* =====================================================================
   Follow-up, note
   ===================================================================== */
export const FU_LABEL: Record<FollowUpType, string> = {
  initial_contact: 'Initial contact', callback: 'Callback', interview_confirmation: 'Interview confirmation', interview_reminder: 'Interview reminder', interview_feedback: 'Interview feedback',
  salary: 'Salary discussion', offer_acceptance: 'Offer acceptance', documents: 'Documents', joining_confirmation: 'Joining confirmation', post_joining: 'Post-joining check-in', hold_review: 'Hold review',
};
export function FollowUpModal({ row, onClose, onDone }: { row: CandidateRow | null; onClose: () => void; onDone: Done }) {
  const [f, setF] = useState({ type: 'callback' as FollowUpType, due: '', priority: 'medium' as Priority, channel: 'call' as FollowUp['channel'], remarks: '' });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { setF({ type: 'callback', due: '', priority: 'medium', channel: 'call', remarks: '' }); setErr(''); }, [row?.id]);
  if (!row) return null;
  const submit = async () => {
    if (busy) return; if (!f.due) return setErr('Pick a date and time'); if (new Date(f.due).getTime() < Date.now()) return setErr('The follow-up time is in the past');
    setBusy(true); setErr('');
    try { await hrApi.createFollowUp({ candidateId: row.candidateId, candidateName: row.candidate.name, jobTitle: row.jobTitle, type: f.type, dueAt: new Date(f.due).toISOString(), priority: f.priority, assignedHr: row.candidate.assignedHr, channel: f.channel, remarks: f.remarks }); onDone('Follow-up scheduled'); }
    catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Schedule follow-up" footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy} onClick={submit}>{busy && <Spinner />}Schedule</button></>}>
      <div className="space-y-3">
        <div className="text-[12.5px] text-[#64748B]"><span className="font-semibold text-[#0F172A]">{row.candidate.name}</span> · {row.jobTitle}</div>
        <Grid>
          <Field label="Type" required><select className={sel} value={f.type} onChange={e => setF({ ...f, type: e.target.value as FollowUpType })}>{Object.entries(FU_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Due" required><input type="datetime-local" className={fieldCls} min={istInput(new Date())} value={f.due} onChange={e => setF({ ...f, due: e.target.value })} /></Field>
          <Field label="Priority"><select className={sel} value={f.priority} onChange={e => setF({ ...f, priority: e.target.value as Priority })}>{PRIORITIES.map(p => <option key={p} value={p}>{cap(p)}</option>)}</select></Field>
          <Field label="Channel"><select className={sel} value={f.channel} onChange={e => setF({ ...f, channel: e.target.value as FollowUp['channel'] })}><option value="call">Call</option><option value="whatsapp">WhatsApp</option><option value="email">E-mail</option></select></Field>
        </Grid>
        <Field label="Remarks"><textarea className={ta} value={f.remarks} onChange={e => setF({ ...f, remarks: e.target.value })} /></Field>
        {err && <Note tone="warn">{err}</Note>}
      </div>
    </Modal>
  );
}
export function NoteModal({ row, onClose, onDone }: { row: CandidateRow | null; onClose: () => void; onDone: Done }) {
  const [t, setT] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { setT(''); setErr(''); }, [row?.id]);
  if (!row) return null;
  const submit = async () => { if (!t.trim() || busy) return; setBusy(true); try { await hrApi.addNote(row.candidateId, t.trim()); onDone('Note added'); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } };
  return (
    <Modal open onClose={onClose} title={`Note · ${row.candidate.name}`} footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy || !t.trim()} onClick={submit}>{busy && <Spinner />}Add note</button></>}>
      <textarea autoFocus className={ta} value={t} onChange={e => setT(e.target.value)} placeholder="Visible in the candidate timeline" />
      {err && <div className="mt-2"><Note tone="warn">{err}</Note></div>}
    </Modal>
  );
}

/* =====================================================================
   Offer draft / revision
   ===================================================================== */
export function OfferDrawer({ row, offer, jobs, onClose, onDone }: { row: CandidateRow | null; offer?: Offer | null; jobs: JobOpening[]; onClose: () => void; onDone: Done }) {
  const job = jobs.find(j => j.id === (offer?.jobId || row?.jobId));
  const init = () => ({ designation: offer?.designation || job?.title || '', employmentType: offer?.employmentType || job?.employmentType || 'internship', fixedPay: String(offer?.fixedPay ?? job?.maxPay ?? ''), incentive: offer?.incentive || job?.incentives || '',
    joiningDate: offer?.joiningDate?.slice(0, 10) || job?.expectedJoining?.slice(0, 10) || '', duration: offer?.duration || job?.duration || '', probation: offer?.probation || job?.probation || '', manager: offer?.manager || job?.reportingManager || '',
    hours: offer?.hours || '10:00 AM – 7:00 PM, Mon–Sat', workMode: offer?.workMode || job?.workMode || 'on_site', validTill: offer?.validTill?.slice(0, 10) || '', terms: offer?.terms || '', template: offer?.template || (job?.employmentType === 'internship' ? 'Internship offer' : 'Employment offer'), remarks: offer?.remarks || '' });
  const [f, setF] = useState(init);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { setF(init()); setErr(''); }, [row?.id, offer?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!row && !offer) return null;
  const set = (k: keyof ReturnType<typeof init>, v: string) => setF(p => ({ ...p, [k]: v }));
  const submit = async () => {
    if (busy) return;
    if (!f.designation.trim() || !f.joiningDate || !f.validTill) return setErr('Designation, joining date and validity are required');
    if (f.validTill < todayYmd()) return setErr('Validity must be a future date');
    if (f.employmentType !== 'internship' && !(Number(f.fixedPay) > 0)) return setErr('Enter the fixed compensation');
    setBusy(true); setErr('');
    try {
      await hrApi.saveOffer({ id: offer?.id, applicationId: offer?.applicationId || row!.id, designation: f.designation, department: offer?.department || row!.department, employmentType: f.employmentType as Offer['employmentType'], fixedPay: Number(f.fixedPay || 0), incentive: f.incentive,
        joiningDate: f.joiningDate, duration: f.duration, probation: f.probation, manager: f.manager, hours: f.hours, workMode: f.workMode as Offer['workMode'], validTill: f.validTill, terms: f.terms, template: f.template, remarks: f.remarks });
      onDone(offer ? 'Offer revised — submit it for approval again' : 'Offer draft created');
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Drawer open onClose={onClose} title={offer ? `Revise offer · ${offer.offerNo} (v${offer.version})` : `New offer · ${row!.candidate.name}`}>
      <div className="space-y-3">
        <Note>Drafts need approval before they can be released. Releasing is a separate, explicit step.</Note>
        <Grid>
          <Field label="Designation" required><input className={fieldCls} value={f.designation} onChange={e => set('designation', e.target.value)} /></Field>
          <Field label="Employment type"><select className={sel} value={f.employmentType} onChange={e => set('employmentType', e.target.value)}>{Object.entries(EMP_TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label={f.employmentType === 'internship' ? 'Stipend (₹ / month)' : 'Fixed pay (₹ / month)'}><input type="number" min={0} className={fieldCls} value={f.fixedPay} onChange={e => set('fixedPay', e.target.value)} /></Field>
          <Field label="Incentive"><input className={fieldCls} value={f.incentive} onChange={e => set('incentive', e.target.value)} /></Field>
          <Field label="Joining date" required><input type="date" className={fieldCls} min={todayYmd()} value={f.joiningDate} onChange={e => set('joiningDate', e.target.value)} /></Field>
          <Field label="Offer valid till" required><input type="date" className={fieldCls} min={todayYmd()} value={f.validTill} onChange={e => set('validTill', e.target.value)} /></Field>
          <Field label="Duration"><input className={fieldCls} value={f.duration} onChange={e => set('duration', e.target.value)} /></Field>
          <Field label="Probation"><input className={fieldCls} value={f.probation} onChange={e => set('probation', e.target.value)} /></Field>
          <Field label="Reporting manager"><input className={fieldCls} value={f.manager} onChange={e => set('manager', e.target.value)} /></Field>
          <Field label="Work mode"><select className={sel} value={f.workMode} onChange={e => set('workMode', e.target.value)}>{Object.entries(WORK_MODE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        </Grid>
        <Field label="Working hours"><input className={fieldCls} value={f.hours} onChange={e => set('hours', e.target.value)} /></Field>
        <Field label="Template"><select className={sel} value={f.template} onChange={e => set('template', e.target.value)}>{['Internship offer', 'Employment offer', 'Contract offer'].map(t => <option key={t}>{t}</option>)}</select></Field>
        <Field label="Additional terms"><textarea className={ta} value={f.terms} onChange={e => set('terms', e.target.value)} /></Field>
        <Field label="Internal remarks"><input className={fieldCls} value={f.remarks} onChange={e => set('remarks', e.target.value)} /></Field>
        {err && <Note tone="warn">{err}</Note>}
        <DrawerFooter><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy} onClick={submit}>{busy && <Spinner />}{offer ? 'Save revision' : 'Save draft'}</button></DrawerFooter>
      </div>
    </Drawer>
  );
}

/* =====================================================================
   Onboarding — checklist, joining status, post-joining check-ins
   ===================================================================== */
const CHECK: [keyof Onboarding['checklist'], string][] = [['offer', 'Offer accepted'], ['docs', 'Documents received'], ['verify', 'Documents verified'], ['account', 'Quickpost account created'], ['department', 'Department assigned'], ['leader', 'Team leader assigned'], ['training', 'Training scheduled'], ['trainingDone', 'Training completed']];
export function OnboardingDrawer({ ob, onClose, onDone }: { ob: Onboarding | null; onClose: () => void; onDone: Done }) {
  const [o, setO] = useState<Onboarding | null>(ob); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { setO(ob ? JSON.parse(JSON.stringify(ob)) : null); setErr(''); }, [ob?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!o) return null;
  const done = CHECK.filter(([k]) => o.checklist[k]).length;
  const submit = async () => {
    if (busy) return;
    if (o.status === 'joined' && (!o.checklist.docs || !o.checklist.verify)) return setErr('Documents must be received and verified before marking joined');
    if (o.status === 'joined' && !o.employeeId?.trim()) return setErr('Map the joined candidate to an employee ID');
    if ((o.status === 'dropped' || o.status === 'no_show') && !o.dropReason?.trim()) return setErr('Add the drop-out reason');
    setBusy(true); setErr('');
    try { await hrApi.saveOnboarding(o.id, { ...o, status: o.status !== ob?.status ? o.status : undefined, joiningDate: new Date(o.joiningDate).toISOString() } as Partial<Onboarding>); onDone('Onboarding updated'); }
    catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Drawer open onClose={onClose} title={`Onboarding · ${o.candidateName}`}>
      <div className="space-y-3">
        <div className="text-[12.5px] text-[#64748B]">{o.designation} · {o.department} · recruited by {o.recruiter}</div>
        <Grid>
          <Field label="Joining status"><select className={sel} value={o.status} onChange={e => setO({ ...o, status: e.target.value as Onboarding['status'] })}>{Object.entries(JOINING_STATUS).filter(([k]) => k !== 'na').map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}</select></Field>
          <Field label="Joining date"><input type="date" className={fieldCls} value={o.joiningDate.slice(0, 10)} onChange={e => setO({ ...o, joiningDate: e.target.value })} /></Field>
          <Field label="Employee ID"><input className={fieldCls} value={o.employeeId || ''} onChange={e => setO({ ...o, employeeId: e.target.value })} placeholder="Links candidate → employee" /></Field>
          <Field label="Official e-mail"><input className={fieldCls} value={o.officialEmail || ''} onChange={e => setO({ ...o, officialEmail: e.target.value })} /></Field>
          <Field label="Team leader"><input className={fieldCls} value={o.teamLeader} onChange={e => setO({ ...o, teamLeader: e.target.value })} /></Field>
          <Field label="Training start"><input type="date" className={fieldCls} value={o.trainingStart?.slice(0, 10) || ''} onChange={e => setO({ ...o, trainingStart: e.target.value })} /></Field>
        </Grid>
        {(o.status === 'dropped' || o.status === 'no_show') && <Field label="Drop-out reason" required><input className={fieldCls} value={o.dropReason || ''} onChange={e => setO({ ...o, dropReason: e.target.value })} /></Field>}
        <div className="rounded-xl border border-[#EEF2F6]">
          <div className="px-3 py-2 flex items-center justify-between border-b border-[#EEF2F6]"><span className="text-[12.5px] font-semibold text-[#0F172A]">Checklist</span><span className="text-[12px] text-[#64748B]" style={tnum}>{done}/{CHECK.length}</span></div>
          <div className="p-2 grid grid-cols-1 sm:grid-cols-2 gap-1">
            {CHECK.map(([k, l]) => <label key={k} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#F8FAFC] text-[12.5px] text-[#334155]"><input type="checkbox" className="accent-[#00A86B]" checked={o.checklist[k]} onChange={e => setO({ ...o, checklist: { ...o.checklist, [k]: e.target.checked } })} />{l}</label>)}
          </div>
        </div>
        {o.postJoin.length > 0 && (
          <div className="rounded-xl border border-[#EEF2F6]">
            <div className="px-3 py-2 border-b border-[#EEF2F6] text-[12.5px] font-semibold text-[#0F172A]">Post-joining check-ins</div>
            <div className="divide-y divide-[#EEF2F6]">{o.postJoin.map((p, i) => (
              <div key={p.key} className="px-3 py-2 flex items-center gap-3">
                <input type="checkbox" className="accent-[#00A86B]" checked={p.done} onChange={e => { const pj = [...o.postJoin]; pj[i] = { ...p, done: e.target.checked }; setO({ ...o, postJoin: pj }); }} aria-label={p.label} />
                <div className="flex-1 min-w-0"><div className="text-[12.5px] text-[#0F172A]">{p.label}</div><div className="text-[11px] text-[#94A3B8]">Due {fmtDate(p.dueAt)}</div></div>
                <input className={`${fieldCls} !h-8 !w-40`} placeholder="Note" value={p.note || ''} onChange={e => { const pj = [...o.postJoin]; pj[i] = { ...p, note: e.target.value }; setO({ ...o, postJoin: pj }); }} />
              </div>))}</div>
          </div>
        )}
        {err && <Note tone="warn">{err}</Note>}
        <DrawerFooter><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy} onClick={submit}>{busy && <Spinner />}Save</button></DrawerFooter>
      </div>
    </Drawer>
  );
}

/* =====================================================================
   useCandidateActions — one place that opens the right form for a CRM row
   ===================================================================== */
export const ACTION_LABEL: Record<CandidateAction, string> = {
  contact: 'Log call / contact', screen: 'Move to screening', shortlist: 'Shortlist', schedule: 'Schedule interview', hold: 'Put on hold', resume: 'Resume from hold', reject: 'Reject',
  select: 'Select', offer: 'Create offer', withdraw: 'Mark withdrawn', reopen: 'Reopen', followup: 'Schedule follow-up', note: 'Add note',
};
export function useCandidateActions(onChanged: () => void, jobs: JobOpening[] = []) {
  const [kind, setKind] = useState<CandidateAction | null>(null);
  const [row, setRow] = useState<CandidateRow | null>(null);
  const { toast, showToast, closeToast } = useToast();
  const close = () => { setKind(null); setRow(null); };
  const done: Done = msg => { close(); if (msg) showToast('success', msg); onChanged(); };
  const open = (k: CandidateAction, r: CandidateRow) => { setRow(r); setKind(k); };
  const statusKinds: CandidateAction[] = ['contact', 'screen', 'shortlist', 'hold', 'resume', 'reject', 'select', 'withdraw', 'reopen'];
  const modals = (
    <>
      <StatusModal kind={kind && statusKinds.includes(kind) ? (kind as StatusKind) : null} row={row} onClose={close} onDone={done} />
      <ScheduleDrawer open={kind === 'schedule'} row={row} onClose={close} onDone={done} />
      {kind === 'followup' && <FollowUpModal row={row} onClose={close} onDone={done} />}
      {kind === 'note' && <NoteModal row={row} onClose={close} onDone={done} />}
      {kind === 'offer' && <OfferDrawer row={row} jobs={jobs} onClose={close} onDone={done} />}
      <Toast toast={toast} onClose={closeToast} />
    </>
  );
  return { open, modals, toast: showToast };
}

export type { Application };
