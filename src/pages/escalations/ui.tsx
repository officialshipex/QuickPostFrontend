import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, Copy, MoreHorizontal } from 'lucide-react';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { useAdminTab } from '../../context/AdminUserContext';
import { SampleBadge } from '../kam/ui';
import type { Dept, Escalation, EscStatus, Person, Priority } from './types';
import { PRIORITY_META, STATUS_META, TONE_CLS, isActive, slaState } from './config';
import { escApi } from './escApi';

/** Softer surface for the escalation pages: no hard outline, just a light shadow. */
export const card = 'bg-white rounded-2xl shadow-[0_1px_2px_rgba(16,24,40,0.04),0_4px_14px_rgba(16,24,40,0.05)]';
export { fieldCls, labelCls, primaryBtn, ghostBtn, thCls, tdCls, tnum, useLoad, ErrorBox, Empty, Skel, TableSkeleton, Modal, Drawer, Field, Spinner, SampleBadge } from '../kam/ui';

/* ---------- access & permissions (UI side; the server enforces the same rules) ---------- */
export interface EscAccess {
  allowed: boolean; loading: boolean; owner: boolean; dept: Dept; me: Person;
  canExport: boolean; canBulk: boolean;
  canManage: (e: Escalation) => boolean;   // status changes, assignment within the case
  canTransfer: (e: Escalation) => boolean;
  canReopen: (e: Escalation) => boolean;    // others may only request reopening
  canAssignAnyone: boolean;
}
export function useEscAccess(): EscAccess {
  const { isAdmin, adminTab, isEmployee, isSalesEmployee, isKamEmployee, isTechSupport, isHrEmployee, loadingAdminTab, userName, employeeId, currentUserId } = useAdminTab();
  const owner = isAdmin && adminTab && !isEmployee;
  const dept: Dept = isKamEmployee ? 'KAM' : isSalesEmployee ? 'Sales' : isTechSupport ? 'Technical' : 'Operations';
  const allowed = !isHrEmployee && (owner || isKamEmployee || isSalesEmployee || (isEmployee && isAdmin && adminTab));
  const me = useMemo<Person>(() => ({ id: employeeId || currentUserId || 'me', name: userName || 'You', dept }), [employeeId, currentUserId, userName, dept]);
  useEffect(() => { escApi.setMe({ ...me, id: 'me' }); }, [me]); // sample store keys the signed-in person as "me"
  const ops = owner || dept === 'Operations';
  const own = (e: Escalation) => e.assignedDept === dept;
  return {
    allowed, loading: loadingAdminTab, owner, dept, me,
    canExport: ops || dept === 'Sales', canBulk: ops, canAssignAnyone: ops,
    canManage: e => ops || own(e),
    canTransfer: e => isActive(e.status) && (ops || own(e) || isMine(e)),
    canReopen: e => ops || own(e),
  };
}
/** The signed-in person (sample store and live ids). */
export const isMine = (e: Escalation) => e.raisedBy.id === 'me';
export const amAssigned = (e: Escalation) => e.assignedTo?.id === 'me';
export const amFollowing = (e: Escalation) => e.followers.includes('me');

