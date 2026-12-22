/* Lost & damage claims (Customer Operational SOPs, sections 9 + 10). Same rules as the backend's
   claims/claimRules.js — keep them in step. The backend decides which types a shipment can have (lookup). */

export const CLAIM_CAP = 2000; // ₹
export const CLAIM_PERCENT = 50; // % of the shipment value
/** Video proofs are switched off for now (2026-12-21): photos + PDFs only. Turn on together with the backend's
    claims/claimRules.js VIDEO_ENABLED. */
export const CLAIM_VIDEO_ENABLED = false;
/** Per file: 10 MB while only photos / PDFs are taken, 100 MB with videos (backend claimRules.js MAX_FILE_MB). */
export const CLAIM_MAX_FILE_MB = CLAIM_VIDEO_ENABLED ? 100 : 10;
const VIDEO_ACCEPT = CLAIM_VIDEO_ENABLED ? ',video/mp4,video/quicktime,video/webm' : '';
// JPG / PNG / WebP only (staff browsers can't show HEIC; iPhones convert to JPEG when only these are asked for)
const IMG = 'image/jpeg,image/png,image/webp';

export type ProofField = 'unboxing' | 'invoice' | 'manifest' | 'confirmation' | 'other';

export const PROOF_BOXES: Record<ProofField, { label: string; hint: string; max: number; accept: string }> = {
  unboxing: CLAIM_VIDEO_ENABLED
    ? { label: 'Unboxing photo/video', hint: 'Image • Video', max: 6, accept: IMG + VIDEO_ACCEPT }
    : { label: 'Unboxing photos', hint: 'Image · at least 2, one with the AWB label', max: 6, accept: IMG },
  invoice: { label: 'GST invoice', hint: 'Image • PDF', max: 1, accept: IMG + ',application/pdf' },
  manifest: { label: 'Signed pickup manifest', hint: 'Image • PDF', max: 1, accept: IMG + ',application/pdf' },
  confirmation: { label: "Consignee's non-receipt confirmation", hint: 'Image • PDF (screenshot, letter)', max: 3, accept: IMG + ',application/pdf' },
  other: { label: 'Other proofs', hint: CLAIM_VIDEO_ENABLED ? 'Packaging video, POD with remarks, label photo' : 'Packing photos, POD with remarks, label photo', max: 4, accept: IMG + VIDEO_ACCEPT + ',application/pdf' },
};

/** Which boxes each claim type shows (required ones come from the lookup; the rest are optional). */
export const CLAIM_BOXES: Record<string, ProofField[]> = {
  damaged: ['unboxing', 'invoice', 'other'],
  missing: ['unboxing', 'invoice', 'other'],
  wrong: ['unboxing', 'invoice', 'other'],
  tampered: ['unboxing', 'invoice', 'other'],
  not_received: ['confirmation', 'invoice', 'other'],
  lost: ['invoice', 'manifest', 'other'],
  transit_damage: ['invoice', 'manifest', 'other'],
};

export const CLAIM_STATUS: Record<string, { label: string; cls: string }> = {
  submitted: { label: 'Under review', cls: 'bg-amber-50 text-amber-700' },
  approved: { label: 'Approved', cls: 'bg-emerald-50 text-emerald-700' },
  rejected: { label: 'Rejected', cls: 'bg-red-50 text-red-700' },
};

export const maxClaimable = (value: number) =>
  Math.round(Math.min(CLAIM_CAP, (Math.max(0, value || 0) * CLAIM_PERCENT) / 100) * 100) / 100;

export const rupees = (n: number | undefined | null) =>
  `₹${(Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
