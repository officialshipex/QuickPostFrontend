import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { hrApi, errMsg } from './hrApi';
import type { LeaveRequest } from './types';
import { DEPARTMENTS, SOURCE_LABEL, fmtDate } from './rules';
import { Avatar, Empty, ErrorBox, Field, HrPage, MiniSelect, Modal, Spinner, StatCard, TableSkeleton, Tabs, card, downloadCsv, fieldCls, ghostBtn, primaryBtn, tdCls, thCls, tnum, useLoad, todayYmd } from './ui';
import { useToast } from '../../hooks/useToast';
import { Toast } from '../../components/ui/Toast';

const EMP_STATUS: Record<string, string> = { active: 'bg-[#ECFDF5] text-[#047857]', probation: 'bg-[#FFFBEB] text-[#B45309]', notice: 'bg-[#FFF7ED] text-[#C2410C]', exited: 'bg-[#F1F5F9] text-[#475569]' };
const Pill = ({ cls, children }: { cls: string; children: React.ReactNode }) => <span className={`inline-flex items-center h-6 px-2 rounded-md text-[11.5px] font-semibold capitalize ${cls}`}>{children}</span>;

/* =====================================================================
   Employee management — directory, departments, team leaders
   ===================================================================== */
type ETab = 'directory' | 'departments' | 'leaders';
export function HrEmployees() {
  const [sp, setSp] = useSearchParams(); const tab = (sp.get('tab') as ETab) || 'directory';
  const { data, sample, loading, error, reload } = useLoad(() => hrApi.employees(), []);
  const [q, setQ] = useState(''); const [dept, setDept] = useState(''); const [st, setSt] = useState('');
  const all = data || [];
  const rows = all.filter(e => (!dept || e.department === dept) && (!st || e.status === st) && (!q || `${e.name} ${e.empId} ${e.email} ${e.designation}`.toLowerCase().includes(q.toLowerCase())));
  const depts = useMemo(() => DEPARTMENTS.map(d => { const E = all.filter(e => e.department === d && e.status !== 'exited'); return { d, total: E.length, probation: E.filter(e => e.status === 'probation').length, leaders: [...new Set(E.map(e => e.teamLeader).filter(Boolean))] }; }).filter(x => x.total), [all]);
  const leaders = useMemo(() => { const m = new Map<string, typeof all>(); all.filter(e => e.status !== 'exited').forEach(e => { if (!e.teamLeader) return; m.set(e.teamLeader, [...(m.get(e.teamLeader) || []), e]); }); return [...m.entries()].sort((a, b) => b[1].length - a[1].length); }, [all]);
  return (
    <HrPage title="Employee Management" subtitle="Read-only view of Quickpost employees. Account access is managed from Employees & Roles." sample={sample} actions={tab === 'directory' && <button className={ghostBtn} disabled={!rows.length} onClick={() => downloadCsv('employees', ['Employee ID', 'Name', 'Designation', 'Department', 'Team leader', 'Joined', 'Status', 'Recruited by'], rows.map(e => [e.empId, e.name, e.designation, e.department, e.teamLeader, e.joinedAt.slice(0, 10), e.status, e.recruitedBy || '']))}>Export CSV</button>}>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Active employees" value={all.filter(e => e.status === 'active').length} />
        <StatCard label="On probation" value={all.filter(e => e.status === 'probation').length} accent="#F59E0B" />
        <StatCard label="Serving notice" value={all.filter(e => e.status === 'notice').length} accent="#F97316" />
        <StatCard label="Hired through HR" value={all.filter(e => e.recruitedBy).length} accent="#0EA5A4" sub="Linked to a candidate record" />
      </div>
      <Tabs<ETab> value={tab} onChange={t => setSp({ tab: t })} tabs={[{ key: 'directory', label: 'Directory', count: all.length }, { key: 'departments', label: 'Departments', count: depts.length }, { key: 'leaders', label: 'Team leaders', count: leaders.length }]} />
      {tab === 'directory' && <div className="flex flex-wrap gap-2">
        <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Name, ID, e-mail" className={`${fieldCls} !h-9 !rounded-full pl-9 !w-60`} /></div>
        <MiniSelect label="Department" value={dept} onChange={setDept}><option value="">All departments</option>{DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</MiniSelect>
        <MiniSelect label="Status" value={st} onChange={setSt}><option value="">Any status</option>{Object.keys(EMP_STATUS).map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}</MiniSelect>
      </div>}
      <div className={`${card} overflow-hidden`}>
        {error ? <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div> : loading ? <TableSkeleton /> : tab === 'directory' ? (!rows.length ? <Empty title="No employees match" /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[920px]">
            <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['Employee', 'Designation', 'Team leader', 'Contact', 'Joined', 'Source', 'Status'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#EEF2F6]">{rows.map(e => (
              <tr key={e.id} className="hover:bg-[#FAFBFC]">
                <td className={tdCls}><div className="flex items-center gap-2.5"><Avatar name={e.name} /><div><div className="font-medium text-[#0F172A]">{e.name}</div><div className="text-[11.5px] text-[#94A3B8]">{e.empId}</div></div></div></td>
                <td className={tdCls}>{e.designation}<div className="text-[11.5px] text-[#94A3B8]">{e.department}</div></td>
                <td className={tdCls}>{e.teamLeader || '—'}</td>
                <td className={tdCls}><div className="text-[12.5px]">{e.email}</div><div className="text-[11.5px] text-[#94A3B8]" style={tnum}>{e.phone}</div></td>
                <td className={tdCls}>{fmtDate(e.joinedAt)}</td>
                <td className={tdCls}>{e.source ? SOURCE_LABEL[e.source] : '—'}{e.recruitedBy && <div className="text-[11.5px] text-[#94A3B8]">by {e.recruitedBy}</div>}</td>
                <td className={tdCls}><Pill cls={EMP_STATUS[e.status]}>{e.status}</Pill></td>
              </tr>))}</tbody></table></div>))
        : tab === 'departments' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 p-4">{depts.map(x => (
            <div key={x.d} className="rounded-xl border border-[#EEF2F6] p-4">
              <div className="flex items-baseline justify-between"><h4 className="text-[14px] font-semibold text-[#0F172A]">{x.d}</h4><span className="text-[20px] font-semibold text-[#0F172A]" style={tnum}>{x.total}</span></div>
              <div className="text-[12px] text-[#64748B]">{x.probation} on probation</div>
              <div className="mt-2 text-[12px] text-[#475569]">Team leaders: {x.leaders.join(', ') || '—'}</div>
            </div>))}</div>
        ) : (
          <div className="divide-y divide-[#EEF2F6]">{leaders.map(([l, team]) => (
            <div key={l} className="p-4 flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2.5 w-56"><Avatar name={l} /><div><div className="font-semibold text-[13px] text-[#0F172A]">{l}</div><div className="text-[11.5px] text-[#94A3B8]">{team.length} reports</div></div></div>
              <div className="flex flex-wrap gap-1.5 flex-1">{team.map(e => <span key={e.id} className="h-7 px-2.5 rounded-full bg-[#F8FAFC] border border-[#EEF2F6] text-[12px] text-[#334155] inline-flex items-center">{e.name} · {e.designation}</span>)}</div>
            </div>))}</div>
        )}
      </div>
    </HrPage>
  );
}

