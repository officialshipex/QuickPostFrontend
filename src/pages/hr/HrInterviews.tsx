import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ChevronRight, List, Rows3 } from 'lucide-react';
import { hrApi, errMsg } from './hrApi';
import type { CandidateRow, Interview } from './types';
import { INTERVIEW_STATUS, MODE_LABEL, RECOMMENDATION, TONE_HEX, fmtDateTime } from './rules';
import { Chip, Drawer, Empty, ErrorBox, HrPage, MiniSelect, StatCard, TableSkeleton, Tabs, card, ghostBtn, tdCls, thCls, tnum, useLoad } from './ui';
import { EvaluationDrawer, InterviewOutcomeModal, ScheduleDrawer } from './forms';
import { IvButtons } from './HrCandidateProfile';
import { useToast } from '../../hooks/useToast';
import { Toast } from '../../components/ui/Toast';

/* Interviews — table, week calendar and agenda views over the same filtered list. */

type Tab = 'today' | 'upcoming' | 'completed' | 'rescheduled' | 'no_show' | 'feedback' | 'all';
const istDate = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const ACTIVE = ['scheduled', 'awaiting_confirmation', 'confirmed', 'in_progress'];
const FILTER: Record<Tab, (i: Interview, today: string) => boolean> = {
  today: (i, t) => istDate(i.start) === t, upcoming: (i, t) => istDate(i.start) >= t && ACTIVE.includes(i.status), completed: i => i.status === 'completed',
  rescheduled: i => i.status === 'rescheduled', no_show: i => i.status === 'no_show', feedback: i => i.status === 'feedback_pending', all: () => true,
};

