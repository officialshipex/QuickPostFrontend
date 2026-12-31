import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Line, LineChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChevronRight, Plus } from 'lucide-react';
import { hrApi, errMsg } from './hrApi';
import type { DailyReport, HrPerformance, HrTask, Template } from './types';
import { fmtDate, fmtDateTime, num } from './rules';
import { Empty, ErrorBox, Field, HrPage, MiniSelect, Modal, PanelTitle, Skel, SourceTag, Spinner, StatCard, TableSkeleton, Tabs, card, fieldCls, ghostBtn, primaryBtn, tdCls, thCls, tnum, useLoad, todayYmd } from './ui';
import { useToast } from '../../hooks/useToast';
import { Toast } from '../../components/ui/Toast';

const ta = `${fieldCls} !h-auto py-2.5 min-h-[72px] resize-y`;

/* =====================================================================
   Communication — call history and message templates
   ===================================================================== */
type CTab = 'calls' | 'whatsapp' | 'email';
export function HrCommunication() {
  const [sp, setSp] = useSearchParams(); const tab = (sp.get('tab') as CTab) || 'calls';
  const { data: calls, sample, loading, error, reload } = useLoad(() => hrApi.calls(), []);
  const { data: tpls, reload: reloadT } = useLoad(() => hrApi.templates(), []);
  const [edit, setEdit] = useState<Template | null>(null);
  const { toast, showToast, closeToast } = useToast();
  const C = calls || [];
  const list = (tpls || []).filter(t => t.channel === tab);
  const talk = C.reduce((a, c) => a + (c.durationSec || 0), 0);
  return (
    <HrPage title="Communication" subtitle="Calls and messages logged against candidates" sample={sample}>
      <Tabs<CTab> value={tab} onChange={t => setSp({ tab: t })} tabs={[{ key: 'calls', label: 'Call history', count: C.length }, { key: 'whatsapp', label: 'WhatsApp templates', count: (tpls || []).filter(t => t.channel === 'whatsapp').length }, { key: 'email', label: 'E-mail templates', count: (tpls || []).filter(t => t.channel === 'email').length }]} />
      {tab === 'calls' ? <>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard label="Logged interactions" value={num(C.length)} />
          <StatCard label="Calls" value={num(C.filter(c => c.channel === 'call').length)} accent="#0EA5A4" />
          <StatCard label="Connected calls" value={num(C.filter(c => c.channel === 'call' && c.durationSec).length)} accent="#8B5CF6" />
          <StatCard label="Talk time" value={`${Math.floor(talk / 3600)}h ${Math.floor((talk % 3600) / 60)}m`} accent="#F59E0B" sub={<SourceTag s="integration" />} />
        </div>
        <div className={`${card} overflow-hidden`}>
          {error ? <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div> : loading ? <TableSkeleton /> : !C.length ? <Empty title="No calls logged" hint="Calls placed from the Quickpost dialer are recorded automatically." /> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[860px]">
              <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['When', 'Candidate', 'Channel', 'Outcome', 'Duration', 'By'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-[#EEF2F6]">{C.map(c => (
                <tr key={c.id} className="hover:bg-[#FAFBFC]"><td className={tdCls} style={tnum}>{fmtDateTime(c.at)}</td><td className={tdCls}><Link to={`/admin/hr/candidates/${c.candidateId}`} className="font-medium text-[#0F172A] hover:text-[#00A86B]">{c.candidateName}</Link><div className="text-[11.5px] text-[#94A3B8]">{c.jobTitle}</div></td>
                  <td className={tdCls}>{c.channel === 'whatsapp' ? 'WhatsApp' : c.channel === 'email' ? 'E-mail' : 'Call'}</td><td className={tdCls}>{c.outcome}</td>
                  <td className={tdCls} style={tnum}>{c.durationSec == null ? <span className="text-[#94A3B8]">Not recorded</span> : `${Math.floor(c.durationSec / 60)}m ${c.durationSec % 60}s`}</td><td className={tdCls}>{c.by}</td></tr>))}</tbody></table></div>)}
        </div>
      </> : <>
        <div className="flex items-center justify-between gap-2"><p className="text-[12.5px] text-[#64748B]">Variables: {'{{name}} {{job}} {{date}} {{time}} {{link}} {{hr}}'}. Messages are sent once the {tab === 'email' ? 'e-mail' : 'WhatsApp'} integration is connected.</p>
          <button className={primaryBtn} onClick={() => setEdit({ id: '', channel: tab, name: '', subject: '', body: '', usage: '' })}><Plus className="w-4 h-4" />New template</button></div>
        {!list.length ? <div className={card}><Empty title="No templates yet" /></div> : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">{list.map(t => (
            <div key={t.id} className={`${card} p-4`}>
              <div className="flex items-start justify-between gap-2"><div><h4 className="text-[13.5px] font-semibold text-[#0F172A]">{t.name}</h4><div className="text-[11.5px] text-[#94A3B8]">{t.usage}</div></div><button className={ghostBtn} onClick={() => setEdit(t)}>Edit</button></div>
              {t.subject && <div className="mt-2 text-[12.5px] text-[#0F172A]"><span className="text-[#64748B]">Subject: </span>{t.subject}</div>}
              <p className="mt-2 text-[12.5px] text-[#475569] whitespace-pre-line rounded-xl bg-[#F8FAFC] p-3">{t.body}</p>
            </div>))}</div>)}
      </>}
      <TemplateModal t={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); showToast('success', 'Template saved'); reloadT(); }} />
      <Toast toast={toast} onClose={closeToast} />
    </HrPage>
  );
}
function TemplateModal({ t, onClose, onDone }: { t: Template | null; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState<Template | null>(t); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { setF(t); setErr(''); }, [t]);
  if (!f) return null;
  const submit = async () => { if (busy) return; if (!f.name.trim() || !f.body.trim()) return setErr('Name and message are required'); if (f.channel === 'email' && !f.subject?.trim()) return setErr('E-mail templates need a subject'); setBusy(true); try { await hrApi.saveTemplate(f); onDone(); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } };
  return (
    <Modal open onClose={onClose} wide title={f.id ? `Edit template · ${f.name}` : 'New template'} footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy} onClick={submit}>{busy && <Spinner />}Save</button></>}>
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><Field label="Name" required><input className={fieldCls} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field><Field label="Used for"><input className={fieldCls} value={f.usage} onChange={e => setF({ ...f, usage: e.target.value })} placeholder="e.g. Interview invite" /></Field></div>
        {f.channel === 'email' && <Field label="Subject" required><input className={fieldCls} value={f.subject || ''} onChange={e => setF({ ...f, subject: e.target.value })} /></Field>}
        <Field label="Message" required><textarea className={`${ta} min-h-[140px]`} value={f.body} onChange={e => setF({ ...f, body: e.target.value })} /></Field>
        {err && <p className="text-[12px] text-[#B91C1C]">{err}</p>}
      </div>
    </Modal>
  );
}