/* =====================================================================
   Attendance & leaves
   ===================================================================== */
const ATT: Record<string, string> = { present: 'bg-[#ECFDF5] text-[#047857]', late: 'bg-[#FFF7ED] text-[#C2410C]', absent: 'bg-[#FEF2F2] text-[#B91C1C]', leave: 'bg-[#F0FDFA] text-[#0F766E]', half_day: 'bg-[#FFFBEB] text-[#B45309]' };
const LV: Record<string, string> = { pending: 'bg-[#FFFBEB] text-[#B45309]', approved: 'bg-[#ECFDF5] text-[#047857]', rejected: 'bg-[#FEF2F2] text-[#B91C1C]' };
const t12 = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '—');
type ATab = 'attendance' | 'leaves';
export function HrAttendance() {
  const [sp, setSp] = useSearchParams(); const tab = (sp.get('tab') as ATab) || 'attendance';
  const [date, setDate] = useState(todayYmd());
  const { data: att, sample, loading, error, reload } = useLoad(() => hrApi.attendance(date), [date]);
  const { data: leaves, reload: reloadL } = useLoad(() => hrApi.leaves(), []);
  const [decide, setDecide] = useState<{ l: LeaveRequest; s: 'approved' | 'rejected' } | null>(null);
  const { toast, showToast, closeToast } = useToast();
  const rows = att || []; const L = leaves || [];
  const c = (s: string) => rows.filter(r => r.status === s).length;
  return (
    <HrPage title="Attendance & Leaves" subtitle="Login-based attendance (IST) recorded by Quickpost; 10:00 AM is the on-time cut-off" sample={sample}>
      <Tabs<ATab> value={tab} onChange={t => setSp({ tab: t })} tabs={[{ key: 'attendance', label: 'Attendance' }, { key: 'leaves', label: 'Leave requests', count: L.filter(l => l.status === 'pending').length }]} />
      {tab === 'attendance' ? <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <input type="date" value={date} max={todayYmd()} onChange={e => setDate(e.target.value)} className={`${fieldCls} !h-9 !w-auto !rounded-full`} aria-label="Date" />
          <button className={ghostBtn} disabled={!rows.length} onClick={() => downloadCsv(`attendance-${date}`, ['Employee', 'Department', 'Login', 'Logout', 'Active (min)', 'Status'], rows.map(r => [r.employee, r.department, t12(r.loginAt), t12(r.logoutAt), r.activeMin ?? '', r.status]))}>Export CSV</button>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <StatCard label="Present" value={c('present')} /><StatCard label="Late" value={c('late')} accent="#F97316" /><StatCard label="Half day" value={c('half_day')} accent="#F59E0B" /><StatCard label="On leave" value={c('leave')} accent="#0EA5A4" /><StatCard label="Absent" value={c('absent')} accent="#EF4444" />
        </div>
        <div className={`${card} overflow-hidden`}>
          {error ? <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div> : loading ? <TableSkeleton /> : !rows.length ? <Empty title="No attendance for this date" hint="Weekends and holidays have no records." /> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[760px]">
              <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['Employee', 'Department', 'First login', 'Last logout', 'Active time', 'Status'].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-[#EEF2F6]">{rows.map(r => (
                <tr key={r.id} className="hover:bg-[#FAFBFC]"><td className={`${tdCls} font-medium text-[#0F172A]`}>{r.employee}</td><td className={tdCls}>{r.department}</td><td className={tdCls} style={tnum}>{t12(r.loginAt)}</td><td className={tdCls} style={tnum}>{t12(r.logoutAt)}</td>
                  <td className={tdCls} style={tnum}>{r.activeMin == null ? '—' : `${Math.floor(r.activeMin / 60)}h ${r.activeMin % 60}m`}</td><td className={tdCls}><Pill cls={ATT[r.status]}>{r.status.replace('_', ' ')}</Pill></td></tr>))}</tbody></table></div>)}
        </div>
      </> : (
        <div className={`${card} overflow-hidden`}>
          {!L.length ? <Empty title="No leave requests" /> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[860px]">
              <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['Employee', 'Type', 'Dates', 'Days', 'Reason', 'Applied', 'Status', ''].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-[#EEF2F6]">{L.map(l => (
                <tr key={l.id} className="hover:bg-[#FAFBFC]"><td className={tdCls}><div className="font-medium text-[#0F172A]">{l.employee}</div><div className="text-[11.5px] text-[#94A3B8]">{l.department}</div></td><td className={`${tdCls} capitalize`}>{l.type}</td>
                  <td className={tdCls}>{fmtDate(l.from)}{l.to !== l.from && ` – ${fmtDate(l.to)}`}</td><td className={tdCls} style={tnum}>{l.days}</td><td className={`${tdCls} max-w-[240px]`}>{l.reason}</td><td className={tdCls}>{fmtDate(l.appliedAt)}</td>
                  <td className={tdCls}><Pill cls={LV[l.status]}>{l.status}</Pill></td>
                  <td className={`${tdCls} text-right whitespace-nowrap`}>{l.status === 'pending' && <div className="inline-flex gap-1.5"><button className={primaryBtn} onClick={() => setDecide({ l, s: 'approved' })}>Approve</button><button className={ghostBtn} onClick={() => setDecide({ l, s: 'rejected' })}>Reject</button></div>}</td></tr>))}</tbody></table></div>)}
        </div>
      )}
      <LeaveDecision v={decide} onClose={() => setDecide(null)} onDone={m => { setDecide(null); showToast('success', m); reloadL(); }} />
      <Toast toast={toast} onClose={closeToast} />
    </HrPage>
  );
}
function LeaveDecision({ v, onClose, onDone }: { v: { l: LeaveRequest; s: 'approved' | 'rejected' } | null; onClose: () => void; onDone: (m: string) => void }) {
  const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { setNote(''); setErr(''); }, [v]);
  if (!v) return null;
  const submit = async () => { if (busy) return; if (v.s === 'rejected' && !note.trim()) return setErr('Give a reason for rejecting'); setBusy(true); try { await hrApi.decideLeave(v.l.id, v.s, note); onDone(`Leave ${v.s}`); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } };
  return (
    <Modal open onClose={onClose} title={`${v.s === 'approved' ? 'Approve' : 'Reject'} leave · ${v.l.employee}`} footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={busy} onClick={submit}>{busy && <Spinner />}Confirm</button></>}>
      <div className="text-[12.5px] text-[#64748B] mb-3">{v.l.type} leave · {fmtDate(v.l.from)} – {fmtDate(v.l.to)} ({v.l.days} days) · “{v.l.reason}”</div>
      <Field label={v.s === 'rejected' ? 'Reason *' : 'Note'} error={err}><input autoFocus className={fieldCls} value={note} onChange={e => setNote(e.target.value)} /></Field>
    </Modal>
  );
}
