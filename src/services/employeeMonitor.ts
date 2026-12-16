import { useEffect, useState } from 'react';
import { apiClient } from './apiClient';

/* Employee monitoring (QuickPost admin-panel employees / interns).
   - Attendance: the first login of each day is stored with its time; a login after the start time is "late".
   - Activity: every page an employee opens (and their login / heartbeat) is kept as an audit trail.
   There is no backend yet, so everything is kept in this browser behind the functions the UI calls.
   TODO(backend):
     POST /monitoring/employee/login      { employeeId, at, device }        → returns the day's attendance record
     POST /monitoring/employee/activity   { employeeId, type, label, path, at } (batched)
     POST /monitoring/employee/late-reason{ recordId, reason }
     GET  /monitoring/employee/attendance?date=YYYY-MM-DD
     GET  /monitoring/employee/activity?employeeId=&date=&type=
   Times are stored as ISO strings; "late" is decided in the employee's local time (India). */

/** Employee Monitoring is hidden unless the BACKEND .env has EMPLOYEE_MONITORING_ENABLED=true (read through
 *  GET /feature-flags, asked once per page load). Hidden = no menu item, no page, no tracking / late-login alert.
 *  If the backend can't be reached it stays hidden. */
let monitoringFlag: boolean | null = null;
let monitoringFlagRequest: Promise<boolean> | null = null;

function loadEmployeeMonitoringFlag(): Promise<boolean> {
  if (!monitoringFlagRequest) {
    monitoringFlagRequest = apiClient
      .get('/feature-flags')
      .then(res => res?.data?.employeeMonitoring === true)
      .catch(() => false)
      .then(on => { monitoringFlag = on; return on; });
  }
  return monitoringFlagRequest;
}

/** true / false once the backend answered, null while still asking. */
export function useEmployeeMonitoringEnabled(): boolean | null {
  const [on, setOn] = useState<boolean | null>(monitoringFlag);
  useEffect(() => {
    if (monitoringFlag !== null) return;
    let alive = true;
    loadEmployeeMonitoringFlag().then(v => { if (alive) setOn(v); });
    return () => { alive = false; };
  }, []);
  return on;
}

export const OFFICE_START = { hour: 10, minute: 0 }; // login after 10:00 AM is late
export const OFFICE_START_LABEL = '10:00 AM';

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  team: string;
  date: string;          // YYYY-MM-DD (local)
  loginAt: string;       // first login of the day
  lastActiveAt: string;
  late: boolean;
  lateByMin: number;
  lateReason?: string;
  lateAckAt?: string;    // when the employee acknowledged the late-login alert
  device: string;
  sessions: number;      // logins that day
}

export type ActivityType = 'login' | 'page_view' | 'late_alert' | 'late_reason' | 'idle' | 'return';

export interface ActivityEvent {
  id: string;
  employeeId: string;
  name: string;
  at: string;
  type: ActivityType;
  label: string;
  path?: string;
}

const ATT_KEY = 'qp_emp_attendance';
const ACT_KEY = 'qp_emp_activity';
const SEED_KEY = 'qp_emp_monitor_seeded';
const MAX_EVENTS = 4000;

