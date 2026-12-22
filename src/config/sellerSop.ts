/* QuickPost Customer Operational SOPs & Important Guidelines (the management PDF, 2026-12-21) — the one copy of the
   text, shown on the seller's SOP page (pages/support/SellerSop.tsx) and, per ticket subcategory, in the Create Ticket
   form and the ticket details (components/support/TicketSopHint.tsx).

   Numbers that the system also enforces come from the same constants, so the page never says something the panel
   does not do:
   - weight dispute window → utils/weightDispute.ts DISPUTE_WINDOW_HOURS (backend WeightDispreancy/disputeWindow.js)
   - claim window → CLAIM_WINDOW_HOURS below (backend services/ticketRules.js claimWindowHours, QuickPost = 24)
   - manifest cut-off 10:00 → backend utils/pickupDate.js DEFAULT_CUTOFF (a courier may have its own cut-off)
   - COD D+7 on Mon / Wed / Fri → backend COD/cod.controller.js remittance job (default plan D+7)
   QuickPost only: other companies on the platform never see this page. */

import { DISPUTE_WINDOW_HOURS } from '../utils/weightDispute';

/** Hours after delivery / the lost-damaged scan within which a claim ticket is accepted (backend ticketRules.js). */
export const CLAIM_WINDOW_HOURS = 24;

export const SOP_TITLE = 'Customer Operational SOPs & Important Guidelines';
export const SOP_SUBTITLE =
  'Standard operating procedures governing shipping, billing, compliance, dispute resolution, and service accountability across the Quickpost platform.';
export const SOP_DOC_CONTROL = {
  document: 'Customer Operational Policy Manual',
  applicability: 'All Registered Merchants & Shippers',
  note: 'Subject to revision with prior notice via the Quickpost panel or registered email.',
};
export const SOP_SUPPORT_EMAIL = 'support@quickpost.in';

export interface SopPoint { label: string; text: string }
export interface SopSection { id: string; no: number; title: string; points?: SopPoint[]; paragraph?: string }

