import { useEffect, useState } from 'react';
import { apiClient } from './apiClient';

/* Employee Monitoring (QuickPost's own admin-panel staff: operations, support, sales, interns).
   Stored on the server in the logs database (backend monitoring/employee/):
   - the staff panel reports a heartbeat every minute (active / idle), pages opened, idle / back, logout
   - the server counts working time itself and decides who is tracked from the login token
   - the admin reads it on System → Employee Monitoring (owner only)
   Dates are India time (YYYY-MM-DD). */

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

// ─── Types (as the backend sends them) ──────────────────────────────────────────────────────────────
export interface MonitorSettings {
  officeStart: string;   // "HH:MM", India time
  graceMinutes: number;
  idleMinutes: number;
  workDays: number[];    // 0 = Sunday … 6 = Saturday
  targetHours: number;
}

export type LiveState = 'active' | 'idle' | 'offline';

export interface DaySummary {
  date: string;
  firstSeenAt: string | null;
  firstActiveAt: string | null;
  lastActiveAt: string | null;
  lastBeatAt: string | null;
  loggedOutAt: string | null;
  lastPath: string;
  lastPage: string;
  activeSec: number;
  idleSec: number;
  late: boolean;
  lateByMin: number;
  offDay: boolean;
  lateReason: string;
  lateAckAt: string | null;
  logins: number;
  pages: number;
  device: string;
  ip: string;
  ips: string[];
  seg?: { s: string; e: string; st: 'active' | 'idle' }[];
}

export interface StaffMember {
  employeeId: string;
  employeeCode: string;
  name: string;
  email: string;
  team: string;
  accountActive: boolean;
  removed?: boolean;
}

export interface OverviewRow extends StaffMember { day: DaySummary | null; live: LiveState | null }

export interface Overview {
  date: string;
  today: string;
  workDay: boolean;
  settings: MonitorSettings;
  storage: { usage: number; dayRetentionDays: number; eventRetentionDays: number };
  serverTime: string;
  employees: OverviewRow[];
}

export type ActivityType = 'login' | 'page_view' | 'idle' | 'return' | 'logout' | 'late_alert' | 'late_reason';

export interface ActivityEvent {
  id: string;
  employeeId?: string;
  name?: string;
  at: string;
  type: ActivityType;
  label: string;
  path: string;
  device: string;
  ip: string;
}

export interface EmployeeDetail {
  date: string;
  today: string;
  employee: StaffMember;
  live: LiveState | null;
  day: DaySummary | null;
  days: { date: string; workDay: boolean; day: DaySummary | null }[];
  events: ActivityEvent[];
  settings: MonitorSettings;
}

export interface ReportRow extends StaffMember {
  daysPresent: number;
  daysAbsent: number;
  lateDays: number;
  avgLateMin: number;
  activeSec: number;
  idleSec: number;
  avgActiveSec: number;
  avgStartMin: number | null;
  daysBelowTarget: number;
  pages: number;
}

export interface Report { from: string; to: string; workDays: number; settings: MonitorSettings; employees: ReportRow[] }

// ─── Admin page ─────────────────────────────────────────────────────────────────────────────────────
const ADMIN = '/platform-admin/employee-monitoring';

export const monitorApi = {
  overview: (date: string) => apiClient.get<Overview & { success: boolean }>(`${ADMIN}/overview`, { params: { date } }).then(r => r.data),
  employee: (id: string, date: string, days = 7) =>
    apiClient.get<EmployeeDetail & { success: boolean }>(`${ADMIN}/employee/${encodeURIComponent(id)}`, { params: { date, days } }).then(r => r.data),
  events: (p: { date: string; employeeId?: string; type?: string; q?: string; page?: number; limit?: number }) =>
    apiClient.get<{ events: ActivityEvent[]; total: number; page: number; limit: number }>(`${ADMIN}/events`, { params: p }).then(r => r.data),
  report: (from: string, to: string) => apiClient.get<Report & { success: boolean }>(`${ADMIN}/report`, { params: { from, to } }).then(r => r.data),
  settings: () => apiClient.get<{ settings: MonitorSettings; defaults: MonitorSettings; storage: Overview['storage'] }>(`${ADMIN}/settings`).then(r => r.data),
  saveSettings: (s: Partial<MonitorSettings>) => apiClient.put<{ settings: MonitorSettings; message: string }>(`${ADMIN}/settings`, s).then(r => r.data),
};

// ─── The employee's own panel (components/monitoring/EmployeeActivityTracker.tsx) ───────────────────
export interface TrackerDay { date: string; firstActiveAt: string | null; late: boolean; lateByMin: number; offDay: boolean; lateReason: string; lateAckAt: string | null }
export interface StartAnswer { tracked: boolean; settings?: Pick<MonitorSettings, 'officeStart' | 'graceMinutes' | 'idleMinutes'>; day?: TrackerDay | null }

const SELF = '/employee-activity';
export const activityApi = {
  start: (path: string) => apiClient.post<StartAnswer>(`${SELF}/start`, { path }).then(r => r.data),
  heartbeat: (state: 'active' | 'idle', path: string) => apiClient.post<{ tracked: boolean }>(`${SELF}/heartbeat`, { state, path }).then(r => r.data),
  event: (type: 'page_view' | 'idle' | 'return' | 'logout' | 'late_alert', path = '') =>
    apiClient.post<{ tracked: boolean; day?: TrackerDay | null }>(`${SELF}/event`, { type, path }).then(r => r.data),
  lateAck: (reason: string) => apiClient.post<{ day?: TrackerDay | null }>(`${SELF}/late-ack`, { reason }).then(r => r.data),
  /** After logout the token is gone from storage, so it is passed in; keepalive lets it finish while the page changes. */
  logoutBeacon: (token: string) => {
    try {
      const base = String(apiClient.defaults.baseURL || '').replace(/\/+$/, '');
      const headers: Record<string, string> = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
      const devTenant = localStorage.getItem('dev_tenant_key') || localStorage.getItem('dev_tenant');
      if (devTenant) headers['x-tenant-key'] = devTenant;
      void fetch(`${base}${SELF}/event`, { method: 'POST', keepalive: true, headers, body: JSON.stringify({ type: 'logout' }) }).catch(() => {});
    } catch { /* never blocks logout */ }
  },
};

// ─── Helpers ────────────────────────────────────────────────────────────────────────────────────────
/** Today (or `d`) as YYYY-MM-DD in India time, the same day key the server uses. */
export const istDay = (d: Date = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export const shiftDay = (key: string, by: number) => {
  const t = new Date(`${key}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + by); return t.toISOString().slice(0, 10);
};
export const fmtTime = (iso?: string | null) =>
  (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }) : '—');
export const fmtDay = (key: string) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const fmtDuration = (sec: number) => {
  const m = Math.round((sec || 0) / 60);
  if (m < 1) return '0m';
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
};
export const fmtLate = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);
/** "10:00" → "10:00 AM" */
export const fmtClock = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(Date.UTC(2000, 0, 1, h, m)).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' });
};
export const fmtMinuteOfDay = (min: number | null) =>
  (min === null ? '—' : fmtClock(`${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`));
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const TEAM_LABEL = (t: string) => (t === 'sales' ? 'Sales' : t === 'operations' ? 'Operations' : t || '—');
