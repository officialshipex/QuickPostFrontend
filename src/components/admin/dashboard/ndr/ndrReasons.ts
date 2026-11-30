/* NDR Reasons — pure data logic (no React), unit-tested in tests/ndrReasons.
 *
 * Proposed API contract (backend not built yet):
 *   GET /dashboard/getNdrReasons?startDate&endDate[&userId][&courier][&paymentMode][&zone]
 *   200 → { data: { total: number, reasons: NdrReason[] } }
 *   - Courier remarks are mapped to one standard reasonCode on the backend.
 *   - A shipment is counted once per reason, however many attempts it had.
 *   - previousCount = count in the previous period of the same length (for the change %).
 */

export interface NdrReason {
  reasonCode: string;
  label: string;
  count: number;
  previousCount: number;
  codValue: number;       // COD value at risk (₹) across these shipments
  recoveredCount: number; // delivered after the NDR
  rtoCount: number;       // went back to origin
  /** Optional (proposed): NDRs per day for this reason, oldest first. */
  dailyTrend?: { date: string; count: number }[];
  /** Optional (proposed): couriers with the most NDRs for this reason. */
  topCouriers?: { name: string; count: number }[];
}

/** Totals for the NDR KPI cards when they come from the same source as the chart. */
export interface NdrTotals { totalNdr: number; actionRequired: number; actionRequested: number; ndrDelivered: number; rto: number }

export type NdrMetric = 'count' | 'codValue';

export interface NdrRow extends NdrReason {
  share: number;            // % of the metric total (0–100)
  change: number | null;    // % vs previous period; null when there is no previous data
  recovery: number | null;  // recovered / (recovered + rto) in %; null when the divisor is 0
  isOthers?: boolean;
  children?: NdrRow[];      // the reasons folded into "Others"
}

export const OTHERS_CODE = '__others__';
export const TOP_N = 6;

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export const metricOf = (r: Pick<NdrReason, 'count' | 'codValue'>, m: NdrMetric) => (m === 'count' ? num(r.count) : num(r.codValue));

/** Share of a total, 0–100. 0 when the total is 0. */
export const pct = (part: number, total: number) => (total > 0 ? (part / total) * 100 : 0);

/** Recovery % = recovered / (recovered + RTO); null when nothing has resolved yet (shown as "—"). */
export function recoveryPct(recovered: number, rto: number): number | null {
  const d = num(recovered) + num(rto);
  return d > 0 ? (num(recovered) / d) * 100 : null;
}

/** % change vs the previous period; null when there was nothing before (avoids "+∞%"). */
export function changePct(current: number, previous: number): number | null {
  const p = num(previous);
  return p > 0 ? ((num(current) - p) / p) * 100 : null;
}

/** Drop empty/invalid rows and merge duplicate reason codes (defensive: the backend should already do this). */
export function normalize(reasons: NdrReason[] | null | undefined): NdrReason[] {
  const map = new Map<string, NdrReason>();
  for (const r of reasons || []) {
    if (!r || !r.reasonCode) continue;
    const cur = map.get(r.reasonCode);
    const clean: NdrReason = {
      reasonCode: r.reasonCode, label: r.label || r.reasonCode,
      count: num(r.count), previousCount: num(r.previousCount), codValue: num(r.codValue),
      recoveredCount: num(r.recoveredCount), rtoCount: num(r.rtoCount),
      ...(r.dailyTrend ? { dailyTrend: r.dailyTrend } : {}), ...(r.topCouriers ? { topCouriers: r.topCouriers } : {}),
    };
    if (!cur) map.set(r.reasonCode, clean);
    else map.set(r.reasonCode, {
      ...cur, count: cur.count + clean.count, previousCount: cur.previousCount + clean.previousCount,
      codValue: cur.codValue + clean.codValue, recoveredCount: cur.recoveredCount + clean.recoveredCount, rtoCount: cur.rtoCount + clean.rtoCount,
    });
  }
  return [...map.values()].filter(r => r.count > 0);
}

/** Highest first by the chosen metric; ties broken by count, then label (stable, deterministic). */
export function sortReasons(reasons: NdrReason[], metric: NdrMetric): NdrReason[] {
  return [...reasons].sort((a, b) =>
    metricOf(b, metric) - metricOf(a, metric) || b.count - a.count || a.label.localeCompare(b.label));
}

function toRow(r: NdrReason, total: number, metric: NdrMetric): NdrRow {
  return { ...r, share: pct(metricOf(r, metric), total), change: changePct(r.count, r.previousCount), recovery: recoveryPct(r.recoveredCount, r.rtoCount) };
}

/** Sorted rows: top N reasons, the rest folded into one "Others" row (with its children for expanding). */
export function buildRows(reasons: NdrReason[] | null | undefined, metric: NdrMetric, topN = TOP_N): { rows: NdrRow[]; total: number; totalCount: number } {
  const clean = sortReasons(normalize(reasons), metric);
  const total = clean.reduce((a, r) => a + metricOf(r, metric), 0);
  const totalCount = clean.reduce((a, r) => a + r.count, 0);
  if (clean.length <= topN + 1) return { rows: clean.map(r => toRow(r, total, metric)), total, totalCount }; // never an "Others" of one
  const top = clean.slice(0, topN), rest = clean.slice(topN);
  const sum = (k: keyof NdrReason) => rest.reduce((a, r) => a + num(r[k]), 0);
  const others: NdrReason = {
    reasonCode: OTHERS_CODE, label: `Others (${rest.length})`,
    count: sum('count'), previousCount: sum('previousCount'), codValue: sum('codValue'), recoveredCount: sum('recoveredCount'), rtoCount: sum('rtoCount'),
  };
  return {
    rows: [...top.map(r => toRow(r, total, metric)), { ...toRow(others, total, metric), isOthers: true, children: rest.map(r => toRow(r, total, metric)) }],
    total, totalCount,
  };
}

/** One plain sentence for the header and screen readers. */
export function summarize(rows: NdrRow[], totalCount: number): string {
  if (totalCount <= 0) return 'No NDRs in this period.';
  const top = rows.find(r => !r.isOthers);
  if (!top) return `${totalCount.toLocaleString('en-IN')} NDRs in this period.`;
  return `${totalCount.toLocaleString('en-IN')} NDRs in this period. Most common reason: ${top.label} (${pct(top.count, totalCount).toFixed(0)}%).`;
}