/* =====================================================================
   Daily reports — job updates, today's work report, history
   ===================================================================== */
type RTab = 'updates' | 'daily' | 'history';
export function HrReports() {
  const [sp, setSp] = useSearchParams(); const tab = (sp.get('tab') as RTab) || 'daily';
  const { data: jobs } = useLoad(() => hrApi.jobs(), []);
  const [jobId, setJobId] = useState('');
  const { data: ups, sample: s1, loading: l1, error: e1, reload: r1 } = useLoad(() => hrApi.jobUpdates(jobId || undefined), [jobId]);
  const { data: reports, sample: s2, reload: r2 } = useLoad(() => hrApi.reports(), []);
  const [view, setView] = useState<DailyReport | null>(null);
  return (
    <HrPage title="Daily Reports" subtitle="Job application updates and the end-of-day work report" sample={s1 || s2}>
      <Tabs<RTab> value={tab} onChange={t => setSp({ tab: t })} tabs={[{ key: 'daily', label: 'Daily work report' }, { key: 'updates', label: 'Job updates', count: ups?.length }, { key: 'history', label: 'Report history', count: reports?.length }]} />
      {tab === 'daily' && <DailyReportForm onSaved={r2} />}
      {tab === 'updates' && <>
        <div className="flex items-center justify-between gap-2"><MiniSelect label="Job" value={jobId} onChange={setJobId}><option value="">All openings</option>{(jobs || []).map(j => <option key={j.id} value={j.id}>{j.title}</option>)}</MiniSelect><Link to="/admin/hr/jobs?tab=active" className={ghostBtn}>Submit an update</Link></div>
        <div className={`${card} overflow-hidden`}>
          {e1 ? <div className="p-4"><ErrorBox message={e1} onRetry={r1} /></div> : l1 ? <TableSkeleton /> : !ups?.length ? <Empty title="No job updates yet" /> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[980px]">
              <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['Date', 'Opening', 'Total', 'New', 'Reviewed today', 'Pending', 'Shortlisted', 'Submitted', 'Notes'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-[#EEF2F6]">{ups.map(u => (
                <tr key={u.id} className="hover:bg-[#FAFBFC]"><td className={tdCls}>{fmtDate(u.date)}</td><td className={`${tdCls} font-medium text-[#0F172A]`}>{u.jobTitle}</td>
                  {[u.currentTotal, u.newApps, u.reviewedToday, u.pending, u.shortlistedToday].map((v, i) => <td key={i} className={tdCls} style={tnum}>{i === 1 ? `+${num(v)}` : num(v)}</td>)}
                  <td className={tdCls}><div className="text-[12.5px]">{u.submittedBy}</div><div className="text-[11px] text-[#94A3B8]">{fmtDateTime(u.submittedAt)}{u.editedAt && ' · edited'}</div></td>
                  <td className={`${tdCls} max-w-[220px]`}>{u.correctionReason && <div className="text-[11.5px] text-[#C2410C]">Correction: {u.correctionReason}</div>}<div className="text-[12px] text-[#475569]">{u.challenges || u.remarks || '—'}</div></td></tr>))}</tbody></table></div>)}
        </div>
      </>}
      {tab === 'history' && <div className={`${card} overflow-hidden`}>
        {!reports?.length ? <Empty title="No reports yet" /> : (
          <div className="divide-y divide-[#EEF2F6]">{reports.map(r => (
            <button key={r.id} onClick={() => setView(r)} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-[#FAFBFC]">
              <div className="w-28 text-[13px] font-semibold text-[#0F172A]">{fmtDate(r.date)}</div>
              <div className="flex-1 text-[12.5px] text-[#64748B] truncate">{r.manual.completed || 'No summary'}</div>
              <span className={`h-6 px-2 rounded-md text-[11.5px] font-semibold inline-flex items-center ${r.status === 'submitted' ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-[#F1F5F9] text-[#475569]'}`}>{r.status === 'submitted' ? 'Submitted' : 'Draft'}</span>
              {r.corrections.length > 0 && <span className="text-[11px] text-[#C2410C]">{r.corrections.length} edit(s)</span>}
              <ChevronRight className="w-4 h-4 text-[#CBD5E1]" />
            </button>))}</div>)}
      </div>}
      {view && <Modal open wide onClose={() => setView(null)} title={`Daily report · ${fmtDate(view.date)}`}><ReportView r={view} /></Modal>}
    </HrPage>
  );
}
function ReportView({ r }: { r: DailyReport }) {
  return (
    <div className="space-y-4 text-[12.5px]">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{r.recruitment.map(m => <div key={m.key} className="rounded-xl bg-[#F8FAFC] px-3 py-2"><div className="flex items-center justify-between gap-1 text-[#64748B]"><span className="truncate">{m.label}</span><SourceTag s={m.source} /></div><div className="text-[16px] font-semibold text-[#0F172A]" style={tnum}>{m.value ?? '—'}</div></div>)}</div>
      {(['completed', 'challenges', 'pending', 'support', 'tomorrow', 'remarks'] as const).map(k => r.manual[k] && <div key={k}><div className="text-[#64748B] capitalize">{k === 'tomorrow' ? 'Plan for tomorrow' : k === 'support' ? 'Support needed' : k}</div><div className="text-[#0F172A] whitespace-pre-line">{r.manual[k]}</div></div>)}
      {r.corrections.length > 0 && <div><div className="text-[#64748B]">Edits after submission</div>{r.corrections.map((c, i) => <div key={i} className="text-[#C2410C]">{fmtDateTime(c.at)} · {c.by} · {c.note}</div>)}</div>}
      {r.submittedAt && <div className="text-[11.5px] text-[#94A3B8]">Submitted {fmtDateTime(r.submittedAt)} by {r.by}</div>}
    </div>
  );
}
function DailyReportForm({ onSaved }: { onSaved: () => void }) {
  const [date, setDate] = useState(todayYmd());
  const { data, loading, error, reload } = useLoad(() => hrApi.reportDraft(date), [date]);
  const [r, setR] = useState<DailyReport | null>(null);
  const [busy, setBusy] = useState<'draft' | 'submit' | null>(null); const [err, setErr] = useState('');
  const { toast, showToast, closeToast } = useToast();
  useEffect(() => { if (data) setR(JSON.parse(JSON.stringify(data))); }, [data]);
  const setM = (k: keyof DailyReport['manual'], v: string) => r && setR({ ...r, manual: { ...r.manual, [k]: v } });
  const save = async (submit: boolean) => {
    if (!r || busy) return;
    if (submit && !r.manual.completed.trim()) return setErr('Summarise the work completed today before submitting');
    setBusy(submit ? 'submit' : 'draft'); setErr('');
    try { await hrApi.saveReport(r, submit); showToast('success', submit ? (data?.status === 'submitted' ? 'Report updated — edit recorded' : 'Daily report submitted') : 'Draft saved'); reload(); onSaved(); }
    catch (e) { setErr(errMsg(e)); } finally { setBusy(null); }
  };
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !r) return <div className="space-y-3"><Skel className="h-40" /><Skel className="h-64" /></div>;
  const submitted = data?.status === 'submitted';
  const Q: [keyof DailyReport['manual'], string][] = [['completed', 'Work completed today *'], ['challenges', 'Challenges faced'], ['pending', 'Pending tasks'], ['support', 'Support needed'], ['tomorrow', 'Plan for tomorrow'], ['remarks', 'Additional remarks']];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <input type="date" value={date} max={todayYmd()} onChange={e => setDate(e.target.value)} className={`${fieldCls} !h-9 !w-auto !rounded-full`} aria-label="Report date" />
        <div className="flex items-center gap-2 text-[12px] text-[#64748B]"><SourceTag s="system" />CRM records<SourceTag s="integration" />Dialer<SourceTag s="self" />Platform counts<SourceTag s="pending" />Not connected</div>
      </div>
      {submitted && <div className="rounded-xl bg-[#ECFDF5] text-[#047857] text-[12.5px] px-3 py-2.5">Submitted {r.submittedAt && fmtDateTime(r.submittedAt)}. You can still edit the written sections — every edit is recorded.</div>}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        <div className={`${card} p-4`}>
          <PanelTitle title="Recruitment" hint="Filled automatically — not editable" />
          <div className="mt-3 grid grid-cols-2 gap-2">{r.recruitment.map(m => <div key={m.key} className="rounded-xl border border-[#EEF2F6] px-3 py-2"><div className="flex items-center justify-between gap-1"><span className="text-[11.5px] text-[#64748B] truncate">{m.label}</span><SourceTag s={m.source} /></div><div className="text-[18px] font-semibold text-[#0F172A]" style={tnum}>{m.value ?? <span className="text-[13px] text-[#94A3B8] font-normal">No update</span>}</div></div>)}</div>
        </div>
        <div className={`${card} p-4`}>
          <PanelTitle title="Activity" hint="Recorded by Quickpost" />
          <div className="mt-3 divide-y divide-[#F1F5F9]">{r.activity.map(m => <div key={m.key} className="flex items-center justify-between gap-2 py-1.5 text-[12.5px]"><span className="text-[#64748B]">{m.label}</span><span className="flex items-center gap-2"><span className="font-semibold text-[#0F172A]" style={tnum}>{m.value ?? <span className="text-[#94A3B8] font-normal">Not available</span>}</span><SourceTag s={m.source} /></span></div>)}</div>
        </div>
      </div>
      <div className={`${card} p-4`}>
        <PanelTitle title="Your summary" hint="Only these fields are typed by you" />
        <div className="mt-3 grid grid-cols-1 lg:grid-cols-2 gap-3">{Q.map(([k, l]) => <Field key={k} label={l}><textarea className={ta} value={r.manual[k]} onChange={e => setM(k, e.target.value)} /></Field>)}</div>
        {err && <p className="mt-2 text-[12px] text-[#B91C1C]">{err}</p>}
        <div className="mt-3 flex justify-end gap-2">
          {!submitted && <button className={ghostBtn} disabled={!!busy} onClick={() => save(false)}>{busy === 'draft' && <Spinner />}Save draft</button>}
          <button className={primaryBtn} disabled={!!busy} onClick={() => save(true)}>{busy === 'submit' && <Spinner />}{submitted ? 'Save edits' : 'Submit report'}</button>
        </div>
      </div>
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}

