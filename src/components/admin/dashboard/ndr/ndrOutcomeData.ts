/* NDR Outcome + COD vs Prepaid NDR % — types and pure logic (tested in tests/ndrOutcome).
 *
 * API (backend dashboard/dashboardInsights.controller.js):
 *   GET /dashboard/getNdrOutcome?startDate&endDate[&userId][&courier][&zone]
 *   200 → { data: {
 *     outcome: { actionTaken: Outcome, noAction: Outcome },
 *     paymentNdr: { current: PaymentPeriod, previous: PaymentPeriod }
 *   } }
 * Backend rules:
 *   - NDR shipments by their latest NDR date (same as the Total NDR card); each shipment is counted once.
 *   - "Action taken" = the seller raised a request (re-attempt / address / phone change …) that the courier accepted
 *     BEFORE the final outcome. Everything else is "no action".
 *   - Outcome: delivered | rto (returned or RTO initiated) | open (neither yet).
 *   - paymentNdr: of the shipments booked in the period, attempted = delivered or got an NDR, ndr = got an NDR.
 *     previous = the period of the same length immediately before.
 */

export interface Outcome { delivered: number; rto: number; open: number; /** lost or damaged after the NDR: in the branch total, no node of its own */ lost?: number }
export interface PaymentCounts { ndr: number; attempted: number }
export interface PaymentPeriod { cod: PaymentCounts; prepaid: PaymentCounts }
export interface NdrOutcomeData {
  outcome: { actionTaken: Outcome; noAction: Outcome };
  paymentNdr: { current: PaymentPeriod; previous: PaymentPeriod };
}

const n = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
export const ratio = (part: number, whole: number): number | null => (whole > 0 ? (part / whole) * 100 : null);
export const sumOutcome = (o: Outcome) => n(o.delivered) + n(o.rto) + n(o.open) + n(o.lost);
/** Recovery % = Delivered / (Delivered + RTO); null when nothing has resolved. */
export const recovery = (o: Outcome) => ratio(n(o.delivered), n(o.delivered) + n(o.rto));

/* ── Chart 1: outcome tree ───────────────────────────────────── */
export type BranchKey = 'actionTaken' | 'noAction';
export type OutcomeKey = 'delivered' | 'rto' | 'open';
export interface OutcomeNode { key: OutcomeKey; count: number; pctOfBranch: number | null }
export interface Branch { key: BranchKey; label: string; count: number; pctOfTotal: number | null; recovery: number | null; outcomes: OutcomeNode[] }

/** Total NDR = action taken + no action; each branch = delivered + rto + open (by construction). */
export function outcomeTree(d: NdrOutcomeData['outcome'] | null | undefined) {
  const mk = (key: BranchKey, label: string, o: Outcome | undefined): Omit<Branch, 'pctOfTotal'> => {
    const safe = { delivered: n(o?.delivered), rto: n(o?.rto), open: n(o?.open), lost: n(o?.lost) };
    const count = sumOutcome(safe);
    return {
      key, label, count, recovery: recovery(safe),
      outcomes: (['delivered', 'rto', 'open'] as OutcomeKey[]).map(k => ({ key: k, count: safe[k], pctOfBranch: ratio(safe[k], count) })),
    };
  };
  const a = mk('actionTaken', 'Action Taken', d?.actionTaken);
  const b = mk('noAction', 'No Action', d?.noAction);
  const total = a.count + b.count;
  const branches: Branch[] = [a, b].map(x => ({ ...x, pctOfTotal: ratio(x.count, total) }));
  return { total, branches };
}

export function outcomeSummary(branches: Branch[]): string | null {
  const [a, b] = branches;
  if (!a || !b || a.recovery == null || b.recovery == null) return null;
  return `Recovery with action ${a.recovery.toFixed(0)}% vs ${b.recovery.toFixed(0)}% without.`;
}

/* ── Chart 2: COD vs Prepaid NDR % ───────────────────────────── */
export const LOW_DATA = 30;
export type Mode = 'cod' | 'prepaid';
export interface ModeRate { mode: Mode; label: string; current: number | null; previous: number | null; deltaPts: number | null; cur: PaymentCounts; prev: PaymentCounts; lowData: boolean }

export function paymentRates(p: NdrOutcomeData['paymentNdr'] | null | undefined): ModeRate[] {
  return (['cod', 'prepaid'] as Mode[]).map(mode => {
    const cur = { ndr: n(p?.current?.[mode]?.ndr), attempted: n(p?.current?.[mode]?.attempted) };
    const prev = { ndr: n(p?.previous?.[mode]?.ndr), attempted: n(p?.previous?.[mode]?.attempted) };
    const current = ratio(cur.ndr, cur.attempted), previous = ratio(prev.ndr, prev.attempted);
    return {
      mode, label: mode === 'cod' ? 'COD' : 'Prepaid', cur, prev, current, previous,
      deltaPts: current != null && previous != null ? current - previous : null,
      lowData: cur.attempted < LOW_DATA,
    };
  });
}

export function paymentSummary(rates: ModeRate[]): string | null {
  const cod = rates.find(r => r.mode === 'cod'), pre = rates.find(r => r.mode === 'prepaid');
  if (!cod || !pre || cod.current == null || pre.current == null) return null;
  const diff = cod.current - pre.current;
  if (Math.abs(diff) < 0.05) return 'COD and Prepaid NDR % are the same.';
  return `COD NDR is ${Math.abs(diff).toFixed(1)} points ${diff > 0 ? 'higher' : 'lower'} than Prepaid.`;
}

/* ── Reference aggregation (what the backend should do), used by the tests ── */
export interface AttemptEvent { awb: string; payment: Mode; isNdr: boolean; actionAccepted: boolean; final: OutcomeKey }
/** Collapses attempt-level events to one row per shipment, then builds the API shape. */
export function aggregate(events: AttemptEvent[]): NdrOutcomeData {
  const byAwb = new Map<string, { payment: Mode; ndr: boolean; action: boolean; final: OutcomeKey }>();
  for (const e of events) {
    const s = byAwb.get(e.awb) || { payment: e.payment, ndr: false, action: false, final: e.final };
    s.ndr ||= e.isNdr; s.action ||= e.actionAccepted; s.final = e.final;
    byAwb.set(e.awb, s);
  }
  const outcome = { actionTaken: { delivered: 0, rto: 0, open: 0 }, noAction: { delivered: 0, rto: 0, open: 0 } };
  const cur: PaymentPeriod = { cod: { ndr: 0, attempted: 0 }, prepaid: { ndr: 0, attempted: 0 } };
  for (const s of byAwb.values()) {
    cur[s.payment].attempted++;
    if (!s.ndr) continue;
    cur[s.payment].ndr++;
    outcome[s.action ? 'actionTaken' : 'noAction'][s.final]++;
  }
  return { outcome, paymentNdr: { current: cur, previous: { cod: { ndr: 0, attempted: 0 }, prepaid: { ndr: 0, attempted: 0 } } } };
}
