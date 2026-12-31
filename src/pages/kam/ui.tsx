import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, FlaskConical, Inbox, Loader2, MessageCircle, Phone, RefreshCw, X } from 'lucide-react';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { useAdminTab } from '../../context/AdminUserContext';
import type { DateRange, Disposition, EscalationStatus, FollowUp, KamSeller, Priority, RequestStatus } from './types';
import { CATEGORY_META, HEALTH_META } from './rules';

/* Shared building blocks for the KAM pages — same tokens as the rest of the admin panel (salesUi.ts, dashboard cards). */

export const card = 'bg-white rounded-2xl border border-[#EEF2F6] shadow-[0_1px_2px_rgba(16,24,40,0.04),0_2px_8px_rgba(16,24,40,0.05)]';
export const fieldCls = 'w-full h-10 px-3.5 rounded-xl border border-[#E2E8F0] text-[13px] text-[#0F172A] bg-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B] focus:ring-1 focus:ring-[#00A86B]';
export const labelCls = 'block text-[12px] font-semibold text-[#475569] mb-1.5';
export const primaryBtn = 'h-9 px-4 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[13px] font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1.5';
export const ghostBtn = 'h-9 px-3.5 rounded-full border border-[#E2E8F0] bg-white text-[13px] font-semibold text-[#475569] hover:border-[#00A86B]/40 hover:text-[#00A86B] inline-flex items-center justify-center gap-1.5 disabled:opacity-50';
export const thCls = 'px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B] whitespace-nowrap';
export const tdCls = 'px-3 py-3 align-top text-[13px] text-[#334155]';
export const tnum = { fontVariantNumeric: 'tabular-nums' } as const;

/* ---------- access ---------- */
/** KAM pages: KAM employees and the owner (read-only preview). Everyone else gets a 403. */
export function useKamAccess() {
  const { isKamEmployee, isEmployee, isAdmin, adminTab, loadingAdminTab, userName } = useAdminTab();
  const owner = isAdmin && adminTab && !isEmployee;
  return { allowed: isKamEmployee || owner, isKam: isKamEmployee, owner, loading: loadingAdminTab, userName };
}

