import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { TableLoader } from '../../../components/ui/TableLoader';
import { BrandedTrackingView } from './components/BrandedTrackingView';
import type { SearchState } from './components/TrackingHero';
import { brandedTrackingService, fetchShipmentTracking, type TrackingSearchMode } from './trackingService';
import type { BrandedTrackingData, TrackingPageConfig } from './types';
import { Track } from '../../Track';

/**
 * Customer-facing branded tracking page: /track/:storeSlug
 * Falls back to the standard QuickPost /track page when the seller has no
 * published branded page. Supports deep links: ?awb=XXXX or ?order=XXXX.
 *
 * Keyed on the slug: /track/<AWB> and /track/<store> are the same route, so moving from one to the other kept the
 * old state — `notFound` from the AWB stayed true on the store's page, which sent it straight back to /track/<AWB>,
 * whose lookup sent it to the store again, forever ("Searching…" never ended for branded-page sellers' links).
 */
export function BrandedTrackingPublicPage() {
  const { storeSlug = '' } = useParams();
  return <BrandedTrackingPublicPageInner key={storeSlug.toLowerCase()} />;
}

function BrandedTrackingPublicPageInner() {
  const { storeSlug = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const [config, setConfig] = useState<TrackingPageConfig | null>(null);
  const [notFound, setNotFound] = useState(false);

  const initialMode: TrackingSearchMode = params.get('order') ? 'order' : 'awb';
  const [mode, setMode] = useState<TrackingSearchMode>(initialMode);
  const [query, setQuery] = useState(params.get('order') || params.get('awb') || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<BrandedTrackingData | null>(null);
  const autoSearched = useRef(false);

  useEffect(() => {
    let cancelled = false;
    brandedTrackingService.getPublishedBySlug(storeSlug.toLowerCase()).then((c) => {
      if (cancelled) return;
      if (c && c.enabled) setConfig(c);
      else setNotFound(true);
    });
    return () => { cancelled = true; };
  }, [storeSlug]);

  // Page title + favicon, restored on leave.
  useEffect(() => {
    if (!config) return;
    const prevTitle = document.title;
    document.title = `Track Your Order | ${config.store.name}`;
    let link: HTMLLinkElement | null = null;
    let prevHref: string | null = null;
    if (config.branding.favicon) {
      link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      prevHref = link.getAttribute('href');
      link.href = config.branding.favicon;
    }
    return () => {
      document.title = prevTitle;
      if (link && prevHref) link.href = prevHref;
    };
  }, [config]);

  const runSearch = useCallback(async (value: string, searchMode: TrackingSearchMode) => {
    if (!value.trim()) {
      setError(`Please enter a valid ${searchMode === 'awb' ? 'AWB number' : 'order ID'}.`);
      return;
    }
    setError('');
    setLoading(true);
    try {
      const result = await fetchShipmentTracking(value, searchMode, storeSlug.toLowerCase());
      setData(result);
      setParams({ [searchMode]: value.trim() }, { replace: true });
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : 'Unable to fetch tracking details.');
    } finally {
      setLoading(false);
    }
  }, [setParams, storeSlug]);

  useEffect(() => {
    if (!config || autoSearched.current || !query) return;
    autoSearched.current = true;
    runSearch(query, mode);
  }, [config, query, mode, runSearch]);

  // Not a seller's live branded page. With ?awb= / ?order= the shipment is shown on the standard page; without, the
  // path itself is an AWB — /track/<AWB> is the link email / SMS / WhatsApp messages carry — so it is tracked right
  // here, keeping that address. (Before, it went to an empty /track and the AWB was lost.)
  if (notFound) {
    const awb = params.get('awb'), order = params.get('order');
    if (awb) return <Navigate to={`/track/${encodeURIComponent(awb)}`} replace />;
    if (order) return <Navigate to={`/track?order=${encodeURIComponent(order)}`} replace />;
    return <Track pathAwb={storeSlug} />;
  }

  if (!config) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="relative w-20 h-20"><TableLoader /></div>
      </div>
    );
  }

  const search: SearchState = {
    mode, query, loading, error,
    onModeChange: (m) => { setMode(m); setError(''); },
    onQueryChange: (v) => { setQuery(v); setError(''); },
    onSubmit: () => runSearch(query, mode),
  };

  return (
    <div className="min-h-screen flex flex-col [&>div]:flex-1">
      <BrandedTrackingView config={config} data={data} search={search} />
    </div>
  );
}
