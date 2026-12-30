import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { RangePreset, ReportFilters, ReportQuery, ReportView, Source, Team } from './types';
import { addDays, daysBetween, istKey, weekdayOf } from './format';
import { errMessage, type Result } from './api';

export const MAX_RANGE_DAYS = 92;

export const PRESETS: { id: RangePreset; label: string }[] = [
  { id: 'today', label: 'Today' }, { id: 'yesterday', label: 'Yesterday' }, { id: 'this_week', label: 'This week' },
  { id: 'last_7', label: 'Last 7 days' }, { id: 'this_month', label: 'This month' }, { id: 'last_month', label: 'Last month' },
  { id: 'custom', label: 'Custom' },
];

export function presetRange(p: RangePreset, today = istKey()): { from: string; to: string } {
  switch (p) {
    case 'yesterday': { const y = addDays(today, -1); return { from: y, to: y }; }
    case 'this_week': return { from: addDays(today, -((weekdayOf(today) + 6) % 7)), to: today };
    case 'last_7': return { from: addDays(today, -6), to: today };
    case 'this_month': return { from: `${today.slice(0, 8)}01`, to: today };
    case 'last_month': {
      const firstThis = `${today.slice(0, 8)}01`;
      const lastPrev = addDays(firstThis, -1);
      return { from: `${lastPrev.slice(0, 8)}01`, to: lastPrev };
    }
    default: return { from: today, to: today };
  }
}

const isDay = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
const VIEWS: ReportView[] = ['overview', 'calls', 'gaps', 'employees', 'attendance'];

/** Every filter lives in the URL (prefix r_ / c_), so a view can be bookmarked or shared. */
export function useReportState() {
  const [sp, setSp] = useSearchParams();
  const today = istKey();

  const filters: ReportFilters = useMemo(() => {
    const preset = (PRESETS.some(p => p.id === sp.get('r_range')) ? sp.get('r_range') : 'last_7') as RangePreset;
    let { from, to } = presetRange(preset, today);
    if (preset === 'custom' && isDay(sp.get('r_from')) && isDay(sp.get('r_to'))) {
      from = sp.get('r_from')!; to = sp.get('r_to')!;
      if (to > today) to = today;
      if (from > to) [from, to] = [to, from];
      if (daysBetween(from, to) > MAX_RANGE_DAYS) from = addDays(to, -(MAX_RANGE_DAYS - 1));
    }
    const team = (['sales', 'operations', 'kam'].includes(sp.get('r_team') || '') ? sp.get('r_team') : 'all') as Team;
    const source = (['app', 'web'].includes(sp.get('r_src') || '') ? sp.get('r_src') : 'all') as Source;
    return {
      preset, from, to, team, source,
      employeeIds: (sp.get('r_emp') || '').split(',').filter(Boolean),
      compare: sp.get('r_cmp') === '1',
    };
  }, [sp, today]);

  const view = (VIEWS.includes(sp.get('r_tab') as ReportView) ? sp.get('r_tab') : 'overview') as ReportView;

  /** Patch URL params; null / '' removes the key. Changing a global filter resets the calls page. */
  const patch = useCallback((p: Record<string, string | number | boolean | null | undefined>) => {
    setSp(prev => {
      const n = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(p)) {
        if (v == null || v === '' || v === false) n.delete(k); else n.set(k, v === true ? '1' : String(v));
      }
      if (Object.keys(p).some(k => k.startsWith('r_') && k !== 'r_tab')) n.delete('c_page');
      return n;
    }, { replace: true });
  }, [setSp]);

  const reset = useCallback(() => {
    setSp(prev => {
      const n = new URLSearchParams(prev);
      [...n.keys()].filter(k => k.startsWith('r_') || k.startsWith('c_')).forEach(k => k !== 'r_tab' && n.delete(k));
      return n;
    }, { replace: true });
  }, [setSp]);

  const query: ReportQuery = useMemo(() => ({
    from: filters.from, to: filters.to,
    ...(filters.employeeIds.length ? { employeeIds: filters.employeeIds.join(',') } : {}),
    ...(filters.team !== 'all' ? { team: filters.team } : {}),
    ...(filters.source !== 'all' ? { source: filters.source } : {}),
    ...(filters.compare ? { compare: 1 as const } : {}),
  }), [filters]);

  const dirty = [...sp.keys()].some(k => (k.startsWith('r_') && k !== 'r_tab') || k.startsWith('c_'));
  return { filters, query, view, sp, patch, reset, dirty, today };
}

/** Live refresh: a number that goes up every minute while the range includes today (AdvancedReports provides it). */
export const LiveTickContext = createContext(0);

export function useLiveTick(on: boolean, everyMs = 60000) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') setTick(x => x + 1); }, everyMs);
    return () => window.clearInterval(t);
  }, [on, everyMs]);
  return on ? tick : 0;
}

/** Loads a report; keeps the last good data while refetching, ignores stale responses. A live refresh (the tick)
 *  reloads in the background: no loading state, and a failed refresh keeps the data already shown. */
export function useReport<T>(load: () => Promise<Result<T>>, deps: unknown[]) {
  const [nonce, setNonce] = useState(0);
  const tick = useContext(LiveTickContext);
  const base = JSON.stringify([...deps, nonce]);
  const key = JSON.stringify([base, tick]);
  // `base` = the request the state belongs to; anything else means a newer request is in flight.
  const [state, setState] = useState<{ base: string; data: T | null; sample: boolean; error: string }>({ base: '', data: null, sample: false, error: '' });
  const seq = useRef(0);
  useEffect(() => {
    const n = ++seq.current;
    load()
      .then(r => { if (n === seq.current) setState({ base, data: r.data, sample: r.sample, error: '' }); })
      .catch(e => { if (n === seq.current) setState(s => (s.base === base && s.data ? s : { ...s, base, error: errMessage(e) })); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const retry = useCallback(() => setNonce(x => x + 1), []);
  const loading = state.base !== base;
  return { data: state.data, sample: state.sample, error: loading ? '' : state.error, loading, retry };
}
