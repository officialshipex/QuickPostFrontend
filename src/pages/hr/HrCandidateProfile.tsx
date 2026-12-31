import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FileText, Pencil } from 'lucide-react';
import { hrApi } from './hrApi';
import type { CandidateRow } from './types';
import { DISPOSITION, INTERVIEW_STATUS, JOINING_STATUS, MODE_LABEL, OFFER_STATUS, RECOMMENDATION, SOURCE_LABEL, STAGE, actionsFor, ago, fmtDate, fmtDateTime, inr } from './rules';
import { Avatar, Chip, ContactActions, Empty, ErrorBox, HrPage, Skel, Tabs, card, ghostBtn, primaryBtn, tdCls, thCls, tnum, useLoad } from './ui';
import { ACTION_LABEL, CandidateEditDrawer, EvaluationDrawer, FU_LABEL, InterviewOutcomeModal, ScheduleDrawer, useCandidateActions } from './forms';
import { interviewActions } from './rules';
import type { Application, Interview } from './types';

/* Candidate 360 — everything about one person across all their applications. */

type T = 'overview' | 'applications' | 'interviews' | 'evaluations' | 'communication' | 'followups' | 'offer' | 'onboarding' | 'documents' | 'timeline';
const TABS: { key: T; label: string }[] = [
  { key: 'overview', label: 'Overview' }, { key: 'applications', label: 'Applications' }, { key: 'interviews', label: 'Interviews' }, { key: 'evaluations', label: 'Evaluations' },
  { key: 'communication', label: 'Communication' }, { key: 'followups', label: 'Follow-ups' }, { key: 'offer', label: 'Offer' }, { key: 'onboarding', label: 'Onboarding' },
  { key: 'documents', label: 'Documents' }, { key: 'timeline', label: 'Timeline' },
];

