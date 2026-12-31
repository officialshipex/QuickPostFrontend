import type { Escalation } from './types';
import { CATEGORIES, PRIORITY_META, STATUS_META, catOf, daysSince, fmtDate, fmtDateTime, slaState } from './config';

/* CSV builders. The server generates exports for real data (GET /escalations/export); these are used for the sample
   store and define the exact column contract the server must follow. */

/** Escapes quotes/newlines and neutralises spreadsheet formulas (=, +, -, @, tab, CR at the start). */
export function cell(v: unknown) {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
export function toCsv(header: string[], rows: unknown[][]) { return '\ufeff' + [header, ...rows].map(r => r.map(cell).join(',')).join('\r\n'); }
export function saveBlob(blob: Blob, name: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export const safeName = (s: string) => s.replace(/[^A-Za-z0-9]+/g, '');

/** For courier partners: no internal remarks, employee names, seller identity or commercial data. */
export const COURIER_HEADER = ['AWB Number', 'Courier Partner', 'Issue Category', 'Issue Subcategory', 'Shipment Booking Date', 'Pickup Date', 'Expected Pickup Date',
  'Expected Delivery Date', 'Latest Shipment Status', 'Last Tracking Update', 'Issue Description', 'Requested Action', 'Priority', 'Courier Ticket ID', 'Days Pending'];
export function courierRow(e: Escalation) {
  return [e.awb ?? '', e.courier ?? '', catOf(e.category).label, e.subcategory, fmtDate(e.shipment?.createdAt), fmtDate(e.shipment?.pickedAt), fmtDate(e.shipment?.epd),
    fmtDate(e.shipment?.edd), e.shipment?.statusLabel ?? '', fmtDateTime(e.shipment?.lastTrackingAt), e.courierRemarks || e.subcategory, e.requestedAction ?? '',
    PRIORITY_META[e.priority].label, e.courierTicketId ?? '', daysSince(e.createdAt)];
}

export const INTERNAL_HEADER = ['Escalation ID', 'AWB Number', 'Order ID', 'Seller ID', 'Seller Name', 'Courier Partner', 'Issue Category', 'Issue Subcategory', 'Description',
  'Priority', 'EPD', 'EDD', 'Current Shipment Status', 'Raised By', 'Raised Department', 'Assigned Department', 'Assigned Employee', 'Escalation Status', 'Created Date',
  'Last Updated Date', 'Latest Remarks', 'Next Follow-up', 'Escalation Age (days)', 'SLA Status', 'Resolution Date', 'Resolution Summary'];
export function internalRow(e: Escalation) {
  return [e.code, e.awb ?? '', e.orderId ?? '', e.sellerId, e.sellerName, e.courier ?? '', catOf(e.category).label, e.subcategory, e.description, PRIORITY_META[e.priority].label,
    fmtDate(e.shipment?.epd), fmtDate(e.shipment?.edd), e.shipment?.statusLabel ?? '', e.raisedBy.name, e.raisedBy.dept, e.assignedDept, e.assignedTo?.name ?? 'Unassigned',
    STATUS_META[e.status].label, fmtDateTime(e.createdAt), fmtDateTime(e.updatedAt), e.latest?.text ?? '', fmtDateTime(e.nextFollowUpAt), daysSince(e.createdAt),
    slaState(e).label, fmtDateTime(e.resolvedAt), e.resolution?.summary ?? ''];
}
export const ALL_CATEGORY_LABELS = CATEGORIES.map(c => c.label);