export const SOP_SECTIONS: SopSection[] = [
  {
    id: 'support', no: 1, title: 'Support, Ticket Management & Escalation Protocol',
    points: [
      { label: 'Primary Channel', text: `Raise a formal support ticket through the Quickpost panel for every operational issue, billing query, claim, or service request. Alternatively, email ${SOP_SUPPORT_EMAIL} from your registered email ID.` },
      { label: 'Required Details', text: 'Always quote the shipment AWB number, order ID, issue category, and attach all relevant supporting evidence (images, videos, invoices, or manifests) when creating a ticket.' },
      { label: 'Mandatory Ticket Creation Before Escalation', text: 'All operational issues must first be logged through a support ticket prior to escalation. Courier partner escalations will be processed exclusively against a valid Quickpost Ticket ID. Requests submitted without a valid Ticket ID will not be escalated to the courier partner under any circumstances.' },
      { label: 'Escalation Ladder & Closure', text: 'Unresolved tickets should follow the standard path: L1 Support Ticket → Assigned Account Manager → Escalations Desk. Tickets awaiting shipper-side documents or responses will be auto-closed if no reply is received within the requested timeframe.' },
    ],
  },
  {
    id: 'packaging', no: 2, title: 'Shipment Packaging, Labeling & Volumetric Weight',
    points: [
      { label: 'Tamper-Evident Packaging', text: 'Use branded or tamper-evident packaging tape and sturdy outer cartons to minimize theft, pilferage, moisture damage, and in-transit tampering.' },
      { label: 'Compact Packing & Chargeable Weight', text: "Pack shipments compactly to avoid unnecessary volumetric weight charges. Freight charges are billed on actual dead weight or volumetric weight, whichever is higher, calculated per the selected courier partner's rate card (standard express formula: Length × Breadth × Height in cm ÷ 5000)." },
      { label: 'Shipping Label & Barcode Standards', text: 'Print shipping labels clearly without faded ink or thermal distortion. Affix labels flat on the largest surface—never fold over box edges or tape directly over barcodes. Remove all old labels and barcodes when reusing cartons.' },
      { label: 'Multi-Piece Shipments (MPS)', text: 'For shipments spanning multiple boxes, ensure each piece carries its designated sub-label and master shipment reference clearly visible for uninterrupted hub scanning.' },
      { label: 'Delivery Inspection', text: 'Inspect outer packaging thoroughly upon delivery or RTO receipt. Do not accept visibly damaged, torn, tampered, or empty shipments. If accepting a compromised parcel, clearly record the damage or tampering remarks on the POD (Proof of Delivery); this notation is mandatory for claim eligibility.' },
    ],
  },
  {
    id: 'pickup', no: 3, title: 'Shipment Pickup & Manifest Cutoff',
    points: [
      { label: 'Daily Cutoff', text: 'Generate the shipment manifest prior to the 10:00 AM cutoff to qualify for same-day pickup processing, subject to carrier-specific operational cutoffs.' },
      { label: 'Signed Manifest Handover', text: "Always obtain the pickup executive's physical signature, date, and piece count on the manifest at the time of handover. Retain a scanned copy for records." },
      { label: 'Missed Pickup & Connectivity Claims', text: 'If a shipment is not picked up or fails to get connected after handover, submit the signed manifest within 24 hours for investigation. Pickup-related claims without a signed manifest (and CCTV or gate-pass logs, if requested) will not be entertained.' },
      { label: 'Post-Pickup Modifications', text: 'Delivery pincode, consignee address, contact details, and payment mode (COD/Prepaid) cannot be modified once a shipment has been picked up.' },
    ],
  },
  {
    id: 'reverse', no: 4, title: 'Reverse Pickup & Returns Management',
    points: [
      { label: 'Pickup Timeline', text: 'Reverse pickups are generally attempted within 24–48 hours of request creation. Repeated failed pickup attempts due to consignee unavailability may lead to auto-cancellation of the return request.' },
      { label: 'Quality Check (QC) Selection', text: 'Courier partners do not perform a Quality Check (QC) by default during reverse pickup. If product verification is required, explicitly select a QC-enabled courier service when booking the return shipment.' },
      { label: 'Non-QC Return Liability', text: 'When a non-QC service is selected, claims alleging receipt of a wrong, used, or empty item from the end-buyer may not be eligible for courier reimbursement.' },
    ],
  },
  {
    id: 'ndr', no: 5, title: 'Delivery, NDR Management & Reattempts',
    points: [
      { label: 'Estimated Delivery Dates (EDD)', text: 'EDDs displayed on the panel are indicative and may vary due to weather, line-haul delays, carrier constraints, or unforeseen operational events.' },
      { label: 'Daily NDR Action', text: 'Monitor the Non-Delivery Report (NDR) panel daily and submit timely reattempt or address-clarification instructions to prevent unnecessary Return to Origin (RTO) shipments. Forward shipments typically receive a maximum number of delivery attempts per courier policy before automatic RTO initiation.' },
      { label: 'Contesting Courier Remarks', text: 'Raise NDR escalations through the Quickpost panel with valid supporting evidence (such as buyer confirmation screenshots or call logs) if you disagree with courier remarks (e.g., fake attempt or customer unavailable).' },
      { label: 'Out of Delivery Area (ODA)', text: 'Shipments marked ODA may not reflect in the NDR panel. Contact your Quickpost Account Manager promptly for hub details if the consignee wishes to arrange self-collection.' },
    ],
  },
  {
    id: 'cod', no: 6, title: 'COD Remittance & Wallet Hold Policy',
    points: [
      { label: 'Remittance Schedule', text: 'COD remittance is processed in accordance with your active Early COD plan. In the absence of an Early COD plan, standard remittance is processed at D+7, three times per week (Monday, Wednesday, and Friday).' },
      { label: 'Deductions & Bank Holidays', text: 'Bank holidays and NEFT/IMPS clearing schedules may affect payout dates. Applicable COD handling fees, pending freight charges, weight adjustments, or approved dues may be netted prior to remittance disbursement.' },
      { label: 'Negative & Hold Balance Policy', text: 'COD remittances will not be processed if your Quickpost wallet reflects a negative balance or carries an active hold balance (including holds triggered by pending KYC, fraud/chargeback flags, or open high-value disputes). All outstanding negative or held balances must be fully cleared before COD payouts can be released.' },
    ],
  },
  {
    id: 'billing', no: 7, title: 'Billing, Wallet Recharge & Auto-Adjustments',
    points: [
      { label: 'Prepaid & Credit Terms', text: 'Shippers must maintain sufficient wallet balance for seamless manifest generation and pickup processing. Approved postpaid/credit accounts must settle invoices strictly by the stated due date.' },
      { label: 'Auto-Adjustment Rights', text: 'Quickpost reserves the right to automatically recover negative wallet balances, confirmed weight discrepancy charges, applicable RTO freight, and carrier penalties from your available wallet balance or pending COD remittances.' },
      { label: 'Billing Disputes & Suspension', text: 'Invoice or freight billing discrepancies must be raised via a support ticket promptly after invoice generation. Accounts with overdue negative balances remaining unpaid may face temporary pickup pauses, label generation blocks, or account suspension until dues are cleared.' },
    ],
  },
  {
    id: 'weight', no: 8, title: 'Weight Discrepancy & Dispute Policy',
    points: [
      { label: 'Reconciliation Review', text: 'Review the Weight Reconciliation panel regularly to monitor courier-reported weight adjustments and volumetric revisions.' },
      { label: `Strict ${DISPUTE_WINDOW_HOURS}-Hour Dispute Window`, text: `All weight disputes must be raised within ${DISPUTE_WINDOW_HOURS} hours of the discrepancy notification, accompanied by valid shipment images or videos featuring a clearly visible shipping label. Late, incomplete, or unsupported claims will not be entertained.` },
      { label: 'Mandatory 4-Image Evidence', text: 'Upload at least 4 clear images showing: (1) the final packed shipment with the shipping label clearly visible; (2) actual deadweight reading on a calibrated scale; (3) length measurement; and (4) width and height measurements. All dimensional measurements must be clearly readable in centimetres (CM).' },
      { label: 'Deemed Acceptance', text: `Uncontested weight discrepancies remaining unresolved after the ${DISPUTE_WINDOW_HOURS}-hour deadline will be treated as accepted and billed accordingly.` },
    ],
  },
  {
    id: 'rto', no: 9, title: 'RTO, Product Declaration, Insurance & Disposal',
    points: [
      { label: 'Accurate Product Details', text: 'Always declare accurate product descriptions, categories, subcategories, HSN codes, and invoice values while creating shipments.' },
      { label: 'RTO Freight & In-Transit Requests', text: 'Return to Origin (RTO) shipments may incur applicable return freight charges per your rate card, and original forward freight/COD charges are generally non-refundable. RTO requests for shipments already in transit cannot be guaranteed; advise buyers in advance to refuse delivery if attempted.' },
      { label: 'Shipment Insurance & Liability Cap', text: 'For products valued above ₹2,000, purchasing transit shipment insurance is strongly recommended. Without applicable insurance, maximum liability is capped at ₹2,000 or 50% of the product value, whichever is lower, subject to applicable terms. Transit insurance does not cover liquid, glass, fragile, or perishable food products.' },
      { label: 'RTO Refusal & Unclaimed Disposal', text: "Shippers must accept returned RTO parcels upon courier delivery attempts. Refused, undeliverable, or unclaimed RTO shipments held at hubs beyond the courier's storage window may attract warehousing/demurrage fees and are subject to disposal or liquidation without further liability." },
    ],
  },
  {
    id: 'claims', no: 10, title: 'POD, Damage & Lost-in-Transit Claims',
    points: [
      { label: 'Claim Evidence & POD Remarks', text: 'For damage, missing item, or tampering claims, provide a complete continuous unboxing video, pre-dispatch product and packaging videos, and clear visual proof of the AWB label and outer shipment condition. Recorded damage or tampering remarks on the POD are mandatory.' },
      { label: 'Lost-in-Transit & Stuck Shipments', text: 'Shipments with no tracking scan movement beyond standard transit norms must be escalated via a support ticket with the tax invoice and signed manifest for carrier investigation.' },
      { label: 'Settlement Mode', text: "Approved claims are governed strictly by courier partner investigation outcomes and applicable liability caps. Claim payouts are credited to the merchant's Quickpost wallet rather than direct cash disbursement." },
    ],
  },
  {
    id: 'compliance', no: 11, title: 'Tax Compliance, Prohibited Goods & Account Integrity',
    points: [
      { label: 'GST Invoice & E-Way Bill Compliance', text: "Every shipment must carry a valid GST/tax invoice and, where required under applicable CGST/SGST rules (including inter-state consignments exceeding ₹50,000 and applicable state intra-state thresholds), an active E-Way Bill prior to handover. Any checkpoint detention, demurrage, or statutory penalty resulting from missing, mismatched, or expired tax documents is strictly the shipper's responsibility." },
      { label: 'Prohibited & Restricted Goods', text: 'Shipping flammable or hazardous materials, narcotics, weapons, ammunition, currency, precious jewelry, counterfeit items, restricted lithium batteries (via air), or legally banned goods is strictly prohibited. Shippers bear full legal and financial liability for fines, seizures, penalties, or transit damage caused by misdeclared restricted items.' },
      { label: 'Label Reuse & Cancellation', text: 'Cancel unmanifested AWBs promptly through the panel to avoid unnecessary billing. Reusing a single shipping label/AWB across multiple parcels or duplicate dispatches is strictly prohibited and may result in heavy penalties, chargebacks, or account termination.' },
      { label: 'KYC & Fraud Prevention', text: 'Complete KYC verification (PAN, GST/Aadhaar, and verified bank details) is mandatory before dispatch and COD remittance. Keep account credentials secure. Quickpost maintains zero tolerance for fake orders, self-shipped COD abuse, or under-declared invoice values.' },
    ],
  },
  {
    id: 'liability', no: 12, title: 'Force Majeure & Limitation of Liability',
    paragraph: "Quickpost shall not be held liable for delays, disruptions, or non-performance resulting from events beyond its reasonable control, including natural disasters, strikes, lockdowns, governmental actions, regulatory changes, or third-party carrier outages. In no event shall Quickpost be liable for indirect, incidental, or consequential damages, including loss of profits, marketplace penalties, or reputational harm. All disputes are subject to applicable Indian laws and the jurisdiction of the courts governing Quickpost's registered office.",
  },
];

