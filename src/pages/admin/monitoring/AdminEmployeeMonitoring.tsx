import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft, ChevronRight, Download, RefreshCw, Search, X, User, Clock, CheckCircle2, AlarmClock, Activity,
  Monitor, Users, Timer, MessageSquare, Settings, LogIn, LogOut, Eye, Moon, Sun, FileText, CalendarDays, AlertTriangle,
  Wifi, WifiOff, BarChart3, Save, Info, Loader2, Sparkles,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { AdminLayout } from '../../../components/admin/layout/AdminLayout';
import { AdvancedReports } from './advanced/AdvancedReports';
import { StatusRibbon } from '../../../components/ui/StatusRibbon';
import { Toast } from '../../../components/ui/Toast';
import { useToast } from '../../../hooks/useToast';
import {
  monitorApi, istDay, shiftDay, fmtTime, fmtDay, fmtDuration, fmtLate, fmtClock, fmtMinuteOfDay, WEEKDAYS, TEAM_LABEL,
  type ActivityEvent, type ActivityType, type DaySummary, type EmployeeDetail, type LiveState, type MonitorSettings,
  type Overview, type OverviewRow, type Report,
} from '../../../services/employeeMonitor';

/* System → Employee Monitoring (platform admin only). Live data from the backend (monitoring/employee/):
   who is working right now, when each person started (late after the start time), how long they were active
   and idle, what they opened, and a range report. Settings: start time, grace, idle limit, working days,
   target hours. */

type Tab = 'attendance' | 'activity' | 'report' | 'advanced';
type StatusFilter = 'all' | 'online' | 'late' | 'absent';

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
const errText = (e: unknown, fallback: string) => {
  const m = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
  return m || fallback;
};
/** Minutes since 00:00 India time. */
const istMinutes = (iso: string) => { const d = new Date(Date.parse(iso) + 5.5 * 3600000); return d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60; };

function downloadCsv(name: string, rows: (string | number)[][]) {
  const esc = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // never let a cell run as a spreadsheet formula
    return `"${s.replace(/"/g, '""')}"`;
  };
  const blob = new Blob(['\uFEFF' + rows.map(r => r.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

const TYPE_META: Record<ActivityType, { label: string; icon: typeof LogIn; cls: string }> = {
  login: { label: 'Login', icon: LogIn, cls: 'bg-[#E6F9F2] text-[#00875A]' },
  page_view: { label: 'Page opened', icon: Eye, cls: 'bg-[#EEF2FF] text-[#4338CA]' },
  late_alert: { label: 'Late alert', icon: AlarmClock, cls: 'bg-[#FFF7ED] text-[#C2410C]' },
  late_reason: { label: 'Late reason', icon: MessageSquare, cls: 'bg-[#FFF7ED] text-[#C2410C]' },
  idle: { label: 'Went idle', icon: Moon, cls: 'bg-[#F1F5F9] text-[#475569]' },
  return: { label: 'Back', icon: Sun, cls: 'bg-[#F0FDF4] text-[#15803D]' },
  logout: { label: 'Logout', icon: LogOut, cls: 'bg-[#FEF2F2] text-[#B91C1C]' },
};

function TypePill({ type }: { type: ActivityType }) {
  const m = TYPE_META[type] || TYPE_META.page_view;
  return <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${m.cls}`}><m.icon className="w-3 h-3" />{m.label}</span>;
}

const LIVE_META: Record<LiveState, { label: string; dot: string; cls: string }> = {
  active: { label: 'Active', dot: 'bg-[#22C55E]', cls: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]' },
  idle: { label: 'Idle', dot: 'bg-[#F59E0B]', cls: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]' },
  offline: { label: 'Offline', dot: 'bg-[#CBD5E1]', cls: 'bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]' },
};
function LiveBadge({ live }: { live: LiveState }) {
  const m = LIVE_META[live];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11.5px] font-semibold whitespace-nowrap ${m.cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${m.dot} ${live === 'active' ? 'animate-pulse' : ''}`} />{m.label}
    </span>
  );
}

function StartPill({ day, workDay }: { day: DaySummary | null; workDay: boolean }) {
  if (!day?.firstActiveAt) {
    return workDay
      ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-[11.5px] font-semibold whitespace-nowrap"><X className="w-3 h-3" />Absent</span>
      : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#64748B] text-[11.5px] font-semibold whitespace-nowrap">Off day</span>;
  }
  if (day.offDay) return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF2FF] text-[#4338CA] text-[11.5px] font-semibold whitespace-nowrap">Worked on off day</span>;
  return day.late ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFF7ED] text-[#C2410C] text-[11.5px] font-semibold whitespace-nowrap"><AlarmClock className="w-3 h-3" />Late · {fmtLate(day.lateByMin)}</span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F9F2] text-[#00875A] text-[11.5px] font-semibold whitespace-nowrap"><CheckCircle2 className="w-3 h-3" />On time</span>
  );
}

