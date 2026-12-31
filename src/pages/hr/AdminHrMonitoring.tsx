import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { hrApi, errMsg } from './hrApi';
import type { ActivityEvent, HrMember, HrSettings, RecruitAlert } from './types';
import { DEFAULT_HR_SETTINGS, INTERVIEW_STATUS, JOB_STATUS, MODE_LABEL, ago, daysBetween, fmtDate, fmtDateTime, num } from './rules';
import { Avatar, Chip, Empty, ErrorBox, Field, HrPage, MiniSelect, Modal, PanelTitle, Skel, Spinner, StatCard, TableSkeleton, Tabs, card, fieldCls, ghostBtn, primaryBtn, tdCls, thCls, tnum, useLoad, todayYmd } from './ui';
import { PerformanceView } from './HrDaily';
import { useToast } from '../../hooks/useToast';
import { Toast } from '../../components/ui/Toast';

/* Admin → HR Monitoring. Owner only. Measures recruitment work recorded in Quickpost — no screen recording,
   keylogging or tracking outside the app. Alerts never apply penalties by themselves. */

type Tab = 'overview' | 'analytics' | 'jobs' | 'interviews' | 'activity' | 'alerts' | 'performance' | 'settings';
const ATT: Record<HrMember['attendance'], string> = { present: 'bg-[#ECFDF5] text-[#047857]', late: 'bg-[#FFF7ED] text-[#C2410C]', absent: 'bg-[#FEF2F2] text-[#B91C1C]', leave: 'bg-[#F0FDFA] text-[#0F766E]' };
const PRI: Record<RecruitAlert['priority'], string> = { critical: 'bg-[#FEF2F2] text-[#B91C1C]', high: 'bg-[#FFF7ED] text-[#C2410C]', medium: 'bg-[#FFFBEB] text-[#B45309]', low: 'bg-[#F1F5F9] text-[#475569]' };
const AL_ST: Record<RecruitAlert['status'], string> = { open: 'text-[#B91C1C]', acknowledged: 'text-[#B45309]', resolved: 'text-[#047857]', dismissed: 'text-[#64748B]' };
const t12 = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '—');
const hm = (m: number | null) => (m == null ? '—' : `${Math.floor(m / 60)}h ${m % 60}m`);
const rate = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : 'N/A');

export function AdminHrMonitoring() {
  const [sp, setSp] = useSearchParams(); const tab = (sp.get('tab') as Tab) || 'overview';
  const { data: members, sample, loading, error, reload } = useLoad(() => hrApi.admin.members(), []);
  const { data: alerts, reload: reloadA } = useLoad(() => hrApi.admin.alerts(), []);
  const openAlerts = (alerts || []).filter(a => a.status === 'open' || a.status === 'acknowledged').length;
  return (
    <HrPage ownerOnly title="HR Monitoring" subtitle="Recruitment progress, responsibilities and outcomes across the HR team" sample={sample}>
      <Tabs<Tab> value={tab} onChange={t => setSp({ tab: t })} tabs={[{ key: 'overview', label: 'Team overview' }, { key: 'analytics', label: 'Analytics' }, { key: 'jobs', label: 'Job openings' }, { key: 'interviews', label: 'Interviews' }, { key: 'activity', label: 'Activity timeline' }, { key: 'alerts', label: 'Alerts', count: openAlerts }, { key: 'performance', label: 'Performance' }, { key: 'settings', label: 'Settings' }]} />
      {tab === 'overview' && (error ? <ErrorBox message={error} onRetry={reload} /> : loading || !members ? <TableSkeleton /> : <Overview m={members} />)}
      {tab === 'analytics' && <Analytics />}
      {tab === 'jobs' && <JobsMonitor />}
      {tab === 'interviews' && <InterviewsMonitor />}
      {tab === 'activity' && <Activity />}
      {tab === 'alerts' && <Alerts list={alerts} reload={reloadA} />}
      {tab === 'performance' && <Performance m={members || []} reload={reload} />}
      {tab === 'settings' && <Settings />}
    </HrPage>
  );
}

