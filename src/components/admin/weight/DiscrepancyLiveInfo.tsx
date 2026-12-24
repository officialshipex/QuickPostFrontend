// Admin weight-discrepancy list: the shipment's CURRENT status and the seller's wallet (balance + amount on hold).
// Both come from GET /dispreancy/getAllDiscrepancy (admin requests only), read fresh on every list load.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Wallet } from 'lucide-react';

const inr = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function statusTone(s: string) {
  const v = s.toLowerCase();
  if (v.includes('rto') || v.includes('lost') || v.includes('damage')) return 'bg-red-50 text-red-700 border-red-200';
  if (v === 'delivered') return 'bg-green-50 text-green-700 border-green-200';
  if (v.includes('cancel')) return 'bg-slate-100 text-slate-600 border-slate-200';
  if (v.includes('ndr') || v.includes('undelivered') || v.includes('action')) return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-blue-50 text-blue-700 border-blue-200'; // booked / in transit / out for delivery ...
}

/** Current shipment status (Order.status), e.g. "In-transit", "Action_Requested" -> "Action Requested". */
export function ShipmentStatusBadge({ status, className = '' }: { status?: string; className?: string }) {
  if (!status) return null;
  const label = status.replace(/_/g, ' ');
  return (
    <span title="Current shipment status" className={`inline-block max-w-full truncate align-middle px-1.5 py-[1px] rounded border text-[10px] font-semibold leading-4 ${statusTone(status)} ${className}`}>
      {label}
    </span>
  );
}

/** Wallet icon: hover (desktop) or tap (mobile) shows the seller's wallet balance and hold amount.
 *  cargoBalance: the seller's Cargo wallet (QuickPost), when they have one — Cargo weight charges are taken from it;
 *  the hold is one figure on the main wallet for B2C and Cargo disputes. */
export function SellerWalletHover({ balance, hold, cargoBalance }: { balance?: number; hold?: number; cargoBalance?: number }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<number | undefined>(undefined);
  const known = typeof balance === 'number' || typeof hold === 'number';

  // Keep the box fully on screen using its real size (narrow phones, rotation, zoom).
  const place = () => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const box = boxRef.current?.getBoundingClientRect();
    const W = Math.min(box?.width || 200, window.innerWidth - 16), H = box?.height || (typeof cargoBalance === 'number' ? 100 : 78), M = 8;
    const top = r.bottom + H + M > window.innerHeight ? Math.max(M, r.top - H - 6) : r.bottom + 6;
    const left = Math.min(Math.max(M, r.left + r.width / 2 - W / 2), window.innerWidth - W - M);
    setPos((p) => (p && p.top === top && p.left === left ? p : { top, left }));
  };
  const open = () => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const W = 200, H = 78, M = 8;
    // below the icon; above it when there is no room; always inside the screen
    const top = r.bottom + H + M > window.innerHeight ? Math.max(M, r.top - H - 6) : r.bottom + 6;
    const left = Math.min(Math.max(M, r.left + r.width / 2 - W / 2), window.innerWidth - W - M);
    setPos({ top, left });
  };
  const close = () => setPos(null);

  useEffect(() => {
    if (!pos) return;
    const onDoc = (e: Event) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || boxRef.current?.contains(t)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('touchstart', onDoc);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', place);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('touchstart', onDoc);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', place);
      document.removeEventListener('keydown', onKey);
    };
  }, [pos]); // eslint-disable-line react-hooks/exhaustive-deps

  const isOpen = !!pos;
  useLayoutEffect(() => { if (isOpen) place(); }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!known) return null;
  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label="Wallet balance and hold amount"
        onMouseEnter={() => { window.clearTimeout(hoverTimer.current); open(); }}
        onMouseLeave={() => { hoverTimer.current = window.setTimeout(close, 120); }}
        onClick={(e) => { e.stopPropagation(); if (pos) close(); else open(); }}
        className="inline-flex items-center justify-center w-5 h-5 rounded-md text-[#00A86B] hover:bg-[#F0FDF4] shrink-0 align-middle"
      >
        <Wallet className="w-3.5 h-3.5" />
      </button>
      {pos && createPortal(
        <div
          ref={boxRef}
          onMouseEnter={() => window.clearTimeout(hoverTimer.current)}
          onMouseLeave={close}
          style={{ position: 'fixed', top: pos.top, left: pos.left, width: 200, maxWidth: 'calc(100vw - 16px)' }}
          className="z-[1000] bg-white border border-[#E2E8F0] rounded-xl shadow-xl px-3 py-2 text-[12px]"
        >
          <div className="flex justify-between gap-2 py-0.5">
            <span className="text-[#64748B]">{typeof cargoBalance === 'number' ? 'B2C wallet' : 'Wallet balance'}</span>
            <span className={`font-semibold tabular-nums ${(balance ?? 0) < 0 ? 'text-red-600' : 'text-[#0F172A]'}`}>{typeof balance === 'number' ? inr(balance) : '—'}</span>
          </div>
          {typeof cargoBalance === 'number' && (
            <div className="flex justify-between gap-2 py-0.5">
              <span className="text-[#64748B]">Cargo wallet</span>
              <span className={`font-semibold tabular-nums ${cargoBalance < 0 ? 'text-red-600' : 'text-[#0F172A]'}`}>{inr(cargoBalance)}</span>
            </div>
          )}
          <div className="flex justify-between gap-2 py-0.5">
            <span className="text-[#64748B]">Hold amount</span>
            <span className="font-semibold tabular-nums text-amber-700">{typeof hold === 'number' ? inr(hold) : '—'}</span>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
