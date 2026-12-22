import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, FileSignature, X } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { getToken } from '../../utils/session';
import { AGREEMENT_REQUIRED_EVENT, AGREEMENT_UPDATED_EVENT } from './agreementEvents';

/* Merchant Agreement reminder (QuickPost, seller pages only). Mounted once in App.tsx.

   A new version must be accepted within 7 days (backend agreement/agreementRules.js). Until then this popup reminds
   the seller once per browser session; after the deadline it says bookings are paused. It also opens whenever a
   booking is refused for it (403 AGREEMENT_REQUIRED, routed here by services/apiClient.ts instead of the generic
   "Access Restricted" popup). "Read & accept" opens the version on Settings › Agreement, where it is accepted. */

interface Pending {
  hasPending: boolean;
  agreement?: { _id: string; versionName: string; acceptBy?: string | null; bookingsPaused?: boolean };
  canAccept?: boolean;
  ownerNote?: string | null;
}

const AGREEMENT_PAGE = '/user/settings/agreement';
const fmt = (d?: string | null) => d
  ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })
  : '';

export function AgreementGate() {
  const location = useLocation();
  const navigate = useNavigate();
  const onSellerPage = location.pathname.startsWith('/user/') && !!getToken();
  const onAgreementPage = location.pathname.startsWith(AGREEMENT_PAGE);
  const [info, setInfo] = useState<Pending | null>(null);
  const [open, setOpen] = useState<'reminder' | 'paused' | null>(null);
  const [serverMessage, setServerMessage] = useState('');
  // the account it last checked (a different login in the same tab is checked again)
  const checkedFor = useRef<string | null>(null);

  const load = useCallback(() => apiClient.get('/agreement/user/pending')
    .then(res => {
      const data: Pending = res.data?.success ? res.data : { hasPending: false };
      setInfo(data);
      return data;
    })
    .catch(() => null), []);

  // Once per page load, on the first seller page: remind if a version with a deadline is still to accept
  useEffect(() => {
    const token = getToken();
    if (!onSellerPage || !token || checkedFor.current === token) return;
    checkedFor.current = token;
    load().then(data => {
      const ag = data?.hasPending ? data.agreement : undefined;
      if (!ag?.acceptBy) return; // no deadline: the bell / home banner are enough
      const key = `qp-agreement-reminded:${ag._id}:${ag.bookingsPaused ? 'paused' : 'grace'}`;
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, '1');
      } catch { /* private mode: show it */ }
      setOpen(ag.bookingsPaused ? 'paused' : 'reminder');
    });
  }, [onSellerPage, load]);

  // A booking refused for it → the "paused" popup; accepted → close and forget
  useEffect(() => {
    const onRequired = (e: Event) => {
      setServerMessage(String((e as CustomEvent).detail || ''));
      setOpen('paused');
      load();
    };
    const onUpdated = () => { setOpen(null); load(); };
    window.addEventListener(AGREEMENT_REQUIRED_EVENT, onRequired);
    window.addEventListener(AGREEMENT_UPDATED_EVENT, onUpdated);
    return () => {
      window.removeEventListener(AGREEMENT_REQUIRED_EVENT, onRequired);
      window.removeEventListener(AGREEMENT_UPDATED_EVENT, onUpdated);
    };
  }, [load]);

  const close = useCallback(() => { setOpen(null); setServerMessage(''); }, []);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  // the agreement page shows its own notice; nothing outside seller pages
  if (!open || !onSellerPage || onAgreementPage) return null;
  const ag = info?.agreement;
  const paused = open === 'paused';
  const version = ag?.versionName ? ` ${ag.versionName}` : '';

  const readAndAccept = () => {
    close();
    navigate(ag?._id ? `${AGREEMENT_PAGE}?read=${encodeURIComponent(ag._id)}` : AGREEMENT_PAGE);
  };

  return (
    // above every page modal / menu (Ship Now and bulk-ship popups sit at z 200–300, menus up to 9999)
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#0F172A]/40 backdrop-blur-sm" onClick={close} />
      <div role="dialog" aria-modal="true" aria-labelledby="agreement-gate-title"
        className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl p-6">
        <button onClick={close} aria-label="Close" className="absolute right-3 top-3 w-8 h-8 rounded-full flex items-center justify-center text-[#94A3B8] hover:bg-[#F1F5F9]">
          <X className="w-4 h-4" />
        </button>
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 ${paused ? 'bg-red-50' : 'bg-[#F0FDF4]'}`}>
          {paused ? <AlertTriangle className="w-6 h-6 text-red-600" /> : <FileSignature className="w-6 h-6 text-[#00A86B]" />}
        </div>
        <h2 id="agreement-gate-title" className="text-[16px] font-bold text-[#0F172A] pr-6">
          {paused ? 'Bookings are paused' : `New Merchant Agreement${version}`}
        </h2>
        <p className="text-[13px] text-[#475569] mt-1.5 leading-relaxed">
          {paused
            ? serverMessage || `Please accept the QuickPost Merchant Agreement${version} to book shipments again.`
            : `We have updated the QuickPost Merchant Agreement. Please read and accept it${ag?.acceptBy ? ` by ${fmt(ag.acceptBy)}` : ''}. After that, new bookings pause until it is accepted.`}
        </p>
        <p className="text-[12px] text-[#64748B] mt-2">
          Tracking, NDR, labels of booked shipments, wallet, COD and support keep working{paused ? '' : ' either way'}.
        </p>
        {info?.canAccept === false && info.ownerNote && (
          <p className="mt-3 rounded-xl bg-amber-50 text-amber-800 text-[12px] font-semibold px-3 py-2">{info.ownerNote}</p>
        )}
        <div className="mt-5 flex gap-2 justify-end">
          <button onClick={close} className="h-10 px-4 rounded-full border border-[#E2E8F0] text-[12.5px] font-semibold text-[#475569] hover:bg-[#F8FAFC]">
            {paused ? 'Close' : 'Remind me later'}
          </button>
          <button onClick={readAndAccept} className="h-10 px-5 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[12.5px] font-bold">
            {info?.canAccept === false ? 'View agreement' : 'Read & accept'}
          </button>
        </div>
      </div>
    </div>
  );
}
