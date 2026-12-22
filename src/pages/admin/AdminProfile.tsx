import { appAlert, appConfirm } from '../../components/ui/AppDialog';
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiClient } from '../../services/apiClient';
import { Toast } from '../../components/ui/Toast';
import { useToast } from '../../hooks/useToast';
import { refreshNotifications } from '../../context/NotificationListContext';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { useAdminTab } from '../../context/AdminUserContext';
import { AdminKYC } from './AdminKYC';
import { UserPlanDialog } from './ReferralProgramDialogs';
import { UpgradePlanDialog } from '../../components/ratePlans/UpgradePlanDialog';
import { SellerAutoPlanDialog } from '../../components/ratePlans/SellerAutoPlanDialog';
import { TwoFactorAdminCard, TwoFactorPanel } from '../../components/twoFactor/TwoFactorPanel';
import { WebhookHistoryPushCard } from '../../components/webhooks/WebhookHistoryPushCard';
import { copyToClipboard } from '../../utils/clipboard';
import { useShippingMode } from '../../context/shippingMode';
import { B2BRateCards } from '../../components/rates/B2BRateCards';
import {
  MapPin,
  CreditCard,
  IdCard,
  FileText,
  Settings,
  ShieldCheck,
  CheckCircle2,
  ExternalLink,
  ArrowLeft,
  Download,
  Camera,
  LayoutGrid,
  Landmark,
  Bell,
  Code2,
  Mail,
  Phone,
  Building2,
  Pencil,
  X,
  Upload,
  Trash2,
  ChevronDown,
  Eye,
  EyeOff,
  Copy,
  Check,
  Send,
} from 'lucide-react';
import { money2 } from "../../utils/money";

const fmtProfileDate = (iso: string | null | undefined) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const fmtProfileDateTime = (iso: string | null | undefined) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    + ', ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
};

const fmtProfileCurrency = (amount: number | null | undefined) => {
  if (amount == null) return '₹0.00';
  const abs = Math.abs(amount);
  const f = abs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (amount < 0 ? '-₹' : '₹') + f;
};

const TXT = {
  title: 'text-[14px] font-semibold',
  label: 'text-[12px] font-semibold',
  value: 'text-[12px] font-normal',
  meta: 'text-[10px] font-semibold',
};

