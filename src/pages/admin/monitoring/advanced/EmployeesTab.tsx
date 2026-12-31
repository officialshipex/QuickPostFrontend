import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award, Clock, LogIn, Moon, Phone, PhoneCall, Percent, Timer, TimerReset, User, Users, X, Zap, Hash, FilePen, FilePlus,
  AlarmClock, Activity, CalendarDays, Wifi, Download,
} from 'lucide-react';
import type { CallRow, EmployeeRow, OnlineState, ReportQuery, ReportView, TimelineItem } from './types';
import { reportsApi } from './api';
import { useReport } from './hooks';
import { fmtCallLen, fmtDateTime, fmtDayLong, fmtDayShort, fmtHm, fmtHour, fmtLateBy, fmtNum, fmtPct, fmtTime12, istMinuteOf, listDays, teamLabel } from './format';
import { downloadTable } from './exportFile';
import { Avatar, Card, DrillNum, EmptyState, ErrorState, Skeleton, SortTh, Sparkline, type SortDir } from './ui';
import { C, focusRing, theadCls, thRow } from './theme';
import { StatusChip } from './CallsTab';

type Drill = (view: ReportView, extra?: Record<string, string | number | null>) => void;

const STATE_META: Record<OnlineState, { label: string; dot: string; text: string }> = {
  online: { label: 'Online now', dot: 'bg-[#00A86B]', text: 'text-[#00875A]' },
  idle: { label: 'Idle', dot: 'bg-[#EA580C]', text: 'text-[#C2410C]' },
  offline: { label: 'Offline', dot: 'bg-[#CBD5E1]', text: 'text-[#64748B]' },
};
export function StateDot({ s }: { s: OnlineState }) {
  const m = STATE_META[s];
  return <span className={`inline-flex items-center gap-1.5 text-[12px] font-semibold whitespace-nowrap ${m.text}`}><span className={`w-2 h-2 rounded-full ${m.dot} ${s === 'online' ? 'animate-pulse' : ''}`} />{m.label}</span>;
}

type SortKey = 'name' | 'firstLoginAt' | 'lateByMin' | 'sessions' | 'activeSec' | 'idleSec' | 'dialled' | 'connected' | 'connectRate' | 'talkSec' | 'avgCallSec' | 'leadsUpdated' | 'leadsCreated';

