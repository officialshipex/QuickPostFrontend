import type { Dept, EscStatus, Escalation, Priority, Shipment, ShipStatus } from './types';

/* Shared configuration for every department. TODO(backend): categories, SLA values and priority rules are served by
   GET /escalations/config so they can be changed without a release; these are the defaults used until then. */

export const DEPTS: Dept[] = ['Operations', 'Sales', 'KAM', 'Technical'];

/* ---------- categories ---------- */
export type DateCheck = 'epd' | 'edd' | 'none';
export interface Category { key: string; label: string; subs: string[]; dept: Dept; check: DateCheck; afterDelivery?: boolean; courier?: boolean; noAwb?: boolean }

export const CATEGORIES: Category[] = [
  { key: 'pickup', label: 'Pickup Issue', dept: 'Operations', check: 'epd', courier: true, subs: ['Pickup Pending', 'Pickup Delay', 'Fake Pickup Attempt', 'Pickup Rescheduling', 'Partial Pickup', 'Pickup Executive Not Responding', 'Shipment Picked Up but Not Scanned', 'Pickup Cancelled Incorrectly'] },
  { key: 'delivery', label: 'Delivery Issue', dept: 'Operations', check: 'edd', courier: true, subs: ['Delivery Delay', 'EDD Breached', 'Fake Delivery Attempt', 'Delivery Executive Not Responding', 'Delivery Rescheduling', 'Customer Available for Delivery', 'Incorrect Delivery Remark', 'Incorrect Delivery Address', 'Delivery at Wrong Location'] },
  { key: 'tracking', label: 'Tracking Issue', dept: 'Operations', check: 'edd', courier: true, subs: ['No Shipment Movement', 'Tracking Not Updated', 'Incorrect Shipment Status', 'Shipment Stuck at Hub', 'Shipment Misrouted', 'Shipment Not Connected', 'Shipment Not Traceable'] },
  { key: 'ndr', label: 'NDR Issue', dept: 'Operations', check: 'none', courier: true, subs: ['Reattempt Required', 'Fake NDR', 'Address Correction', 'Customer Contact Update', 'Customer Available', 'Delivery Instructions'] },
  { key: 'rto', label: 'RTO Issue', dept: 'Operations', check: 'none', courier: true, afterDelivery: true, subs: ['Incorrect RTO', 'RTO Delay', 'RTO Initiated Without Attempt', 'RTO Not Delivered', 'RTO Dispute', 'RTO Shipment Missing'] },
  { key: 'lost_damaged', label: 'Lost / Damaged', dept: 'Operations', check: 'none', courier: true, afterDelivery: true, subs: ['Lost Shipment', 'Damaged Shipment', 'Missing Contents', 'Empty Shipment', 'Tampered Package'] },
  { key: 'pod', label: 'POD Issue', dept: 'Operations', check: 'none', courier: true, afterDelivery: true, subs: ['POD Required', 'Delivered but Not Received', 'Incorrect POD', 'POD Dispute', 'Incorrect Delivery'] },
  { key: 'billing', label: 'Billing / Financial', dept: 'Operations', check: 'none', afterDelivery: true, subs: ['Weight Discrepancy', 'Incorrect Freight Charges', 'Wallet Deduction', 'COD Remittance', 'Refund Pending', 'Cashback Issue'] },
  { key: 'technical', label: 'Technical Issue', dept: 'Technical', check: 'none', afterDelivery: true, noAwb: true, subs: ['Order Creation Failure', 'AWB Generation Failure', 'Label Generation Issue', 'Manifest Issue', 'API Integration Issue', 'Channel Sync Issue', 'Tracking Sync Issue', 'Dashboard Error', 'Webhook Issue', 'Other Technical Issue'] },
  { key: 'sales_kam', label: 'Sales / KAM', dept: 'KAM', check: 'none', afterDelivery: true, noAwb: true, subs: ['Special Pricing', 'Incorrect Rate Card', 'Seller Commitment', 'Service Activation', 'Account Related Issue', 'Seller Complaint'] },
  { key: 'other', label: 'Other', dept: 'Operations', check: 'none', afterDelivery: true, noAwb: true, subs: ['Custom Issue'] },
];
export const catOf = (k: string) => CATEGORIES.find(c => c.key === k) ?? CATEGORIES[CATEGORIES.length - 1];
/** Duplicate key: one active escalation per AWB per issue category. Different categories are different issues. */
export const issueKey = (awb: string | null, category: string) => `${(awb || '').trim().toUpperCase()}::${category}`;
export const isCourierIssue = (e: Pick<Escalation, 'category'>) => !!catOf(e.category).courier;