export function HrCandidateProfile() {
  const { id = '' } = useParams();
  const { data, sample, loading, error, reload } = useLoad(() => hrApi.candidate(id), [id]);
  const { data: ivs, reload: reloadIv } = useLoad(() => hrApi.interviews(), [id]);
  const { data: fus, reload: reloadFu } = useLoad(() => hrApi.followUps(), [id]);
  const { data: offers, reload: reloadOf } = useLoad(() => hrApi.offers(), [id]);
  const { data: obs } = useLoad(() => hrApi.onboarding(), [id]);
  const { data: calls } = useLoad(() => hrApi.calls(id), [id]);
  const { data: tl, reload: reloadTl } = useLoad(() => hrApi.timeline(id), [id]);
  const { data: jobs } = useLoad(() => hrApi.jobs(), []);
  const [tab, setTab] = useState<T>('overview');
  const [appIdx, setAppIdx] = useState(0);
  const [editing, setEditing] = useState(false);
  const [ivForm, setIvForm] = useState<{ kind: 'complete' | 'no_show' | 'cancel' | 'reschedule' | 'feedback'; iv: Interview } | null>(null);
  const refresh = () => { reload(); reloadIv(); reloadFu(); reloadOf(); reloadTl(); };
  const act = useCandidateActions(refresh, jobs || []);

  if (error) return <HrPage title="Candidate"><ErrorBox message={error} onRetry={reload} /></HrPage>;
  if (loading && !data) return <HrPage title="Candidate"><Skel className="h-40" /><Skel className="h-80" /></HrPage>;
  if (!data) return <HrPage title="Candidate"><div className={card}><Empty title="Candidate not found" hint="The record may have been merged or you may not have access." action={<Link to="/admin/hr/candidates" className={ghostBtn}>Back to CRM</Link>} /></div></HrPage>;

  const c = data.candidate; const apps = data.applications;
  const a = apps[Math.min(appIdx, apps.length - 1)];
  const row: CandidateRow | null = a ? { ...a, candidate: c } : null;
  const myIvs = (ivs || []).filter(i => i.candidateId === c.id);
  const myFus = (fus || []).filter(f => f.candidateId === c.id);
  const myOffers = (offers || []).filter(o => o.candidateId === c.id);
  const myOb = (obs || []).filter(o => o.candidateId === c.id);
  const actions = a ? actionsFor(a.stage) : [];
  const ivDone = (m?: string) => { setIvForm(null); if (m) act.toast('success', m); refresh(); };

  return (
    <HrPage title={c.name} subtitle={`${c.code} · added ${fmtDate(c.createdAt)} · owner ${c.assignedHr}`} sample={sample} actions={<>
      <Link to="/admin/hr/candidates" className={ghostBtn}><ArrowLeft className="w-4 h-4" />CRM</Link>
      <button className={ghostBtn} onClick={() => setEditing(true)}><Pencil className="w-4 h-4" />Edit profile</button>
    </>}>
      {/* header */}
      <div className={`${card} p-4`}>
        <div className="flex flex-wrap items-start gap-4">
          <Avatar name={c.name} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#475569]"><span style={tnum}>{c.phone}</span>{c.email && <span>· {c.email}</span>}{c.city && <span>· {c.city}{c.state ? `, ${c.state}` : ''}</span>}<ContactActions phone={c.phone} compact /></div>
            {apps.length > 1 && (
              <div className="mt-2 flex flex-wrap gap-1.5">{apps.map((x, i) => <button key={x.id} onClick={() => setAppIdx(i)} className={`h-7 px-3 rounded-full border text-[12px] font-semibold ${i === appIdx ? 'border-[#00A86B] bg-[#ECFDF5] text-[#047857]' : 'border-[#E2E8F0] text-[#475569]'}`}>{x.jobTitle}</button>)}</div>
            )}
            {a && <div className="mt-2 flex flex-wrap items-center gap-1.5"><span className="text-[12px] text-[#64748B] mr-1">{a.jobTitle} · {SOURCE_LABEL[a.source]}</span><Chip meta={STAGE[a.stage]} /><Chip meta={DISPOSITION[a.contact]} /><Chip meta={INTERVIEW_STATUS[a.interviewStatus]} />{a.offerStatus !== 'not_initiated' && <Chip meta={OFFER_STATUS[a.offerStatus]} />}{a.joiningStatus !== 'na' && <Chip meta={JOINING_STATUS[a.joiningStatus]} />}</div>}
          </div>
          {row && <div className="flex flex-wrap gap-1.5 justify-end max-w-[460px]">
            {actions.filter(x => x !== 'note').slice(0, 5).map((x, i) => <button key={x} className={i === 0 ? primaryBtn : ghostBtn} onClick={() => act.open(x, row)}>{ACTION_LABEL[x]}</button>)}
            <button className={ghostBtn} onClick={() => act.open('note', row)}>Add note</button>
          </div>}
        </div>
      </div>

      <Tabs value={tab} onChange={setTab} tabs={TABS.map(t => ({ ...t, count: t.key === 'applications' ? apps.length : t.key === 'interviews' ? myIvs.length : t.key === 'followups' ? myFus.filter(f => f.status === 'pending').length : undefined }))} />

      <div className={`${card} p-4`}>
        {tab === 'overview' && <Overview c={c} a={a} />}
        {tab === 'applications' && (
          <Table head={['Opening', 'Source', 'Applied', 'Stage', 'Interview', 'Decision']} rows={apps.map(x => [<span className="font-medium text-[#0F172A]">{x.jobTitle}</span>, SOURCE_LABEL[x.source], fmtDate(x.appliedAt), <Chip meta={STAGE[x.stage]} />, <Chip meta={INTERVIEW_STATUS[x.interviewStatus]} />, x.recommendation ? <Chip meta={RECOMMENDATION[x.recommendation]} /> : '—'])} empty="No applications" />
        )}
        {tab === 'interviews' && (!myIvs.length ? <Empty title="No interviews yet" action={row && actions.includes('schedule') ? <button className={primaryBtn} onClick={() => act.open('schedule', row)}>Schedule interview</button> : undefined} /> : (
          <div className="space-y-2">{myIvs.map(i => (
            <div key={i.id} className="rounded-xl border border-[#EEF2F6] p-3 flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1"><div className="text-[13px] font-semibold text-[#0F172A]">{i.round} <span className="font-normal text-[#94A3B8]">· {i.jobTitle}</span></div><div className="text-[12px] text-[#64748B]">{fmtDateTime(i.start)} · {i.durationMin} min · {MODE_LABEL[i.mode]} · {i.interviewer}</div>
                {i.history.length > 1 && <div className="text-[11px] text-[#94A3B8]">{i.history.length} status changes</div>}</div>
              <Chip meta={INTERVIEW_STATUS[i.status]} />
              <IvButtons iv={i} onPick={k => setIvForm({ kind: k, iv: i })} />
            </div>))}</div>))}
        {tab === 'evaluations' && (() => { const ev = myIvs.filter(i => i.evaluation); return !ev.length ? <Empty title="No scorecards yet" hint="Scorecards appear here once interview feedback is submitted." /> : (
          <div className="space-y-3">{ev.map(i => { const e = i.evaluation!; return (
            <div key={i.id} className="rounded-xl border border-[#EEF2F6] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><div className="text-[13px] font-semibold text-[#0F172A]">{i.round} · {e.submittedBy}</div><div className="flex items-center gap-2"><Chip meta={RECOMMENDATION[e.recommendation]} /><span className="text-[15px] font-semibold text-[#0F172A]" style={tnum}>{e.score ?? '—'}/5</span></div></div>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">{Object.entries(e.ratings).map(([k, v]) => <div key={k} className="flex justify-between text-[12.5px]"><span className="text-[#64748B]">{k}</span><span className="font-semibold text-[#0F172A]" style={tnum}>{v ?? 'N/A'}</span></div>)}</div>
              {(e.strengths || e.improvements) && <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px]"><div><div className="text-[#64748B]">Strengths</div><div className="text-[#0F172A]">{e.strengths || '—'}</div></div><div><div className="text-[#64748B]">Improvements</div><div className="text-[#0F172A]">{e.improvements || '—'}</div></div></div>}
              <div className="mt-1 text-[11px] text-[#94A3B8]">{e.assessed} of {e.total} competencies assessed · submitted {fmtDateTime(e.submittedAt)}</div>
            </div>); })}</div>); })()}
        {tab === 'communication' && <Table head={['When', 'Channel', 'Outcome', 'Duration', 'By']} rows={(calls || []).map(x => [fmtDateTime(x.at), x.channel === 'whatsapp' ? 'WhatsApp' : x.channel === 'email' ? 'E-mail' : 'Call', x.outcome, x.durationSec == null ? <span className="text-[#94A3B8]">Not recorded</span> : `${Math.floor(x.durationSec / 60)}m ${x.durationSec % 60}s`, x.by])} empty="No calls or messages logged" />}
        {tab === 'followups' && <Table head={['Due', 'Type', 'Channel', 'Remarks', 'Status']} rows={myFus.map(f => [<span className={f.status === 'pending' && new Date(f.dueAt) < new Date() ? 'text-[#C2410C] font-semibold' : ''}>{fmtDateTime(f.dueAt)}</span>, FU_LABEL[f.type], f.channel, f.remarks, f.status === 'completed' ? <span className="text-[#047857]">Done · {f.outcome}</span> : f.source === 'auto' ? 'Pending (auto)' : 'Pending'])} empty="No follow-ups" />}
        {tab === 'offer' && <Table head={['Offer', 'Designation', 'Pay', 'Joining', 'Valid till', 'Version', 'Status']} rows={myOffers.map(o => [o.offerNo, o.designation, `${inr(o.fixedPay)} / mo`, fmtDate(o.joiningDate), fmtDate(o.validTill), `v${o.version}`, <Chip meta={OFFER_STATUS[o.status]} />])} empty="No offer initiated" />}
        {tab === 'onboarding' && (!myOb.length ? <Empty title="Not in onboarding" hint="Onboarding starts once the candidate accepts an offer." /> : myOb.map(o => (
          <div key={o.id} className="space-y-2"><div className="flex items-center gap-2"><Chip meta={JOINING_STATUS[o.status]} /><span className="text-[12.5px] text-[#64748B]">Joining {fmtDate(o.joiningDate)} · {o.designation}{o.employeeId ? ` · Employee ${o.employeeId}` : ''}</span></div>
            <div className="text-[12.5px] text-[#475569]">Checklist {Object.values(o.checklist).filter(Boolean).length}/{Object.keys(o.checklist).length} complete · <Link to="/admin/hr/onboarding" className="text-[#00A86B] font-semibold">Open onboarding</Link></div></div>)))}
        {tab === 'documents' && (
          <div className="space-y-2">
            {c.links.resumeName ? <div className="flex items-center gap-2 rounded-xl border border-[#EEF2F6] px-3 py-2.5 text-[12.5px]"><FileText className="w-4 h-4 text-[#64748B]" /><span className="flex-1 text-[#0F172A]">{c.links.resumeName}</span><span className="text-[11px] text-[#94A3B8]">Secure download available once file storage is connected</span></div> : <Empty title="No documents uploaded" hint="Upload a resume from Edit profile." />}
            {(['linkedin', 'portfolio', 'github'] as const).filter(k => c.links[k]).map(k => <a key={k} href={c.links[k]} target="_blank" rel="noreferrer" className="block text-[12.5px] text-[#00A86B] font-semibold capitalize">{k} ↗</a>)}
          </div>)}
        {tab === 'timeline' && (!tl?.length ? <Empty title="No activity yet" /> : (
          <ol className="relative ml-2 border-l border-[#E2E8F0]">{tl.map(e => (
            <li key={e.id} className="pl-4 pb-4 relative"><span className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full bg-white border-2 border-[#00A86B]" />
              <div className="text-[12.5px] text-[#0F172A]"><span className="font-semibold">{e.action}</span>{e.from && e.to && <span className="text-[#64748B]"> · {e.from.replace(/_/g, ' ')} → {e.to.replace(/_/g, ' ')}</span>}</div>
              {e.remarks && <div className="text-[12px] text-[#475569]">“{e.remarks}”</div>}
              <div className="text-[11px] text-[#94A3B8]">{fmtDateTime(e.at)} · {e.by} · {ago(e.at)}</div></li>))}</ol>))}
      </div>

      <CandidateEditDrawer open={editing} candidate={c} onClose={() => setEditing(false)} onSaved={m => { setEditing(false); if (m) act.toast('success', m); refresh(); }} />
      {ivForm && ['complete', 'no_show', 'cancel'].includes(ivForm.kind) && <InterviewOutcomeModal kind={ivForm.kind as 'complete'} iv={ivForm.iv} onClose={() => setIvForm(null)} onDone={ivDone} onFeedback={iv => setTimeout(() => setIvForm({ kind: 'feedback', iv }), 50)} />}
      {ivForm?.kind === 'feedback' && <EvaluationDrawer iv={ivForm.iv} onClose={() => setIvForm(null)} onDone={ivDone} />}
      {ivForm?.kind === 'reschedule' && row && <ScheduleDrawer open row={apps.find(x => x.id === ivForm.iv.applicationId) ? { ...apps.find(x => x.id === ivForm.iv.applicationId)!, candidate: c } : row} rescheduleOf={ivForm.iv} onClose={() => setIvForm(null)} onDone={ivDone} />}
      {act.modals}
    </HrPage>
  );
}

export function IvButtons({ iv, onPick, onAction }: { iv: Interview; onPick: (k: 'complete' | 'no_show' | 'cancel' | 'reschedule' | 'feedback') => void; onAction?: (a: 'confirm' | 'start' | 'end' | 'remind') => void }) {
  const acts = interviewActions(iv.status, !!iv.link);
  const btn = 'h-8 px-3 rounded-full border border-[#E2E8F0] text-[12px] font-semibold text-[#475569] hover:border-[#00A86B]/40 hover:text-[#00A86B]';
  return (
    <div className="flex flex-wrap gap-1.5">
      {acts.includes('join') && iv.link && <a href={iv.link} target="_blank" rel="noreferrer" className={`${btn} inline-flex items-center`}>Join</a>}
      {onAction && acts.includes('confirm') && <button className={btn} onClick={() => onAction('confirm')}>Confirm</button>}
      {onAction && acts.includes('remind') && <button className={btn} onClick={() => onAction('remind')}>Remind</button>}
      {onAction && acts.includes('start') && <button className={btn} onClick={() => onAction('start')}>Start</button>}
      {onAction && acts.includes('end') && <button className={btn} onClick={() => onAction('end')}>End</button>}
      {acts.includes('complete') && <button className={btn} onClick={() => onPick('complete')}>Completed</button>}
      {acts.includes('feedback') && <button className={`${btn} !border-[#00A86B] !text-[#047857]`} onClick={() => onPick('feedback')}>{iv.evaluation ? 'Edit scorecard' : 'Submit feedback'}</button>}
      {acts.includes('no_show') && <button className={btn} onClick={() => onPick('no_show')}>No show</button>}
      {acts.includes('reschedule') && <button className={btn} onClick={() => onPick('reschedule')}>Reschedule</button>}
      {acts.includes('cancel') && <button className={btn} onClick={() => onPick('cancel')}>Cancel</button>}
    </div>
  );
}

function Overview({ c, a }: { c: CandidateRow['candidate']; a?: Application }) {
  const G = ({ title, items }: { title: string; items: [string, React.ReactNode][] }) => (
    <div><h4 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#94A3B8] mb-1.5">{title}</h4>
      <div className="divide-y divide-[#F1F5F9]">{items.map(([l, v]) => <div key={l} className="flex justify-between gap-3 py-1.5 text-[12.5px]"><span className="text-[#64748B]">{l}</span><span className="text-right text-[#0F172A] font-medium">{v || '—'}</span></div>)}</div></div>
  );
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <G title="Education" items={[['College', c.education.college], ['Degree', c.education.degree], ['Branch', c.education.branch], ['Graduation year', c.education.gradYear], ['Current year', c.education.currentYear]]} />
      <G title="Professional" items={[['Experience', c.professional.experience], ['Previous company', c.professional.prevCompany], ['Skills', c.professional.skills], ['Expected pay', c.professional.expectedComp], ['Notice period', c.professional.noticePeriod], ['Earliest joining', c.professional.earliestJoining]]} />
      <G title="Current application" items={[['Opening', a?.jobTitle], ['Stage', a ? STAGE[a.stage].label : ''], ['Last contacted', a?.lastContactedAt ? fmtDateTime(a.lastContactedAt) : ''], ['Next follow-up', a?.nextFollowUpAt ? fmtDateTime(a.nextFollowUpAt) : ''], ['Hold review', a?.hold ? `${fmtDate(a.hold.reviewDate)} · ${a.hold.reason}` : ''], ['Rejection', a?.rejection ? `${a.rejection.reason}${a.rejection.futureEligible ? ' (eligible later)' : ''}` : ''], ['Priority', c.priority]]} />
      {(c.remarks || c.internalNotes) && <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-4 text-[12.5px]"><div><div className="text-[#64748B]">Remarks</div><div className="text-[#0F172A]">{c.remarks || '—'}</div></div><div><div className="text-[#64748B]">Internal notes</div><div className="text-[#0F172A]">{c.internalNotes || '—'}</div></div></div>}
    </div>
  );
}

function Table({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (!rows.length) return <Empty title={empty} />;
  return (
    <div className="overflow-x-auto -mx-4"><table className="w-full min-w-[640px]"><thead className="bg-[#F8FAFC] border-y border-[#EEF2F6]"><tr>{head.map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-[#EEF2F6]">{rows.map((r, i) => <tr key={i}>{r.map((cell, j) => <td key={j} className={tdCls}>{cell}</td>)}</tr>)}</tbody></table></div>
  );
}
