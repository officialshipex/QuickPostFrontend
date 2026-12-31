import type {
  AssignmentLog, CommercialRequest, Escalation, FollowUp, KamDashboard, KamMember, KamPerformance, KamSeller, UnassignedSeller,
} from './types';
import { categoryFor, classifyHealth } from './rules';
import type { CallLog, CodSummary, KamShipment, RateRow, ShipmentStatus, SupportTicket, TimelineEvent, WalletTxn } from './types';

/* DEVELOPMENT-ONLY sample data for the KAM module. Used by kamApi.ts only while the KAM backend is not live
   (dev server, or VITE_KAM_MOCK=1). Pages show a "Sample data" badge whenever this is in use. Deterministic,
   so the same rows appear on every reload. Never imported by components directly. */

let seed = 20261231;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const int = (a: number, b: number) => Math.floor(a + rnd() * (b - a + 1));
const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];
const daysAgo = (d: number, h = 11) => { const t = new Date(); t.setDate(t.getDate() - d); t.setHours(h, int(0, 59), 0, 0); return t.toISOString(); };
const daysAhead = (d: number, h = 11) => daysAgo(-d, h);

const NAMES = ['Urban Threads', 'Ganga Organics', 'PixelKart', 'Shree Balaji Traders', 'Mehta Electronics', 'Kaya Naturals', 'Royal Footwear', 'BlueOak Home',
  'Spice Route Foods', 'Aarav Fashion', 'TechNest India', 'Pure Ayur', 'Desi Crafts Co', 'Velvet Lane', 'Nova Gadgets', 'GreenLeaf Tea', 'Sundar Sarees',
  'Fitzone Gear', 'Little Sprouts', 'Craftsy Hub', 'Zenith Mobiles', 'Rangoli Decor', 'Trendy Toes', 'Healthy Bites', 'Nirmal Jewels', 'Bharat Tools',
  'Silk & Stone', 'Kiddo World', 'Aroma Candles', 'Swift Auto Parts', 'Mango Leaf Apparel', 'Om Sai Stationers', 'Lotus Beauty', 'Metro Bags',
  'Himalaya Herbals Store', 'Classic Watches', 'Fresh Farm Direct', 'Galaxy Toys', 'Indigo Prints', 'Saffron Kitchen', 'Peak Sports', 'Elite Optics',
  'Cotton Craft', 'Shine Cosmetics', 'Arjun Hardware', 'Pearl Home Linen', 'Vasant Books', 'Krishna Dairy Products', 'Lumina Lights', 'Rustic Wood Art',
  'Coastal Spices', 'Bloom Florals', 'Nukkad Snacks', 'Prime Pet Care', 'Vintage Vibes', 'Daily Basket'];
const PEOPLE = ['Rohit Sharma', 'Priya Nair', 'Aman Gupta', 'Sneha Patil', 'Vikram Rao', 'Neha Joshi', 'Karan Mehta', 'Pooja Iyer', 'Arjun Singh', 'Divya Reddy'];
const PLACES: [string, string][] = [['Mumbai', 'Maharashtra'], ['Pune', 'Maharashtra'], ['Delhi', 'Delhi'], ['Jaipur', 'Rajasthan'], ['Surat', 'Gujarat'],
  ['Ahmedabad', 'Gujarat'], ['Bengaluru', 'Karnataka'], ['Chennai', 'Tamil Nadu'], ['Hyderabad', 'Telangana'], ['Kolkata', 'West Bengal'], ['Lucknow', 'Uttar Pradesh'], ['Indore', 'Madhya Pradesh']];
const SALES = ['Ankit Verma', 'Ritu Malhotra', 'Sahil Khan', 'Meera Das'];
export const ME = 'Kavya Menon';

