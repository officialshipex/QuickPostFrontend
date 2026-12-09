import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { apiClient } from '../../../services/apiClient';
import { money2 } from '../../../utils/money';

/* Seller panel: a banner while the seller's wallet has unpaid dues (backend GET /wallet-recovery/my-dues, the same
   figures the Wallet Recovery queue uses): how much is due, how much pending COD will cover, how much to recharge.
   Read again every 5 minutes and when the tab is focused, so it goes away soon after a recharge. */

type Dues = { due: boolean; outstanding: number; pendingCod: number; recoverable: number; held?: string[] };

const REFRESH_MS = 5 * 60 * 1000;

export function SellerDuesBanner() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [dues, setDues] = useState<Dues | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => {
      apiClient.get('/wallet-recovery/my-dues')
        .then(({ data }) => { if (alive) setDues(data?.data || null); })
        .catch(() => { /* the banner is a hint: never an error on the page */ });
    };
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => { alive = false; window.clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, []);

  // re-check when the seller comes back from the Wallet page (a recharge just happened there)
  useEffect(() => {
    if (!pathname.startsWith('/user/wallet')) return;
    const t = window.setTimeout(() => {
      apiClient.get('/wallet-recovery/my-dues').then(({ data }) => setDues(data?.data || null)).catch(() => {});
    }, 4000);
    return () => window.clearTimeout(t);
  }, [pathname]);

  if (!dues?.due) return null;
  return (
    <div className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
      <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0" />
      <div className="flex-1 text-[12.5px] text-[#7F1D1D] leading-snug">
        <span className="font-bold">Your wallet has unpaid dues of ₹{money2(dues.outstanding)}.</span>{' '}
        {dues.pendingCod > 0 && <>Your pending COD of ₹{money2(dues.pendingCod)} will be adjusted automatically. </>}
        Please recharge at least <span className="font-bold">₹{money2(dues.recoverable)}</span> — new shipments cannot be booked until the dues are cleared.
        {!!dues.held?.length && (
          <div className="mt-1">
            <span className="font-bold">{dues.held.length} shipment{dues.held.length === 1 ? ' is' : 's are'} on hold</span> with the courier until then
            {' '}(AWB {dues.held.slice(0, 5).join(', ')}{dues.held.length > 5 ? ` +${dues.held.length - 5} more` : ''}).
          </div>
        )}
      </div>
      {!pathname.startsWith('/user/wallet') && (
        <button type="button" onClick={() => navigate('/user/wallet')}
          className="h-9 px-4 rounded-lg bg-[#DC2626] text-white text-[12px] font-semibold whitespace-nowrap self-start sm:self-auto">
          Recharge wallet
        </button>
      )}
    </div>
  );
}
