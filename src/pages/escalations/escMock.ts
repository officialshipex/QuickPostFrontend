import type { Activity, Dept, EscStatus, Escalation, Notice, Person, Priority, Shipment, ShipStatus } from './types';
import { CATEGORIES, COURIERS, SHIP_LABEL, SLA, TERMINAL } from './config';

/* DEVELOPMENT-ONLY sample store. Loaded only on the dev server (or VITE_ESC_MOCK=1) when the escalation APIs are not
   live. Lives in memory: a reload starts again. Never imported by production code paths. */

let seed = 20270101;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const H = 3600000;
const iso = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();
const dayIso = (days: number) => new Date(Date.now() + days * 86400000).toISOString();

export const STAFF: Person[] = [
  { id: 'o1', name: 'Sameeksha', dept: 'Operations' }, { id: 'o2', name: 'Manas', dept: 'Operations' }, { id: 'o3', name: 'Priya Nair', dept: 'Operations' },
  { id: 's1', name: 'Nitin', dept: 'Sales' }, { id: 's2', name: 'Aarav Mehta', dept: 'Sales' },
  { id: 'k1', name: 'Kavya Rao', dept: 'KAM' }, { id: 'k2', name: 'Rohan Gupta', dept: 'KAM' },
  { id: 't1', name: 'Vikram Singh', dept: 'Technical' }, { id: 't2', name: 'Ishita Das', dept: 'Technical' },
];

export const db = {
  me: { id: 'me', name: 'You', dept: 'Operations' as Dept } as Person,
  shipments: [] as Shipment[],
  escalations: [] as Escalation[],
  activity: [] as Activity[],
  notices: [] as Notice[],
  seq: 10254,
  idem: new Map<string, unknown>(),
};
export const people = () => [db.me, ...STAFF.filter(s => s.id !== db.me.id)];

/* ---------- shipments ---------- */
const SELLERS = [['QP10231', 'Arjun Kapoor', 'UrbanKart Retail'], ['QP10477', 'Meera Iyer', 'Kaveri Handlooms'], ['QP10512', 'Sahil Jain', 'Jain Electronics'],
  ['QP10603', 'Neha Bansal', 'Glow Organics'], ['QP10718', 'Rahul Verma', 'Verma Auto Parts'], ['QP10822', 'Pooja Shah', 'Shah Fashion House']];
const CITIES = ['Delhi', 'Mumbai', 'Bengaluru', 'Pune', 'Jaipur', 'Lucknow', 'Kolkata', 'Hyderabad', 'Ahmedabad', 'Chandigarh', 'Indore', 'Kochi'];
const STATES: ShipStatus[] = ['pickup_pending', 'in_transit', 'in_transit', 'ofd', 'ndr', 'delivered', 'rto', 'in_transit', 'pickup_pending', 'delivered'];

function makeShipment(i: number): Shipment {
  const status = STATES[i % STATES.length];
  const created = 2 + Math.floor(rnd() * 12);
  const seller = SELLERS[i % SELLERS.length];
  const awb = `1435596${String(287142 + i * 37).padStart(7, '0')}`;
  const eddOffset = status === 'pickup_pending' ? 3 : Math.round(rnd() * 8) - 5;
  const s: Shipment = {
    awb, orderId: `QP-ORD-${48210 + Math.floor(i / 2) * 3}`, courier: COURIERS[i % 5], shipmentType: i % 9 === 0 ? 'Reverse' : 'Forward',
    paymentMode: i % 3 === 0 ? 'Prepaid' : 'COD', orderValue: i % 11 === 0 ? null : 450 + Math.round(rnd() * 14000),
    createdAt: iso(created * 24 * H), status, statusLabel: SHIP_LABEL[status],
    lastTrackingAt: i % 13 === 0 ? null : iso((rnd() * 90 + 1) * H), lastLocation: i % 13 === 0 ? null : `${pick(CITIES)} Hub`,
    sellerId: seller[0], sellerName: seller[1], businessName: seller[2], salesExec: i % 2 ? 'Nitin' : 'Aarav Mehta', kam: i % 3 ? 'Kavya Rao' : 'Rohan Gupta',
    epd: i % 7 === 0 ? null : dayIso(status === 'pickup_pending' ? (i % 4 === 0 ? 2 : -2) : -(created - 1)),
    pickedAt: status === 'pickup_pending' ? null : iso((created - 1) * 24 * H),
    edd: i % 8 === 0 ? null : dayIso(eddOffset), deliveredAt: status === 'delivered' ? iso(20 * H) : null,
    attempts: status === 'ndr' ? 2 + (i % 2) : status === 'delivered' ? 1 : 0, lastAttemptAt: status === 'ndr' ? iso(8 * H) : null,
    pickupCity: pick(CITIES), destinationCity: pick(CITIES),
  };
  return s;
}
for (let i = 0; i < 44; i++) db.shipments.push(makeShipment(i));