function makeSeller(i: number): KamSeller {
  const profile = rnd();
  // a believable mix: growing, steady, dropping, stopped
  const base = int(8, 160);
  const prev7 = base * 7 + int(0, 40);
  const factor = profile < 0.18 ? 1.25 + rnd() * 0.6 : profile < 0.55 ? 0.85 + rnd() * 0.3 : profile < 0.72 ? 0.62 + rnd() * 0.14 : profile < 0.86 ? 0.2 + rnd() * 0.35 : 0;
  const last7 = Math.round(prev7 * factor);
  const stoppedDays = factor === 0 ? (rnd() < 0.5 ? int(7, 20) : int(30, 75)) : int(0, 2);
  const thisMonth = Math.round(last7 * 4.1 + int(0, 60));
  const lastMonth = Math.round(prev7 * 4.2 + int(0, 60));
  const lifetime = 250 + int(150, 22000);
  const [city, state] = pick(PLACES);
  const name = NAMES[i % NAMES.length];
  const assignedDaysAgo = i < 6 ? int(0, 10) : int(15, 320);
  const health = classifyHealth({ prev: prev7, cur: last7, daysSinceLastShipment: stoppedDays });
  const delivery = 72 + rnd() * 22;
  const rto = Math.max(2, 100 - delivery - rnd() * 8);
  const contactedAgo = i < 6 ? null : int(0, 25);
  return {
    id: `s${1000 + i}`,
    sellerCode: `QP${(482100 + i * 37).toString()}`,
    businessName: name,
    registeredName: `${name} Pvt Ltd`,
    contactPerson: pick(PEOPLE),
    phone: `9${int(100000000, 999999999)}`,
    email: `${name.toLowerCase().replace(/[^a-z]+/g, '')}@example.com`,
    city, state,
    kycStatus: rnd() < 0.9 ? 'verified' : 'pending',
    joinedAt: daysAgo(assignedDaysAgo + int(30, 400)),
    kamAssignedAt: daysAgo(assignedDaysAgo),
    shipmentCountAtAssignment: 250 + int(0, 40),
    originalSalesExec: pick(SALES),
    currentKam: ME,
    isNew: i < 6,
    shipments: { today: factor === 0 ? 0 : Math.round(last7 / 7 + int(-3, 6)), last7, prev7, thisMonth, lastMonth, lifetime, sinceAssignment: Math.max(0, lifetime - 270) },
    finance: { walletBalance: int(0, 9) < 2 ? int(80, 900) : int(2500, 185000), monthlyRecharge: int(5, 400) * 1000, lastRechargeAt: daysAgo(int(0, 30)), pendingCod: int(0, 320) * 1000 },
    performance: { deliveryPct: delivery, rtoPct: rto, ndrPct: 3 + rnd() * 9, growthPct: lastMonth > 0 ? ((thisMonth - lastMonth) / lastMonth) * 100 : null },
    lastShipmentAt: daysAgo(stoppedDays),
    lastContactedAt: contactedAgo == null ? null : daysAgo(contactedAgo),
    nextFollowUpAt: rnd() < 0.6 ? daysAhead(int(-3, 7)) : null,
    health,
    category: categoryFor(thisMonth),
    openTickets: int(0, 9) < 3 ? int(1, 4) : 0,
  };
}

export const MOCK_SELLERS: KamSeller[] = NAMES.map((_, i) => makeSeller(i));

