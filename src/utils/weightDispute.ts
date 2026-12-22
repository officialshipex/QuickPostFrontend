/* Weight discrepancy — the seller's time to raise a dispute (same rule as the backend's WeightDispreancy/disputeWindow.js):
   a discrepancy uploaded from 2026-12 carries `disputeDeadline` (upload + 24 hours for QuickPost, per the Customer
   Operational SOPs; it was 48 hours before 2026-12-21); older ones keep 7 days from upload. Always show the record's
   own deadline — the hours below are only the rule's wording.
   After the deadline the dispute can no longer be raised and the charge is accepted automatically (hourly job). */

export const DISPUTE_WINDOW_HOURS = 24;
const LEGACY_WINDOW_DAYS = 7;

/** The 4 photos a dispute needs: multipart field name → label (same as the backend). */
export const DISPUTE_PHOTOS = [
  { field: 'packedLabel', label: 'Final packed shipment with shipping label' },
  { field: 'deadWeight', label: 'Dead weight measurement' },
  { field: 'length', label: 'Length measurement' },
  { field: 'widthHeight', label: 'Width and height measurements' },
] as const;
export type DisputePhotoField = typeof DISPUTE_PHOTOS[number]['field'];

type WithDeadline = { disputeDeadline?: string | null; createdAt?: string | null };

export function disputeDeadlineOf(d: WithDeadline): Date | null {
  if (d?.disputeDeadline) return new Date(d.disputeDeadline);
  if (!d?.createdAt) return null;
  return new Date(new Date(d.createdAt).getTime() + LEGACY_WINDOW_DAYS * 864e5);
}

/** { open, label } — label like "31h left", "45m left", "2d 4h left", or "Window closed". */
export function disputeTimeLeft(d: WithDeadline, now = Date.now()): { open: boolean; label: string; deadline: Date | null } {
  const deadline = disputeDeadlineOf(d);
  if (!deadline) return { open: false, label: '', deadline };
  const ms = deadline.getTime() - now;
  if (ms <= 0) return { open: false, label: 'Window closed', deadline };
  const h = Math.floor(ms / 36e5);
  const m = Math.floor((ms % 36e5) / 6e4);
  const label = h >= 48 ? `${Math.floor(h / 24)}d ${h % 24}h left` : h >= 1 ? `${h}h left` : `${Math.max(m, 1)}m left`;
  return { open: true, label, deadline };
}

export const formatDisputeDeadline = (d: Date | null) =>
  d ? d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
