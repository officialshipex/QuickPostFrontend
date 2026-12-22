import { apiClient } from '../../../../services/apiClient';
import type {
  CallsQuery, CallsResponse, EmployeeDrill, EmployeeRow, FlagsResponse, GapsResponse, MatrixResponse, ReportQuery,
  SummaryResponse, TrendResponse,
} from './types';
import { mockCalls, mockEmployee, mockEmployees, mockFlags, mockGaps, mockMatrix, mockSummary, mockTrend } from './mock';

/* Advanced reports API. Every report endpoint takes from, to, employeeIds (comma-separated), team, source
   and, with compare=1, also returns the previous period of the same length. All aggregation is on the
   server (indexes on (employeeId, at) and (phone); summary and trend cached for 60 s).

   TODO(backend) — endpoints to build:
     POST /monitoring/calls                      app uploads call records in batches, idempotent by clientId
     GET  /monitoring/reports/summary            KPI values (+ previous period, + per-day sparkline series)
     GET  /monitoring/reports/trend?groupBy=     day|hour series, weekday × hour heatmap, result split, late reasons
     GET  /monitoring/reports/employees          leaderboard rows
     GET  /monitoring/reports/employee/:id?date= drawer: day timeline, 30-day attendance, team average
     GET  /monitoring/calls                      ?status&minDuration&maxDuration&q&groupBy=number&page&limit&sort&reveal=1
                                                 (reveal=1 is Owner only and writes an audit entry on the server)
     GET  /monitoring/reports/gaps               never connected / no outcome in 2 h / overdue follow-ups
     POST /monitoring/gaps/reassign              { phone, toEmployeeId }
     POST /monitoring/gaps/invalid               { phone }
     GET  /monitoring/attendance/matrix          employee × day grid, reasons, devices
     GET  /monitoring/reports/flags?connectRateThreshold=
     GET  /monitoring/export?type=calls|attendance|employees|activity&format=csv|xlsx   (+ the same filters)
   Errors: { message }.

   While these are not live, `npm run dev` falls back to deterministic sample data (mock.ts) and the page
   says so. A production build never does: it shows the server's message with a Retry button. */

export const REPORTS_BASE = '/monitoring';

export interface Result<T> { data: T; sample: boolean }

const canSample = import.meta.env.DEV;
const notLive = (e: unknown) => {
  const status = (e as { response?: { status?: number } })?.response?.status;
  return !status || status === 404 || status === 405 || status === 501;
};

class BadShape extends Error {}
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** Some servers answer unknown routes with 200 and an HTML page or { success } — never render that. */
const shape = {
  summary: (d: unknown) => isObj(d) && isObj(d.current) && isObj(d.spark),
  trend: (d: unknown) => isObj(d) && Array.isArray(d.series) && Array.isArray(d.heatmap) && isObj(d.results) && Array.isArray(d.lateReasons),
  employees: (d: unknown) => isObj(d) && Array.isArray(d.rows),
  employee: (d: unknown) => isObj(d) && isObj(d.employee) && Array.isArray(d.timeline) && Array.isArray(d.attendance30) && isObj(d.teamAvg),
  calls: (d: unknown) => isObj(d) && Array.isArray(d.rows) && typeof d.total === 'number',
  gaps: (d: unknown) => isObj(d) && Array.isArray(d.neverConnected) && Array.isArray(d.noOutcome) && Array.isArray(d.overdue),
  matrix: (d: unknown) => isObj(d) && Array.isArray(d.dates) && Array.isArray(d.rows) && Array.isArray(d.reasons) && Array.isArray(d.devices),
  flags: (d: unknown) => isObj(d) && Array.isArray(d.flags),
};

async function get<T>(path: string, params: object, sample: () => T, valid: (d: unknown) => boolean): Promise<Result<T>> {
  try {
    const r = await apiClient.get<T>(`${REPORTS_BASE}${path}`, { params });
    if (!valid(r.data)) throw new BadShape('The server sent an unexpected response for this report. The report API may not be live yet.');
    return { data: r.data, sample: false };
  } catch (e) {
    if (canSample && (e instanceof BadShape || notLive(e))) {
      await new Promise(res => setTimeout(res, 250 + Math.random() * 350)); // let skeletons show, like the network would
      return { data: sample(), sample: true };
    }
    throw e;
  }
}

export const errMessage = (e: unknown, fallback = 'Something went wrong. Please try again.') =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message || (e as Error)?.message || fallback;

export const reportsApi = {
  summary: (q: ReportQuery) => get<SummaryResponse>('/reports/summary', q, () => mockSummary(q), shape.summary),
  trend: (q: ReportQuery, groupBy: 'day' | 'hour') => get<TrendResponse>('/reports/trend', { ...q, groupBy }, () => mockTrend(q, groupBy), shape.trend),
  employees: (q: ReportQuery) => get<{ rows: EmployeeRow[] }>('/reports/employees', q, () => ({ rows: mockEmployees(q) }), shape.employees),
  employee: (id: string, q: ReportQuery, date: string) =>
    get<EmployeeDrill>(`/reports/employee/${encodeURIComponent(id)}`, { ...q, date }, () => mockEmployee(id, q, date), shape.employee),
  calls: (q: CallsQuery) => get<CallsResponse>('/calls', q, () => mockCalls(q), shape.calls),
  gaps: (q: ReportQuery) => get<GapsResponse>('/reports/gaps', q, () => mockGaps(q), shape.gaps),
  matrix: (q: ReportQuery) => get<MatrixResponse>('/attendance/matrix', q, () => mockMatrix(q), shape.matrix),
  flags: (q: ReportQuery, threshold: number) =>
    get<FlagsResponse>('/reports/flags', { ...q, connectRateThreshold: threshold }, () => mockFlags(q, threshold), shape.flags),

  reassign: (phone: string, toEmployeeId: string, sample: boolean) =>
    sample ? Promise.resolve({ message: 'Reassigned (sample data, nothing was saved).' })
      : apiClient.post<{ message: string }>(`${REPORTS_BASE}/gaps/reassign`, { phone, toEmployeeId }).then(r => r.data),
  markInvalid: (phone: string, sample: boolean) =>
    sample ? Promise.resolve({ message: 'Marked invalid (sample data, nothing was saved).' })
      : apiClient.post<{ message: string }>(`${REPORTS_BASE}/gaps/invalid`, { phone }).then(r => r.data),

  /** Server-side export of the current filter. Returns false when the endpoint is not live (caller builds the file). */
  export: async (type: 'calls' | 'attendance' | 'employees' | 'activity', format: 'csv' | 'xlsx', params: object) => {
    try {
      const r = await apiClient.get<Blob>(`${REPORTS_BASE}/export`, { params: { ...params, type, format }, responseType: 'blob' });
      if (/html|json/i.test(r.data.type || '')) throw new BadShape('The export API sent an unexpected response.');
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url; a.download = `${type}-report.${format}`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    } catch (e) {
      if (canSample && (e instanceof BadShape || notLive(e))) return false;
      throw e;
    }
  },
};
