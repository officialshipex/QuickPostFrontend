import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  UserSearch, X, Loader2, Phone, Mail, Copy, ExternalLink, ShieldCheck, ShieldAlert, Wallet, Package, Building2, User as UserIcon,
} from 'lucide-react';
import { apiClient } from '../../../services/apiClient';
import { useAdminTab } from '../../../context/AdminUserContext';
import { getRoleFromToken, getToken, isEmployeeToken } from '../../../utils/session';
import { copyToClipboard } from '../../../utils/clipboard';
import { money2 } from '../../../utils/money';

/* Staff "Find seller" (navbar). When someone from the team is on a call with a seller, they type the User ID,
   email or mobile number, pick the seller from the suggestions and see the basics in a popup: contact, KYC,
   wallet balance and orders. Backend: /seller-lookup (admins and admin-panel employees only; PAN / Aadhaar /
   bank shown masked; every popup opened is recorded). */

type Hit = { _id: string; userId?: number; fullname?: string; email?: string; phoneNumber?: string; company?: string; isBlocked?: boolean; kycDone?: boolean };
type Counts = { total: number; new: number; readyToShip: number; inTransit: number; delivered: number; ndr: number; rto: number; cancelled: number; lost: number };
type WalletInfo = { balance: number; hold: number; creditLimit: number } | null;
type Summary = {
  _id: string; userId?: number; name?: string; email?: string; phone?: string; company: string; brandName: string; website: string;
  joinedAt: string | null; lastLogin: string | null; blocked: boolean; emailVerified: boolean; phoneVerified: boolean; plan: string;
  kam: { name?: string; email?: string; phone?: string } | null; salesPerson: { name?: string; email?: string } | null;
  kyc: { done: boolean; type: string; method: string; manualReview: { status: string; submittedAt: string } | null; pan: string; aadhaar: string; bank: string; gstin: string; gstName: string };
  wallets: { b2c: WalletInfo; cargo: WalletInfo };
  orders: { b2c: Counts; cargo: Counts };
  lastOrder: { orderId: number | string; at: string; status: string } | null;
};