/* ---------- priority ---------- */
export const PRIORITY_META: Record<Priority, { label: string; dot: string; text: string; rank: number }> = {
  critical: { label: 'Critical', dot: '#DC2626', text: 'text-[#B91C1C]', rank: 0 },
  high: { label: 'High', dot: '#EA580C', text: 'text-[#C2410C]', rank: 1 },
  medium: { label: 'Medium', dot: '#CA8A04', text: 'text-[#A16207]', rank: 2 },
  low: { label: 'Low', dot: '#94A3B8', text: 'text-[#64748B]', rank: 3 },
};
export const PRIORITIES: Priority[] = ['critical', 'high', 'medium', 'low'];

/* ---------- SLA (configurable defaults, in minutes) ---------- */
export const SLA: Record<Priority, { ack: number; resolve: number }> = {
  critical: { ack: 15, resolve: 4 * 60 },
  high: { ack: 30, resolve: 12 * 60 },
  medium: { ack: 120, resolve: 24 * 60 },
  low: { ack: 240, resolve: 48 * 60 },
};

/* ---------- statuses & state machine ---------- */
type Tone = 'neutral' | 'blue' | 'amber' | 'purple' | 'green' | 'orange';
export const STATUS_META: Record<EscStatus, { label: string; tone: Tone }> = {
  open: { label: 'Open', tone: 'neutral' },
  assigned: { label: 'Assigned', tone: 'blue' },
  acknowledged: { label: 'Acknowledged', tone: 'blue' },
  in_progress: { label: 'In Progress', tone: 'blue' },
  escalated_courier: { label: 'Escalated to Courier', tone: 'amber' },
  awaiting_courier: { label: 'Awaiting Courier', tone: 'amber' },
  awaiting_seller: { label: 'Awaiting Seller', tone: 'amber' },
  awaiting_internal: { label: 'Awaiting Internal', tone: 'purple' },
  follow_up: { label: 'Follow-up Scheduled', tone: 'blue' },
  resolution_provided: { label: 'Resolution Provided', tone: 'green' },
  resolved: { label: 'Resolved', tone: 'green' },
  closed: { label: 'Closed', tone: 'neutral' },
  reopened: { label: 'Reopened', tone: 'orange' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};
export const TONE_CLS: Record<Tone, string> = {
  neutral: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]',
  blue: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#DBEAFE]',
  amber: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  purple: 'bg-[#F5F3FF] text-[#6D28D9] border-[#E9D5FF]',
  green: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  orange: 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]',
};

export const TERMINAL: EscStatus[] = ['resolved', 'closed', 'cancelled'];
export const WAITING: EscStatus[] = ['awaiting_courier', 'awaiting_seller', 'awaiting_internal'];
export const IN_PROGRESS: EscStatus[] = ['acknowledged', 'in_progress', 'escalated_courier', 'follow_up', 'resolution_provided', 'reopened'];
export const isActive = (s: EscStatus) => !TERMINAL.includes(s);