function Overview({ m }: { m: HrMember[] }) {
  const sum = (k: keyof HrMember) => m.reduce((a, x) => a + (Number(x[k]) || 0), 0);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 xl:grid-cols-6 gap-3">
        <StatCard label="HR online today" value={`${m.filter(x => x.attendance === 'present' || x.attendance === 'late').length}/${m.length}`} sub={`${m.filter(x => x.attendance === 'late').length} late`} />
        <StatCard label="Applications reviewed" value={num(sum('reviewed'))} accent="#F59E0B" sub="Self-reported" />
        <StatCard label="Candidates contacted" value={num(sum('contacted'))} accent="#0EA5A4" />
        <StatCard label="Interviews conducted" value={num(sum('conducted'))} accent="#8B5CF6" sub={`${sum('scheduled')} scheduled`} />
        <StatCard label="Joined this month" value={num(sum('joined'))} accent="#00A86B" sub={`target ${sum('target')}`} />
        <StatCard label="Overdue follow-ups" value={num(sum('overdue'))} accent="#EF4444" to="/admin/hr-monitoring?tab=alerts" />
      </div>
      <div className={`${card} overflow-hidden`}>
        <div className="p-4 pb-2"><PanelTitle title="Today, per recruiter" hint="Active time counts only time spent working inside Quickpost" /></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[1180px]">
          <thead className="bg-[#F8FAFC] border-y border-[#EEF2F6]"><tr>{['HR', 'Attendance', 'Login', 'Active / idle', 'Now', 'Reviewed', 'Added', 'Contacted', 'Interviews', 'Feedback', 'Offers', 'Follow-ups', 'Last activity'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#EEF2F6]">{m.map(x => (
            <tr key={x.id} className="hover:bg-[#FAFBFC]">
              <td className={tdCls}><div className="flex items-center gap-2"><Avatar name={x.name} /><span className="font-medium text-[#0F172A]">{x.name}</span></div></td>
              <td className={tdCls}><span className={`h-6 px-2 rounded-md text-[11.5px] font-semibold capitalize inline-flex items-center ${ATT[x.attendance]}`}>{x.attendance}</span></td>
              <td className={tdCls} style={tnum}>{t12(x.loginAt)}</td>
              <td className={tdCls} style={tnum}>{hm(x.activeMin)}<div className="text-[11px] text-[#94A3B8]">{hm(x.idleMin)} idle</div></td>
              <td className={tdCls}>{x.currentPage || '—'}<div className="text-[11px] text-[#94A3B8]">{x.lastActiveAt ? ago(x.lastActiveAt) : ''}</div></td>
              {[x.reviewed, x.added, x.contacted].map((v, i) => <td key={i} className={tdCls} style={tnum}>{v}</td>)}
              <td className={tdCls} style={tnum}>{x.conducted}/{x.scheduled}</td><td className={tdCls} style={tnum}>{x.feedback}</td><td className={tdCls} style={tnum}>{x.offers}</td>
              <td className={tdCls} style={tnum}>{x.pendingFollowUps}{x.overdue > 0 && <span className="text-[#C2410C] font-semibold"> · {x.overdue} overdue</span>}</td>
              <td className={`${tdCls} text-[12px]`}>{x.lastActivity || '—'}</td>
            </tr>))}</tbody></table></div>
      </div>
    </div>
  );
}

