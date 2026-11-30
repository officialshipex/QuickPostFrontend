import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '../services/apiClient';
import type { NdrOutcomeData } from '../components/admin/dashboard/ndr/ndrOutcomeData';

/** NDR Outcome + COD vs Prepaid NDR % for the dashboard filters. Latest request wins; DEV falls back to labelled sample. */
export function useNdrOutcome(f: { start: Date; end: Date; userId?: string; courier?: string; zone?: string }, enabled = true) {
  const [data, setData] = useState<NdrOutcomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isSample, setIsSample] = useState(false);
  const seq = useRef(0);

  const qs = new URLSearchParams({ startDate: f.start.toISOString(), endDate: f.end.toISOString() });
  if (f.userId) qs.set('userId', f.userId);
  if (f.courier) qs.set('courier', f.courier);
  if (f.zone) qs.set('zone', f.zone);
  const query = qs.toString();

  const load = useCallback(async () => {
    const id = ++seq.current;
    setLoading(true); setError('');
    try {
      const res = await apiClient.get(`/dashboard/getNdrOutcome?${query}`);
      if (id !== seq.current) return;
      const d = res.data?.data;
      if (!d?.outcome || !d?.paymentNdr) throw new Error('Unexpected response');
      setData(d); setIsSample(false);
    } catch (e: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (id !== seq.current) return;
      if (import.meta.env.DEV) {
        const { NDR_OUTCOME_SAMPLE } = await import('../components/admin/dashboard/ndr/ndrOutcome.sample');
        if (id !== seq.current) return;
        setData(NDR_OUTCOME_SAMPLE); setIsSample(true);
      } else { setData(null); setError(e?.response?.data?.message || 'Could not load NDR outcomes.'); }
    } finally { if (id === seq.current) setLoading(false); }
  }, [query]);

  useEffect(() => { if (enabled) load(); }, [enabled, load]);
  return { data, loading, error, isSample, retry: load };
}
