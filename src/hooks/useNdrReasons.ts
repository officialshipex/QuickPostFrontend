import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '../services/apiClient';
import type { NdrReason, NdrTotals } from '../components/admin/dashboard/ndr/ndrReasons';

/**
 * NDR reasons for a date range (+ optional seller / courier / payment mode / zone filters).
 * - Keeps the previous data while a refresh is in flight (`refreshing`), so the chart can fade instead of blank.
 * - Ignores out-of-order responses: only the latest request may write state.
 * - Re-polls every `pollMs` only while the browser tab is visible.
 * - Endpoint is the proposed GET /dashboard/getNdrReasons. Until it exists, all builds fall back to
 *   clearly-labelled sample data (`isSample`, shown with a "Sample data" badge).
 */
/** Show sample data when the endpoint fails. On for all builds until the backend is connected. */
const USE_SAMPLE_FALLBACK = true;

export interface NdrReasonFilters {
  start: Date; end: Date; userId?: string; courier?: string; paymentMode?: string; zone?: string;
}

export function useNdrReasons(f: NdrReasonFilters, { enabled = true, pollMs = 120_000 } = {}) {
  const [reasons, setReasons] = useState<NdrReason[] | null>(null);
  const [loading, setLoading] = useState(true);       // first load only
  const [refreshing, setRefreshing] = useState(false); // later loads (old data stays on screen)
  const [error, setError] = useState('');
  const [isSample, setIsSample] = useState(false);
  const [sampleTotals, setSampleTotals] = useState<NdrTotals | null>(null);
  const seq = useRef(0);
  const hasData = useRef(false);

  const qs = new URLSearchParams({ startDate: f.start.toISOString(), endDate: f.end.toISOString() });
  if (f.userId) qs.set('userId', f.userId);
  if (f.courier) qs.set('courier', f.courier);
  if (f.paymentMode) qs.set('paymentMode', f.paymentMode);
  if (f.zone) qs.set('zone', f.zone);
  const query = qs.toString();

  const load = useCallback(async () => {
    const id = ++seq.current;
    if (hasData.current) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      // Dummy-data phase: don't call the API at all (an unknown route can still answer 200 with no reasons,
      // which would show the empty state). Remove this block when the endpoint is live.
      if (USE_SAMPLE_FALLBACK) {
        const { NDR_REASONS_SAMPLE, NDR_TOTALS_SAMPLE } = await import('../components/admin/dashboard/ndr/ndrReasons.sample');
        await new Promise(r => setTimeout(r, 450)); // let the skeleton → bars transition play
        if (id !== seq.current) return;
        setReasons(NDR_REASONS_SAMPLE); setSampleTotals(NDR_TOTALS_SAMPLE); setIsSample(true); hasData.current = true;
        return;
      }
      const res = await apiClient.get(`/dashboard/getNdrReasons?${query}`);
      if (id !== seq.current) return;                       // a newer request has started
      setReasons(res.data?.data?.reasons ?? []); setSampleTotals(null); setIsSample(false); hasData.current = true;
    } catch (e: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (id !== seq.current) return;
      // TODO(backend): until GET /dashboard/getNdrReasons exists, every build shows the labelled sample data.
      // Once the endpoint is live, set USE_SAMPLE_FALLBACK to import.meta.env.DEV so production shows real errors.
      if (USE_SAMPLE_FALLBACK) {
        const { NDR_REASONS_SAMPLE, NDR_TOTALS_SAMPLE } = await import('../components/admin/dashboard/ndr/ndrReasons.sample');
        if (id !== seq.current) return;
        setReasons(NDR_REASONS_SAMPLE); setSampleTotals(NDR_TOTALS_SAMPLE); setIsSample(true); hasData.current = true;
      } else {
        setError(e?.response?.data?.message || 'Could not load NDR reasons.');
      }
    } finally {
      if (id === seq.current) { setLoading(false); setRefreshing(false); }
    }
  }, [query]);

  useEffect(() => { if (enabled) load(); }, [enabled, load]);

  useEffect(() => {
    if (!enabled || !pollMs) return;
    let t: ReturnType<typeof setInterval> | null = null;
    const start = () => { if (!t) t = setInterval(load, pollMs); };
    const stop = () => { if (t) { clearInterval(t); t = null; } };
    const onVis = () => { if (document.visibilityState === 'visible') { load(); start(); } else stop(); };
    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVis);
    return () => { stop(); document.removeEventListener('visibilitychange', onVis); };
  }, [enabled, pollMs, load]);

  return { reasons, loading, refreshing, error, isSample, sampleTotals, retry: load };
}
