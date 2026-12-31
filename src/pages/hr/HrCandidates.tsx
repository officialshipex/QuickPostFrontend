import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import { hrApi } from './hrApi';
import type { CandidateRow } from './types';
import { DEPARTMENTS, DISPOSITION, INTERVIEW_STATUS, OFFER_STATUS, RECOMMENDATION, SOURCE_LABEL, STAGE, actionsFor, ago, fmtDateTime } from './rules';
import { ActionMenu, Chip, ContactActions, Empty, ErrorBox, HrPage, MiniSelect, TableSkeleton, Tabs, card, downloadCsv, fieldCls, primaryBtn, ghostBtn, tdCls, thCls, tnum, useLoad } from './ui';
import { ACTION_LABEL, QuickAddDrawer, useCandidateActions } from './forms';

/* Recruitment CRM — one row per application (a person applying to one opening). */

const TABS: { key: string; label: string }[] = [
  { key: 'all', label: 'All' }, { key: 'new', label: 'Newly added' }, { key: 'contacted', label: 'Contacted' }, { key: 'shortlisted', label: 'Shortlisted' },
  { key: 'interview_scheduled', label: 'Interview scheduled' }, { key: 'interview_completed', label: 'Interview done' }, { key: 'selected', label: 'Selected' },
  { key: 'offer', label: 'Offer' }, { key: 'joined', label: 'Joined' }, { key: 'rejected', label: 'Rejected' }, { key: 'on_hold', label: 'On hold' },
];
const PRIORITY_DOT: Record<string, string> = { urgent: '#EF4444', high: '#F97316', medium: '#F59E0B', low: '#94A3B8' };

