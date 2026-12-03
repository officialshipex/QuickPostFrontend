/* Admin announcements for the signed-in seller (Tools → Announcements in the admin panel).
   GET /announcement/active returns only the announcements meant for this seller (all sellers, or this seller
   picked by name), still running (not switched off, auto-off time not passed) and of this panel (B2C / Cargo,
   from the x-shipping-mode header). Same endpoint ShipexFrontend's dashboard uses.
   Raw fetch, not apiClient: announcements are optional, so a failure must never raise the access-denied popup
   or log anyone out. Home shows them twice (banner + Updates & Alerts), so one answer is shared for a short while. */
import { getToken } from '../utils/session';
import { getShippingMode } from '../utils/shippingMode';

export interface ActiveAnnouncement {
  _id: string;
  message: string;
  createdAt?: string;
  updatedAt?: string;
}

const API_BASE = (import.meta.env.VITE_API_URL as string) || 'http://localhost:5000/v1';
const SHARE_MS = 30_000;

let cache: { key: string; at: number; promise: Promise<ActiveAnnouncement[]> } | null = null;

export function fetchActiveAnnouncements(force = false): Promise<ActiveAnnouncement[]> {
  const token = getToken();
  if (!token) return Promise.resolve([]);
  const mode = getShippingMode();
  const key = `${mode}|${token}`;
  if (!force && cache && cache.key === key && Date.now() - cache.at < SHARE_MS) return cache.promise;

  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, 'x-shipping-mode': mode };
  try {
    const devTenant = localStorage.getItem('dev_tenant_key') || localStorage.getItem('dev_tenant');
    if (devTenant) headers['x-tenant-key'] = devTenant;
  } catch { /* storage blocked */ }

  const promise = fetch(`${API_BASE}/announcement/active`, { headers })
    .then(res => (res.ok ? res.json() : null))
    .then(data => {
      const list = Array.isArray(data?.announcements) ? data.announcements : [];
      return list.filter((a: ActiveAnnouncement) => a && a._id && String(a.message || '').trim());
    })
    .catch(() => [] as ActiveAnnouncement[]);
  cache = { key, at: Date.now(), promise };
  return promise;
}

/** "December Offer: Ship 1,000 orders…" → { title: "December Offer", body: "Ship 1,000 orders…" }.
 *  A short lead before the first colon becomes the heading; otherwise there is no heading. */
export function splitAnnouncement(message: string): { title: string | null; body: string } {
  const text = String(message || '').trim();
  const m = text.match(/^([^:\n]{2,48}):\s*([\s\S]+)$/);
  if (!m || /https?$/i.test(m[1])) return { title: null, body: text };
  // the admin often starts the text with "- " after the heading
  return { title: m[1].trim(), body: m[2].replace(/^[-–•]\s*/, '').trim() };
}
