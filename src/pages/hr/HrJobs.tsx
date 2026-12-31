import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ExternalLink, Plus, Search } from 'lucide-react';
import { hrApi, errMsg } from './hrApi';
import type { JobOpening } from './types';
import { DEPARTMENTS, EMP_TYPE_LABEL, JOB_STATUS, PLATFORM_LABEL, WORK_MODE_LABEL, daysBetween, fmtDate, fmtDateTime, inr, num } from './rules';
import { ActionMenu, Chip, Drawer, Empty, ErrorBox, Field, HrPage, MiniSelect, Modal, SourceTag, Spinner, TableSkeleton, Tabs, card, downloadCsv, fieldCls, ghostBtn, primaryBtn, tdCls, thCls, tnum, useLoad } from './ui';
import { DailyUpdateModal, JobDrawer, QuickAddDrawer } from './forms';
import { useToast } from '../../hooks/useToast';
import { Toast } from '../../components/ui/Toast';

/* Job openings registered from Unstop / LinkedIn / other platforms, with daily cumulative counts. */

const ACTIVE = ['published', 'actively_hiring'];
const CLOSED = ['applications_closed', 'completed', 'expired', 'cancelled'];
type Tab = 'all' | 'active' | 'on_hold' | 'closed' | 'draft';

export function HrJobs() {
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as Tab) || 'all';
  const { data: jobs, sample, loading, error, reload } = useLoad(() => hrApi.jobs(), []);
  const { data: stats, reload: reloadStats } = useLoad(() => hrApi.jobStats(), []);
  const [q, setQ] = useState(''); const [dept, setDept] = useState(''); const [plat, setPlat] = useState('');
  const [edit, setEdit] = useState<JobOpening | null | 'new'>(null);
  const [update, setUpdate] = useState<JobOpening | null>(null);
  const [addFor, setAddFor] = useState<JobOpening | null>(null);
  const [view, setView] = useState<JobOpening | null>(null);
  const [statusFor, setStatusFor] = useState<{ job: JobOpening; to: JobOpening['status'] } | null>(null);
  const { toast, showToast, closeToast } = useToast();
  const refresh = () => { reload(); reloadStats(); };

  // deep links: ?update=<id>, ?new=1, ?view=<id>
  useEffect(() => {
    if (!jobs) return;
    const u = sp.get('update'); if (u) { const j = jobs.find(x => x.id === u); if (j) setUpdate(j); }
    const v = sp.get('view'); if (v) { const j = jobs.find(x => x.id === v); if (j) setView(j); }
    if (sp.get('new')) setEdit('new');
    if (u || v || sp.get('new')) { const n = new URLSearchParams(sp); n.delete('update'); n.delete('view'); n.delete('new'); setSp(n, { replace: true }); }
  }, [jobs]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = useMemo(() => { const J = jobs || []; return { all: J.length, active: J.filter(j => ACTIVE.includes(j.status)).length, on_hold: J.filter(j => j.status === 'on_hold').length, closed: J.filter(j => CLOSED.includes(j.status)).length, draft: J.filter(j => j.status === 'draft').length }; }, [jobs]);
  const rows = useMemo(() => (jobs || []).filter(j =>
    (tab === 'all' || (tab === 'active' && ACTIVE.includes(j.status)) || (tab === 'closed' && CLOSED.includes(j.status)) || (tab === 'on_hold' && j.status === 'on_hold') || (tab === 'draft' && j.status === 'draft'))
    && (!dept || j.department === dept) && (!plat || j.platform === plat)
    && (!q || `${j.title} ${j.jobCode} ${j.externalId}`.toLowerCase().includes(q.toLowerCase()))), [jobs, tab, dept, plat, q]);
  const activeJobs = (jobs || []).filter(j => ACTIVE.includes(j.status));

  const exportCsv = () => downloadCsv('job-openings', ['Job ID', 'Title', 'Department', 'Platform', 'Posted', 'Received', 'Reviewed', 'Vacancies', 'Joined', 'Application deadline', 'Hiring deadline', 'Status'],
    rows.map(j => [j.jobCode, j.title, j.department, PLATFORM_LABEL[j.platform], j.postedAt.slice(0, 10), j.apps.received, j.apps.reviewed, j.vacancies, stats?.[j.id]?.joined ?? '', j.applicationDeadline.slice(0, 10), j.hiringDeadline.slice(0, 10), JOB_STATUS[j.status].label]));

  return (
    <HrPage title="Job Openings" subtitle="Openings posted on external platforms and their daily application counts" sample={sample} actions={<>
      <button className={ghostBtn} onClick={exportCsv} disabled={!rows.length}>Export CSV</button>
      <button className={ghostBtn} onClick={() => setUpdate(activeJobs[0] || null)} disabled={!activeJobs.length}>Daily update</button>
      <button className={primaryBtn} onClick={() => setEdit('new')}><Plus className="w-4 h-4" />Create opening</button>
    </>}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs<Tab> value={tab} onChange={t => setSp({ tab: t })} tabs={[{ key: 'all', label: 'All', count: counts.all }, { key: 'active', label: 'Active', count: counts.active }, { key: 'on_hold', label: 'On hold', count: counts.on_hold }, { key: 'closed', label: 'Closed', count: counts.closed }, { key: 'draft', label: 'Drafts', count: counts.draft }]} />
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search title or Job ID" className={`${fieldCls} !h-9 !rounded-full pl-9 !w-56`} /></div>
          <MiniSelect label="Department" value={dept} onChange={setDept}><option value="">All departments</option>{DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</MiniSelect>
          <MiniSelect label="Platform" value={plat} onChange={setPlat}><option value="">All platforms</option>{Object.entries(PLATFORM_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</MiniSelect>
        </div>
      </div>

      <div className={`${card} overflow-hidden`}>
        {error ? <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div> : loading ? <TableSkeleton /> : !rows.length ? (
          <Empty title="No openings here" hint="Register every job you post on Unstop or another platform so its applications can be tracked." action={<button className={primaryBtn} onClick={() => setEdit('new')}>Create opening</button>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1180px]">
              <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6] sticky top-0"><tr>
                {['Job details', 'Source', 'Applications', 'Interview progress', 'Hiring progress', 'Deadline', 'Status', ''].map(h => <th key={h} className={thCls}>{h}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {rows.map(j => {
                  const st = stats?.[j.id]; const joined = st?.joined ?? 0; const left = daysBetween(new Date(), j.hiringDeadline); const appLeft = daysBetween(new Date(), j.applicationDeadline);
                  const stale = ACTIVE.includes(j.status) && (!j.lastUpdateAt || Date.now() - new Date(j.lastUpdateAt).getTime() > 30 * 3600000);
                  return (
                    <tr key={j.id} className="hover:bg-[#FAFBFC]">
                      <td className={tdCls}><button onClick={() => setView(j)} className="text-left"><div className="font-semibold text-[#0F172A] hover:text-[#00A86B]">{j.title}</div></button><div className="text-[11.5px] text-[#94A3B8]">{j.jobCode} · {j.department} · {EMP_TYPE_LABEL[j.employmentType]}</div></td>
                      <td className={tdCls}><div className="flex items-center gap-1.5">{PLATFORM_LABEL[j.platform]}{j.postingUrl && <a href={j.postingUrl} target="_blank" rel="noreferrer" aria-label="Open listing" className="text-[#94A3B8] hover:text-[#00A86B]"><ExternalLink className="w-3.5 h-3.5" /></a>}</div><div className="text-[11.5px] text-[#94A3B8]">Posted {fmtDate(j.postedAt)}</div></td>
                      <td className={tdCls}><div style={tnum}><span className="font-semibold text-[#0F172A]">{num(j.apps.received)}</span> received</div><div className="text-[11.5px] text-[#64748B]" style={tnum}>{num(j.apps.reviewed)} reviewed · <span className={j.apps.received - j.apps.reviewed > 50 ? 'text-[#C2410C] font-semibold' : ''}>{num(j.apps.received - j.apps.reviewed)} pending</span></div>
                        <div className={`text-[11px] ${stale ? 'text-[#C2410C]' : 'text-[#94A3B8]'}`}>{j.lastUpdateAt ? `Updated ${fmtDateTime(j.lastUpdateAt)}` : 'No update yet'}</div></td>
                      <td className={tdCls} style={tnum}><div>{st?.scheduled ?? '—'} scheduled</div><div className="text-[11.5px] text-[#64748B]">{st?.conducted ?? '—'} conducted · {st?.selected ?? '—'} selected</div></td>
                      <td className={tdCls}><div className="text-[12.5px]" style={tnum}><span className="font-semibold text-[#0F172A]">{joined}</span> / {j.vacancies} joined</div>
                        <div className="mt-1 w-28 h-1.5 rounded-full bg-[#EEF2F6] overflow-hidden"><div className="h-full bg-[#00A86B] rounded-full" style={{ width: `${Math.min(100, (joined / Math.max(1, j.vacancies)) * 100)}%` }} /></div>
                        <div className="text-[11px] text-[#94A3B8]">{Math.max(0, j.vacancies - joined)} remaining</div></td>
                      <td className={tdCls}><div className="text-[12.5px]">Apply by {fmtDate(j.applicationDeadline)}{CLOSED.includes(j.status) ? '' : appLeft < 0 ? <span className="text-[#C2410C]"> (passed)</span> : ''}</div><div className="text-[11.5px] text-[#64748B]">Hire by {fmtDate(j.hiringDeadline)}</div>
                        {!CLOSED.includes(j.status) && <div className={`text-[11px] font-semibold ${left < 7 ? 'text-[#C2410C]' : 'text-[#94A3B8]'}`}>{left < 0 ? 'Deadline passed' : `${left} days left`}</div>}</td>
                      <td className={tdCls}><Chip meta={JOB_STATUS[j.status]} /></td>
                      <td className={`${tdCls} text-right`}>
                        <ActionMenu items={[
                          { label: 'View opening', onClick: () => setView(j) },
                          { label: `Open on ${PLATFORM_LABEL[j.platform]}`, onClick: () => window.open(j.postingUrl, '_blank', 'noopener'), hidden: !j.postingUrl },
                          { label: 'Update application count', onClick: () => setUpdate(j), hidden: !ACTIVE.includes(j.status) && j.status !== 'applications_closed' },
                          { label: 'Add candidate', onClick: () => setAddFor(j), hidden: CLOSED.includes(j.status) && j.status !== 'applications_closed' },
                          { label: 'View candidates', onClick: () => nav(`/admin/hr/candidates?jobId=${j.id}`) },
                          { label: 'Edit opening', onClick: () => setEdit(j) },
                          { label: 'Publish', onClick: () => setStatusFor({ job: j, to: 'actively_hiring' }), hidden: j.status !== 'draft' },
                          { label: 'Pause hiring', onClick: () => setStatusFor({ job: j, to: 'on_hold' }), hidden: !ACTIVE.includes(j.status) },
                          { label: 'Resume hiring', onClick: () => setStatusFor({ job: j, to: 'actively_hiring' }), hidden: j.status !== 'on_hold' },
                          { label: 'Close applications', onClick: () => setStatusFor({ job: j, to: 'applications_closed' }), hidden: !ACTIVE.includes(j.status) },
                          { label: 'Mark hiring completed', onClick: () => setStatusFor({ job: j, to: 'completed' }), hidden: CLOSED.includes(j.status) && j.status !== 'applications_closed' },
                          { label: 'Cancel opening', onClick: () => setStatusFor({ job: j, to: 'cancelled' }), danger: true, hidden: CLOSED.includes(j.status) },
                        ]} />
                      </td>
                    </tr>);
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <JobDrawer open={!!edit} job={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={j => { setEdit(null); showToast('success', `${j.jobCode} saved`); refresh(); }} />
      <DailyUpdateModal open={!!update} job={update} jobs={update ? [update, ...activeJobs.filter(j => j.id !== update.id)] : activeJobs} onClose={() => setUpdate(null)} onSaved={() => { setUpdate(null); showToast('success', 'Daily update saved'); refresh(); }} />
      <QuickAddDrawer open={!!addFor} jobs={activeJobs.concat((jobs || []).filter(j => j.status === 'applications_closed'))} jobId={addFor?.id} onClose={() => setAddFor(null)} onSaved={(r, next) => { showToast('success', `${r.candidate.name} added`); refresh(); if (next !== 'another') setAddFor(null); }} />
      <JobView job={view} stats={view ? stats?.[view.id] : undefined} onClose={() => setView(null)} onUpdate={() => { const j = view; setView(null); setUpdate(j); }} onEdit={() => { const j = view; setView(null); setEdit(j); }} />
      <StatusChange v={statusFor} onClose={() => setStatusFor(null)} onDone={m => { setStatusFor(null); showToast('success', m); refresh(); }} />
      <Toast toast={toast} onClose={closeToast} />
    </HrPage>
  );
}

function StatusChange({ v, onClose, onDone }: { v: { job: JobOpening; to: JobOpening['status'] } | null; onClose: () => void; onDone: (m: string) => void }) {
  const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { setReason(''); setErr(''); }, [v]);
  if (!v) return null;
  const needs = ['on_hold', 'cancelled', 'applications_closed'].includes(v.to);
  const submit = async () => { if (busy) return; if (needs && !reason.trim()) return setErr('A reason is required'); setBusy(true); try { await hrApi.setJobStatus(v.job.id, v.to, reason || undefined); onDone(`${v.job.title}: ${JOB_STATUS[v.to].label}`); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } };
  return (
    <Modal open onClose={onClose} title={`${JOB_STATUS[v.to].label} · ${v.job.title}`} footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy} onClick={submit}>{busy && <Spinner />}Confirm</button></>}>
      <Field label={needs ? 'Reason *' : 'Note'} error={err}><input autoFocus className={fieldCls} value={reason} onChange={e => setReason(e.target.value)} /></Field>
      {v.to === 'on_hold' && <p className="mt-2 text-[12px] text-[#64748B]">Paused openings are excluded from the hiring target calculation while on hold.</p>}
    </Modal>
  );
}

function JobView({ job, stats, onClose, onUpdate, onEdit }: { job: JobOpening | null; stats?: { added: number; scheduled: number; conducted: number; selected: number; joined: number }; onClose: () => void; onUpdate: () => void; onEdit: () => void }) {
  const { data: ups, loading } = useLoad(() => (job ? hrApi.jobUpdates(job.id) : Promise.resolve({ data: [], sample: false })), [job?.id]);
  if (!job) return null;
  const Row = ({ l, v }: { l: string; v: React.ReactNode }) => <div className="flex justify-between gap-3 py-1.5 text-[12.5px]"><span className="text-[#64748B]">{l}</span><span className="text-right text-[#0F172A] font-medium">{v || '—'}</span></div>;
  return (
    <Drawer open onClose={onClose} title={<span>{job.title} <span className="text-[#94A3B8] font-normal">· {job.jobCode}</span></span>}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2"><Chip meta={JOB_STATUS[job.status]} /><span className="text-[12px] text-[#64748B]">{job.department} · {EMP_TYPE_LABEL[job.employmentType]} · {WORK_MODE_LABEL[job.workMode]} · {job.location}</span></div>
        <div className="grid grid-cols-3 gap-2">
          {[['Received', job.apps.received, true], ['Reviewed', job.apps.reviewed, true], ['Pending', job.apps.received - job.apps.reviewed, true], ['In CRM', stats?.added ?? 0, false], ['Interviews', stats?.scheduled ?? 0, false], ['Joined', `${stats?.joined ?? 0}/${job.vacancies}`, false]].map(([l, v, self]) => (
            <div key={l as string} className="rounded-xl bg-[#F8FAFC] px-3 py-2"><div className="text-[11.5px] text-[#64748B] flex items-center gap-1">{l}{self && l === 'Received' && <SourceTag s="self" />}</div><div className="text-[17px] font-semibold text-[#0F172A]" style={tnum}>{typeof v === 'number' ? num(v) : v}</div></div>))}
        </div>
        <div className="flex gap-2"><button className={primaryBtn} onClick={onUpdate}>Update counts</button><button className={ghostBtn} onClick={onEdit}>Edit</button><Link className={ghostBtn} to={`/admin/hr/candidates?jobId=${job.id}`}>Candidates</Link></div>
        <div className="rounded-xl border border-[#EEF2F6] px-3 divide-y divide-[#EEF2F6]">
          <Row l="Platform" v={<>{PLATFORM_LABEL[job.platform]}{job.externalId ? ` · ${job.externalId}` : ''}</>} />
          <Row l="Posted" v={fmtDate(job.postedAt)} /><Row l="Application deadline" v={fmtDate(job.applicationDeadline)} /><Row l="Hiring deadline" v={fmtDate(job.hiringDeadline)} />
          <Row l="Compensation" v={job.compensationType === 'unpaid' ? 'Unpaid' : job.minPay != null ? `${inr(job.minPay)}${job.maxPay ? ` – ${inr(job.maxPay)}` : ''} / month` : '—'} />
          <Row l="Reporting manager" v={job.reportingManager} /><Row l="Recruiter" v={job.recruiter} /><Row l="Rounds" v={job.rounds.join(' → ')} />
        </div>
        <div>
          <h4 className="text-[13px] font-semibold text-[#0F172A] mb-2">Daily update history</h4>
          {loading ? <TableSkeleton rows={3} /> : !ups?.length ? <p className="text-[12.5px] text-[#64748B]">No updates submitted yet.</p> : (
            <div className="rounded-xl border border-[#EEF2F6] overflow-hidden">
              <table className="w-full"><thead className="bg-[#F8FAFC]"><tr>{['Date', 'Total', 'New', 'Reviewed', 'Pending'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-[#EEF2F6]">{ups.map(u => (
                  <tr key={u.id}><td className={tdCls}>{fmtDate(u.date)}{u.correctionReason && <div className="text-[11px] text-[#C2410C]">Corrected: {u.correctionReason}</div>}{u.editedAt && <div className="text-[11px] text-[#94A3B8]">Edited</div>}</td><td className={tdCls} style={tnum}>{num(u.currentTotal)}</td><td className={tdCls} style={tnum}>+{num(u.newApps)}</td><td className={tdCls} style={tnum}>{num(u.reviewedToday)}</td><td className={tdCls} style={tnum}>{num(u.pending)}</td></tr>))}</tbody></table>
            </div>)}
        </div>
        {job.description && <div><h4 className="text-[13px] font-semibold text-[#0F172A] mb-1">Description</h4><p className="text-[12.5px] text-[#475569] whitespace-pre-line">{job.description}</p></div>}
      </div>
    </Drawer>
  );
}