/* =====================================================================
   My tasks
   ===================================================================== */
const KIND: Record<HrTask['kind'], string> = { interview: 'Interview', followup: 'Follow-up', feedback: 'Feedback', contact: 'Contact', offer: 'Offer', joining: 'Joining', report: 'Report', deadline: 'Deadline' };
export function HrTasks() {
  const { data, sample, loading, error, reload } = useLoad(() => hrApi.tasks(), []);
  const [kind, setKind] = useState('');
  const T = (data || []).filter(t => !kind || t.kind === kind);
  const now = new Date(); const sod = new Date(); sod.setHours(0, 0, 0, 0); const eod = new Date(); eod.setHours(23, 59, 59, 999);
  const groups: [string, HrTask[]][] = [['Overdue', T.filter(t => new Date(t.dueAt) < sod)], ['Today', T.filter(t => new Date(t.dueAt) >= sod && new Date(t.dueAt) <= eod)], ['Upcoming', T.filter(t => new Date(t.dueAt) > eod)]];
  return (
    <HrPage title="My Tasks" subtitle="Generated from your interviews, follow-ups, offers and openings — they clear when the work is done" sample={sample}>
      <div className="grid grid-cols-3 gap-3">{groups.map(([l, g], i) => <StatCard key={l} label={l} value={g.length} accent={['#EF4444', '#00A86B', '#0EA5A4'][i]} />)}</div>
      <MiniSelect label="Type" value={kind} onChange={setKind}><option value="">All types</option>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</MiniSelect>
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading ? <Skel className="h-72" /> : !T.length ? <div className={card}><Empty title="You're all caught up" /></div> : groups.filter(([, g]) => g.length).map(([l, g]) => (
        <div key={l} className={`${card} overflow-hidden`}>
          <div className="px-4 py-2.5 border-b border-[#EEF2F6] text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">{l} · {g.length}</div>
          <ul className="divide-y divide-[#EEF2F6]">{g.map(t => (
            <li key={t.id}><Link to={t.to} className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#FAFBFC]">
              <span className="w-[72px] shrink-0 text-[11px] font-semibold uppercase text-[#94A3B8]">{KIND[t.kind]}</span>
              <span className="flex-1 min-w-0"><span className="block text-[13px] font-medium text-[#0F172A] truncate">{t.title}</span><span className="block text-[11.5px] text-[#94A3B8] truncate">{t.detail}</span></span>
              <span className={`text-[12px] ${new Date(t.dueAt) < now ? 'text-[#C2410C] font-semibold' : 'text-[#64748B]'}`} style={tnum}>{fmtDateTime(t.dueAt)}</span>
              <span className={`text-[11px] font-semibold capitalize w-14 text-right ${t.priority === 'high' || t.priority === 'urgent' ? 'text-[#C2410C]' : 'text-[#94A3B8]'}`}>{t.priority}</span>
              <ChevronRight className="w-4 h-4 text-[#CBD5E1]" />
            </Link></li>))}</ul>
        </div>))}
    </HrPage>
  );
}

