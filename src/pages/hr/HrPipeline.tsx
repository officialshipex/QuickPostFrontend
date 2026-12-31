import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { hrApi, errMsg } from './hrApi';
import type { FollowUp, Offer, Onboarding } from './types';
import { JOINING_STATUS, OFFER_STATUS, fmtDate, fmtDateTime, inr } from './rules';
import { Chip, Empty, ErrorBox, Field, HrPage, Modal, Spinner, StatCard, TableSkeleton, Tabs, card, fieldCls, ghostBtn, primaryBtn, tdCls, thCls, tnum, useHrAccess, useLoad, istInput } from './ui';
import { FU_LABEL, OfferDrawer, OnboardingDrawer } from './forms';
import { useToast } from '../../hooks/useToast';
import { Toast } from '../../components/ui/Toast';

const sod = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const eod = () => { const d = new Date(); d.setHours(23, 59, 59, 999); return d; };
const PRI: Record<string, string> = { urgent: 'text-[#B91C1C]', high: 'text-[#C2410C]', medium: 'text-[#B45309]', low: 'text-[#64748B]' };

/* =====================================================================
   Follow-ups
   ===================================================================== */
type FTab = 'today' | 'upcoming' | 'overdue' | 'completed';
const F_FILTER: Record<FTab, (f: FollowUp) => boolean> = {
  today: f => f.status === 'pending' && new Date(f.dueAt) >= sod() && new Date(f.dueAt) <= eod(), upcoming: f => f.status === 'pending' && new Date(f.dueAt) > eod(),
  overdue: f => f.status === 'pending' && new Date(f.dueAt) < sod(), completed: f => f.status === 'completed',
};
export function HrFollowUps() {
  const [sp, setSp] = useSearchParams(); const tab = (sp.get('tab') as FTab) || 'today';
  const { data, sample, loading, error, reload } = useLoad(() => hrApi.followUps(), []);
  const [doing, setDoing] = useState<FollowUp | null>(null);
  const { toast, showToast, closeToast } = useToast();
  const all = data || [];
  const counts = useMemo(() => Object.fromEntries((Object.keys(F_FILTER) as FTab[]).map(k => [k, all.filter(F_FILTER[k]).length])), [all]);
  const rows = all.filter(F_FILTER[tab]).sort((a, b) => (tab === 'completed' ? (b.completedAt || '').localeCompare(a.completedAt || '') : a.dueAt.localeCompare(b.dueAt)));
  return (
    <HrPage title="Follow-ups" subtitle="Automatic and manual follow-ups — one per event, never duplicated" sample={sample}>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Due today" value={counts.today} onClick={() => setSp({ tab: 'today' })} active={tab === 'today'} />
        <StatCard label="Overdue" value={counts.overdue} accent="#EF4444" onClick={() => setSp({ tab: 'overdue' })} active={tab === 'overdue'} />
        <StatCard label="Upcoming" value={counts.upcoming} accent="#0EA5A4" onClick={() => setSp({ tab: 'upcoming' })} active={tab === 'upcoming'} />
        <StatCard label="Completed" value={counts.completed} accent="#94A3B8" onClick={() => setSp({ tab: 'completed' })} active={tab === 'completed'} />
      </div>
      <Tabs<FTab> value={tab} onChange={t => setSp({ tab: t })} tabs={[{ key: 'today', label: 'Today', count: counts.today }, { key: 'upcoming', label: 'Upcoming', count: counts.upcoming }, { key: 'overdue', label: 'Overdue', count: counts.overdue }, { key: 'completed', label: 'Completed', count: counts.completed }]} />
      <div className={`${card} overflow-hidden`}>
        {error ? <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div> : loading ? <TableSkeleton /> : !rows.length ? <Empty title={tab === 'overdue' ? 'Nothing overdue' : 'No follow-ups here'} hint="Follow-ups are created from candidate actions, interviews and offers." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[980px]">
            <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['Due', 'Candidate', 'Type', 'Channel', 'Priority', 'Remarks', tab === 'completed' ? 'Outcome' : 'Source', ''].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#EEF2F6]">{rows.map(f => (
              <tr key={f.id} className="hover:bg-[#FAFBFC]">
                <td className={tdCls}><span className={tab === 'overdue' ? 'text-[#C2410C] font-semibold' : 'text-[#0F172A]'} style={tnum}>{fmtDateTime(f.dueAt)}</span></td>
                <td className={tdCls}><Link to={`/admin/hr/candidates/${f.candidateId}`} className="font-medium text-[#0F172A] hover:text-[#00A86B]">{f.candidateName}</Link><div className="text-[11.5px] text-[#94A3B8]">{f.jobTitle}</div></td>
                <td className={tdCls}>{FU_LABEL[f.type]}</td>
                <td className={`${tdCls} capitalize`}>{f.channel === 'whatsapp' ? 'WhatsApp' : f.channel}</td>
                <td className={`${tdCls} capitalize font-semibold ${PRI[f.priority]}`}>{f.priority}</td>
                <td className={`${tdCls} max-w-[260px]`}>{f.remarks}</td>
                <td className={tdCls}>{tab === 'completed' ? <span>{f.outcome}<span className="block text-[11px] text-[#94A3B8]">{f.completedAt && fmtDateTime(f.completedAt)}</span></span> : <span className={`text-[12px] ${f.source === 'auto' ? 'text-[#0F766E]' : 'text-[#64748B]'}`}>{f.source === 'auto' ? 'Automatic' : 'Manual'}</span>}</td>
                <td className={`${tdCls} text-right`}>{f.status === 'pending' && <button className={ghostBtn} onClick={() => setDoing(f)}>Complete</button>}</td>
              </tr>))}</tbody></table></div>)}
      </div>
      <CompleteFollowUp f={doing} onClose={() => setDoing(null)} onDone={m => { setDoing(null); showToast('success', m); reload(); }} />
      <Toast toast={toast} onClose={closeToast} />
    </HrPage>
  );
}
function CompleteFollowUp({ f, onClose, onDone }: { f: FollowUp | null; onClose: () => void; onDone: (m: string) => void }) {
  const [outcome, setOutcome] = useState(''); const [next, setNext] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { setOutcome(''); setNext(''); setErr(''); }, [f?.id]);
  if (!f) return null;
  const submit = async () => { if (busy) return; if (!outcome.trim()) return setErr('Record the outcome'); if (next && new Date(next) < new Date()) return setErr('Next follow-up is in the past'); setBusy(true); try { await hrApi.completeFollowUp(f.id, outcome.trim(), next ? new Date(next).toISOString() : undefined); onDone(next ? 'Done — next follow-up scheduled' : 'Follow-up completed'); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } };
  return (
    <Modal open onClose={onClose} title={`Complete follow-up · ${f.candidateName}`} footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy} onClick={submit}>{busy && <Spinner />}Save</button></>}>
      <div className="space-y-3">
        <div className="text-[12.5px] text-[#64748B]">{FU_LABEL[f.type]} · {f.remarks}</div>
        <Field label="Outcome" required error={err}><input autoFocus className={fieldCls} value={outcome} onChange={e => setOutcome(e.target.value)} placeholder="e.g. Connected — confirmed for Monday" /></Field>
        <Field label="Schedule the next follow-up (optional)"><input type="datetime-local" min={istInput(new Date())} className={fieldCls} value={next} onChange={e => setNext(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

/* =====================================================================
   Offers — draft → approval → release → response
   ===================================================================== */
type OTab = 'draft' | 'pending_approval' | 'approved' | 'released' | 'accepted' | 'declined' | 'expired';
const O_FILTER: Record<OTab, (o: Offer) => boolean> = {
  draft: o => o.status === 'draft', pending_approval: o => o.status === 'pending_approval', approved: o => o.status === 'approved', released: o => ['released', 'awaiting_response', 'negotiation'].includes(o.status),
  accepted: o => o.status === 'accepted', declined: o => o.status === 'declined', expired: o => ['expired', 'withdrawn'].includes(o.status),
};
type OAct = Parameters<typeof hrApi.offerAction>[1];
export function HrOffers() {
  const [sp, setSp] = useSearchParams(); const tab = (sp.get('tab') as OTab) || 'draft';
  const { owner } = useHrAccess();
  const { data, sample, loading, error, reload } = useLoad(() => hrApi.offers(), []);
  const { data: jobs } = useLoad(() => hrApi.jobs(), []);
  const [edit, setEdit] = useState<Offer | null>(null);
  const [ask, setAsk] = useState<{ o: Offer; a: OAct } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const { toast, showToast, closeToast } = useToast();
  const all = data || [];
  const counts = useMemo(() => Object.fromEntries((Object.keys(O_FILTER) as OTab[]).map(k => [k, all.filter(O_FILTER[k]).length])), [all]);
  const rows = all.filter(O_FILTER[tab]);
  const actsFor = (o: Offer): [OAct, string][] => {
    switch (o.status) {
      case 'draft': return [['submit', 'Submit for approval'], ['withdraw', 'Withdraw']];
      case 'pending_approval': return owner ? [['approve', 'Approve'], ['reject', 'Send back']] : [['withdraw', 'Withdraw']];
      case 'approved': return [['release', 'Release to candidate'], ['withdraw', 'Withdraw']];
      case 'released': case 'awaiting_response': return [['accepted', 'Accepted'], ['declined', 'Declined'], ['negotiation', 'Negotiation'], ['expire', 'Mark expired']];
      case 'negotiation': return [['accepted', 'Accepted'], ['declined', 'Declined'], ['withdraw', 'Withdraw']];
      default: return [];
    }
  };
  return (
    <HrPage title="Offer Management" subtitle="Every offer is approved before it is released. Candidate responses are recorded by HR." sample={sample} actions={<Link to="/admin/hr/candidates?tab=selected" className={primaryBtn}>Create offer from selected</Link>}>
      <Tabs<OTab> value={tab} onChange={t => setSp({ tab: t })} tabs={[{ key: 'draft', label: 'Drafts', count: counts.draft }, { key: 'pending_approval', label: 'Pending approval', count: counts.pending_approval }, { key: 'approved', label: 'Approved', count: counts.approved }, { key: 'released', label: 'Released', count: counts.released }, { key: 'accepted', label: 'Accepted', count: counts.accepted }, { key: 'declined', label: 'Declined', count: counts.declined }, { key: 'expired', label: 'Expired / withdrawn', count: counts.expired }]} />
      {tab === 'pending_approval' && !owner && rows.length > 0 && <div className="rounded-xl bg-[#FFFBEB] text-[#92400E] text-[12.5px] px-3 py-2.5">These offers are waiting for an administrator to approve them. HR can't approve their own offers.</div>}
      <div className={`${card} overflow-hidden`}>
        {error ? <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div> : loading ? <TableSkeleton /> : !rows.length ? <Empty title="No offers here" hint="Offers are created for selected candidates from the CRM." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[1080px]">
            <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['Offer', 'Candidate', 'Designation', 'Compensation', 'Joining', 'Valid till', 'Status', ''].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#EEF2F6]">{rows.map(o => { const expiring = ['released', 'awaiting_response'].includes(o.status) && new Date(o.validTill) < new Date(Date.now() + 2 * 86400000); return (<Fragment key={o.id}>
              <tr className="hover:bg-[#FAFBFC]">
                <td className={tdCls}><button className="font-semibold text-[#0F172A] hover:text-[#00A86B]" onClick={() => setOpen(open === o.id ? null : o.id)}>{o.offerNo}</button><div className="text-[11.5px] text-[#94A3B8]">v{o.version} · {o.template}</div></td>
                <td className={tdCls}><Link to={`/admin/hr/candidates/${o.candidateId}`} className="font-medium text-[#0F172A] hover:text-[#00A86B]">{o.candidateName}</Link><div className="text-[11.5px] text-[#94A3B8]">{o.jobTitle}</div></td>
                <td className={tdCls}>{o.designation}<div className="text-[11.5px] text-[#94A3B8]">{o.department}</div></td>
                <td className={tdCls} style={tnum}>{inr(o.fixedPay)} / mo{o.incentive && <div className="text-[11.5px] text-[#94A3B8]">+ {o.incentive}</div>}</td>
                <td className={tdCls}>{fmtDate(o.joiningDate)}</td>
                <td className={tdCls}><span className={expiring ? 'text-[#C2410C] font-semibold' : ''}>{fmtDate(o.validTill)}</span></td>
                <td className={tdCls}><Chip meta={OFFER_STATUS[o.status]} /></td>
                <td className={`${tdCls} text-right whitespace-nowrap`}><div className="inline-flex flex-wrap justify-end gap-1.5">
                  {['draft', 'negotiation'].includes(o.status) && <button className={ghostBtn} onClick={() => setEdit(o)}>Edit</button>}
                  {actsFor(o).map(([a, l], i) => <button key={a} className={i === 0 ? primaryBtn : ghostBtn} onClick={() => setAsk({ o, a })}>{l}</button>)}
                </div></td>
              </tr>
              {open === o.id && <tr><td colSpan={8} className="bg-[#FAFBFC] px-4 py-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[12.5px]">
                  <div><div className="text-[#64748B]">Terms</div><div className="text-[#0F172A]">{o.hours} · {o.workMode.replace('_', ' ')} · probation {o.probation || '—'} · reports to {o.manager || '—'}</div>{o.terms && <div className="mt-1 text-[#475569]">{o.terms}</div>}</div>
                  <div className="md:col-span-2"><div className="text-[#64748B] mb-1">History</div><ol className="space-y-1">{[...o.history].reverse().map((h, k) => <li key={k} className="text-[#0F172A]"><span className="capitalize font-medium">{h.action.replace(/_/g, ' ')}</span>{h.note && <span className="text-[#475569]"> — “{h.note}”</span>}<span className="text-[#94A3B8]"> · {fmtDateTime(h.at)} · {h.by}</span></li>)}</ol></div>
                </div></td></tr>}
            </Fragment>); })}</tbody></table></div>)}
      </div>
      {edit && <OfferDrawer row={null} offer={edit} jobs={jobs || []} onClose={() => setEdit(null)} onDone={m => { setEdit(null); if (m) showToast('success', m); reload(); }} />}
      <OfferActionModal v={ask} onClose={() => setAsk(null)} onDone={m => { setAsk(null); showToast('success', m); reload(); }} />
      <Toast toast={toast} onClose={closeToast} />
    </HrPage>
  );
}
function OfferActionModal({ v, onClose, onDone }: { v: { o: Offer; a: OAct } | null; onClose: () => void; onDone: (m: string) => void }) {
  const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { setNote(''); setErr(''); }, [v]);
  if (!v) return null;
  const needs = ['reject', 'declined', 'negotiation', 'withdraw'].includes(v.a);
  const L: Record<OAct, string> = { submit: 'Submit for approval', approve: 'Approve offer', reject: 'Send back to HR', release: 'Release offer', accepted: 'Record acceptance', declined: 'Record decline', negotiation: 'Record negotiation request', withdraw: 'Withdraw offer', expire: 'Mark offer expired' };
  const submit = async () => { if (busy) return; if (needs && !note.trim()) return setErr('A note is required'); setBusy(true); try { await hrApi.offerAction(v.o.id, v.a, note || undefined); onDone(`${L[v.a]} — done`); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } };
  return (
    <Modal open onClose={onClose} title={`${L[v.a]} · ${v.o.offerNo}`} footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy} onClick={submit}>{busy && <Spinner />}Confirm</button></>}>
      <div className="space-y-3">
        <div className="text-[12.5px] text-[#64748B]">{v.o.candidateName} · {v.o.designation} · {inr(v.o.fixedPay)} / month · joining {fmtDate(v.o.joiningDate)}</div>
        {v.a === 'release' && <div className="rounded-xl bg-[#F8FAFC] px-3 py-2.5 text-[12.5px] text-[#475569]">The offer letter is sent once the e-mail integration is connected. Until then, release it manually and record it here.</div>}
        {v.a === 'accepted' && <div className="rounded-xl bg-[#ECFDF5] px-3 py-2.5 text-[12.5px] text-[#047857]">An onboarding record is created automatically.</div>}
        <Field label={needs ? 'Note *' : 'Note'} error={err}><textarea className={`${fieldCls} !h-auto py-2.5 min-h-[76px]`} value={note} onChange={e => setNote(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

/* =====================================================================
   Onboarding
   ===================================================================== */
type BTab = 'upcoming' | 'docs' | 'joined' | 'dropouts';
const B_FILTER: Record<BTab, (o: Onboarding) => boolean> = {
  upcoming: o => ['pending', 'confirmed', 'rescheduled'].includes(o.status), docs: o => o.status !== 'joined' && o.status !== 'dropped' && o.status !== 'no_show' && (o.status === 'docs_pending' || !o.checklist.docs || !o.checklist.verify),
  joined: o => o.status === 'joined', dropouts: o => o.status === 'dropped' || o.status === 'no_show',
};
export function HrOnboarding() {
  const [sp, setSp] = useSearchParams(); const tab = (sp.get('tab') as BTab) || 'upcoming';
  const { data, sample, loading, error, reload } = useLoad(() => hrApi.onboarding(), []);
  const [edit, setEdit] = useState<Onboarding | null>(null);
  const { toast, showToast, closeToast } = useToast();
  const all = data || [];
  const counts = useMemo(() => Object.fromEntries((Object.keys(B_FILTER) as BTab[]).map(k => [k, all.filter(B_FILTER[k]).length])), [all]);
  const rows = all.filter(B_FILTER[tab]).sort((a, b) => a.joiningDate.localeCompare(b.joiningDate));
  return (
    <HrPage title="Onboarding" subtitle="From accepted offer to a retained employee" sample={sample}>
      <Tabs<BTab> value={tab} onChange={t => setSp({ tab: t })} tabs={[{ key: 'upcoming', label: 'Upcoming joining', count: counts.upcoming }, { key: 'docs', label: 'Documentation pending', count: counts.docs }, { key: 'joined', label: 'Joined', count: counts.joined }, { key: 'dropouts', label: 'Dropouts', count: counts.dropouts }]} />
      <div className={`${card} overflow-hidden`}>
        {error ? <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div> : loading ? <TableSkeleton /> : !rows.length ? <Empty title="Nothing here" hint="Candidates appear once they accept an offer." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[1000px]">
            <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['Candidate', 'Role', 'Joining date', 'Checklist', tab === 'joined' ? 'Post-joining' : 'Recruiter', 'Status', ''].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#EEF2F6]">{rows.map(o => { const done = Object.values(o.checklist).filter(Boolean).length, total = Object.keys(o.checklist).length; const pj = o.postJoin.filter(p => p.done).length; const soon = o.status !== 'joined' && new Date(o.joiningDate) < new Date(Date.now() + 3 * 86400000); return (
              <tr key={o.id} className="hover:bg-[#FAFBFC]">
                <td className={tdCls}><Link to={`/admin/hr/candidates/${o.candidateId}`} className="font-medium text-[#0F172A] hover:text-[#00A86B]">{o.candidateName}</Link>{o.employeeId && <div className="text-[11.5px] text-[#94A3B8]">Employee {o.employeeId}</div>}</td>
                <td className={tdCls}>{o.designation}<div className="text-[11.5px] text-[#94A3B8]">{o.department} · TL {o.teamLeader || '—'}</div></td>
                <td className={tdCls}><span className={soon ? 'text-[#C2410C] font-semibold' : ''}>{fmtDate(o.joiningDate)}</span></td>
                <td className={tdCls}><div className="text-[12.5px]" style={tnum}>{done}/{total}</div><div className="mt-1 w-24 h-1.5 rounded-full bg-[#EEF2F6] overflow-hidden"><div className="h-full bg-[#00A86B]" style={{ width: `${(done / total) * 100}%` }} /></div></td>
                <td className={tdCls}>{tab === 'joined' ? (o.postJoin.length ? <span style={tnum}>{pj}/{o.postJoin.length} check-ins</span> : '—') : o.recruiter}{tab === 'dropouts' && o.dropReason && <div className="text-[11.5px] text-[#B91C1C]">{o.dropReason}</div>}</td>
                <td className={tdCls}><Chip meta={JOINING_STATUS[o.status]} /></td>
                <td className={`${tdCls} text-right`}><button className={ghostBtn} onClick={() => setEdit(o)}>Manage</button></td>
              </tr>); })}</tbody></table></div>)}
      </div>
      <OnboardingDrawer ob={edit} onClose={() => setEdit(null)} onDone={m => { setEdit(null); if (m) showToast('success', m); reload(); }} />
      <Toast toast={toast} onClose={closeToast} />
    </HrPage>
  );
}