export function mockDashboard(days: number): KamDashboard {
  const S = MOCK_SELLERS;
  const total = S.reduce((a, s) => a + s.shipments.last7, 0) * (days / 7);
  const prev = S.reduce((a, s) => a + s.shipments.prev7, 0) * (days / 7);
  const hd = { growing: 0, healthy: 0, attention: 0, at_risk: 0, inactive: 0, dormant: 0 } as KamDashboard['healthDistribution'];
  S.forEach(s => { hd[s.health.status]++; });
  const points = Math.max(7, Math.min(days, 31));
  const trend = Array.from({ length: points }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (points - 1 - i));
    const wave = 1 + Math.sin(i / 2.2) * 0.12;
    return { date: d.toISOString().slice(0, 10), current: Math.round((total / points) * wave * (0.9 + rnd() * 0.2)), previous: Math.round((prev / points) * (0.92 + rnd() * 0.16)) };
  });
  const attention = S.filter(s => ['at_risk', 'attention', 'inactive', 'dormant'].includes(s.health.status))
    .sort((a, b) => (b.shipments.prev7 - b.shipments.last7) - (a.shipments.prev7 - a.shipments.last7)).slice(0, 8);
  const top = [...S].sort((a, b) => b.shipments.thisMonth - a.shipments.thisMonth).slice(0, 6);
  const t = Math.round(total);
  return {
    portfolio: { total: S.length, newlyAssigned: S.filter(s => s.isNew).length, active: S.filter(s => !['inactive', 'dormant'].includes(s.health.status)).length,
      atRisk: hd.at_risk + hd.attention, inactive: hd.inactive + hd.dormant, retentionPct: 91.4 },
    business: {
      todayShipments: S.reduce((a, s) => a + s.shipments.today, 0), totalShipments: t, prevTotalShipments: Math.round(prev),
      totalRecharge: S.reduce((a, s) => a + s.finance.monthlyRecharge, 0) * (days / 30), prevTotalRecharge: S.reduce((a, s) => a + s.finance.monthlyRecharge, 0) * (days / 30) * 0.93,
      shippingRevenue: t * 71, prevShippingRevenue: prev * 69, avgDailyShipments: t / days,
      deliveryPct: 86.2, prevDeliveryPct: 84.9, rtoPct: 8.4, prevRtoPct: 9.1,
    },
    trend,
    healthDistribution: hd,
    statusDistribution: { delivered: Math.round(t * 0.71), inTransit: Math.round(t * 0.12), pendingPickup: Math.round(t * 0.05), ndr: Math.round(t * 0.04), rto: Math.round(t * 0.065), exceptions: Math.round(t * 0.015) },
    targets: [
      { key: 'shipments', label: 'Shipment target', achieved: Math.round(t * (30 / days) * 0.8), target: 60000, unit: 'count' },
      { key: 'retention', label: 'Retention target', achieved: 91.4, target: 95, unit: 'pct' },
      { key: 'reactivation', label: 'Reactivation target', achieved: 3, target: 6, unit: 'count' },
      { key: 'revenue', label: 'Revenue target', achieved: t * 71 * (30 / days) * 0.8, target: 4500000, unit: 'inr' },
    ],
    priority: [
      { key: 'overdue', label: 'Overdue follow-ups', count: MOCK_FOLLOWUPS.filter(f => f.status === 'pending' && new Date(f.dueAt) < startOfToday()).length, to: '/admin/kam/follow-ups?tab=overdue', tone: 'critical' },
      { key: 'new', label: 'New sellers awaiting contact', count: S.filter(s => s.isNew && !s.lastContactedAt).length, to: '/admin/kam/sellers?tab=new', tone: 'warning' },
      { key: 'drop', label: 'Significant volume drop', count: hd.at_risk, to: '/admin/kam/sellers?tab=at_risk', tone: 'critical' },
      { key: 'noship', label: 'Sellers without shipments', count: hd.inactive + hd.dormant, to: '/admin/kam/sellers?tab=inactive', tone: 'warning' },
      { key: 'rto', label: 'High RTO sellers', count: S.filter(s => s.performance.rtoPct >= 15).length, to: '/admin/kam/sellers?minRto=15', tone: 'warning' },
      { key: 'esc', label: 'Pending escalations', count: MOCK_ESCALATIONS.filter(e => !['resolved', 'closed'].includes(e.status)).length, to: '/admin/kam/escalations', tone: 'neutral' },
      { key: 'sla', label: 'SLA breached tickets', count: MOCK_ESCALATIONS.filter(e => !['resolved', 'closed'].includes(e.status) && new Date(e.slaDueAt) < new Date()).length, to: '/admin/kam/escalations?sla=breached', tone: 'critical' },
      { key: 'wallet', label: 'Low wallet balance', count: S.filter(s => s.finance.walletBalance < 1000).length, to: '/admin/kam/sellers?lowWallet=1', tone: 'neutral' },
    ],
    attention,
    top,
  };
}
function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }

