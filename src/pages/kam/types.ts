/* KAM (Key Account Manager) module — frontend data contracts.
   These mirror the proposed backend responses in KAM_API_REQUIREMENTS.md. Nothing here is a confirmed backend schema. */

export type HealthStatus = 'growing' | 'healthy' | 'attention' | 'at_risk' | 'inactive' | 'dormant';
export type SellerCategory = 'bronze' | 'silver' | 'gold' | 'platinum' | 'enterprise';
export type Priority = 'low' | 'medium' | 'high' | 'critical';

export interface SellerHealth {
  status: HealthStatus;
  /** Human-readable reason, e.g. "Volume down 50% (700 → 350, last 7 days vs previous 7)" */
  reason: string;
  changePct: number | null;
}

export interface KamSeller {
  id: string;              // seller (user) id
  sellerCode: string;      // public seller id shown in the UI
  businessName: string;
  registeredName: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  kycStatus: 'verified' | 'pending' | 'rejected';
  joinedAt: string;
  kamAssignedAt: string;
  shipmentCountAtAssignment: number;
  originalSalesExec: string;
  currentKam: string;
  isNew: boolean;          // assigned in the last 14 days and not yet contacted
  shipments: { today: number; last7: number; prev7: number; thisMonth: number; lastMonth: number; lifetime: number; sinceAssignment: number };
  finance: { walletBalance: number; monthlyRecharge: number; lastRechargeAt: string | null; pendingCod: number };
  performance: { deliveryPct: number; rtoPct: number; ndrPct: number; growthPct: number | null };
  lastShipmentAt: string | null;
  lastContactedAt: string | null;
  nextFollowUpAt: string | null;
  health: SellerHealth;
  category: SellerCategory;
  openTickets: number;
}

export interface Paged<T> { rows: T[]; total: number; page: number; limit: number }

export interface SellerListParams {
  tab?: 'all' | 'new' | 'active' | 'at_risk' | 'inactive' | 'dormant';
  q?: string;
  health?: HealthStatus | '';
  category?: SellerCategory | '';
  state?: string;
  minRto?: number;
  lowWallet?: boolean;
  sort?: string;          // e.g. "-shipments.thisMonth"
  page?: number;
  limit?: number;
}

export interface DateRange { key: string; label: string; from: string; to: string }

export interface KamDashboard {
  portfolio: { total: number; newlyAssigned: number; active: number; atRisk: number; inactive: number; retentionPct: number };
  business: {
    todayShipments: number; totalShipments: number; prevTotalShipments: number;
    totalRecharge: number; prevTotalRecharge: number;
    shippingRevenue: number; prevShippingRevenue: number;
    avgDailyShipments: number; deliveryPct: number; prevDeliveryPct: number; rtoPct: number; prevRtoPct: number;
  };
  trend: { date: string; current: number; previous: number }[];
  healthDistribution: Record<HealthStatus, number>;
  statusDistribution: { delivered: number; inTransit: number; pendingPickup: number; ndr: number; rto: number; exceptions: number };
  targets: { key: string; label: string; achieved: number; target: number; unit: 'count' | 'pct' | 'inr' }[];
  priority: { key: string; label: string; count: number; to: string; tone: 'critical' | 'warning' | 'neutral' }[];
  attention: KamSeller[];
  top: KamSeller[];
}

export type FollowUpStatus = 'pending' | 'completed';
export type Disposition =
  | 'connected' | 'not_answered' | 'busy' | 'callback' | 'pricing' | 'pickup_issue' | 'delivery_issue' | 'cod_concern'
  | 'technical' | 'competitor' | 'temp_inactive' | 'closed' | 'reactivated' | 'resolved';

export interface FollowUp {
  id: string;
  sellerId: string;
  sellerName: string;
  type: 'intro' | 'check_in' | 'volume_drop' | 'issue' | 'pricing' | 'reactivation' | 'other';
  source: 'auto' | 'manual';
  priority: Priority;
  dueAt: string;
  channel: 'call' | 'whatsapp' | 'email' | 'visit';
  remarks: string;
  relatedRef?: string;
  status: FollowUpStatus;
  disposition?: Disposition;
  completedAt?: string;
  outcomeRemarks?: string;
}

