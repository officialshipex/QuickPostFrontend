/* ⚠ SAMPLE DATA — NOT REAL.
   Shown while GET /dashboard/getNdrReasons does not exist yet (see USE_SAMPLE_FALLBACK in hooks/useNdrReasons).
   The chart shows a "Sample data" badge whenever this is in use. */
import type { NdrReason, NdrTotals } from './ndrReasons';

const BASE: NdrReason[] = [
  { reasonCode: 'CUSTOMER_UNAVAILABLE', label: 'Customer not available', count: 412, previousCount: 380, codValue: 386500, recoveredCount: 214, rtoCount: 98 },
  { reasonCode: 'CUSTOMER_REFUSED', label: 'Customer refused delivery', count: 268, previousCount: 301, codValue: 241900, recoveredCount: 61, rtoCount: 152 },
  { reasonCode: 'ADDRESS_ISSUE', label: 'Incomplete or wrong address', count: 197, previousCount: 176, codValue: 168200, recoveredCount: 88, rtoCount: 54 },
  { reasonCode: 'PHONE_UNREACHABLE', label: 'Phone not reachable', count: 154, previousCount: 160, codValue: 139800, recoveredCount: 71, rtoCount: 45 },
  { reasonCode: 'FUTURE_DELIVERY', label: 'Asked for delivery on another date', count: 121, previousCount: 98, codValue: 97600, recoveredCount: 83, rtoCount: 12 },
  { reasonCode: 'COD_NOT_READY', label: 'Cash not ready for COD', count: 96, previousCount: 104, codValue: 112300, recoveredCount: 39, rtoCount: 33 },
  { reasonCode: 'ODA', label: 'Out of delivery area', count: 41, previousCount: 37, codValue: 36100, recoveredCount: 9, rtoCount: 24 },
  { reasonCode: 'PREMISES_CLOSED', label: 'Office or shop closed', count: 33, previousCount: 29, codValue: 21400, recoveredCount: 19, rtoCount: 6 },
  { reasonCode: 'OTHER', label: 'Other courier remarks', count: 18, previousCount: 22, codValue: 12900, recoveredCount: 5, rtoCount: 7 },
];

const COURIERS = ['Delhivery', 'Xpressbees', 'Ekart', 'Bluedart', 'DTDC', 'Shadowfax'];

/** Deterministic pseudo-random so the sample looks the same on every load. */
function seeded(seed: number) { let x = seed; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; }

function trendFor(code: string, total: number, days = 14) {
  const rnd = seeded([...code].reduce((a, c) => a + c.charCodeAt(0), 0));
  const w = Array.from({ length: days }, (_, i) => 0.6 + rnd() * 0.8 + Math.sin(i / 2) * 0.15);
  const sum = w.reduce((a, b) => a + b, 0);
  const today = new Date();
  return w.map((v, i) => {
    const d = new Date(today); d.setDate(d.getDate() - (days - 1 - i));
    return { date: d.toISOString().slice(0, 10), count: Math.round((v / sum) * total) };
  });
}

function couriersFor(code: string, total: number) {
  const rnd = seeded(code.length * 97 + total);
  const picks = [...COURIERS].sort(() => rnd() - 0.5).slice(0, 3);
  const a = Math.round(total * (0.38 + rnd() * 0.1)), b = Math.round(total * (0.22 + rnd() * 0.08));
  return [{ name: picks[0], count: a }, { name: picks[1], count: b }, { name: picks[2], count: Math.max(0, Math.round(total * 0.15)) }];
}

export const NDR_REASONS_SAMPLE: NdrReason[] = BASE.map(r => ({ ...r, dailyTrend: trendFor(r.reasonCode, r.count), topCouriers: couriersFor(r.reasonCode, r.count) }));

/** KPI totals derived from the same sample, so cards and chart always agree. */
export const NDR_TOTALS_SAMPLE: NdrTotals = (() => {
  const totalNdr = BASE.reduce((a, r) => a + r.count, 0);
  const ndrDelivered = BASE.reduce((a, r) => a + r.recoveredCount, 0);
  const rto = BASE.reduce((a, r) => a + r.rtoCount, 0);
  const open = Math.max(0, totalNdr - ndrDelivered - rto);
  const actionRequired = Math.round(open * 0.6);
  return { totalNdr, actionRequired, actionRequested: open - actionRequired, ndrDelivered, rto };
})();