const FU_TYPES: FollowUp['type'][] = ['intro', 'check_in', 'volume_drop', 'issue', 'pricing', 'reactivation'];
export const MOCK_FOLLOWUPS: FollowUp[] = Array.from({ length: 26 }, (_, i) => {
  const s = MOCK_SELLERS[(i * 3) % MOCK_SELLERS.length];
  const done = i % 5 === 4;
  const due = i % 4 === 0 ? daysAgo(int(1, 4), int(10, 17)) : i % 4 === 1 ? daysAgo(0, int(10, 18)) : daysAhead(int(1, 6), int(10, 17));
  const type = s.isNew ? 'intro' : pick(FU_TYPES);
  return {
    id: `f${i + 1}`, sellerId: s.id, sellerName: s.businessName, type, source: type === 'intro' || type === 'volume_drop' ? 'auto' : 'manual',
    priority: pick(['low', 'medium', 'high', 'critical'] as const), dueAt: due, channel: pick(['call', 'call', 'whatsapp', 'email'] as const),
    remarks: type === 'intro' ? 'Introductory call after KAM assignment' : type === 'volume_drop' ? s.health.reason : 'Regular account check-in',
    status: done ? 'completed' : 'pending', ...(done ? { disposition: 'connected' as const, completedAt: daysAgo(int(0, 3)), outcomeRemarks: 'Discussed volumes; seller plans a festive push.' } : {}),
  };
});

const CATS = ['Pickup Delay', 'Delivery Delay', 'Fake Delivery Attempt', 'EDD Breach', 'Lost Shipment', 'COD Remittance', 'Weight Dispute', 'Pricing Issue'];
const DEPTS = ['Operations', 'Finance', 'Courier Relations', 'Tech'];
export const MOCK_ESCALATIONS: Escalation[] = Array.from({ length: 12 }, (_, i) => {
  const s = MOCK_SELLERS[(i * 5 + 2) % MOCK_SELLERS.length];
  const status = pick(['open', 'assigned', 'in_progress', 'awaiting_courier', 'awaiting_seller', 'resolved'] as const);
  const created = daysAgo(int(0, 9), int(9, 18));
  const cat = pick(CATS);
  return {
    id: `e${i + 1}`, ticketNo: `ESC-${(24180 + i).toString()}`, sellerId: s.id, sellerName: s.businessName, category: cat, department: pick(DEPTS),
    awbs: [`7${int(100000000, 999999999)}`], priority: pick(['medium', 'high', 'critical'] as const), subject: `${cat} — ${s.businessName}`,
    description: 'Seller reported the issue on call. Courier tracking has not moved; please check with the hub.', status, createdAt: created,
    updatedAt: daysAgo(int(0, 2)), slaDueAt: new Date(new Date(created).getTime() + int(24, 96) * 3600000).toISOString(),
    history: [{ at: created, by: ME, text: 'Escalation raised', kind: 'status' }, { at: daysAgo(0, 12), by: 'Operations', text: 'Checking with the courier hub.', kind: 'comment' }],
  };
});

