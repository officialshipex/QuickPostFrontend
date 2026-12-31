import type { HealthStatus, KamSettings, SellerCategory, SellerHealth } from './types';

/* Rule-based seller health and segmentation. Display-side mirror of the rules the backend is expected to own
   (KAM_API_REQUIREMENTS.md §Seller health). Thresholds come from KamSettings so Admin can tune them. */

export const DEFAULT_SETTINGS: KamSettings = {
  assignmentThreshold: 250,
  defaultCapacity: 60,
  health: { growingPct: 20, attentionPct: 20, atRiskPct: 40, inactiveDays: 7, dormantDays: 30, minBaseShipments: 20 },
  categories: { bronze: 500, silver: 1000, gold: 3000, platinum: 5000 },
  weights: { shipmentGrowth: 30, retention: 25, revenueGrowth: 15, reactivation: 15, resolution: 10, followUps: 5 },
};

/** Precedence: Dormant > Inactive > At Risk > Attention > Growing > Healthy. One status per seller, always with a reason. */
export function classifyHealth(
  { prev, cur, daysSinceLastShipment }: { prev: number; cur: number; daysSinceLastShipment: number | null },
  s: KamSettings['health'] = DEFAULT_SETTINGS.health,
): SellerHealth {
  if (daysSinceLastShipment == null) return { status: 'dormant', reason: 'No shipments yet', changePct: null };
  if (daysSinceLastShipment >= s.dormantDays) return { status: 'dormant', reason: `No shipments for ${daysSinceLastShipment} days`, changePct: null };
  if (daysSinceLastShipment >= s.inactiveDays) return { status: 'inactive', reason: `No shipments for ${daysSinceLastShipment} days`, changePct: null };
  // too little history to compare: never call a seller "at risk" off a tiny base
  if (prev < s.minBaseShipments) {
    return { status: 'healthy', reason: prev === 0 ? 'No volume in the previous period to compare' : `Low base (${prev} shipments) — not compared`, changePct: null };
  }
  const change = ((cur - prev) / prev) * 100;
  const span = `${prev.toLocaleString('en-IN')} → ${cur.toLocaleString('en-IN')}, last 7 days vs previous 7`;
  if (change <= -s.atRiskPct) return { status: 'at_risk', reason: `Volume down ${Math.abs(change).toFixed(0)}% (${span})`, changePct: change };
  if (change <= -s.attentionPct) return { status: 'attention', reason: `Volume down ${Math.abs(change).toFixed(0)}% (${span})`, changePct: change };
  if (change >= s.growingPct) return { status: 'growing', reason: `Volume up ${change.toFixed(0)}% (${span})`, changePct: change };
  return { status: 'healthy', reason: `Steady volume (${change >= 0 ? '+' : ''}${change.toFixed(0)}%)`, changePct: change };
}

export function categoryFor(monthly: number, c: KamSettings['categories'] = DEFAULT_SETTINGS.categories): SellerCategory {
  if (monthly >= c.platinum) return 'enterprise';
  if (monthly >= c.gold) return 'platinum';
  if (monthly >= c.silver) return 'gold';
  if (monthly >= c.bronze) return 'silver';
  return 'bronze';
}

export const HEALTH_META: Record<HealthStatus, { label: string; dot: string; chip: string; color: string }> = {
  growing:   { label: 'Growing',            dot: 'bg-[#00A86B]', chip: 'bg-[#ECFDF5] text-[#047857]', color: '#00A86B' },
  healthy:   { label: 'Healthy',            dot: 'bg-[#0EA5A4]', chip: 'bg-[#F0FDFA] text-[#0F766E]', color: '#0EA5A4' },
  attention: { label: 'Attention required', dot: 'bg-[#F59E0B]', chip: 'bg-[#FFFBEB] text-[#B45309]', color: '#F59E0B' },
  at_risk:   { label: 'At risk',            dot: 'bg-[#EF4444]', chip: 'bg-[#FEF2F2] text-[#B91C1C]', color: '#EF4444' },
  inactive:  { label: 'Inactive',           dot: 'bg-[#94A3B8]', chip: 'bg-[#F1F5F9] text-[#475569]', color: '#94A3B8' },
  dormant:   { label: 'Dormant',            dot: 'bg-[#475569]', chip: 'bg-[#E2E8F0] text-[#334155]', color: '#475569' },
};

export const CATEGORY_META: Record<SellerCategory, { label: string; chip: string }> = {
  bronze:     { label: 'Bronze',     chip: 'bg-[#FDF6EE] text-[#9A5B1F]' },
  silver:     { label: 'Silver',     chip: 'bg-[#F1F5F9] text-[#475569]' },
  gold:       { label: 'Gold',       chip: 'bg-[#FEF9E7] text-[#A16207]' },
  platinum:   { label: 'Platinum',   chip: 'bg-[#F4F4F5] text-[#3F3F46] ring-1 ring-inset ring-[#D4D4D8]' },
  enterprise: { label: 'Enterprise', chip: 'bg-[#0F172A] text-white' },
};

export const inr = (n: number | null | undefined) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
export const num = (n: number | null | undefined) => (Number(n) || 0).toLocaleString('en-IN');
export const pct = (n: number | null | undefined, d = 1) => (n == null || !isFinite(n) ? '—' : `${n.toFixed(d)}%`);
export const changePct = (cur: number, prev: number) => (prev > 0 ? ((cur - prev) / prev) * 100 : null);
const IST: Intl.DateTimeFormatOptions = { timeZone: 'Asia/Kolkata' };
export const fmtDate = (v?: string | null) => (v ? new Date(v).toLocaleDateString('en-IN', { ...IST, day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const fmtDateTime = (v?: string | null) => (v ? new Date(v).toLocaleString('en-IN', { ...IST, day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
export function ago(v?: string | null): string {
  if (!v) return 'Never';
  const d = Math.floor((Date.now() - new Date(v).getTime()) / 86400000);
  if (d <= 0) return 'Today';
  if (d === 1) return 'Yesterday';
  return `${d} days ago`;
}