/** Sample shipment for any AWB / order id typed in dummy mode (in transit, EDD passed 2 days ago). */
export function dummyShipment(q: string): Shipment {
  const base = makeShipment(db.shipments.length + 1);
  const isOrder = /^QP-?ORD/i.test(q) || /[A-Z]-/.test(q);
  return { ...base, awb: isOrder ? base.awb : q, orderId: isOrder ? q : base.orderId, status: 'in_transit', statusLabel: SHIP_LABEL.in_transit,
    edd: dayIso(-2), epd: dayIso(-5), pickedAt: iso(4 * 24 * H), deliveredAt: null, attempts: 0, lastAttemptAt: null };
}

/* ---------- escalations ---------- */
const STATUS_MIX: EscStatus[] = ['open', 'assigned', 'acknowledged', 'in_progress', 'escalated_courier', 'awaiting_courier', 'awaiting_seller', 'awaiting_internal',
  'follow_up', 'resolved', 'closed', 'in_progress', 'awaiting_courier', 'reopened', 'resolved', 'open', 'cancelled', 'in_progress'];
const UPDATES: Record<string, string[]> = {
  Operations: ['Delhi destination hub has been contacted. Delivery has been requested for tomorrow.', 'Escalated to the courier support team with shipment details.', 'Courier confirmed the shipment is at the destination hub; reattempt planned.', 'Requested POD and delivery executive details from the courier.'],
  Sales: ['Seller reported that the shipment has been pending beyond EDD.', 'Seller confirmed the customer is available all day.', 'Informed the seller about the courier response.'],
  KAM: ['Spoke to the seller; they need an update by end of day.', 'Seller shared the alternate customer number.'],
  Technical: ['Reproduced the issue; logs shared with the integration team.', 'Fix deployed; waiting for the seller to retry the sync.'],
};
const COURIER_REPLIES = ['Shipment will be delivered within 24 hours.', 'Customer was not reachable; reattempt scheduled.', 'Investigation opened with the hub, ETA 48 hours.'];

function pushAct(a: Omit<Activity, 'id'>) { db.activity.push({ ...a, id: `ac${db.activity.length + 1}` }); }