export const MOCK_REQUESTS: CommercialRequest[] = Array.from({ length: 7 }, (_, i) => {
  const s = MOCK_SELLERS[(i * 7 + 1) % MOCK_SELLERS.length];
  return {
    id: `r${i + 1}`, sellerId: s.id, sellerName: s.businessName, type: pick(['rate_card', 'courier_pricing', 'cashback', 'free_vas', 'early_cod'] as const),
    currentPricing: '₹38 / 0.5 kg (Zone A)', requestedPricing: '₹33 / 0.5 kg (Zone A)', currentMonthlyVolume: s.shipments.thisMonth,
    expectedMonthlyVolume: Math.round(s.shipments.thisMonth * 1.4), competitorPricing: '₹32 / 0.5 kg', justification: 'Seller has a competitor quote and plans to move 40% more volume.',
    validity: '90 days', status: pick(['pending', 'under_review', 'approved', 'rejected'] as const), createdAt: daysAgo(int(1, 20)),
  };
});

export const MOCK_PERFORMANCE: KamPerformance = {
  period: 'This month',
  metrics: [
    { key: 'assigned', label: 'Total assigned sellers', value: String(MOCK_SELLERS.length) },
    { key: 'new', label: 'Newly assigned', value: String(MOCK_SELLERS.filter(s => s.isNew).length) },
    { key: 'retained', label: 'Retained sellers', value: '48' },
    { key: 'reactivated', label: 'Reactivated sellers', value: '3' },
    { key: 'calls', label: 'Total calls', value: '412', hint: 'From the calling system' },
    { key: 'connected', label: 'Connected calls', value: '287' },
    { key: 'talk', label: 'Total talk time', value: '31h 40m' },
    { key: 'unique', label: 'Unique sellers contacted', value: '44' },
    { key: 'fuDone', label: 'Follow-ups completed', value: '96' },
    { key: 'fuOverdue', label: 'Overdue follow-ups', value: '5' },
    { key: 'escRaised', label: 'Escalations raised', value: '18' },
    { key: 'escResolved', label: 'Escalations resolved', value: '15', hint: 'Avg resolution 26h' },
  ],
  kpis: [
    { key: 'shipmentGrowth', label: 'Shipment growth', weight: 30, achievedPct: 82, detail: '+8.2% vs target +10% (assigned period only)' },
    { key: 'retention', label: 'Seller retention', weight: 25, achievedPct: 96, detail: '91.4% retained vs 95% target' },
    { key: 'revenueGrowth', label: 'Revenue growth', weight: 15, achievedPct: 74, detail: '+5.9% vs target +8%' },
    { key: 'reactivation', label: 'Seller reactivation', weight: 15, achievedPct: 50, detail: '3 of 6 dormant sellers reactivated' },
    { key: 'resolution', label: 'Issue resolution', weight: 10, achievedPct: 83, detail: '15 of 18 escalations resolved' },
    { key: 'followUps', label: 'Follow-up completion', weight: 5, achievedPct: 95, detail: '96 of 101 due follow-ups done' },
  ],
  score: 0,
};
MOCK_PERFORMANCE.score = Math.round(MOCK_PERFORMANCE.kpis.reduce((a, k) => a + (k.weight * Math.min(100, k.achievedPct)) / 100, 0));

export const MOCK_KAMS: KamMember[] = [ME, 'Rahul Bansal', 'Shruti Kulkarni', 'Imran Qureshi'].map((name, i) => ({
  id: `k${i + 1}`, name, email: `${name.split(' ')[0].toLowerCase()}@quickpost.example`, capacity: 60, assigned: [56, 48, 61, 22][i], active: [49, 41, 52, 20][i],
  shipments: [41200, 35800, 46100, 12900][i], growthPct: [8.2, 3.1, 11.4, -2.6][i], retentionPct: [91.4, 88.0, 93.7, 95.1][i], reactivated: [3, 1, 4, 0][i],
  calls: [412, 351, 466, 140][i], talkMinutes: [1900, 1620, 2210, 610][i], pendingFollowUps: [5, 11, 2, 1][i], escalations: [18, 12, 21, 4][i], score: [81, 69, 88, 72][i],
}));