/* =====================================================================
   My performance — transparent weighted scorecard
   ===================================================================== */
export function HrPerformancePage() {
  const { data, sample, loading, error, reload } = useLoad(() => hrApi.performance(), []);
  return (
    <HrPage title="My Performance" subtitle={data?.period || 'This month'} sample={sample}>
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading || !data ? <Skel className="h-96" /> : <PerformanceView p={data} />}
    </HrPage>
  );
}
export function PerformanceView({ p }: { p: HrPerformance }) {
  const measured = p.kpis.filter(k => k.achievedPct != null);
  const wSum = measured.reduce((a, k) => a + k.weight, 0);
  const rows = useMemo(() => p.kpis.map(k => ({ ...k, eff: k.achievedPct == null || !wSum ? null : (k.weight / wSum) * 100, contrib: k.achievedPct == null || !wSum ? null : (k.achievedPct * k.weight) / wSum })), [p, wSum]);
  const delta = p.prevScore != null ? +(p.score - p.prevScore).toFixed(2) : null;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <div className={`${card} p-5 flex items-center gap-5`}>
          <div className="relative w-28 h-28 shrink-0">
            <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90"><circle cx="60" cy="60" r="50" fill="none" stroke="#EEF2F6" strokeWidth="10" /><circle cx="60" cy="60" r="50" fill="none" stroke="#00A86B" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(p.score / 5) * 314} 314`} /></svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-[26px] font-semibold text-[#0F172A]" style={tnum}>{p.score.toFixed(1)}</span><span className="text-[11px] text-[#94A3B8]">out of 5</span></div>
          </div>
          <div>
            <div className="text-[13px] text-[#64748B]">Performance score</div>
            {delta != null && <div className={`text-[13px] font-semibold ${delta >= 0 ? 'text-[#047857]' : 'text-[#C2410C]'}`}>{delta >= 0 ? '▲' : '▼'} {Math.abs(delta)} vs previous period</div>}
            <div className="mt-2 text-[12.5px] text-[#475569]">Target achievement <span className="font-semibold text-[#0F172A]">{p.targetPct}%</span></div>
          </div>
        </div>
        <div className={`${card} p-4 xl:col-span-2`}>
          <PanelTitle title="Trend" hint="Weekly score" />
          <div className="h-[150px] mt-2"><ResponsiveContainer width="100%" height="100%"><LineChart data={p.trend} margin={{ top: 8, right: 12, left: -24, bottom: 0 }}><CartesianGrid vertical={false} stroke="#EEF2F6" /><XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} /><YAxis domain={[0, 5]} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} /><Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #EEF2F6', fontSize: 12 }} /><Line dataKey="score" name="Score" stroke="#00A86B" strokeWidth={2} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div>
        </div>
      </div>
      <div className={`${card} overflow-hidden`}>
        <div className="p-4 pb-2"><PanelTitle title="How the score is calculated" hint="KPIs without enough data are excluded and their weight is spread over the measured ones — never counted as zero" /></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[820px]">
          <thead className="bg-[#F8FAFC] border-y border-[#EEF2F6]"><tr>{['KPI', 'Weight', 'Achieved', 'Effective weight', 'Contribution', 'Basis'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#EEF2F6]">{rows.map(k => (
            <tr key={k.key}><td className={`${tdCls} font-medium text-[#0F172A]`}>{k.label}</td><td className={tdCls} style={tnum}>{k.weight}%</td>
              <td className={tdCls}>{k.achievedPct == null ? <span className="text-[#94A3B8]">Insufficient data</span> : <div className="flex items-center gap-2"><div className="w-20 h-1.5 rounded-full bg-[#EEF2F6] overflow-hidden"><div className="h-full bg-[#00A86B]" style={{ width: `${k.achievedPct}%` }} /></div><span style={tnum}>{k.achievedPct}%</span></div>}</td>
              <td className={tdCls} style={tnum}>{k.eff == null ? '—' : `${k.eff.toFixed(1)}%`}</td><td className={tdCls} style={tnum}>{k.contrib == null ? '—' : k.contrib.toFixed(1)}</td><td className={`${tdCls} text-[12px] text-[#64748B]`}>{k.detail}</td></tr>))}</tbody></table></div>
        <div className="px-4 py-2.5 border-t border-[#EEF2F6] text-[12px] text-[#64748B]">Weighted achievement {rows.reduce((a, k) => a + (k.contrib || 0), 0).toFixed(1)}% → score out of 5. Admins can review and adjust with a recorded reason.</div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className={`${card} p-4`}><PanelTitle title="Pending responsibilities" /><ul className="mt-2 space-y-1.5 text-[12.5px] text-[#334155]">{p.pending.map(x => <li key={x} className="flex gap-2"><span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#F59E0B] shrink-0" />{x}</li>)}</ul></div>
        <div className={`${card} p-4`}><PanelTitle title="Areas to improve" /><ul className="mt-2 space-y-1.5 text-[12.5px] text-[#334155]">{p.improve.map(x => <li key={x} className="flex gap-2"><span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#94A3B8] shrink-0" />{x}</li>)}</ul></div>
      </div>
    </div>
  );
}