/** Allowed next statuses. The UI never offers anything outside this map (the server enforces the same table). */
export const TRANSITIONS: Record<EscStatus, EscStatus[]> = {
  open: ['assigned', 'acknowledged', 'in_progress', 'cancelled'],
  assigned: ['acknowledged', 'in_progress', 'cancelled'],
  acknowledged: ['in_progress', 'escalated_courier', 'awaiting_seller', 'awaiting_internal', 'cancelled'],
  in_progress: ['escalated_courier', 'awaiting_courier', 'awaiting_seller', 'awaiting_internal', 'follow_up', 'resolution_provided', 'resolved'],
  escalated_courier: ['awaiting_courier', 'in_progress', 'resolution_provided', 'resolved'],
  awaiting_courier: ['in_progress', 'follow_up', 'resolution_provided', 'resolved'],
  awaiting_seller: ['in_progress', 'follow_up', 'resolved'],
  awaiting_internal: ['in_progress', 'resolved'],
  follow_up: ['in_progress', 'awaiting_courier', 'resolved'],
  resolution_provided: ['resolved', 'in_progress'],
  resolved: ['closed', 'reopened'],
  closed: ['reopened'],
  reopened: ['acknowledged', 'in_progress'],
  cancelled: [],
};
/** Statuses that require meaningful remarks (and their own form fields). */
export const NEEDS_REMARKS: EscStatus[] = ['escalated_courier', 'awaiting_seller', 'resolution_provided', 'resolved', 'reopened', 'cancelled', 'closed'];
export const RESOLUTION_CATEGORIES = ['Delivered', 'Picked up', 'Reattempt arranged', 'Courier claim raised', 'Refund / credit issued', 'Information provided to seller', 'Technical fix deployed', 'Not an issue', 'Duplicate', 'Other'];
export const CANCEL_REASONS = ['Raised by mistake', 'Duplicate of another escalation', 'Seller withdrew complaint', 'Wrong shipment', 'Other'];
export const ESCALATION_CHANNELS = ['Courier email', 'Courier portal', 'KAM / Account manager', 'Phone', 'WhatsApp group'];

/* ---------- shipment ---------- */
export const SHIP_LABEL: Record<ShipStatus, string> = {
  pickup_pending: 'Pickup Pending', picked: 'Picked Up', in_transit: 'In Transit', ofd: 'Out for Delivery', ndr: 'NDR',
  delivered: 'Delivered', rto: 'RTO In Transit', rto_delivered: 'RTO Delivered', lost: 'Lost', cancelled: 'Cancelled', unknown: 'Unknown',
};
export const COURIERS = ['Delhivery', 'Xpressbees', 'Shadowfax', 'DTDC', 'Amazon Shipping', 'Ekart', 'Blue Dart', 'Ecom Express'];

/* ---------- dates (IST) ---------- */
const IST = 'Asia/Kolkata';
export const fmtDate = (iso?: string | null) => iso ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: IST }) : '—';
export const fmtTime = (iso?: string | null) => iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: IST }).toUpperCase() : '—';
export const fmtDateTime = (iso?: string | null) => iso ? `${fmtDate(iso)}, ${fmtTime(iso)}` : '—';
export const ymdIst = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: IST });
export function ago(iso?: string | null) {
  if (!iso) return '—';
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24); return d < 30 ? `${d}d ago` : fmtDate(iso);
}
export function dur(min: number) {
  const m = Math.abs(Math.round(min));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60); if (h < 24) return `${h}h${m % 60 && h < 6 ? ` ${m % 60}m` : ''}`;
  const d = Math.floor(h / 24); return `${d}d${h % 24 ? ` ${h % 24}h` : ''}`;
}
/** Whole calendar days (IST) from `iso` to today; positive = in the past. */
export function daysSince(iso: string) {
  const a = new Date(ymdIst(iso)).getTime(); const b = new Date(ymdIst(new Date().toISOString())).getTime();
  return Math.round((b - a) / 86400000);
}