function Analytics() {
  const { data: d, loading, error, reload } = useLoad(() => hrApi.dashboard('', '', {}), []);
  const { data: ivs } = useLoad(() => hrApi.interviews(), []);
  const { data: rows } = useLoad(() => hrApi.candidates({ page: 1, limit: 500 }), []);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !d) return <Skel className="h-96" />;
  const I = ivs || []; const done = I.filter(i => ['completed', 'feedback_pending'].includes(i.status)).length; const ns = I.filter(i => i.status === 'no_show').length;
  const fb = I.filter(i => i.evaluation && i.actualEnd).map(i => (new Date(i.evaluation!.submittedAt).getTime() - new Date(i.actualEnd!).getTime()) / 3600000);
  const dur = I.filter(i => i.actualStart && i.actualEnd).map(i => (new Date(i.actualEnd!).getTime() - new Date(i.actualStart!).getTime()) / 60000);
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const o = d.overview, h = d.hiring, f = (k: string) => d.funnel.find(x => x.key === k)?.value || 0;
  const metrics: [string, string, string][] = [
    ['Application review rate', rate(o.reviewed, o.received), 'Reviewed ÷ received (self-reported)'], ['Candidate contact rate', rate(o.contacted, o.added), 'Contacted ÷ added to CRM'],
    ['Interview attendance', rate(done, done + ns), 'Conducted ÷ (conducted + no shows)'], ['No-show rate', rate(ns, done + ns), 'No shows ÷ (conducted + no shows)'],
    ['Selection rate', rate(f('selected'), done), 'Selected ÷ interviews conducted'], ['Offer acceptance', rate(h.offersAccepted, h.offersReleased), 'Accepted ÷ released'],
    ['Offer → joining', rate(h.joined, h.offersAccepted), 'Joined ÷ accepted'], ['Dropout rate', rate(h.dropouts, h.offersAccepted), 'Dropped ÷ accepted'],
    ['Avg interview duration', avg(dur) == null ? 'N/A' : `${Math.round(avg(dur)!)} min`, 'Manual entries unless verified'], ['Avg feedback time', avg(fb) == null ? 'N/A' : `${avg(fb)!.toFixed(1)} h`, 'Interview end → scorecard'],
    ['30-day retention', h.retention30 == null ? 'N/A' : `${h.retention30}%`, 'Needs hires older than 30 days'], ['Time to hire', 'N/A', 'Available once joining dates accumulate'],
  ];
  const stuck = [['Screening', ['new', 'screening', 'screened']], ['Contact pending', ['shortlisted']], ['Interview feedback', ['interview']], ['Final selection', ['final_review']], ['Offer', ['offer']], ['Joining', ['onboarding']]] as const;
  const R = rows?.rows || [];
  const age = (s: readonly string[]) => { const x = R.filter(r => s.includes(r.stage)); return [x.filter(r => daysBetween(r.stageSince) < 1).length, x.filter(r => { const n = daysBetween(r.stageSince); return n >= 1 && n < 3; }).length, x.filter(r => { const n = daysBetween(r.stageSince); return n >= 3 && n < 7; }).length, x.filter(r => daysBetween(r.stageSince) >= 7).length]; };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{metrics.map(([l, v, hint]) => <div key={l} className={`${card} px-4 py-3`}><div className="text-[12px] text-[#64748B]">{l}</div><div className="text-[20px] font-semibold text-[#0F172A]" style={tnum}>{v}</div><div className="text-[11px] text-[#94A3B8]">{hint}</div></div>)}</div>
      <div className={`${card} overflow-hidden`}>
        <div className="p-4 pb-2"><PanelTitle title="Candidate stage aging" hint="Exact days in stage for individually tracked candidates. Platform backlog aging is not estimated from cumulative counts." /></div>
        <table className="w-full"><thead className="bg-[#F8FAFC] border-y border-[#EEF2F6]"><tr>{['Stage', '< 1 day', '1–3 days', '3–7 days', '7+ days'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#EEF2F6]">{stuck.map(([l, s]) => { const a = age(s); return <tr key={l}><td className={`${tdCls} font-medium text-[#0F172A]`}>{l}</td>{a.map((v, i) => <td key={i} className={tdCls} style={tnum}><span className={i === 3 && v ? 'text-[#C2410C] font-semibold' : ''}>{v}</span></td>)}</tr>; })}</tbody></table>
      </div>
      <div className={`${card} p-4`}>
        <PanelTitle title="Department-wise hiring" />
        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">{d.departments.map(x => <div key={x.name}><div className="flex justify-between text-[12.5px]"><span className="text-[#0F172A] font-medium">{x.name}</span><span className="text-[#64748B]" style={tnum}>{x.filled}/{x.required}</span></div><div className="mt-1 h-2 rounded-full bg-[#EEF2F6] overflow-hidden"><div className="h-full bg-[#00A86B] rounded-full" style={{ width: `${x.required ? Math.min(100, (x.filled / x.required) * 100) : 0}%` }} /></div></div>)}</div>
      </div>
    </div>
  );
}

function JobsMonitor() {
  const { data, loading, error, reload } = useLoad(() => hrApi.jobs(), []);
  const { data: stats } = useLoad(() => hrApi.jobStats(), []);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !data) return <TableSkeleton />;
  return (
    <div className={`${card} overflow-hidden`}><div className="overflow-x-auto"><table className="w-full min-w-[1040px]">
      <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['Opening', 'Recruiter', 'Applications', 'Pending review', 'Interviews', 'Hiring', 'Last update', 'Deadline', 'Status'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-[#EEF2F6]">{data.map(j => { const s = stats?.[j.id]; const stale = ['published', 'actively_hiring'].includes(j.status) && (!j.lastUpdateAt || Date.now() - new Date(j.lastUpdateAt).getTime() > 30 * 3600000); const left = daysBetween(new Date(), j.hiringDeadline); return (
        <tr key={j.id} className="hover:bg-[#FAFBFC]">
          <td className={tdCls}><div className="font-medium text-[#0F172A]">{j.title}</div><div className="text-[11.5px] text-[#94A3B8]">{j.jobCode} · {j.department}</div></td>
          <td className={tdCls}>{j.recruiter || j.createdBy}</td>
          <td className={tdCls} style={tnum}>{num(j.apps.received)}</td>
          <td className={tdCls} style={tnum}><span className={j.apps.received - j.apps.reviewed > DEFAULT_HR_SETTINGS.pendingReviewThreshold ? 'text-[#C2410C] font-semibold' : ''}>{num(j.apps.received - j.apps.reviewed)}</span></td>
          <td className={tdCls} style={tnum}>{s ? `${s.conducted}/${s.scheduled}` : '—'}</td>
          <td className={tdCls} style={tnum}>{s?.joined ?? 0}/{j.vacancies}</td>
          <td className={tdCls}><span className={stale ? 'text-[#C2410C] font-semibold' : ''}>{j.lastUpdateAt ? ago(j.lastUpdateAt) : 'Never'}</span></td>
          <td className={tdCls}><span className={left < 7 && left >= 0 ? 'text-[#C2410C]' : ''}>{fmtDate(j.hiringDeadline)}</span></td>
          <td className={tdCls}><Chip meta={JOB_STATUS[j.status]} /></td>
        </tr>); })}</tbody></table></div></div>
  );
}

