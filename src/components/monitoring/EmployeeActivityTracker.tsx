import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlarmClock, Check, Clock, ShieldCheck } from 'lucide-react';
import { useAdminTab } from '../../context/AdminUserContext';
import { useEmployeeMonitoringEnabled, activityApi, fmtClock, fmtLate, fmtTime, type TrackerDay } from '../../services/employeeMonitor';
import { getToken } from '../../utils/session';

/* Runs inside the panel of every employee; the SERVER decides who is tracked (QuickPost's own admin-panel
   staff, not sellers' staff, not "login as employee") and answers { tracked: false } for everyone else.
   - first load: records the page and shows the late-login alert if the day started late
   - every page opened is recorded
   - one tab per browser sends a heartbeat every minute: "active" if there was mouse / keyboard / scroll input
     (in any tab of the panel) within the idle limit, else "idle"; the server counts the time
   - after 60 minutes without input the heartbeats stop (shown as offline, idle time stops growing)
   - logging out records "Logged out" */

const BEAT_MS = 60 * 1000;
const TICK_MS = 15 * 1000;
const STOP_AFTER_IDLE_MS = 60 * 60 * 1000;
const LEADER_STALE_MS = 75 * 1000;
const INPUT_KEY = 'qp_emp_last_input';
const LEADER_KEY = 'qp_emp_beat_leader';
const NOTICE_KEY = 'qp_emp_monitor_notice_v1';
const REASONS = ['Traffic', 'Metro / bus delay', 'Doctor appointment', 'Personal work', 'Approved by manager'];

const readNum = (k: string) => { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } };
const writeStr = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } };

function LateLoginAlert({ day, officeStart, onAcknowledge }: { day: TrackerDay; officeStart: string; onAcknowledge: (reason: string) => void }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 1000); return () => window.clearInterval(t); }, []);
  const [reason, setReason] = useState('');
  const [chip, setChip] = useState('');
  const [busy, setBusy] = useState(false);
  const start = fmtClock(officeStart);
  const finalReason = (chip && chip !== 'Other' ? chip : '') + (reason.trim() ? (chip && chip !== 'Other' ? ` — ${reason.trim()}` : reason.trim()) : '');

  return (
    <div className="qp-jakarta fixed inset-0 z-[1200] flex items-center justify-center p-4">
      <motion.div className="absolute inset-0 bg-[#0F172A]/50 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div
        role="alertdialog" aria-modal="true" aria-labelledby="late-title"
        className="relative w-full max-w-[420px] bg-white rounded-2xl shadow-[0_30px_80px_-20px_rgba(15,23,42,0.45)] overflow-hidden"
        initial={{ opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      >
        <div className="h-1 bg-[#F59E0B]" />
        <div className="p-6">
          <div className="flex items-start gap-3.5">
            <motion.span className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 bg-[#FFF7ED] text-[#EA580C]"
              animate={{ rotate: [0, -12, 10, -8, 6, 0] }} transition={{ duration: 0.9, delay: 0.25 }}>
              <AlarmClock className="w-[22px] h-[22px]" />
            </motion.span>
            <div className="min-w-0">
              <h2 id="late-title" className="text-[16px] font-bold text-[#0F172A] leading-tight">Late login recorded</h2>
              <p className="text-[13px] text-[#475569] mt-1 leading-relaxed">
                You started at <b className="text-[#0F172A]">{fmtTime(day.firstActiveAt)}</b>, which is{' '}
                <b className="text-[#C2410C]">{fmtLate(day.lateByMin)}</b> after the {start} start time.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-[#E2E8F0] px-3 py-2">
              <div className="text-[11px] text-[#64748B]">Start time</div>
              <div className="text-[13.5px] font-bold text-[#0F172A] tabular-nums mt-0.5">{start}</div>
            </div>
            <div className="rounded-xl border px-3 py-2 border-[#FED7AA] bg-[#FFF7ED]">
              <div className="text-[11px] text-[#9A3412]">You started</div>
              <div className="text-[13.5px] font-bold tabular-nums mt-0.5 text-[#C2410C]">{fmtTime(day.firstActiveAt)}</div>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] px-3 py-2">
              <div className="text-[11px] text-[#64748B] flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />Current time</div>
              <div className="text-[13.5px] font-bold text-[#0F172A] tabular-nums mt-0.5">{now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })}</div>
            </div>
          </div>
          <p className="mt-2 text-[11.5px] text-[#64748B] flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-[#94A3B8]" />Today: {now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })}</p>

          <div className="mt-4">
            <div className="text-[12px] font-semibold text-[#334155] mb-2">Reason <span className="font-normal text-[#94A3B8]">(optional, shared with your manager)</span></div>
            <div className="flex flex-wrap gap-1.5">
              {[...REASONS, 'Other'].map(r => (
                <button key={r} type="button" onClick={() => setChip(c => (c === r ? '' : r))}
                  className={`h-7 px-3 rounded-full border text-[11.5px] font-semibold transition-colors ${chip === r ? 'border-[#00A86B] bg-[#E6F9F2] text-[#00875A]' : 'border-[#E2E8F0] text-[#64748B] hover:border-[#CBD5E1]'}`}>
                  {r}
                </button>
              ))}
            </div>
            <textarea value={reason} onChange={e => setReason(e.target.value)} maxLength={160} rows={2} placeholder="Add a note (optional)"
              className="mt-2 w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] resize-none focus:outline-none focus:border-[#00A86B] focus:ring-[3px] focus:ring-[#00A86B]/12" />
          </div>

          <p className="mt-3 text-[11.5px] text-[#94A3B8]">Your start time is saved to your attendance. Working time is measured from your activity in this panel (pages, mouse and keyboard).</p>

          <button disabled={busy} onClick={() => { setBusy(true); onAcknowledge(finalReason); }}
            className="mt-4 w-full h-10 rounded-full bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors">
            <Check className="w-4 h-4" /> {finalReason ? 'Submit & continue' : 'I understand'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

/** Off unless the backend switches Employee Monitoring on (services/employeeMonitor.ts useEmployeeMonitoringEnabled). */
export function EmployeeActivityTracker() {
  const on = useEmployeeMonitoringEnabled() === true;
  const { isEmployee, loadingAdminTab } = useAdminTab();
  return on && isEmployee && !loadingAdminTab ? <EmployeeActivityTrackerOn /> : null;
}

function EmployeeActivityTrackerOn() {
  const location = useLocation();
  const [tracked, setTracked] = useState(false);
  const [lateDay, setLateDay] = useState<TrackerDay | null>(null);
  const [officeStart, setOfficeStart] = useState('10:00');
  const [notice, setNotice] = useState(false);
  const idleMs = useRef(5 * 60 * 1000);
  const lastPath = useRef('');
  const token = useRef<string | null>(getToken());

  // start: the server says whether this person is tracked
  useEffect(() => {
    let alive = true;
    const path = location.pathname;
    lastPath.current = path;
    activityApi.start(path).then(r => {
      if (!alive || !r?.tracked) return;
      if (r.settings) { idleMs.current = r.settings.idleMinutes * 60 * 1000; setOfficeStart(r.settings.officeStart); }
      setTracked(true);
      try { if (!localStorage.getItem(NOTICE_KEY)) setNotice(true); } catch { /* storage blocked */ }
      const d = r.day;
      if (d && d.late && !d.lateAckAt) {
        setLateDay(d);
        const k = `qp_emp_late_alert_${d.date}`;
        if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, '1'); activityApi.event('late_alert').catch(() => {}); }
      }
    }).catch(() => { /* backend down: nothing tracked, panel works as usual */ });
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // pages opened (the first one was recorded by start)
  useEffect(() => {
    if (!tracked) return;
    const path = location.pathname;
    if (path === lastPath.current) return;
    lastPath.current = path;
    activityApi.event('page_view', path).catch(() => {});
  }, [tracked, location.pathname]);

  // input (shared by every tab) + heartbeat from one tab
  useEffect(() => {
    if (!tracked) return;
    const tabId = Math.random().toString(36).slice(2);
    let lastWrite = 0;
    let localInput = Date.now();
    let lastSent = 0;
    let prevState: 'active' | 'idle' | 'away' | null = null;
    writeStr(INPUT_KEY, String(localInput));

    const onInput = () => {
      localInput = Date.now();
      if (localInput - lastWrite > 5000) { lastWrite = localInput; writeStr(INPUT_KEY, String(localInput)); }
    };

    const tick = () => {
      const now = Date.now();
      const lastInput = Math.max(localInput, readNum(INPUT_KEY));
      const quiet = now - lastInput;
      const state: 'active' | 'idle' | 'away' = quiet >= STOP_AFTER_IDLE_MS ? 'away' : quiet >= idleMs.current ? 'idle' : 'active';

      // one tab sends: the one that holds the leader mark, or any tab once the mark is stale
      let leader: { tab: string; at: number } | null;
      try { leader = JSON.parse(localStorage.getItem(LEADER_KEY) || 'null'); } catch { leader = null; }
      const iLead = !leader || leader.tab === tabId || now - Number(leader.at || 0) > LEADER_STALE_MS;
      if (!iLead) { prevState = null; return; }
      writeStr(LEADER_KEY, JSON.stringify({ tab: tabId, at: now }));

      if (prevState && prevState !== state) {
        if (state === 'idle' && prevState === 'active') activityApi.event('idle').catch(() => {});
        if (state === 'active' && prevState !== 'active') { activityApi.event('return', lastPath.current).catch(() => {}); lastSent = 0; }
      }
      prevState = state;
      if (state === 'away') return; // no heartbeat: shown as offline, idle time stops
      if (now - lastSent >= BEAT_MS - 2000) {
        lastSent = now;
        activityApi.heartbeat(state, lastPath.current).catch(() => {});
      }
    };

    const onVisible = () => { if (document.visibilityState === 'visible') { onInput(); tick(); } };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
    events.forEach(e => window.addEventListener(e, onInput, { passive: true, capture: true }));
    let lastMove = 0;
    const onMove = () => { const t = Date.now(); if (t - lastMove > 2000) { lastMove = t; onInput(); } };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('visibilitychange', onVisible);
    const t = window.setInterval(tick, TICK_MS);
    const first = window.setTimeout(tick, 2000);
    return () => {
      events.forEach(e => window.removeEventListener(e, onInput, { capture: true }));
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(t);
      window.clearTimeout(first);
      try { const l = JSON.parse(localStorage.getItem(LEADER_KEY) || 'null'); if (l?.tab === tabId) localStorage.removeItem(LEADER_KEY); } catch { /* ignore */ }
    };
  }, [tracked]);

  // logged out: the panel unmounts and the token is gone from storage
  useEffect(() => {
    if (!tracked) return;
    const t = token.current;
    return () => {
      if (t && !getToken()) activityApi.logoutBeacon(t);
    };
  }, [tracked]);

  return createPortal(
    <AnimatePresence>
      {notice && !lateDay && (
        <motion.div key="notice" role="status"
          className="qp-jakarta fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-[380px] z-[1100] bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_20px_50px_-20px_rgba(15,23,42,0.35)] p-4"
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}>
          <div className="flex gap-3">
            <span className="w-9 h-9 rounded-xl bg-[#E6F9F2] text-[#00A86B] flex items-center justify-center shrink-0"><ShieldCheck className="w-[18px] h-[18px]" /></span>
            <div className="min-w-0">
              <div className="text-[13.5px] font-bold text-[#0F172A]">Working time is recorded</div>
              <p className="text-[12px] text-[#475569] mt-0.5 leading-relaxed">
                While you use this panel, your start time ({fmtClock(officeStart)} start), the pages you open and whether you are active or idle are saved for attendance.
                Nothing outside this panel is recorded: no screen, camera, other tabs or apps.
              </p>
              <button onClick={() => { try { localStorage.setItem(NOTICE_KEY, '1'); } catch { /* ignore */ } setNotice(false); }}
                className="mt-2.5 h-8 px-4 rounded-full bg-[#0F172A] hover:bg-[#1E293B] text-white text-[12px] font-semibold">Got it</button>
            </div>
          </div>
        </motion.div>
      )}
      {lateDay && (
        <LateLoginAlert
          day={lateDay}
          officeStart={officeStart}
          onAcknowledge={reason => {
            activityApi.lateAck(reason).catch(() => {}).finally(() => setLateDay(null));
          }}
        />
      )}
    </AnimatePresence>,
    document.body,
  );
}