export const MOCK_UNASSIGNED: UnassignedSeller[] = Array.from({ length: 5 }, (_, i) => ({
  id: `u${i + 1}`, sellerCode: `QP${490300 + i * 11}`, businessName: ['Sparrow Studio', 'Nexa Wellness', 'Gully Gear', 'Amber Attire', 'Tiffin Box Co'][i],
  lifetimeShipments: 250 + int(0, 30), reachedAt: daysAgo(i), salesExec: pick(SALES),
}));

export const MOCK_AUDIT: AssignmentLog[] = MOCK_SELLERS.slice(0, 8).map((s, i) => ({
  id: `a${i + 1}`, at: s.kamAssignedAt, seller: s.businessName, from: i % 4 === 3 ? 'Rahul Bansal' : null, to: ME,
  by: i % 4 === 3 ? 'Admin' : 'System', source: i % 4 === 3 ? 'transfer' : 'auto', note: i % 4 === 3 ? 'Portfolio rebalanced' : `Reached ${s.shipmentCountAtAssignment} shipments`,
}));

/* ---------- per-seller detail (Seller 360) ---------- */

const COURIERS = ['Delhivery', 'Xpressbees', 'Ekart', 'Blue Dart', 'Shadowfax', 'DTDC', 'Amazon Shipping'];
const CITIES = ['Mumbai', 'Delhi', 'Bengaluru', 'Patna', 'Guwahati', 'Kochi', 'Nagpur', 'Bhopal', 'Raipur', 'Ranchi', 'Dehradun', 'Madurai'];
const STATUS_POOL: ShipmentStatus[] = ['delivered', 'delivered', 'delivered', 'delivered', 'delivered', 'in_transit', 'in_transit', 'out_for_delivery', 'pending_pickup', 'ndr', 'rto', 'exception'];
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

function sellerRnd(id: string) { let x = hash(id) || 1; return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; }

