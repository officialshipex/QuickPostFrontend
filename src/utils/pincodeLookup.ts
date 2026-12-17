import { apiClient } from '../services/apiClient';

export interface PincodePlace { city: string; state: string; }

/**
 * City / state for a 6-digit Indian pincode, from our own backend list (GET /order/pincode/:pin).
 * Resolves null when the pincode is not in the list (backend 404); rejects on any other failure.
 * (The free api.postalpincode.in site used before has an expired certificate, so browsers block it.)
 */
export async function lookupPincode(pincode: string): Promise<PincodePlace | null> {
  try {
    const { data } = await apiClient.get(`/order/pincode/${pincode}`);
    const city = String(data?.city || '').trim();
    const state = String(data?.state || '').trim();
    return city || state ? { city, state } : null;
  } catch (err: unknown) {
    if ((err as { response?: { status?: number } })?.response?.status === 404) return null;
    throw err;
  }
}