export type EscalationStatus = 'open' | 'assigned' | 'in_progress' | 'awaiting_seller' | 'awaiting_courier' | 'resolved' | 'closed' | 'reopened';
export interface Escalation {
  id: string;
  ticketNo: string;
  sellerId: string;
  sellerName: string;
  category: string;
  department: string;
  awbs: string[];
  orderId?: string;
  priority: Priority;
  subject: string;
  description: string;
  status: EscalationStatus;
  createdAt: string;
  updatedAt: string;
  slaDueAt: string;
  expectedResolutionAt?: string;
  history: { at: string; by: string; text: string; kind: 'status' | 'comment' }[];
}

export type RequestStatus = 'pending' | 'under_review' | 'approved' | 'rejected' | 'expired';
export interface CommercialRequest {
  id: string;
  sellerId: string;
  sellerName: string;
  type: 'rate_card' | 'courier_pricing' | 'cashback' | 'free_vas' | 'early_cod' | 'other';
  currentPricing: string;
  requestedPricing: string;
  currentMonthlyVolume: number;
  expectedMonthlyVolume: number;
  competitorPricing?: string;
  justification: string;
  validity: string;
  status: RequestStatus;
  createdAt: string;
  decidedAt?: string;
  decisionNote?: string;
}

export interface KamPerformance {
  period: string;
  metrics: { key: string; label: string; value: string; hint?: string }[];
  kpis: { key: string; label: string; weight: number; achievedPct: number; detail: string }[];
  score: number;
}

export interface KamMember {
  id: string;
  name: string;
  email: string;
  capacity: number;
  assigned: number;
  active: number;
  shipments: number;
  growthPct: number;
  retentionPct: number;
  reactivated: number;
  calls: number;
  talkMinutes: number;
  pendingFollowUps: number;
  escalations: number;
  score: number;
}

export interface UnassignedSeller { id: string; sellerCode: string; businessName: string; lifetimeShipments: number; reachedAt: string; salesExec: string }
export interface AssignmentLog { id: string; at: string; seller: string; from: string | null; to: string; by: string; source: 'auto' | 'manual' | 'transfer'; note?: string }

export interface KamSettings {
  assignmentThreshold: number;        // cumulative eligible shipments that make a seller KAM-eligible
  defaultCapacity: number;
  health: { growingPct: number; attentionPct: number; atRiskPct: number; inactiveDays: number; dormantDays: number; minBaseShipments: number };
  categories: { bronze: number; silver: number; gold: number; platinum: number };   // lower bound of the next tier
  weights: { shipmentGrowth: number; retention: number; revenueGrowth: number; reactivation: number; resolution: number; followUps: number };
}

/* ---------- Seller 360 detail ---------- */
export type ShipmentStatus = 'pending_pickup' | 'in_transit' | 'out_for_delivery' | 'delivered' | 'ndr' | 'rto' | 'exception';
export interface KamShipment {
  awb: string; orderId: string; sellerId: string; sellerName: string; courier: string; status: ShipmentStatus; delayed: boolean;
  createdAt: string; updatedAt: string; paymentMode: 'prepaid' | 'cod'; charge: number; codAmount: number; weightKg: number; zone: string;
  destination: string; events: { at: string; text: string }[];
}
export interface WalletTxn { id: string; at: string; type: 'credit' | 'debit'; category: 'recharge' | 'shipping' | 'refund' | 'cashback' | 'rto' | 'weight' | 'cod_adjust'; amount: number; ref: string; balanceAfter: number }
export interface CodSummary { collected: number; pending: number; released: number; hold: number; nextDate: string | null; settlements: { id: string; at: string; amount: number; utr: string; shipments: number; status: 'paid' | 'processing' | 'hold' }[] }
export interface RateRow { courier: string; mode: 'Surface' | 'Air'; zones: Record<'A' | 'B' | 'C' | 'D' | 'E', number>; addlPerHalfKg: number; rtoPct: number; codCharge: string }
export interface CallLog { id: string; at: string; sellerId: string; sellerName: string; direction: 'outgoing' | 'incoming'; durationSec: number | null; outcome: string; channel: 'call' | 'whatsapp'; remarks?: string }
export interface TimelineEvent { at: string; kind: 'onboarding' | 'kyc' | 'recharge' | 'shipment' | 'milestone' | 'assignment' | 'pricing' | 'escalation' | 'communication'; title: string; detail?: string }
export interface SupportTicket { id: string; ticketNo: string; subject: string; department: string; status: 'open' | 'in_progress' | 'resolved' | 'closed'; createdAt: string; slaDueAt: string; resolvedAt?: string }
