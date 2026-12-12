import { useReducedMotion } from 'framer-motion';
import { Plus } from 'lucide-react';

/* Support tickets empty state: a code-drawn scene (no Lottie, no network).
   A paper plane flies a dashed loop and glides into the inbox tray; the tray dips and an all-clear check pops.
   One 5s loop; prefers-reduced-motion shows a still frame. */


export function SupportEmptyState({ title = 'No tickets found', subtitle, onCreate, filtered = false }: {
  title?: string;
  subtitle?: string;
  /** show a "Raise a ticket" button */
  onCreate?: () => void;
  /** a search / filter is active: hint at clearing it instead */
  filtered?: boolean;
}) {
  const reduced = !!useReducedMotion();

  return (
    <div className="flex flex-col items-center justify-center text-center py-8 px-4 select-none">
      <InboxScene reduced={reduced} />

      <p className="mt-2 text-[15px] font-semibold text-[#0F172A]">{filtered ? 'No tickets match' : title}</p>
      <p className="mt-1 max-w-[300px] text-[12.5px] leading-relaxed text-[#64748B]">
        {subtitle ?? (filtered ? 'Try a different status, date range or search.' : "Nothing here yet. Need help with a shipment? Raise a ticket and our team will pick it up.")}
      </p>
      {onCreate && !filtered && (
        <button type="button" onClick={onCreate}
          className="mt-4 h-9 pl-3 pr-4 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-[0_6px_14px_-8px_rgba(0,168,107,0.8)] active:scale-[0.97] transition-all">
          <span className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center"><Plus className="w-3.5 h-3.5" strokeWidth={2.75} /></span>
          Raise a ticket
        </button>
      )}
    </div>
  );
}

/* ── inbox scene: a paper plane flies a dashed loop and lands in the inbox tray ──────────────────────────
   One SMIL clock for every part (plane path, trail, tray dip, check pop), so they never drift apart. */

const FLIGHT = 'M196 142 C 168 112, 78 122, 82 64 C 86 22, 150 28, 190 54 C 230 80, 268 28, 292 48 C 310 64, 286 98, 238 112 C 218 118, 204 128, 196 142';
const DUR = '5s';

function InboxScene({ reduced }: { reduced: boolean }) {
  return (
    <div className="w-[260px] max-w-full">
      <svg viewBox="40 0 300 210" className="h-auto w-full" role="img" xmlns="http://www.w3.org/2000/svg"
        aria-label="A paper plane flies into an empty inbox: no support tickets.">
        <defs>
          <linearGradient id="qpse-tray" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#F4FBF7" /><stop offset="1" stopColor="#E2F3E9" />
          </linearGradient>
          <linearGradient id="qpse-plane" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#16C784" /><stop offset="1" stopColor="#00A86B" />
          </linearGradient>
          <linearGradient id="qpse-trail" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#9BCDB6" stopOpacity="0.9" /><stop offset="1" stopColor="#9BCDB6" stopOpacity="0.55" />
          </linearGradient>
        </defs>

        {/* soft backdrop + floor */}
        <circle cx="190" cy="98" r="84" fill="#F6FBF8" />
        <ellipse cx="190" cy="190" rx="66" ry="6" fill="#0F172A" opacity="0.06" />

        {/* flight trail: dashes flow in the direction of travel */}
        <path d={FLIGHT} fill="none" stroke="url(#qpse-trail)" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="5 6">
          {!reduced && <animate attributeName="stroke-dashoffset" from="0" to="-22" dur="1.1s" repeatCount="indefinite" />}
        </path>

        {/* tray: back rim + well (the plane disappears behind the front) */}
        <g>
          {!reduced && <animateTransform attributeName="transform" type="translate" dur={DUR} repeatCount="indefinite"
            values="0 0;0 0;0 3;0 -1;0 0;0 0" keyTimes="0;0.8;0.84;0.89;0.94;1" />}
          <path d="M150 122 L230 122 L242 150 L138 150 Z" fill="#EAF6EF" stroke="#BFE3CF" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M158 128 L222 128 L231 148 L149 148 Z" fill="#D5EEDF" />
        </g>

        {/* paper plane */}
        <g opacity={reduced ? 1 : undefined} transform={reduced ? 'translate(236 112) rotate(150)' : undefined}>
          {!reduced && (
            <>
              <animateMotion dur={DUR} repeatCount="indefinite" rotate="auto" path={FLIGHT}
                keyPoints="0;1;1" keyTimes="0;0.82;1" calcMode="spline" keySplines="0.42 0 0.3 1;0 0 1 1" />
              <animate attributeName="opacity" dur={DUR} repeatCount="indefinite" values="0;1;1;0;0" keyTimes="0;0.06;0.78;0.83;1" />
            </>
          )}
          <g transform="scale(1.15)">
            <path d="M-13 -9 L15 0 L-13 9 L-7 0 Z" fill="url(#qpse-plane)" />
            <path d="M-7 0 L15 0 L-13 9 Z" fill="#047857" opacity="0.55" />
            <path d="M-7 0 L15 0" stroke="#FFFFFF" strokeWidth="0.8" opacity="0.6" />
          </g>
        </g>

        {/* tray front */}
        <g>
          {!reduced && <animateTransform attributeName="transform" type="translate" dur={DUR} repeatCount="indefinite"
            values="0 0;0 0;0 3;0 -1;0 0;0 0" keyTimes="0;0.8;0.84;0.89;0.94;1" />}
          <path d="M138 150 H176 L180 156 H200 L204 150 H242 V180 Q242 186 236 186 H144 Q138 186 138 180 Z"
            fill="url(#qpse-tray)" stroke="#BFE3CF" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M150 172 H230" stroke="#CFE9DB" strokeWidth="1.6" strokeLinecap="round" />
        </g>

        {/* all-clear check pops above the tray on landing */}
        {!reduced && (
          <g transform="translate(190 102)">
            <g opacity="0">
              <animate attributeName="opacity" dur={DUR} repeatCount="indefinite" values="0;0;1;1;0;0" keyTimes="0;0.84;0.88;0.95;0.99;1" />
              <animateTransform attributeName="transform" type="scale" dur={DUR} repeatCount="indefinite"
                values="0.4;0.4;1.15;1;1;0.9" keyTimes="0;0.84;0.88;0.91;0.97;1" />
              <circle r="11" fill="url(#qpse-plane)" />
              <path d="M-4.5 0.5 L-1.2 3.6 L4.8 -3" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
