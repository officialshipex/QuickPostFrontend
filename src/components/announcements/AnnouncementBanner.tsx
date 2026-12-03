/* Admin announcements on the seller's Home and Dashboard (B2C + Cargo; the admin picks the panel(s) — "Show in").
   One thin line in brand green. The text always moves: it enters at the right edge and runs out at the left (a news
   ticker), pausing while the pointer is on it or the full message is open. Clicking the text opens the whole message
   below. Several announcements take turns (one full run each) with a counter and arrows. Closing one hides it until
   the next login (this tab's session); editing it in admin brings it back. Refreshes every 5 minutes. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Megaphone, X } from 'lucide-react';
import { fetchActiveAnnouncements, splitAnnouncement, type ActiveAnnouncement } from '../../services/announcements';

const DISMISS_KEY = 'qp_dismissed_announcements';
const REFRESH_MS = 5 * 60 * 1000;
const SPEED_PX_S = 70;   // ticker speed

const versionOf = (a: ActiveAnnouncement) => `${a._id}:${a.updatedAt || a.createdAt || ''}`;

const readDismissed = (): string[] => {
  try {
    const v = JSON.parse(sessionStorage.getItem(DISMISS_KEY) || '[]');
    return Array.isArray(v) ? v.map(String) : [];
  } catch { return []; }
};

interface Props {
  /** false → render nothing and fetch nothing (admin views, staff on the platform dashboard) */
  enabled?: boolean;
  className?: string;
}

export function AnnouncementBanner({ enabled = true, className = '' }: Props) {
  const [items, setItems] = useState<ActiveAnnouncement[]>([]);
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  // bar width and text width, measured (the run goes from the bar's right edge to the text's full width off the left)
  const [size, setSize] = useState({ box: 0, text: 0 });
  const boxRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = (force: boolean) => fetchActiveAnnouncements(force).then(list => { if (alive) setItems(list); });
    load(false);
    const timer = window.setInterval(() => load(true), REFRESH_MS);
    return () => { alive = false; window.clearInterval(timer); };
  }, [enabled]);

  const visible = items.filter(a => !dismissed.includes(versionOf(a)));
  const count = visible.length;
  const pos = count ? Math.min(index, count - 1) : 0;
  const current = count ? visible[pos] : null;

  const go = useCallback((step: number) => {
    setOpen(false);
    setIndex(i => (count ? (Math.min(i, count - 1) + step + count) % count : 0));
  }, [count]);

  useEffect(() => {
    const box = boxRef.current;
    const text = textRef.current;
    if (!box || !text || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const next = { box: box.clientWidth, text: text.scrollWidth };
      if (!next.box || !next.text) return; // detached / not laid out yet: keep the last good size
      setSize(prev => (prev.box === next.box && prev.text === next.text ? prev : next));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    ro.observe(text);
    return () => ro.disconnect();
  }, [current?._id]);

  if (!enabled || !current) return null;

  const { title, body } = splitAnnouncement(current.message);
  const oneLine = body.replace(/\s*\n+\s*/g, '  •  ');
  const ready = size.box > 0 && size.text > 0;
  const duration = Math.max(6, (size.box + size.text) / SPEED_PX_S);

  const dismiss = () => {
    const next = [...dismissed, versionOf(current)];
    setDismissed(next);
    setOpen(false);
    try { sessionStorage.setItem(DISMISS_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  };

  return (
    <section
      aria-label="Announcement"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`relative overflow-hidden rounded-lg bg-gradient-to-r from-[#047857] via-[#00A86B] to-[#0E9F6E] text-white shadow-[0_2px_10px_-2px_rgba(0,168,107,0.45)] ${className}`}
    >
      {/* soft sheen */}
      <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_140%_at_0%_0%,rgba(255,255,255,0.18),transparent_55%)]" />

      <div className="relative flex items-center gap-2 h-9 pl-1.5 pr-1">
        {/* label */}
        <span className="shrink-0 inline-flex items-center gap-1.5 h-6 pl-1 pr-2 rounded-md bg-white/15 ring-1 ring-white/25">
          <span className="w-4 h-4 rounded bg-[#FACC15] text-[#065F46] flex items-center justify-center">
            <Megaphone className="w-3 h-3" />
          </span>
          <span className="hidden sm:inline text-[10px] font-bold uppercase tracking-wider">Announcement</span>
        </span>

        {/* the ticker; click shows the whole message */}
        <div ref={boxRef}
          className="relative flex-1 min-w-0 h-full overflow-hidden cursor-pointer"
          onClick={() => setOpen(v => !v)}
          title={open ? 'Hide full message' : 'Show full message'}
          style={{ maskImage: 'linear-gradient(90deg, transparent 0, #000 14px, #000 calc(100% - 14px), transparent 100%)', WebkitMaskImage: 'linear-gradient(90deg, transparent 0, #000 14px, #000 calc(100% - 14px), transparent 100%)' }}
        >
          <span className="sr-only">{title ? `${title}: ` : ''}{body}</span>
          <div
            // keyed by the announcement only: re-creating it when the size changes left the observer watching a
            // removed element (text width 0) and the ticker never started
            key={current._id}
            aria-hidden
            className="absolute inset-y-0 left-0 flex items-center will-change-transform"
            style={ready ? {
              animationName: 'qpAnnTicker',
              animationDuration: `${duration}s`,
              animationTimingFunction: 'linear',
              animationIterationCount: 'infinite',
              // first pass starts with the text at the left edge (readable at once), later passes enter from the right
              animationDelay: `-${((size.box / (size.box + size.text)) * duration).toFixed(2)}s`,
              animationPlayState: paused || open ? 'paused' : 'running',
              ['--qp-ann-from' as string]: `${size.box}px`,
              ['--qp-ann-to' as string]: `-${size.text}px`,
            } : { visibility: 'hidden' }}
            onAnimationIteration={() => { if (count > 1) go(1); }}
          >
            <span ref={textRef} className="whitespace-nowrap text-[12px] md:text-[13px] font-medium text-white/95">
              {title && <span className="font-bold text-[#FEF08A]">{title}:&nbsp;</span>}
              {oneLine}
            </span>
          </div>
        </div>

        {count > 1 && (
          <div className="flex items-center shrink-0">
            <button type="button" onClick={() => go(-1)} aria-label="Previous announcement"
              className="hidden sm:flex w-6 h-6 rounded-full items-center justify-center text-white/80 hover:bg-white/15 hover:text-white">
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="text-[10.5px] font-semibold text-white/85 tabular-nums px-0.5">{pos + 1}/{count}</span>
            <button type="button" onClick={() => go(1)} aria-label="Next announcement"
              className="w-6 h-6 rounded-full flex items-center justify-center text-white/80 hover:bg-white/15 hover:text-white">
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <button type="button" onClick={() => setOpen(v => !v)} aria-label={open ? 'Hide full message' : 'Show full message'} aria-expanded={open}
          className="hidden sm:flex w-6 h-6 shrink-0 rounded-full items-center justify-center text-white/80 hover:bg-white/15 hover:text-white">
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <button type="button" onClick={dismiss} aria-label="Close announcement" title="Hide until next login"
          className="w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-white/80 hover:bg-white/15 hover:text-white">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {open && (
        <div className="relative px-3 pb-3 pt-2 text-[12.5px] leading-relaxed text-white/95 whitespace-pre-line break-words border-t border-white/20">
          {title && <p className="font-bold text-[#FEF08A]">{title}</p>}
          <p className={title ? 'mt-0.5' : ''}>{body}</p>
        </div>
      )}
    </section>
  );
}
