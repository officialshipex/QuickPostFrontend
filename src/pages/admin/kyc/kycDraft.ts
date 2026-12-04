import { useEffect, useLayoutEffect, useRef } from 'react';
import { apiClient } from '../../../services/apiClient';

/* Unfinished KYC forms are kept on the server (backend kyc/kycDraft.js), so someone can leave and continue later,
   on any device. Seller KYC and sales KYC use the same endpoints under different addresses. */
export const SELLER_DRAFT_URL = '/merchant/verfication/manual-kyc/draft';
export const SALES_DRAFT_URL = '/sales/kyc/draft';

export interface DraftDocument { name: string; size: number; url?: string | null }
export interface KycDraft {
  method: 'ekyc' | 'manual' | null;
  common: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  ekyc: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  manual: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  documents: Record<string, DraftDocument>;
}

export const loadDraft = async (url: string): Promise<KycDraft | null> => {
  try {
    return (await apiClient.get(url)).data?.draft ?? null;
  } catch {
    return null; // the form simply starts empty
  }
};

/** Uploads one document straight away; the final submit then uses it without sending it again. */
export const uploadDraftDocument = async (url: string, field: string, file: File): Promise<DraftDocument> => {
  const fd = new FormData();
  fd.append(field, file);
  const res = await apiClient.post(`${url}/document/${field}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
  return res.data.document;
};

export const removeDraftDocument = (url: string, field: string) => apiClient.post(`${url}/document/${field}/remove`);

/**
 * Saves `payload` shortly after it stops changing, and whenever the seller leaves: another page in the panel, the
 * browser's Back button, a refresh, closing the tab, or switching to another app. Off until `enabled` (the draft has
 * loaded, so an empty form never overwrites it).
 * - Leaving: sent with `keepalive`, so the browser finishes the save even after the page is gone (a normal request
 *   is cancelled on unload, which lost the last things typed).
 * - A save that fails on the network / server is kept and retried every few seconds (it used to be dropped).
 * - A refusal (4xx: KYC just submitted / under review) stops: there is nothing left to save.
 * Kept on our server only (never in the browser's storage): the form holds Aadhaar, PAN and bank numbers.
 */
export function useDraftAutosave(url: string, payload: object, enabled: boolean) {
  const json = JSON.stringify(payload);
  const unsaved = useRef<string | null>(null);
  const lastSaved = useRef<string | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const urlRef = useRef(url);

  const flush = (leaving = false) => {
    if (unsaved.current === null) return;
    const body = unsaved.current;
    unsaved.current = null;
    clearTimeout(retryTimer.current);
    apiClient
      .post(urlRef.current, JSON.parse(body), leaving ? { adapter: 'fetch', fetchOptions: { keepalive: true } } : undefined)
      .then(() => { lastSaved.current = body; })
      .catch((err) => {
        // a keepalive save the browser could not finish (closing page, or no keepalive with a CORS pre-check):
        // if the page is still here, it is retried like any other failed save
        const status = err?.response?.status as number | undefined;
        if (status && status >= 400 && status < 500 && status !== 429) return; // refused: KYC submitted / under review
        if (unsaved.current === null) unsaved.current = body; // newer typing wins; otherwise keep this one
        retryTimer.current = setTimeout(() => flush(), 5000);
      });
  };
  const flushRef = useRef(flush);
  // always the latest url / flush for timers and page-leave handlers (updated after render, not during it)
  useLayoutEffect(() => { urlRef.current = url; flushRef.current = flush; });

  useEffect(() => {
    if (!enabled) { unsaved.current = null; return; }
    if (json === lastSaved.current) return;
    unsaved.current = json;
    const timer = setTimeout(() => flushRef.current(), 700);
    return () => clearTimeout(timer);
  }, [json, enabled]);

  useEffect(() => {
    const onHide = () => flushRef.current(true);
    const onVisibility = () => { if (document.visibilityState === 'hidden') flushRef.current(true); };
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVisibility);
      clearTimeout(retryTimer.current);
      flushRef.current(); // leaving the KYC page inside the panel: the app keeps running, a normal save is enough
    };
  }, []);
}
