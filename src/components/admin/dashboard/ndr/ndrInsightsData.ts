/* NDR Insights — types + pure helpers.
 *
 * Proposed API (backend not built yet):
 *   GET /dashboard/getNdrInsights?startDate&endDate[&userId][&courier]
 *   200 → { data: { daily: NdrDay[], reasons: { all: ReasonCounts, cod: ReasonCounts, prepaid: ReasonCounts } } }
 * Rules for the backend:
 *   - date = the shipment's FIRST NDR date; each shipment is counted once.
 *   - shipments = shipments with a delivery attempt that day.
 *   - courier remarks are mapped to the codes below.
 */

export interface NdrDay { date: string; shipments: number; open: number; delivered: number; rto: number }
export type ReasonCode = 'customer_unavailable' | 'customer_refused' | 'address_issue' | 'invalid_mobile' | 'cod_not_ready' | 'oda_nsz' | 'others';
export type ReasonCounts = Partial<Record<ReasonCode, number>>;
export type PaymentMode = 'all' | 'cod' | 'prepaid';
export interface NdrInsightsData { daily: NdrDay[]; reasons: Record<PaymentMode, ReasonCounts> }

export const REASONS: { code: ReasonCode; label: string; color: string }[] = [
  { code: 'customer_unavailable', label: 'Customer Not Available', color: '#E8365D' },
  { code: 'customer_refused', label: 'Customer Refused', color: '#0DB25B' },
  { code: 'address_issue', label: 'Address Issue', color: '#2F80ED' },
  { code: 'invalid_mobile', label: 'Invalid Mobile Number', color: '#F5843B' },
  { code: 'cod_not_ready', label: 'COD not Ready', color: '#7C5E4A' },
  { code: 'oda_nsz', label: 'ODA/NSZ', color: '#6D4FC2' },
  { code: 'others', label: 'Others', color: '#38B6F0' },
];

const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Total NDRs for a day = still open + delivered after NDR + RTO after NDR. */
export const dayTotal = (d: NdrDay) => n(d.open) + n(d.delivered) + n(d.rto);

/** "29 Nov" (adds the year only when it isn't the current year). */
export function fmtDay(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}

/** Reason slices in fixed legend order, with share %. */
export function reasonSlices(counts: ReasonCounts | undefined) {
  const rows = REASONS.map(r => ({ ...r, value: n(counts?.[r.code]) }));
  const total = rows.reduce((a, r) => a + r.value, 0);
  return { total, rows: rows.map(r => ({ ...r, share: total > 0 ? (r.value / total) * 100 : 0 })) };
}