function InterviewsMonitor() {
  const { data, loading, error, reload } = useLoad(() => hrApi.interviews(), []);
  const [st, setSt] = useState('');
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !data) return <TableSkeleton />;
  const rows = data.filter(i => !st || i.status === st);
  const resched = data.filter(i => i.history.filter(h => h.action.toLowerCase().includes('reschedul')).length >= 2).length;
  const noFeedback = data.filter(i => i.status === 'completed' && !i.evaluation).length;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Scheduled" value={data.length} /><StatCard label="Feedback pending" value={data.filter(i => i.status === 'feedback_pending').length} accent="#F97316" />
        <StatCard label="Completed without scorecard" value={noFeedback} accent="#EF4444" sub="Needs supporting feedback" /><StatCard label="Repeatedly rescheduled" value={resched} accent="#F59E0B" sub="2 or more times" />
      </div>
      <MiniSelect label="Status" value={st} onChange={setSt}><option value="">All statuses</option>{Object.entries(INTERVIEW_STATUS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}</MiniSelect>
      <div className={`${card} overflow-hidden`}><div className="overflow-x-auto"><table className="w-full min-w-[960px]">
        <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['When', 'Candidate', 'Round', 'Interviewer', 'Scheduled by', 'Duration', 'Status', 'Scorecard'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-[#EEF2F6]">{rows.map(i => (
          <tr key={i.id} className="hover:bg-[#FAFBFC]"><td className={tdCls} style={tnum}>{fmtDateTime(i.start)}</td><td className={tdCls}><div className="font-medium text-[#0F172A]">{i.candidateName}</div><div className="text-[11.5px] text-[#94A3B8]">{i.jobTitle}</div></td>
            <td className={tdCls}>{i.round}<div className="text-[11.5px] text-[#94A3B8]">{MODE_LABEL[i.mode]}</div></td><td className={tdCls}>{i.interviewer}</td><td className={tdCls}>{i.scheduledBy}</td>
            <td className={tdCls} style={tnum}>{i.actualStart && i.actualEnd ? `${Math.round((new Date(i.actualEnd).getTime() - new Date(i.actualStart).getTime()) / 60000)} min` : `${i.durationMin} min planned`}{i.actualStart && <div className="text-[11px] text-[#94A3B8]">{i.durationSource === 'integration' ? 'Verified' : 'Manual entry'}</div>}</td>
            <td className={tdCls}><Chip meta={INTERVIEW_STATUS[i.status]} /></td><td className={tdCls}>{i.evaluation ? <span style={tnum}>{i.evaluation.score ?? '—'}/5 <span className="text-[11px] text-[#94A3B8]">· {i.evaluation.assessed}/{i.evaluation.total}</span></span> : <span className="text-[#94A3B8]">—</span>}</td></tr>))}</tbody></table></div></div>
    </div>
  );
}

