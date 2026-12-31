import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChevronRight, ClipboardList, ExternalLink, Plus, Video } from 'lucide-react';
import { hrApi } from './hrApi';
import type { HrDashboard as Dash, JobOpening } from './types';
import { DEPARTMENTS, INTERVIEW_STATUS, JOB_STATUS, MODE_LABEL, PLATFORM_LABEL, daysBetween, num } from './rules';
import { Chip, ErrorBox, Gauge, HrPage, MiniSelect, PanelTitle, RangePicker, Section, Skel, SourceTag, StatCard, card, ghostBtn, primaryBtn, rangeFor, tdCls, thCls, tnum, useLoad } from './ui';
import { DailyUpdateModal, JobDrawer, QuickAddDrawer, ScheduleDrawer } from './forms';
import type { CandidateRow } from './types';
import { useToast } from '../../hooks/useToast';
import { Toast } from '../../components/ui/Toast';

/* HR dashboard — today's responsibilities, recruitment progress and pending work, in five rows. */

const SERIES = [
  { key: 'reviewed', label: 'Applications reviewed', color: '#00A86B' },
  { key: 'contacted', label: 'Candidates contacted', color: '#0EA5A4' },
  { key: 'interviews', label: 'Interviews conducted', color: '#F59E0B' },
  { key: 'offers', label: 'Offers released', color: '#8B5CF6' },
  { key: 'joined', label: 'Joined', color: '#475569' },
] as const;
const QUEUE_TONE = { critical: '#EF4444', warning: '#F59E0B', neutral: '#94A3B8' };
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const pctOf = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—');

