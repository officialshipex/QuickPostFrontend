import React from 'react';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { useAdminTab } from '../../context/AdminUserContext';
import type { MetricSource } from './types';
import { TONE_CLS, type Tone } from './rules';
import { SampleBadge, card } from '../kam/ui';
import { AlertTriangle } from 'lucide-react';

/* HR pages reuse the admin-panel building blocks from the KAM module (cards, tables, tabs, modal, drawer…). */
export { card, fieldCls, labelCls, primaryBtn, ghostBtn, thCls, tdCls, tnum, useLoad, ErrorBox, Empty, Skel, TableSkeleton, StatCard, Tabs, Modal, Drawer, Field, Spinner, ContactActions, RangePicker, rangeFor, downloadCsv } from '../kam/ui';

/** HR pages: HR employees and the owner. Everyone else gets a 403. */
export function useHrAccess() {
  const { isHrEmployee, isEmployee, isAdmin, adminTab, loadingAdminTab, userName } = useAdminTab();
  const owner = isAdmin && adminTab && !isEmployee;
  return { allowed: isHrEmployee || owner, isHr: isHrEmployee, owner, loading: loadingAdminTab, userName };
}

export function HrPage({ title, subtitle, actions, children, sample, ownerOnly }: { title: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode; sample?: boolean; ownerOnly?: boolean }) {
  const { allowed, owner, loading } = useHrAccess();
  const ok = ownerOnly ? owner : allowed;
  return (
    <AdminLayout>
      {loading ? null : !ok ? (
        <div className={`${card} max-w-lg mx-auto mt-16 p-8 text-center`}>
          <div className="w-11 h-11 mx-auto rounded-xl bg-[#F1F5F9] text-[#475569] flex items-center justify-center"><AlertTriangle className="w-5 h-5" /></div>
          <h2 className="mt-3 text-[16px] font-semibold text-[#0F172A]">You don't have access to this page</h2>
          <p className="mt-1 text-[13px] text-[#64748B]">{ownerOnly ? 'HR monitoring is available to the account owner.' : 'The HR panel is available to the HR team and the account owner.'}</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2"><h1 className="text-[20px] md:text-[22px] font-semibold tracking-[-0.02em] text-[#0F172A]">{title}</h1>{sample && <SampleBadge />}</div>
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

export const Chip = ({ meta, className = '' }: { meta: { label: string; tone: Tone }; className?: string }) => (
  <span className={`inline-flex items-center h-6 px-2 rounded-md text-[11.5px] font-semibold whitespace-nowrap ${TONE_CLS[meta.tone]} ${className}`}>{meta.label}</span>
);

const SRC: Record<MetricSource, { label: string; cls: string; title: string }> = {
  system: { label: 'System', cls: 'bg-[#ECFDF5] text-[#047857]', title: 'System recorded from Quickpost CRM records' },
  integration: { label: 'Verified', cls: 'bg-[#F0FDFA] text-[#0F766E]', title: 'Integration verified (calling / messaging system)' },
  self: { label: 'Self reported', cls: 'bg-[#FFFBEB] text-[#B45309]', title: 'Entered by HR from the external platform; not independently verified' },
  pending: { label: 'Pending', cls: 'bg-[#F1F5F9] text-[#64748B]', title: 'Integration not connected yet — not available' },
};
export const SourceTag = ({ s }: { s: MetricSource }) => <span title={SRC[s].title} className={`inline-flex items-center h-5 px-1.5 rounded text-[10.5px] font-semibold uppercase tracking-[0.03em] ${SRC[s].cls}`}>{SRC[s].label}</span>;

export const Section = ({ title, hint, right, children }: { title: string; hint?: string; right?: React.ReactNode; children: React.ReactNode }) => (
  <section>
    <div className="flex items-baseline justify-between gap-2 mb-2"><div className="flex items-baseline gap-2"><h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#0F172A]">{title}</h2>{hint && <span className="text-[12px] text-[#94A3B8]">{hint}</span>}</div>{right}</div>
    {children}
  </section>
);
export const PanelTitle = ({ title, hint, right }: { title: string; hint?: string; right?: React.ReactNode }) => (
  <div className="flex items-start justify-between gap-2"><div><h3 className="text-[14px] font-semibold text-[#0F172A]">{title}</h3>{hint && <p className="text-[12px] text-[#94A3B8]">{hint}</p>}</div>{right}</div>
);
/** Small pill-styled select used in table toolbars */
export const MiniSelect = ({ value, onChange, children, label }: { value: string; onChange: (v: string) => void; children: React.ReactNode; label: string }) => (
  <select aria-label={label} value={value} onChange={e => onChange(e.target.value)} className="h-9 px-3 pr-8 rounded-full border border-[#E2E8F0] bg-white text-[12.5px] text-[#334155] focus:outline-none focus:border-[#00A86B]">{children}</select>
);
export const Avatar = ({ name }: { name: string }) => (
  <span className="w-8 h-8 rounded-full bg-[#ECFDF5] text-[#047857] text-[11.5px] font-semibold flex items-center justify-center shrink-0">{name.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase()}</span>
);
export const istInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export const todayYmd = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** Semicircle progress gauge (no speedometer component exists in Quickpost yet). value/max, coloured by pace. */
export function Gauge({ value, max, label, sub }: { value: number; max: number; label: string; sub?: string }) {
  const p = max > 0 ? Math.min(1, value / max) : 0;
  const r = 70, c = Math.PI * r;
  const color = p >= 0.75 ? '#00A86B' : p >= 0.4 ? '#F59E0B' : '#F97316';
  return (
    <div className="relative w-[190px] mx-auto" role="img" aria-label={`${label}: ${value} of ${max}`}>
      <svg viewBox="0 0 180 100" className="w-full">
        <path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke="#EEF2F6" strokeWidth="12" strokeLinecap="round" />
        <path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke={color} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} style={{ transition: 'stroke-dasharray .8s ease' }} />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <div className="text-[26px] leading-7 font-semibold tracking-[-0.02em] text-[#0F172A]" style={{ fontVariantNumeric: 'tabular-nums' }}>{Math.round(p * 100)}%</div>
        <div className="text-[11.5px] text-[#64748B]">{sub ?? `${value} of ${max}`}</div>
      </div>
    </div>
  );
}

/** Row action menu used by tables. */
export function ActionMenu({ items }: { items: { label: string; onClick: () => void; danger?: boolean; hidden?: boolean }[] }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, [open]);
  const vis = items.filter(i => !i.hidden);
  if (!vis.length) return null;
  return (
    <div ref={ref} className="relative inline-block">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)} className="h-8 px-3 rounded-full border border-[#E2E8F0] text-[12px] font-semibold text-[#475569] hover:border-[#00A86B]/40 hover:text-[#00A86B]">Actions</button>
      {open && (
        <div role="menu" className="absolute right-0 mt-1 z-30 min-w-[190px] py-1 bg-white rounded-xl border border-[#EEF2F6] shadow-[0_10px_30px_rgba(15,23,42,0.12)]">
          {vis.map(i => (
            <button key={i.label} role="menuitem" type="button" onClick={() => { setOpen(false); i.onClick(); }}
              className={`block w-full text-left px-3.5 py-2 text-[12.5px] hover:bg-[#F8FAFC] ${i.danger ? 'text-[#B91C1C]' : 'text-[#334155]'}`}>{i.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}
