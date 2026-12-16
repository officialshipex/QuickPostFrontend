import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlarmClock, Check, Clock } from 'lucide-react';
import { useAdminTab } from '../../context/AdminUserContext';
import {
  useEmployeeMonitoringEnabled, OFFICE_START_LABEL, acknowledgeLate, dayKey, logActivity, minutesLate, pageLabel, recordLogin, todayRecord, touchActive,
  type AttendanceRecord, type EmployeeIdentity,
} from '../../services/employeeMonitor';
import { getRoleFromToken, getToken } from '../../utils/session';

/* Runs inside the panel for QuickPost admin-panel employees only (not sellers, not their staff, not the owner).
   - first load of the day: stores the login time; after 10:00 AM it shows the late-login alert
   - every page opened is added to the employee's activity log
   - a heartbeat keeps "last active"; 15 min without input logs "idle", the next input logs "back"
   UI-only for now — see services/employeeMonitor.ts for the backend TODOs. */

const IDLE_MS = 15 * 60 * 1000;
const HEARTBEAT_MS = 60 * 1000;
const REASONS = ['Traffic', 'Metro / bus delay', 'Doctor appointment', 'Personal work', 'Approved by manager'];

const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
const fmtLate = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m} min`);

function LateLoginAlert({ record, preview = false, onAcknowledge }: { record: AttendanceRecord; preview?: boolean; onAcknowledge: (reason: string) => void }) {
  const late = record.late;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 1000); return () => window.clearInterval(t); }, []);
  const [reason, setReason] = useState('');
  const [chip, setChip] = useState('');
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
        <div className={`h-1 ${late ? 'bg-[#F59E0B]' : 'bg-[#00A86B]'}`} />
        <div className="p-6">
          {preview && (
            <div className="mb-4 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#EEF2FF] border border-[#E0E7FF] text-[11.5px] text-[#4338CA]">
              <span className="px-1.5 py-0.5 rounded bg-[#4338CA] text-white text-[9.5px] font-bold tracking-wider">DEV</span>
              Development preview — on the live site this appears only for logins after {OFFICE_START_LABEL}.
            </div>
          )}
          <div className="flex items-start gap-3.5">
            <motion.span
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${late ? 'bg-[#FFF7ED] text-[#EA580C]' : 'bg-[#E6F9F2] text-[#00A86B]'}`}
              animate={{ rotate: [0, -12, 10, -8, 6, 0] }} transition={{ duration: 0.9, delay: 0.25 }}
            >
              <AlarmClock className="w-[22px] h-[22px]" />
            </motion.span>
            <div className="min-w-0">
              <h2 id="late-title" className="text-[16px] font-bold text-[#0F172A] leading-tight">{late ? 'Late login recorded' : 'Login recorded — on time'}</h2>
              <p className="text-[13px] text-[#475569] mt-1 leading-relaxed">
                {late ? (
                  <>You logged in at <b className="text-[#0F172A]">{fmtTime(record.loginAt)}</b>, which is{' '}
                  <b className="text-[#C2410C]">{fmtLate(record.lateByMin)}</b> after the {OFFICE_START_LABEL} start time.</>
                ) : (
                  <>You logged in at <b className="text-[#0F172A]">{fmtTime(record.loginAt)}</b>, before the {OFFICE_START_LABEL} start time.</>
                )}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-[#E2E8F0] px-3 py-2">
              <div className="text-[11px] text-[#64748B]">Start time</div>
              <div className="text-[13.5px] font-bold text-[#0F172A] tabular-nums mt-0.5">{OFFICE_START_LABEL}</div>
            </div>
            <div className={`rounded-xl border px-3 py-2 ${late ? 'border-[#FED7AA] bg-[#FFF7ED]' : 'border-[#B9EFDB] bg-[#E6F9F2]'}`}>
              <div className={`text-[11px] ${late ? 'text-[#9A3412]' : 'text-[#00875A]'}`}>Your login</div>
              <div className={`text-[13.5px] font-bold tabular-nums mt-0.5 ${late ? 'text-[#C2410C]' : 'text-[#00875A]'}`}>{fmtTime(record.loginAt)}</div>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] px-3 py-2">
              <div className="text-[11px] text-[#64748B] flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />Current time</div>
              <div className="text-[13.5px] font-bold text-[#0F172A] tabular-nums mt-0.5">{now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true })}</div>
            </div>
          </div>
          <p className="mt-2 text-[11.5px] text-[#64748B] flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-[#94A3B8]" />Today: {now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>

          {late && <div className="mt-4">
            <div className="text-[12px] font-semibold text-[#334155] mb-2">Reason <span className="font-normal text-[#94A3B8]">(optional, shared with your manager)</span></div>
            <div className="flex flex-wrap gap-1.5">
              {[...REASONS, 'Other'].map(r => (
                <button key={r} type="button" onClick={() => setChip(c => (c === r ? '' : r))}
                  className={`h-7 px-3 rounded-full border text-[11.5px] font-semibold transition-colors ${chip === r ? 'border-[#00A86B] bg-[#E6F9F2] text-[#00875A]' : 'border-[#E2E8F0] text-[#64748B] hover:border-[#CBD5E1]'}`}>
                  {r}
                </button>
              ))}
            </div>
            <textarea value={reason} onChange={e => setReason(e.target.value)} maxLength={200} rows={2} placeholder="Add a note (optional)"
              className="mt-2 w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] resize-none focus:outline-none focus:border-[#00A86B] focus:ring-[3px] focus:ring-[#00A86B]/12" />
          </div>}

          <p className="mt-3 text-[11.5px] text-[#94A3B8]">This login time is saved to your attendance. Your activity in the panel is logged for audit.</p>

          <button onClick={() => onAcknowledge(finalReason)}
            className="mt-4 w-full h-10 rounded-full bg-[#0F172A] hover:bg-[#1E293B] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors">
            <Check className="w-4 h-4" /> {finalReason ? 'Submit & continue' : 'I understand'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

/** Off unless the backend switches Employee Monitoring on (services/employeeMonitor.ts useEmployeeMonitoringEnabled). */
export function EmployeeActivityTracker() {
  return useEmployeeMonitoringEnabled() === true ? <EmployeeActivityTrackerOn /> : null;
}

function EmployeeActivityTrackerOn() {
  const { isEmployee, loadingAdminTab, employeeId, userName, userEmail, isSalesEmployee } = useAdminTab();
  const location = useLocation();
  const [lateRecord, setLateRecord] = useState<AttendanceRecord | null>(null);
  const [preview, setPreview] = useState(false);
  const lastPath = useRef('');
  const idle = useRef(false);
  const lastInput = useRef(Date.now());

  // QuickPost admin-panel employees only. An employee token has no isAdmin flag; the admin side is told by the
  // employee's parentType (same rule as getRoleFromToken / the employee login redirect).
  const token = getToken();
  const adminEmployee = isEmployee && !!token && getRoleFromToken(token) === 'admin';
  // Development: track every employee login (sales interns included) so the alert can be checked locally.
  const DEV = import.meta.env.DEV;
  const active = (DEV ? isEmployee : adminEmployee) && !loadingAdminTab && !!(employeeId || userEmail);

  useEffect(() => {
    if (!DEV || loadingAdminTab) return;
    console.info('[EmployeeMonitor]', { isEmployee, role: token ? getRoleFromToken(token) : null, employeeId, email: userEmail, adminEmployee, active, startTime: OFFICE_START_LABEL });
  }, [DEV, loadingAdminTab, active]); // eslint-disable-line react-hooks/exhaustive-deps
  const emp: EmployeeIdentity = { employeeId: employeeId || userEmail, name: userName || userEmail, email: userEmail, team: isSalesEmployee ? 'Sales' : 'Admin panel' };

  // login (once per browser session per day)
  useEffect(() => {
    if (!active) return;
    const key = `qp_emp_login_${emp.employeeId}_${dayKey()}`;
    let record = todayRecord(emp.employeeId);
    if (!sessionStorage.getItem(key) || !record) {
      sessionStorage.setItem(key, '1');
      record = recordLogin(emp).record;
    }
    // the late alert stays until the employee acknowledges it (also after a refresh or a second login)
    if (record.late && !record.lateAckAt) {
      setLateRecord(record);
      logActivity(emp, 'late_alert', `Late login alert shown (${record.lateByMin || minutesLate(new Date(record.loginAt))} min late)`);
    } else if (DEV && !sessionStorage.getItem(`qp_emp_preview_${emp.employeeId}`)) {
      // development only: show the alert once per session even when on time / already acknowledged
      setPreview(true);
      setLateRecord(record);
    }
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  // page views
  useEffect(() => {
    if (!active) return;
    const path = location.pathname;
    if (path === lastPath.current) return;
    lastPath.current = path;
    logActivity(emp, 'page_view', `Opened ${pageLabel(path)}`, path);
    touchActive(emp.employeeId);
  }, [active, location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // heartbeat + idle / back
  useEffect(() => {
    if (!active) return;
    const onInput = () => {
      lastInput.current = Date.now();
      if (idle.current) { idle.current = false; logActivity(emp, 'return', 'Back after being idle'); touchActive(emp.employeeId); }
    };
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      if (!idle.current && Date.now() - lastInput.current > IDLE_MS) { idle.current = true; logActivity(emp, 'idle', 'Idle for 15 min'); return; }
      if (!idle.current) touchActive(emp.employeeId);
    };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    events.forEach(e => window.addEventListener(e, onInput, { passive: true }));
    const t = window.setInterval(tick, HEARTBEAT_MS);
    return () => { events.forEach(e => window.removeEventListener(e, onInput)); window.clearInterval(t); };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  return createPortal(
    <AnimatePresence>
      {lateRecord && (
        <LateLoginAlert
          record={lateRecord}
          preview={preview}
          onAcknowledge={reason => {
            if (lateRecord.late && !lateRecord.lateAckAt) acknowledgeLate(emp, lateRecord.id, reason || undefined);
            if (preview) sessionStorage.setItem(`qp_emp_preview_${emp.employeeId}`, '1');
            setPreview(false);
            setLateRecord(null);
          }}
        />
      )}
    </AnimatePresence>,
    document.body,
  );
}