export function HrDashboard() {
  const nav = useNavigate();
  const [rk, setRk] = useState('30d'); const [custom, setCustom] = useState({ from: '', to: '' });
  const [dept, setDept] = useState(''); const [jobId, setJobId] = useState(''); const [src, setSrc] = useState('');
  const range = rangeFor(rk, custom);
  const { data, sample, loading, error, reload } = useLoad(() => hrApi.dashboard(range.from, range.to, { department: dept || undefined, jobId: jobId || undefined, source: src || undefined }), [range.from, range.to, dept, jobId, src]);
  const { data: jobs, reload: reloadJobs } = useLoad(() => hrApi.jobs(), []);
  const [drawer, setDrawer] = useState<'job' | 'add' | 'update' | null>(null);
  const [scheduleFor, setScheduleFor] = useState<CandidateRow | null>(null);
  const { toast, showToast, closeToast } = useToast();
  const activeJobs = (jobs || []).filter(j => ['published', 'actively_hiring'].includes(j.status));
  const refresh = () => { reload(); reloadJobs(); };

  return (
    <HrPage title="HR Dashboard" subtitle={`Recruitment overview · ${range.label}`} sample={sample} actions={<>
      <button className={ghostBtn} onClick={() => setDrawer('update')}><ClipboardList className="w-4 h-4" />Daily job update</button>
      <button className={ghostBtn} onClick={() => setDrawer('job')}><Plus className="w-4 h-4" />Job opening</button>
      <button className={ghostBtn} onClick={() => nav('/admin/hr/reports?tab=daily')}>Submit daily report</button>
      <button className={primaryBtn} onClick={() => setDrawer('add')}><Plus className="w-4 h-4" />Add candidate</button>
    </>}>
      <div className="flex flex-wrap items-center gap-2">
        <RangePicker value={rk} onChange={setRk} custom={custom} onCustom={setCustom} />
        <MiniSelect label="Department" value={dept} onChange={setDept}><option value="">All departments</option>{DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</MiniSelect>
        <MiniSelect label="Job opening" value={jobId} onChange={setJobId}><option value="">All openings</option>{(jobs || []).map(j => <option key={j.id} value={j.id}>{j.title}</option>)}</MiniSelect>
        <MiniSelect label="Source" value={src} onChange={setSrc}><option value="">All sources</option>{Object.entries(PLATFORM_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</MiniSelect>
      </div>

      {error ? <ErrorBox message={error} onRetry={reload} /> : loading || !data ? <DashSkeleton /> : <Body d={data} onSchedule={setScheduleFor} />}

      <JobDrawer open={drawer === 'job'} onClose={() => setDrawer(null)} onSaved={j => { setDrawer(null); showToast('success', `Opening ${j.jobCode} saved`); refresh(); }} />
      <DailyUpdateModal open={drawer === 'update'} jobs={activeJobs} onClose={() => setDrawer(null)} onSaved={() => { setDrawer(null); showToast('success', 'Daily update submitted'); refresh(); }} />
      <QuickAddDrawer open={drawer === 'add'} jobs={activeJobs} onClose={() => setDrawer(null)} onSaved={(r, next) => { showToast('success', `${r.candidate.name} added`); refresh(); if (next === 'close') setDrawer(null); if (next === 'schedule') { setDrawer(null); setScheduleFor(r); } }} />
      <ScheduleDrawer open={!!scheduleFor} row={scheduleFor} onClose={() => setScheduleFor(null)} onDone={m => { setScheduleFor(null); if (m) showToast('success', m); refresh(); }} />
      <Toast toast={toast} onClose={closeToast} />
    </HrPage>
  );
}

function Body({ d }: { d: Dash; onSchedule?: (r: CandidateRow) => void }) {
  const o = d.overview, iv = d.interviews, h = d.hiring;
  return (
    <div className="space-y-5">
      {/* Row 1 — primary KPIs */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <StatCard label="Active job openings" value={num(o.activeJobs)} sub={`${num(o.vacancies)} vacancies · ${num(o.remaining)} remaining`} to="/admin/hr/jobs?tab=active" />
        <StatCard label="Positions filled" value={num(o.filled)} sub={`of ${num(o.vacancies)} vacancies (${pctOf(o.filled, o.vacancies)})`} accent="#0EA5A4" to="/admin/hr/onboarding?tab=joined" />
        <StatCard label="Applications received" value={num(o.received)} sub={<span className="inline-flex items-center gap-1.5">{num(o.reviewed)} reviewed <SourceTag s="self" /></span>} accent="#F59E0B" to="/admin/hr/jobs" />
        <StatCard label="Candidates contacted" value={num(o.contacted)} sub={`${num(o.added)} added to CRM`} accent="#8B5CF6" to="/admin/hr/candidates?tab=contacted" />
      </div>

      {/* Secondary metrics grouped */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        <Strip title="Interviews" items={[
          ['Today', iv.today, '/admin/hr/interviews?tab=today'], ['Upcoming', iv.upcoming, '/admin/hr/interviews?tab=upcoming'], ['Conducted', iv.conducted, '/admin/hr/interviews?tab=completed'],
          ['Rescheduled', iv.rescheduled, '/admin/hr/interviews?tab=rescheduled'], ['No shows', iv.noShow, '/admin/hr/interviews?tab=no_show'], ['Feedback due', iv.pendingFeedback, '/admin/hr/interviews?tab=feedback'],
          ['Selected', iv.selected, '/admin/hr/candidates?tab=selected'], ['Rejected', iv.rejected, '/admin/hr/candidates?tab=rejected'],
        ]} />
        <Strip title="Hiring" items={[
          ['Offers released', h.offersReleased, '/admin/hr/offers'], ['Offers accepted', h.offersAccepted, '/admin/hr/offers?tab=accepted'], ['Joined', h.joined, '/admin/hr/onboarding?tab=joined'],
          ['Joining pending', h.joiningPending, '/admin/hr/onboarding'], ['Dropouts', h.dropouts, '/admin/hr/onboarding?tab=dropouts'], ['Monthly target', h.target, '/admin/hr/performance'],
          ['Target achieved', pctOf(h.joined, h.target), '/admin/hr/performance'], ['30-day retention', h.retention30 == null ? 'N/A' : `${h.retention30}%`, '/admin/hr/onboarding?tab=joined'],
        ]} />
      </div>

      {/* Row 2 — funnel + target */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <div className={`${card} p-4 xl:col-span-2`}><Funnel f={d.funnel} /></div>
        <div className={`${card} p-4 flex flex-col`}>
          <PanelTitle title="Monthly hiring target" hint="Joined candidates this month" />
          <div className="mt-4"><Gauge value={h.joined} max={h.target} label="Hiring target" /></div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-[12.5px]">
            {[['Target', h.target], ['Achieved', h.joined], ['Remaining', Math.max(0, h.target - h.joined)], ['Days left', d.daysLeftInMonth]].map(([l, v]) => (
              <div key={l as string} className="rounded-xl bg-[#F8FAFC] px-3 py-2"><div className="text-[#64748B]">{l}</div><div className="text-[16px] font-semibold text-[#0F172A]" style={tnum}>{v}</div></div>
            ))}
          </div>
          <div className="mt-3 text-[12px] text-[#64748B]">Required pace: <span className="font-semibold text-[#0F172A]">{d.daysLeftInMonth > 0 ? (Math.max(0, h.target - h.joined) / d.daysLeftInMonth).toFixed(1) : '—'} joins / day</span></div>
        </div>
      </div>

      {/* Row 3 — activity trend + departments */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <div className={`${card} p-4 xl:col-span-2`}><ActivityTrend rows={d.activity} /></div>
        <div className={`${card} p-4`}>
          <PanelTitle title="Department-wise hiring" hint="Filled of required positions" />
          <div className="mt-3 space-y-3">
            {d.departments.length === 0 && <p className="text-[12.5px] text-[#64748B] py-6 text-center">No openings in this filter.</p>}
            {d.departments.map(x => { const p = x.required ? Math.min(100, (x.filled / x.required) * 100) : 0; return (
              <div key={x.name}>
                <div className="flex justify-between text-[12.5px]"><span className="font-medium text-[#0F172A]">{x.name}</span><span className="text-[#64748B]" style={tnum}>{x.filled}/{x.required} · {Math.max(0, x.required - x.filled)} open</span></div>
                <div className="mt-1 h-2 rounded-full bg-[#EEF2F6] overflow-hidden"><div className="h-full rounded-full bg-[#00A86B]" style={{ width: `${p}%` }} /></div>
              </div>); })}
          </div>
        </div>
      </div>

      {/* Row 4 — today's interviews + priority queue */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <div className={`${card} xl:col-span-2 overflow-hidden`}>
          <div className="p-4 pb-2"><PanelTitle title="Today's interview schedule" hint={`${d.todayInterviews.length} interviews`} right={<Link to="/admin/hr/interviews?tab=today" className="text-[12.5px] font-semibold text-[#00A86B] inline-flex items-center">Open<ChevronRight className="w-3.5 h-3.5" /></Link>} /></div>
          {d.todayInterviews.length === 0 ? <p className="px-4 pb-6 pt-2 text-[12.5px] text-[#64748B]">No interviews today.</p> : (
            <ul className="divide-y divide-[#EEF2F6]">
              {d.todayInterviews.map(i => (
                <li key={i.id} className="px-4 py-2.5 flex items-center gap-3">
                  <div className="w-[68px] shrink-0 text-[13px] font-semibold text-[#0F172A]" style={tnum}>{time(i.start)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium text-[#0F172A] truncate">{i.candidateName} <span className="text-[#94A3B8] font-normal">· {i.jobTitle}</span></div>
                    <div className="text-[11.5px] text-[#64748B] truncate">{i.round} · {MODE_LABEL[i.mode]} · {i.interviewer}</div>
                  </div>
                  <Chip meta={INTERVIEW_STATUS[i.status]} />
                  {i.link && ['confirmed', 'scheduled', 'awaiting_confirmation', 'in_progress'].includes(i.status) && <a href={i.link} target="_blank" rel="noreferrer" className="hidden sm:inline-flex h-8 px-3 rounded-full border border-[#E2E8F0] text-[12px] font-semibold text-[#475569] hover:text-[#00A86B] items-center gap-1"><Video className="w-3.5 h-3.5" />Join</a>}
                  <Link to={`/admin/hr/interviews?open=${i.id}`} className="h-8 px-3 rounded-full border border-[#E2E8F0] text-[12px] font-semibold text-[#475569] hover:text-[#00A86B] inline-flex items-center">Update</Link>
                </li>))}
            </ul>)}
        </div>
        <div className={`${card} p-4`}>
          <PanelTitle title="Priority work queue" hint="Most urgent first" />
          <ul className="mt-2 -mx-1">
            {d.queue.map(q => (
              <li key={q.key}><Link to={q.to} className="flex items-center gap-2.5 px-1 py-2 rounded-lg hover:bg-[#F8FAFC]">
                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: q.count ? QUEUE_TONE[q.tone] : '#CBD5E1' }} />
                <span className={`flex-1 text-[12.5px] ${q.count ? 'text-[#0F172A]' : 'text-[#94A3B8]'}`}>{q.label}</span>
                <span className={`text-[13px] font-semibold ${q.count ? 'text-[#0F172A]' : 'text-[#CBD5E1]'}`} style={tnum}>{q.count}</span>
                <ChevronRight className="w-3.5 h-3.5 text-[#CBD5E1]" />
              </Link></li>))}
          </ul>
        </div>
      </div>

      {/* Row 5 — openings + pending actions */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <div className={`${card} xl:col-span-2 overflow-hidden`}>
          <div className="p-4 pb-2"><PanelTitle title="Active job openings" right={<Link to="/admin/hr/jobs" className="text-[12.5px] font-semibold text-[#00A86B] inline-flex items-center">All openings<ChevronRight className="w-3.5 h-3.5" /></Link>} /></div>
          <OpeningsMini jobs={d.jobs} />
        </div>
        <div className={`${card} p-4`}>
          <PanelTitle title="Pending recruitment actions" />
          <div className="mt-3 grid grid-cols-2 gap-2">
            {d.pendingActions.map(p => (
              <Link key={p.key} to={p.to} className="rounded-xl border border-[#EEF2F6] px-3 py-2.5 hover:border-[#D5DEE8]">
                <div className="text-[20px] font-semibold text-[#0F172A]" style={tnum}>{num(p.count)}</div>
                <div className="text-[11.5px] text-[#64748B] leading-4">{p.label}</div>
              </Link>))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Strip({ title, items }: { title: string; items: [string, number | string, string][] }) {
  return (
    <div className={`${card} p-4`}>
      <h3 className="text-[13px] font-semibold text-[#0F172A] mb-2">{title}</h3>
      <div className="grid grid-cols-4 gap-y-3">
        {items.map(([l, v, to], i) => (
          <Link key={l} to={to} className={`px-3 ${i % 4 ? 'border-l border-[#EEF2F6]' : ''} group`}>
            <div className="text-[18px] leading-6 font-semibold text-[#0F172A] group-hover:text-[#00A86B]" style={tnum}>{typeof v === 'number' ? num(v) : v}</div>
            <div className="text-[11.5px] text-[#64748B] truncate">{l}</div>
          </Link>))}
      </div>
    </div>
  );
}

function Funnel({ f }: { f: Dash['funnel'] }) {
  const nav = useNavigate();
  const max = Math.max(1, ...f.map(x => x.value));
  return (
    <>
      <PanelTitle title="Recruitment funnel" hint="Platform counts are self-reported totals; CRM stages are individual candidate records" />
      <div className="mt-3 space-y-1.5">
        {f.map((s, i) => {
          const prev = f[i - 1]; const comparable = prev && prev.kind === s.kind;
          const w = Math.max(3, (s.value / max) * 100);
          const firstCrm = s.kind === 'crm' && prev?.kind === 'aggregate';
          return (
            <div key={s.key}>
              {firstCrm && <div className="flex items-center gap-2 py-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#94A3B8]"><span className="h-px flex-1 bg-[#EEF2F6]" />Tracked in CRM<span className="h-px flex-1 bg-[#EEF2F6]" /></div>}
              <button type="button" disabled={!s.to} onClick={() => s.to && nav(s.to)} className="w-full grid grid-cols-[150px_1fr_86px] items-center gap-3 text-left group disabled:cursor-default">
                <span className="text-[12.5px] text-[#334155] truncate flex items-center gap-1.5">{s.label}{s.kind === 'aggregate' && i === 0 && <SourceTag s="self" />}</span>
                <span className="h-6 rounded-md bg-[#F8FAFC] overflow-hidden"><span className={`block h-full rounded-md ${s.kind === 'aggregate' ? 'bg-[#CBD5E1]' : 'bg-[#00A86B] group-hover:bg-[#009B63]'}`} style={{ width: `${w}%`, transition: 'width .6s ease' }} /></span>
                <span className="text-right"><span className="text-[13px] font-semibold text-[#0F172A]" style={tnum}>{num(s.value)}</span>{comparable && <span className="ml-1.5 text-[11px] text-[#94A3B8]" style={tnum}>{pctOf(s.value, prev.value)}</span>}</span>
              </button>
            </div>);
        })}
      </div>
    </>
  );
}

function ActivityTrend({ rows }: { rows: Dash['activity'] }) {
  const [g, setG] = useState<'day' | 'week' | 'month'>('day');
  const data = useMemo(() => {
    const fmt = (k: string) => new Date(k).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    if (g === 'day') return rows.map(r => ({ ...r, label: fmt(r.date) }));
    const size = g === 'week' ? 7 : rows.length;
    const out: (Dash['activity'][number] & { label: string })[] = [];
    for (let i = 0; i < rows.length; i += size) { const ch = rows.slice(i, i + size); out.push({ date: ch[0].date, label: g === 'week' ? `Wk of ${fmt(ch[0].date)}` : new Date(ch[0].date).toLocaleDateString('en-IN', { month: 'short' }), reviewed: 0, contacted: 0, interviews: 0, offers: 0, joined: 0 }); ch.forEach(c => SERIES.forEach(s => { out[out.length - 1][s.key] += c[s.key]; })); }
    return out;
  }, [rows, g]);
  return (
    <>
      <PanelTitle title="Recruitment activity" hint="Daily work recorded in Quickpost" right={
        <div className="flex gap-1 p-0.5 rounded-full bg-[#F1F5F9]">{(['day', 'week', 'month'] as const).map(k => <button key={k} onClick={() => setG(k)} className={`h-7 px-3 rounded-full text-[12px] font-semibold capitalize ${g === k ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#64748B]'}`}>{k}</button>)}</div>} />
      <div className="h-[250px] mt-3">
        <ResponsiveContainer width="100%" height="100%">
          {g === 'month' ? (
            <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#EEF2F6" /><XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} allowDecimals={false} />
              <Tooltip cursor={{ fill: '#F8FAFC' }} contentStyle={{ borderRadius: 12, border: '1px solid #EEF2F6', fontSize: 12 }} /><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11.5 }} />
              {SERIES.map(s => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={22} />)}
            </BarChart>
          ) : (
            <LineChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#EEF2F6" /><XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} minTickGap={16} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} allowDecimals={false} />
              <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #EEF2F6', fontSize: 12 }} /><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11.5 }} />
              {SERIES.map(s => <Line key={s.key} dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={false} activeDot={{ r: 4 }} type="monotone" />)}
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
    </>
  );
}

export function OpeningsMini({ jobs }: { jobs: JobOpening[] }) {
  if (!jobs.length) return <p className="px-4 pb-6 pt-2 text-[12.5px] text-[#64748B]">No active openings.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px]">
        <thead className="bg-[#F8FAFC] border-y border-[#EEF2F6]"><tr><th className={thCls}>Opening</th><th className={thCls}>Applications</th><th className={thCls}>Hiring</th><th className={thCls}>Deadline</th><th className={thCls}>Status</th><th className={thCls} /></tr></thead>
        <tbody className="divide-y divide-[#EEF2F6]">
          {jobs.slice(0, 6).map(j => { const left = daysBetween(new Date(), j.hiringDeadline); return (
            <tr key={j.id} className="hover:bg-[#FAFBFC]">
              <td className={tdCls}><div className="font-medium text-[#0F172A]">{j.title}</div><div className="text-[11.5px] text-[#94A3B8]">{j.jobCode} · {j.department}</div></td>
              <td className={tdCls} style={tnum}>{num(j.apps.received)} <span className="text-[#94A3B8]">· {num(j.apps.received - j.apps.reviewed)} pending</span></td>
              <td className={tdCls} style={tnum}>{j.vacancies} vacancies</td>
              <td className={tdCls}><span className={left < 7 ? 'text-[#C2410C] font-semibold' : ''} style={tnum}>{left < 0 ? 'Passed' : `${left}d left`}</span></td>
              <td className={tdCls}><Chip meta={JOB_STATUS[j.status]} /></td>
              <td className={`${tdCls} text-right`}>{j.postingUrl && <a href={j.postingUrl} target="_blank" rel="noreferrer" aria-label="Open listing" className="inline-flex text-[#94A3B8] hover:text-[#00A86B]"><ExternalLink className="w-4 h-4" /></a>}</td>
            </tr>); })}
        </tbody>
      </table>
    </div>
  );
}

function DashSkeleton() {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">{[0, 1, 2, 3].map(i => <Skel key={i} className="h-[92px]" />)}</div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3"><Skel className="h-[130px]" /><Skel className="h-[130px]" /></div>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3"><Skel className="h-[330px] xl:col-span-2" /><Skel className="h-[330px]" /></div>
    </div>
  );
}

