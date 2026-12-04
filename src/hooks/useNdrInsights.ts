import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '../services/apiClient';
import type { NdrInsightsData } from '../components/admin/dashboard/ndr/ndrInsightsData';

/**
 * NDR Insights (daily table + reasons) for the dashboard's date range, seller and courier.
 * Only the latest request may write state (older responses are ignored).
 * Development builds fall back to labelled sample data while the endpoint does not exist; production shows the error.
 */
export function useNdrInsights(f: { start: Date; end: Date; userId?: string; courier?: string }, enabled = true) {
  const [data, setData] = useState<NdrInsightsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isSample, setIsSample] = useState(false);
  const seq = useRef(0);

  const qs = new URLSearchParams({ startDate: f.start.toISOString(), endDate: f.end.toISOString() });
  if (f.userId) qs.set('userId', f.userId);
  if (f.courier) qs.set('courier', f.courier);
  const query = qs.toString();

  const load = useCallback(async () => {
    const id = ++seq.current;
    setLoading(true); setError('');
    try {
      const res = await apiClient.get(`/dashboard/getNdrInsights?${query}`);
      if (id !== seq.current) return;
      const d = res.data?.data;
      if (!d || !Array.isArray(d.daily) || !d.reasons) throw new Error('Unexpected response');
      setData(d); setIsSample(false);
    } catch (e: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (id !== seq.current) return;
      if (import.meta.env.DEV) {
        const { NDR_INSIGHTS_SAMPLE } = await import('../components/admin/dashboard/ndr/ndrInsights.sample');
        if (id !== seq.current) return;
        setData(NDR_INSIGHTS_SAMPLE); setIsSample(true);
      } else {
        setData(null); setError(e?.response?.data?.message || 'Could not load NDR insights.');
      }
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [query]);

  useEffect(() => { if (enabled) load(); }, [enabled, load]);
  return { data, loading, error, isSample, retry: load };
}