/* ---------- SLA display ---------- */
export function slaState(e: Escalation): { label: string; tone: 'ok' | 'warn' | 'breach' | 'done' | 'paused'; ackLabel?: string } {
  if (e.status === 'cancelled') return { label: 'Cancelled', tone: 'done' };
  if (e.resolvedAt) return { label: `Resolved in ${dur((new Date(e.resolvedAt).getTime() - new Date(e.createdAt).getTime()) / 60000)}`, tone: 'done' };
  const left = (new Date(e.resolutionDueAt).getTime() - Date.now()) / 60000;
  const total = SLA[e.priority].resolve;
  const ackLate = !e.acknowledgedAt && Date.now() > new Date(e.ackDueAt).getTime();
  const ackLabel = ackLate ? `Not acknowledged · ${dur((Date.now() - new Date(e.ackDueAt).getTime()) / 60000)} late` : undefined;
  if (left < 0) return { label: `${dur(left)} overdue`, tone: 'breach', ackLabel };
  return { label: `${dur(left)} remaining`, tone: left < total * 0.25 ? 'warn' : 'ok', ackLabel };
}
export const slaBreached = (e: Escalation) => isActive(e.status) && Date.now() > new Date(e.resolutionDueAt).getTime();
export const followUpDue = (e: Escalation) => isActive(e.status) && !!e.nextFollowUpAt && new Date(e.nextFollowUpAt).getTime() <= Date.now();

/* ---------- EDD / EPD check ---------- */
export interface DateVerdict { kind: 'within' | 'overdue' | 'unavailable' | 'delivered' | 'none'; date: string | null; days: number; text: string }
/** Uses the date that applies to the chosen issue. Never blocks: 'within' asks to confirm, nothing more. */
export function checkDates(s: Shipment, category: string | null): DateVerdict {
  const check: DateCheck = category ? catOf(category).check : (s.status === 'pickup_pending' ? 'epd' : 'edd');
  if (s.status === 'delivered') return { kind: 'delivered', date: s.deliveredAt, days: 0, text: `Delivered on ${fmtDate(s.deliveredAt)}.` };
  if (check === 'none') return { kind: 'none', date: null, days: 0, text: '' };
  if (check === 'epd' && s.status !== 'pickup_pending') return { kind: 'none', date: null, days: 0, text: '' };
  const date = check === 'epd' ? s.epd : s.edd;
  const what = check === 'epd' ? 'pickup' : 'delivery';
  if (!date) return { kind: 'unavailable', date: null, days: 0, text: `Expected ${what} information is currently unavailable.` };
  const d = daysSince(date);
  if (d > 0) return { kind: 'overdue', date, days: d, text: `${what === 'pickup' ? 'Pickup' : 'Delivery'} overdue by ${d} day${d > 1 ? 's' : ''}.` };
  return {
    kind: 'within', date, days: -d,
    text: `This shipment is still within its expected ${what} timeline. The expected ${what} date is ${fmtDate(date)}. You may still ${check === 'epd' ? 'raise an escalation if required' : 'proceed with the escalation'}.`,
  };
}

/* ---------- priority suggestion (configurable rules) ---------- */
export function suggestPriority(s: Shipment | null, category: string, opts: { previousUnresolved?: boolean } = {}): { p: Priority; why: string } {
  if (category === 'lost_damaged') return (s?.orderValue ?? 0) >= 10000 ? { p: 'critical', why: 'Lost / damaged, order value ₹10,000+' } : { p: 'high', why: 'Lost / damaged shipment' };
  if (!s) return { p: category === 'technical' ? 'high' : 'medium', why: category === 'technical' ? 'Technical issue' : 'Default' };
  const v = checkDates(s, category);
  if (v.kind === 'overdue' && v.days >= 5) return { p: 'critical', why: `${v.days} days past expected date` };
  if (opts.previousUnresolved) return { p: 'high', why: 'Earlier escalation on this AWB' };
  if (v.kind === 'overdue' && v.days >= 2) return { p: 'high', why: `${v.days} days past expected date` };
  if (s.attempts >= 3) return { p: 'high', why: `${s.attempts} delivery attempts` };
  if (s.lastTrackingAt && (Date.now() - new Date(s.lastTrackingAt).getTime()) > 72 * 3600000) return { p: 'high', why: 'No tracking update for 72h+' };
  if (v.kind === 'overdue') return { p: 'medium', why: 'Past expected date' };
  if (v.kind === 'within') return { p: 'low', why: 'Within expected timeline' };
  return { p: 'medium', why: 'Default' };
}