/** Section 10's table: filing deadline + mandatory documents per dispute / claim type. */
export const SOP_CLAIM_TABLE: { category: string; deadline: string; documents: string }[] = [
  { category: 'Missed Pickup / Connection', deadline: 'Within 24 hours', documents: 'Signed pickup manifest (CCTV / gate-pass if requested)' },
  { category: 'Weight Discrepancy', deadline: `Within ${DISPUTE_WINDOW_HOURS} hours`, documents: '4 images/video: label, deadweight, L × W × H in CM' },
  { category: 'POD Denial / Authenticity', deadline: `Within ${CLAIM_WINDOW_HOURS} hours`, documents: 'POD copy, consignee statement & valid Ticket ID' },
  { category: 'Delivered Not Received (Fwd/RTO)', deadline: `Within ${CLAIM_WINDOW_HOURS} hours`, documents: 'Valid Ticket ID, consignee non-receipt confirmation' },
  { category: 'Damage, Missing Item / Tampering', deadline: `Within ${CLAIM_WINDOW_HOURS} hours`, documents: 'Unboxing video, pre-dispatch video, AWB & POD remarks' },
];

export const SOP_IMPORTANT = {
  title: 'Important: Compliance & Claim Timelines',
  text: 'Strict adherence to the prescribed timelines, mandatory ticket creation protocol, tax documentation standards, and complete documentary evidence is essential for every dispute. Delayed complaints, missing Ticket IDs, or incomplete evidence will result in automatic claim rejection by courier partners. All hourly deadlines apply as specified in the Quickpost operational policy schedule.',
};

