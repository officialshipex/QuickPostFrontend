import { apiClient } from '../apiClient';
import type { ProofField } from '../../config/claims';

/* /v1/claims — backend claims/claims.controller.js */

export interface ClaimShipment {
  awbNumber: string;
  orderId?: string | number;
  status: string;
  courierServiceName?: string;
  lastUpdate?: string;
  shipmentValue: number;
  paymentMethod?: string;
  consignee?: string;
  eventAt?: string | null;
}

export interface ClaimLookup {
  shipment: ClaimShipment;
  canClaim: boolean;
  reason: string | null;
  claimTypes: { key: string; label: string; required: ProofField[] }[];
  maxClaimable: number;
  cap: { amount: number; percent: number };
  deadline: string | null;
  windowHours: number;
}

export interface ClaimFile { index: number; name: string; type: string; size: number }

export interface Claim {
  _id: string;
  claimNumber: string;
  awbNumber: string;
  claimType: string;
  claimTypeLabel: string;
  shipmentStatus?: string;
  eventAt?: string;
  shipmentValue: number;
  maxClaimable: number;
  claimAmount: number;
  description?: string;
  proofs: Record<ProofField, ClaimFile[]>;
  status: 'submitted' | 'approved' | 'rejected';
  approvedAmount?: number;
  decisionNote?: string;
  decidedAt?: string;
  decidedBy?: { name?: string };
  ticketNumber?: string;
  createdAt: string;
  courierServiceName?: string;
  seller?: { _id: string; fullname?: string; email?: string; company?: string; phoneNumber?: string } | null;
}

export const lookupClaimShipment = async (awb: string): Promise<ClaimLookup> =>
  (await apiClient.get(`/claims/lookup/${encodeURIComponent(awb.trim())}`)).data;

export const createClaim = async (
  fields: { awbNumber: string; claimType: string; claimAmount: number; description: string },
  files: Partial<Record<ProofField, File[]>>,
  onProgress?: (pct: number) => void,
): Promise<Claim> => {
  const form = new FormData();
  form.append('awbNumber', fields.awbNumber);
  form.append('claimType', fields.claimType);
  form.append('claimAmount', String(fields.claimAmount));
  if (fields.description) form.append('description', fields.description);
  (Object.entries(files) as [ProofField, File[]][]).forEach(([field, list]) => list.forEach(f => form.append(field, f)));
  const { data } = await apiClient.post('/claims', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 15 * 60 * 1000, // videos up to 100 MB
    onUploadProgress: e => { if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100)); },
  });
  return data.claim;
};

export const getMyClaims = async (): Promise<Claim[]> => (await apiClient.get('/claims/my')).data.claims || [];

export const getAllClaims = async (params: { status?: string; search?: string } = {}): Promise<{ claims: Claim[]; counts: Record<string, number> }> =>
  (await apiClient.get('/claims/admin', { params })).data;

export const approveClaim = async (id: string, amount: number, note: string): Promise<Claim> =>
  (await apiClient.post(`/claims/admin/${id}/approve`, { amount, note })).data.claim;

export const rejectClaim = async (id: string, reason: string): Promise<Claim> =>
  (await apiClient.post(`/claims/admin/${id}/reject`, { reason })).data.claim;

export const getClaimFileLink = async (id: string, field: ProofField, index: number): Promise<{ url: string; name: string; type: string }> =>
  (await apiClient.get(`/claims/${id}/file/${field}/${index}`)).data;

/** Opens one proof file (a signed link, valid 15 minutes) in a new tab. */
export async function openClaimFile(claimId: string, field: ProofField, index: number) {
  const w = window.open('', '_blank');
  try {
    const { url } = await getClaimFileLink(claimId, field, index);
    if (w) w.location.href = url; else window.location.href = url;
  } catch {
    w?.close();
    alert('Could not open the file.');
  }
}