const fmtDate = (d?: string | null, withTime = false) =>
  d ? new Date(d).toLocaleString('en-IN', withTime
    ? { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

/** Only admin-panel EMPLOYEES see it (the team that calls sellers), sales people included. Not the admin, not
    sellers, not a seller's own employees (their token role is 'user': parentType 'user').
    Everyone finds any seller. A sales-only person has no "Open full profile" (the admin profile page is outside
    the Sales panel they are locked to). */
function useLookupAccess() {
  const { isEmployee, isSalesEmployee, salesHasAdminAccess } = useAdminTab();
  const token = getToken();
  if (!token || !isEmployee || !isEmployeeToken(token)) return null;
  if (getRoleFromToken(token) !== 'admin') return null; // a seller's employee
  return { salesOnly: isSalesEmployee && !salesHasAdminAccess };
}

export function SellerLookupButton({ compact = false }: { compact?: boolean }) {
  const access = useLookupAccess();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  if (!access) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Find seller (User ID, email or mobile)"
        className={`${compact ? 'w-8 h-8' : 'w-9 h-9'} shrink-0 rounded-full flex items-center justify-center text-[#64748B] hover:text-[#00A86B] hover:bg-[#F0FDF4] transition-colors`}
      >
        <UserSearch className={compact ? 'w-[18px] h-[18px]' : 'w-5 h-5'} />
      </button>
      {open && <SellerSearchPanel onClose={() => setOpen(false)} onPick={(id) => { setOpen(false); setSelected(id); }} />}
      {selected && <SellerSummaryModal id={selected} canOpenProfile={!access.salesOnly} onClose={() => setSelected(null)} />}
    </>
  );
}

function SellerSearchPanel({ onClose, onPick }: { onClose: () => void; onPick: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  // Searches only when Search is clicked (or Enter pressed) — no suggestions while typing — and the backend returns
  // EXACT matches only (User ID, mobile, email or full name). The answer is stored with the text it was for: once the
  // text is changed the old answer is hidden until Search is pressed again.
  const [searched, setSearched] = useState('');
  const [result, setResult] = useState<{ term: string; hits: Hit[]; error: string }>({ term: '', hits: [], error: '' });
  const term = q.trim();
  const ready = term.length >= 2;
  const current = !!searched && searched === term && result.term === term;
  const hits = current ? result.hits : [];
  const error = current ? result.error : '';
  const loading = !!searched && searched === term && result.term !== term;

  const runSearch = async () => {
    const t = q.trim();
    if (t.length < 2 || (t === searched && result.term === t)) return;
    setSearched(t);
    try {
      const res = await apiClient.get('/seller-lookup/search', { params: { q: t } });
      setResult({ term: t, hits: res.data?.users || [], error: '' }); setActive(0);
    } catch (e: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      setResult({ term: t, hits: [], error: e?.response?.data?.message || 'Could not search right now.' });
    }
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, hits.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (current && hits[active]) onPick(hits[active]._id);
      else runSearch();
    }
  };

  return createPortal(
    <>
      <div className="fixed inset-0 z-[600] bg-black/20" onClick={onClose} />
      <div className="fixed z-[601] top-3 inset-x-2 md:inset-x-auto md:right-6 md:top-16 md:w-[420px] bg-white rounded-2xl shadow-2xl border border-[#E2E8F0] overflow-hidden" onKeyDown={onKey}>
        <div className="flex items-center gap-2 px-3 py-2.5 border-b border-[#F1F5F9]">
          <UserSearch className="w-4 h-4 text-[#94A3B8] shrink-0" />
          <input
            ref={inputRef}
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="User ID, email, mobile or full name"
            className="flex-1 min-w-0 text-[14px] text-[#0F172A] placeholder:text-[#94A3B8] outline-none bg-transparent py-1"
          />
          <button onClick={runSearch} disabled={!ready || loading}
            className="h-7 px-3 rounded-lg bg-[#00A86B] text-white text-[12px] font-semibold flex items-center gap-1 shrink-0 disabled:opacity-50">
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}Search
          </button>
          <button onClick={onClose} className="w-7 h-7 rounded-lg flex items-center justify-center text-[#94A3B8] hover:bg-[#F8FAFC] shrink-0"><X className="w-4 h-4" /></button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          {!current && !loading && <p className="px-4 py-5 text-[12.5px] text-[#94A3B8] text-center">Type the full User ID (e.g. 59855), email, mobile number or seller name, then press Search.</p>}
          {error && <p className="px-4 py-4 text-[12.5px] text-red-600">{error}</p>}
          {current && !error && hits.length === 0 && <p className="px-4 py-5 text-[12.5px] text-[#94A3B8] text-center">No seller with exactly this User ID, email, mobile or name.</p>}
          {hits.map((h, i) => (
            <button key={h._id} onClick={() => onPick(h._id)} onMouseEnter={() => setActive(i)}
              className={`w-full text-left px-4 py-2.5 flex items-start gap-3 border-b border-[#F8FAFC] last:border-0 ${i === active ? 'bg-[#F0FDF4]' : ''}`}>
              <div className="w-8 h-8 rounded-full bg-[#ECFDF5] text-[#047857] flex items-center justify-center text-[12px] font-bold shrink-0">
                {(h.fullname || '?').trim().slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[13px] font-semibold text-[#0F172A] truncate max-w-[200px]">{h.fullname || '—'}</span>
                  {h.userId != null && <span className="text-[11px] font-mono text-[#64748B]">#{h.userId}</span>}
                  {h.isBlocked && <span className="px-1.5 rounded-full bg-red-50 text-red-600 text-[10px] font-semibold">Blocked</span>}
                  {!h.kycDone && <span className="px-1.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-semibold">KYC pending</span>}
                </div>
                <div className="text-[11.5px] text-[#64748B] truncate">{[h.email, h.phoneNumber].filter(Boolean).join(' · ')}</div>
                {h.company && <div className="text-[11px] text-[#94A3B8] truncate">{h.company}</div>}
              </div>
            </button>
          ))}
        </div>
      </div>
    </>,
    document.body,
  );
}

function Row({ label, value, copy }: { label: string; value?: React.ReactNode; copy?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <span className="text-[11.5px] text-[#94A3B8] shrink-0">{label}</span>
      <span className="text-[12.5px] text-[#0F172A] text-right min-w-0 break-words flex items-center gap-1.5 justify-end">
        {value || value === 0 ? value : '—'}
        {copy && (
          <button onClick={() => copyToClipboard(copy)} title="Copy" className="text-[#CBD5E1] hover:text-[#00A86B] shrink-0"><Copy className="w-3 h-3" /></button>
        )}
      </span>
    </div>
  );
}

function Section({ icon: Icon, title, children }: { icon: typeof UserIcon; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-[#E2E8F0] p-3">
      <div className="flex items-center gap-1.5 mb-1">
        <Icon className="w-3.5 h-3.5 text-[#00A86B]" />
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">{title}</span>
      </div>
      {children}
    </div>
  );
}

function OrderGrid({ c }: { c: Counts }) {
  const cells: [string, number, string][] = [
    ['Total', c.total, 'text-[#0F172A]'], ['New', c.new, 'text-[#64748B]'], ['Ready to ship', c.readyToShip, 'text-blue-600'],
    ['In transit', c.inTransit, 'text-indigo-600'], ['Delivered', c.delivered, 'text-emerald-600'], ['NDR', c.ndr, 'text-amber-600'],
    ['RTO', c.rto, 'text-rose-600'], ['Cancelled', c.cancelled, 'text-[#94A3B8]'], ['Lost', c.lost, 'text-red-700'],
  ];
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {cells.map(([label, n, cls]) => (
        <div key={label} className="rounded-lg bg-[#F8FAFC] px-2 py-1.5 text-center">
          <div className={`text-[14px] font-bold ${cls}`}>{n.toLocaleString('en-IN')}</div>
          <div className="text-[10px] text-[#94A3B8]">{label}</div>
        </div>
      ))}
    </div>
  );
}

export function SellerSummaryModal({ id, onClose, canOpenProfile = true }: { id: string; onClose: () => void; canOpenProfile?: boolean }) {
  const navigate = useNavigate();
  const [s, setS] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  // the header re-renders on a timer and passes a new inline onClose each time: keep it in a ref so the details
  // are fetched once per seller, not on every re-render
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    let alive = true;
    apiClient.get(`/seller-lookup/${id}/summary`)
      .then(res => { if (alive) setS(res.data?.summary || null); })
      .catch((e) => { if (alive) setError(e?.response?.data?.message || 'Could not load this seller.'); });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => { alive = false; window.removeEventListener('keydown', onKey); };
  }, [id]);

  const wallet = (w: WalletInfo, label: string) => w && (
    <div className="rounded-lg bg-[#F8FAFC] px-3 py-2 flex-1 min-w-[140px]">
      <div className="text-[10.5px] text-[#94A3B8] uppercase font-semibold">{label}</div>
      <div className={`text-[16px] font-bold ${w.balance < 0 ? 'text-rose-600' : 'text-[#0F172A]'}`}>₹{money2(w.balance)}</div>
      <div className="text-[10.5px] text-[#64748B]">Hold ₹{money2(w.hold)}{w.creditLimit ? ` · Credit ₹${money2(w.creditLimit)}` : ''}</div>
    </div>
  );

  return createPortal(
    <div className="fixed inset-0 z-[700] flex items-end md:items-center justify-center md:p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white w-full md:max-w-2xl rounded-t-2xl md:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E2E8F0] shrink-0">
          {s ? (
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-[16px] font-bold text-[#0F172A] truncate">{s.name || '—'}</h3>
                {s.userId != null && <span className="text-[12px] font-mono text-[#64748B]">#{s.userId}</span>}
                {s.blocked && <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-600 text-[10.5px] font-semibold">Blocked</span>}
                {s.kyc.done
                  ? <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10.5px] font-semibold flex items-center gap-1"><ShieldCheck className="w-3 h-3" />KYC done</span>
                  : <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10.5px] font-semibold flex items-center gap-1"><ShieldAlert className="w-3 h-3" />KYC pending</span>}
              </div>
              <div className="text-[12px] text-[#64748B] truncate">{[s.company, s.brandName && s.brandName !== s.company ? s.brandName : ''].filter(Boolean).join(' · ') || '—'}</div>
            </div>
          ) : <h3 className="text-[15px] font-semibold text-[#0F172A]">Seller details</h3>}
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center text-[#94A3B8] hover:bg-[#F8FAFC] shrink-0"><X className="w-4 h-4" /></button>
        </div>

        <div className="px-5 py-4 overflow-y-auto min-h-0">
          {!s && !error && <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 text-[#00A86B] animate-spin" /></div>}
          {error && <p className="py-6 text-center text-[13px] text-red-600">{error}</p>}
          {s && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Section icon={UserIcon} title="Contact & account">
                <Row label="Mobile" copy={s.phone} value={s.phone ? (
                  <a href={`tel:${s.phone}`} className="text-[#00A86B] font-semibold flex items-center gap-1"><Phone className="w-3 h-3" />{s.phone}</a>) : ''} />
                <Row label="Email" copy={s.email} value={s.email ? (
                  <a href={`mailto:${s.email}`} className="text-[#0F172A] flex items-center gap-1 break-all"><Mail className="w-3 h-3 shrink-0" />{s.email}</a>) : ''} />
                <Row label="Joined" value={fmtDate(s.joinedAt)} />
                <Row label="Last login" value={fmtDate(s.lastLogin, true)} />
                <Row label="Rate plan" value={s.plan} />
                <Row label="KAM" value={s.kam ? [s.kam.name, s.kam.phone].filter(Boolean).join(' · ') : ''} />
                <Row label="Sales person" value={s.salesPerson?.name || ''} />
              </Section>

              <Section icon={ShieldCheck} title="KYC">
                <Row label="Status" value={s.kyc.done ? 'Done' : s.kyc.manualReview?.status === 'pending' ? 'Manual KYC under review' : s.kyc.manualReview?.status === 'rejected' ? 'Manual KYC rejected' : 'Not done'} />
                <Row label="Type" value={[s.kyc.type, s.kyc.method].filter(Boolean).join(' · ')} />
                <Row label="PAN" value={s.kyc.pan} />
                <Row label="Aadhaar" value={s.kyc.aadhaar} />
                <Row label="Bank" value={s.kyc.bank} />
                <Row label="GSTIN" value={s.kyc.gstin ? `${s.kyc.gstin}${s.kyc.gstName ? ` · ${s.kyc.gstName}` : ''}` : ''} copy={s.kyc.gstin || undefined} />
              </Section>

              <div className="md:col-span-2">
                <Section icon={Wallet} title="Wallet">
                  <div className="flex gap-2 flex-wrap">
                    {wallet(s.wallets.b2c, 'B2C wallet') || <span className="text-[12px] text-[#94A3B8]">No wallet</span>}
                    {wallet(s.wallets.cargo, 'Cargo wallet')}
                  </div>
                </Section>
              </div>

              <div className="md:col-span-2">
                <Section icon={Package} title={`Orders (B2C)${s.lastOrder ? ` · last order #${s.lastOrder.orderId} on ${fmtDate(s.lastOrder.at)}` : ''}`}>
                  <OrderGrid c={s.orders.b2c} />
                </Section>
              </div>
              {s.orders.cargo.total > 0 && (
                <div className="md:col-span-2">
                  <Section icon={Building2} title="Orders (Cargo)"><OrderGrid c={s.orders.cargo} /></Section>
                </div>
              )}
            </div>
          )}
        </div>

        {s && canOpenProfile && (
          <div className="px-5 py-3 border-t border-[#E2E8F0] flex justify-end shrink-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:pb-3">
            <button
              onClick={() => { onClose(); navigate('/admin/profile', { state: { user: { id: s._id, userId: s.userId, name: s.name, email: s.email, phone: s.phone, company: s.company } } }); }}
              className="h-9 px-4 rounded-lg border border-[#00A86B] text-[#00A86B] text-[12.5px] font-semibold hover:bg-[#F0FDF4] flex items-center gap-1.5">
              <ExternalLink className="w-3.5 h-3.5" /> Open full profile
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