function ActiveBar({ sec, targetHours }: { sec: number; targetHours: number }) {
  const pct = Math.min(100, Math.round((sec / (targetHours * 3600)) * 100));
  return (
    <div className="min-w-[120px]">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[12.5px] font-semibold text-[#0F172A] tabular-nums">{fmtDuration(sec)}</span>
        <span className="text-[10.5px] text-[#94A3B8] tabular-nums">{pct}%</span>
      </div>
      <div className="mt-1 h-1.5 rounded-full bg-[#F1F5F9] overflow-hidden">
        <div className={`h-full rounded-full ${pct >= 100 ? 'bg-[#00A86B]' : pct >= 60 ? 'bg-[#34D399]' : 'bg-[#F59E0B]'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Th({ icon: Icon, children, className = '' }: { icon: typeof User; children: React.ReactNode; className?: string }) {
  return <th className={`py-2 px-3 whitespace-nowrap ${className}`}><div className={`flex items-center gap-1 ${className.includes('text-center') ? 'justify-center' : ''}`}><Icon className="w-3.5 h-3.5 shrink-0" /><span>{children}</span></div></th>;
}

function Empty({ icon: Icon, title, text }: { icon: typeof Clock; title: string; text: string }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-16">
      <div className="w-14 h-14 rounded-full bg-[#F0FDF4] flex items-center justify-center mb-4"><Icon className="w-7 h-7 text-[#00A86B]" /></div>
      <p className="text-[15px] font-semibold text-[#0F172A] mb-1">{title}</p>
      <p className="text-[13px] text-[#64748B] max-w-[420px]">{text}</p>
    </div>
  );
}

function ErrorBox({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-16">
      <div className="w-14 h-14 rounded-full bg-[#FEF2F2] flex items-center justify-center mb-4"><AlertTriangle className="w-7 h-7 text-[#DC2626]" /></div>
      <p className="text-[15px] font-semibold text-[#0F172A] mb-1">Could not load</p>
      <p className="text-[13px] text-[#64748B] max-w-[460px]">{text}</p>
      <button onClick={onRetry} className="mt-4 h-9 px-4 rounded-full border border-[#E2E8F0] text-[12.5px] font-semibold text-[#334155] hover:border-[#00A86B] hover:text-[#00A86B]">Try again</button>
    </div>
  );
}

/** The day as a bar: green = active, amber = idle, empty = offline. */
function DayTimeline({ seg, live }: { seg: NonNullable<DaySummary['seg']>; live: LiveState | null }) {
  if (!seg.length) return <p className="text-[12.5px] text-[#94A3B8]">No working time recorded on this day.</p>;
  const first = Math.min(...seg.map(s => istMinutes(s.s)));
  const last = Math.max(...seg.map(s => (Date.parse(s.e) - Date.parse(s.s)) / 60000 + istMinutes(s.s)));
  const startH = Math.max(0, Math.min(8, Math.floor(first / 60)));
  const endH = Math.min(24, Math.max(20, Math.ceil(last / 60)));
  const span = (endH - startH) * 60;
  const pos = (min: number) => `${Math.max(0, Math.min(100, ((min - startH * 60) / span) * 100))}%`;
  const hours = Array.from({ length: endH - startH + 1 }, (_, i) => startH + i).filter((h, i, a) => (a.length > 14 ? h % 2 === 0 : true));
  return (
    <div>
      <div className="relative h-7 rounded-lg bg-[#F1F5F9] overflow-hidden">
        {seg.map((s, i) => {
          const a = istMinutes(s.s);
          const len = Math.max(0.5, (Date.parse(s.e) - Date.parse(s.s)) / 60000);
          return (
            <div key={i} title={`${s.st === 'active' ? 'Active' : 'Idle'} · ${fmtTime(s.s)} – ${fmtTime(s.e)} (${fmtDuration(len * 60)})`}
              className={`absolute top-0 bottom-0 ${s.st === 'active' ? 'bg-[#22C55E]' : 'bg-[#FBBF24]'}`}
              style={{ left: pos(a), width: `${Math.max(0.25, (len / span) * 100)}%` }} />
          );
        })}
        {live && live !== 'offline' && <div className="absolute top-0 bottom-0 w-0.5 bg-[#0F172A]" style={{ left: pos(istMinutes(new Date().toISOString())) }} title="Now" />}
      </div>
      <div className="relative h-4 mt-1">
        {hours.map(h => (
          <span key={h} className="absolute text-[10px] text-[#94A3B8] -translate-x-1/2 tabular-nums" style={{ left: pos(h * 60) }}>
            {h === 0 || h === 24 ? '12a' : h === 12 ? '12p' : h > 12 ? `${h - 12}p` : `${h}a`}
          </span>
        ))}
      </div>
      <div className="flex items-center gap-3 mt-1.5 text-[11px] text-[#64748B]">
        <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#22C55E]" />Active</span>
        <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#FBBF24]" />Idle (panel open, no input)</span>
        <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#F1F5F9] border border-[#E2E8F0]" />Offline</span>
      </div>
    </div>
  );
}

// ─── Settings ───────────────────────────────────────────────────────────────────────────────────────
function SettingsModal({ onClose, onSaved, showToast }: { onClose: () => void; onSaved: () => void; showToast: (t: 'success' | 'error' | 'info', s: string) => void }) {
  const [s, setS] = useState<MonitorSettings | null>(null);
  const [storage, setStorage] = useState<Overview['storage'] | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    monitorApi.settings().then(r => { setS(r.settings); setStorage(r.storage); }).catch(e => setErr(errText(e, 'Could not load the settings.')));
  }, []);
  const save = async () => {
    if (!s) return;
    if (!s.workDays.length) { setErr('Choose at least one working day.'); return; }
    setSaving(true); setErr('');
    try {
      const r = await monitorApi.saveSettings(s);
      showToast('success', r.message || 'Settings saved');
      onSaved(); onClose();
    } catch (e) { setErr(errText(e, 'Could not save the settings.')); } finally { setSaving(false); }
  };
  const field = 'h-9 w-full px-3 rounded-xl border border-[#E2E8F0] text-[13px] text-[#0F172A] focus:outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10';
  return createPortal(
    <div className="qp-jakarta fixed inset-0 z-[950] flex items-center justify-center p-4">
      <motion.div className="absolute inset-0 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} />
      <motion.div role="dialog" aria-modal="true" aria-label="Monitoring settings" className="relative w-full max-w-[460px] bg-white rounded-2xl shadow-2xl"
        initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <div className="px-5 py-4 border-b border-[#F1F5F9] flex items-center justify-between">
          <h2 className="text-[15px] font-bold text-[#0F172A] flex items-center gap-2"><Settings className="w-4 h-4 text-[#00A86B]" />Monitoring settings</h2>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center text-[#94A3B8] hover:bg-[#F1F5F9]"><X className="w-4 h-4" /></button>
        </div>
        {!s ? (
          <div className="p-8 text-center text-[13px] text-[#64748B]">{err || <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#00A86B]" />}</div>
        ) : (
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[12px] font-semibold text-[#334155]">Start time</span>
                <input type="time" value={s.officeStart} onChange={e => e.target.value && setS({ ...s, officeStart: e.target.value })} className={`${field} mt-1`} />
              </label>
              <label className="block">
                <span className="text-[12px] font-semibold text-[#334155]">Grace (minutes)</span>
                <input type="number" min={0} max={120} value={s.graceMinutes} onChange={e => setS({ ...s, graceMinutes: Math.max(0, Math.min(120, Number(e.target.value) || 0)) })} className={`${field} mt-1`} />
              </label>
              <label className="block">
                <span className="text-[12px] font-semibold text-[#334155]">Idle after (minutes)</span>
                <input type="number" min={2} max={30} value={s.idleMinutes} onChange={e => setS({ ...s, idleMinutes: Number(e.target.value) || 2 })} className={`${field} mt-1`} />
              </label>
              <label className="block">
                <span className="text-[12px] font-semibold text-[#334155]">Target active hours / day</span>
                <input type="number" min={1} max={14} step={0.5} value={s.targetHours} onChange={e => setS({ ...s, targetHours: Number(e.target.value) || 1 })} className={`${field} mt-1`} />
              </label>
            </div>
            <div>
              <span className="text-[12px] font-semibold text-[#334155]">Working days</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {WEEKDAYS.map((d, i) => {
                  const on = s.workDays.includes(i);
                  return (
                    <button key={d} type="button" onClick={() => setS({ ...s, workDays: on ? s.workDays.filter(x => x !== i) : [...s.workDays, i].sort() })}
                      className={`h-8 px-3 rounded-full border text-[12px] font-semibold transition-colors ${on ? 'border-[#00A86B] bg-[#E6F9F2] text-[#00875A]' : 'border-[#E2E8F0] text-[#94A3B8]'}`}>{d}</button>
                  );
                })}
              </div>
            </div>
            <p className="text-[11.5px] text-[#64748B] leading-relaxed bg-[#F8FAFC] rounded-xl px-3 py-2.5 flex gap-2">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#94A3B8]" />
              <span>A first activity after {fmtClock(s.officeStart)}{s.graceMinutes ? ` + ${s.graceMinutes} min` : ''} on a working day is late. "Idle" = panel open with no mouse / keyboard / scroll for {s.idleMinutes} min. Changes apply from now on; past days keep how they were marked.
                {storage && <> Attendance is kept {storage.dayRetentionDays} days, page-by-page activity {storage.eventRetentionDays} days. Logs database {Math.round(storage.usage * 100)}% full.</>}
              </span>
            </p>
            {err && <p className="text-[12px] text-[#B91C1C]">{err}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button onClick={onClose} className="h-9 px-4 rounded-full border border-[#E2E8F0] text-[12.5px] font-semibold text-[#475569]">Cancel</button>
              <button onClick={save} disabled={saving} className="h-9 px-4 rounded-full bg-[#00A86B] hover:bg-[#00875A] disabled:opacity-60 text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5">
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}Save
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>,
    document.body,
  );
}

// ─── One employee (drawer) ──────────────────────────────────────────────────────────────────────────
function EmployeeDrawer({ id, date, onClose }: { id: string; date: string; onClose: () => void }) {
  const [data, setData] = useState<EmployeeDetail | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => {
    monitorApi.employee(id, date, 7).then(d => { setData(d); setErr(''); }).catch(e => setErr(errText(e, 'Could not load this employee.')));
  }, [id, date]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (date !== istDay()) return;
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, 30000);
    return () => window.clearInterval(t);
  }, [date, load]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);

  const emp = data?.employee;
  const day = data?.day;
  const maxWeek = Math.max(1, ...(data?.days || []).map(d => d.day?.activeSec || 0), (data?.settings.targetHours || 8) * 3600);

  return createPortal(
    <div className="qp-jakarta">
      <motion.div className="fixed inset-0 z-[900] bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.aside role="dialog" aria-modal="true" aria-label="Employee activity"
        className="fixed z-[901] bg-white flex flex-col shadow-2xl inset-x-0 bottom-0 max-h-[90vh] rounded-t-2xl md:inset-y-0 md:left-auto md:right-0 md:w-[520px] md:max-h-none md:rounded-none"
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'tween', duration: 0.25 }}>
        <div className="px-5 py-4 border-b border-[#F1F5F9] flex items-center gap-3 shrink-0">
          <span className="w-11 h-11 rounded-full bg-gradient-to-br from-[#00A86B] to-[#00875A] text-white text-[14px] font-bold flex items-center justify-center shrink-0">{emp ? initials(emp.name) : '…'}</span>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-bold text-[#0F172A] truncate flex items-center gap-2">{emp?.name || 'Loading…'}{data?.live && <LiveBadge live={data.live} />}</div>
            <div className="text-[12px] text-[#64748B] truncate">{emp ? `${TEAM_LABEL(emp.team)}${emp.employeeCode ? ` · ${emp.employeeCode}` : ''} · ${emp.email}` : ''}</div>
          </div>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center text-[#94A3B8] hover:bg-[#F1F5F9]"><X className="w-4 h-4" /></button>
        </div>
        {err ? <ErrorBox text={err} onRetry={load} /> : !data ? (
          <div className="flex-1 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#00A86B]" /></div>
        ) : (
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {([
                ['Started', fmtTime(day?.firstActiveAt), day?.late ? 'late' : ''],
                ['Last active', fmtTime(day?.lastActiveAt), ''],
                ['Active', fmtDuration(day?.activeSec || 0), 'good'],
                ['Idle', fmtDuration(day?.idleSec || 0), ''],
              ] as const).map(([l, v, tone]) => (
                <div key={l} className={`rounded-xl border px-3 py-2 ${tone === 'late' ? 'border-[#FED7AA] bg-[#FFF7ED]' : 'border-[#E2E8F0]'}`}>
                  <div className="text-[11px] text-[#64748B]">{l}</div>
                  <div className={`text-[13.5px] font-bold tabular-nums ${tone === 'late' ? 'text-[#C2410C]' : tone === 'good' ? 'text-[#00875A]' : 'text-[#0F172A]'}`}>{v}</div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2"><StartPill day={day || null} workDay={data.days[data.days.length - 1]?.workDay ?? true} />
              {day?.lastPage && data.live && data.live !== 'offline' && <span className="text-[12px] text-[#475569]">On <b>{day.lastPage}</b></span>}
            </div>
            {day?.late && <p className="text-[12.5px] text-[#9A3412] bg-[#FFF7ED] rounded-xl px-3.5 py-2.5"><b>Late reason:</b> {day.lateReason || (day.lateAckAt ? 'None given' : 'Not answered yet')}</p>}

            <section>
              <h3 className="text-[12px] font-bold text-[#64748B] uppercase tracking-wider mb-2">Working time · {fmtDay(data.date)}</h3>
              <DayTimeline seg={day?.seg || []} live={data.live} />
            </section>

            <section>
              <h3 className="text-[12px] font-bold text-[#64748B] uppercase tracking-wider mb-2">Last 7 days · active hours</h3>
              <div className="grid grid-cols-7 gap-1.5 items-end">
                {data.days.map(w => {
                  const sec = w.day?.activeSec || 0;
                  const present = Boolean(w.day?.firstActiveAt);
                  const h = Math.max(4, Math.round((sec / maxWeek) * 64));
                  return (
                    <div key={w.date} className="flex flex-col items-center gap-1" title={`${fmtDay(w.date)} · ${present ? `started ${fmtTime(w.day?.firstActiveAt)}${w.day?.late ? ` (late ${fmtLate(w.day.lateByMin)})` : ''} · active ${fmtDuration(sec)}` : w.workDay ? 'Absent' : 'Off day'}`}>
                      <span className="text-[10px] font-semibold text-[#475569] tabular-nums">{present ? fmtDuration(sec) : ''}</span>
                      <div className="w-full h-[68px] flex items-end">
                        <div className={`w-full rounded-md ${!present ? (w.workDay ? 'bg-[#FECACA]' : 'bg-[#F1F5F9]') : w.day?.late ? 'bg-[#FDBA74]' : 'bg-[#34D399]'} ${w.date === data.date ? 'ring-2 ring-[#00A86B]/40' : ''}`} style={{ height: present ? h : 4 }} />
                      </div>
                      <span className="text-[10px] font-semibold text-[#94A3B8]">{new Date(`${w.date}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })}</span>
                      <span className={`text-[10px] tabular-nums ${!present ? (w.workDay ? 'text-[#DC2626]' : 'text-[#CBD5E1]') : w.day?.late ? 'text-[#C2410C]' : 'text-[#00875A]'}`}>
                        {present ? fmtTime(w.day?.firstActiveAt).replace(' am', 'a').replace(' pm', 'p') : w.workDay ? 'Absent' : 'Off'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section>
              <h3 className="text-[12px] font-bold text-[#64748B] uppercase tracking-wider mb-3">Activity · {data.events.length} event{data.events.length === 1 ? '' : 's'}</h3>
              {data.events.length === 0 ? <p className="text-[12.5px] text-[#94A3B8]">No activity on this day.</p> : (
                <ol className="relative ml-2 border-l border-[#E2E8F0]">
                  {data.events.map(e => {
                    const m = TYPE_META[e.type] || TYPE_META.page_view;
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
        )}
        {day && (
          <div className="px-5 py-3 border-t border-[#F1F5F9] text-[11.5px] text-[#94A3B8] flex items-center gap-1.5 shrink-0">
            <Monitor className="w-3.5 h-3.5 shrink-0" /><span className="truncate">{day.device || 'Unknown device'} · {day.logins} login{day.logins === 1 ? '' : 's'} · {day.pages} pages{day.ips.length ? ` · IP ${day.ips.join(', ')}` : ''}</span>
          </div>
        )}
      </motion.aside>
    </div>,
    document.body,
  );
}

// ─── Activity log tab ───────────────────────────────────────────────────────────────────────────────
function ActivityTab({ date, staff, q, onOpen }: { date: string; staff: { id: string; name: string }[]; q: string; onOpen: (id: string) => void }) {
  const [emp, setEmp] = useState('');
  const [type, setType] = useState<'' | ActivityType>('');
  const [rows, setRows] = useState<ActivityEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [doneKey, setDoneKey] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [err, setErr] = useState('');
  const [exporting, setExporting] = useState(false);
  const [debouncedQ, setDebouncedQ] = useState(q);
  useEffect(() => { const t = window.setTimeout(() => setDebouncedQ(q), 400); return () => window.clearTimeout(t); }, [q]);
  const req = useRef(0);

  const key = `${date}|${emp}|${type}|${debouncedQ.trim()}`;
  const loading = doneKey !== key || loadingMore;
  const load = useCallback((p: number) => {
    const n = ++req.current;
    return monitorApi.events({ date, employeeId: emp || undefined, type: type || undefined, q: debouncedQ.trim() || undefined, page: p, limit: 200 })
      .then(r => { if (n !== req.current) return; setRows(prev => (p === 1 ? r.events : [...prev, ...r.events])); setTotal(r.total); setPage(p); setErr(''); })
      .catch(e => { if (n === req.current) setErr(errText(e, 'Could not load the activity log.')); })
      .finally(() => { if (n === req.current) { setDoneKey(`${date}|${emp}|${type}|${debouncedQ.trim()}`); setLoadingMore(false); } });
  }, [date, emp, type, debouncedQ]);
  useEffect(() => { load(1); }, [load]);

  const exportAll = async () => {
    setExporting(true);
    try {
      const all: ActivityEvent[] = [];
      for (let p = 1; p <= 20; p++) {
        const r = await monitorApi.events({ date, employeeId: emp || undefined, type: type || undefined, q: debouncedQ.trim() || undefined, page: p, limit: 500 });
        all.push(...r.events);
        if (all.length >= r.total || !r.events.length) break;
      }
      downloadCsv(`employee-activity-${date}.csv`, [['Time', 'Employee', 'Type', 'Activity', 'Page', 'Device', 'IP'],
        ...all.map(e => [new Date(e.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }), e.name || '', TYPE_META[e.type]?.label || e.type, e.label, e.path, e.device, e.ip])]);
    } catch { /* the table shows the error state */ } finally { setExporting(false); }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 px-3 md:px-6 py-2 border-b border-[#F1F5F9] shrink-0">
        <select value={emp} onChange={e => setEmp(e.target.value)} className="h-9 pl-3.5 pr-8 rounded-full border border-[#E2E8F0] bg-white text-[12.5px] font-semibold text-[#334155] focus:outline-none focus:border-[#00A86B]">
          <option value="">All employees</option>
          {staff.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
        <select value={type} onChange={e => setType(e.target.value as '' | ActivityType)} className="h-9 pl-3.5 pr-8 rounded-full border border-[#E2E8F0] bg-white text-[12.5px] font-semibold text-[#334155] focus:outline-none focus:border-[#00A86B]">
          <option value="">All activity</option>
          {(Object.keys(TYPE_META) as ActivityType[]).map(t => <option key={t} value={t}>{TYPE_META[t].label}</option>)}
        </select>
        <span className="text-[12px] text-[#94A3B8]">{total} event{total === 1 ? '' : 's'}</span>
        <button onClick={exportAll} disabled={exporting || !total} className="ml-auto h-8 px-3 rounded-full border border-[#E2E8F0] text-[12px] font-semibold text-[#475569] hover:border-[#00A86B] hover:text-[#00A86B] disabled:opacity-50 inline-flex items-center gap-1.5">
          {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}Export CSV
        </button>
      </div>
      {err ? <ErrorBox text={err} onRetry={() => { setErr(''); load(1); }} /> : doneKey !== key ? (
        <div className="flex-1 flex items-center justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-[#00A86B]" /></div>
      ) : !rows.length ? <Empty icon={Activity} title="No activity" text="Nothing matches on this day." /> : (
        <div className="md:flex-1 md:min-h-0 md:overflow-auto">
          <table className="hidden md:table w-full text-left border-collapse min-w-[900px]">
            <thead className="sticky top-0 z-40 bg-[#E6F9F2] shadow-sm">
              <tr className="text-xs leading-[18px] font-medium text-[#64748B] capitalize border border-[#B9EFDB]">
                <Th icon={Clock} className="pl-6">Time</Th><Th icon={User}>Employee</Th><Th icon={Activity}>Type</Th><Th icon={FileText}>Activity</Th><Th icon={Monitor}>Page</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e, i) => (
                <tr key={e.id} className={`border-b border-[#E2E8F0] ${i % 2 === 0 ? 'bg-white' : 'bg-[#FAFBFD]'}`}>
                  <td className="py-2.5 pl-6 pr-3 text-[12.5px] font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">{fmtTime(e.at)}</td>
                  <td className="p-2.5 text-[12.5px] text-[#334155] whitespace-nowrap">
                    <button onClick={() => e.employeeId && onOpen(e.employeeId)} className="inline-flex items-center gap-2 hover:text-[#00A86B]">
                      <span className="w-6 h-6 rounded-full bg-[#E6F9F2] text-[#00875A] text-[10px] font-bold flex items-center justify-center">{initials(e.name || '')}</span>{e.name}
                    </button>
                  </td>
                  <td className="p-2.5"><TypePill type={e.type} /></td>
                  <td className="p-2.5 text-[12.5px] text-[#334155]">{e.label}</td>
                  <td className="p-2.5 text-[12px] text-[#94A3B8] font-mono">{e.path || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="md:hidden p-2 space-y-1.5 bg-[#F8FAFC]">
            {rows.map(e => (
              <li key={e.id} className="bg-white rounded-xl border border-[#E2E8F0] px-3 py-2.5 flex items-start gap-2.5">
                <span className="text-[11.5px] font-semibold text-[#0F172A] tabular-nums w-[58px] shrink-0 pt-0.5">{fmtTime(e.at)}</span>
                <div className="min-w-0 flex-1"><div className="text-[12.5px] text-[#0F172A] truncate">{e.label}</div><div className="text-[11.5px] text-[#94A3B8] truncate">{e.name}</div></div>
                <TypePill type={e.type} />
              </li>
            ))}
          </ul>
          {rows.length < total && (
            <div className="text-center py-3">
              <button onClick={() => { setLoadingMore(true); load(page + 1); }} disabled={loading} className="h-8 px-4 rounded-full border border-[#E2E8F0] text-[12px] font-semibold text-[#475569] hover:border-[#00A86B] hover:text-[#00A86B] disabled:opacity-50">
                {loading ? 'Loading…' : `Load more (${total - rows.length} left)`}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

// ─── Report tab ─────────────────────────────────────────────────────────────────────────────────────
function ReportTab({ q, onOpen }: { q: string; onOpen: (id: string) => void }) {
  const today = istDay();
  const [from, setFrom] = useState(shiftDay(today, -6));
  const [to, setTo] = useState(today);
  const [data, setData] = useState<Report | null>(null);
  const [doneKey, setDoneKey] = useState('');
  const [err, setErr] = useState('');
  const loading = doneKey !== `${from}|${to}`;
  const load = useCallback(() => {
    monitorApi.report(from, to).then(r => { setData(r); setErr(''); }).catch(e => setErr(errText(e, 'Could not build the report.'))).finally(() => setDoneKey(`${from}|${to}`));
  }, [from, to]);
  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (data?.employees || []).filter(r => !t || `${r.name} ${r.email} ${r.team} ${r.employeeCode}`.toLowerCase().includes(t));
  }, [data, q]);
  const presets: [string, () => void][] = [
    ['7 days', () => { setFrom(shiftDay(today, -6)); setTo(today); }],
    ['30 days', () => { setFrom(shiftDay(today, -29)); setTo(today); }],
    ['This month', () => { setFrom(`${today.slice(0, 8)}01`); setTo(today); }],
  ];
  const exportCsv = () => data && downloadCsv(`employee-report-${data.from}-to-${data.to}.csv`, [
    ['Employee', 'Employee ID', 'Email', 'Team', 'Days present', 'Days absent', 'Late days', 'Avg late (min)', 'Avg start', 'Total active', 'Avg active / day', `Days below ${data.settings.targetHours}h`, 'Total idle', 'Pages opened'],
    ...rows.map(r => [r.name, r.employeeCode, r.email, TEAM_LABEL(r.team), r.daysPresent, r.daysAbsent, r.lateDays, r.avgLateMin, fmtMinuteOfDay(r.avgStartMin), fmtDuration(r.activeSec), fmtDuration(r.avgActiveSec), r.daysBelowTarget, fmtDuration(r.idleSec), r.pages]),
  ]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 px-3 md:px-6 py-2 border-b border-[#F1F5F9] shrink-0">
        <div className="flex items-center gap-1.5 text-[12.5px] text-[#475569]">
          <input type="date" value={from} max={to} onChange={e => e.target.value && setFrom(e.target.value)} className="h-9 px-3 rounded-full border border-[#E2E8F0] text-[12.5px]" aria-label="From" />
          <span>to</span>
          <input type="date" value={to} min={from} max={today} onChange={e => e.target.value && setTo(e.target.value)} className="h-9 px-3 rounded-full border border-[#E2E8F0] text-[12.5px]" aria-label="To" />
        </div>
        <div className="flex gap-1">{presets.map(([l, f]) => <button key={l} onClick={f} className="h-8 px-3 rounded-full bg-[#F1F5F9] text-[12px] font-semibold text-[#475569] hover:bg-[#E2E8F0]">{l}</button>)}</div>
        {data && <span className="text-[12px] text-[#94A3B8]">{data.workDays} working day{data.workDays === 1 ? '' : 's'}{data.from !== from ? ` · capped to ${fmtDay(data.from)}` : ''}</span>}
        <button onClick={exportCsv} disabled={!rows.length} className="ml-auto h-8 px-3 rounded-full border border-[#E2E8F0] text-[12px] font-semibold text-[#475569] hover:border-[#00A86B] hover:text-[#00A86B] disabled:opacity-50 inline-flex items-center gap-1.5"><Download className="w-3.5 h-3.5" />Export CSV</button>
      </div>
      {err ? <ErrorBox text={err} onRetry={() => { setErr(''); load(); }} /> : loading ? (
        <div className="flex-1 flex items-center justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-[#00A86B]" /></div>
      ) : !rows.length ? <Empty icon={BarChart3} title="No employees" text="No staff match the search." /> : (
        <div className="md:flex-1 md:min-h-0 md:overflow-auto">
          <table className="w-full text-left border-collapse min-w-[1000px]">
            <thead className="sticky top-0 z-40 bg-[#E6F9F2] shadow-sm">
              <tr className="text-xs leading-[18px] font-medium text-[#64748B] capitalize border border-[#B9EFDB]">
                <Th icon={User} className="pl-6">Employee</Th>
                <Th icon={CheckCircle2} className="text-center">Present</Th>
                <Th icon={X} className="text-center">Absent</Th>
                <Th icon={AlarmClock} className="text-center">Late days</Th>
                <Th icon={LogIn}>Avg start</Th>
                <Th icon={Timer}>Avg active / day</Th>
                <Th icon={Activity}>Total active</Th>
                <Th icon={Moon}>Total idle</Th>
                <Th icon={AlertTriangle} className="text-center">Below {data?.settings.targetHours}h</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.employeeId} className={`border-b border-[#E2E8F0] hover:bg-[#F8FAFC] ${i % 2 === 0 ? 'bg-white' : 'bg-[#FAFBFD]'}`}>
                  <td className="py-2.5 pl-6 pr-3">
                    <button onClick={() => onOpen(r.employeeId)} className="text-left">
                      <span className="block text-[13px] font-semibold text-[#0F172A] hover:text-[#00A86B]">{r.name}{r.removed && <span className="ml-1.5 text-[10.5px] font-medium text-[#94A3B8]">(removed)</span>}</span>
                      <span className="block text-[11.5px] text-[#94A3B8]">{TEAM_LABEL(r.team)}{r.employeeCode ? ` · ${r.employeeCode}` : ''}</span>
                    </button>
                  </td>
                  <td className="p-2.5 text-center text-[12.5px] font-semibold text-[#0F172A] tabular-nums">{r.daysPresent}</td>
                  <td className={`p-2.5 text-center text-[12.5px] font-semibold tabular-nums ${r.daysAbsent ? 'text-[#DC2626]' : 'text-[#94A3B8]'}`}>{r.daysAbsent}</td>
                  <td className={`p-2.5 text-center text-[12.5px] font-semibold tabular-nums ${r.lateDays ? 'text-[#C2410C]' : 'text-[#94A3B8]'}`}>{r.lateDays}{r.lateDays > 0 && <span className="block text-[10.5px] font-medium">avg {fmtLate(r.avgLateMin)}</span>}</td>
                  <td className="p-2.5 text-[12.5px] text-[#334155] tabular-nums whitespace-nowrap">{fmtMinuteOfDay(r.avgStartMin)}</td>
                  <td className="p-2.5">{data && <ActiveBar sec={r.avgActiveSec} targetHours={data.settings.targetHours} />}</td>
                  <td className="p-2.5 text-[12.5px] text-[#334155] tabular-nums">{fmtDuration(r.activeSec)}</td>
                  <td className="p-2.5 text-[12.5px] text-[#64748B] tabular-nums">{fmtDuration(r.idleSec)}</td>
                  <td className={`p-2.5 text-center text-[12.5px] font-semibold tabular-nums ${r.daysBelowTarget ? 'text-[#B45309]' : 'text-[#94A3B8]'}`}>{r.daysBelowTarget}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[11.5px] text-[#94A3B8] px-6 py-3">Absent = working days with no activity (today counts until they start). Below target = finished working days with less active time than the target; today is not counted.</p>
        </div>
      )}
    </>
  );
}

// ─── Page ───────────────────────────────────────────────────────────────────────────────────────────
export function AdminEmployeeMonitoring() {
  const today = istDay();
  const [date, setDate] = useState(today);
  const [sp, setSp] = useSearchParams();
  const [tab, setTabState] = useState<Tab>(() => (sp.get('view') === 'advanced' ? 'advanced' : 'attendance'));
  // the sidebar's "Advanced Reports" link (…?view=advanced) opens that tab even when the page is already open
  const viewParam = sp.get('view');
  const [seenView, setSeenView] = useState(viewParam);
  if (viewParam !== seenView) { setSeenView(viewParam); if (viewParam === 'advanced') setTabState('advanced'); }
  // Advanced reports keep their filters in the URL (shareable); the other tabs don't.
  const setTab = (t: Tab) => {
    setTabState(t);
    setSp(prev => {
      const n = new URLSearchParams(prev);
      if (t === 'advanced') n.set('view', 'advanced');
      else [...n.keys()].filter(k => k === 'view' || k.startsWith('r_') || k.startsWith('c_')).forEach(k => n.delete(k));
      return n;
    }, { replace: true });
  };
  const adv = tab === 'advanced';
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [data, setData] = useState<Overview | null>(null);
  const [err, setErr] = useState<{ date: string; text: string } | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tick, setTick] = useState(0);
  const { toast, showToast, closeToast } = useToast();
  const req = useRef(0);

  const load = useCallback((quiet = false) => {
    const n = ++req.current;
    return monitorApi.overview(date)
      .then(r => { if (n === req.current) { setData(r); setErr(null); } })
      .catch(e => { if (n === req.current && !quiet) setErr({ date, text: errText(e, 'Could not load employee monitoring.') }); });
  }, [date]);
  const shownErr = err && err.date === date ? err.text : '';
  const loading = !shownErr && (!data || data.date !== date);
  useEffect(() => { load(); }, [load]);

  // today: refresh every 30 s while the page is on screen
  useEffect(() => {
    if (date !== today) return;
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') { load(true); setTick(x => x + 1); } }, 30000);
    return () => window.clearInterval(t);
  }, [date, today, load]);
  const refresh = () => { setSpinning(true); load(true).finally(() => window.setTimeout(() => setSpinning(false), 400)); setTick(x => x + 1); };

  const isToday = data?.date === today;
  const target = data?.settings.targetHours || 8;
  const workDay = data?.workDay ?? true;

  const rows = useMemo(() => {
    const list = data?.employees || [];
    const rank = (r: OverviewRow) => (r.live === 'active' ? 0 : r.live === 'idle' ? 1 : r.day?.firstActiveAt ? 2 : 3);
    return [...list].sort((a, b) => rank(a) - rank(b) || String(a.day?.firstActiveAt || '9').localeCompare(String(b.day?.firstActiveAt || '9')) || a.name.localeCompare(b.name));
  }, [data]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter(r =>
      (status === 'all' ||
        (status === 'online' && (r.live === 'active' || r.live === 'idle')) ||
        (status === 'late' && r.day?.late) ||
        (status === 'absent' && !r.day?.firstActiveAt)) &&
      (!t || `${r.name} ${r.email} ${r.team} ${r.employeeCode}`.toLowerCase().includes(t)));
  }, [rows, q, status]);

  const kpis = useMemo(() => {
    const present = rows.filter(r => r.day?.firstActiveAt);
    const late = present.filter(r => r.day?.late);
    const absent = rows.filter(r => !r.day?.firstActiveAt && r.accountActive);
    const avgActive = present.length ? present.reduce((s, r) => s + (r.day?.activeSec || 0), 0) / present.length : 0;
    const starts = present.map(r => istMinutes(r.day!.firstActiveAt!));
    const avgStart = starts.length ? Math.round(starts.reduce((a, b) => a + b, 0) / starts.length) : null;
    const base = [
      { label: 'Present', value: `${present.length}/${rows.filter(r => r.accountActive).length}`, icon: Users, tone: 'green' },
      { label: `Late (after ${data ? fmtClock(data.settings.officeStart) : '—'})`, value: String(late.length), icon: AlarmClock, tone: 'amber' },
      { label: isToday ? 'Not started' : workDay ? 'Absent' : 'Off day', value: String(absent.length), icon: X, tone: 'red' },
      { label: 'Avg active time', value: fmtDuration(avgActive), icon: Timer, tone: 'green' },
    ];
    if (isToday) {
      return [
        { label: 'Active now', value: String(rows.filter(r => r.live === 'active').length), icon: Wifi, tone: 'green' },
        { label: 'Idle now', value: String(rows.filter(r => r.live === 'idle').length), icon: Moon, tone: 'amber' },
        ...base,
      ];
    }
    return [...base, { label: 'Avg start', value: fmtMinuteOfDay(avgStart), icon: LogIn, tone: 'green' }];
  }, [rows, data, isToday, workDay]);

  const staff = useMemo(() => rows.map(r => ({ id: r.employeeId, name: r.name })).sort((a, b) => a.name.localeCompare(b.name)), [rows]);

  const exportAttendance = () => data && downloadCsv(`attendance-${data.date}.csv`, [
    ['Employee', 'Employee ID', 'Email', 'Team', 'Date', 'Status', 'Started', 'Late by (min)', 'Late reason', 'Active', 'Idle', 'Last active', 'Pages opened', 'Logins', 'Device', 'IP'],
    ...filtered.map(r => [r.name, r.employeeCode, r.email, TEAM_LABEL(r.team), data.date,
      !r.day?.firstActiveAt ? (workDay ? 'Absent' : 'Off day') : r.day.late ? 'Late' : 'On time',
      fmtTime(r.day?.firstActiveAt), r.day?.lateByMin || 0, r.day?.lateReason || '', fmtDuration(r.day?.activeSec || 0), fmtDuration(r.day?.idleSec || 0),
      fmtTime(r.day?.lastActiveAt), r.day?.pages || 0, r.day?.logins || 0, r.day?.device || '', (r.day?.ips || []).join(' ')]),
  ]);

  const kpiTone = (t: string) => (t === 'amber' ? 'bg-[#FFF7ED] text-[#EA580C]' : t === 'red' ? 'bg-[#FEF2F2] text-[#DC2626]' : 'bg-[#F0FDF4] text-[#00A86B]');

  return (
    <AdminLayout>
      <div className="qp-jakarta flex flex-col h-[calc(100vh-72px)] -m-4 md:-m-6 bg-white overflow-hidden" data-tick={tick}>
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-3 md:px-6 py-3 md:py-4 border-b border-[#E2E8F0] shrink-0">
          <div>
            <h1 className="text-[18px] md:text-[20px] leading-[28px] font-extrabold tracking-[-0.02em] text-[#0F172A] flex items-center gap-2">
              Employee Monitoring
              {isToday && <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F0FDF4] text-[#15803D] text-[11px] font-semibold"><span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />Live</span>}
            </h1>
            <p className="text-[12.5px] md:text-[13px] text-[#64748B] mt-0.5">
              Who is working, when they started and how long they were active · start {data ? fmtClock(data.settings.officeStart) : '—'}{data?.settings.graceMinutes ? ` (+${data.settings.graceMinutes} min grace)` : ''} · target {target}h
            </p>
          </div>
          <div className="flex items-center gap-2">
            {tab !== 'report' && !adv && (
              <div className="flex items-center h-9 rounded-full border border-[#E2E8F0] bg-white">
                <button onClick={() => setDate(d => shiftDay(d, -1))} aria-label="Previous day" className="w-9 h-full flex items-center justify-center text-[#64748B] hover:text-[#00A86B]"><ChevronLeft className="w-4 h-4" /></button>
                <label className="relative flex items-center gap-1.5 px-1 text-[12.5px] font-semibold text-[#0F172A] cursor-pointer">
                  <CalendarDays className="w-3.5 h-3.5 text-[#00A86B]" />
                  {date === today ? 'Today' : fmtDay(date)}
                  <input type="date" value={date} max={today} onChange={e => e.target.value && setDate(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" aria-label="Pick a date" />
                </label>
                <button onClick={() => setDate(d => (d < today ? shiftDay(d, 1) : d))} disabled={date >= today} aria-label="Next day" className="w-9 h-full flex items-center justify-center text-[#64748B] hover:text-[#00A86B] disabled:opacity-30"><ChevronRight className="w-4 h-4" /></button>
              </div>
            )}
            {tab === 'attendance' && <button onClick={exportAttendance} title="Export CSV" aria-label="Export CSV" className="w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:border-[#00A86B] hover:text-[#00A86B] transition-colors shrink-0"><Download className="w-4 h-4" /></button>}
            <button onClick={() => setSettingsOpen(true)} title="Settings" aria-label="Settings" className="w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:border-[#00A86B] hover:text-[#00A86B] transition-colors shrink-0"><Settings className="w-4 h-4" /></button>
            <button onClick={refresh} title="Refresh" aria-label="Refresh" className="w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:border-[#00A86B] hover:text-[#00A86B] transition-colors shrink-0"><RefreshCw className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} /></button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden md:flex md:flex-col">
          {data && data.storage.usage >= 0.85 && (
            <div className="mx-3 md:mx-6 mt-3 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FFF7ED] border border-[#FED7AA] text-[12px] text-[#9A3412] shrink-0">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Logs database is {Math.round(data.storage.usage * 100)}% full. Page-by-page activity stops being saved at 90%, attendance at 97%.
            </div>
          )}
          {data && !workDay && tab !== 'report' && !adv && (
            <div className="mx-3 md:mx-6 mt-3 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[12px] text-[#64748B] shrink-0">
              <Info className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" /> {fmtDay(data.date)} is not a working day in the settings, so nobody is late or absent.
            </div>
          )}

          {/* KPIs */}
          {tab !== 'report' && !adv && (
            <div className="px-3 md:px-6 pt-3 md:pt-4 pb-3 shrink-0">
              <div className={`grid grid-cols-2 gap-2 md:gap-3 ${kpis.length > 5 ? 'lg:grid-cols-6' : 'lg:grid-cols-5'}`}>
                {kpis.map((k, i) => (
                  <motion.div key={k.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                    className="rounded-xl border border-[#E2E8F0] px-3 py-2.5 md:px-4 md:py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11.5px] md:text-[12px] font-medium text-[#64748B] leading-tight md:truncate">{k.label}</div>
                      <div className="text-[18px] md:text-[20px] font-bold text-[#0F172A] tabular-nums leading-tight mt-0.5">{data ? k.value : '—'}</div>
                    </div>
                    <span className={`w-8 h-8 md:w-9 md:h-9 rounded-lg flex items-center justify-center shrink-0 ${kpiTone(k.tone)}`}><k.icon className="w-4 h-4" /></span>
                  </motion.div>
                ))}
              </div>
            </div>
          )}

          {/* Tabs + search */}
          <div className="flex flex-col md:flex-row md:items-center gap-2.5 px-3 md:px-6 py-2.5 border-y border-[#F1F5F9] shrink-0">
            <div className="flex gap-1 items-center bg-[#F7FEFC] rounded-full p-1 self-start">
              {([['attendance', 'Attendance', Clock], ['activity', 'Activity log', Activity], ['report', 'Report', BarChart3], ['advanced', 'Advanced reports', Sparkles]] as const).map(([t, l, I]) => (
                <button key={t} onClick={() => setTab(t)}
                  className={`relative px-4 py-1.5 text-[13px] font-semibold rounded-full inline-flex items-center gap-1.5 transition-colors ${tab === t ? 'text-[#00875A]' : 'text-[#64748B] hover:text-[#0F172A]'}`}>
                  {tab === t && <motion.span layoutId="mon-tab" className="absolute inset-0 -z-0 rounded-full bg-white border border-[#B9EFDB] shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                  <I className="w-3.5 h-3.5 relative" /><span className="relative">{l}</span>
                </button>
              ))}
            </div>
            {!adv && <div className="relative md:w-[260px]">
              <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
              <input value={q} onChange={e => setQ(e.target.value)} placeholder={tab === 'activity' ? 'Search employee, page or activity' : 'Search employee, ID or team'}
                className="w-full h-9 pl-9 pr-8 rounded-full border border-[#E2E8F0] bg-white text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10" />
              {q && <button onClick={() => setQ('')} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8]"><X className="w-3.5 h-3.5" /></button>}
            </div>}
            {tab === 'attendance' && (
              <div className="flex items-center gap-1 h-9 p-1 rounded-full bg-[#F1F5F9] self-start md:self-auto overflow-x-auto">
                {([['all', 'All'], ...(isToday ? [['online', 'Online']] : []), ['late', 'Late'], ['absent', isToday ? 'Not started' : 'Absent']] as [StatusFilter, string][]).map(([v, l]) => (
                  <button key={v} onClick={() => setStatus(v)} className={`h-full px-3.5 rounded-full text-[12px] font-semibold whitespace-nowrap transition-colors ${status === v ? 'bg-white shadow-sm text-[#0F172A]' : 'text-[#64748B]'}`}>{l}</button>
                ))}
              </div>
            )}
            {tab === 'attendance' && <span className="md:ml-auto text-[12px] text-[#94A3B8]">{filtered.length} employee{filtered.length === 1 ? '' : 's'} · {fmtDay(date)}</span>}
          </div>

          {/* Body */}
          {adv ? <AdvancedReports showToast={showToast} />
            : tab === 'activity' ? <ActivityTab date={date} staff={staff} q={q} onOpen={setViewing} />
            : tab === 'report' ? <ReportTab q={q} onOpen={setViewing} />
            : shownErr ? <ErrorBox text={shownErr} onRetry={() => { setErr(null); load(); }} />
            : loading ? <div className="flex-1 flex items-center justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-[#00A86B]" /></div>
            : filtered.length === 0 ? (
              <Empty icon={Users} title={rows.length ? 'No employees match' : 'No staff yet'} text={rows.length ? 'Try a different name or status.' : 'Admin-panel employees appear here once they are added under Employees.'} />
            ) : (
              <>
                <div className="hidden md:flex flex-col flex-1 min-h-0 overflow-hidden">
                  <div className="flex-1 overflow-auto">
                    <table className="w-full text-left border-collapse min-w-[1180px]">
                      <thead className="sticky top-0 z-40 bg-[#E6F9F2] shadow-sm">
                        <tr className="text-xs leading-[18px] font-medium text-[#64748B] capitalize border border-[#B9EFDB]">
                          <Th icon={User} className="pl-6">Employee</Th>
                          {isToday && <Th icon={Wifi}>Now</Th>}
                          <Th icon={LogIn}>Started</Th>
                          <Th icon={CheckCircle2}>Status</Th>
                          <Th icon={Timer}>Active (of {target}h)</Th>
                          <Th icon={Moon}>Idle</Th>
                          <Th icon={Activity}>Last active</Th>
                          <Th icon={FileText} className="text-center">Pages</Th>
                          <Th icon={MessageSquare}>Late reason</Th>
                          <Th icon={Settings} className="text-center sticky right-0 bg-[#E6F9F2]">Action</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((r, i) => {
                          const bg = i % 2 === 0 ? 'bg-white' : 'bg-[#FAFBFD]';
                          const d = r.day;
                          return (
                            <tr key={r.employeeId} className={`border-b border-[#E2E8F0] hover:bg-[#F8FAFC] transition-colors ${bg}`}>
                              <td className="py-3 pl-6 pr-3">
                                <button onClick={() => setViewing(r.employeeId)} className="flex items-center gap-2.5 text-left">
                                  <span className="relative w-8 h-8 rounded-full bg-[#E6F9F2] text-[#00875A] text-[11px] font-bold flex items-center justify-center shrink-0">
                                    {initials(r.name)}
                                    {r.live && r.live !== 'offline' && <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${LIVE_META[r.live].dot}`} />}
                                  </span>
                                  <span className="min-w-0">
                                    <span className="block text-[13.5px] font-semibold text-[#0F172A] hover:text-[#00A86B] truncate max-w-[200px]">{r.name}{r.removed && <span className="ml-1.5 text-[10.5px] font-medium text-[#94A3B8]">(removed)</span>}</span>
                                    <span className="block text-[11.5px] text-[#94A3B8] truncate max-w-[220px]">{TEAM_LABEL(r.team)}{r.employeeCode ? ` · ${r.employeeCode}` : ''}</span>
                                  </span>
                                </button>
                              </td>
                              {isToday && (
                                <td className="p-3">
                                  {r.live ? <LiveBadge live={r.live} /> : null}
                                  {r.live && r.live !== 'offline' && d?.lastPage && <div className="text-[11px] text-[#94A3B8] mt-0.5 truncate max-w-[150px]">on {d.lastPage}</div>}
                                  {r.live === 'offline' && d?.loggedOutAt && <div className="text-[11px] text-[#94A3B8] mt-0.5">logged out {fmtTime(d.loggedOutAt)}</div>}
                                </td>
                              )}
                              <td className="p-3 text-[12.5px] font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">{fmtTime(d?.firstActiveAt)}{(d?.logins || 0) > 1 && <span className="ml-1.5 text-[11px] font-medium text-[#94A3B8]">· {d!.logins} logins</span>}</td>
                              <td className="p-3"><StartPill day={d} workDay={workDay} /></td>
                              <td className="p-3">{d?.firstActiveAt ? <ActiveBar sec={d.activeSec} targetHours={target} /> : <span className="text-[12px] text-[#CBD5E1]">—</span>}</td>
                              <td className="p-3 text-[12px] text-[#64748B] tabular-nums">{d ? fmtDuration(d.idleSec) : '—'}</td>
                              <td className="p-3 text-[12px] text-[#475569] tabular-nums whitespace-nowrap">{r.live === 'active' ? <span className="text-[#15803D] font-semibold">Now</span> : fmtTime(d?.lastActiveAt)}</td>
                              <td className="p-3 text-[12.5px] font-semibold text-[#0F172A] tabular-nums text-center">{d?.pages || 0}</td>
                              <td className="p-3 text-[12px] text-[#475569] max-w-[200px]"><span className="block truncate" title={d?.lateReason}>{d?.lateReason || (d?.late ? <span className="text-[#94A3B8]">{d.lateAckAt ? 'None given' : 'Not answered'}</span> : '—')}</span></td>
                              <td className={`p-3 sticky right-0 ${bg}`}>
                                <div className="flex justify-center">
                                  <button onClick={() => setViewing(r.employeeId)} className="h-7 px-3 rounded-full border border-[#E2E8F0] text-[11.5px] font-semibold text-[#475569] hover:border-[#00A86B] hover:text-[#00A86B] inline-flex items-center gap-1 transition-colors"><Activity className="w-3 h-3" />Details</button>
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
                  {filtered.map(r => {
                    const d = r.day;
                    const present = Boolean(d?.firstActiveAt);
                    return (
                      <button key={r.employeeId} onClick={() => setViewing(r.employeeId)} className="relative w-full text-left bg-white rounded-2xl border border-[#E2E8F0] shadow-sm">
                        <StatusRibbon label={!present ? (workDay ? (isToday ? 'Not started' : 'Absent') : 'Off') : d?.late ? 'Late' : 'On time'} color={!present ? '#94A3B8' : d?.late ? '#EA580C' : '#00A86B'} />
                        <div className="pt-7 px-3 pb-3">
                          <div className="flex items-center gap-2.5">
                            <span className="w-9 h-9 rounded-full bg-[#E6F9F2] text-[#00875A] text-[12px] font-bold flex items-center justify-center shrink-0">{initials(r.name)}</span>
                            <div className="min-w-0 flex-1">
                              <div className="text-[13px] font-semibold text-[#0F172A] truncate">{r.name}</div>
                              <div className="text-[11.5px] text-[#94A3B8] truncate">{TEAM_LABEL(r.team)}</div>
                            </div>
                            {r.live && <LiveBadge live={r.live} />}
                          </div>
                          <div className="mt-2 grid grid-cols-3 gap-1.5 text-[11.5px]">
                            <div className="bg-[#F8FAFC] rounded-lg px-2 py-1.5"><div className="text-[#94A3B8]">Started</div><div className="font-semibold text-[#0F172A] tabular-nums">{fmtTime(d?.firstActiveAt)}</div></div>
                            <div className="bg-[#F8FAFC] rounded-lg px-2 py-1.5"><div className="text-[#94A3B8]">Active</div><div className="font-semibold text-[#0F172A] tabular-nums">{fmtDuration(d?.activeSec || 0)}</div></div>
                            <div className="bg-[#F8FAFC] rounded-lg px-2 py-1.5"><div className="text-[#94A3B8]">Idle</div><div className="font-semibold text-[#0F172A] tabular-nums">{fmtDuration(d?.idleSec || 0)}</div></div>
                          </div>
                          {d?.lateReason && <div className="mt-2 text-[11.5px] text-[#9A3412] bg-[#FFF7ED] rounded-lg px-2.5 py-1.5 truncate">Reason: {d.lateReason}</div>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          {tab === 'attendance' && data && (
            <p className="hidden md:flex items-center gap-1.5 px-6 py-2 border-t border-[#F1F5F9] text-[11.5px] text-[#94A3B8] shrink-0">
              {isToday ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {isToday ? 'Updates every 30 seconds. ' : ''}Active = mouse, keyboard or scroll in the panel within {data.settings.idleMinutes} min · Idle = panel open without input · Offline = panel closed, asleep or logged out.
            </p>
          )}
        </div>
      </div>

      <AnimatePresence>
        {viewing && <EmployeeDrawer key={`${viewing}-${date}`} id={viewing} date={tab === 'report' ? today : date} onClose={() => setViewing(null)} />}
      </AnimatePresence>
      <AnimatePresence>
        {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} onSaved={() => load(true)} showToast={showToast} />}
      </AnimatePresence>
      <Toast toast={toast} onClose={closeToast} />
    </AdminLayout>
  );
}
