import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft, ChevronRight, Download, RefreshCw, Search, X, User, Clock, CheckCircle2, AlarmClock, Activity,
  Monitor, Users, Timer, MessageSquare, Settings, LogIn, Eye, Moon, Sun, FileText, Info, CalendarDays,
} from 'lucide-react';
import { AdminLayout } from '../../../components/admin/layout/AdminLayout';
import { StatusRibbon } from '../../../components/ui/StatusRibbon';
import {
  OFFICE_START_LABEL, dayKey, isDemoEmployee, readActivity, readAttendance,
  type ActivityEvent, type ActivityType, type AttendanceRecord,
} from '../../../services/employeeMonitor';

/* System → Employee Monitoring (platform admin). Attendance of QuickPost admin-panel employees and interns
   (first login of the day, late after 10:00 AM, last active) and their activity log (pages opened, idle, alerts).
   UI-only for now: data comes from services/employeeMonitor.ts (browser storage + sample data). TODO(backend). */

type Tab = 'attendance' | 'activity';
type StatusFilter = 'all' | 'ontime' | 'late';

const fmtTime = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }) : '—');
const fmtLate = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);
const fmtDay = (key: string) => new Date(`${key}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
const initials = (n: string) => n.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const shiftDay = (key: string, by: number) => { const d = new Date(`${key}T00:00:00`); d.setDate(d.getDate() + by); return dayKey(d); };

const TYPE_META: Record<ActivityType, { label: string; icon: typeof LogIn; cls: string }> = {
  login: { label: 'Login', icon: LogIn, cls: 'bg-[#E6F9F2] text-[#00875A]' },
  page_view: { label: 'Page view', icon: Eye, cls: 'bg-[#EEF2FF] text-[#4338CA]' },
  late_alert: { label: 'Late alert', icon: AlarmClock, cls: 'bg-[#FFF7ED] text-[#C2410C]' },
  late_reason: { label: 'Late reason', icon: MessageSquare, cls: 'bg-[#FFF7ED] text-[#C2410C]' },
  idle: { label: 'Idle', icon: Moon, cls: 'bg-[#F1F5F9] text-[#475569]' },
  return: { label: 'Back', icon: Sun, cls: 'bg-[#F0FDF4] text-[#15803D]' },
};

function TypePill({ type }: { type: ActivityType }) {
  const m = TYPE_META[type];
  return <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${m.cls}`}><m.icon className="w-3 h-3" />{m.label}</span>;
}

function StatusPill({ r }: { r: AttendanceRecord }) {
  return r.late ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFF7ED] text-[#C2410C] text-[11.5px] font-semibold whitespace-nowrap"><AlarmClock className="w-3 h-3" />Late · {fmtLate(r.lateByMin)}</span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F9F2] text-[#00875A] text-[11.5px] font-semibold whitespace-nowrap"><CheckCircle2 className="w-3 h-3" />On time</span>
  );
}

function Th({ icon: Icon, children, className = '' }: { icon: typeof User; children: React.ReactNode; className?: string }) {
  return <th className={`py-2 px-3 whitespace-nowrap ${className}`}><div className={`flex items-center gap-1 ${className.includes('text-center') ? 'justify-center' : ''}`}><Icon className="w-3.5 h-3.5 shrink-0" /><span>{children}</span></div></th>;
}

