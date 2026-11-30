import { useLayoutEffect, useRef, useState, type ReactNode, type MouseEvent } from 'react';

/* A row-action menu (fixed, rendered in a portal) placed next to the button that opened it.
   It opens below the button when it fits; otherwise above it when there is more room there (rows near the
   bottom of the screen, the 3rd/4th card on a phone). If neither side fits, it takes the bigger side and
   scrolls inside. It is measured before it shows, so it never flashes in the wrong place.

   anchorTop / anchorBottom: the button's getBoundingClientRect().top / .bottom
   left: preferred left edge (kept inside the screen) */
export function AnchoredMenu({ anchorTop, anchorBottom, left, width = 176, gap = 4, className = '', onMouseDown, children }: {
  anchorTop: number; anchorBottom: number; left: number; width?: number; gap?: number;
  className?: string; onMouseDown?: (e: MouseEvent<HTMLDivElement>) => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; maxHeight: number } | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const el = ref.current;
      if (!el) return;
      const margin = 8;
      const vh = window.innerHeight;
      const height = el.scrollHeight;
      const below = vh - (anchorBottom + gap) - margin;
      const above = anchorTop - gap - margin;
      if (height <= below || below >= above) {
        setPos({ top: anchorBottom + gap, maxHeight: Math.max(below, 120) });
      } else {
        const shown = Math.min(height, above);
        setPos({ top: Math.max(margin, anchorTop - gap - shown), maxHeight: above });
      }
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchorTop, anchorBottom, gap]);

  return (
    <div
      ref={ref}
      className={`fixed overflow-y-auto overscroll-contain ${className}`}
      style={{
        top: pos?.top ?? anchorBottom + gap,
        left: Math.max(4, Math.min(left, window.innerWidth - width - 4)),
        maxHeight: pos?.maxHeight,
        visibility: pos ? 'visible' : 'hidden',
      }}
      onMouseDown={onMouseDown}
    >
      {children}
    </div>
  );
}