const ACT_TYPES: Record<ActivityEvent['type'], string> = { login: 'Login', job_update: 'Job update', candidate: 'Candidate', interview: 'Interview', feedback: 'Feedback', offer: 'Offer', followup: 'Follow-up', report: 'Report', onboarding: 'Onboarding' };
function Activity() {
  const { data, loading, error, reload } = useLoad(() => hrApi.admin.activity(), []);
  const [who, setWho] = useState(''); const [type, setType] = useState(''); const [date, setDate] = useState('');
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !data) return <TableSkeleton />;
  const people = [...new Set(data.map(a => a.by))];
  const rows = data.filter(a => (!who || a.by === who) && (!type || a.type === type) && (!date || new Date(a.at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) === date));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input type="date" value={date} max={todayYmd()} onChange={e => setDate(e.target.value)} className={`${fieldCls} !h-9 !w-auto !rounded-full`} aria-label="Date" />
        <MiniSelect label="Employee" value={who} onChange={setWho}><option value="">All HR</option>{people.map(p => <option key={p}>{p}</option>)}</MiniSelect>
        <MiniSelect label="Activity type" value={type} onChange={setType}><option value="">All activity</option>{Object.entries(ACT_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</MiniSelect>
        <span className="text-[12px] text-[#94A3B8]">Business actions with server timestamps (IST)</span>
      </div>
      <div className={`${card} p-4`}>
        {!rows.length ? <Empty title="No activity for this filter" /> : (
          <ol className="relative ml-[70px] border-l border-[#E2E8F0]">{rows.map(a => (
            <li key={a.id} className="relative pl-4 pb-3.5">
              <span className="absolute -left-[78px] top-0 w-[62px] text-right text-[12px] font-semibold text-[#0F172A]" style={tnum}>{t12(a.at)}</span>
              <span className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full bg-white border-2 border-[#00A86B]" />
              <div className="text-[12.5px] text-[#0F172A]">{a.text}</div>
              <div className="text-[11px] text-[#94A3B8]">{a.by} · {ACT_TYPES[a.type]} · {new Date(a.at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' })}</div>
            </li>))}</ol>)}
      </div>
    </div>
  );
}

function Alerts({ list, reload }: { list: RecruitAlert[] | null; reload: () => void }) {
  const [st, setSt] = useState('active'); const [pri, setPri] = useState('');
  const [act, setAct] = useState<{ a: RecruitAlert; to: RecruitAlert['status'] } | null>(null);
  const { toast, showToast, closeToast } = useToast();
  if (!list) return <TableSkeleton />;
  const rows = list.filter(a => (st === 'active' ? ['open', 'acknowledged'].includes(a.status) : !st || a.status === st) && (!pri || a.priority === pri));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <MiniSelect label="Status" value={st} onChange={setSt}><option value="active">Open & acknowledged</option><option value="">All</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option></MiniSelect>
        <MiniSelect label="Priority" value={pri} onChange={setPri}><option value="">Any priority</option>{['critical', 'high', 'medium', 'low'].map(p => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</MiniSelect>
        <span className="text-[12px] text-[#94A3B8]">Alerts flag work to review. They never apply penalties automatically.</span>
      </div>
      <div className={`${card} overflow-hidden`}>
        {!rows.length ? <Empty title="No alerts" hint="Everything is on track for this filter." /> : (
          <div className="divide-y divide-[#EEF2F6]">{rows.map(a => (
            <div key={a.id} className="p-4 flex flex-wrap items-start gap-3">
              <span className={`h-6 px-2 rounded-md text-[11px] font-semibold uppercase inline-flex items-center ${PRI[a.priority]}`}>{a.priority}</span>
              <div className="flex-1 min-w-[260px]">
                <div className="text-[13px] font-semibold text-[#0F172A]">{a.title}</div>
                <div className="text-[12.5px] text-[#475569]">{a.reason}</div>
                <div className="mt-1 text-[11.5px] text-[#94A3B8]">{a.related} · {a.assignedHr} · triggered {fmtDateTime(a.triggeredAt)} · due {fmtDateTime(a.dueAt)}</div>
                <div className="mt-1 text-[12px] text-[#0F172A]"><span className="text-[#64748B]">Recommended: </span>{a.action}</div>
                {a.remarks && <div className="mt-1 text-[12px] text-[#475569]">Remarks: “{a.remarks}”</div>}
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className={`text-[12px] font-semibold capitalize ${AL_ST[a.status]}`}>{a.status}</span>
                <div className="flex flex-wrap justify-end gap-1.5">
                  <Link to={a.relatedTo} className={ghostBtn}>Open</Link>
                  {a.status === 'open' && <button className={ghostBtn} onClick={() => setAct({ a, to: 'acknowledged' })}>Acknowledge</button>}
                  {['open', 'acknowledged'].includes(a.status) && <><button className={primaryBtn} onClick={() => setAct({ a, to: 'resolved' })}>Resolve</button><button className={ghostBtn} onClick={() => setAct({ a, to: 'dismissed' })}>Dismiss</button></>}
                </div>
              </div>
            </div>))}</div>)}
      </div>
      <AlertAction v={act} onClose={() => setAct(null)} onDone={m => { setAct(null); showToast('success', m); reload(); }} />
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}
function AlertAction({ v, onClose, onDone }: { v: { a: RecruitAlert; to: RecruitAlert['status'] } | null; onClose: () => void; onDone: (m: string) => void }) {
  const [r, setR] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { setR(''); setErr(''); }, [v]);
  if (!v) return null;
  const submit = async () => { if (busy) return; if (v.to !== 'acknowledged' && !r.trim()) return setErr('Add remarks'); setBusy(true); try { await hrApi.admin.alertAction(v.a.id, v.to, r); onDone(`Alert ${v.to}`); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } };
  return (
    <Modal open onClose={onClose} title={`${v.to === 'acknowledged' ? 'Acknowledge' : v.to === 'resolved' ? 'Resolve' : 'Dismiss'} · ${v.a.title}`} footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy} onClick={submit}>{busy && <Spinner />}Confirm</button></>}>
      <Field label={v.to === 'acknowledged' ? 'Remarks' : 'Remarks *'} error={err}><textarea autoFocus className={`${fieldCls} !h-auto py-2.5 min-h-[80px]`} value={r} onChange={e => setR(e.target.value)} /></Field>
    </Modal>
  );
}

function Performance({ m, reload }: { m: HrMember[]; reload: () => void }) {
  const { data: perf } = useLoad(() => hrApi.performance(), []);
  const [adj, setAdj] = useState<HrMember | null>(null); const [view, setView] = useState<HrMember | null>(null);
  const { toast, showToast, closeToast } = useToast();
  return (
    <div className="space-y-3">
      <div className={`${card} overflow-hidden`}><div className="overflow-x-auto"><table className="w-full min-w-[1080px]">
        <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['HR', 'Active openings', 'Hiring target', 'Contacted', 'Interviews', 'Joined', 'Retained', 'Follow-ups on time', 'Attendance', 'Score', ''].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-[#EEF2F6]">{m.map(x => (
          <tr key={x.id} className="hover:bg-[#FAFBFC]">
            <td className={tdCls}><div className="flex items-center gap-2"><Avatar name={x.name} /><span className="font-medium text-[#0F172A]">{x.name}</span></div></td>
            <td className={tdCls} style={tnum}>{x.activeJobs}</td><td className={tdCls} style={tnum}>{x.joined}/{x.target}</td><td className={tdCls} style={tnum}>{x.contacted}</td><td className={tdCls} style={tnum}>{x.conducted}</td><td className={tdCls} style={tnum}>{x.joined}</td><td className={tdCls} style={tnum}>{x.retained}</td>
            <td className={tdCls} style={tnum}>{x.followUpPct}%</td><td className={tdCls} style={tnum}>{x.attendancePct}%</td>
            <td className={tdCls}><span className="text-[15px] font-semibold text-[#0F172A]" style={tnum}>{x.score == null ? 'N/A' : x.score.toFixed(1)}</span><span className="text-[11px] text-[#94A3B8]"> / 5</span></td>
            <td className={`${tdCls} text-right whitespace-nowrap`}><div className="inline-flex gap-1.5"><button className={ghostBtn} onClick={() => setView(x)}>Breakdown</button><button className={ghostBtn} onClick={() => setAdj(x)}>Adjust</button></div></td>
          </tr>))}</tbody></table></div></div>
      {view && perf && <Modal open wide onClose={() => setView(null)} title={`Scorecard · ${view.name}`}><PerformanceView p={{ ...perf, score: view.score ?? perf.score }} /></Modal>}
      <AdjustScore m={adj} onClose={() => setAdj(null)} onDone={() => { setAdj(null); showToast('success', 'Adjustment recorded in the audit trail'); reload(); }} />
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}
function AdjustScore({ m, onClose, onDone }: { m: HrMember | null; onClose: () => void; onDone: () => void }) {
  const [score, setScore] = useState(''); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { setScore(m?.score?.toFixed(1) || ''); setReason(''); setErr(''); }, [m]);
  if (!m) return null;
  const submit = async () => { const n = Number(score); if (busy) return; if (!(n >= 0 && n <= 5)) return setErr('Score must be between 0 and 5'); if (reason.trim().length < 10) return setErr('Give a clear justification (at least 10 characters)'); setBusy(true); try { await hrApi.admin.adjustScore(m.id, n, reason.trim()); onDone(); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } };
  return (
    <Modal open onClose={onClose} title={`Adjust score · ${m.name}`} footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy} onClick={submit}>{busy && <Spinner />}Record adjustment</button></>}>
      <div className="space-y-3">
        <div className="text-[12.5px] text-[#64748B]">Calculated score: <span className="font-semibold text-[#0F172A]">{m.score == null ? 'N/A' : m.score.toFixed(1)}</span>. The calculated value is kept; the adjustment and its reason are stored separately.</div>
        <Field label="Adjusted score (0–5)" required><input type="number" step="0.1" min={0} max={5} className={fieldCls} value={score} onChange={e => setScore(e.target.value)} /></Field>
        <Field label="Justification" required error={err}><textarea className={`${fieldCls} !h-auto py-2.5 min-h-[80px]`} value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Hiring paused by management for two weeks" /></Field>
      </div>
    </Modal>
  );
}