function downloadCsv(name: string, rows: (string | number)[][]) {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const blob = new Blob(['﻿' + rows.map(r => r.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

export function AdminEmployeeMonitoring() {
  const today = dayKey();
  const [date, setDate] = useState(today);
  const [tab, setTab] = useState<Tab>('attendance');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [empFilter, setEmpFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState<'' | ActivityType>('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [viewing, setViewing] = useState<AttendanceRecord | null>(null);

  // re-read every minute so "last active" stays fresh
  useEffect(() => { const t = window.setInterval(() => setRefreshKey(k => k + 1), 60000); return () => window.clearInterval(t); }, []);
  const refresh = () => { setSpinning(true); setRefreshKey(k => k + 1); window.setTimeout(() => setSpinning(false), 600); };

  const attendance = useMemo(() => readAttendance(date), [date, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const activity = useMemo(() => readActivity({ date }), [date, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const allAttendance = useMemo(() => readAttendance(), [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const showingSample = attendance.some(r => isDemoEmployee(r.employeeId));

  const pagesBy = useMemo(() => {
    const m = new Map<string, number>();
    activity.forEach(e => { if (e.type === 'page_view') m.set(e.employeeId, (m.get(e.employeeId) || 0) + 1); });
    return m;
  }, [activity]);

  const filteredAtt = useMemo(() => {
    const t = q.trim().toLowerCase();
    return attendance.filter(r =>
      (status === 'all' || (status === 'late' ? r.late : !r.late)) &&
      (!t || `${r.name} ${r.email} ${r.team}`.toLowerCase().includes(t)));
  }, [attendance, q, status]);

  const filteredAct = useMemo(() => {
    const t = q.trim().toLowerCase();
    return activity.filter(e =>
      (!empFilter || e.employeeId === empFilter) && (!typeFilter || e.type === typeFilter) &&
      (!t || `${e.name} ${e.label} ${e.path || ''}`.toLowerCase().includes(t)));
  }, [activity, q, empFilter, typeFilter]);

  const kpis = useMemo(() => {
    const late = attendance.filter(r => r.late);
    const avgMin = attendance.length ? Math.round(attendance.reduce((s, r) => { const d = new Date(r.loginAt); return s + d.getHours() * 60 + d.getMinutes(); }, 0) / attendance.length) : 0;
    const avg = attendance.length ? new Date(2000, 0, 1, Math.floor(avgMin / 60), avgMin % 60).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }) : '—';
    return [
      { label: 'Logged in', value: String(attendance.length), icon: Users, tone: 'green' },
      { label: 'On time', value: String(attendance.length - late.length), icon: CheckCircle2, tone: 'green' },
      { label: `Late (after ${OFFICE_START_LABEL})`, value: String(late.length), icon: AlarmClock, tone: 'amber' },
      { label: 'Average login', value: avg, icon: Timer, tone: 'green' },
    ];
  }, [attendance]);

  const employees = useMemo(() => {
    const m = new Map<string, string>();
    activity.forEach(e => m.set(e.employeeId, e.name));
    return Array.from(m, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [activity]);

  const exportCsv = useCallback(() => {
    if (tab === 'attendance') {
      downloadCsv(`attendance-${date}.csv`, [['Employee', 'Email', 'Team', 'Date', 'Login', 'Status', 'Late by (min)', 'Late reason', 'Last active', 'Pages opened', 'Logins', 'Device'],
        ...filteredAtt.map(r => [r.name, r.email, r.team, r.date, fmtTime(r.loginAt), r.late ? 'Late' : 'On time', r.lateByMin, r.lateReason || '', fmtTime(r.lastActiveAt), pagesBy.get(r.employeeId) || 0, r.sessions, r.device])]);
    } else {
      downloadCsv(`activity-${date}.csv`, [['Time', 'Employee', 'Type', 'Activity', 'Page'], ...filteredAct.map(e => [new Date(e.at).toLocaleString('en-IN'), e.name, TYPE_META[e.type].label, e.label, e.path || ''])]);
    }
  }, [tab, date, filteredAtt, filteredAct, pagesBy]);

  // drawer data
  const drawerEvents = useMemo(() => (viewing ? readActivity({ employeeId: viewing.employeeId, date }) : []), [viewing, date, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const week = useMemo(() => {
    if (!viewing) return [];
    return Array.from({ length: 7 }, (_, i) => {
      const k = shiftDay(date, i - 6);
      const r = allAttendance.find(a => a.employeeId === viewing.employeeId && a.date === k);
      return { key: k, r, sunday: new Date(`${k}T00:00:00`).getDay() === 0 };
    });
  }, [viewing, date, allAttendance]);

  return (
    <AdminLayout>
      <div className="qp-jakarta flex flex-col h-[calc(100vh-72px)] -m-4 md:-m-6 bg-white overflow-hidden">

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-3 md:px-6 py-3 md:py-4 border-b border-[#E2E8F0] shrink-0">
          <div>
            <h1 className="text-[18px] md:text-[20px] leading-[28px] font-extrabold tracking-[-0.02em] text-[#0F172A]">Employee Monitoring</h1>
            <p className="text-[12.5px] md:text-[13px] text-[#64748B] mt-0.5">Login time and activity of QuickPost staff &amp; interns · start time {OFFICE_START_LABEL}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center h-9 rounded-full border border-[#E2E8F0] bg-white">
              <button onClick={() => setDate(d => shiftDay(d, -1))} aria-label="Previous day" className="w-9 h-full flex items-center justify-center text-[#64748B] hover:text-[#00A86B]"><ChevronLeft className="w-4 h-4" /></button>
              <label className="relative flex items-center gap-1.5 px-1 text-[12.5px] font-semibold text-[#0F172A] cursor-pointer">
                <CalendarDays className="w-3.5 h-3.5 text-[#00A86B]" />
                {date === today ? 'Today' : fmtDay(date)}
                <input type="date" value={date} max={today} onChange={e => e.target.value && setDate(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" aria-label="Pick a date" />
              </label>
              <button onClick={() => setDate(d => (d < today ? shiftDay(d, 1) : d))} disabled={date >= today} aria-label="Next day" className="w-9 h-full flex items-center justify-center text-[#64748B] hover:text-[#00A86B] disabled:opacity-30"><ChevronRight className="w-4 h-4" /></button>
            </div>
            <button onClick={exportCsv} title="Export CSV" aria-label="Export CSV" className="w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:border-[#00A86B] hover:text-[#00A86B] transition-colors shrink-0"><Download className="w-4 h-4" /></button>
            <button onClick={refresh} title="Refresh" aria-label="Refresh" className="w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:border-[#00A86B] hover:text-[#00A86B] transition-colors shrink-0"><RefreshCw className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} /></button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden md:flex md:flex-col">
          {showingSample && (
            <div className="mx-3 md:mx-6 mt-3 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[12px] text-[#64748B] shrink-0">
              <Info className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" /> Showing sample employees until monitoring is connected to the server. Real logins on this browser appear alongside them.
            </div>
          )}

          {/* KPIs */}
          <div className="px-3 md:px-6 pt-3 md:pt-4 pb-3 shrink-0">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 md:gap-3">
              {kpis.map((k, i) => (
                <motion.div key={k.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                  className="rounded-xl border border-[#E2E8F0] px-3 py-2.5 md:px-4 md:py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11.5px] md:text-[12px] font-medium text-[#64748B] leading-tight md:truncate">{k.label}</div>
                    <div className="text-[18px] md:text-[20px] font-bold text-[#0F172A] tabular-nums leading-tight mt-0.5">{k.value}</div>
                  </div>
                  <span className={`w-8 h-8 md:w-9 md:h-9 rounded-lg flex items-center justify-center shrink-0 ${k.tone === 'amber' ? 'bg-[#FFF7ED] text-[#EA580C]' : 'bg-[#F0FDF4] text-[#00A86B]'}`}><k.icon className="w-4 h-4" /></span>
                </motion.div>
              ))}
            </div>
          </div>

          {/* Tabs + filters */}
          <div className="flex flex-col md:flex-row md:items-center gap-2.5 px-3 md:px-6 py-2.5 border-y border-[#F1F5F9] shrink-0">
            <div className="flex gap-1 items-center bg-[#F7FEFC] rounded-full p-1">
              {([['attendance', 'Attendance', Clock], ['activity', 'Activity log', Activity]] as const).map(([t, l, I]) => (
                <button key={t} onClick={() => setTab(t)}
                  className={`relative px-4 py-1.5 text-[13px] font-semibold rounded-full inline-flex items-center gap-1.5 transition-colors ${tab === t ? 'text-[#00875A]' : 'text-[#64748B] hover:text-[#0F172A]'}`}>
                  {tab === t && <motion.span layoutId="mon-tab" className="absolute inset-0 -z-0 rounded-full bg-white border border-[#B9EFDB] shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                  <I className="w-3.5 h-3.5 relative" /><span className="relative">{l}</span>
                </button>
              ))}
            </div>
            <div className="relative md:w-[260px]">
              <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
              <input value={q} onChange={e => setQ(e.target.value)} placeholder={tab === 'attendance' ? 'Search employee or team' : 'Search employee, page or activity'}
                className="w-full h-9 pl-9 pr-8 rounded-full border border-[#E2E8F0] bg-white text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10" />
              {q && <button onClick={() => setQ('')} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8]"><X className="w-3.5 h-3.5" /></button>}
            </div>
            {tab === 'attendance' ? (
              <div className="flex items-center gap-1 h-9 p-1 rounded-full bg-[#F1F5F9] self-start md:self-auto">
                {([['all', 'All'], ['ontime', 'On time'], ['late', 'Late']] as const).map(([v, l]) => (
                  <button key={v} onClick={() => setStatus(v)} className={`h-full px-3.5 rounded-full text-[12px] font-semibold transition-colors ${status === v ? 'bg-white shadow-sm text-[#0F172A]' : 'text-[#64748B]'}`}>{l}</button>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <select value={empFilter} onChange={e => setEmpFilter(e.target.value)} className="h-9 pl-3.5 pr-8 rounded-full border border-[#E2E8F0] bg-white text-[12.5px] font-semibold text-[#334155] focus:outline-none focus:border-[#00A86B]">
                  <option value="">All employees</option>
                  {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
                <select value={typeFilter} onChange={e => setTypeFilter(e.target.value as '' | ActivityType)} className="h-9 pl-3.5 pr-8 rounded-full border border-[#E2E8F0] bg-white text-[12.5px] font-semibold text-[#334155] focus:outline-none focus:border-[#00A86B]">
                  <option value="">All activity</option>
                  {(Object.keys(TYPE_META) as ActivityType[]).map(t => <option key={t} value={t}>{TYPE_META[t].label}</option>)}
                </select>
              </div>
            )}
            <span className="md:ml-auto text-[12px] text-[#94A3B8]">{tab === 'attendance' ? `${filteredAtt.length} employee${filteredAtt.length === 1 ? '' : 's'}` : `${filteredAct.length} event${filteredAct.length === 1 ? '' : 's'}`} · {fmtDay(date)}</span>
          </div>

          {/* Body */}
          {tab === 'attendance' ? (
            filteredAtt.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-16">
                <div className="w-14 h-14 rounded-full bg-[#F0FDF4] flex items-center justify-center mb-4"><Clock className="w-7 h-7 text-[#00A86B]" /></div>
                <p className="text-[15px] font-semibold text-[#0F172A] mb-1">{attendance.length ? 'No employees match' : 'No logins on this day'}</p>
                <p className="text-[13px] text-[#64748B]">{attendance.length ? 'Try a different name or status.' : 'Logins appear here as soon as employees sign in.'}</p>
              </div>
            ) : (
              <>
                {/* desktop table */}
                <div className="hidden md:flex flex-col flex-1 min-h-0 overflow-hidden">
                  <div className="flex-1 overflow-auto">
                    <table className="w-full text-left border-collapse min-w-[1100px]">
                      <thead className="sticky top-0 z-40 bg-[#E6F9F2] shadow-sm">
                        <tr className="text-xs leading-[18px] font-medium text-[#64748B] capitalize border border-[#B9EFDB]">
                          <Th icon={User} className="pl-6">Employee</Th>
                          <Th icon={LogIn}>Login time</Th>
                          <Th icon={CheckCircle2}>Status</Th>
                          <Th icon={MessageSquare}>Late reason</Th>
                          <Th icon={Activity}>Last active</Th>
                          <Th icon={FileText} className="text-center">Pages opened</Th>
                          <Th icon={Monitor}>Device</Th>
                          <Th icon={Settings} className="text-center sticky right-0 bg-[#E6F9F2]">Action</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredAtt.map((r, i) => {
                          const bg = i % 2 === 0 ? 'bg-white' : 'bg-[#FAFBFD]';
                          const online = date === today && Date.now() - new Date(r.lastActiveAt).getTime() < 5 * 60000;
                          return (
                            <tr key={r.id} className={`border-b border-[#E2E8F0] hover:bg-[#F8FAFC] transition-colors ${bg}`}>
                              <td className="py-3 pl-6 pr-3">
                                <button onClick={() => setViewing(r)} className="flex items-center gap-2.5 text-left">
                                  <span className="relative w-8 h-8 rounded-full bg-[#E6F9F2] text-[#00875A] text-[11px] font-bold flex items-center justify-center shrink-0">
                                    {initials(r.name)}
                                    {online && <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#22C55E] ring-2 ring-white" title="Active now" />}
                                  </span>
                                  <span className="min-w-0">
                                    <span className="block text-[13.5px] font-semibold text-[#0F172A] hover:text-[#00A86B] truncate max-w-[200px]">{r.name}</span>
                                    <span className="block text-[11.5px] text-[#94A3B8] truncate max-w-[220px]">{r.team} · {r.email}</span>
                                  </span>
                                </button>
                              </td>
                              <td className="p-3 text-[12.5px] font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">{fmtTime(r.loginAt)}{r.sessions > 1 && <span className="ml-1.5 text-[11px] font-medium text-[#94A3B8]">· {r.sessions} logins</span>}</td>
                              <td className="p-3"><StatusPill r={r} /></td>
                              <td className="p-3 text-[12px] text-[#475569] max-w-[220px]"><span className="block truncate">{r.lateReason || (r.late ? <span className="text-[#94A3B8]">Not given</span> : '—')}</span></td>
                              <td className="p-3 text-[12px] text-[#475569] tabular-nums whitespace-nowrap">{online ? <span className="text-[#15803D] font-semibold">Active now</span> : fmtTime(r.lastActiveAt)}</td>
                              <td className="p-3 text-[12.5px] font-semibold text-[#0F172A] tabular-nums text-center">{pagesBy.get(r.employeeId) || 0}</td>
                              <td className="p-3 text-[12px] text-[#475569] whitespace-nowrap">{r.device}</td>
                              <td className={`p-3 sticky right-0 ${bg}`}>
                                <div className="flex justify-center">
                                  <button onClick={() => setViewing(r)} className="h-7 px-3 rounded-full border border-[#E2E8F0] text-[11.5px] font-semibold text-[#475569] hover:border-[#00A86B] hover:text-[#00A86B] inline-flex items-center gap-1 transition-colors"><Activity className="w-3 h-3" />Activity</button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
                {/* mobile cards */}
                <div className="md:hidden p-2 space-y-2 bg-[#F8FAFC]">
                  {filteredAtt.map(r => (
                    <button key={r.id} onClick={() => setViewing(r)} className="relative w-full text-left bg-white rounded-2xl border border-[#E2E8F0] shadow-sm">
                      <StatusRibbon label={r.late ? 'Late' : 'On time'} color={r.late ? '#EA580C' : '#00A86B'} />
                      <div className="pt-7 px-3 pb-3">
                        <div className="flex items-center gap-2.5">
                          <span className="w-9 h-9 rounded-full bg-[#E6F9F2] text-[#00875A] text-[12px] font-bold flex items-center justify-center shrink-0">{initials(r.name)}</span>
                          <div className="min-w-0 flex-1">
                            <div className="text-[13px] font-semibold text-[#0F172A] truncate">{r.name}</div>
                            <div className="text-[11.5px] text-[#94A3B8] truncate">{r.team}</div>
                          </div>
                          <StatusPill r={r} />
                        </div>
                        <div className="mt-2 grid grid-cols-3 gap-1.5 text-[11.5px]">
                          <div className="bg-[#F8FAFC] rounded-lg px-2 py-1.5"><div className="text-[#94A3B8]">Login</div><div className="font-semibold text-[#0F172A] tabular-nums">{fmtTime(r.loginAt)}</div></div>
                          <div className="bg-[#F8FAFC] rounded-lg px-2 py-1.5"><div className="text-[#94A3B8]">Last active</div><div className="font-semibold text-[#0F172A] tabular-nums">{fmtTime(r.lastActiveAt)}</div></div>
                          <div className="bg-[#F8FAFC] rounded-lg px-2 py-1.5"><div className="text-[#94A3B8]">Pages</div><div className="font-semibold text-[#0F172A] tabular-nums">{pagesBy.get(r.employeeId) || 0}</div></div>
                        </div>
                        {r.lateReason && <div className="mt-2 text-[11.5px] text-[#9A3412] bg-[#FFF7ED] rounded-lg px-2.5 py-1.5 truncate">Reason: {r.lateReason}</div>}
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )
          ) : filteredAct.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-16">
              <div className="w-14 h-14 rounded-full bg-[#F0FDF4] flex items-center justify-center mb-4"><Activity className="w-7 h-7 text-[#00A86B]" /></div>
              <p className="text-[15px] font-semibold text-[#0F172A] mb-1">No activity</p>
              <p className="text-[13px] text-[#64748B]">Nothing matches on this day.</p>
            </div>
          ) : (
            <div className="md:flex-1 md:min-h-0 md:overflow-auto">
              <table className="hidden md:table w-full text-left border-collapse min-w-[900px]">
                <thead className="sticky top-0 z-40 bg-[#E6F9F2] shadow-sm">
                  <tr className="text-xs leading-[18px] font-medium text-[#64748B] capitalize border border-[#B9EFDB]">
                    <Th icon={Clock} className="pl-6">Time</Th>
                    <Th icon={User}>Employee</Th>
                    <Th icon={Activity}>Type</Th>
                    <Th icon={FileText}>Activity</Th>
                    <Th icon={Monitor}>Page</Th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAct.slice(0, 500).map((e: ActivityEvent, i) => (
                    <tr key={e.id} className={`border-b border-[#E2E8F0] ${i % 2 === 0 ? 'bg-white' : 'bg-[#FAFBFD]'}`}>
                      <td className="py-2.5 pl-6 pr-3 text-[12.5px] font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">{fmtTime(e.at)}</td>
                      <td className="p-2.5 text-[12.5px] text-[#334155] whitespace-nowrap">
                        <span className="inline-flex items-center gap-2"><span className="w-6 h-6 rounded-full bg-[#E6F9F2] text-[#00875A] text-[10px] font-bold flex items-center justify-center">{initials(e.name)}</span>{e.name}</span>
                      </td>
                      <td className="p-2.5"><TypePill type={e.type} /></td>
                      <td className="p-2.5 text-[12.5px] text-[#334155]">{e.label}</td>
                      <td className="p-2.5 text-[12px] text-[#94A3B8] font-mono">{e.path || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="md:hidden p-2 space-y-1.5 bg-[#F8FAFC]">
                {filteredAct.slice(0, 300).map(e => (
                  <li key={e.id} className="bg-white rounded-xl border border-[#E2E8F0] px-3 py-2.5 flex items-start gap-2.5">
                    <span className="text-[11.5px] font-semibold text-[#0F172A] tabular-nums w-[58px] shrink-0 pt-0.5">{fmtTime(e.at)}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] text-[#0F172A] truncate">{e.label}</div>
                      <div className="text-[11.5px] text-[#94A3B8] truncate">{e.name}</div>
                    </div>
                    <TypePill type={e.type} />
                  </li>
                ))}
              </ul>
              {filteredAct.length > 500 && <p className="hidden md:block text-center text-[12px] text-[#94A3B8] py-3">Showing the latest 500 events. Export CSV for all.</p>}
            </div>
          )}
        </div>
      </div>

      {/* Employee drawer: week + timeline */}
      {createPortal(
        <AnimatePresence>
          {viewing && (
            <div className="qp-jakarta">
              <motion.div className="fixed inset-0 z-[900] bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setViewing(null)} />
              <motion.aside role="dialog" aria-modal="true" aria-label={`${viewing.name} activity`}
                className="fixed z-[901] bg-white flex flex-col shadow-2xl inset-x-0 bottom-0 max-h-[88vh] rounded-t-2xl md:inset-y-0 md:left-auto md:right-0 md:w-[460px] md:max-h-none md:rounded-none"
                initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'tween', duration: 0.25 }}>
                <div className="px-5 py-4 border-b border-[#F1F5F9] flex items-center gap-3 shrink-0">
                  <span className="w-11 h-11 rounded-full bg-gradient-to-br from-[#00A86B] to-[#00875A] text-white text-[14px] font-bold flex items-center justify-center shrink-0">{initials(viewing.name)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-bold text-[#0F172A] truncate">{viewing.name}</div>
                    <div className="text-[12px] text-[#64748B] truncate">{viewing.team} · {viewing.email}</div>
                  </div>
                  <button onClick={() => setViewing(null)} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center text-[#94A3B8] hover:bg-[#F1F5F9]"><X className="w-4 h-4" /></button>
                </div>
                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
                  <div className="grid grid-cols-3 gap-2">
                    {[['Login', fmtTime(viewing.loginAt)], ['Last active', fmtTime(viewing.lastActiveAt)], ['Status', viewing.late ? `Late ${fmtLate(viewing.lateByMin)}` : 'On time']].map(([l, v], i) => (
                      <div key={l} className={`rounded-xl border px-3 py-2 ${i === 2 && viewing.late ? 'border-[#FED7AA] bg-[#FFF7ED]' : 'border-[#E2E8F0]'}`}>
                        <div className="text-[11px] text-[#64748B]">{l}</div>
                        <div className={`text-[13.5px] font-bold tabular-nums ${i === 2 ? (viewing.late ? 'text-[#C2410C]' : 'text-[#00875A]') : 'text-[#0F172A]'}`}>{v}</div>
                      </div>
                    ))}
                  </div>
                  {viewing.lateReason && <p className="text-[12.5px] text-[#9A3412] bg-[#FFF7ED] rounded-xl px-3.5 py-2.5"><b>Late reason:</b> {viewing.lateReason}</p>}

                  <section>
                    <h3 className="text-[12px] font-bold text-[#64748B] uppercase tracking-wider mb-2">Last 7 days</h3>
                    <div className="grid grid-cols-7 gap-1.5">
                      {week.map(w => {
                        const d = new Date(`${w.key}T00:00:00`);
                        const tone = w.r ? (w.r.late ? 'bg-[#FFF7ED] border-[#FED7AA] text-[#C2410C]' : 'bg-[#E6F9F2] border-[#B9EFDB] text-[#00875A]') : w.sunday ? 'bg-[#F8FAFC] border-[#F1F5F9] text-[#CBD5E1]' : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8]';
                        return (
                          <div key={w.key} title={w.r ? `${fmtDay(w.key)} · ${fmtTime(w.r.loginAt)}${w.r.late ? ` · late ${w.r.lateByMin}m` : ''}` : `${fmtDay(w.key)} · ${w.sunday ? 'Sunday' : 'No login'}`}
                            className={`rounded-lg border px-1 py-1.5 text-center ${tone} ${w.key === date ? 'ring-2 ring-[#00A86B]/30' : ''}`}>
                            <div className="text-[10px] font-semibold opacity-80">{d.toLocaleDateString('en-IN', { weekday: 'short' })}</div>
                            <div className="text-[11px] font-bold tabular-nums leading-tight mt-0.5">{w.r ? fmtTime(w.r.loginAt).replace(' am', 'a').replace(' pm', 'p') : w.sunday ? 'Off' : '—'}</div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  <section>
                    <h3 className="text-[12px] font-bold text-[#64748B] uppercase tracking-wider mb-3">Timeline · {fmtDay(date)}</h3>
                    {drawerEvents.length === 0 ? (
                      <p className="text-[12.5px] text-[#94A3B8]">No activity on this day.</p>
                    ) : (
                      <ol className="relative ml-2 border-l border-[#E2E8F0]">
                        {[...drawerEvents].sort((a, b) => a.at.localeCompare(b.at)).map(e => {
                          const m = TYPE_META[e.type];
                          return (
                            <li key={e.id} className="relative pl-5 pb-3.5 last:pb-0">
                              <span className={`absolute -left-[11px] top-0 w-[22px] h-[22px] rounded-full flex items-center justify-center ring-4 ring-white ${m.cls}`}><m.icon className="w-3 h-3" /></span>
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-[12.5px] text-[#0F172A]">{e.label}</span>
                                <span className="text-[11.5px] text-[#94A3B8] tabular-nums shrink-0">{fmtTime(e.at)}</span>
                              </div>
                              {e.path && <div className="text-[11px] text-[#94A3B8] font-mono truncate">{e.path}</div>}
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </section>
                </div>
                <div className="px-5 py-3 border-t border-[#F1F5F9] text-[11.5px] text-[#94A3B8] flex items-center gap-1.5 shrink-0">
                  <Monitor className="w-3.5 h-3.5" /> {viewing.device} · {viewing.sessions} login{viewing.sessions === 1 ? '' : 's'} on this day
                </div>
              </motion.aside>
            </div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </AdminLayout>
  );
}