export function KamPage({ title, subtitle, actions, children, sample, ownerOnly }: {
  title: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode; sample?: boolean; ownerOnly?: boolean;
}) {
  const { allowed, owner, loading } = useKamAccess();
  const ok = ownerOnly ? owner : allowed;
  return (
    <AdminLayout>
      {loading ? null : !ok ? <Forbidden /> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-[20px] md:text-[22px] font-semibold tracking-[-0.02em] text-[#0F172A]">{title}</h1>
                {sample && <SampleBadge />}
              </div>
              {subtitle && <p className="text-[13px] text-[#64748B] mt-0.5">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
          {children}
        </div>
      )}
    </AdminLayout>
  );
}

function Forbidden() {
  return (
    <div className={`${card} max-w-lg mx-auto mt-16 p-8 text-center`}>
      <div className="w-11 h-11 mx-auto rounded-xl bg-[#F1F5F9] text-[#475569] flex items-center justify-center"><AlertTriangle className="w-5 h-5" /></div>
      <h2 className="mt-3 text-[16px] font-semibold text-[#0F172A]">You don't have access to this page</h2>
      <p className="mt-1 text-[13px] text-[#64748B]">The KAM panel is available to Key Account Managers and the account owner.</p>
    </div>
  );
}

export function SampleBadge() {
  return (
    <span title="The KAM backend is not connected yet. These figures are development sample data, not live numbers."
      className="inline-flex items-center gap-1 h-6 px-2 rounded-md bg-[#FFFBEB] border border-[#FDE68A] text-[11px] font-semibold text-[#92400E]">
      <FlaskConical className="w-3 h-3" /> Sample data
    </span>
  );
}

/* ---------- data loading ---------- */
export function useLoad<T>(fn: () => Promise<{ data: T; sample: boolean }>, deps: unknown[]) {
  const [state, set] = useState<{ data: T | null; sample: boolean; loading: boolean; error: string | null }>({ data: null, sample: false, loading: true, error: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    set(s => ({ ...s, loading: true, error: null }));
    fn().then(r => live && set({ data: r.data, sample: r.sample, loading: false, error: null }))
      .catch(e => live && set(s => ({ ...s, loading: false, error: e?.response?.data?.message || e?.message || 'Could not load data' })));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick(t => t + 1) };
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className={`${card} p-6 flex flex-col items-center text-center`}>
      <AlertTriangle className="w-5 h-5 text-[#B45309]" />
      <p className="mt-2 text-[13px] text-[#334155]">{message}</p>
      <button onClick={onRetry} className={`${ghostBtn} mt-3`}><RefreshCw className="w-3.5 h-3.5" /> Retry</button>
    </div>
  );
}

export function Empty({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="py-12 flex flex-col items-center text-center">
      <div className="w-11 h-11 rounded-xl bg-[#F1F5F9] text-[#64748B] flex items-center justify-center"><Inbox className="w-5 h-5" /></div>
      <p className="mt-3 text-[14px] font-semibold text-[#0F172A]">{title}</p>
      {hint && <p className="mt-0.5 text-[12.5px] text-[#64748B] max-w-sm">{hint}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export const Skel = ({ className = '' }: { className?: string }) => <div className={`animate-pulse rounded-lg bg-[#F1F5F9] ${className}`} />;
export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return <div className="p-4 space-y-3">{Array.from({ length: rows }).map((_, i) => <Skel key={i} className="h-10 w-full" />)}</div>;
}

/* ---------- cards & chips ---------- */
/** Accent stat card — same anatomy as the dashboard "Action Needed" cards (3px coloured left bar). */
export function StatCard({ label, value, sub, accent = '#00A86B', to, onClick, active }: {
  label: string; value: React.ReactNode; sub?: React.ReactNode; accent?: string; to?: string; onClick?: () => void; active?: boolean;
}) {
  const body = (
    <>
      <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full" style={{ backgroundColor: accent }} />
      <div className="text-[12.5px] font-medium text-[#64748B] truncate">{label}</div>
      <div className="mt-1 text-[22px] leading-7 font-semibold tracking-[-0.02em] text-[#0F172A]" style={tnum}>{value}</div>
      {sub != null && <div className="mt-0.5 text-[12px] text-[#64748B] truncate">{sub}</div>}
    </>
  );
  const cls = `relative block text-left w-full pl-5 pr-4 py-3.5 ${card} transition-[border-color,box-shadow] duration-200 ${to || onClick ? 'hover:border-[#D5DEE8] hover:shadow-[0_2px_10px_rgba(16,24,40,0.07)] cursor-pointer' : ''} ${active ? '!border-[#00A86B]/50 ring-1 ring-[#00A86B]/20' : ''}`;
  if (to) return <Link to={to} className={cls}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cls}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

/** ▲ / ▼ change vs previous period, with the absolute difference. `goodWhenUp=false` for RTO-type metrics. */
export function Delta({ cur, prev, goodWhenUp = true, fmt = (n: number) => n.toLocaleString('en-IN'), points }: {
  cur: number; prev: number; goodWhenUp?: boolean; fmt?: (n: number) => string; points?: boolean;
}) {
  if (!prev && !points) return <span className="text-[#94A3B8]">No previous data</span>;
  const diff = cur - prev;
  const p = points ? diff : (diff / prev) * 100;
  const up = diff >= 0; const good = up === goodWhenUp;
  return (
    <span className={good ? 'text-[#047857]' : 'text-[#B91C1C]'} style={tnum}>
      {up ? '▲' : '▼'} {Math.abs(p).toFixed(1)}{points ? ' pts' : '%'} <span className="text-[#94A3B8]">({up ? '+' : '−'}{fmt(Math.abs(diff))})</span>
    </span>
  );
}

export function HealthChip({ h, withReason }: { h: KamSeller['health']; withReason?: boolean }) {
  const m = HEALTH_META[h.status];
  return (
    <div className="min-w-0">
      <span className={`inline-flex items-center gap-1.5 h-6 px-2 rounded-md text-[11.5px] font-semibold ${m.chip}`} title={h.reason}>
        <span className={`w-1.5 h-1.5 rounded-full ${m.dot}`} />{m.label}
      </span>
      {withReason && <div className="mt-1 text-[11.5px] text-[#64748B] leading-4 max-w-[220px]">{h.reason}</div>}
    </div>
  );
}
export const CategoryChip = ({ c }: { c: KamSeller['category'] }) => (
  <span className={`inline-flex items-center h-5 px-1.5 rounded text-[10.5px] font-semibold uppercase tracking-[0.04em] ${CATEGORY_META[c].chip}`}>{CATEGORY_META[c].label}</span>
);

const PRIORITY_CLS: Record<Priority, string> = {
  low: 'bg-[#F1F5F9] text-[#475569]', medium: 'bg-[#F0FDFA] text-[#0F766E]', high: 'bg-[#FFFBEB] text-[#B45309]', critical: 'bg-[#FEF2F2] text-[#B91C1C]',
};
export const PriorityChip = ({ p }: { p: Priority }) => (
  <span className={`inline-flex items-center h-6 px-2 rounded-md text-[11.5px] font-semibold capitalize ${PRIORITY_CLS[p]}`}>{p}</span>
);

const STATUS_CLS: Record<string, string> = {
  open: 'bg-[#FFFBEB] text-[#B45309]', assigned: 'bg-[#F1F5F9] text-[#334155]', in_progress: 'bg-[#F0FDFA] text-[#0F766E]',
  awaiting_seller: 'bg-[#FFF7ED] text-[#C2410C]', awaiting_courier: 'bg-[#FFF7ED] text-[#C2410C]', resolved: 'bg-[#ECFDF5] text-[#047857]',
  closed: 'bg-[#E2E8F0] text-[#334155]', reopened: 'bg-[#FEF2F2] text-[#B91C1C]',
  pending: 'bg-[#FFFBEB] text-[#B45309]', under_review: 'bg-[#F0FDFA] text-[#0F766E]', approved: 'bg-[#ECFDF5] text-[#047857]',
  rejected: 'bg-[#FEF2F2] text-[#B91C1C]', expired: 'bg-[#E2E8F0] text-[#475569]', completed: 'bg-[#ECFDF5] text-[#047857]',
};
export const StatusChip = ({ s }: { s: EscalationStatus | RequestStatus | string }) => (
  <span className={`inline-flex items-center h-6 px-2 rounded-md text-[11.5px] font-semibold capitalize whitespace-nowrap ${STATUS_CLS[s] || 'bg-[#F1F5F9] text-[#475569]'}`}>{s.replace(/_/g, ' ')}</span>
);

/** Tabs in the admin-panel pill style, with a count. */
export function Tabs<K extends string>({ tabs, value, onChange }: { tabs: { key: K; label: string; count?: number }[]; value: K; onChange: (k: K) => void }) {
  return (
    <div className="flex gap-1 p-1 rounded-full bg-[#F1F5F9] w-fit max-w-full overflow-x-auto">
      {tabs.map(t => {
        const on = t.key === value;
        return (
          <button key={t.key} onClick={() => onChange(t.key)}
            className={`h-8 px-3.5 rounded-full text-[12.5px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${on ? 'bg-white text-[#0F172A] shadow-[0_1px_2px_rgba(16,24,40,0.08)]' : 'text-[#64748B] hover:text-[#0F172A]'}`}>
            {t.label}
            {t.count != null && <span className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] leading-5 ${on ? 'bg-[#00A86B] text-white' : 'bg-white text-[#475569]'}`} style={tnum}>{t.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- date ranges (IST) ---------- */
const istDay = (d: Date) => new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function rangeFor(key: string, custom?: { from: string; to: string }): DateRange & { days: number } {
  const now = istDay(new Date()); const t = ymd(now);
  const back = (n: number) => { const d = new Date(now); d.setDate(d.getDate() - n); return ymd(d); };
  const span = (from: string, to: string) => Math.max(1, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400000) + 1);
  switch (key) {
    case 'today': return { key, label: 'Today', from: t, to: t, days: 1 };
    case 'yesterday': return { key, label: 'Yesterday', from: back(1), to: back(1), days: 1 };
    case '7d': return { key, label: 'Last 7 days', from: back(6), to: t, days: 7 };
    case 'month': { const f = ymd(new Date(now.getFullYear(), now.getMonth(), 1)); return { key, label: 'This month', from: f, to: t, days: span(f, t) }; }
    case 'lastMonth': { const f = ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)); const e = ymd(new Date(now.getFullYear(), now.getMonth(), 0)); return { key, label: 'Last month', from: f, to: e, days: span(f, e) }; }
    case 'custom': if (custom?.from && custom?.to) return { key, label: 'Custom', from: custom.from, to: custom.to, days: span(custom.from, custom.to) }; return rangeFor('30d');
    default: return { key: '30d', label: 'Last 30 days', from: back(29), to: t, days: 30 };
  }
}
export const RANGE_KEYS = [['today', 'Today'], ['yesterday', 'Yesterday'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['month', 'This month'], ['lastMonth', 'Last month'], ['custom', 'Custom']] as const;

export function RangePicker({ value, onChange, custom, onCustom }: { value: string; onChange: (k: string) => void; custom: { from: string; to: string }; onCustom: (c: { from: string; to: string }) => void }) {
  return (
    <div className="flex items-center gap-2">
      <select value={value} onChange={e => onChange(e.target.value)} className={`${fieldCls} !h-9 !w-auto !rounded-full pr-8`}>
        {RANGE_KEYS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      {value === 'custom' && (
        <>
          <input type="date" value={custom.from} max={custom.to || undefined} onChange={e => onCustom({ ...custom, from: e.target.value })} className={`${fieldCls} !h-9 !w-auto !rounded-full`} />
          <input type="date" value={custom.to} min={custom.from || undefined} onChange={e => onCustom({ ...custom, to: e.target.value })} className={`${fieldCls} !h-9 !w-auto !rounded-full`} />
        </>
      )}
    </div>
  );
}

/* ---------- overlays ---------- */
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[120] flex items-center justify-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[#0F172A]/40" onClick={onClose} />
          <motion.div role="dialog" aria-modal="true" aria-label={title}
            initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }} transition={{ duration: 0.18 }}
            className={`relative w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-[0_20px_50px_rgba(15,23,42,0.2)]`}>
            <div className="flex items-center justify-between px-5 h-14 border-b border-[#EEF2F6] shrink-0">
              <h3 className="text-[15px] font-semibold text-[#0F172A]">{title}</h3>
              <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full hover:bg-[#F1F5F9] flex items-center justify-center text-[#64748B]"><X className="w-4 h-4" /></button>
            </div>
            <div className="px-5 py-4 overflow-y-auto">{children}</div>
            {footer && <div className="px-5 py-3 border-t border-[#EEF2F6] flex justify-end gap-2 shrink-0">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>, document.body);
}

export function Drawer({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode }) {
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[110]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[#0F172A]/30" onClick={onClose} />
          <motion.aside initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ duration: 0.2 }}
            className="absolute right-0 top-0 h-full w-full max-w-[520px] bg-white shadow-[-12px_0_40px_rgba(15,23,42,0.12)] flex flex-col">
            <div className="flex items-center justify-between px-5 h-14 border-b border-[#EEF2F6] shrink-0">
              <div className="text-[15px] font-semibold text-[#0F172A] min-w-0 truncate">{title}</div>
              <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full hover:bg-[#F1F5F9] flex items-center justify-center text-[#64748B]"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">{children}</div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>, document.body);
}

export function Field({ label, required, children, error }: { label: string; required?: boolean; children: React.ReactNode; error?: string }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}{required && <span className="text-[#B91C1C]"> *</span>}</span>
      {children}
      {error && <span className="block mt-1 text-[11.5px] text-[#B91C1C]">{error}</span>}
    </label>
  );
}

export const Spinner = () => <Loader2 className="w-3.5 h-3.5 animate-spin" />;

/** Call / WhatsApp links. Calls go through the phone's dialer (the in-app dialer logs them once the backend is live). */
export function ContactActions({ phone, compact }: { phone: string; compact?: boolean }) {
  const sz = compact ? 'w-7 h-7' : 'w-8 h-8';
  return (
    <div className="flex items-center gap-1.5">
      <a href={`tel:+91${phone}`} title="Call" aria-label="Call seller" className={`${sz} rounded-full border border-[#E2E8F0] text-[#475569] hover:text-[#00A86B] hover:border-[#00A86B]/40 flex items-center justify-center`}><Phone className="w-3.5 h-3.5" /></a>
      <a href={`https://wa.me/91${phone}`} target="_blank" rel="noreferrer" title="WhatsApp" aria-label="WhatsApp seller" className={`${sz} rounded-full border border-[#E2E8F0] text-[#475569] hover:text-[#00A86B] hover:border-[#00A86B]/40 flex items-center justify-center`}><MessageCircle className="w-3.5 h-3.5" /></a>
    </div>
  );
}

/* ---------- labels ---------- */
export const DISPOSITIONS: [Disposition, string][] = [
  ['connected', 'Connected'], ['not_answered', 'Not answered'], ['busy', 'Busy'], ['callback', 'Callback requested'], ['pricing', 'Pricing concern'],
  ['pickup_issue', 'Pickup issue'], ['delivery_issue', 'Delivery issue'], ['cod_concern', 'COD concern'], ['technical', 'Technical issue'],
  ['competitor', 'Shifted to competitor'], ['temp_inactive', 'Temporarily inactive'], ['closed', 'Business closed'], ['reactivated', 'Seller reactivated'], ['resolved', 'Issue resolved'],
];
export const FU_TYPE_LABEL: Record<FollowUp['type'], string> = {
  intro: 'Introduction', check_in: 'Check-in', volume_drop: 'Volume drop', issue: 'Issue', pricing: 'Pricing', reactivation: 'Reactivation', other: 'Other',
};
export const ESC_CATEGORIES = ['Pickup Delay', 'Delivery Delay', 'Fake Delivery Attempt', 'Incorrect Shipment Status', 'EDD Breach', 'Lost Shipment', 'Damaged Shipment',
  'RTO Concern', 'COD Remittance', 'Wallet Discrepancy', 'Weight Dispute', 'Pricing Issue', 'API Integration', 'Technical Issue', 'Other'];
export const DEPARTMENTS = ['Operations', 'Courier Relations', 'Finance', 'Billing', 'Tech', 'Support'];
export const REQUEST_TYPE_LABEL: Record<string, string> = {
  rate_card: 'Custom rate card', courier_pricing: 'Special courier pricing', cashback: 'Cashback', free_vas: 'Free VAS activation', early_cod: 'Early COD remittance', other: 'Other commercial benefit',
};

/** CSV download of the rows currently on screen (client-side; only what the KAM can already see). */
export function downloadCsv(name: string, header: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const blob = new Blob(['\ufeff' + [header, ...rows].map(r => r.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${name}.csv`; a.click(); URL.revokeObjectURL(a.href);
}