export function EscPage({ title, actions, children, sample, back }: { title: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; sample?: boolean; back?: React.ReactNode }) {
  const { allowed, loading } = useEscAccess();
  return (
    <AdminLayout>
      {loading ? null : !allowed ? <Forbidden /> : (
        <div className="space-y-4">
          {back}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-[20px] md:text-[22px] font-semibold tracking-[-0.02em] text-[#0F172A] truncate">{title}</h1>
              {sample && <SampleBadge />}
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
      <h2 className="mt-3 text-[16px] font-semibold text-[#0F172A]">You don't have access to Escalations</h2>
      <p className="mt-1 text-[13px] text-[#64748B]">Escalations are available to the Operations, Sales, KAM and Technical teams.</p>
    </div>
  );
}

/* ---------- small display pieces ---------- */
export const StatusBadge = ({ s }: { s: EscStatus }) => (
  <span className={`inline-flex items-center h-[22px] px-2 rounded-md border text-[11.5px] font-semibold whitespace-nowrap ${TONE_CLS[STATUS_META[s].tone]}`}>{STATUS_META[s].label}</span>
);
export const PriorityMark = ({ p, withLabel = true }: { p: Priority; withLabel?: boolean }) => (
  <span className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold ${PRIORITY_META[p].text}`} title={`${PRIORITY_META[p].label} priority`}>
    <span className="w-1.5 h-1.5 rounded-full" style={{ background: PRIORITY_META[p].dot }} />{withLabel && PRIORITY_META[p].label}
  </span>
);
export function SlaText({ e, compact }: { e: Escalation; compact?: boolean }) {
  const s = slaState(e);
  const cls = s.tone === 'breach' ? 'text-[#B91C1C]' : s.tone === 'warn' ? 'text-[#B45309]' : s.tone === 'done' ? 'text-[#047857]' : 'text-[#334155]';
  return (
    <div className="leading-tight">
      <div className={`text-[12.5px] font-semibold whitespace-nowrap ${cls}`} style={{ fontVariantNumeric: 'tabular-nums' }}>{s.label}</div>
      {!compact && s.ackLabel && <div className="text-[11px] text-[#B45309] mt-0.5 whitespace-nowrap">{s.ackLabel}</div>}
    </div>
  );
}

export function CopyBtn({ text, label = 'Copy', className = '' }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" aria-label={`${label} ${text}`} title={label}
      onClick={ev => { ev.stopPropagation(); ev.preventDefault(); navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1200); }); }}
      className={`w-6 h-6 rounded-md inline-flex items-center justify-center text-[#94A3B8] hover:text-[#00A86B] hover:bg-[#F1F5F9] ${className}`}>
      {done ? <Check className="w-3.5 h-3.5 text-[#00A86B]" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
}

/** Three-dot menu rendered in a portal so table overflow never clips it. */
export function DotMenu({ items, label = 'Actions' }: { items: { label: string; onClick: () => void; hidden?: boolean; danger?: boolean; icon?: React.ElementType }[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null); const menu = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0, up: false });
  const vis = items.filter(i => !i.hidden);
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect(); const h = Math.min(vis.length * 34 + 10, 380);
    const up = r.bottom + h > window.innerHeight - 8;
    setPos({ top: up ? r.top - h - 4 : r.bottom + 4, left: Math.max(8, r.right - 210), up });
  }, [open, vis.length]);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    const s = () => setOpen(false);
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k); window.addEventListener('scroll', s, true);
    setTimeout(() => menu.current?.querySelector<HTMLButtonElement>('button')?.focus(), 0);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); window.removeEventListener('scroll', s, true); };
  }, [open]);
  if (!vis.length) return null;
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault(); const b = [...(menu.current?.querySelectorAll('button') ?? [])]; const i = b.indexOf(document.activeElement as HTMLButtonElement);
    b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length]?.focus();
  };
  return (
    <>
      <button ref={btn} type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={e => { e.stopPropagation(); setOpen(o => !o); }}
        className={`w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] ${open ? 'bg-[#F1F5F9] text-[#0F172A]' : ''}`}>
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {open && createPortal(
        <div ref={menu} role="menu" onKeyDown={onKey} style={{ top: pos.top, left: pos.left }}
          className="fixed z-[130] w-[210px] max-h-[380px] overflow-y-auto py-1 bg-white rounded-xl border border-[#EEF2F6] shadow-[0_10px_30px_rgba(15,23,42,0.14)]">
          {vis.map(i => (
            <button key={i.label} role="menuitem" type="button" onClick={e => { e.stopPropagation(); setOpen(false); i.onClick(); }}
              className={`flex items-center gap-2 w-full text-left px-3 h-[34px] text-[12.5px] hover:bg-[#F8FAFC] focus:bg-[#F8FAFC] focus:outline-none ${i.danger ? 'text-[#B91C1C]' : 'text-[#334155]'}`}>
              {i.icon && <i.icon className="w-3.5 h-3.5 text-[#94A3B8]" />}{i.label}
            </button>
          ))}
        </div>, document.body)}
    </>
  );
}

/** Compact select used in the filter row. */
export const FilterSelect = ({ value, onChange, label, children, className = '' }: { value: string; onChange: (v: string) => void; label: string; children: React.ReactNode; className?: string }) => (
  <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}
    className={`h-9 pl-3 pr-8 rounded-full border text-[12.5px] font-medium bg-white focus:outline-none focus:border-[#00A86B] ${value ? 'border-[#00A86B]/50 text-[#0F172A]' : 'border-[#E2E8F0] text-[#475569]'} ${className}`}>
    {children}
  </select>
);

export const istLocal = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null);
export const Avatar = ({ name, size = 7 }: { name: string; size?: number }) => (
  <span style={{ width: size * 4, height: size * 4 }} className={`shrink-0 rounded-full bg-[#F1F5F9] text-[#475569] text-[11px] font-semibold inline-flex items-center justify-center`}>
    {name.split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase()}
  </span>
);
