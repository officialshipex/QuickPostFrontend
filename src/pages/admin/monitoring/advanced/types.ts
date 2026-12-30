/* Employee Monitoring → Advanced reports: shapes the backend returns (see api.ts for the endpoints).
   All aggregation happens on the server; the page only renders. Dates are India time (YYYY-MM-DD),
   timestamps are ISO strings. */

export type Team = 'all' | 'sales' | 'operations' | 'kam';
export type Source = 'all' | 'app' | 'web';
export type RangePreset = 'today' | 'yesterday' | 'this_week' | 'last_7' | 'this_month' | 'last_month' | 'custom';
export type ReportView = 'overview' | 'calls' | 'gaps' | 'employees' | 'attendance';

export interface ReportFilters {
  preset: RangePreset;
  from: string;
  to: string;
  employeeIds: string[];
  team: Team;
  source: Source;
  compare: boolean;
}

/** Query string the report endpoints take. */
export interface ReportQuery {
  from: string;
  to: string;
  employeeIds?: string;
  team?: string;
  source?: string;
  compare?: 1;
}

// ─── Summary (KPI strip) ─────────────────────────────────────────────────────────────────────────────
export type KpiKey =
  | 'loggedIn' | 'onTime' | 'late' | 'absent' | 'avgFirstLoginMin'
  | 'numbersDialled' | 'callsPlaced' | 'connected' | 'notConnected' | 'connectRate'
  | 'talkSec' | 'avgCallSec' | 'activeSec' | 'idleSec';

export type KpiValues = Record<KpiKey, number | null>;

export interface SummaryResponse {
  current: KpiValues;
  previous?: KpiValues;
  /** One value per day (or hour) of the range, per KPI, for the sparklines. */
  spark: Partial<Record<KpiKey, number[]>>;
}

// ─── Trend (charts + heatmap) ────────────────────────────────────────────────────────────────────────
export interface TrendPoint {
  key: string;      // YYYY-MM-DD, or "HH" when groupBy=hour
  label: string;    // "12 Dec" or "10 AM"
  placed: number;
  connected: number;
  talkMin: number;
  late: number;
}
export interface HeatCell { weekday: number; hour: number; placed: number; connected: number; talkSec: number }
export interface TrendResponse {
  groupBy: 'day' | 'hour';
  series: TrendPoint[];
  heatmap: HeatCell[];
  results: { connected: number; notConnected: number; notPlaced: number; unknown: number };
  lateReasons: { reason: string; count: number }[];
}

// ─── Calls ───────────────────────────────────────────────────────────────────────────────────────────
export type CallStatus = 'connected' | 'not_connected' | 'unknown';
export type CallSource = 'dialer' | 'lead' | 'seller';

export interface CallRow {
  id: string;
  at: string;                 // tappedAt / startedAt
  employeeId: string;
  employeeName: string;
  phone: string;              // already masked by the server unless reveal=1
  leadId?: string | null;
  leadName?: string | null;
  sellerId?: string | null;
  sellerName?: string | null;
  source: CallSource;
  durationSec: number;
  status: CallStatus;
  outcomeRecorded: boolean;
}
export interface CallGroupRow {
  ref: string;                // id of the latest call to this number (rows never carry the full number unless revealed)
  phone: string;
  leadName?: string | null;
  attempts: number;
  connected: number;
  talkSec: number;
  lastAt: string;
  employeeNames: string[];
  calls: CallRow[];
}
export interface CallsQuery extends ReportQuery {
  status?: CallStatus | '';
  minDuration?: number;
  maxDuration?: number;
  q?: string;
  groupBy?: 'number';
  page: number;
  limit: number;
  sort?: string;              // "field:asc|desc"
  reveal?: 1;
}
export interface CallsResponse {
  rows: CallRow[] | CallGroupRow[];
  total: number;
  page: number;
  limit: number;
}

// ─── Gaps (manager work queue) ───────────────────────────────────────────────────────────────────────
export interface GapNumber { ref: string; phone: string; leadId?: string | null; leadName?: string | null; attempts: number; lastAt: string; employeeId: string; employeeName: string }
export interface GapNoOutcome { callId: string; phone: string; leadName?: string | null; connectedAt: string; durationSec: number; employeeId: string; employeeName: string }
export interface GapOverdue { leadId: string; leadName: string; phone: string; followUpAt: string; employeeId: string; employeeName: string }
export interface GapsResponse { neverConnected: GapNumber[]; noOutcome: GapNoOutcome[]; overdue: GapOverdue[] }

// ─── Employees (leaderboard) ─────────────────────────────────────────────────────────────────────────
export type OnlineState = 'online' | 'idle' | 'offline';
export interface EmployeeRow {
  employeeId: string;
  name: string;
  team: string;
  firstLoginAt: string | null;
  late: boolean;
  lateByMin: number;
  sessions: number;
  activeSec: number;
  idleSec: number;
  dialled: number;
  connected: number;
  placed: number;
  connectRate: number | null;
  talkSec: number;
  avgCallSec: number;
  leadsUpdated: number;
  leadsCreated: number;
  spark7: number[];          // calls placed, last 7 days
  state: OnlineState;
  lastHeartbeatAt: string | null;
  lateDays?: number;
  daysPresent?: number;
  daysAbsent?: number;
  notConnected?: number;
  removed?: boolean;
}

export type TimelineKind = 'login' | 'page' | 'call' | 'idle' | 'logout';
export interface TimelineItem { kind: TimelineKind; at: string; endAt?: string; label: string; connected?: boolean; durationSec?: number }
/** none = nothing expected that day (before joining, a deactivated account, or today before the start time). */
export interface AttendanceDay { date: string; status: 'on_time' | 'late' | 'absent' | 'weekend' | 'none'; loginAt?: string | null; lateByMin?: number; reason?: string }
export interface EmployeeDrill {
  employee: EmployeeRow;
  timelineDate: string;
  timeline: TimelineItem[];
  attendance30: AttendanceDay[];
  teamAvg: Pick<EmployeeRow, 'placed' | 'connected' | 'talkSec' | 'avgCallSec' | 'activeSec' | 'idleSec'> & { connectRate: number | null };
}

// ─── Attendance matrix ───────────────────────────────────────────────────────────────────────────────
export interface MatrixRow {
  employeeId: string;
  name: string;
  team: string;
  days: AttendanceDay[];
  present: number;
  lateCount: number;
  avgLateMin: number;
  earliest: string | null;
  latest: string | null;
}
export interface MatrixResponse {
  dates: string[];
  rows: MatrixRow[];
  reasons: { reason: string; count: number }[];
  devices: { source: 'app' | 'web'; device: string; count: number }[];
}

// ─── Smart flags ─────────────────────────────────────────────────────────────────────────────────────
export type FlagKind = 'short_calls' | 'no_calls' | 'idle' | 'late_week' | 'no_outcome' | 'low_connect';
export interface SmartFlag {
  id: string;
  kind: FlagKind;
  employeeId: string;
  employeeName: string;
  title: string;
  detail: string;
  /** What to open when the card is clicked. */
  link: { view: ReportView; status?: CallStatus; maxDuration?: number };
}
export interface FlagsResponse { flags: SmartFlag[]; connectRateThreshold: number }

export interface StaffOption { id: string; name: string; team: string }