export function HrCandidates() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'all';
  const [qIn, setQIn] = useState(''); const [q, setQ] = useState('');
  const [f, setF] = useState({ jobId: sp.get('jobId') || '', department: '', source: '', priority: '', interviewStatus: '' });
  const [page, setPage] = useState(1);
  useEffect(() => { const t = setTimeout(() => { setQ(qIn); setPage(1); }, 300); return () => clearTimeout(t); }, [qIn]);
  useEffect(() => setPage(1), [tab, f]);
  const { data, sample, loading, error, reload } = useLoad(() => hrApi.candidates({ tab, q, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), page, limit: 20 }), [tab, q, f, page]);
  const { data: counts, reload: reloadCounts } = useLoad(() => hrApi.candidateCounts(), []);
  const { data: jobs } = useLoad(() => hrApi.jobs(), []);
  const [adding, setAdding] = useState(false);
  const refresh = () => { reload(); reloadCounts(); };
  const act = useCandidateActions(refresh, jobs || []);
  const openJobs = (jobs || []).filter(j => ['published', 'actively_hiring', 'applications_closed'].includes(j.status));
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const set = (k: keyof typeof f, v: string) => setF(p => ({ ...p, [k]: v }));

  const exportCsv = () => data && downloadCsv(`candidates-${tab}`, ['Code', 'Name', 'Job', 'Source', 'Stage', 'Contact', 'Interview', 'Next follow-up', 'Assigned HR'],
    data.rows.map(r => [r.candidate.code, r.candidate.name, r.jobTitle, SOURCE_LABEL[r.source], STAGE[r.stage].label, DISPOSITION[r.contact].label, INTERVIEW_STATUS[r.interviewStatus].label, r.nextFollowUpAt ? fmtDateTime(r.nextFollowUpAt) : '', r.candidate.assignedHr]));

  return (
    <HrPage title="Recruitment CRM" subtitle="Shortlisted and contacted candidates — one row per application" sample={sample} actions={<>
      <button className={ghostBtn} onClick={exportCsv} disabled={!data?.rows.length}>Export page</button>
      <button className={primaryBtn} onClick={() => setAdding(true)}><Plus className="w-4 h-4" />Add candidate</button>
    </>}>
      <Tabs value={tab} onChange={t => { const n = new URLSearchParams(sp); n.set('tab', t); setSp(n); }} tabs={TABS.map(t => ({ ...t, count: counts?.[t.key] }))} />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" /><input value={qIn} onChange={e => setQIn(e.target.value)} placeholder="Name, mobile, e-mail, code, college" className={`${fieldCls} !h-9 !rounded-full pl-9 !w-72`} /></div>
        <MiniSelect label="Job" value={f.jobId} onChange={v => set('jobId', v)}><option value="">All openings</option>{(jobs || []).map(j => <option key={j.id} value={j.id}>{j.title}</option>)}</MiniSelect>
        <MiniSelect label="Department" value={f.department} onChange={v => set('department', v)}><option value="">All departments</option>{DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</MiniSelect>
        <MiniSelect label="Source" value={f.source} onChange={v => set('source', v)}><option value="">All sources</option>{Object.entries(SOURCE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</MiniSelect>
        <MiniSelect label="Priority" value={f.priority} onChange={v => set('priority', v)}><option value="">Any priority</option>{['urgent', 'high', 'medium', 'low'].map(p => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</MiniSelect>
        <MiniSelect label="Interview status" value={f.interviewStatus} onChange={v => set('interviewStatus', v)}><option value="">Any interview status</option>{Object.entries(INTERVIEW_STATUS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}</MiniSelect>
        {Object.values(f).some(Boolean) && <button className="text-[12.5px] font-semibold text-[#00A86B]" onClick={() => setF({ jobId: '', department: '', source: '', priority: '', interviewStatus: '' })}>Clear filters</button>}
      </div>

      <div className={`${card} overflow-hidden`}>
        {error ? <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div> : loading && !data ? <TableSkeleton rows={8} /> : !data?.rows.length ? (
          <Empty title="No candidates match" hint={q || Object.values(f).some(Boolean) ? 'Try a different search or clear the filters.' : 'Add the candidates you shortlist or contact from the hiring platform.'} action={<button className={primaryBtn} onClick={() => setAdding(true)}>Add candidate</button>} />
        ) : (
          <>
            <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
              <table className="w-full min-w-[1220px]">
                <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['Candidate', 'Job & source', 'Stage', 'Contact', 'Interview', 'Decision & offer', 'Next follow-up', ''].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-[#EEF2F6]">{data.rows.map(r => <Row key={r.id} r={r} onAction={(k) => act.open(k, r)} />)}</tbody>
              </table>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5 border-t border-[#EEF2F6] text-[12.5px] text-[#64748B]">
              <span style={tnum}>{(data.page - 1) * data.limit + 1}–{Math.min(data.total, data.page * data.limit)} of {data.total}</span>
              <div className="flex items-center gap-1">
                <button aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center disabled:opacity-40"><ChevronLeft className="w-4 h-4" /></button>
                <span className="px-2" style={tnum}>{page} / {pages}</span>
                <button aria-label="Next page" disabled={page >= pages} onClick={() => setPage(p => p + 1)} className="w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center disabled:opacity-40"><ChevronRight className="w-4 h-4" /></button>
              </div>
            </div>
          </>
        )}
      </div>

      <QuickAddDrawer open={adding} jobs={openJobs} jobId={f.jobId || undefined} onClose={() => setAdding(false)} onSaved={(r, next) => { refresh(); if (next === 'close') setAdding(false); if (next === 'schedule') { setAdding(false); act.open('schedule', r); } act.toast('success', `${r.candidate.name} added`); }} />
      {act.modals}
    </HrPage>
  );
}

function Row({ r, onAction }: { r: CandidateRow; onAction: (k: Parameters<ReturnType<typeof useCandidateActions>['open']>[0]) => void }) {
  const nav = useNavigate();
  const c = r.candidate; const overdue = r.nextFollowUpAt && new Date(r.nextFollowUpAt) < new Date();
  const primary = actionsFor(r.stage).filter(a => a !== 'note');
  return (
    <tr className="hover:bg-[#FAFBFC]">
      <td className={tdCls}>
        <div className="flex items-start gap-2">
          <span className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0" title={`${c.priority} priority`} style={{ background: PRIORITY_DOT[c.priority] }} />
          <div className="min-w-0">
            <Link to={`/admin/hr/candidates/${c.id}`} className="font-semibold text-[#0F172A] hover:text-[#00A86B]">{c.name}</Link>
            <div className="text-[11.5px] text-[#94A3B8]">{c.code} · {c.phone}</div>
            {c.education.college && <div className="text-[11.5px] text-[#64748B] truncate max-w-[200px]">{c.education.college}</div>}
          </div>
        </div>
      </td>
      <td className={tdCls}><div className="text-[#0F172A]">{r.jobTitle}</div><div className="text-[11.5px] text-[#94A3B8]">{SOURCE_LABEL[r.source]} · added {ago(r.appliedAt)}</div></td>
      <td className={tdCls}><Chip meta={STAGE[r.stage]} /><div className="mt-1 text-[11px] text-[#94A3B8]">since {ago(r.stageSince)}</div>{r.hold && r.stage === 'on_hold' && <div className="text-[11px] text-[#C2410C]">Review {new Date(r.hold.reviewDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</div>}</td>
      <td className={tdCls}><Chip meta={DISPOSITION[r.contact]} /><div className="mt-1 flex items-center gap-2"><ContactActions phone={c.phone} compact />{r.lastContactedAt && <span className="text-[11px] text-[#94A3B8]">{ago(r.lastContactedAt)}</span>}</div></td>
      <td className={tdCls}><Chip meta={INTERVIEW_STATUS[r.interviewStatus]} />{r.currentRound && <div className="mt-1 text-[11.5px] text-[#64748B]">{r.currentRound}</div>}{r.nextInterviewAt && ['scheduled', 'awaiting_confirmation', 'confirmed'].includes(r.interviewStatus) && <div className="text-[11px] text-[#94A3B8]">{fmtDateTime(r.nextInterviewAt)}</div>}</td>
      <td className={tdCls}>{r.recommendation ? <Chip meta={RECOMMENDATION[r.recommendation]} /> : <span className="text-[12px] text-[#94A3B8]">No scorecard</span>}{r.rating != null && <span className="ml-1.5 text-[12px] font-semibold text-[#0F172A]" style={tnum}>{r.rating}/5</span>}{r.offerStatus !== 'not_initiated' && <div className="mt-1"><Chip meta={OFFER_STATUS[r.offerStatus]} /></div>}</td>
      <td className={tdCls}>{r.nextFollowUpAt ? <span className={overdue ? 'text-[#C2410C] font-semibold' : ''}>{fmtDateTime(r.nextFollowUpAt)}{overdue && <span className="block text-[11px]">Overdue</span>}</span> : <span className="text-[#94A3B8]">—</span>}</td>
      <td className={`${tdCls} text-right whitespace-nowrap`}>
        <ActionMenu items={[{ label: 'Open profile', onClick: () => nav(`/admin/hr/candidates/${c.id}`) }, ...primary.map(a => ({ label: ACTION_LABEL[a], onClick: () => onAction(a), danger: a === 'reject' })), { label: ACTION_LABEL.note, onClick: () => onAction('note') }]} />
      </td>
    </tr>
  );
}