/* ---------- milestones ---------- */
export interface Milestone { key: string; label: string; state: 'done' | 'current' | 'pending' | 'skipped'; at: string | null; hint?: string }
export function stage4Label(e: Escalation) {
  if (e.assignedDept === 'Technical' || e.category === 'technical') return 'Under Investigation';
  if (isCourierIssue(e)) return 'Awaiting Courier';
  return 'Awaiting Response';
}
/** Driven by the activity events: a stage is done when an event reached it, skipped when the case moved past it without. */
export function milestones(e: Escalation, events: { type: string; to?: string | null; at: string }[]): Milestone[] {
  const asc = [...events].sort((a, b) => a.at.localeCompare(b.at));
  const lastReopen = [...asc].reverse().find(x => x.type === 'reopen' || x.to === 'reopened');
  const since = lastReopen?.at ?? '';
  const after = asc.filter(x => !since || x.at >= since);
  const first = (pred: (x: { type: string; to?: string | null }) => boolean) => after.find(pred)?.at ?? null;
  const assignedAt = asc.find(x => x.type === 'assign' || x.to === 'assigned' || x.type === 'transfer')?.at ?? (e.assignedTo ? e.createdAt : null);
  const progressAt = first(x => x.type === 'status' && IN_PROGRESS.includes(x.to as EscStatus) && x.to !== 'reopened');
  const waitAt = first(x => x.type === 'status' && (WAITING.includes(x.to as EscStatus) || x.to === 'escalated_courier'));
  const resolvedAt = e.status === 'cancelled' ? null : (TERMINAL.includes(e.status) ? e.resolvedAt ?? e.closedAt : null);
  const cur = e.status;
  const order = ['raised', 'assigned', 'progress', 'waiting', 'resolved'];
  const curIdx = cur === 'cancelled' ? -1 : TERMINAL.includes(cur) ? 4 : WAITING.includes(cur) || cur === 'escalated_courier' ? 3 : IN_PROGRESS.includes(cur) && cur !== 'reopened' ? 2 : cur === 'reopened' ? 2 : e.assignedTo || cur === 'assigned' ? 1 : 0;
  const ats: Record<string, string | null> = { raised: e.createdAt, assigned: assignedAt, progress: progressAt, waiting: waitAt, resolved: resolvedAt };
  const labels: Record<string, string> = { raised: 'Raised', assigned: 'Assigned', progress: 'In Progress', waiting: stage4Label(e), resolved: cur === 'closed' ? 'Closed' : 'Resolved' };
  return order.map((k, i) => {
    let state: Milestone['state'];
    if (cur === 'cancelled') state = ats[k] ? 'done' : 'pending';
    else if (i < curIdx) state = ats[k] ? 'done' : 'skipped';
    else if (i === curIdx) state = k === 'resolved' ? 'done' : 'current';
    else state = 'pending';
    return { key: k, label: labels[k], state, at: ats[k], hint: state === 'skipped' ? 'Not needed for this case' : undefined };
  });
}

/* ---------- AWB input ---------- */
export const normAwb = (s: string) => s.trim().replace(/\s+/g, '').toUpperCase();
export function parseAwbs(text: string) {
  const all = text.split(/[\s,;]+/).map(normAwb).filter(Boolean);
  const seen = new Set<string>(); const uniq: string[] = []; let dupes = 0;
  all.forEach(a => { if (seen.has(a)) dupes++; else { seen.add(a); uniq.push(a); } });
  return { uniq, dupes };
}