const W_LABEL: Record<keyof HrSettings['weights'], string> = { hiring: 'Hiring target achievement', retention: '30-day retention', screening: 'Screening timeliness', coordination: 'Interview coordination', followUps: 'Follow-up completion', accuracy: 'Data accuracy', attendance: 'Attendance & punctuality' };
function Settings() {
  const { data, loading, error, reload } = useLoad(() => hrApi.admin.settings(), []);
  const [s, setS] = useState<HrSettings | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const { toast, showToast, closeToast } = useToast();
  useEffect(() => { if (data) setS(JSON.parse(JSON.stringify(data))); }, [data]);
  const total = useMemo(() => (s ? Object.values(s.weights).reduce((a, b) => a + Number(b || 0), 0) : 0), [s]);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !s) return <Skel className="h-80" />;
  const num_ = (k: keyof Omit<HrSettings, 'weights'>, l: string, hint: string) => <Field label={l}><input type="number" min={0} className={fieldCls} value={s[k]} onChange={e => setS({ ...s, [k]: Number(e.target.value) })} /><span className="block mt-1 text-[11px] text-[#94A3B8]">{hint}</span></Field>;
  const save = async () => { if (busy) return; if (total !== 100) return setErr('KPI weights must add up to 100%'); setBusy(true); setErr(''); try { await hrApi.admin.saveSettings(s); showToast('success', 'Recruitment settings saved'); reload(); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } };
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
      <div className={`${card} p-4 space-y-3`}>
        <PanelTitle title="Targets & thresholds" hint="Used by alerts, the dashboard and the scorecard" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {num_('hiringTargetMonthly', 'Monthly hiring target', 'Joined candidates per month')}
          {num_('contactWithinHours', 'Contact shortlisted within (hours)', 'Raises an alert after this')}
          {num_('feedbackWithinHours', 'Interview feedback within (hours)', 'After the interview ends')}
          {num_('offerResponseDays', 'Offer response window (days)', 'Before the offer is flagged')}
          {num_('pendingReviewThreshold', 'Pending review threshold', 'Applications awaiting review per opening')}
        </div>
      </div>
      <div className={`${card} p-4 space-y-2`}>
        <PanelTitle title="Scorecard weightage" right={<span className={`text-[12.5px] font-semibold ${total === 100 ? 'text-[#047857]' : 'text-[#B91C1C]'}`} style={tnum}>Total {total}%</span>} />
        {(Object.keys(s.weights) as (keyof HrSettings['weights'])[]).map(k => (
          <div key={k} className="flex items-center gap-3"><span className="flex-1 text-[12.5px] text-[#334155]">{W_LABEL[k]}</span><input type="number" min={0} max={100} aria-label={W_LABEL[k]} className={`${fieldCls} !w-20 !h-9 text-right`} value={s.weights[k]} onChange={e => setS({ ...s, weights: { ...s.weights, [k]: Number(e.target.value) } })} /><span className="text-[12px] text-[#94A3B8]">%</span></div>))}
        {err && <p className="text-[12px] text-[#B91C1C]">{err}</p>}
        <div className="pt-2 flex justify-end gap-2"><button className={ghostBtn} onClick={() => setS(JSON.parse(JSON.stringify(DEFAULT_HR_SETTINGS)))}>Reset to defaults</button><button className={primaryBtn} disabled={busy} onClick={save}>{busy && <Spinner />}Save settings</button></div>
      </div>
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}