function makeEscalation(i: number) {
  const s = db.shipments[i % db.shipments.length];
  const cat = s.status === 'pickup_pending' ? CATEGORIES[0] : s.status === 'delivered' ? (i % 2 ? CATEGORIES[6] : CATEGORIES[5]) : s.status === 'ndr' ? CATEGORIES[3] : s.status === 'rto' ? CATEGORIES[4]
    : i % 9 === 4 ? CATEGORIES[8] : i % 5 === 0 ? CATEGORIES[2] : CATEGORIES[1];
  const status = STATUS_MIX[i % STATUS_MIX.length];
  const priority: Priority = (['high', 'medium', 'critical', 'medium', 'low', 'high'] as Priority[])[i % 6];
  const ageH = i < 6 ? 2 + i * 1.5 : 6 + rnd() * 24 * 12;
  const created = Date.now() - ageH * H;
  const raiser = i % 4 === 0 ? db.me : pick(STAFF.filter(p => p.dept !== 'Technical' || cat.key === 'technical'));
  const dept: Dept = cat.dept;
  const assignee = status === 'open' ? null : pick(STAFF.filter(p => p.dept === dept)) ?? null;
  const assigned = i % 5 === 1 && status !== 'open' ? db.me : assignee;
  const code = `QP-ESC-${db.seq++}`;
  const id = `esc${i + 1}`;
  const e: Escalation = {
    id, code, awb: cat.key === 'technical' && i % 2 ? null : s.awb, orderId: s.orderId, reference: cat.key === 'technical' && i % 2 ? s.sellerId : null,
    sellerId: s.sellerId, sellerName: s.businessName, courier: s.courier, category: cat.key, subcategory: cat.subs[i % cat.subs.length],
    subject: `${cat.subs[i % cat.subs.length]} — ${s.awb}`, description: 'Seller reports the shipment has not moved as expected and the end customer is following up.',
    sellerRemarks: i % 3 ? 'Customer is calling repeatedly; please expedite.' : null,
    courierRemarks: cat.courier ? `${cat.subs[i % cat.subs.length]}: please share current status and expedite delivery.` : null,
    requestedAction: cat.courier ? pick(['Reattempt delivery', 'Share POD', 'Expedite pickup', 'Update tracking']) : null, customerAvailability: i % 2 ? 'Available 10 AM – 7 PM' : null,
    priority, status, raisedBy: raiser, assignedDept: dept, assignedTo: assigned, followers: [raiser.id, ...(i % 6 === 2 ? ['me'] : [])],
    shipment: { status: s.status, statusLabel: s.statusLabel, epd: s.epd, edd: s.edd, pickedAt: s.pickedAt, lastTrackingAt: s.lastTrackingAt, createdAt: s.createdAt, paymentMode: s.paymentMode, deliveredAt: s.deliveredAt },
    courierTicketId: ['escalated_courier', 'awaiting_courier', 'follow_up'].includes(status) ? `CT-${700000 + i * 13}` : null,
    nextFollowUpAt: TERMINAL.includes(status) ? null : new Date(Date.now() + (i % 3 === 0 ? -3 : 5 + i % 20) * H).toISOString(),
    expectedResolutionAt: null,
    ackDueAt: new Date(created + SLA[priority].ack * 60000).toISOString(), resolutionDueAt: new Date(created + SLA[priority].resolve * 60000).toISOString(),
    acknowledgedAt: ['open', 'assigned'].includes(status) ? null : new Date(created + 20 * 60000).toISOString(),
    resolvedAt: ['resolved', 'closed'].includes(status) ? new Date(created + Math.min(ageH * 0.8, 30) * H).toISOString() : null,
    closedAt: status === 'closed' ? new Date(created + Math.min(ageH * 0.9, 40) * H).toISOString() : null,
    createdAt: new Date(created).toISOString(), updatedAt: new Date(created + ageH * 0.6 * H).toISOString(), latest: null,
    resolution: ['resolved', 'closed'].includes(status) ? { category: 'Delivered', summary: 'Courier delivered the shipment after the hub was escalated.' } : null,
    reopenCount: status === 'reopened' ? 1 : 0, transferCount: i % 7 === 3 ? 1 : 0,
    suggestion: s.status === 'delivered' && cat.key !== 'pod' && !TERMINAL.includes(status) ? 'Tracking now shows Delivered. Consider resolving after confirming with the seller.' : null,
  };
  // timeline (oldest first)
  const t = (frac: number) => new Date(created + ageH * frac * H).toISOString();
  pushAct({ escId: id, type: 'created', by: raiser, at: e.createdAt, text: e.description, to: 'open' });
  if (s.status !== 'delivered' && e.shipment?.edd && new Date(e.shipment.edd) > new Date(created)) pushAct({ escId: id, type: 'warning', by: raiser, at: e.createdAt, text: `Raised within the expected delivery timeline (EDD ${new Date(e.shipment.edd).toLocaleDateString('en-IN')}). Warning acknowledged.` });
  if (assigned) pushAct({ escId: id, type: 'assign', by: STAFF[0], at: t(0.05), text: `Assigned to ${assigned.name} (${dept}).`, to: assigned.name });
  if (e.acknowledgedAt) pushAct({ escId: id, type: 'status', by: assigned ?? STAFF[0], at: e.acknowledgedAt, from: 'assigned', to: 'acknowledged', text: 'Escalation acknowledged.' });
  if (!['open', 'assigned', 'acknowledged', 'cancelled'].includes(status)) {
    pushAct({ escId: id, type: 'status', by: assigned ?? STAFF[1], at: t(0.2), from: 'acknowledged', to: 'in_progress', text: pick(UPDATES[dept] ?? UPDATES.Operations) });
    pushAct({ escId: id, type: 'update', by: pick(STAFF.filter(p => p.dept === 'Sales' || p.dept === 'KAM')), at: t(0.3), text: pick(UPDATES.Sales) });
  }
  if (['escalated_courier', 'awaiting_courier', 'follow_up', 'resolved', 'closed', 'reopened'].includes(status) && cat.courier) {
    pushAct({ escId: id, type: 'status', by: STAFF[1], at: t(0.4), from: 'in_progress', to: 'escalated_courier', text: `Escalated to ${s.courier} through the courier support team.`, fields: { 'Courier ticket': e.courierTicketId ?? 'CT-700120', Channel: 'Courier email' } });
    if (status !== 'escalated_courier') pushAct({ escId: id, type: 'courier', by: STAFF[0], at: t(0.5), text: `${s.courier}: ${pick(COURIER_REPLIES)}` });
    if (status === 'awaiting_courier') pushAct({ escId: id, type: 'status', by: STAFF[0], at: t(0.55), from: 'escalated_courier', to: 'awaiting_courier', text: 'Waiting for the courier to confirm the reattempt.' });
  }
  if (['awaiting_seller', 'awaiting_internal'].includes(status)) pushAct({ escId: id, type: 'status', by: assigned ?? STAFF[0], at: t(0.5), from: 'in_progress', to: status, text: status === 'awaiting_seller' ? 'Asked the seller for the customer’s alternate number.' : 'Waiting for the Technical team to confirm the label data.' });
  if (status === 'follow_up') pushAct({ escId: id, type: 'follow_up', by: assigned ?? STAFF[0], at: t(0.6), to: 'follow_up', text: 'Follow-up scheduled with the courier hub.' });
  if (e.transferCount) pushAct({ escId: id, type: 'transfer', by: STAFF[3], at: t(0.15), from: 'Sales', to: dept, text: `Transferred from Sales to ${dept}. Reason: needs courier coordination.` });
  if (['resolved', 'closed', 'reopened'].includes(status)) pushAct({ escId: id, type: 'resolution', by: STAFF[0], at: e.resolvedAt ?? t(0.8), from: 'in_progress', to: 'resolved', text: 'Courier delivered the shipment after the hub was escalated.', fields: { 'Resolution': 'Delivered', 'Seller informed': 'Yes' } });
  if (status === 'closed') pushAct({ escId: id, type: 'status', by: STAFF[0], at: e.closedAt!, from: 'resolved', to: 'closed', text: 'Closed after seller confirmation.' });
  if (status === 'reopened') pushAct({ escId: id, type: 'reopen', by: STAFF[3], at: t(0.9), from: 'resolved', to: 'reopened', text: 'Seller says the customer never received the parcel.', fields: { 'Reopening reason': 'Customer denies delivery' } });
  if (status === 'cancelled') pushAct({ escId: id, type: 'status', by: raiser, at: t(0.3), from: 'open', to: 'cancelled', text: 'Raised by mistake.', fields: { 'Cancellation reason': 'Raised by mistake' } });
  if (e.suggestion) pushAct({ escId: id, type: 'system', by: null, at: t(0.95), text: 'Shipment status changed to Delivered. Resolution suggested — please confirm with the seller.' });
  const last = [...db.activity].reverse().find(a => a.escId === id && a.type !== 'warning');
  if (last) { e.latest = { text: last.text, at: last.at, by: last.by?.name ?? 'System' }; e.updatedAt = last.at; }
  db.escalations.push(e);
}
for (let i = 0; i < 64; i++) makeEscalation(i);
db.escalations.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/* ---------- notifications ---------- */
db.escalations.filter(e => e.followers.includes('me') || e.raisedBy.id === 'me' || e.assignedTo?.id === 'me').slice(0, 9).forEach((e, i) => {
  db.notices.push({ id: `n${i}`, escId: e.id, code: e.code, awb: e.awb, read: i > 3, at: iso((i * 2.5 + 0.2) * H),
    text: i % 3 === 0 ? `${e.latest?.by ?? 'Sameeksha'} updated escalation #${e.code} for AWB ${e.awb ?? '—'}.` : i % 3 === 1 ? `Your escalation #${e.code} has been transferred to ${e.assignedDept}.` : `Manas has received a courier response for AWB ${e.awb ?? '—'}.` });
});