const uid = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const dayKey = (d: Date = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function read<T>(key: string): T[] {
  try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
function write<T>(key: string, list: T[]) {
  try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* storage full or blocked */ }
}

/** Minutes after the office start time (0 when on time). */
export function minutesLate(at: Date) {
  const start = new Date(at);
  start.setHours(OFFICE_START.hour, OFFICE_START.minute, 0, 0);
  return Math.max(0, Math.floor((at.getTime() - start.getTime()) / 60000));
}

export function describeDevice(ua: string = typeof navigator !== 'undefined' ? navigator.userAgent : '') {
  const os = /Windows/i.test(ua) ? 'Windows' : /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Mac OS/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Unknown OS';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return `${br} · ${os}`;
}

export interface EmployeeIdentity { employeeId: string; name: string; email: string; team: string }

/** Records a login. Returns the day's record and whether this was the first login of the day. */
export function recordLogin(emp: EmployeeIdentity, at: Date = new Date()): { record: AttendanceRecord; firstToday: boolean } {
  const list = read<AttendanceRecord>(ATT_KEY);
  const date = dayKey(at);
  const iso = at.toISOString();
  const existing = list.find(r => r.employeeId === emp.employeeId && r.date === date);
  let record: AttendanceRecord;
  if (existing) {
    record = { ...existing, lastActiveAt: iso, sessions: existing.sessions + 1, name: emp.name || existing.name, email: emp.email || existing.email };
    write(ATT_KEY, list.map(r => (r.id === existing.id ? record : r)));
  } else {
    const late = minutesLate(at);
    record = { id: uid('att'), ...emp, date, loginAt: iso, lastActiveAt: iso, late: late > 0, lateByMin: late, device: describeDevice(), sessions: 1 };
    write(ATT_KEY, [record, ...list]);
  }
  logActivity(emp, 'login', existing ? 'Logged in again' : 'Logged in', undefined, at);
  return { record, firstToday: !existing };
}

export function touchActive(employeeId: string, at: Date = new Date()) {
  const date = dayKey(at);
  const list = read<AttendanceRecord>(ATT_KEY);
  const i = list.findIndex(r => r.employeeId === employeeId && r.date === date);
  if (i < 0) return;
  list[i] = { ...list[i], lastActiveAt: at.toISOString() };
  write(ATT_KEY, list);
}

/** The employee closed the late-login alert (optionally with a reason). */
export function acknowledgeLate(emp: EmployeeIdentity, recordId: string, reason?: string) {
  const at = new Date().toISOString();
  write(ATT_KEY, read<AttendanceRecord>(ATT_KEY).map(r => (r.id === recordId ? { ...r, lateAckAt: at, ...(reason ? { lateReason: reason } : {}) } : r)));
  if (reason) logActivity(emp, 'late_reason', `Late reason: ${reason}`);
}

/** Today's attendance record for one employee, if they have logged in today. */
export function todayRecord(employeeId: string): AttendanceRecord | undefined {
  const date = dayKey();
  return read<AttendanceRecord>(ATT_KEY).find(r => r.employeeId === employeeId && r.date === date);
}

export function logActivity(emp: Pick<EmployeeIdentity, 'employeeId' | 'name'>, type: ActivityType, label: string, path?: string, at: Date = new Date()) {
  const list = read<ActivityEvent>(ACT_KEY);
  list.unshift({ id: uid('act'), employeeId: emp.employeeId, name: emp.name, at: at.toISOString(), type, label, path });
  write(ACT_KEY, list.slice(0, MAX_EVENTS));
}

export function readAttendance(date?: string): AttendanceRecord[] {
  seedDemo();
  const list = read<AttendanceRecord>(ATT_KEY);
  return (date ? list.filter(r => r.date === date) : list).sort((a, b) => a.loginAt.localeCompare(b.loginAt));
}

export function readActivity(filter: { employeeId?: string; date?: string } = {}): ActivityEvent[] {
  seedDemo();
  return read<ActivityEvent>(ACT_KEY).filter(e =>
    (!filter.employeeId || e.employeeId === filter.employeeId) && (!filter.date || dayKey(new Date(e.at)) === filter.date));
}

/** Friendly page name from a route, e.g. /admin/weight-discrepancy → "Weight Discrepancy". */
export function pageLabel(path: string) {
  const seg = path.replace(/^\/(admin|user|internal-crm)\/?/, '').split('/').filter(Boolean);
  if (!seg.length) return 'Home';
  const base = seg[0].replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  const map: Record<string, string> = { Ndr: 'NDR', Cod: 'COD', Kyc: 'KYC', Vas: 'VAS', Edd: 'EDD', Epd: 'EPD', 'Kyc Review': 'KYC Review' };
  return map[base] || base;
}

/* ── Sample data so the monitoring page isn't empty before the backend exists ── */
const DEMO_EMPLOYEES: EmployeeIdentity[] = [
  { employeeId: 'demo-e1', name: 'Aarav Sharma', email: 'aarav.s@quickpost.in', team: 'Operations' },
  { employeeId: 'demo-e2', name: 'Priya Verma', email: 'priya.v@quickpost.in', team: 'Support' },
  { employeeId: 'demo-e3', name: 'Rohan Gupta', email: 'rohan.g@quickpost.in', team: 'Sales' },
  { employeeId: 'demo-e4', name: 'Sneha Iyer', email: 'sneha.i@quickpost.in', team: 'Intern · Ops' },
  { employeeId: 'demo-e5', name: 'Kabir Mehta', email: 'kabir.m@quickpost.in', team: 'Finance' },
  { employeeId: 'demo-e6', name: 'Ananya Rao', email: 'ananya.r@quickpost.in', team: 'Intern · Support' },
];
const DEMO_PAGES = ['/admin/dashboard', '/admin/orders', '/admin/ndr', '/admin/weight-discrepancy', '/admin/cod', '/admin/support', '/admin/users', '/admin/wallet', '/admin/reports'];
const DEMO_REASONS = ['Metro delay', 'Doctor appointment', 'Heavy traffic', 'Power cut at home'];

function seedDemo() {
  try { if (localStorage.getItem(SEED_KEY)) return; localStorage.setItem(SEED_KEY, '1'); } catch { return; }
  const att: AttendanceRecord[] = [];
  const act: ActivityEvent[] = [];
  let r = 7; const rand = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
  for (let d = 0; d < 7; d++) {
    const day = new Date(); day.setDate(day.getDate() - d);
    if (day.getDay() === 0) continue; // Sunday off
    DEMO_EMPLOYEES.forEach((e, i) => {
      if (rand() < 0.08) return; // absent
      const login = new Date(day);
      const lateBias = i === 3 || i === 5 ? 35 : 0;
      login.setHours(9, 20 + Math.floor(rand() * 70) + lateBias, Math.floor(rand() * 60), 0);
      if (d === 0 && login > new Date()) return;
      const late = minutesLate(login);
      const last = new Date(login.getTime() + (5 + rand() * 4) * 3600000);
      const lastActive = d === 0 && last > new Date() ? new Date() : last;
      att.push({
        id: `demo-att-${d}-${i}`, ...e, date: dayKey(login), loginAt: login.toISOString(), lastActiveAt: lastActive.toISOString(),
        late: late > 0, lateByMin: late, lateReason: late > 0 && rand() < 0.6 ? DEMO_REASONS[Math.floor(rand() * DEMO_REASONS.length)] : undefined,
        device: rand() < 0.8 ? 'Chrome · Windows' : 'Edge · Windows', sessions: 1 + Math.floor(rand() * 2),
      });
      act.push({ id: `demo-a-${d}-${i}-0`, employeeId: e.employeeId, name: e.name, at: login.toISOString(), type: 'login', label: 'Logged in' });
      if (late > 0) act.push({ id: `demo-a-${d}-${i}-l`, employeeId: e.employeeId, name: e.name, at: new Date(login.getTime() + 2000).toISOString(), type: 'late_alert', label: `Late login alert shown (${late} min late)` });
      let t = login.getTime() + 60000;
      const n = 6 + Math.floor(rand() * 8);
      for (let k = 0; k < n && t < lastActive.getTime(); k++) {
        const p = DEMO_PAGES[Math.floor(rand() * DEMO_PAGES.length)];
        act.push({ id: `demo-a-${d}-${i}-${k + 1}`, employeeId: e.employeeId, name: e.name, at: new Date(t).toISOString(), type: 'page_view', label: `Opened ${pageLabel(p)}`, path: p });
        t += (8 + rand() * 50) * 60000;
      }
    });
  }
  write(ATT_KEY, [...read<AttendanceRecord>(ATT_KEY), ...att]);
  write(ACT_KEY, [...read<ActivityEvent>(ACT_KEY), ...act].sort((a, b) => b.at.localeCompare(a.at)).slice(0, MAX_EVENTS));
}

export const isDemoEmployee = (id: string) => id.startsWith('demo-');
