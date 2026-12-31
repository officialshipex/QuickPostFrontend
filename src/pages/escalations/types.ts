/* Escalation Management — shared contracts for Operations, Sales, KAM and Technical.
   One record per escalation, one id everywhere. Every field here is documented in ESCALATION_API_REQUIREMENTS.md. */

export type Dept = 'Operations' | 'Sales' | 'KAM' | 'Technical';
export type Priority = 'critical' | 'high' | 'medium' | 'low';

export type EscStatus =
  | 'open' | 'assigned' | 'acknowledged' | 'in_progress'
  | 'escalated_courier' | 'awaiting_courier' | 'awaiting_seller' | 'awaiting_internal'
  | 'follow_up' | 'resolution_provided' | 'resolved' | 'closed' | 'reopened' | 'cancelled';

export type ShipStatus =
  | 'pickup_pending' | 'picked' | 'in_transit' | 'ofd' | 'ndr' | 'delivered'
  | 'rto' | 'rto_delivered' | 'lost' | 'cancelled' | 'unknown';

export interface Person { id: string; name: string; dept: Dept }

/** Shipment as the lookup returns it — from the existing order / tracking data on the server. Absent values stay null. */
export interface Shipment {
  awb: string;
  orderId: string;
  courier: string;
  shipmentType: 'Forward' | 'Reverse';
  paymentMode: 'Prepaid' | 'COD';
  orderValue: number | null;
  createdAt: string;
  status: ShipStatus;
  statusLabel: string;
  lastTrackingAt: string | null;
  lastLocation: string | null;
  sellerId: string;
  sellerName: string;
  businessName: string;
  salesExec: string | null;
  kam: string | null;
  epd: string | null;
  pickedAt: string | null;
  edd: string | null;
  deliveredAt: string | null;
  attempts: number;
  lastAttemptAt: string | null;
  pickupCity: string | null;
  destinationCity: string | null;
}

export interface Escalation {
  id: string;
  code: string;                 // QP-ESC-10254
  awb: string | null;           // null for non-shipment technical issues
  orderId: string | null;
  reference: string | null;     // seller id / other reference when no AWB
  sellerId: string;
  sellerName: string;
  courier: string | null;
  category: string;             // key from config CATEGORIES
  subcategory: string;
  subject: string;
  description: string;
  sellerRemarks: string | null;
  courierRemarks: string | null; // external-facing: the only free text that goes into courier CSVs
  requestedAction: string | null;
  customerAvailability: string | null;
  priority: Priority;
  status: EscStatus;
  raisedBy: Person;
  assignedDept: Dept;
  assignedTo: Person | null;
  followers: string[];           // person ids (the raiser is always one)
  shipment: Pick<Shipment, 'status' | 'statusLabel' | 'epd' | 'edd' | 'pickedAt' | 'lastTrackingAt' | 'createdAt' | 'paymentMode' | 'deliveredAt'> | null;
  courierTicketId: string | null;
  nextFollowUpAt: string | null;
  expectedResolutionAt: string | null;
  ackDueAt: string;
  resolutionDueAt: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  latest: { text: string; at: string; by: string } | null;
  resolution: { category: string; summary: string } | null;
  reopenCount: number;
  transferCount: number;
  /** Set by the shipment-status sync when tracking suggests the issue is over (never auto-resolves). */
  suggestion: string | null;
}

export type ActivityType =
  | 'created' | 'update' | 'status' | 'transfer' | 'assign' | 'courier' | 'seller' | 'attachment'
  | 'follow_up' | 'reminder' | 'follow' | 'priority' | 'system' | 'warning' | 'resolution' | 'reopen' | 'reopen_request';

export interface Activity {
  id: string;
  escId: string;
  type: ActivityType;
  by: { id: string; name: string; dept: Dept } | null; // null = system event
  at: string;                                           // server time
  from?: string | null;
  to?: string | null;
  text: string;
  fields?: Record<string, string>;
  attachments?: string[];
}

export interface Notice {
  id: string;
  escId: string;
  code: string;
  awb: string | null;
  text: string;
  at: string;
  read: boolean;
}

export type ListTab = 'open' | 'mine' | 'assigned' | 'following' | 'in_progress' | 'awaiting' | 'overdue' | 'resolved' | 'all';

export interface ListParams {
  tab: ListTab;
  q?: string;
  courier?: string;
  priority?: string;
  dept?: string;
  from?: string;
  to?: string;
  sellerId?: string;
  sellerName?: string;
  raisedBy?: string;
  assignee?: string;
  category?: string;
  subcategory?: string;
  status?: string;
  shipStatus?: string;
  paymentMode?: string;
  eddBreached?: string;
  epdBreached?: string;
  slaBreached?: string;
  age?: string;
  updatedWithin?: string;
  followUpDue?: string;
  noUpdates?: string;
  page: number;
  limit: number;
  sort: string;
  dir: 'asc' | 'desc';
}

export interface ListResult {
  rows: Escalation[];
  total: number;
  page: number;
  limit: number;
  counts: Record<ListTab, number>;
  /** true when an exact AWB / order / escalation id matched outside the date range and the range was ignored */
  bypassed: boolean;
}

export interface Lookup {
  query: string;
  shipments: Shipment[];   // >1 when an order id has several AWBs
  existing: Escalation[];  // active and historical, for the matched AWB(s)
}

export interface BulkRow {
  awb: string;
  state: 'ready' | 'existing' | 'within' | 'invalid' | 'denied';
  reason: string;
  shipment: Shipment | null;
  existing: Escalation | null;
}

export interface CreateInput {
  awb: string | null;
  orderId: string | null;
  reference: string | null;
  category: string;
  subcategory: string;
  priority: Priority;
  subject: string;
  description: string;
  sellerRemarks?: string;
  courierRemarks?: string;
  requestedAction?: string;
  customerAvailability?: string;
  internalRemarks?: string;
  assignedDept: Dept;
  assignedTo?: string | null;
  expectedResolutionAt?: string | null;
  nextFollowUpAt?: string | null;
  followers?: string[];
  acknowledgedWarning?: string | null;
  attachments?: string[];
  idempotencyKey: string;
}

export interface UpdateInput {
  status?: EscStatus;
  type: 'note' | 'courier' | 'seller' | 'technical';
  remarks: string;
  fields?: Record<string, string>;
  courierRemarks?: string;
  courierTicketId?: string;
  nextFollowUpAt?: string | null;
  resolution?: { category: string; summary: string };
  priority?: Priority;
  assignedDept?: Dept;
  attachments?: string[];
  idempotencyKey: string;
}

export interface TransferInput {
  toDept: Dept;
  toEmployee?: string | null;
  reason: string;
  remarks?: string;
  priority?: Priority;
  nextFollowUpAt?: string | null;
  attachments?: string[];
  idempotencyKey: string;
}

export type BulkAction =
  | { kind: 'assign'; employeeId: string }
  | { kind: 'transfer'; dept: Dept; reason: string }
  | { kind: 'status'; status: EscStatus; remarks: string }
  | { kind: 'remark'; remarks: string }
  | { kind: 'follow_up'; at: string; remarks?: string }
  | { kind: 'courier'; ticketId?: string; remarks: string };

export interface BulkResult { id: string; code: string; ok: boolean; message: string }

export type ExportKind = 'courier' | 'internal';
export type DailyScope = 'pending' | 'new_today' | 'follow_up_today' | 'overdue';