export function EmployeesTab({ query, drill, onSample, singleDay }: { query: ReportQuery; drill: Drill; onSample: (s: boolean) => void; singleDay: boolean }) {
  const key = JSON.stringify(query);
  const res = useReport(() => reportsApi.employees(query), [key]);
  useEffect(() => { if (res.data) onSample(res.sample); }, [res.data, res.sample, onSample]);
  const [sort, setSort] = useState<{ field: SortKey; dir: SortDir }>({ field: 'connected', dir: 'desc' });
  const [openId, setOpenId] = useState<string | null>(null);

  const rows = useMemo(() => {
    const list = [...(res.data?.rows || [])];
    const v = (r: EmployeeRow): number | string => (sort.field === 'name' ? r.name : sort.field === 'firstLoginAt' ? (r.firstLoginAt ? istMinuteOf(r.firstLoginAt) : 9999) : (r[sort.field] ?? -1) as number);
    return list.sort((a, b) => { const x = v(a), y = v(b); const c = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number); return sort.dir === 'asc' ? c : -c; });
  }, [res.data, sort]);
  const top = useMemo(() => new Set([...(res.data?.rows || [])].filter(r => r.placed > 0).sort((a, b) => b.connected - a.connected || b.talkSec - a.talkSec).slice(0, 3).map(r => r.employeeId)), [res.data]);
  const onSort = (f: string) => setSort(s => ({ field: f as SortKey, dir: s.field === f && s.dir === 'desc' ? 'asc' : 'desc' }));
  const s = { field: sort.field, dir: sort.dir };

  const exportRows = () => downloadTable(`employees-${query.from}-to-${query.to}`, 'xlsx', [
    ['Employee', 'Team', 'First login', 'Late by', 'Sessions', 'Active', 'Idle', 'Dialled', 'Placed', 'Connected', 'Connect %', 'Talk time', 'Avg duration', 'Leads updated', 'Leads created', 'Status'],
    ...rows.map(r => [r.name, teamLabel(r.team), fmtTime12(r.firstLoginAt), r.lateByMin ? fmtLateBy(r.lateByMin) : '', r.sessions, fmtHm(r.activeSec), fmtHm(r.idleSec), r.dialled, r.placed, r.connected,
      r.connectRate == null ? '' : Math.round(r.connectRate), fmtHm(r.talkSec), fmtHm(r.avgCallSec), r.leadsUpdated, r.leadsCreated, STATE_META[r.state].label]),
  ]);

  return (
    <>
      <Card bodyClass="p-0" title={<><Users className="w-4 h-4 text-[#00A86B]" />Leaderboard</>}
        hint={`One row per employee for the selected range. ${singleDay ? 'First login is for that day.' : 'First login is the first day in the range; "Late by" is the average on late days.'} Click a row for the day timeline.`}
        right={<button onClick={exportRows} disabled={!rows.length} className={`h-8 px-3 inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] text-[12px] font-semibold hover:border-[#00A86B] hover:text-[#00A86B] disabled:opacity-40 ${focusRing}`}><Download className="w-3.5 h-3.5" />XLSX</button>}>
        {res.error ? <ErrorState message={res.error} onRetry={res.retry} /> : !res.data ? (
          <div className="p-4 space-y-2">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : !rows.length ? <EmptyState icon={Users} title="No employees match" hint="Change the team or employee filter." /> : (
          <div className={`overflow-x-auto transition-opacity ${res.loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-left border-collapse min-w-[1500px]">
              <thead className={theadCls}>
                <tr className={thRow}>
                  <SortTh label="Employee" field="name" sort={s} onSort={onSort} icon={User} className="pl-4 sticky left-0 bg-[#E6F9F2] z-10" />
                  <SortTh label="First login" field="firstLoginAt" sort={s} onSort={onSort} icon={LogIn} />
                  <SortTh label="Late by" field="lateByMin" sort={s} onSort={onSort} icon={AlarmClock} />
                  <SortTh label="Sessions" field="sessions" sort={s} onSort={onSort} icon={Activity} align="right" />
                  <SortTh label="Active" field="activeSec" sort={s} onSort={onSort} icon={Zap} align="right" />
                  <SortTh label="Idle" field="idleSec" sort={s} onSort={onSort} icon={Moon} align="right" />
                  <SortTh label="Dialled" field="dialled" sort={s} onSort={onSort} icon={Hash} align="right" />
                  <SortTh label="Connected" field="connected" sort={s} onSort={onSort} icon={PhoneCall} align="right" />
                  <SortTh label="Connect %" field="connectRate" sort={s} onSort={onSort} icon={Percent} align="right" />
                  <SortTh label="Talk time" field="talkSec" sort={s} onSort={onSort} icon={Timer} align="right" />
                  <SortTh label="Avg duration" field="avgCallSec" sort={s} onSort={onSort} icon={TimerReset} align="right" />
                  <SortTh label="Leads updated" field="leadsUpdated" sort={s} onSort={onSort} icon={FilePen} align="right" />
                  <SortTh label="Leads created" field="leadsCreated" sort={s} onSort={onSort} icon={FilePlus} align="right" />
                  <SortTh label="Last 7 days" icon={Phone} />
                  <SortTh label="Status" icon={Wifi} className="pr-4" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const bg = i % 2 ? 'bg-[#FAFBFD]' : 'bg-white';
                  const callsFor = (extra?: Record<string, string | number | null>) => () => drill('calls', { r_emp: r.employeeId, ...extra });
                  return (
                    <tr key={r.employeeId} onClick={() => setOpenId(r.employeeId)} className={`border-b border-[#F1F5F9] text-[13px] cursor-pointer hover:bg-[#F0FBF6] ${bg}`}>
                      <td className={`py-2.5 pl-4 pr-3 sticky left-0 z-[1] ${bg}`}>
                        <button onClick={e => { e.stopPropagation(); setOpenId(r.employeeId); }} className={`flex items-center gap-2.5 text-left rounded-lg ${focusRing}`} aria-label={`Open ${r.name}`}>
                          <Avatar name={r.name} size={30} />
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5 font-semibold text-[#0F172A] whitespace-nowrap">{r.name}
                              {top.has(r.employeeId) && <span title="Top performer: most connected calls" className="inline-flex items-center gap-0.5 h-5 px-1.5 rounded-full bg-[#E6F9F2] text-[#00875A] text-[10.5px] font-bold"><Award className="w-3 h-3" />Top</span>}
                            </span>
                            <span className="block text-[11.5px] text-[#94A3B8]">{teamLabel(r.team)}</span>
                          </span>
                        </button>
                      </td>
                      <td className="px-3 whitespace-nowrap">
                        {r.firstLoginAt ? <span className={`inline-flex items-center gap-1 font-semibold ${r.late ? 'text-[#C2410C]' : 'text-[#0F172A]'}`}>{r.late && <AlarmClock className="w-3.5 h-3.5" aria-label="Late" />}{fmtTime12(r.firstLoginAt)}</span> : <span className="text-[#94A3B8]">No login</span>}
                      </td>
                      <td className="px-3 whitespace-nowrap">{r.lateByMin ? <span className="inline-flex h-6 items-center px-2 rounded-full bg-[#FFF7ED] text-[#C2410C] text-[11.5px] font-semibold">{fmtLateBy(r.lateByMin)}</span> : <span className="text-[#94A3B8]">—</span>}</td>
                      <td className="px-3 text-right tabular-nums">{r.sessions}</td>
                      <td className="px-3 text-right tabular-nums">{fmtHm(r.activeSec)}</td>
                      <td className="px-3 text-right tabular-nums text-[#64748B]">{fmtHm(r.idleSec)}</td>
                      <td className="px-3 text-right" onClick={e => e.stopPropagation()}><DrillNum label={`${r.name}: numbers dialled`} onClick={callsFor({ c_grp: 1 })}>{fmtNum(r.dialled)}</DrillNum></td>
                      <td className="px-3 text-right font-semibold" onClick={e => e.stopPropagation()}><DrillNum label={`${r.name}: connected calls`} onClick={callsFor({ c_status: 'connected' })}>{fmtNum(r.connected)}</DrillNum></td>
                      <td className="px-3 text-right tabular-nums">
                        {r.connectRate == null ? <span className="text-[#94A3B8]">—</span> : (
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-10 h-1.5 rounded-full bg-[#F1F5F9] overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${Math.min(100, r.connectRate)}%`, background: r.connectRate < 25 ? C.grey : C.green }} /></span>
                            {fmtPct(Math.round(r.connectRate))}
                          </span>
                        )}
                      </td>
                      <td className="px-3 text-right" onClick={e => e.stopPropagation()}><DrillNum label={`${r.name}: talk time`} onClick={callsFor({ c_status: 'connected', c_sort: 'duration:desc' })}>{fmtHm(r.talkSec)}</DrillNum></td>
                      <td className="px-3 text-right tabular-nums">{r.avgCallSec ? fmtCallLen(r.avgCallSec) : '—'}</td>
                      <td className="px-3 text-right tabular-nums">{r.leadsUpdated}</td>
                      <td className="px-3 text-right tabular-nums">{r.leadsCreated}</td>
                      <td className="px-3"><Sparkline data={r.spark7} width={80} height={24} /></td>
                      <td className="px-3 pr-4"><StateDot s={r.state} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {createPortal(
        <AnimatePresence>{openId && <EmployeeDrawer key={openId} id={openId} query={query} drill={drill} onClose={() => setOpenId(null)} />}</AnimatePresence>,
        document.body,
      )}
    </>
  );
}

// ─── Drawer ──────────────────────────────────────────────────────────────────────────────────────────
const T0 = 8 * 60, T1 = 21 * 60; // timeline 8 AM – 9 PM
const pos = (iso: string) => Math.min(100, Math.max(0, ((istMinuteOf(iso) - T0) / (T1 - T0)) * 100));

function Timeline({ items }: { items: TimelineItem[] }) {
  const [hover, setHover] = useState<TimelineItem | null>(null);
  const login = items.find(i => i.kind === 'login');
  const logout = items.find(i => i.kind === 'logout');
  const lanes: { id: string; label: string; kinds: TimelineItem['kind'][] }[] = [
    { id: 'session', label: 'Session', kinds: ['login', 'logout'] },
    { id: 'calls', label: 'Calls', kinds: ['call'] },
    { id: 'screens', label: 'Screens', kinds: ['page'] },
    { id: 'idle', label: 'Idle', kinds: ['idle'] },
  ];
  if (!login) return <EmptyState icon={CalendarDays} title="No login this day" hint="Pick another day to see the timeline." />;
  const lastAt = logout?.at || items[items.length - 1]?.at || login.at;
  const hours = Array.from({ length: 14 }, (_, i) => T0 / 60 + i);
  const mark = (it: TimelineItem, k: number) => {
    const left = pos(it.at);
    const common = { onMouseEnter: () => setHover(it), onMouseLeave: () => setHover(null), onFocus: () => setHover(it), onBlur: () => setHover(null), tabIndex: 0, 'aria-label': `${fmtTime12(it.at)} ${it.label}` };
    if (it.kind === 'call') {
      const w = Math.max(0.35, pos(it.endAt || it.at) - left);
      return <span key={k} {...common} className={`absolute top-1 bottom-1 rounded-[3px] ${focusRing} ${it.connected ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`} style={{ left: `${left}%`, width: `${w}%`, minWidth: 3 }} />;
    }
    if (it.kind === 'idle') {
      const w = Math.max(0.5, pos(it.endAt || it.at) - left);
      return <span key={k} {...common} className={`absolute top-1 bottom-1 rounded-[4px] border border-[#FDBA74] ${focusRing}`} style={{ left: `${left}%`, width: `${w}%`, background: 'repeating-linear-gradient(45deg,#FFF7ED,#FFF7ED 3px,#FED7AA 3px,#FED7AA 5px)' }} />;
    }
    if (it.kind === 'page') return <span key={k} {...common} className={`absolute top-1.5 bottom-1.5 w-[3px] rounded-full bg-[#94A3B8] ${focusRing}`} style={{ left: `${left}%` }} />;
    return null;
  };
  return (
    <div>
      <div className="relative pl-[64px]">
        <div className="relative h-5 text-[10px] text-[#94A3B8]">
          {hours.map(h => <span key={h} className="absolute -translate-x-1/2" style={{ left: `${((h * 60 - T0) / (T1 - T0)) * 100}%` }}>{h % 2 === 0 ? fmtHour(h).replace(' ', '') : ''}</span>)}
        </div>
        {lanes.map(l => (
          <div key={l.id} className="relative h-7 mb-1">
            <span className="absolute -left-[64px] top-1/2 -translate-y-1/2 text-[11px] font-semibold text-[#64748B] w-[58px]">{l.label}</span>
            <div className="absolute inset-0 rounded-lg bg-[#F8FAFC] border border-[#F1F5F9]">
              {hours.map(h => <span key={h} className="absolute top-0 bottom-0 w-px bg-[#EEF2F6]" style={{ left: `${((h * 60 - T0) / (T1 - T0)) * 100}%` }} />)}
              {l.id === 'session' ? (
                <span onMouseEnter={() => setHover(login)} onMouseLeave={() => setHover(null)} tabIndex={0} aria-label={`Session ${fmtTime12(login.at)} to ${fmtTime12(lastAt)}`}
                  className={`absolute top-1 bottom-1 rounded-[4px] bg-[#E6F9F2] border border-[#B9EFDB] ${focusRing}`} style={{ left: `${pos(login.at)}%`, width: `${Math.max(0.5, pos(lastAt) - pos(login.at))}%` }}>
                  <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#00A86B] ring-2 ring-white" />
                  {logout && <span className="absolute -right-1 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#475569] ring-2 ring-white" />}
                </span>
              ) : items.filter(i => l.kinds.includes(i.kind)).map(mark)}
            </div>
          </div>
        ))}
      </div>
      <div aria-live="polite" className="mt-1.5 min-h-[20px] text-[12px] text-[#64748B]">
        {hover ? <><b className="text-[#0F172A]">{fmtTime12(hover.at)}{hover.endAt && hover.kind !== 'call' ? ` – ${fmtTime12(hover.endAt)}` : ''}</b> · {hover.label}{hover.kind === 'call' ? ` · ${hover.connected ? `connected ${fmtCallLen(hover.durationSec || 0)}` : 'not connected'}` : ''}</> : 'Hover or focus a mark for details.'}
      </div>
      <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-[#64748B]">
        <span className="flex items-center gap-1.5"><span className="w-3 h-2.5 rounded-sm bg-[#00A86B]" />Connected call</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-2.5 rounded-sm bg-[#CBD5E1]" />Not connected</span>
        <span className="flex items-center gap-1.5"><span className="w-[3px] h-3 rounded-full bg-[#94A3B8]" />Screen opened</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-2.5 rounded-sm border border-[#FDBA74]" style={{ background: 'repeating-linear-gradient(45deg,#FFF7ED,#FFF7ED 2px,#FED7AA 2px,#FED7AA 4px)' }} />Idle</span>
      </div>
    </div>
  );
}

function CompareRow({ label, you, team, fmt, goodWhenUp = true }: { label: string; you: number | null; team: number | null; fmt: (n: number | null) => string; goodWhenUp?: boolean }) {
  const max = Math.max(1, you || 0, team || 0);
  const better = you != null && team != null && (goodWhenUp ? you >= team : you <= team);
  return (
    <div className="grid grid-cols-[110px_1fr] gap-3 items-center py-1.5">
      <span className="text-[12px] text-[#64748B]">{label}</span>
      <div className="space-y-1">
        <div className="flex items-center gap-2"><span className="h-2 rounded-full" style={{ width: `${((you || 0) / max) * 100}%`, minWidth: 2, background: better ? C.green : C.grey }} /><span className="text-[12px] font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">{fmt(you)}</span></div>
        <div className="flex items-center gap-2"><span className="h-2 rounded-full bg-[#E2E8F0]" style={{ width: `${((team || 0) / max) * 100}%`, minWidth: 2 }} /><span className="text-[11.5px] text-[#94A3B8] tabular-nums whitespace-nowrap">Team {fmt(team)}</span></div>
      </div>
    </div>
  );
}

function EmployeeDrawer({ id, query, drill, onClose }: { id: string; query: ReportQuery; drill: Drill; onClose: () => void }) {
  const days = listDays(query.from, query.to);
  const [date, setDate] = useState(query.to);
  const key = JSON.stringify(query);
  const res = useReport(() => reportsApi.employee(id, { ...query, employeeIds: id }, date), [id, key, date]);
  const calls = useReport(() => reportsApi.calls({ ...query, employeeIds: id, page: 1, limit: 12, sort: 'at:desc' }), [id, key]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  const e = res.data?.employee;
  const avg = res.data?.teamAvg;
  const att = res.data?.attendance30 || [];
  const reasons = att.filter(a => a.status === 'late').reduce<Record<string, number>>((m, a) => { const r = a.reason || 'No reason given'; m[r] = (m[r] || 0) + 1; return m; }, {});

  return (
    <div className="fixed inset-0 z-[100] qp-jakarta" role="dialog" aria-modal="true" aria-label={e ? `${e.name} details` : 'Employee details'}>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-[#0F172A]/30" onClick={onClose} />
      <motion.aside initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}
        className="absolute right-0 top-0 bottom-0 w-full max-w-[760px] bg-[#F8FAFC] shadow-2xl flex flex-col">
        <header className="flex items-center gap-3 px-5 py-4 bg-white border-b border-[#E2E8F0]">
          {e ? <Avatar name={e.name} size={40} /> : <Skeleton className="w-10 h-10 rounded-full" />}
          <div className="min-w-0 flex-1">
            {e ? <>
              <h2 className="text-[16px] font-extrabold text-[#0F172A] truncate">{e.name}</h2>
              <p className="text-[12px] text-[#64748B] flex items-center gap-2">{teamLabel(e.team)} · <StateDot s={e.state} />{e.lastHeartbeatAt && <span className="text-[#94A3B8]">· last seen {fmtDateTime(e.lastHeartbeatAt)}</span>}</p>
            </> : <><Skeleton className="h-4 w-40" /><Skeleton className="h-3 w-56 mt-1.5" /></>}
          </div>
          <button onClick={onClose} aria-label="Close" className={`w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] ${focusRing}`}><X className="w-4 h-4" /></button>
        </header>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {res.error ? <Card><ErrorState message={res.error} onRetry={res.retry} /></Card> : (
            <>
              <Card title={<><Clock className="w-4 h-4 text-[#00A86B]" />Day timeline</>} hint="Login, screens opened, calls (bar length = duration) and idle blocks, 8 AM – 9 PM."
                right={
                  <select value={date} onChange={ev => setDate(ev.target.value)} aria-label="Timeline day"
                    className={`h-8 px-3 rounded-full border border-[#E2E8F0] bg-white text-[12px] font-semibold text-[#0F172A] ${focusRing}`}>
                    {[...days].reverse().map(d => <option key={d} value={d}>{fmtDayLong(d)}</option>)}
                  </select>
                }>
                {!res.data || res.loading ? <Skeleton className="h-[150px]" /> : <Timeline items={res.data.timeline} />}
              </Card>

              <Card title={<><CalendarDays className="w-4 h-4 text-[#00A86B]" />Last 30 days</>} hint="Green = on time, orange = late, grey = absent, light = not a working day, dashed = nothing expected.">
                {!res.data ? <Skeleton className="h-10" /> : (
                  <>
                    <div className="flex flex-wrap gap-1" role="list">
                      {att.map(a => {
                        const cls = a.status === 'on_time' ? 'bg-[#00A86B]' : a.status === 'late' ? 'bg-[#EA580C]' : a.status === 'absent' ? 'bg-[#94A3B8]' : a.status === 'none' ? 'border border-dashed border-[#E2E8F0]' : 'bg-[#F1F5F9] border border-[#E2E8F0]';
                        const text = a.status === 'on_time' ? `on time, ${fmtTime12(a.loginAt)}` : a.status === 'late' ? `late by ${fmtLateBy(a.lateByMin || 0)}${a.reason ? ` (${a.reason})` : ''}` : a.status === 'absent' ? 'absent' : a.status === 'none' ? 'nothing expected' : 'weekend';
                        return <span key={a.date} role="listitem" tabIndex={0} title={`${fmtDayShort(a.date)}: ${text}`} aria-label={`${fmtDayShort(a.date)}: ${text}`} className={`w-[18px] h-[18px] rounded-[5px] ${cls} ${focusRing}`} />;
                      })}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[#64748B]">
                      <span><b className="text-[#0F172A]">{att.filter(a => a.status === 'on_time').length}</b> on time</span>
                      <span><b className="text-[#C2410C]">{att.filter(a => a.status === 'late').length}</b> late</span>
                      <span><b className="text-[#475569]">{att.filter(a => a.status === 'absent').length}</b> absent</span>
                      {Object.keys(reasons).length > 0 && <span>Reasons: {Object.entries(reasons).sort((a, b) => b[1] - a[1]).map(([r, n]) => `${r} (${n})`).join(', ')}</span>}
                    </div>
                  </>
                )}
              </Card>

              <Card title={<><Users className="w-4 h-4 text-[#00A86B]" />Compared with the team</>} hint="This employee (top bar) against the average of their team for the same range.">
                {!e || !avg ? <Skeleton className="h-[200px]" /> : (
                  <div className="divide-y divide-[#F1F5F9]">
                    <CompareRow label="Calls placed" you={e.placed} team={avg.placed} fmt={n => fmtNum(n == null ? null : Math.round(n))} />
                    <CompareRow label="Connected" you={e.connected} team={avg.connected} fmt={n => fmtNum(n == null ? null : Math.round(n))} />
                    <CompareRow label="Connect rate" you={e.connectRate} team={avg.connectRate} fmt={n => fmtPct(n == null ? null : Math.round(n))} />
                    <CompareRow label="Talk time" you={e.talkSec} team={avg.talkSec} fmt={fmtHm} />
                    <CompareRow label="Avg call" you={e.avgCallSec} team={avg.avgCallSec} fmt={fmtHm} />
                    <CompareRow label="Active time" you={e.activeSec} team={avg.activeSec} fmt={fmtHm} />
                    <CompareRow label="Idle time" you={e.idleSec} team={avg.idleSec} fmt={fmtHm} goodWhenUp={false} />
                  </div>
                )}
              </Card>
            </>
          )}

          <Card bodyClass="p-0" title={<><Phone className="w-4 h-4 text-[#00A86B]" />Recent calls</>}
            right={<DrillNum label="Open all of this employee's calls" onClick={() => { onClose(); drill('calls', { r_emp: id }); }} className="text-[12px] font-semibold text-[#00875A]">All calls →</DrillNum>}>
            {calls.error ? <ErrorState message={calls.error} onRetry={calls.retry} /> : !calls.data ? <div className="p-4 space-y-2">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-9" />)}</div>
              : !calls.data.total ? <EmptyState icon={Phone} title="No calls in this range" hint="Calls placed from the Sales app show up here." /> : (
                <ul className="divide-y divide-[#F1F5F9]">
                  {(calls.data.rows as CallRow[]).map(c => (
                    <li key={c.id} className="flex items-center gap-3 px-4 py-2.5 text-[12.5px]">
                      <span className="w-[120px] shrink-0 text-[#475569] whitespace-nowrap">{fmtDateTime(c.at)}</span>
                      <span className="flex-1 min-w-0 truncate"><b className="text-[#0F172A] tabular-nums">{c.phone}</b>{(c.leadName || c.sellerName) && <span className="text-[#64748B]"> · {c.leadName || c.sellerName}</span>}</span>
                      <span className="tabular-nums text-[#0F172A]">{fmtCallLen(c.durationSec)}</span>
                      <StatusChip s={c.status} />
                    </li>
                  ))}
                </ul>
              )}
          </Card>
        </div>
      </motion.aside>
    </div>
  );
}