function Field({ label, value, action }: { label: string; value: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 md:flex-col md:items-start md:gap-1 py-2.5 md:py-0 border-b border-[#F1F5F9] md:border-0 last:border-b-0">
      <span className={`${TXT.label} text-[#94A3B8] shrink-0`}>{label}</span>
      <div className="flex items-center gap-1.5 min-w-0">
        <span className={`${TXT.value} text-[#1E293B] text-right md:text-left break-words truncate md:whitespace-normal md:overflow-visible`}>{value}</span>
        {action}
      </div>
    </div>
  );
}

/** Mobile: masked value with an eye toggle; copy appears once revealed. Desktop: plain value. */
function RevealValue({ value, label }: { value?: string; label: string }) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!value || value === '—') return <>{value || '—'}</>;
  const v = String(value).replace(/\s/g, '');
  const masked = v.length <= 4 ? v : `•••• ${v.length > 8 ? '•••• ' : ''}${v.slice(-4)}`;
  const copy = async () => {
    if (await copyToClipboard(v)) { setCopied(true); setTimeout(() => setCopied(false), 1500); }
  };
  return (
    <>
      <span className="hidden md:inline">{value}</span>
      <span className="md:hidden inline-flex items-center gap-2">
        <span className="tabular-nums tracking-wide">{revealed ? value : masked}</span>
        <button type="button" onClick={() => setRevealed(r => !r)} aria-label={revealed ? `Hide ${label}` : `Show ${label}`} className="text-[#94A3B8] active:text-[#0F172A] shrink-0">
          {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
        </button>
        {revealed && (
          <button type="button" onClick={copy} aria-label={`Copy ${label}`} className="text-[#94A3B8] active:text-[#00A86B] shrink-0">
            {copied ? <Check className="w-3.5 h-3.5 text-[#00A86B]" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        )}
      </span>
    </>
  );
}

function SectionCard({ icon: Icon, title, children, action }: { icon: any; title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="w-full bg-white border border-[#E2E8F0] rounded-2xl md:rounded-[12px] px-4 py-[18px] md:p-5 shadow-sm md:shadow-none">
      <div className="flex items-center justify-between mb-3 md:mb-4 gap-2">
        <h3 className="text-[13px] md:text-[14px] font-semibold text-[#0F172A] flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-[#F0FDF4] md:bg-transparent flex items-center justify-center shrink-0">
            <Icon className="w-3.5 h-3.5 md:w-4 md:h-4 text-[#00A86B] md:text-[#64748B]" />
          </span>
          {title}
        </h3>
        {action}
      </div>
      {children}
    </div>
  );
}

// ─── Shared modal wrapper — bottom sheet on mobile, centered dialog on desktop ──
function ModalWrap({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);
  return (
    <div className="fixed inset-0 bg-black/50 flex items-end md:items-center justify-center z-50 md:p-4" onClick={onClose}>
      <div
        className="bg-white rounded-t-[20px] md:rounded-[12px] shadow-xl w-full md:max-w-md relative max-h-[88vh] md:max-h-[85vh] flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="md:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-9 h-1 rounded-full bg-[#E2E8F0]" />
        </div>
        {children}
      </div>
    </div>
  );
}

function ModalHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between px-5 py-3 md:py-4 border-b border-[#E2E8F0] shrink-0">
      <h3 className="text-[15px] md:text-[14px] font-semibold text-[#0F172A]">{title}</h3>
      <button onClick={onClose} className="w-8 h-8 rounded-lg border border-[#E2E8F0] md:border-0 flex items-center justify-center text-[#94A3B8] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors shrink-0">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

function ModalInput({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="flex flex-col gap-1">
      <label className={`${TXT.label} text-[#64748B]`}>{label}</label>
      <input
        {...props}
        className={`border border-[#E2E8F0] rounded-[8px] px-3 py-2 ${TXT.value} text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/40 focus:border-[#00A86B] transition-colors disabled:bg-[#F8FAFC] disabled:text-[#94A3B8] ${props.className || ''}`}
      />
    </div>
  );
}

function ModalTextarea({ label, ...props }: { label: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <div className="flex flex-col gap-1">
      <label className={`${TXT.label} text-[#64748B]`}>{label}</label>
      <textarea
        {...props}
        rows={3}
        className={`border border-[#E2E8F0] rounded-[8px] px-3 py-2 ${TXT.value} text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/40 focus:border-[#00A86B] transition-colors resize-none ${props.className || ''}`}
      />
    </div>
  );
}

function ModalActions({ onClose, onSave, saving, saveLabel = 'Save' }: {
  onClose: () => void; onSave?: () => void; saving?: boolean; saveLabel?: string;
}) {
  return (
    <div className="flex justify-end gap-2.5 md:gap-3 px-5 py-3.5 md:py-4 border-t border-[#E2E8F0] shrink-0 pb-[calc(0.875rem+env(safe-area-inset-bottom))] md:pb-4">
      <button onClick={onClose} className={`${TXT.label} text-[#64748B] px-4 h-10 md:h-auto md:py-2 rounded-[8px] border border-[#E2E8F0] hover:bg-[#F8FAFC] transition-colors`}>
        Cancel
      </button>
      {onSave && (
        <button onClick={onSave} disabled={saving} className={`${TXT.label} text-white px-4 h-10 md:h-auto md:py-2 flex-1 md:flex-none rounded-[8px] bg-[#00A86B] hover:bg-[#008F5C] transition-colors disabled:opacity-50 disabled:cursor-not-allowed`}>
          {saving ? 'Saving…' : saveLabel}
        </button>
      )}
    </div>
  );
}

// ─── Bank Edit Modal ─────────────────────────────────────────────────────────
function BankEditModal({ userId, onClose, onSuccess }: { userId: string; onClose: () => void; onSuccess: () => void }) {
  const [accountNumber, setAccountNumber] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [verified, setVerified] = useState<{ bankName: string; branchName: string; nameAtBank: string; city: string } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [loading, setLoading] = useState(true);
  const { toast: _t, showToast } = useToast();

  useEffect(() => {
    apiClient.get('/getKyc/getBankAccount', { params: { id: userId } })
      .then(res => {
        const d = res.data;
        setAccountNumber(d.accountNumber || '');
        setIfsc(d.ifsc || '');
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [userId]);

  const handleVerify = async () => {
    if (!accountNumber || !ifsc) { showToast('error', 'Enter account number and IFSC'); return; }
    setVerifying(true);
    try {
      const res = await apiClient.post('/merchant/verfication/bank-account', { accountNo: accountNumber, ifsc }, { params: { id: userId } });
      if (res.data.success) {
        const d = res.data.data;
        setVerified({ bankName: d.bank, branchName: d.branch, nameAtBank: d.nameAtBank, city: d.city });
        if (res.data.ifscNotFound) {
          // saved, but the IFSC is not in the IFSC list: the bank may refuse COD payments to it
          await appAlert(res.data.message, { title: 'Check the IFSC', tone: 'warning' });
          onSuccess(); onClose();
        } else {
          showToast('success', 'Bank account verified successfully!');
          setTimeout(() => { onSuccess(); onClose(); }, 1000);
        }
      } else {
        showToast('error', res.data.message || 'Verification failed');
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Error verifying bank account');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <ModalWrap onClose={onClose}>
      <Toast toast={_t} onClose={() => {}} />
      <ModalHeader title="Edit Bank Details" onClose={onClose} />
      <div className="px-5 py-4 flex flex-col gap-3 overflow-y-auto min-h-0">
        {loading ? (
          <p className={`${TXT.value} text-[#94A3B8]`}>Loading…</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <ModalInput label="Account Number" value={accountNumber} onChange={e => setAccountNumber(e.target.value)} placeholder="Enter account number" />
              <ModalInput label="IFSC Code" value={ifsc} onChange={e => setIfsc(e.target.value.toUpperCase())} placeholder="Enter IFSC" />
            </div>
            <button
              onClick={handleVerify}
              disabled={!accountNumber || !ifsc || verifying}
              className={`${TXT.label} text-white px-4 py-2 rounded-[8px] w-full bg-[#00A86B] hover:bg-[#008F5C] transition-colors disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {verifying ? 'Verifying…' : 'Verify & Save'}
            </button>
            {verified && (
              <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-[8px] p-3 grid grid-cols-2 gap-2">
                <Field label="Bank" value={verified.bankName} />
                <Field label="Branch" value={verified.branchName} />
                <Field label="Account Holder" value={verified.nameAtBank} />
                <Field label="City" value={verified.city} />
              </div>
            )}
          </>
        )}
      </div>
    </ModalWrap>
  );
}

// ─── Aadhaar Edit Modal ──────────────────────────────────────────────────────
function AadhaarEditModal({ userId, onClose, onSuccess }: { userId: string; onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState({ aadhaarNumber: '', name: '', address: '', city: '', state: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { toast: _t, showToast } = useToast();

  useEffect(() => {
    apiClient.get('/getKyc/getAadhaar', { params: { id: userId } })
      .then(res => {
        const d = res.data?.data;
        if (d) setForm({ aadhaarNumber: d.aadhaarNumber || '', name: d.name || '', address: d.address || '', city: d.city || '', state: d.state || '' });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [userId]);

  const handleSave = async () => {
    if (!form.aadhaarNumber || !form.name) { showToast('error', 'Aadhaar number and name are required'); return; }
    setSaving(true);
    try {
      const res = await apiClient.post('/merchant/verfication/updateAadhaar', form, { params: { id: userId } });
      if (res.data.success) {
        showToast('success', 'Aadhaar details updated successfully!');
        onSuccess();
        onClose();
      } else {
        showToast('error', res.data.message || 'Update failed');
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Error updating Aadhaar details');
    } finally {
      setSaving(false);
    }
  };

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm(f => ({ ...f, [k]: e.target.value }));

  return (
    <ModalWrap onClose={onClose}>
      <Toast toast={_t} onClose={() => {}} />
      <ModalHeader title="Update Aadhaar Details" onClose={onClose} />
      <div className="px-5 py-4 flex flex-col gap-3 overflow-y-auto min-h-0">
        {loading ? <p className={`${TXT.value} text-[#94A3B8]`}>Loading…</p> : (
          <>
            <ModalInput label="Aadhaar Number" value={form.aadhaarNumber} onChange={set('aadhaarNumber')} placeholder="12-digit Aadhaar number" maxLength={12} />
            <ModalInput label="Name" value={form.name} onChange={set('name')} placeholder="Name on Aadhaar" />
            <ModalTextarea label="Address" value={form.address} onChange={set('address')} placeholder="Full address" />
            <div className="grid grid-cols-2 gap-3">
              <ModalInput label="City" value={form.city} onChange={set('city')} placeholder="City" />
              <ModalInput label="State" value={form.state} onChange={set('state')} placeholder="State" />
            </div>
          </>
        )}
      </div>
      <ModalActions onClose={onClose} onSave={loading ? undefined : handleSave} saving={saving} />
    </ModalWrap>
  );
}

// ─── Seller details (PAN, GST, contact) ──────────────────────
// The admin's correction: the backend validates it, refuses a value that belongs to another account, and records it.
function SellerDetailsModal({ userId, title, section, note, fields, onClose, onSuccess }: {
  userId: string; title: string; section: 'pan' | 'gst' | 'contact'; note?: string;
  fields: { key: string; label: string; value: string; upper?: boolean; numeric?: boolean; maxLength?: number }[];
  onClose: () => void; onSuccess: () => void;
}) {
  const clean = (v: unknown) => (v === '—' || v === 'N/A' || v == null ? '' : String(v));
  const [form, setForm] = useState<Record<string, string>>(() => Object.fromEntries(fields.map(f => [f.key, clean(f.value)])));
  const [saving, setSaving] = useState(false);
  const { toast: _t, showToast } = useToast();
  const handleSave = async () => {
    setSaving(true);
    try {
      await apiClient.put(`/kyc-review/seller-details/${userId}`, { section, ...form });
      onSuccess();
      onClose();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Could not save these details. Please try again.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <ModalWrap onClose={onClose}>
      <Toast toast={_t} onClose={() => {}} />
      <ModalHeader title={title} onClose={onClose} />
      <div className="px-5 py-4 flex flex-col gap-3 overflow-y-auto min-h-0">
        {note && <p className={`${TXT.meta} text-[#64748B]`}>{note}</p>}
        {fields.map(f => (
          <ModalInput
            key={f.key}
            label={f.label}
            value={form[f.key]}
            maxLength={f.maxLength}
            inputMode={f.numeric ? 'numeric' : undefined}
            onChange={e => {
              const raw = e.target.value;
              setForm(p => ({ ...p, [f.key]: f.upper ? raw.toUpperCase() : f.numeric ? raw.replace(/\D/g, '') : raw }));
            }}
          />
        ))}
      </div>
      <ModalActions onClose={onClose} onSave={handleSave} saving={saving} saveLabel="Save" />
    </ModalWrap>
  );
}

// ─── GST: verify, then switch the billing address to the verified GST details ────────────
// A seller who did KYC as an individual (billing address) asks for their GST to be added. The admin verifies the
// GSTIN online (nothing is saved), compares the registered details with the address on file, then switches:
// the GST record is saved from the verified result and the billing address is removed (backend kycReview).
type VerifiedGst = {
  gstin: string; legalName: string; tradeName: string; status: string; taxPayerType: string;
  address: string; city: string; state: string; pincode: string;
};
function GstSwitchModal({ userId, current, onClose, onSuccess, onManual }: {
  userId: string;
  current: { gstin: string; address: string; city: string; state: string; pincode: string };
  onClose: () => void; onSuccess: () => void; onManual: () => void;
}) {
  const clean = (v: unknown) => (v === '—' || v === 'N/A' || v == null ? '' : String(v));
  const hasGst = !!clean(current.gstin);
  const currentAddress = [current.address, current.city, current.state, current.pincode].map(clean).filter(Boolean).join(', ');
  const [gstin, setGstin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [verified, setVerified] = useState<VerifiedGst | null>(null);
  const [canSwitch, setCanSwitch] = useState(false);
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const valid = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin);

  const verify = async () => {
    if (!valid || verifying) return;
    setVerifying(true); setError(''); setVerified(null); setToken('');
    try {
      const res = await apiClient.post(`/kyc-review/seller-gst/${userId}/verify`, { gstin });
      setVerified(res.data.data); setCanSwitch(!!res.data.canSwitch); setToken(res.data.token);
    } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      setError(err.response?.data?.message || 'Could not verify this GSTIN. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

  const doSwitch = async () => {
    if (!token || switching) return;
    setSwitching(true); setError('');
    try {
      await apiClient.post(`/kyc-review/seller-gst/${userId}/switch`, { token });
      onSuccess();
      onClose();
    } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      setError(err.response?.data?.message || 'Could not switch to GST details. Please try again.');
    } finally {
      setSwitching(false);
    }
  };

  const verifiedAddress = verified ? [verified.address, verified.city, verified.state, verified.pincode].filter(Boolean).join(', ') : '';
  return (
    <ModalWrap onClose={onClose}>
      <ModalHeader title="Update GST Details" onClose={onClose} />
      <div className="px-5 py-4 flex flex-col gap-3 overflow-y-auto min-h-0">
        <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5">
          <div className={`${TXT.meta} text-[#94A3B8] uppercase tracking-wider`}>{hasGst ? `Current GST address · ${clean(current.gstin)}` : 'Current billing address (no GST)'}</div>
          <div className={`${TXT.value} text-[#1E293B] mt-0.5`}>{currentAddress || '—'}</div>
        </div>

        <div className="flex items-end gap-2">
          <div className="flex-1">
            <ModalInput label="GSTIN" value={gstin} maxLength={15} placeholder="15-character GSTIN"
              onChange={e => { setGstin(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '')); setVerified(null); setToken(''); setError(''); }}
              onKeyDown={e => { if (e.key === 'Enter') verify(); }} />
          </div>
          <button onClick={verify} disabled={!valid || verifying}
            className={`${TXT.label} h-[34px] px-4 rounded-[8px] border border-[#00A86B] text-[#00A86B] hover:bg-[#ECFDF5] transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0`}>
            {verifying ? 'Verifying…' : 'Verify'}
          </button>
        </div>

        {verified && (
          <div className={`rounded-[8px] border px-3 py-2.5 ${canSwitch ? 'border-emerald-200 bg-emerald-50/60' : 'border-amber-200 bg-amber-50'}`}>
            <div className="flex items-center justify-between gap-2">
              <span className={`${TXT.label} ${canSwitch ? 'text-emerald-700' : 'text-amber-700'}`}>{canSwitch ? '✓ GSTIN verified' : 'GSTIN is not active'}</span>
              <span className={`${TXT.meta} px-2 py-0.5 rounded-full ${canSwitch ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{verified.status || '—'}</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 mt-2">
              <div><span className={`${TXT.meta} text-[#94A3B8] uppercase`}>Legal name</span><div className={`${TXT.value} text-[#1E293B]`}>{verified.legalName || '—'}</div></div>
              {verified.tradeName && verified.tradeName !== verified.legalName && (
                <div><span className={`${TXT.meta} text-[#94A3B8] uppercase`}>Trade name</span><div className={`${TXT.value} text-[#1E293B]`}>{verified.tradeName}</div></div>
              )}
              <div><span className={`${TXT.meta} text-[#94A3B8] uppercase`}>GST registered address</span><div className={`${TXT.value} text-[#1E293B]`}>{verifiedAddress || '—'}</div></div>
            </div>
            {!canSwitch && <p className={`${TXT.value} text-amber-700 mt-2`}>Only an active GSTIN can be put on the account.</p>}
          </div>
        )}

        {verified && canSwitch && (
          <p className={`${TXT.value} text-[#64748B]`}>
            Switching replaces the {hasGst ? 'current GST details' : 'billing address'} with these verified GST details. Invoices will show the GST address from now on, and the seller gets an email.
          </p>
        )}
        {error && <p className={`${TXT.value} text-red-600`}>{error}</p>}
        <button onClick={onManual} className={`${TXT.meta} self-start text-[#94A3B8] hover:text-[#64748B] underline underline-offset-2`}>
          Edit without online verification
        </button>
      </div>
      <ModalActions onClose={onClose} onSave={verified && canSwitch ? doSwitch : undefined} saving={switching}
        saveLabel={hasGst ? 'Switch to these GST details' : 'Switch billing address to GST details'} />
    </ModalWrap>
  );
}

// ─── COD Cycle Modal ─────────────────────────────────────────────────────────
const COD_PLANS = [
  { name: 'D+2', amount: 0.99, label: 'D + 2 Days' },
  { name: 'D+3', amount: 0.69, label: 'D + 3 Days' },
  { name: 'D+4', amount: 0.49, label: 'D + 4 Days' },
];
const COD_CYCLES = ['D+1', 'D+2', 'D+3', 'D+4', 'D+5', 'D+6'];
const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function CODModal({ userId, onClose, onSuccess }: { userId: string; onClose: () => void; onSuccess: () => void }) {
  const [currentPlan, setCurrentPlan] = useState('');
  const [showCustom, setShowCustom] = useState(false);
  const [customPlan, setCustomPlan] = useState({ planName: 'D+1', codCharge: '', remittanceDay: ['Monday'] });
  const [activating, setActivating] = useState('');
  const [saving, setSaving] = useState(false);
  const [existingData, setExistingData] = useState<any>(null);
  const { toast: _t, showToast } = useToast();

  useEffect(() => {
    apiClient.get('/cod/CheckCodplan', { params: { id: userId } })
      .then(res => { setCurrentPlan(String(res.data.codplaneName || '')); setExistingData(res.data); })
      .catch(() => {});
  }, [userId]);

  const handleActivate = async (planName: string, codAmount: number) => {
    setActivating(planName);
    try {
      await apiClient.post('/cod/codPlanUpdate', { planName, codAmount }, { params: { id: userId } });
      showToast('success', `${planName} plan activated!`);
      setCurrentPlan(planName);
      onSuccess();
    } catch {
      showToast('error', 'Failed to activate plan');
    } finally {
      setActivating('');
    }
  };

  const handleCustomSave = async () => {
    if (!customPlan.codCharge) { showToast('error', 'Enter COD charge percentage'); return; }
    if (!customPlan.remittanceDay.length) { showToast('error', 'Select at least one remittance day'); return; }
    setSaving(true);
    try {
      await apiClient.post('/cod/saveCustomCodPlan', {
        planName: customPlan.planName,
        codCharge: Number(customPlan.codCharge),
        remittanceDay: customPlan.remittanceDay,
      }, { params: { id: userId } });
      showToast('success', 'Custom COD plan saved!');
      setCurrentPlan(customPlan.planName);
      onSuccess();
      onClose();
    } catch {
      showToast('error', 'Failed to save custom plan');
    } finally {
      setSaving(false);
    }
  };

  const toggleDay = (day: string) => {
    setCustomPlan(p => ({
      ...p,
      remittanceDay: p.remittanceDay.includes(day)
        ? p.remittanceDay.filter(d => d !== day)
        : [...p.remittanceDay, day],
    }));
  };

  return (
    <ModalWrap onClose={onClose}>
      <Toast toast={_t} onClose={() => {}} />
      <ModalHeader title={showCustom ? 'Custom COD Plan' : 'Update COD Cycle'} onClose={onClose} />
      <div className="px-5 py-4 overflow-y-auto min-h-0">
        {showCustom ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <label className={`${TXT.label} text-[#64748B]`}>COD Cycle</label>
              <div className="relative">
                <select
                  value={customPlan.planName}
                  onChange={e => setCustomPlan(p => ({ ...p, planName: e.target.value }))}
                  className={`w-full border border-[#E2E8F0] rounded-[8px] px-3 py-2 ${TXT.value} text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/40 focus:border-[#00A86B] appearance-none bg-white`}
                >
                  {COD_CYCLES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#94A3B8] pointer-events-none" />
              </div>
            </div>
            <ModalInput label="COD Charge (%)" type="number" min="0" step="0.01" value={customPlan.codCharge} onChange={e => setCustomPlan(p => ({ ...p, codCharge: e.target.value }))} placeholder="e.g. 1.5" />
            <div className="flex flex-col gap-2">
              <label className={`${TXT.label} text-[#64748B]`}>Remittance Days</label>
              <div className="grid grid-cols-2 gap-1.5">
                {DAYS_OF_WEEK.map(day => {
                  const sel = customPlan.remittanceDay.includes(day);
                  return (
                    <button key={day} type="button" onClick={() => toggleDay(day)}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-[8px] border ${TXT.value} transition-colors ${sel ? 'border-[#00A86B] bg-[#ECFDF5] text-[#00A86B]' : 'border-[#E2E8F0] text-[#64748B] hover:bg-[#F8FAFC]'}`}
                    >
                      <span className={`w-3.5 h-3.5 rounded border-2 flex items-center justify-center flex-shrink-0 ${sel ? 'border-[#00A86B] bg-[#00A86B]' : 'border-[#CBD5E1]'}`}>
                        {sel && <span className="text-white" style={{ fontSize: 8, lineHeight: 1 }}>✓</span>}
                      </span>
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-2">
              <button onClick={() => setShowCustom(false)} className={`${TXT.label} text-[#64748B] px-4 py-2 rounded-[8px] border border-[#E2E8F0] hover:bg-[#F8FAFC]`}>Back</button>
              <button onClick={handleCustomSave} disabled={saving} className={`${TXT.label} text-white px-4 py-2 rounded-[8px] bg-[#00A86B] hover:bg-[#008F5C] disabled:opacity-50`}>
                {saving ? 'Saving…' : 'Save Custom Plan'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-2">
              {COD_PLANS.map(plan => {
                const isActive = currentPlan === plan.name;
                return (
                  <div key={plan.name} className={`p-3 rounded-[10px] border flex flex-col gap-1.5 ${isActive ? 'border-[#00A86B] bg-[#ECFDF5]' : 'border-[#E2E8F0] bg-white'}`}>
                    {plan.name === 'D+2' && <span className={`${TXT.meta} bg-amber-400 text-white px-1.5 py-0.5 rounded w-fit`}>BEST</span>}
                    <p className={`${TXT.label} text-[#0F172A]`}>{plan.label}</p>
                    <p className={`${TXT.value} text-[#64748B]`}>{plan.amount}% of COD</p>
                    <button
                      onClick={() => !isActive && handleActivate(plan.name, plan.amount)}
                      disabled={isActive || !!activating}
                      className={`w-full py-1.5 rounded-[6px] ${TXT.meta} transition-colors ${isActive ? 'bg-[#E2E8F0] text-[#94A3B8] cursor-default' : 'bg-[#00A86B] text-white hover:bg-[#008F5C] disabled:opacity-50'}`}
                    >
                      {activating === plan.name ? 'Activating…' : isActive ? 'Active' : 'Activate'}
                    </button>
                  </div>
                );
              })}
            </div>
            <button
              onClick={() => {
                if (existingData?.isCustom) {
                  setCustomPlan({ planName: existingData.codplaneName || 'D+1', codCharge: String(existingData.planCharges ?? ''), remittanceDay: Array.isArray(existingData.remittanceDay) ? existingData.remittanceDay : [existingData.remittanceDay || 'Monday'] });
                }
                setShowCustom(true);
              }}
              className={`${TXT.label} w-full py-2 rounded-[8px] border border-[#00A86B] text-[#00A86B] hover:bg-[#ECFDF5] transition-colors`}
            >
              Custom Plan
            </button>
          </div>
        )}
      </div>
    </ModalWrap>
  );
}

// ─── Edit Rate Card Modal ─────────────────────────────────────────────────────
function EditRateCardModal({ card, userId, onClose, onSuccess }: {
  card: any; userId: string; onClose: () => void; onSuccess: () => void;
}) {
  const [form, setForm] = useState({
    basicWeight:  String(card.weightPriceBasic?.[0]?.weight  ?? ''),
    basicZoneA:   String(card.weightPriceBasic?.[0]?.zoneA   ?? ''),
    basicZoneB:   String(card.weightPriceBasic?.[0]?.zoneB   ?? ''),
    basicZoneC:   String(card.weightPriceBasic?.[0]?.zoneC   ?? ''),
    basicZoneD:   String(card.weightPriceBasic?.[0]?.zoneD   ?? ''),
    basicZoneE:   String(card.weightPriceBasic?.[0]?.zoneE   ?? ''),
    addWeight:    String(card.weightPriceAdditional?.[0]?.weight ?? ''),
    addZoneA:     String(card.weightPriceAdditional?.[0]?.zoneA  ?? ''),
    addZoneB:     String(card.weightPriceAdditional?.[0]?.zoneB  ?? ''),
    addZoneC:     String(card.weightPriceAdditional?.[0]?.zoneC  ?? ''),
    addZoneD:     String(card.weightPriceAdditional?.[0]?.zoneD  ?? ''),
    addZoneE:     String(card.weightPriceAdditional?.[0]?.zoneE  ?? ''),
    codCharge:    String(card.codCharge  ?? ''),
    codPercent:   String(card.codPercent ?? ''),
  });
  const [saving, setSaving] = useState(false);
  const { toast: _t, showToast } = useToast();

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const hasAdditional = (card.weightPriceAdditional?.length ?? 0) > 0 || !!form.addWeight;
      const payload = {
        userId,
        courierServiceName: card.courierServiceName,
        weightPriceBasic: [{ ...card.weightPriceBasic?.[0], weight: parseFloat(form.basicWeight)||0, zoneA: parseFloat(form.basicZoneA)||0, zoneB: parseFloat(form.basicZoneB)||0, zoneC: parseFloat(form.basicZoneC)||0, zoneD: parseFloat(form.basicZoneD)||0, zoneE: parseFloat(form.basicZoneE)||0 }, ...(card.weightPriceBasic?.slice(1) ?? [])],
        weightPriceAdditional: hasAdditional
          ? [{ ...card.weightPriceAdditional?.[0], weight: parseFloat(form.addWeight)||0, zoneA: parseFloat(form.addZoneA)||0, zoneB: parseFloat(form.addZoneB)||0, zoneC: parseFloat(form.addZoneC)||0, zoneD: parseFloat(form.addZoneD)||0, zoneE: parseFloat(form.addZoneE)||0 }, ...(card.weightPriceAdditional?.slice(1) ?? [])]
          : [],
        codCharge: parseFloat(form.codCharge)||0,
        codPercent: parseFloat(form.codPercent)||0,
      };
      // Same endpoint as ShipexFrontend's seller profile: changes only this seller's plan and marks the rate custom
      await apiClient.post('/users/updateServiceRate', payload);
      onSuccess();
      onClose();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to update rate card');
    } finally {
      setSaving(false);
    }
  };

  const zones = ['A', 'B', 'C', 'D', 'E'] as const;

  return (
    <ModalWrap onClose={onClose}>
      <Toast toast={_t} onClose={() => {}} />
      <ModalHeader title="Edit Rate Card" onClose={onClose} />
      <div className="px-5 py-4 flex flex-col gap-4 overflow-y-auto min-h-0">
        {/* Provider info (read-only) */}
        <div className="flex items-center gap-2 flex-wrap bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] px-3 py-2">
          <span className={`${TXT.label} text-[#0F172A]`}>{card.courierProviderName}</span>
          <span className={`${TXT.meta} text-[#94A3B8]`}>·</span>
          <span className={`${TXT.value} text-[#64748B]`}>{card.courierServiceName}</span>
          {card.mode && <span className={`${TXT.meta} bg-[#E2E8F0] text-[#64748B] px-1.5 py-0.5 rounded`}>{card.mode}</span>}
        </div>

        {/* Basic weight row */}
        <div className="flex flex-col gap-1.5">
          <p className={`${TXT.meta} text-[#94A3B8] uppercase tracking-wide`}>Basic Weight Prices</p>
          <div className="grid grid-cols-3 gap-1.5">
            <div className="flex flex-col gap-0.5">
              <label className={`${TXT.meta} text-[#94A3B8]`}>Weight (g)</label>
              <input type="number" value={form.basicWeight} onChange={set('basicWeight')} className={`border border-[#E2E8F0] rounded-[6px] px-2 py-1 ${TXT.value} text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/40 focus:border-[#00A86B] transition-colors`} />
            </div>
            {zones.map(z => (
              <div key={z} className="flex flex-col gap-0.5">
                <label className={`${TXT.meta} text-[#94A3B8]`}>Zone {z}</label>
                <input type="number" value={(form as any)[`basicZone${z}`]} onChange={set(`basicZone${z}`)} className={`border border-[#E2E8F0] rounded-[6px] px-2 py-1 ${TXT.value} text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/40 focus:border-[#00A86B] transition-colors`} />
              </div>
            ))}
          </div>
        </div>

        {/* Additional weight row */}
        <div className="flex flex-col gap-1.5">
          <p className={`${TXT.meta} text-[#94A3B8] uppercase tracking-wide`}>Additional Weight Prices</p>
          <div className="grid grid-cols-3 gap-1.5">
            <div className="flex flex-col gap-0.5">
              <label className={`${TXT.meta} text-[#94A3B8]`}>Weight (g)</label>
              <input type="number" value={form.addWeight} onChange={set('addWeight')} className={`border border-[#E2E8F0] rounded-[6px] px-2 py-1 ${TXT.value} text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/40 focus:border-[#00A86B] transition-colors`} />
            </div>
            {zones.map(z => (
              <div key={z} className="flex flex-col gap-0.5">
                <label className={`${TXT.meta} text-[#94A3B8]`}>Zone {z}</label>
                <input type="number" value={(form as any)[`addZone${z}`]} onChange={set(`addZone${z}`)} className={`border border-[#E2E8F0] rounded-[6px] px-2 py-1 ${TXT.value} text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/40 focus:border-[#00A86B] transition-colors`} />
              </div>
            ))}
          </div>
        </div>

        {/* COD */}
        <div className="grid grid-cols-2 gap-3">
          <ModalInput label="COD Charge (₹)" type="number" value={form.codCharge}   onChange={set('codCharge')}  placeholder="e.g. 50" />
          <ModalInput label="COD Percent (%)" type="number" value={form.codPercent} onChange={set('codPercent')} placeholder="e.g. 1.5" />
        </div>

        {/* Custom notice */}
        <p className={`${TXT.meta} text-[#F59E0B] bg-[#FFFBEB] border border-[#FDE68A] rounded-[6px] px-3 py-1.5`}>
          Saving this will mark the rate as Custom for this user.
        </p>
      </div>
      <ModalActions onClose={onClose} onSave={handleSave} saving={saving} saveLabel="Save Changes" />
    </ModalWrap>
  );
}


// ─── Assign Rate Card Modal ──────────────────────────────────────────────────
function AssignRateCardModal({ userId, userName, rateCardType, onClose, onSuccess }: {
  userId: string; userName: string; rateCardType: 'B2C' | 'B2B'; onClose: () => void; onSuccess: () => void;
}) {
  const [planNames, setPlanNames] = useState<string[]>([]);
  const [rateCards, setRateCards] = useState<any[]>([]);
  const [selected, setSelected] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { toast: _t, showToast } = useToast();
  const dropRef = useRef<HTMLDivElement>(null);
  const dropBtnRef = useRef<HTMLButtonElement>(null);
  const [dropPos, setDropPos] = useState<{ top: number; left: number; width: number } | null>(null);

  useEffect(() => {
    const planEndpoint = rateCardType === 'B2C' ? '/saveRate/getPlanNames' : '/b2b/saveRate/getPlanNames';
    const rcEndpoint = rateCardType === 'B2C' ? '/saveRate/getRateCard' : '/b2b/saveRate/getRateCard';
    Promise.all([
      apiClient.get(planEndpoint),
      apiClient.get(rcEndpoint),
    ]).then(([pRes, rcRes]) => {
      setPlanNames(pRes.data.planNames || []);
      setRateCards(rateCardType === 'B2C' ? (rcRes.data.rateCards || []) : (rcRes.data.B2BRateCard || []));
    }).catch(() => {}).finally(() => setLoading(false));
  }, [rateCardType]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (dropRef.current && !dropRef.current.contains(target) && !(target as HTMLElement)?.closest('.assign-rate-card-portal')) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (!open || !dropBtnRef.current) return;
    const updatePos = () => {
      const rect = dropBtnRef.current!.getBoundingClientRect();
      setDropPos({ top: rect.bottom + 4, left: rect.left, width: rect.width });
    };
    updatePos();
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [open]);

  const handleAssign = async () => {
    if (!selected) { showToast('error', 'Please select a plan'); return; }
    setSaving(true);
    try {
      const filtered = rateCardType === 'B2C'
        ? rateCards.filter(c => c.plan === selected)
        : rateCards.filter(c => c.planName === selected);

      if (!filtered.length) { showToast('error', 'No rate cards found for selected plan'); setSaving(false); return; }

      if (rateCardType === 'B2C') {
        await apiClient.put('/users/assignPlan', { userId, userName, planName: selected, rateCards: filtered });
      } else {
        await apiClient.put('/users/assign/plan', { userId, userName, planName: selected, B2BRateCard: filtered });
      }
      showToast('success', 'Plan assigned successfully!');
      onSuccess();
      onClose();
    } catch (err: any) {
      showToast('error', err.response?.data?.error || 'Failed to assign plan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalWrap onClose={onClose}>
      <Toast toast={_t} onClose={() => {}} />
      <ModalHeader title={`Assign ${rateCardType} Rate Card Plan`} onClose={onClose} />
      <div className="px-5 py-4 flex flex-col gap-3 overflow-y-auto min-h-0">
        <p className={`${TXT.value} text-[#64748B]`}>User: <span className="font-semibold text-[#0F172A]">{userName}</span></p>
        {loading ? <p className={`${TXT.value} text-[#94A3B8]`}>Loading plans…</p> : (
          <div ref={dropRef} className="relative">
            <button
              ref={dropBtnRef}
              onClick={() => setOpen(o => !o)}
              className={`w-full flex items-center justify-between border border-[#E2E8F0] rounded-[8px] px-3 py-2 ${TXT.value} text-[#1E293B] bg-white hover:border-[#00A86B] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/40 transition-colors`}
            >
              <span>{selected || 'Select a plan…'}</span>
              <ChevronDown className={`w-3.5 h-3.5 text-[#94A3B8] transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && dropPos && createPortal(
              <div
                className="assign-rate-card-portal fixed z-[10000] bg-white border border-[#E2E8F0] rounded-[8px] shadow-lg max-h-48 overflow-y-auto"
                style={{ top: dropPos.top, left: dropPos.left, width: dropPos.width }}
              >
                {planNames.map(p => (
                  <button key={p} type="button" onClick={() => { setSelected(p); setOpen(false); }}
                    className={`w-full text-left px-3 py-2 ${TXT.value} transition-colors ${selected === p ? 'bg-[#ECFDF5] text-[#00A86B] font-semibold' : 'text-[#374151] hover:bg-[#F8FAFC]'}`}
                  >{p}</button>
                ))}
              </div>,
              document.body
            )}
          </div>
        )}
      </div>
      <ModalActions onClose={onClose} onSave={loading ? undefined : handleAssign} saving={saving} saveLabel="Assign" />
    </ModalWrap>
  );
}

// ─── Upload Rate Card Modal ──────────────────────────────────────────────────
function UploadRateCardModal({ userId, planName, onClose, onSuccess }: {
  userId: string; planName: string; onClose: () => void; onSuccess: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast: _t, showToast } = useToast();

  const handleDownloadSample = async () => {
    try {
      const res = await apiClient.get('/saveRate/download-excel', { params: { hidePlan: 'true' }, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a'); a.href = url; a.download = 'Rate_Card_Sample.xlsx';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch { showToast('error', 'Failed to download sample'); }
  };

  const handleUpload = async () => {
    if (!file) { showToast('error', 'Please select a file'); return; }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('plan', planName);
      formData.append('replaceExisting', 'true');
      formData.append('userId', userId);
      const res = await apiClient.post('/saveRate/uploadRatecard', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      const { message, errors } = res.data;
      if (errors?.length) {
        showToast('error', `${message} — top error: ${errors[0]}`);
      } else {
        showToast('success', message || 'Upload successful');
        onSuccess();
        onClose();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.error || err.response?.data?.message || 'Upload failed');
    } finally {
      refreshNotifications();
      setUploading(false);
    }
  };

  return (
    <ModalWrap onClose={onClose}>
      <Toast toast={_t} onClose={() => {}} />
      <ModalHeader title="Upload Rate Card" onClose={onClose} />
      <div className="px-5 py-4 flex flex-col gap-4 overflow-y-auto min-h-0">
        <div className="flex items-center justify-between bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] px-3 py-2">
          <span className={`${TXT.value} text-[#64748B]`}>Need the template?</span>
          <button onClick={handleDownloadSample} className={`${TXT.label} text-[#00A86B] flex items-center gap-1.5 hover:underline`}>
            <Download className="w-3.5 h-3.5" /> Download Sample
          </button>
        </div>
        <div
          className={`border-2 border-dashed rounded-[10px] p-8 flex flex-col items-center justify-center cursor-pointer transition-colors ${file ? 'border-[#00A86B] bg-[#ECFDF5]/30' : 'border-[#E2E8F0] hover:border-[#00A86B] hover:bg-[#F8FAFC]'}`}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className={`w-6 h-6 mb-2 ${file ? 'text-[#00A86B]' : 'text-[#CBD5E1]'}`} />
          <span className={`${TXT.label} text-[#64748B]`}>{file ? 'Change File' : 'Choose Excel File (.xlsx, .xls)'}</span>
          <input ref={inputRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={e => setFile(e.target.files?.[0] || null)} />
        </div>
        {file && (
          <div className="flex items-center gap-3 bg-white border border-[#E2E8F0] rounded-[8px] p-3">
            <FileText className="w-4 h-4 text-[#00A86B] flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className={`${TXT.label} text-[#0F172A] truncate`}>{file.name}</p>
              <p className={`${TXT.meta} text-[#94A3B8]`}>{(file.size / 1024).toFixed(1)} KB</p>
            </div>
            <button onClick={() => setFile(null)} className="text-[#94A3B8] hover:text-[#EF4444] transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
      <ModalActions onClose={onClose} onSave={handleUpload} saving={uploading} saveLabel="Confirm & Upload" />
    </ModalWrap>
  );
}

// The message the server sent with a refused request, if any
const serverMessage = (err: unknown): string =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || '';

// ─── Credit Limit Modal ──────────────────────────────────────────────────────
function CreditLimitModal({ userId, currentValue, onClose, onSuccess }: {
  userId: string; currentValue: string; onClose: () => void; onSuccess: () => void;
}) {
  const [value, setValue] = useState(currentValue || '0');
  const [saving, setSaving] = useState(false);
  const { toast: _t, showToast } = useToast();

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiClient.put('/user/updateCreditLimit', { userId, creditLimit: Number(value) });
      showToast('success', 'Credit limit updated!');
      onSuccess();
      onClose();
    } catch (err) {
      // e.g. a prepaid seller: the server says why
      showToast('error', serverMessage(err) || 'Failed to update credit limit');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalWrap onClose={onClose}>
      <Toast toast={_t} onClose={() => {}} />
      <ModalHeader title="Update Credit Limit" onClose={onClose} />
      <div className="px-5 py-4 overflow-y-auto min-h-0">
        <ModalInput label="Credit Limit (₹)" type="number" min="0" value={value} onChange={e => setValue(e.target.value)} placeholder="Enter credit limit" />
      </div>
      <ModalActions onClose={onClose} onSave={handleSave} saving={saving} />
    </ModalWrap>
  );
}

// ─── Account Type Modal (prepaid / postpaid) ─────────────────────────────────
// Backend PUT /user/updateAccountType. Prepaid = no credit limit (it is removed from every wallet of the seller);
// postpaid = a credit limit can be given. The seller's Wallet Recovery dues follow the type.
function AccountTypeModal({ userId, current, creditLimit, onClose, onSuccess }: {
  userId: string; current: string; creditLimit: string; onClose: () => void; onSuccess: () => void;
}) {
  const [value, setValue] = useState<'prepaid' | 'postpaid'>(current === 'postpaid' ? 'postpaid' : 'prepaid');
  const [saving, setSaving] = useState(false);
  const { toast: _t, showToast } = useToast();
  const limit = Number(creditLimit) || 0;

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await apiClient.put('/user/updateAccountType', { userId, accountType: value });
      showToast('success', res.data?.message || 'Account type updated');
      onSuccess();
      onClose();
    } catch (err) {
      showToast('error', serverMessage(err) || 'Failed to update the account type');
    } finally {
      setSaving(false);
    }
  };

  const option = (key: 'prepaid' | 'postpaid', title: string, desc: string) => (
    <label className={`flex gap-3 p-3 rounded-[10px] border cursor-pointer transition-colors ${value === key ? 'border-[#00A86B] bg-[#F0FDF4]' : 'border-[#E2E8F0] hover:border-[#CBD5E1]'}`}>
      <input type="radio" name="accountType" checked={value === key} onChange={() => setValue(key)} className="mt-0.5 accent-[#00A86B]" />
      <div>
        <div className={`${TXT.value} text-[#0F172A] font-semibold`}>{title}</div>
        <div className={`${TXT.meta} text-[#64748B] mt-0.5`}>{desc}</div>
      </div>
    </label>
  );

  return (
    <ModalWrap onClose={onClose}>
      <Toast toast={_t} onClose={() => {}} />
      <ModalHeader title="Account Type" onClose={onClose} />
      <div className="px-5 py-4 overflow-y-auto min-h-0 flex flex-col gap-2.5">
        {option('prepaid', 'Prepaid', 'Pays before shipping. No credit limit. If the wallet goes negative, the whole negative balance is due.')}
        {option('postpaid', 'Postpaid', 'Can be given a credit limit. Only what goes beyond the credit limit is due.')}
        {value === 'prepaid' && current === 'postpaid' && limit > 0 && (
          <div className={`${TXT.meta} rounded-[8px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] px-3 py-2`}>
            The seller's credit limit of ₹{money2(limit)} (and any Cargo wallet credit limit) will be removed.
          </div>
        )}
      </div>
      <ModalActions onClose={onClose} onSave={value === current ? undefined : handleSave} saving={saving} />
    </ModalWrap>
  );
}

// ─── KAM Details Modal ───────────────────────────────────────────────────────
function KAMModal({ userId, onClose, onSuccess }: { userId: string; onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState({ kamName: '', kamEmail: '', kamPhone: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { toast: _t, showToast } = useToast();

  useEffect(() => {
    apiClient.get(`/user/getKamDetails/${userId}`)
      .then(res => { const d = res.data; setForm({ kamName: d.kamName || '', kamEmail: d.kamEmail || '', kamPhone: d.kamPhone || '' }); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [userId]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiClient.put(`/user/updateKamDetails/${userId}`, form);
      showToast('success', 'KAM details updated!');
      onSuccess();
      onClose();
    } catch {
      showToast('error', 'Failed to update KAM details');
    } finally {
      setSaving(false);
    }
  };

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [k]: e.target.value }));

  return (
    <ModalWrap onClose={onClose}>
      <Toast toast={_t} onClose={() => {}} />
      <ModalHeader title="Update KAM Details" onClose={onClose} />
      <div className="px-5 py-4 flex flex-col gap-3 overflow-y-auto min-h-0">
        {loading ? <p className={`${TXT.value} text-[#94A3B8]`}>Loading…</p> : (
          <>
            <ModalInput label="KAM Name" value={form.kamName} onChange={set('kamName')} placeholder="Account manager name" />
            <ModalInput label="KAM Email" type="email" value={form.kamEmail} onChange={set('kamEmail')} placeholder="Account manager email" />
            <ModalInput label="KAM Phone" value={form.kamPhone} onChange={set('kamPhone')} placeholder="Account manager phone" />
          </>
        )}
      </div>
      <ModalActions onClose={onClose} onSave={loading ? undefined : handleSave} saving={saving} />
    </ModalWrap>
  );
}

// ─── Change Password Modal ───────────────────────────────────────────────────
function ChangePasswordModal({ email, onClose, onSuccess }: { email: string; onClose: () => void; onSuccess: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const { toast: _t, showToast } = useToast();

  const handleSave = async () => {
    if (password.length < 8) { setError('Password must be at least 8 characters'); return; }
    setSaving(true);
    try {
      await apiClient.post('/external/changePasswordAdmin', { email, newPassword: password });
      showToast('success', 'Password updated successfully!');
      onSuccess();
      onClose();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to update password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalWrap onClose={onClose}>
      <Toast toast={_t} onClose={() => {}} />
      <ModalHeader title="Change Password" onClose={onClose} />
      <div className="px-5 py-4 flex flex-col gap-3 overflow-y-auto min-h-0">
        <p className={`${TXT.value} text-[#64748B]`}>Account: <span className="font-semibold text-[#0F172A]">{email}</span></p>
        {/* Hidden username field pairs with the password input below so browser
            password managers target their own autofill here instead of guessing
            and filling the unrelated navbar search box elsewhere on the page. */}
        <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
        <div className="flex flex-col gap-1">
          <label className={`${TXT.label} text-[#64748B]`}>New Password</label>
          <input
            type="password"
            name="new-password"
            autoComplete="new-password"
            value={password}
            onChange={e => { setPassword(e.target.value); if (e.target.value.length >= 8) setError(''); }}
            placeholder="Minimum 8 characters"
            className={`border rounded-[8px] px-3 py-2 ${TXT.value} text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/40 focus:border-[#00A86B] transition-colors ${error ? 'border-[#EF4444]' : 'border-[#E2E8F0]'}`}
          />
          {error && <span className={`${TXT.meta} text-[#EF4444]`}>{error}</span>}
        </div>
      </div>
      <ModalActions onClose={onClose} onSave={handleSave} saving={saving} saveLabel="Update Password" />
    </ModalWrap>
  );
}

// ─── Small edit icon button ──────────────────────────────────────────────────
function EditBtn({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="p-1.5 rounded-[6px] text-[#94A3B8] hover:text-[#00A86B] hover:bg-[#ECFDF5] transition-colors flex-shrink-0">
      <Pencil className="w-3.5 h-3.5" />
    </button>
  );
}

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'kyc', label: 'KYC & Documents', icon: IdCard },
  { id: 'bank', label: 'Bank & Payout', icon: Landmark },
  { id: 'rates', label: 'Rate Cards', icon: CreditCard },
  { id: 'api', label: 'API & Notifications', icon: Settings },
  { id: 'two-factor', label: 'Two-Factor Auth', icon: ShieldCheck },
  // admin viewing a seller only: push the seller's existing tracking history to their webhook
  { id: 'webhook-history', label: 'Webhook History', icon: Send },
] as const;

type TabId = typeof TABS[number]['id'];

export function AdminProfile() {
  const location = useLocation();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { currentUserId, isAdmin, adminTab } = useAdminTab();
  const isAdminView = isAdmin && adminTab;
  const apiUser = location.state?.user;
  const mongoId = String(apiUser?.id || '');
  const showWebhookHistory = isAdminView && !!mongoId && mongoId !== currentUserId;
  const effectiveId = mongoId || currentUserId;
  const isImpersonating = !!localStorage.getItem('admin_token_backup');

  const tabFromUrl = (): TabId => {
    const t = new URLSearchParams(location.search).get('tab');
    return (TABS.some(x => x.id === t) ? t : 'overview') as TabId;
  };
  const [activeTab, setActiveTab] = useState<TabId>(tabFromUrl);
  // Follow ?tab= deep links (e.g. /user/profile?tab=kyc from the old KYC page links).
  const [lastSearch, setLastSearch] = useState(location.search);
  if (location.search !== lastSearch) {
    setLastSearch(location.search);
    const t = new URLSearchParams(location.search).get('tab');
    if (t && TABS.some(x => x.id === t)) setActiveTab(t as TabId);
  }

  // Modal visibility
  const [showBankModal, setShowBankModal] = useState(false);
  const [showAadhaarModal, setShowAadhaarModal] = useState(false);
  const [detailsModal, setDetailsModal] = useState<'pan' | 'gst' | 'gstVerify' | 'contact' | null>(null);
  const [showCODModal, setShowCODModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showEditRateModal, setShowEditRateModal] = useState(false);
  const [editingRateCard, setEditingRateCard] = useState<any>(null);
  const [showCreditModal, setShowCreditModal] = useState(false);
  const [showAccountTypeModal, setShowAccountTypeModal] = useState(false);
  const [showReferralModal, setShowReferralModal] = useState(false);
  const [showUpgradePlan, setShowUpgradePlan] = useState(false);
  const [showAutoPlan, setShowAutoPlan] = useState(false); // admin: the seller's automatic plan + commitment
  // "Upgrade plan" only where recharge plans are on and apply to this seller (no sales person, no admin-set plan)
  const [canUpgradePlan, setCanUpgradePlan] = useState(false);
  useEffect(() => {
    if (isAdminView) return; // the admin's view shows the Edit button instead
    let alive = true;
    apiClient.get('/rate-plans/status')
      .then(res => { if (alive) setCanUpgradePlan(res.data?.available === true && res.data?.managed === true); })
      .catch(() => { if (alive) setCanUpgradePlan(false); });
    return () => { alive = false; };
  }, [isAdminView]);
  // The referral commission plan this user is on (admin view only)
  const [referralPlanName, setReferralPlanName] = useState('');
  useEffect(() => {
    if (!isAdminView || !effectiveId) return;
    let alive = true;
    apiClient.get(`/referral/plans/user/${effectiveId}`)
      .then(res => { if (alive) setReferralPlanName(res.data?.plan?.name || ''); })
      .catch(() => {});
    return () => { alive = false; };
  }, [isAdminView, effectiveId]);
  const [showKAMModal, setShowKAMModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [assignRateCardType, setAssignRateCardType] = useState<'B2C' | 'B2B'>('B2C');

  const buildInitialData = () => {
    if (apiUser) {
      return {
        name: apiUser.fullname || '—',
        email: apiUser.email || '—',
        id: String(apiUser.userId || '—'),
        business: apiUser.company || '—',
        regDate: fmtProfileDate(apiUser.createdAt),
        balance: fmtProfileCurrency(apiUser.walletAmount),
        kyc: apiUser.kycStatus ? 'Verified' : 'Pending',
        rateCard: apiUser.rateCard || 'N/A',
        b2bRateCard: apiUser.b2bRateCard || 'N/A',
        codPlan: apiUser.codPlan || 'Standard',
        aadhaar: apiUser.aadharDetails?.aadharNumber || '—',
        aadharName: apiUser.aadharDetails?.nameOnAadhar || '—',
        aadharState: apiUser.aadharDetails?.state || '—',
        aadharAddress: apiUser.aadharDetails?.address || '—',
        phone: apiUser.phoneNumber || '—',
        address: apiUser.gstDetails?.companyAddress || apiUser.billingAddress?.address || '—',
        city: apiUser.gstDetails?.city || apiUser.billingAddress?.city || '—',
        state: apiUser.gstDetails?.state || apiUser.billingAddress?.state || '—',
        country: 'India',
        pincode: apiUser.gstDetails?.pincode || apiUser.billingAddress?.postalCode || '—',
        gstin: apiUser.gstDetails?.gstNumber || '—',
        beneficiaryName: apiUser.accountDetails?.beneficiaryName || '—',
        bankName: apiUser.accountDetails?.bankName || '—',
        accountNumber: apiUser.accountDetails?.accountNumber || '—',
        ifsc: apiUser.accountDetails?.ifscCode || '—',
        branchName: apiUser.accountDetails?.branchName || '—',
        panNumber: apiUser.panDetails?.panNumber || '—',
        panName: apiUser.panDetails?.nameOnPan || apiUser.fullname || '—',
        panType: apiUser.panDetails?.panType || '—',
        panRefId: apiUser.panDetails?.referenceId || '—',
        lastLogin: fmtProfileDateTime(apiUser.lastLogin),
        creditLimit: String(apiUser.creditLimit || 0),
        accountType: String(apiUser.accountType || ''),
        orderCount: apiUser.orderCount || 0,
        referralCode: apiUser.referralCode || '—',
        referralCommission: apiUser.referralCommissionPercentage ? `${apiUser.referralCommissionPercentage}%` : 'Company default',
        kamName: apiUser.kamDetails?.kamName || '—',
        kamEmail: apiUser.kamDetails?.kamEmail || '—',
        kamPhone: apiUser.kamDetails?.kamPhone || '—',
        publicKey: apiUser.apiKeys?.publicKey || '—',
      };
    }
    return {
      name: '—', email: '—', id: '—', business: '—', regDate: '—',
      balance: '₹0.00', kyc: 'Pending', rateCard: 'N/A', b2bRateCard: 'N/A', codPlan: 'Standard',
      aadhaar: '—', aadharName: '—', aadharState: '—', aadharAddress: '—',
      phone: '—', address: '—', city: '—', state: '—', country: 'India', pincode: '—', gstin: '—',
      beneficiaryName: '—', bankName: '—', accountNumber: '—', ifsc: '—', branchName: '—',
      panNumber: '—', panName: '—', panType: '—', panRefId: '—',
      lastLogin: '—', creditLimit: '0', accountType: '', orderCount: 0, referralCode: '—', referralCommission: '—',
      kamName: '—', kamEmail: '—', kamPhone: '—', publicKey: '—',
    };
  };

  const [userData, setUserData] = useState(buildInitialData());
  const [isActive, setIsActive] = useState(apiUser ? !apiUser.isBlocked : true);
  const [isKycVerified, setIsKycVerified] = useState(apiUser ? !!apiUser.kycStatus : false);
  // B2C API: two switches, BOTH must be on for /external/generateToken (backend API/Controller/tokenGeneration.controller.js):
  //   adminApiAccess = the admin's switch (admin viewing a seller), apiAccess = the seller's own (their own profile).
  // The seller's own switch used to have no control here at all — every QuickPost seller got "API access is disabled".
  const [apiAccess, setApiAccess] = useState(apiUser ? apiUser.adminApiAccess !== false : false);
  const [ownApiAccess, setOwnApiAccess] = useState(apiUser ? apiUser.apiAccess === true : false);
  const [holdAmount, setHoldAmount] = useState(0);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [rates, setRates] = useState<any[]>([]);
  const [rateLoading, setRateLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [notificationSettings, setNotificationSettings] = useState({
    isAdminWhatsAppEnable: false,
    isAdminSMSEnable: false,
    isAdminEmailEnable: false,
  });
  const { toast, showToast: _showToast, closeToast } = useToast();
  const showToast = (type: 'success' | 'error', msg: string) => _showToast(type, msg);

  // B2B (Cargo) API on the Cargo panel's profile: the B2B switches + key status (separate from the B2C API Access
  // switches, which only the B2C panel shows)
  const { isCargo } = useShippingMode();
  const [b2bAccess, setB2bAccess] = useState<{ adminB2BApiAccess: boolean; b2bApiAccess: boolean; key: { exists: boolean; keyPreview: string | null; generatedAt: string | null; lastUsedAt: string | null } } | null>(null);
  const [b2bAccessError, setB2bAccessError] = useState('');
  // Cargo panel → Rate Cards shows the B2B rate card (components/rates/B2BRateCards); bumping this reloads it
  const [b2bRatesReload, setB2bRatesReload] = useState(0);
  useEffect(() => {
    if (!isCargo || activeTab !== 'api' || !effectiveId) return;
    let alive = true;
    setB2bAccessError('');
    setB2bAccess(null); // never show the previous account's switch while this one loads
    apiClient
      .get('/b2b-api/access', { params: isAdminView ? { userId: effectiveId } : {} })
      .then((res) => { if (alive) setB2bAccess(res.data?.data || null); })
      .catch((err) => {
        if (!alive) return;
        setB2bAccess(null);
        setB2bAccessError(err?.response?.data?.message || 'Could not load B2B API access.');
      });
    return () => { alive = false; };
  }, [isCargo, activeTab, effectiveId, isAdminView]);
  // The switch this view controls: an admin viewing a seller = the admin's B2B switch; your own profile = your own
  // B2B switch (same as B2C: adminApiAccess / apiAccess)
  const b2bSwitchField: 'adminB2BApiAccess' | 'b2bApiAccess' = isAdminView ? 'adminB2BApiAccess' : 'b2bApiAccess';
  const b2bBlockedByAdmin = !isAdminView && b2bAccess?.adminB2BApiAccess === false;
  const handleB2BAccessToggle = async () => {
    if (!b2bAccess || b2bBlockedByAdmin) return;
    const next = !b2bAccess[b2bSwitchField];
    setB2bAccess({ ...b2bAccess, [b2bSwitchField]: next });
    try {
      const res = await apiClient.put('/b2b-api/access', isAdminView ? { userId: effectiveId, enabled: next } : { enabled: next });
      if (res.data?.data) setB2bAccess((prev) => (prev ? { ...prev, ...res.data.data } : prev));
      showToast('success', next ? 'B2B API access turned on.' : 'B2B API access turned off.');
    } catch (err: any) {
      setB2bAccess({ ...b2bAccess, [b2bSwitchField]: !next });
      showToast('error', err?.response?.data?.message || 'Failed to update B2B API access.');
    }
  };

  // B2B (Cargo) API: documentation PDF and Postman collection, generated by the backend in this company's own
  // brand with its own API address (Shipex-backend API/B2B/b2bApiDocs.js)
  const [b2bDownload, setB2bDownload] = useState<'' | 'pdf' | 'postman'>('');
  const downloadB2B = async (kind: 'pdf' | 'postman') => {
    setB2bDownload(kind);
    try {
      let blob: Blob;
      let name: string;
      if (kind === 'pdf') {
        const res = await apiClient.get('/b2b-api/docs.pdf', { responseType: 'blob' });
        blob = res.data;
        name = /filename="([^"]+)"/.exec(String(res.headers?.['content-disposition'] || ''))?.[1] || 'B2B-API-Documentation.pdf';
      } else {
        const res = await apiClient.get('/b2b-api/postman');
        const { collection, fileName } = res.data?.data || {};
        blob = new Blob([JSON.stringify(collection, null, 2)], { type: 'application/json' });
        name = fileName || 'B2B-API.postman_collection.json';
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      showToast('error', kind === 'pdf' ? 'Could not download the B2B API documentation.' : 'Could not download the B2B Postman collection.');
    } finally {
      setB2bDownload('');
    }
  };
  // B2C API documentation page in this company's own name and API address (backend API/b2cApiDocs.js) — it used to
  // open ShipexIndia's docs site. The tab opens on the click (not blocked as a pop-up) and shows the page once it arrives.
  const openB2CDocs = async () => {
    const tab = window.open('', '_blank');
    try {
      const res = await apiClient.get('/b2c-api/docs');
      const url = URL.createObjectURL(new Blob([res.data?.data?.html || ''], { type: 'text/html' }));
      if (tab) tab.location.href = url; else window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      if (tab) tab.close();
      showToast('error', 'Could not open the API documentation.');
    }
  };
  // B2C API Postman collection in this company's own name and API address (backend API/b2cApiDocs.js) —
  // it used to open ShipexIndia's public Postman page
  const [b2cPostmanBusy, setB2cPostmanBusy] = useState(false);
  const downloadB2CPostman = async () => {
    setB2cPostmanBusy(true);
    try {
      const res = await apiClient.get('/b2c-api/postman');
      const { collection, fileName } = res.data?.data || {};
      const url = URL.createObjectURL(new Blob([JSON.stringify(collection, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || 'B2C-API.postman_collection.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      showToast('error', 'Could not download the Postman collection.');
    } finally {
      setB2cPostmanBusy(false);
    }
  };

  const fetchRates = async (uid: string) => {
    if (!uid) return;
    setRateLoading(true);
    try {
      const res = await apiClient.get('/saveRate/getRateCard', { params: { userId: uid } });
      setRates(res.data.rateCards || []);
    } catch {
      setRates([]);
    } finally {
      setRateLoading(false);
    }
  };

  const refreshUser = () => {
    if (!effectiveId) return;
    apiClient.get('/user/getUserById', { params: { id: effectiveId } })
      .then(res => {
        const fresh = res.data.userDetails;
        if (!fresh) return;
        setIsActive(!fresh.isBlocked);
        setIsKycVerified(!!fresh.kycStatus);
        setApiAccess(fresh.adminApiAccess !== false);
        setOwnApiAccess(fresh.apiAccess === true);
        setLogoUrl(fresh.logo || null);
        setUserData(prev => ({
          ...prev,
          name: fresh.fullname || prev.name,
          email: fresh.email || prev.email,
          id: String(fresh.userId || fresh._id || prev.id),
          regDate: fmtProfileDate(fresh.createdAt) || prev.regDate,
          phone: fresh.phoneNumber || prev.phone,
          business: fresh.company || prev.business,
          balance: fmtProfileCurrency(fresh.walletAmount),
          kyc: fresh.kycStatus ? 'Verified' : 'Pending',
          rateCard: fresh.rateCard || prev.rateCard,
          b2bRateCard: fresh.b2bRateCard || prev.b2bRateCard,
          codPlan: fresh.codPlan || prev.codPlan,
          creditLimit: String(fresh.creditLimit ?? prev.creditLimit),
          accountType: String(fresh.accountType || prev.accountType || ''),
          orderCount: fresh.orderCount ?? prev.orderCount,
          lastLogin: fmtProfileDateTime(fresh.lastLogin) || prev.lastLogin,
          referralCode: fresh.referralCode || prev.referralCode,
          referralCommission: fresh.referralCommissionPercentage ? `${fresh.referralCommissionPercentage}%` : 'Company default',
          publicKey: fresh.apiKeys?.publicKey || prev.publicKey,
          aadhaar: fresh.aadharDetails?.aadharNumber || prev.aadhaar,
          aadharName: fresh.aadharDetails?.nameOnAadhar || prev.aadharName,
          aadharState: fresh.aadharDetails?.state || prev.aadharState,
          aadharAddress: fresh.aadharDetails?.address || prev.aadharAddress,
          address: fresh.gstDetails?.companyAddress || fresh.billingAddress?.address || prev.address,
          city: fresh.gstDetails?.city || fresh.billingAddress?.city || prev.city,
          state: fresh.gstDetails?.state || fresh.billingAddress?.state || prev.state,
          pincode: fresh.gstDetails?.pincode || fresh.billingAddress?.postalCode || prev.pincode,
          gstin: fresh.gstDetails?.gstNumber || prev.gstin,
          beneficiaryName: fresh.accountDetails?.beneficiaryName || prev.beneficiaryName,
          bankName: fresh.accountDetails?.bankName || prev.bankName,
          accountNumber: fresh.accountDetails?.accountNumber || prev.accountNumber,
          ifsc: fresh.accountDetails?.ifscCode || prev.ifsc,
          branchName: fresh.accountDetails?.branchName || prev.branchName,
          panNumber: fresh.panDetails?.panNumber || prev.panNumber,
          panName: fresh.panDetails?.nameOnPan || prev.panName,
          panType: fresh.panDetails?.panType || prev.panType,
          panRefId: fresh.panDetails?.referenceId || prev.panRefId,
          kamName: fresh.kamDetails?.kamName || prev.kamName,
          kamEmail: fresh.kamDetails?.kamEmail || prev.kamEmail,
          kamPhone: fresh.kamDetails?.kamPhone || prev.kamPhone,
        }));
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (!effectiveId) return;
    refreshUser();

    apiClient.get('/recharge/getWalletBalanceAndHoldAmount', { params: { id: effectiveId } })
      .then(res => {
        if (res.data.success) {
          setHoldAmount(res.data.holdAmount || 0);
          setUserData(prev => ({
            ...prev,
            balance: fmtProfileCurrency(res.data.balance ?? 0),
            creditLimit: String(res.data.creditLimit ?? prev.creditLimit),
          }));
        }
      })
      .catch(() => {});

    apiClient.get('/notification/getNotification', { params: { userId: effectiveId } })
      .then(res => { if (res.data) setNotificationSettings(res.data); })
      .catch(() => {});

    fetchRates(effectiveId);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveId]);

  const handleToggle = async () => {
    const currentActive = isActive;
    const newBlocked = currentActive;
    setIsActive(!currentActive);
    try {
      const res = await apiClient.post('/user/updateBlockStatus', { userId: effectiveId, isBlocked: newBlocked });
      showToast('success', res.data?.message || `User ${newBlocked ? 'blocked' : 'unblocked'} successfully.`);
    } catch (err: any) {
      setIsActive(currentActive);
      showToast('error', err.response?.data?.message || 'Failed to update user status.');
    }
  };

  const handleKycToggle = async () => {
    const newStatus = !isKycVerified;
    setIsKycVerified(newStatus);
    setUserData(prev => ({ ...prev, kyc: newStatus ? 'Verified' : 'Pending' }));
    try {
      const res = await apiClient.post('/user/updateKycStatus', { userId: effectiveId, kycStatus: newStatus });
      showToast('success', res.data?.message || `KYC ${newStatus ? 'verified' : 'marked pending'} successfully.`);
    } catch (err: any) {
      setIsKycVerified(!newStatus);
      setUserData(prev => ({ ...prev, kyc: !newStatus ? 'Verified' : 'Pending' }));
      showToast('error', err.response?.data?.message || 'Failed to update KYC status.');
    }
  };

  // B2C API switch: admin viewing a seller = the admin's switch; your own profile = your own switch (like B2B)
  const apiBlockedByAdmin = !isAdminView && !apiAccess;
  const handleApiToggle = async () => {
    if (isAdminView) {
      const newValue = !apiAccess;
      setApiAccess(newValue);
      try {
        await apiClient.post('/user/apiAccess', { userId: effectiveId, adminApiAccess: newValue });
        showToast('success', newValue ? 'API access allowed for this seller.' : 'API access turned off for this seller.');
      } catch (err: any) {
        setApiAccess(!newValue);
        showToast('error', err?.response?.data?.message || 'Failed to update API access.');
      }
      return;
    }
    if (apiBlockedByAdmin) return;
    const newValue = !ownApiAccess;
    setOwnApiAccess(newValue);
    try {
      await apiClient.post('/user/apiAccess', { apiAccess: newValue });
      showToast('success', newValue ? 'API access turned on. You can now generate your API token.' : 'API access turned off.');
    } catch (err: any) {
      setOwnApiAccess(!newValue);
      showToast('error', err?.response?.data?.message || 'Failed to update API access.');
    }
  };

  const handleNotificationToggle = async (field: string, value: boolean) => {
    setNotificationSettings(prev => ({ ...prev, [field]: value }));
    try {
      await apiClient.put('/notification/updateNotification', { field, value, userId: effectiveId });
      const name = field === 'isAdminWhatsAppEnable' ? 'WhatsApp' : field === 'isAdminEmailEnable' ? 'Email' : 'SMS';
      showToast('success', `${name} notification ${value ? 'enabled' : 'disabled'}.`);
    } catch {
      setNotificationSettings(prev => ({ ...prev, [field]: !value }));
      showToast('error', 'Failed to update notification.');
    }
  };

  const handleDeleteRateCard = async (rateId: string) => {
    if (!await appConfirm('Delete this rate card? This cannot be undone.')) return;
    setDeletingId(rateId);
    try {
      await apiClient.delete(`/saveRate/deleteRateCard/${rateId}`, { data: { userId: effectiveId } });
      showToast('success', 'Rate card deleted.');
      fetchRates(effectiveId);
    } catch {
      showToast('error', 'Failed to delete rate card.');
    } finally {
      setDeletingId(null);
    }
  };

  const Toggle = ({ on, onClick, disabled }: { on: boolean; onClick: () => void; disabled?: boolean }) => (
    <button
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      className={`w-9 h-5 rounded-full transition-colors relative flex items-center shrink-0 ${disabled ? 'opacity-40 cursor-not-allowed' : ''} ${on ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}
    >
      <div className={`w-4 h-4 rounded-full bg-white shadow-sm absolute transition-transform ${on ? 'translate-x-4' : 'translate-x-0.5'}`} />
    </button>
  );

  const isCompany = userData.gstin && userData.gstin !== '—';
  const userPlanName = userData.rateCard !== 'N/A' ? userData.rateCard : `${userData.name.replace(/\s+/g, '_')}_${userData.id}`;

  return (
    <AdminLayout>
      <Toast toast={toast} onClose={closeToast} />

      {/* Modals */}
      {showBankModal && <BankEditModal userId={effectiveId} onClose={() => setShowBankModal(false)} onSuccess={refreshUser} />}
      {showAadhaarModal && <AadhaarEditModal userId={effectiveId} onClose={() => setShowAadhaarModal(false)} onSuccess={refreshUser} />}
      {detailsModal === 'contact' && (
        <SellerDetailsModal userId={effectiveId} section="contact" title="Edit Email & Mobile" onClose={() => setDetailsModal(null)} onSuccess={() => { showToast('success', 'Details updated'); refreshUser(); }}
          note="The seller signs in with these. Their old email is told about the change."
          fields={[{ key: 'email', label: 'Email', value: userData.email }, { key: 'phoneNumber', label: 'Mobile Number', value: userData.phone, numeric: true, maxLength: 10 }]} />
      )}
      {detailsModal === 'pan' && (
        <SellerDetailsModal userId={effectiveId} section="pan" title="Edit PAN Details" onClose={() => setDetailsModal(null)} onSuccess={() => { showToast('success', 'PAN updated'); refreshUser(); }}
          note="Saved as entered, without an online check. The change is recorded against your account."
          fields={[{ key: 'number', label: 'PAN Number', value: userData.panNumber, upper: true, maxLength: 10 }, { key: 'name', label: 'Name as on PAN', value: userData.panName }]} />
      )}
      {detailsModal === 'gstVerify' && (
        <GstSwitchModal userId={effectiveId}
          current={{ gstin: userData.gstin, address: userData.address, city: userData.city, state: userData.state, pincode: userData.pincode }}
          onClose={() => setDetailsModal(null)}
          onSuccess={() => { showToast('success', 'Switched to verified GST details'); refreshUser(); }}
          onManual={() => setDetailsModal('gst')} />
      )}
      {detailsModal === 'gst' && (
        <SellerDetailsModal userId={effectiveId} section="gst" title="Edit GST Details" onClose={() => setDetailsModal(null)} onSuccess={() => { showToast('success', 'GST updated'); refreshUser(); }}
          note="Saved as entered, without an online check. The change is recorded against your account."
          fields={[
            { key: 'gstin', label: 'GSTIN', value: userData.gstin, upper: true, maxLength: 15 },
            { key: 'businessName', label: 'Business Name', value: userData.business },
            { key: 'address', label: 'Registered Address', value: userData.address },
            { key: 'city', label: 'City', value: userData.city },
            { key: 'state', label: 'State', value: userData.state },
            { key: 'pincode', label: 'Pincode', value: userData.pincode, numeric: true, maxLength: 6 },
          ]} />
      )}
      {showCODModal && <CODModal userId={effectiveId} onClose={() => setShowCODModal(false)} onSuccess={refreshUser} />}
      {showAssignModal && <AssignRateCardModal userId={effectiveId} userName={userData.name} rateCardType={assignRateCardType} onClose={() => setShowAssignModal(false)} onSuccess={() => { refreshUser(); fetchRates(effectiveId); setB2bRatesReload((n) => n + 1); }} />}
      {showUploadModal && <UploadRateCardModal userId={effectiveId} planName={userPlanName} onClose={() => setShowUploadModal(false)} onSuccess={() => fetchRates(effectiveId)} />}
      {showEditRateModal && editingRateCard && <EditRateCardModal card={editingRateCard} userId={effectiveId} onClose={() => { setShowEditRateModal(false); setEditingRateCard(null); }} onSuccess={() => { showToast('success', 'Rate updated and marked as custom for this seller.'); fetchRates(effectiveId); }} />}
      {showCreditModal && <CreditLimitModal userId={effectiveId} currentValue={userData.creditLimit} onClose={() => setShowCreditModal(false)} onSuccess={refreshUser} />}
      {showAccountTypeModal && <AccountTypeModal userId={effectiveId} current={userData.accountType} creditLimit={userData.creditLimit} onClose={() => setShowAccountTypeModal(false)} onSuccess={refreshUser} />}
      {showReferralModal && <UserPlanDialog userId={effectiveId} onClose={() => setShowReferralModal(false)} onSaved={name => setReferralPlanName(name)} />}
      {showKAMModal && <KAMModal userId={effectiveId} onClose={() => setShowKAMModal(false)} onSuccess={refreshUser} />}
      {showUpgradePlan && <UpgradePlanDialog onClose={() => setShowUpgradePlan(false)} />}
      {showAutoPlan && effectiveId && <SellerAutoPlanDialog userId={effectiveId} onClose={() => setShowAutoPlan(false)} />}
      {showPasswordModal && <ChangePasswordModal email={userData.email} onClose={() => setShowPasswordModal(false)} onSuccess={() => {}} />}

      {/* ── Mobile account header — banner with back, overlapping avatar, identity, wallet strip ── */}
      <div className="md:hidden -m-4 bg-white border-b border-[#E2E8F0]">
        <div className="h-[88px] bg-gradient-to-r from-[#00A86B] to-[#007A4D] relative">
          <button
            onClick={() => navigate(-1)}
            aria-label="Back"
            className="absolute top-3 left-3 w-8 h-8 rounded-full bg-white/15 text-white flex items-center justify-center active:bg-white/25"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="absolute -bottom-8 left-4">
            <div className="relative">
              <div className="w-[68px] h-[68px] rounded-full bg-gradient-to-br from-[#00A86B] to-[#007A4D] flex items-center justify-center border-[3px] border-white shadow-md overflow-hidden">
                {logoUrl ? (
                  <img src={logoUrl} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-[22px] font-semibold text-white leading-none select-none">
                    {(userData.name || '?').charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-0 right-0 w-6 h-6 bg-white border border-[#E2E8F0] rounded-full flex items-center justify-center shadow-sm active:bg-[#F8FAFC]"
                title="Change profile image"
                aria-label="Change profile image"
              >
                <Camera className="w-3 h-3 text-[#64748B]" />
              </button>
            </div>
          </div>
          {isAdminView && (
            <div className="absolute -bottom-7 right-4 flex items-center gap-3">
              <div className="flex flex-col items-center gap-1">
                <span className="text-[9px] font-semibold text-[#94A3B8] uppercase tracking-wide">Active</span>
                <Toggle on={isActive} onClick={handleToggle} />
              </div>
              <div className="flex flex-col items-center gap-1">
                <span className="text-[9px] font-semibold text-[#94A3B8] uppercase tracking-wide">KYC</span>
                <Toggle on={isKycVerified} onClick={handleKycToggle} />
              </div>
            </div>
          )}
        </div>

        <div className="pt-10 pb-4 px-4">
          <h1 className="text-[17px] font-bold text-[#0F172A] leading-tight truncate">{userData.name}</h1>
          <div className="mt-1 space-y-0.5">
            <p className="flex items-center gap-1.5 text-[12px] text-[#64748B] min-w-0">
              <Mail className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
              <span className="truncate">{userData.email}</span>
            </p>
            {userData.phone && (
              <p className="flex items-center gap-1.5 text-[12px] text-[#64748B]">
                <Phone className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                <span>{userData.phone}</span>
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap mt-2.5">
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${isActive ? 'text-[#00A86B] border-[#A7F3D0] bg-[#ECFDF5]' : 'text-[#EF4444] border-[#FECACA] bg-[#FEF2F2]'}`}>
              {isActive ? 'ACTIVE' : 'BLOCKED'}
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${isKycVerified ? 'text-[#10B981] border-[#A7F3D0] bg-[#ECFDF5]' : 'text-[#F59E0B] border-[#FDE68A] bg-[#FFFBEB]'}`}>
              {isKycVerified ? 'KYC VERIFIED' : 'KYC PENDING'}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border border-[#E2E8F0] text-[#64748B] bg-[#F8FAFC]">
              {isCompany ? 'BUSINESS' : 'INDIVIDUAL'}
            </span>
          </div>

          {/* Wallet strip */}
          <div className="mt-3.5 grid grid-cols-2 rounded-xl bg-[#F8FAFC] divide-x divide-[#E2E8F0]">
            <div className="px-3.5 py-2.5 min-w-0">
              <p className="text-[11px] font-medium text-[#64748B]">Wallet Balance</p>
              <p className={`text-[15px] font-bold mt-0.5 truncate tabular-nums ${String(userData.balance).trim().startsWith('-') ? 'text-[#EF4444]' : 'text-[#0F172A]'}`}>{userData.balance}</p>
            </div>
            <div className="px-3.5 py-2.5 min-w-0">
              <p className="text-[11px] font-medium text-[#64748B]">On Hold</p>
              <p className="text-[15px] font-bold text-[#0F172A] mt-0.5 truncate tabular-nums">{fmtProfileCurrency(holdAmount)}</p>
            </div>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={e => {
            const file = e.target.files?.[0];
            if (file) setLogoUrl(URL.createObjectURL(file));
          }}
        />
      </div>

      <div className={`-mx-4 px-2 md:mx-0 md:-m-6 md:px-2 md:py-2 pt-4 pb-4 md:h-[calc(100vh-88px)] flex flex-col min-h-0 md:overflow-hidden`}>

        <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4 items-start flex-1 min-h-0">

          {/* ── Left Sidebar — desktop only; mobile uses the hero header above ── */}
          <div className="hidden lg:flex bg-white border border-[#E2E8F0] rounded-[12px] p-5 lg:sticky lg:top-0 flex-col gap-5 lg:max-h-full lg:overflow-y-auto no-scrollbar">
            {/* Avatar + name */}
            <div className="flex flex-col items-center text-center gap-3">
              <div className="relative shrink-0">
                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#00A86B] to-[#007A4D] flex items-center justify-center border-4 border-white shadow-sm overflow-hidden">
                  {logoUrl ? (
                    <img src={logoUrl} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-[24px] font-semibold text-white leading-none select-none">
                      {(userData.name || '?').charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) setLogoUrl(URL.createObjectURL(file));
                  }}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-0 right-0 w-6 h-6 bg-white border border-[#E2E8F0] rounded-full flex items-center justify-center shadow-sm hover:bg-[#F8FAFC] transition-colors"
                  title="Change profile image"
                >
                  <Camera className="w-3 h-3 text-[#64748B]" />
                </button>
              </div>
              <div>
                <h1 className={`${TXT.title} text-[#0F172A]`}>{userData.name}</h1>
                <p className={`${TXT.value} text-[#64748B] mt-0.5`}>{userData.email}</p>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap justify-center">
                <span className={`px-2 py-0.5 rounded-full ${TXT.meta} border ${isActive ? 'text-[#00A86B] border-[#A7F3D0] bg-[#ECFDF5]' : 'text-[#EF4444] border-[#FECACA] bg-[#FEF2F2]'}`}>
                  {isActive ? 'ACTIVE' : 'BLOCKED'}
                </span>
                <span className={`px-2 py-0.5 rounded-full ${TXT.meta} border ${isKycVerified ? 'text-[#10B981] border-[#A7F3D0] bg-[#ECFDF5]' : 'text-[#F59E0B] border-[#FDE68A] bg-[#FFFBEB]'}`}>
                  {isKycVerified ? 'KYC VERIFIED' : 'KYC PENDING'}
                </span>
                <span className={`px-2 py-0.5 rounded-full ${TXT.meta} border border-[#E2E8F0] text-[#64748B] bg-[#F8FAFC]`}>
                  {isCompany ? 'BUSINESS' : 'INDIVIDUAL'}
                </span>
              </div>
            </div>

            <div className="h-px bg-[#E2E8F0]" />

            {/* Contact */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <Mail className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                <span className={`${TXT.value} text-[#1E293B] truncate`} title={userData.email}>{userData.email}</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0 ml-auto" />
              </div>
              <div className="flex items-center gap-2.5">
                <Phone className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                <span className={`${TXT.value} text-[#1E293B]`}>{userData.phone}</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0 ml-auto" />
              </div>
              <div className="flex items-center gap-2.5">
                <Building2 className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                <span className={`${TXT.value} text-[#1E293B] truncate`} title={userData.business}>{userData.business}</span>
              </div>
            </div>

            <div className="h-px bg-[#E2E8F0]" />

            {/* Wallet balance */}
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-[10px] p-3.5">
              <p className={`${TXT.label} text-[#94A3B8] mb-1`}>Available balance</p>
              <p className={`text-[14px] font-semibold text-[#0F172A] leading-tight`}>{userData.balance}</p>
              <p className={`${TXT.value} text-[#94A3B8] mt-1`}>Hold: {fmtProfileCurrency(holdAmount)}</p>
            </div>

            <div className="h-px bg-[#E2E8F0]" />

            {/* Quick toggles */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className={`${TXT.label} text-[#475569]`}>Account Active</span>
                <Toggle on={isActive} onClick={handleToggle} disabled={!isAdminView} />
              </div>
              <div className="flex items-center justify-between">
                <span className={`${TXT.label} text-[#475569]`}>KYC Verified</span>
                <Toggle on={isKycVerified} onClick={handleKycToggle} disabled={!isAdminView} />
              </div>
            </div>

            <div className="h-px bg-[#E2E8F0]" />

            <Field label="Joined" value={userData.regDate} />
          </div>

          {/* ── Right Content — tabs ── */}
          <div className="flex flex-col gap-3 md:gap-4 min-w-0 h-full min-h-0">
            {/* Tab bar — sticky segmented pills on mobile, inline row on desktop */}
            <div className="sticky top-0 z-10 md:static bg-[#F8FAFC] md:bg-white w-[calc(100%+1rem)] -mx-2 md:w-full md:mx-0 px-2 pt-2 pb-1 md:px-1.5 md:py-1.5 md:border md:border-[#E2E8F0] md:rounded-[12px] shrink-0">
              <div className="flex items-center gap-1.5 md:gap-1 overflow-x-auto no-scrollbar bg-white md:bg-transparent border border-[#E2E8F0] md:border-0 rounded-full md:rounded-none p-1 md:p-0 shadow-sm md:shadow-none">
                {TABS.filter(tab => tab.id !== 'webhook-history' || showWebhookHistory).map(tab => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex items-center gap-1.5 px-4 py-2.5 md:px-3.5 md:py-2 rounded-full md:rounded-[8px] text-[13px] md:text-[12px] font-semibold whitespace-nowrap transition-colors shrink-0 ${
                        active ? 'bg-[#00A86B] md:bg-[#ECFDF5] text-white md:text-[#00A86B]' : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" /> {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tab content */}
            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">

            {/* ── Overview ── */}
            {activeTab === 'overview' && (
              <div className="flex flex-col gap-4">
                <SectionCard icon={LayoutGrid} title="Account Summary">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-0 md:gap-y-4">
                    <Field label="User ID" value={userData.id} />
                    <Field label="Registration Date" value={userData.regDate} />
                    <Field label="Last Login" value={userData.lastLogin} />
                    <Field
                      label="KYC Status"
                      value={
                        <span className={`flex items-center gap-1 ${isKycVerified ? 'text-[#10B981]' : 'text-[#F59E0B]'}`}>
                          {isKycVerified ? 'Verified' : 'Pending'} {isKycVerified && <CheckCircle2 className="w-3.5 h-3.5" />}
                        </span>
                      }
                    />

                    <Field
                      label="COD Cycle"
                      value={userData.codPlan}
                      action={isAdminView ? <EditBtn onClick={() => setShowCODModal(true)} /> : undefined}
                    />

                    <Field
                      label="B2C Rate Card Plan"
                      value={userData.rateCard}
                      action={isAdminView
                        ? <EditBtn onClick={() => { setAssignRateCardType('B2C'); setShowAssignModal(true); }} />
                        : canUpgradePlan
                          ? <button onClick={() => setShowUpgradePlan(true)} className="ml-1 h-7 px-2.5 rounded-full border border-[#00A86B]/40 text-[11.5px] font-semibold text-[#00A86B] hover:bg-[#ECFDF5] whitespace-nowrap">Upgrade plan</button>
                          : undefined}
                    />

                    {isAdminView && (
                      <Field
                        label="Automatic Plan"
                        value="Recharge / shipment commitment"
                        action={<button onClick={() => setShowAutoPlan(true)} className="ml-1 h-7 px-2.5 rounded-full border border-[#E2E8F0] text-[11.5px] font-semibold text-[#475569] hover:border-[#00A86B]/40 hover:text-[#00A86B] whitespace-nowrap">Manage</button>}
                      />
                    )}

                    <Field
                      label="B2B Rate Card Plan"
                      value={userData.b2bRateCard}
                      action={isAdminView ? <EditBtn onClick={() => { setAssignRateCardType('B2B'); setShowAssignModal(true); }} /> : undefined}
                    />

                    {/* only sent by the backend while Wallet Recovery is switched on */}
                    {isAdminView && !!userData.accountType && (
                      <Field
                        label="Account Type"
                        value={userData.accountType === 'postpaid' ? 'Postpaid' : userData.accountType === 'prepaid' ? 'Prepaid' : '—'}
                        action={userData.accountType ? <EditBtn onClick={() => setShowAccountTypeModal(true)} /> : undefined}
                      />
                    )}

                    <Field
                      label="Credit Limit"
                      value={isAdminView && userData.accountType === 'prepaid'
                        ? <span>₹{money2(userData.creditLimit)} <span className="text-[#94A3B8] font-normal">(Prepaid: no credit limit)</span></span>
                        : `₹${money2(userData.creditLimit)}`}
                      action={isAdminView && userData.accountType !== 'prepaid' ? <EditBtn onClick={() => setShowCreditModal(true)} /> : undefined}
                    />

                    <Field label="Referral Code" value={userData.referralCode} />

                    {isAdminView && (
                      <Field
                        label="Referral Commission Plan"
                        value={referralPlanName || '—'}
                        action={<EditBtn onClick={() => setShowReferralModal(true)} />}
                      />
                    )}

                    <Field label="Total Orders" value={String(userData.orderCount)} />

                    {isAdminView && (
                      <div className="flex items-center justify-between gap-3 py-2.5 md:py-0 border-b border-[#F1F5F9] md:border-0 last:border-b-0">
                        <span className={`${TXT.label} text-[#94A3B8]`}>Password</span>
                        <button
                          onClick={() => setShowPasswordModal(true)}
                          className={`${TXT.value} text-[#00A86B] flex items-center gap-1 w-fit shrink-0`}
                        >
                          <Settings className="w-3.5 h-3.5" /> Change Password
                        </button>
                      </div>
                    )}
                  </div>
                </SectionCard>

                <SectionCard icon={MapPin} title="Address Details">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-0 md:gap-y-4">
                    <div className="col-span-2 md:col-span-3"><Field label="Address" value={userData.address} /></div>
                    <Field label="City" value={userData.city} />
                    <Field label="State" value={<span className="uppercase">{userData.state}</span>} />
                    <Field label="Pincode" value={userData.pincode} />
                    <Field label="Country" value={userData.country} />
                    <Field label="GSTIN" value={userData.gstin} />
                  </div>
                </SectionCard>

                <SectionCard
                  icon={ShieldCheck}
                  title="KAM Details"
                  action={isAdminView ? <EditBtn onClick={() => setShowKAMModal(true)} /> : undefined}
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-0 md:gap-y-4">
                    <Field label="Name" value={userData.kamName} />
                    <Field label="Email" value={userData.kamEmail} />
                    <Field label="Phone" value={userData.kamPhone} />
                  </div>
                </SectionCard>
              </div>
            )}

            {/* ── KYC & Documents ── seller side: the full KYC flow; admin side: the seller's details */}
            {activeTab === 'kyc' && !isAdminView && (
              <AdminKYC embedded />
            )}
            {activeTab === 'kyc' && isAdminView && (
              <div className="flex flex-col gap-4">
                <SectionCard icon={Mail} title="Email & Mobile" action={<EditBtn onClick={() => setDetailsModal('contact')} />}>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0 md:gap-y-4">
                    <Field label="Email" value={userData.email} />
                    <Field label="Mobile Number" value={userData.phone} />
                  </div>
                </SectionCard>

                <SectionCard
                  icon={IdCard}
                  title="Aadhar Details"
                  action={isAdminView ? <EditBtn onClick={() => setShowAadhaarModal(true)} /> : undefined}
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0 md:gap-y-4">
                    <Field label="Name" value={userData.aadharName} />
                    <Field label="Aadhar Number" value={userData.aadhaar} />
                    <Field label="State" value={userData.aadharState} />
                    <Field label="Address" value={userData.aadharAddress} />
                  </div>
                </SectionCard>

                <SectionCard icon={FileText} title="PAN Details" action={<EditBtn onClick={() => setDetailsModal('pan')} />}>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0 md:gap-y-4">
                    <Field label="PAN Number" value={userData.panNumber} />
                    <Field label="Name" value={userData.panName} />
                    <Field label="Type" value={userData.panType} />
                    <Field label="PAN Ref ID" value={userData.panRefId} />
                  </div>
                </SectionCard>

                <SectionCard icon={Building2} title="GST Details" action={<EditBtn onClick={() => setDetailsModal('gstVerify')} />}>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0 md:gap-y-4">
                    <Field label="GSTIN" value={userData.gstin} />
                    <Field label="Company Name" value={userData.business} />
                  </div>
                </SectionCard>
              </div>
            )}

            {/* ── Bank & Payout ── */}
            {activeTab === 'bank' && (
              <SectionCard
                icon={Landmark}
                title="Bank Details"
                action={isAdminView ? <EditBtn onClick={() => setShowBankModal(true)} /> : undefined}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0 md:gap-y-4">
                  <Field label="Bank Name" value={userData.bankName} />
                  <Field label="Account Number" value={<RevealValue value={userData.accountNumber} label="Account Number" />} />
                  <Field label="Account Holder" value={userData.beneficiaryName || userData.name} />
                  <Field label="IFSC" value={userData.ifsc} />
                  <div className="md:col-span-2"><Field label="Branch Name" value={userData.branchName} /></div>
                </div>
              </SectionCard>
            )}

            {/* ── Rate Cards ── */}
            {activeTab === 'rates' && (
              <SectionCard icon={CreditCard} title={isCargo ? 'B2B Rate Card' : 'Rate Card Management'}>
                {/* Toolbar — wraps cleanly on mobile instead of squeezing into one row.
                    B2C panel: B2C rate card only; Cargo panel: B2B rate card only (never mixed). */}
                <div className="flex flex-wrap items-center gap-2 mb-4">
                  {isAdminView && !isCargo && (
                    <>
                      <button
                        onClick={() => { setAssignRateCardType('B2C'); setShowAssignModal(true); }}
                        className="flex-1 md:flex-none min-w-[110px] text-[12px] font-semibold text-[#00A86B] px-3 py-2 md:py-1.5 rounded-full md:rounded-lg border border-[#00A86B] hover:bg-[#ECFDF5] transition-colors text-center"
                      >
                        Assign B2C
                      </button>
                      <button
                        onClick={() => setShowUploadModal(true)}
                        className="flex-1 md:flex-none min-w-[110px] text-[12px] font-semibold text-white px-3 py-2 md:py-1.5 rounded-full md:rounded-lg bg-[#00A86B] hover:bg-[#008F5C] flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5" /> Upload
                      </button>
                    </>
                  )}
                  {isAdminView && isCargo && (
                    <button
                      onClick={() => { setAssignRateCardType('B2B'); setShowAssignModal(true); }}
                      className="flex-1 md:flex-none min-w-[110px] text-[12px] font-semibold text-[#00A86B] px-3 py-2 md:py-1.5 rounded-full md:rounded-lg border border-[#00A86B] hover:bg-[#ECFDF5] transition-colors text-center"
                    >
                      Assign B2B
                    </button>
                  )}
                  <button
                    onClick={() => (isCargo ? setB2bRatesReload((n) => n + 1) : fetchRates(effectiveId))}
                    className="text-[12px] font-semibold text-[#64748B] px-3 py-2 md:py-1.5 rounded-full md:rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] transition-colors shrink-0 ml-auto md:ml-0"
                  >
                    Refresh
                  </button>
                </div>

                {isCargo ? (
                  <B2BRateCards userId={isAdminView ? effectiveId : undefined} reloadKey={b2bRatesReload} />
                ) : (
                <>
                {/* Desktop — table */}
                <div className="hidden md:block overflow-x-auto border border-[#E2E8F0] rounded-[10px]">
                  <table className="w-full text-center border-collapse">
                    <thead>
                      <tr className="bg-[#E6F9F2] border-b border-[#E2E8F0]">
                        {['Provider', 'Service', 'Mode', 'Weight', 'Zone A', 'Zone B', 'Zone C', 'Zone D', 'Zone E', 'COD', ...(isAdminView ? ['Action'] : [])].map(h => (
                          <th key={h} className={`px-3 py-2.5 ${TXT.label} text-[#64748B] whitespace-nowrap`}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rateLoading ? (
                        <tr>
                          <td colSpan={isAdminView ? 11 : 10} className={`py-10 text-[#94A3B8] ${TXT.value}`}>Loading rate cards…</td>
                        </tr>
                      ) : rates.length > 0 ? (
                        rates.map((card: any, i: number) => (
                          <React.Fragment key={i}>
                            <tr className="border-b border-[#F1F5F9] text-[#374151]">
                              <td className={`px-3 py-2 ${TXT.value}`} rowSpan={2}>
                                <span className="inline-flex items-center gap-1.5">{card.courierProviderName}{card.isCustomRate && <span className="text-[9px] font-bold bg-[#ECFDF5] text-[#00A86B] border border-[#A7F3D0] px-1.5 py-0.5 rounded-full flex-shrink-0">Custom</span>}</span>
                              </td>
                              <td className={`px-3 py-2 ${TXT.value}`} rowSpan={2}>{card.courierServiceName}</td>
                              <td className={`px-3 py-2 ${TXT.value}`} rowSpan={2}>{card.mode}</td>
                              <td className={`px-3 py-2 ${TXT.value} text-[#94A3B8]`}>Basic: {card.weightPriceBasic?.[0]?.weight}gm</td>
                              <td className={`px-3 py-2 ${TXT.value}`}>{fmtProfileCurrency(Number(card.weightPriceBasic?.[0]?.zoneA) || 0)}</td>
                              <td className={`px-3 py-2 ${TXT.value}`}>{fmtProfileCurrency(Number(card.weightPriceBasic?.[0]?.zoneB) || 0)}</td>
                              <td className={`px-3 py-2 ${TXT.value}`}>{fmtProfileCurrency(Number(card.weightPriceBasic?.[0]?.zoneC) || 0)}</td>
                              <td className={`px-3 py-2 ${TXT.value}`}>{fmtProfileCurrency(Number(card.weightPriceBasic?.[0]?.zoneD) || 0)}</td>
                              <td className={`px-3 py-2 ${TXT.value}`}>{fmtProfileCurrency(Number(card.weightPriceBasic?.[0]?.zoneE) || 0)}</td>
                              <td className={`px-3 py-2 ${TXT.value}`} rowSpan={2}>{fmtProfileCurrency(Number(card.codCharge) || 0)} / {card.codPercent}%</td>
                              {isAdminView && (
                                <td className={`px-3 py-2`} rowSpan={2}>
                                  <div className="flex items-center justify-center gap-2">
                                    <button
                                      onClick={() => { setEditingRateCard(card); setShowEditRateModal(true); }}
                                      className="text-[#00A86B] hover:text-[#007A4D] transition-colors"
                                      title="Edit rate card"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteRateCard(card._id)}
                                      disabled={deletingId === card._id}
                                      className="text-[#94A3B8] hover:text-[#EF4444] transition-colors disabled:opacity-40"
                                      title="Delete rate card"
                                    >
                                      {deletingId === card._id ? (
                                        <span className={`${TXT.meta} text-[#94A3B8]`}>…</span>
                                      ) : (
                                        <Trash2 className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                            <tr className="border-b border-[#F1F5F9] text-[#374151]">
                              <td className={`px-3 py-2 ${TXT.value} text-[#94A3B8]`}>Addl: {card.weightPriceAdditional?.[0]?.weight}gm</td>
                              <td className={`px-3 py-2 ${TXT.value}`}>{fmtProfileCurrency(Number(card.weightPriceAdditional?.[0]?.zoneA) || 0)}</td>
                              <td className={`px-3 py-2 ${TXT.value}`}>{fmtProfileCurrency(Number(card.weightPriceAdditional?.[0]?.zoneB) || 0)}</td>
                              <td className={`px-3 py-2 ${TXT.value}`}>{fmtProfileCurrency(Number(card.weightPriceAdditional?.[0]?.zoneC) || 0)}</td>
                              <td className={`px-3 py-2 ${TXT.value}`}>{fmtProfileCurrency(Number(card.weightPriceAdditional?.[0]?.zoneD) || 0)}</td>
                              <td className={`px-3 py-2 ${TXT.value}`}>{fmtProfileCurrency(Number(card.weightPriceAdditional?.[0]?.zoneE) || 0)}</td>
                            </tr>
                          </React.Fragment>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={isAdminView ? 11 : 10} className={`py-10 text-[#94A3B8] ${TXT.value}`}>No rate cards found for this user.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile — stacked rate cards */}
                <div className="md:hidden flex flex-col gap-2.5">
                  {rateLoading ? (
                    <p className="text-center text-[12px] text-[#94A3B8] py-10">Loading rate cards…</p>
                  ) : rates.length > 0 ? (
                    rates.map((card: any, i: number) => {
                      const zones = ['A', 'B', 'C', 'D', 'E'] as const;
                      return (
                        <div key={i} className="border border-[#E2E8F0] rounded-2xl overflow-hidden bg-white">
                          {/* Header */}
                          <div className="flex items-start justify-between gap-2 px-3 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0]">
                            <div className="min-w-0">
                              <p className="text-[13px] font-bold text-[#0F172A] truncate flex items-center gap-1.5">{card.courierProviderName}{card.isCustomRate && <span className="text-[9px] font-bold bg-[#ECFDF5] text-[#00A86B] border border-[#A7F3D0] px-1.5 py-0.5 rounded-full flex-shrink-0">Custom</span>}</p>
                              <p className="text-[11px] text-[#64748B] truncate">{card.courierServiceName} · {card.mode}</p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[11px] font-semibold text-[#00A86B] bg-[#ECFDF5] px-2 py-0.5 rounded-full whitespace-nowrap">
                                COD {fmtProfileCurrency(Number(card.codCharge) || 0)} / {card.codPercent}%
                              </span>
                              {isAdminView && (
                                <button
                                  onClick={() => { setEditingRateCard(card); setShowEditRateModal(true); }}
                                  className="text-[#00A86B] hover:text-[#007A4D] transition-colors shrink-0"
                                  title="Edit rate card"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {isAdminView && (
                                <button
                                  onClick={() => handleDeleteRateCard(card._id)}
                                  disabled={deletingId === card._id}
                                  className="text-[#94A3B8] hover:text-[#EF4444] transition-colors disabled:opacity-40 shrink-0"
                                  title="Delete rate card"
                                >
                                  {deletingId === card._id ? (
                                    <span className="text-[10px] font-semibold text-[#94A3B8]">…</span>
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Basic weight zones */}
                          <div className="px-3 pt-2.5">
                            <p className="text-[10px] font-semibold text-[#94A3B8] uppercase tracking-wide mb-1.5">
                              Basic · {card.weightPriceBasic?.[0]?.weight}gm
                            </p>
                            <div className="grid grid-cols-5 gap-1.5">
                              {zones.map(z => (
                                <div key={z} className="bg-[#F8FAFC] rounded-lg py-1.5 text-center">
                                  <p className="text-[9px] font-semibold text-[#94A3B8]">Zone {z}</p>
                                  <p className="text-[11px] font-bold text-[#0F172A] mt-0.5">{fmtProfileCurrency(Number(card.weightPriceBasic?.[0]?.[`zone${z}`]) || 0)}</p>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Additional weight zones */}
                          <div className="px-3 py-2.5">
                            <p className="text-[10px] font-semibold text-[#94A3B8] uppercase tracking-wide mb-1.5">
                              Additional · {card.weightPriceAdditional?.[0]?.weight}gm
                            </p>
                            <div className="grid grid-cols-5 gap-1.5">
                              {zones.map(z => (
                                <div key={z} className="bg-[#F8FAFC] rounded-lg py-1.5 text-center">
                                  <p className="text-[9px] font-semibold text-[#94A3B8]">Zone {z}</p>
                                  <p className="text-[11px] font-bold text-[#0F172A] mt-0.5">{fmtProfileCurrency(Number(card.weightPriceAdditional?.[0]?.[`zone${z}`]) || 0)}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p className="text-center text-[12px] text-[#94A3B8] py-10">No rate cards found for this user.</p>
                  )}
                </div>
                </>
                )}
              </SectionCard>
            )}

            {/* ── API & Notifications ── */}
            {activeTab === 'api' && (
              <div className="flex flex-col gap-4">
                {isCargo ? (
                /* Cargo panel = B2B only: the B2B switch, the B2B key, the B2B document and collection. Nothing of B2C here. */
                <SectionCard icon={Code2} title="B2B API Access">
                  <div className="flex flex-col md:gap-3.5">
                    <div className="flex justify-between items-center gap-3 py-2.5 md:py-0 border-b border-[#F1F5F9] md:border-0">
                      <span className={`${TXT.value} text-[#1E293B]`}>
                        B2B API Access
                        {b2bBlockedByAdmin && <span className={`${TXT.meta} text-red-500 ml-1`}>(turned off by admin)</span>}
                        {isAdminView && b2bAccess && !b2bAccess.b2bApiAccess && <span className={`${TXT.meta} text-[#94A3B8] ml-1`}>(seller has it off)</span>}
                      </span>
                      {/* own profile: your own B2B switch; admin viewing a seller: the admin's B2B switch. Separate from B2C. */}
                      <Toggle
                        on={b2bAccess ? (b2bBlockedByAdmin ? false : b2bAccess[b2bSwitchField]) : false}
                        onClick={handleB2BAccessToggle}
                        disabled={!b2bAccess || b2bBlockedByAdmin}
                      />
                    </div>
                    {b2bAccessError && <p className={`${TXT.value} text-red-500`}>{b2bAccessError}</p>}
                    <div className="flex justify-between items-center gap-3 py-2.5 md:py-0 border-b border-[#F1F5F9] md:border-0">
                      <span className={`${TXT.value} text-[#1E293B]`}>B2B API Key</span>
                      <span className="flex items-center gap-2 min-w-0">
                        <span className={`${TXT.value} ${b2bAccess?.key.exists ? 'text-[#64748B] font-mono' : 'text-[#94A3B8]'} truncate max-w-[220px]`} title={b2bAccess?.key.keyPreview || ''}>
                          {!b2bAccess ? '…' : b2bAccess.key.exists ? b2bAccess.key.keyPreview : 'Not generated'}
                        </span>
                        {!isAdminView && (
                          <button onClick={() => navigate('/user/settings/webhook')} title="Manage key & webhooks" className="text-[#00A86B] hover:opacity-80 transition-opacity shrink-0">
                            <ExternalLink className="w-4 h-4" />
                          </button>
                        )}
                      </span>
                    </div>
                    {b2bAccess?.key.exists && (
                      <div className="flex justify-between items-center gap-3 py-2.5 md:py-0 border-b border-[#F1F5F9] md:border-0">
                        <span className={`${TXT.value} text-[#1E293B]`}>Key last used</span>
                        <span className={`${TXT.value} text-[#64748B]`}>{b2bAccess.key.lastUsedAt ? new Date(b2bAccess.key.lastUsedAt).toLocaleString('en-IN') : 'Not used yet'}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center gap-3 py-2.5 md:py-0 border-b border-[#F1F5F9] md:border-0">
                      <span className={`${TXT.value} text-[#1E293B]`}>B2B API documentation <span className={`${TXT.meta} text-[#64748B]`}>(PDF)</span></span>
                      <button onClick={() => downloadB2B('pdf')} disabled={b2bDownload !== ''} title="Download" className="text-[#00A86B] hover:opacity-80 transition-opacity shrink-0 disabled:opacity-50">
                        {b2bDownload === 'pdf' ? <span className="inline-block w-4 h-4 border-2 border-[#00A86B] border-t-transparent rounded-full animate-spin" /> : <Download className="w-4 h-4" />}
                      </button>
                    </div>
                    <div className="flex justify-between items-center gap-3 py-2.5 md:py-0 last:border-b-0">
                      <span className={`${TXT.value} text-[#1E293B]`}>B2B Postman Collection</span>
                      <button onClick={() => downloadB2B('postman')} disabled={b2bDownload !== ''} title="Download" className="text-[#00A86B] hover:opacity-80 transition-opacity shrink-0 disabled:opacity-50">
                        {b2bDownload === 'postman' ? <span className="inline-block w-4 h-4 border-2 border-[#00A86B] border-t-transparent rounded-full animate-spin" /> : <Download className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </SectionCard>
                ) : (
                /* B2C panel = B2C only (unchanged): B2C documentation, B2C Postman, the B2C API Access switch */
                <SectionCard icon={Code2} title="API Access">
                  <div className="flex flex-col md:gap-3.5">
                    <div className="flex justify-between items-center gap-3 py-2.5 md:py-0 border-b border-[#F1F5F9] md:border-0">
                      <span className={`${TXT.value} text-[#1E293B]`}>Check latest API documentation</span>
                      <button onClick={openB2CDocs} className="text-[#00A86B] hover:opacity-80 transition-opacity shrink-0">
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex justify-between items-center gap-3 py-2.5 md:py-0 border-b border-[#F1F5F9] md:border-0">
                      <span className={`${TXT.value} text-[#1E293B]`}>Download Postman Collection <span className={`${TXT.meta} text-[#10B981]`}>(Recommended)</span></span>
                      <button onClick={downloadB2CPostman} disabled={b2cPostmanBusy} title="Download" className="text-[#00A86B] hover:opacity-80 transition-opacity shrink-0 disabled:opacity-50">
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex justify-between items-center gap-3 py-2.5 md:py-0 border-b border-[#F1F5F9] md:border-0">
                      <span className={`${TXT.value} text-[#1E293B]`}>
                        API Access
                        {apiBlockedByAdmin && <span className={`${TXT.meta} text-red-500 ml-1`}>(turned off by admin)</span>}
                        {isAdminView && apiAccess && !ownApiAccess && <span className={`${TXT.meta} text-[#94A3B8] ml-1`}>(seller has it off — the API works once the seller turns it on in their profile)</span>}
                      </span>
                      {/* admin viewing a seller: the admin's switch (adminApiAccess); own profile: the seller's own (apiAccess) */}
                      <Toggle
                        on={isAdminView ? apiAccess : (apiBlockedByAdmin ? false : ownApiAccess)}
                        onClick={handleApiToggle}
                        disabled={apiBlockedByAdmin}
                      />
                    </div>
                    {userData.publicKey && userData.publicKey !== '—' && (
                      <div className="flex justify-between items-center gap-3 py-2.5 md:py-0 border-b border-[#F1F5F9] md:border-0 last:border-b-0">
                        <span className={`${TXT.value} text-[#1E293B]`}>Public Key</span>
                        <span className={`${TXT.value} text-[#64748B] font-mono max-w-[180px] truncate`} title={userData.publicKey}>{userData.publicKey}</span>
                      </div>
                    )}
                  </div>
                </SectionCard>
                )}

                <SectionCard icon={Bell} title="Notification Preferences">
                  <div className="flex flex-col md:grid md:grid-cols-3 md:gap-4">
                    {[
                      { label: 'WhatsApp Notification', field: 'isAdminWhatsAppEnable' },
                      { label: 'Email Notification', field: 'isAdminEmailEnable' },
                      { label: 'SMS Notification', field: 'isAdminSMSEnable' },
                    ].map(({ label, field }) => (
                      <div key={field} className="flex justify-between items-center gap-3 py-2.5 md:py-0 border-b border-[#F1F5F9] md:border-0 last:border-b-0">
                        <span className={`${TXT.value} text-[#475569]`}>{label}</span>
                        <Toggle
                          on={!!(notificationSettings as any)[field]}
                          onClick={() => handleNotificationToggle(field, !(notificationSettings as any)[field])}
                        />
                      </div>
                    ))}
                  </div>
                </SectionCard>
              </div>
            )}

            {/* ── Webhook History (admin viewing a seller) ── */}
            {activeTab === 'webhook-history' && showWebhookHistory && <WebhookHistoryPushCard userId={mongoId} />}

            {/* ── Two-Factor Authentication ── */}
            {activeTab === 'two-factor' && (
              mongoId && mongoId !== currentUserId
                ? <TwoFactorAdminCard userId={mongoId} />
                : <TwoFactorPanel readOnly={isImpersonating} />
            )}
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