// ─── Per ticket subcategory: what the SOP asks for, shown in the Create Ticket form and the ticket details ──────
// `deadline` only where the SOP sets one; the ones the backend enforces (ticketRules.js) use the same constants.
// Subcategory names must match AdminSupport.tsx SUBCATEGORIES (and the backend's).

export interface TicketSop {
  /** SOP section ids (SOP_SECTIONS[].id) this subcategory falls under; the first one is linked. */
  sections: string[];
  /** When the ticket must be raised. */
  deadline?: string;
  /** What to attach / include. */
  documents?: string[];
  /** Other rules from the SOP worth knowing before raising it. */
  notes?: string[];
  /** A lost / damage claim: raised from Support › Claims (/user/claims) with its proofs, not a ticket. */
  claimForm?: boolean;
}

export const TICKET_SOP: Record<string, TicketSop> = {
  // Pickup & Delivery
  'Delay in Pickup': {
    sections: ['pickup'],
    deadline: 'Can be raised once the estimated pickup date has passed and the shipment is still not picked up. If you handed it over and it was not picked up / connected, submit the signed manifest within 24 hours of handover.',
    documents: ['Signed pickup manifest (pickup executive\'s signature, date and piece count)', 'CCTV or gate-pass log, if our team asks for it'],
    notes: ['Manifests generated before the 10:00 AM cut-off qualify for same-day pickup, subject to the courier\'s own cut-off.'],
  },
  'Shipment picked up but status is incorrect': {
    sections: ['pickup'],
    deadline: 'Within 24 hours of handover (by the day after the scheduled pickup day), while the shipment still shows as not picked up.',
    documents: ['Signed pickup manifest (pickup executive\'s signature, date and piece count) — required'],
  },
  'Delay in Forward Delivery': {
    sections: ['ndr'],
    deadline: 'Can be raised once the expected delivery date (EDD) has passed.',
    notes: ['EDDs are indicative and may vary due to weather, line-haul delays or carrier constraints.'],
  },
  'Delay in RTO Delivery': {
    sections: ['rto'],
    notes: ['Returned (RTO) parcels must be accepted when the courier attempts delivery. Unclaimed RTO parcels held at hubs may attract demurrage and be disposed of.'],
  },
  'Shipment Showing as Lost/Damaged in Tracking': {
    sections: ['claims'],
    claimForm: true,
    documents: ['Tax invoice of the shipment', 'Signed pickup manifest'],
    notes: ['Approved claims follow the courier\'s investigation and liability caps, and are credited to your QuickPost wallet.'],
  },
  // Shipment Dispute
  'Issue Over Weight Discrepancy': {
    sections: ['weight'],
    deadline: `Within ${DISPUTE_WINDOW_HOURS} hours of the discrepancy, raise the dispute from Weight Discrepancy (with the 4 photos) instead of a ticket. After that it is accepted and billed: a ticket can only take up a dispute that was declined.`,
    documents: ['Final packed shipment with the shipping label visible', 'Dead weight on a calibrated scale', 'Length measurement', 'Width and height measurements (all in CM)'],
  },
  'Issues with Delivered Shipment': {
    sections: ['claims'],
    deadline: `Must be raised within ${CLAIM_WINDOW_HOURS} hours of delivery (POD denial / authenticity).`,
    documents: ['POD copy or the consignee\'s statement — required'],
  },
  'Delivered Not Received': {
    sections: ['claims'],
    deadline: `Must be raised within ${CLAIM_WINDOW_HOURS} hours of delivery.`,
    documents: ['Consignee\'s confirmation that the shipment was not received'],
    claimForm: true,
  },
  'Wrong/Damaged/Partial/Empty Package Delivered': {
    sections: ['claims', 'packaging'],
    deadline: `Must be raised within ${CLAIM_WINDOW_HOURS} hours of delivery.`,
    documents: ['Unboxing photos: the product, the defect and the AWB label (at least 2)', 'Pre-dispatch photos of the product and packing', 'Clear photo of the AWB label and the outer packaging', 'Damage / tampering remarks recorded on the POD'],
    notes: ['Without damage or tampering remarks on the POD the claim is not eligible.'],
    claimForm: true,
  },
  // Claims
  'Issues with Lost/Damaged/Wrong delivery etc claim amount': {
    sections: ['claims', 'rto'],
    deadline: `Must be raised within ${CLAIM_WINDOW_HOURS} hours of delivery / the shipment being marked lost or damaged.`,
    documents: ['Unboxing and pre-dispatch photos (damage / missing item / tampering)', 'Clear photo of the AWB label and outer packaging', 'Tax invoice and signed manifest (lost shipments)'],
    notes: ['Without insurance, liability is capped at ₹2,000 or 50% of the product value, whichever is lower. Payouts are credited to your QuickPost wallet.'],
    claimForm: true,
  },
  // NDR & RTO
  'Issue Over Undelivered Shipment': {
    sections: ['ndr'],
    documents: ['Buyer confirmation screenshots or call logs, if you disagree with the courier\'s remark (e.g. fake attempt)'],
    notes: ['Act on NDRs daily from the NDR page to avoid unnecessary RTO. ODA shipments may not appear in NDR: contact your Account Manager for hub details.'],
  },
  'Request to Mark Shipment as RTO': {
    sections: ['rto'],
    notes: ['RTO for a shipment already in transit cannot be guaranteed: advise the buyer to refuse delivery. RTO freight is charged per your rate card; forward freight / COD charges are generally not refunded.'],
  },
  // Finance / Billing
  'Delay in COD Remittance': {
    sections: ['cod'],
    deadline: 'Can be raised once your COD is past its remittance day, or a remittance is still unpaid 2 days after it was generated. Not while the wallet is negative.',
    notes: ['Without an Early COD plan, COD is remitted at D+7 on Monday, Wednesday and Friday; bank holidays move it to the next remittance day.', 'COD is not paid while the wallet is negative or has a hold.'],
  },
  'Request to Hold COD Remittance': { sections: ['cod'], deadline: 'Only when COD is waiting to be remitted.' },
  'Transfer Wallet Amount into My Bank Account': { sections: ['billing'], deadline: 'Only when your wallet has a balance.' },
  'Wallet Showing Negative Balance': {
    sections: ['billing', 'cod'],
    deadline: 'Only while your wallet balance is negative.',
    notes: ['Negative balances, confirmed weight charges, RTO freight and carrier penalties can be recovered from the wallet or pending COD. COD is not paid until the negative balance is cleared.'],
  },
  'Request to Revise shipping charges': {
    sections: ['billing', 'packaging'],
    deadline: 'Raise it promptly after the invoice is generated.',
    notes: ['Freight is billed on the higher of dead weight and volumetric weight (L × B × H in cm ÷ 5000, or the courier\'s own formula).'],
  },
  'Issue with Invoice': { sections: ['billing'], deadline: 'Raise it promptly after the invoice is generated.' },
  // KYC
  'Issues with KYC Verification': { sections: ['compliance'], notes: ['Complete KYC (PAN, GST / Aadhaar and verified bank details) is required before dispatch and COD remittance.'] },
  // Technical
  'Order/Shipment Cancellation': {
    sections: ['compliance', 'pickup'],
    notes: ['Cancel unmanifested AWBs from the panel promptly to avoid billing. Never reuse a label / AWB on another parcel.'],
  },
  'Request to Managing Orders': {
    sections: ['pickup'],
    notes: ['Delivery pincode, consignee address, contact details and payment mode cannot be changed once a shipment is picked up.'],
  },
};

export const sopSectionById = (id: string) => SOP_SECTIONS.find(s => s.id === id);