export function HrInterviews() {
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as Tab) || 'today';
  const [view, setView] = useState<'table' | 'calendar' | 'agenda'>('table');
  const [who, setWho] = useState(''); const [mode, setMode] = useState('');
  const { data, sample, loading, error, reload } = useLoad(() => hrApi.interviews(), []);
  const [detail, setDetail] = useState<Interview | null>(null);
  const [form, setForm] = useState<{ kind: 'complete' | 'no_show' | 'cancel' | 'feedback'; iv: Interview } | null>(null);
  const [resched, setResched] = useState<{ iv: Interview; row: CandidateRow } | null>(null);
  const { toast, showToast, closeToast } = useToast();
  const today = istDate(new Date().toISOString());
  useEffect(() => { const o = sp.get('open'); if (o && data) { const iv = data.find(x => x.id === o); if (iv) setDetail(iv); const n = new URLSearchParams(sp); n.delete('open'); setSp(n, { replace: true }); } }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = data || [];
  const counts = useMemo(() => Object.fromEntries((Object.keys(FILTER) as Tab[]).map(k => [k, all.filter(i => FILTER[k](i, today)).length])), [all, today]);
  const rows = useMemo(() => all.filter(i => FILTER[tab](i, today) && (!who || i.interviewer === who) && (!mode || i.mode === mode)), [all, tab, who, mode, today]);
  const interviewers = [...new Set(all.map(i => i.interviewer))];
  const done = (m?: string) => { setForm(null); setResched(null); setDetail(null); if (m) showToast('success', m); reload(); };
  const quick = async (iv: Interview, action: 'confirm' | 'start' | 'end' | 'remind') => {
    try { await hrApi.interviewAction(iv.id, { action }); showToast('success', action === 'remind' ? 'Reminder logged' : `Interview ${action === 'confirm' ? 'confirmed' : action === 'start' ? 'started' : 'ended — feedback pending'}`); setDetail(null); reload(); }
    catch (e) { showToast('error', errMsg(e)); }
  };
  const pick = async (iv: Interview, k: 'complete' | 'no_show' | 'cancel' | 'reschedule' | 'feedback') => {
    if (k !== 'reschedule') { setDetail(null); setForm({ kind: k, iv }); return; }
    try { const r = await hrApi.candidate(iv.candidateId); const app = r.data?.applications.find(a => a.id === iv.applicationId); if (!r.data || !app) throw new Error('Candidate record not found'); setDetail(null); setResched({ iv, row: { ...app, candidate: r.data.candidate } }); }
    catch (e) { showToast('error', errMsg(e)); }
  };
  const todayAll = all.filter(i => istDate(i.start) === today);

  return (
    <HrPage title="Interviews" subtitle="Schedule, run and close every interview round" sample={sample} actions={<Link to="/admin/hr/candidates?tab=shortlisted" className={ghostBtn}>Schedule from CRM</Link>}>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard label="Today" value={todayAll.length} sub={`${todayAll.filter(i => i.status === 'confirmed').length} confirmed`} onClick={() => setSp({ tab: 'today' })} active={tab === 'today'} />
        <StatCard label="Awaiting confirmation" value={all.filter(i => i.status === 'awaiting_confirmation').length} accent={TONE_HEX.amber} onClick={() => setSp({ tab: 'upcoming' })} active={tab === 'upcoming'} />
        <StatCard label="Feedback pending" value={counts.feedback} accent={TONE_HEX.orange} onClick={() => setSp({ tab: 'feedback' })} active={tab === 'feedback'} />
        <StatCard label="No shows" value={counts.no_show} accent={TONE_HEX.red} onClick={() => setSp({ tab: 'no_show' })} active={tab === 'no_show'} />
        <StatCard label="Completed" value={counts.completed} accent={TONE_HEX.teal} onClick={() => setSp({ tab: 'completed' })} active={tab === 'completed'} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs<Tab> value={tab} onChange={t => setSp({ tab: t })} tabs={[{ key: 'today', label: "Today", count: counts.today }, { key: 'upcoming', label: 'Upcoming', count: counts.upcoming }, { key: 'completed', label: 'Completed', count: counts.completed }, { key: 'rescheduled', label: 'Rescheduled', count: counts.rescheduled }, { key: 'no_show', label: 'No show', count: counts.no_show }, { key: 'feedback', label: 'Pending feedback', count: counts.feedback }, { key: 'all', label: 'All', count: counts.all }]} />
        <div className="flex items-center gap-2">
          <MiniSelect label="Interviewer" value={who} onChange={setWho}><option value="">All interviewers</option>{interviewers.map(n => <option key={n}>{n}</option>)}</MiniSelect>
          <MiniSelect label="Mode" value={mode} onChange={setMode}><option value="">All modes</option>{Object.entries(MODE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</MiniSelect>
          <div className="flex p-0.5 rounded-full bg-[#F1F5F9]" role="tablist" aria-label="View">
            {([['table', Rows3, 'Table'], ['calendar', CalendarDays, 'Calendar'], ['agenda', List, 'Agenda']] as const).map(([k, I, l]) => <button key={k} role="tab" aria-selected={view === k} title={l} onClick={() => setView(k)} className={`h-8 w-9 rounded-full flex items-center justify-center ${view === k ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#64748B]'}`}><I className="w-4 h-4" /></button>)}
          </div>
        </div>
      </div>

      <div className={`${card} overflow-hidden`}>
        {error ? <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div> : loading ? <TableSkeleton /> : view === 'calendar' ? <WeekCalendar items={all.filter(i => (!who || i.interviewer === who) && (!mode || i.mode === mode))} onOpen={setDetail} /> : !rows.length ? (
          <Empty title="Nothing in this view" hint={tab === 'today' ? 'No interviews today.' : 'Try another tab or filter.'} />
        ) : view === 'agenda' ? <Agenda items={rows} onOpen={setDetail} /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px]">
              <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['When', 'Candidate', 'Round', 'Mode', 'Interviewer', 'Status', 'Feedback', 'Actions'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-[#EEF2F6]">{rows.map(i => (
                <tr key={i.id} className="hover:bg-[#FAFBFC]">
                  <td className={tdCls}><div className="font-semibold text-[#0F172A]" style={tnum}>{time(i.start)}</div><div className="text-[11.5px] text-[#94A3B8]">{new Date(i.start).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' })} · {i.durationMin} min</div></td>
                  <td className={tdCls}><button onClick={() => setDetail(i)} className="text-left"><div className="font-medium text-[#0F172A] hover:text-[#00A86B]">{i.candidateName}</div></button><div className="text-[11.5px] text-[#94A3B8]">{i.jobTitle}</div></td>
                  <td className={tdCls}>{i.round}</td>
                  <td className={tdCls}>{MODE_LABEL[i.mode]}</td>
                  <td className={tdCls}><div>{i.interviewer}</div>{i.panel.length > 0 && <div className="text-[11px] text-[#94A3B8]">+{i.panel.length} panel</div>}</td>
                  <td className={tdCls}><Chip meta={INTERVIEW_STATUS[i.status]} />{i.confirmation === 'confirmed' && i.status !== 'confirmed' && <div className="text-[11px] text-[#047857] mt-0.5">Candidate confirmed</div>}</td>
                  <td className={tdCls}>{i.evaluation ? <span className="inline-flex items-center gap-1.5"><Chip meta={RECOMMENDATION[i.evaluation.recommendation]} /><span className="text-[12px] font-semibold" style={tnum}>{i.evaluation.score ?? '—'}/5</span></span> : <span className="text-[#94A3B8] text-[12px]">—</span>}</td>
                  <td className={tdCls}><IvButtons iv={i} onPick={k => pick(i, k)} onAction={a => quick(i, a)} /></td>
                </tr>))}</tbody>
            </table>
          </div>)}
      </div>

      {detail && (
        <Drawer open onClose={() => setDetail(null)} title={`${detail.candidateName} · ${detail.round}`}>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2"><Chip meta={INTERVIEW_STATUS[detail.status]} /><span className="text-[12.5px] text-[#64748B]">{fmtDateTime(detail.start)} · {detail.durationMin} min · {MODE_LABEL[detail.mode]}</span></div>
            <IvButtons iv={detail} onPick={k => pick(detail, k)} onAction={a => quick(detail, a)} />
            <div className="rounded-xl border border-[#EEF2F6] px-3 divide-y divide-[#EEF2F6] text-[12.5px]">
              {[['Opening', detail.jobTitle], ['Interviewer', `${detail.interviewer}${detail.interviewerTitle ? ` · ${detail.interviewerTitle}` : ''}`], ['Panel', detail.panel.join(', ')], ['Link', detail.link ? <a className="text-[#00A86B] font-semibold" href={detail.link} target="_blank" rel="noreferrer">Open meeting</a> : ''], ['Location', detail.location], ['Candidate phone', detail.phone], ['Focus', detail.skills], ['Scheduled by', `${detail.scheduledBy} · ${fmtDateTime(detail.createdAt)}`],
                ['Actual time', detail.actualStart ? `${time(detail.actualStart)} – ${detail.actualEnd ? time(detail.actualEnd) : '…'} (${detail.durationSource === 'integration' ? 'verified' : 'manual entry'})` : ''], ['Summary', detail.summary]].map(([l, v]) => (
                <div key={l as string} className="flex justify-between gap-3 py-1.5"><span className="text-[#64748B]">{l}</span><span className="text-right text-[#0F172A] font-medium">{v || '—'}</span></div>))}
            </div>
            <div><h4 className="text-[13px] font-semibold text-[#0F172A] mb-2">History</h4>
              <ol className="relative ml-2 border-l border-[#E2E8F0]">{[...detail.history].reverse().map((h, k) => (
                <li key={k} className="pl-4 pb-3 relative"><span className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full bg-white border-2 border-[#00A86B]" />
                  <div className="text-[12.5px] text-[#0F172A] capitalize">{h.action}{h.to && <span className="text-[#64748B] normal-case"> → {INTERVIEW_STATUS[h.to as Interview['status']]?.label || h.to}</span>}</div>
                  {h.reason && <div className="text-[12px] text-[#475569]">“{h.reason}”</div>}<div className="text-[11px] text-[#94A3B8]">{fmtDateTime(h.at)} · {h.by}</div></li>))}</ol></div>
            <Link to={`/admin/hr/candidates/${detail.candidateId}`} className={ghostBtn}>Open candidate</Link>
          </div>
        </Drawer>
      )}
      {form && form.kind !== 'feedback' && <InterviewOutcomeModal kind={form.kind} iv={form.iv} onClose={() => setForm(null)} onDone={done} onFeedback={iv => setTimeout(() => setForm({ kind: 'feedback', iv }), 50)} />}
      {form?.kind === 'feedback' && <EvaluationDrawer iv={form.iv} onClose={() => setForm(null)} onDone={done} />}
      {resched && <ScheduleDrawer open row={resched.row} rescheduleOf={resched.iv} onClose={() => setResched(null)} onDone={done} />}
      <Toast toast={toast} onClose={closeToast} />
    </HrPage>
  );
}

function Agenda({ items, onOpen }: { items: Interview[]; onOpen: (i: Interview) => void }) {
  const days = [...new Set(items.map(i => istDate(i.start)))].sort();
  return (
    <div className="divide-y divide-[#EEF2F6]">{days.map(d => (
      <div key={d} className="p-4">
        <div className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#94A3B8] mb-2">{new Date(d).toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'short' })}</div>
        <ul className="space-y-1.5">{items.filter(i => istDate(i.start) === d).map(i => (
          <li key={i.id}><button onClick={() => onOpen(i)} className="w-full flex items-center gap-3 rounded-xl border border-[#EEF2F6] px-3 py-2 hover:border-[#D5DEE8] text-left">
            <span className="w-16 text-[13px] font-semibold text-[#0F172A]" style={tnum}>{time(i.start)}</span>
            <span className="flex-1 min-w-0"><span className="block text-[13px] text-[#0F172A] truncate">{i.candidateName} · {i.round}</span><span className="block text-[11.5px] text-[#94A3B8] truncate">{i.jobTitle} · {i.interviewer} · {MODE_LABEL[i.mode]}</span></span>
            <Chip meta={INTERVIEW_STATUS[i.status]} />
          </button></li>))}</ul>
      </div>))}</div>
  );
}

function WeekCalendar({ items, onOpen }: { items: Interview[]; onOpen: (i: Interview) => void }) {
  const [offset, setOffset] = useState(0);
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7) + offset * 7);
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; });
  const today = istDate(new Date().toISOString());
  return (
    <div>
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#EEF2F6]">
        <div className="text-[13px] font-semibold text-[#0F172A]">{days[0].toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} – {days[6].toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
        <div className="flex items-center gap-1">
          <button aria-label="Previous week" onClick={() => setOffset(o => o - 1)} className="w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center"><ChevronLeft className="w-4 h-4" /></button>
          <button onClick={() => setOffset(0)} className="h-8 px-3 rounded-full border border-[#E2E8F0] text-[12px] font-semibold text-[#475569]">This week</button>
          <button aria-label="Next week" onClick={() => setOffset(o => o + 1)} className="w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center"><ChevronRight className="w-4 h-4" /></button>
        </div>
      </div>
      <div className="overflow-x-auto"><div className="grid grid-cols-7 min-w-[900px] divide-x divide-[#EEF2F6]">
        {days.map(d => { const k = istDate(d.toISOString()); const list = items.filter(i => istDate(i.start) === k).sort((a, b) => a.start.localeCompare(b.start)); return (
          <div key={k} className={`min-h-[360px] p-2 ${k === today ? 'bg-[#F6FEFA]' : ''}`}>
            <div className={`text-[11.5px] font-semibold mb-2 ${k === today ? 'text-[#047857]' : 'text-[#64748B]'}`}>{d.toLocaleDateString('en-IN', { weekday: 'short' })} {d.getDate()}</div>
            <div className="space-y-1.5">{list.map(i => (
              <button key={i.id} onClick={() => onOpen(i)} className="w-full text-left rounded-lg border-l-[3px] bg-white border border-[#EEF2F6] px-2 py-1.5 hover:shadow-sm" style={{ borderLeftColor: TONE_HEX[INTERVIEW_STATUS[i.status].tone] }}>
                <div className="text-[11.5px] font-semibold text-[#0F172A]" style={tnum}>{time(i.start)}</div>
                <div className="text-[11.5px] text-[#334155] truncate">{i.candidateName}</div>
                <div className="text-[10.5px] text-[#94A3B8] truncate">{i.round}</div>
              </button>))}</div>
          </div>); })}
      </div></div>
    </div>
  );
}