export function mockShipments(sellers: KamSeller[] = MOCK_SELLERS, perSeller = 6): KamShipment[] {
  const out: KamShipment[] = [];
  sellers.forEach(s => {
    const r = sellerRnd(s.id);
    const n = s.health.status === 'dormant' ? 0 : perSeller;
    for (let i = 0; i < n; i++) {
      const status = STATUS_POOL[Math.floor(r() * STATUS_POOL.length)];
      const created = daysAgo(Math.floor(r() * 12), 9 + Math.floor(r() * 9));
      const cod = r() < 0.55;
      const awb = `${Math.floor(1e11 + r() * 8.9e11)}`;
      out.push({
        awb, orderId: `ORD${Math.floor(100000 + r() * 899999)}`, sellerId: s.id, sellerName: s.businessName, courier: COURIERS[Math.floor(r() * COURIERS.length)], status,
        delayed: ['in_transit', 'pending_pickup', 'out_for_delivery'].includes(status) && r() < 0.35, createdAt: created, updatedAt: daysAgo(Math.floor(r() * 2)),
        paymentMode: cod ? 'cod' : 'prepaid', charge: Math.round(45 + r() * 120), codAmount: cod ? Math.round(300 + r() * 2700) : 0, weightKg: +(0.3 + r() * 2.5).toFixed(2),
        zone: 'ABCDE'[Math.floor(r() * 5)], destination: CITIES[Math.floor(r() * CITIES.length)],
        events: [{ at: created, text: 'Shipment created' }, { at: created, text: 'Pickup scheduled' }, ...(status !== 'pending_pickup' ? [{ at: daysAgo(1), text: 'In transit — reached hub' }] : []),
          ...(status === 'delivered' ? [{ at: daysAgo(0), text: 'Delivered' }] : status === 'ndr' ? [{ at: daysAgo(0), text: 'Delivery attempt failed — customer unavailable' }] : status === 'rto' ? [{ at: daysAgo(0), text: 'RTO initiated' }] : [])],
      });
    }
  });
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
let shipCache: KamShipment[] | null = null;
export const allShipments = () => (shipCache ??= mockShipments());

export function mockTransactions(s: KamSeller): WalletTxn[] {
  const r = sellerRnd(s.id + 'w'); let bal = s.finance.walletBalance; const out: WalletTxn[] = [];
  for (let i = 0; i < 18; i++) {
    const kind = r();
    const t: WalletTxn = kind < 0.2 ? { id: `t${i}`, at: daysAgo(i, 11), type: 'credit', category: 'recharge', amount: Math.round(5000 + r() * 45000), ref: `PG${Math.floor(1e9 + r() * 9e9)}`, balanceAfter: 0 }
      : kind < 0.3 ? { id: `t${i}`, at: daysAgo(i, 13), type: 'credit', category: r() < 0.5 ? 'refund' : 'cashback', amount: Math.round(50 + r() * 900), ref: `RF${Math.floor(1e6 + r() * 9e6)}`, balanceAfter: 0 }
      : kind < 0.38 ? { id: `t${i}`, at: daysAgo(i, 15), type: 'debit', category: r() < 0.5 ? 'rto' : 'weight', amount: Math.round(60 + r() * 400), ref: `AWB${Math.floor(1e9 + r() * 9e9)}`, balanceAfter: 0 }
      : { id: `t${i}`, at: daysAgo(i, 17), type: 'debit', category: 'shipping', amount: Math.round(800 + r() * 9000), ref: `Batch of ${Math.floor(10 + r() * 140)} shipments`, balanceAfter: 0 };
    t.balanceAfter = Math.round(bal); bal = t.type === 'credit' ? bal - t.amount : bal + t.amount; out.push(t);
  }
  return out;
}

export function mockCod(s: KamSeller): CodSummary {
  const r = sellerRnd(s.id + 'c');
  const settlements = Array.from({ length: 6 }, (_, i) => ({ id: `c${i}`, at: daysAgo(i * 3 + 1), amount: Math.round(8000 + r() * 90000), utr: `UTR${Math.floor(1e10 + r() * 9e10)}`, shipments: Math.floor(20 + r() * 300), status: (i === 0 ? 'processing' : 'paid') as 'paid' | 'processing' }));
  const released = settlements.reduce((a, x) => a + x.amount, 0);
  return { collected: released + s.finance.pendingCod, pending: s.finance.pendingCod, released, hold: r() < 0.3 ? Math.round(r() * 15000) : 0, nextDate: daysAhead(2), settlements };
}

export function mockRateCard(): RateRow[] {
  return [
    { courier: 'Delhivery Surface', mode: 'Surface', zones: { A: 32, B: 36, C: 44, D: 52, E: 68 }, addlPerHalfKg: 28, rtoPct: 100, codCharge: '₹35 or 1.8%' },
    { courier: 'Xpressbees Surface', mode: 'Surface', zones: { A: 30, B: 35, C: 42, D: 50, E: 64 }, addlPerHalfKg: 26, rtoPct: 100, codCharge: '₹32 or 1.75%' },
    { courier: 'Ekart Standard', mode: 'Surface', zones: { A: 31, B: 34, C: 41, D: 49, E: 66 }, addlPerHalfKg: 27, rtoPct: 90, codCharge: '₹30 or 1.6%' },
    { courier: 'Blue Dart Air', mode: 'Air', zones: { A: 48, B: 56, C: 72, D: 88, E: 110 }, addlPerHalfKg: 44, rtoPct: 100, codCharge: '₹45 or 2%' },
    { courier: 'Shadowfax Surface', mode: 'Surface', zones: { A: 29, B: 33, C: 40, D: 47, E: 62 }, addlPerHalfKg: 25, rtoPct: 100, codCharge: '₹30 or 1.5%' },
  ];
}

export function mockTickets(s: KamSeller): SupportTicket[] {
  const r = sellerRnd(s.id + 't');
  return Array.from({ length: 4 }, (_, i) => {
    const st = (i < s.openTickets ? (r() < 0.5 ? 'open' : 'in_progress') : r() < 0.5 ? 'resolved' : 'closed') as SupportTicket['status'];
    const created = daysAgo(i * 4 + 1);
    return { id: `tk${i}`, ticketNo: `TKT-${Math.floor(50000 + r() * 40000)}`, subject: ['Pickup not done', 'COD not received', 'Weight dispute', 'Wrong status on tracking'][i], department: ['Operations', 'Finance', 'Billing', 'Courier Relations'][i],
      status: st, createdAt: created, slaDueAt: new Date(new Date(created).getTime() + 48 * 3600000).toISOString(), resolvedAt: ['resolved', 'closed'].includes(st) ? daysAgo(i * 4) : undefined };
  });
}

let callCache: CallLog[] | null = null;
export function mockCalls(): CallLog[] {
  if (callCache) return callCache;
  const r = sellerRnd('calls');
  const OUT = ['Connected', 'Connected', 'Connected', 'Not answered', 'Busy', 'Callback requested'];
  callCache = Array.from({ length: 40 }, (_, i) => {
    const s = MOCK_SELLERS[Math.floor(r() * MOCK_SELLERS.length)];
    const wa = r() < 0.25; const outcome = wa ? 'Message sent' : OUT[Math.floor(r() * OUT.length)];
    // durations come only from the call system; unconnected calls have none
    return { id: `cl${i}`, at: daysAgo(Math.floor(i / 4), 10 + (i % 8)), sellerId: s.id, sellerName: s.businessName, direction: r() < 0.85 ? 'outgoing' : 'incoming',
      durationSec: wa || outcome !== 'Connected' ? null : Math.floor(40 + r() * 600), outcome, channel: wa ? 'whatsapp' : 'call', remarks: outcome === 'Connected' ? 'Discussed weekly volumes' : undefined };
  });
  return callCache;
}

export function mockTimeline(s: KamSeller): TimelineEvent[] {
  const ev: TimelineEvent[] = [
    { at: s.joinedAt, kind: 'onboarding', title: 'Seller onboarded', detail: `Referred by ${s.originalSalesExec} (Sales)` },
    { at: new Date(new Date(s.joinedAt).getTime() + 2 * 86400000).toISOString(), kind: 'kyc', title: s.kycStatus === 'verified' ? 'KYC verified' : 'KYC submitted' },
    { at: new Date(new Date(s.joinedAt).getTime() + 3 * 86400000).toISOString(), kind: 'recharge', title: 'First wallet recharge', detail: '₹5,000' },
    { at: new Date(new Date(s.joinedAt).getTime() + 4 * 86400000).toISOString(), kind: 'shipment', title: 'First shipment booked' },
    { at: s.kamAssignedAt, kind: 'milestone', title: `Crossed ${s.shipmentCountAtAssignment} shipments`, detail: 'Became eligible for KAM' },
    { at: s.kamAssignedAt, kind: 'assignment', title: `Assigned to ${s.currentKam}`, detail: 'Automatic assignment (balanced workload)' },
  ];
  if (s.lastContactedAt) ev.push({ at: s.lastContactedAt, kind: 'communication', title: 'Call — connected', detail: 'Discussed weekly volumes' });
  if (s.shipments.lifetime > 1000) ev.push({ at: daysAgo(20), kind: 'milestone', title: `Crossed ${Math.floor(s.shipments.lifetime / 1000) * 1000} lifetime shipments` });
  MOCK_ESCALATIONS.filter(e => e.sellerId === s.id).forEach(e => ev.push({ at: e.createdAt, kind: 'escalation', title: `Escalation ${e.ticketNo}`, detail: e.category }));
  MOCK_REQUESTS.filter(q => q.sellerId === s.id).forEach(q => ev.push({ at: q.createdAt, kind: 'pricing', title: 'Special pricing requested', detail: `${q.requestedPricing} · ${q.status.replace(/_/g, ' ')}` }));
  return ev.sort((a, b) => b.at.localeCompare(a.at));
}
