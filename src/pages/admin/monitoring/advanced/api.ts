import { apiClient } from '../../../../services/apiClient';
import type {
  CallsQuery, CallsResponse, EmployeeDrill, EmployeeRow, FlagsResponse, GapsResponse, MatrixResponse, ReportQuery,
  StaffOption, SummaryResponse, TrendResponse,
} from './types';

/* Advanced reports API (backend monitoring/employee/employeeReports.router.js), platform admin only.
   Every report takes from, to (YYYY-MM-DD, India time, max 92 days), employeeIds (comma-separated), team
   (sales | operations), source (app | web); summary also compare=1 (adds the previous period of the same length).
   All counting happens on the server; phone numbers come masked unless reveal=1 (written to the audit log).
   Call records are uploaded by the QuickPost Sales app: POST /employee-activity/calls. Errors: { message }. */

export const REPORTS_BASE = '/platform-admin/employee-monitoring/advanced';

export interface Result<T> { data: T; sample: boolean }

class BadShape extends Error {}
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** Never render an HTML page or an unrelated { success } body as a report. */
const shape = {
  summary: (d: unknown) => isObj(d) && isObj(d.current) && isObj(d.spark),
  trend: (d: unknown) => isObj(d) && Array.isArray(d.series) && Array.isArray(d.heatmap) && isObj(d.results) && Array.isArray(d.lateReasons),
  employees: (d: unknown) => isObj(d) && Array.isArray(d.rows),
  employee: (d: unknown) => isObj(d) && isObj(d.employee) && Array.isArray(d.timeline) && Array.isArray(d.attendance30) && isObj(d.teamAvg),
  calls: (d: unknown) => isObj(d) && Array.isArray(d.rows) && typeof d.total === 'number',
  gaps: (d: unknown) => isObj(d) && Array.isArray(d.neverConnected) && Array.isArray(d.noOutcome) && Array.isArray(d.overdue),
  matrix: (d: unknown) => isObj(d) && Array.isArray(d.dates) && Array.isArray(d.rows) && Array.isArray(d.reasons) && Array.isArray(d.devices),
  flags: (d: unknown) => isObj(d) && Array.isArray(d.flags),
  staff: (d: unknown) => isObj(d) && Array.isArray(d.staff),
};

async function get<T>(path: string, params: object, valid: (d: unknown) => boolean): Promise<Result<T>> {
  const r = await apiClient.get<T>(`${REPORTS_BASE}${path}`, { params });
  if (!valid(r.data)) throw new BadShape('The server sent an unexpected response for this report. Please refresh the page.');
  return { data: r.data, sample: false };
}

export const errMessage = (e: unknown, fallback = 'Something went wrong. Please try again.') =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message || (e as Error)?.message || fallback;

/** An error message from a blob response (the export endpoint answers errors as JSON inside a Blob). */
async function blobMessage(e: unknown): Promise<string | null> {
  const data = (e as { response?: { data?: unknown } })?.response?.data;
  if (data instanceof Blob) {
    try { return (JSON.parse(await data.text()) as { message?: string }).message || null; } catch { return null; }
  }
  return null;
}

export const reportsApi = {
  staff: () => get<{ staff: StaffOption[] }>('/staff', {}, shape.staff).then(r => r.data.staff),
  summary: (q: ReportQuery) => get<SummaryResponse>('/reports/summary', q, shape.summary),
  trend: (q: ReportQuery, groupBy: 'day' | 'hour') => get<TrendResponse>('/reports/trend', { ...q, groupBy }, shape.trend),
  employees: (q: ReportQuery) => get<{ rows: EmployeeRow[] }>('/reports/employees', q, shape.employees),
  employee: (id: string, q: ReportQuery, date: string) =>
    get<EmployeeDrill>(`/reports/employee/${encodeURIComponent(id)}`, { ...q, date }, shape.employee),
  calls: (q: CallsQuery) => get<CallsResponse>('/calls', q, shape.calls),
  gaps: (q: ReportQuery) => get<GapsResponse>('/reports/gaps', q, shape.gaps),
  matrix: (q: ReportQuery) => get<MatrixResponse>('/attendance/matrix', q, shape.matrix),
  flags: (q: ReportQuery, threshold: number) =>
    get<FlagsResponse>('/reports/flags', { ...q, connectRateThreshold: threshold }, shape.flags),

  /** `ref` = the row's ref (the server never sends the full number in these rows). */
  reassign: (ref: string, toEmployeeId: string) =>
    apiClient.post<{ message: string }>(`${REPORTS_BASE}/gaps/reassign`, { ref, toEmployeeId }).then(r => r.data),
  markInvalid: (ref: string) =>
    apiClient.post<{ message: string }>(`${REPORTS_BASE}/gaps/invalid`, { ref }).then(r => r.data),

  /** Server-side export of the current filter (CSV or XLSX), downloaded by the browser. */
  export: async (type: 'calls' | 'attendance' | 'employees' | 'activity', format: 'csv' | 'xlsx', params: object) => {
    try {
      const r = await apiClient.get<Blob>(`${REPORTS_BASE}/export`, { params: { ...params, type, format }, responseType: 'blob' });
      if (/html|json/i.test(r.data.type || '')) throw new BadShape('The export sent an unexpected response. Please try again.');
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url; a.download = `${type}-report.${format}`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    } catch (e) {
      const msg = await blobMessage(e);
      if (msg) throw new Error(msg, { cause: e });
      throw e;
    }
  },
};
