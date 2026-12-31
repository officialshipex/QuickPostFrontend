import React, { useState, useEffect, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { AnnouncementBanner } from '../../components/announcements/AnnouncementBanner';
import { apiClient } from '../../services/apiClient';
import { getToken } from '../../utils/session';
import { useAdminTab } from '../../context/AdminUserContext';
import { useDashboardFilters } from '../../context/DashboardFilterContext';
import { useTableLoader } from '../../hooks/useTableLoader';
import { TableLoader } from '../../components/ui/TableLoader';
import { TruncatedText } from '../../components/ui/TruncatedText';
import { ProtectedAdImage } from '../../components/ui/ProtectedAdImage';
import { useUserSearchFilter } from '../../hooks/filters/useUserSearchFilter';
import { UserOnboarding } from '../../components/admin/dashboard/UserOnboarding';
import { MobileDateFilter } from '../../components/admin/dashboard/MobileDateFilter';
import { OverviewInsights } from '../../components/admin/dashboard/OverviewInsights';
import { ShipmentsTab } from '../../components/admin/dashboard/ShipmentsTab';
import { SummaryTab } from '../../components/admin/dashboard/SummaryTab';
import { DashboardSkeleton, DashboardPageSkeleton } from '../../components/admin/dashboard/DashboardSkeleton';
import { useSkeletonReveal } from '../../hooks/useSkeletonReveal';
import { useNdrInsights } from '../../hooks/useNdrInsights';
import { useNdrOutcome } from '../../hooks/useNdrOutcome';
import { NdrOutcomeCharts } from '../../components/admin/dashboard/ndr/NdrOutcomeCharts';
import { NdrInsights } from '../../components/admin/dashboard/ndr/NdrInsights';
import { ShipmentOverviewTitle } from '../../components/admin/dashboard/ShipmentOverviewTitle';
import { DashboardToolbar } from '../../components/admin/dashboard/DashboardToolbar';
import { AdvancedDashboard } from '../../components/admin/dashboard/AdvancedDashboard';
import { clearOverviewCache } from '../../hooks/useOverviewRange';
import { CardLinksContext, useCardLinks } from '../../components/admin/dashboard/cardLinks';
import {
  RefreshCcw, Package, IndianRupee, Users, CreditCard, Search, X,
  ShoppingCart, Clock, AlertTriangle, CheckCircle2, RotateCcw,
  ShieldAlert, Truck, FileText, ArrowRight, Percent,
  LayoutDashboard, ShoppingBag, PackageCheck, ClipboardList,
  Scale, Wallet, Landmark,
  PackageX, ArrowUpRight, ArrowDownRight, ChevronRight, Zap, Boxes, PackageOpen, Route, Undo2, MessageSquareReply, Banknote, HandCoins, CalendarClock } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { motion, AnimatePresence } from 'framer-motion';
import walletRechargeAdImg from '../../assets/wallet-recharge-ad.webp';

/* ─── helpers ─────────────────────────────────────────────────────── */
const fmt = (v: number) =>
  '₹' + (v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtN = (v: number) => (v || 0).toLocaleString('en-IN');
/** ₹ in Indian short form for the desktop KPI strip: ₹4.42 Cr, ₹10.95 L; below 1 lakh the full amount. */
const fmtINRShort = (v: number) => {
  const n = Number(v) || 0, a = Math.abs(n);
  if (a >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
  if (a >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`;
  return fmt(n);
};

const CHART_COLORS = ['#00A86B', '#1D4ED8', '#38BDF8', '#F59E0B', '#8B5CF6', '#F43F5E', '#EC4899', '#14B8A6'];
const ZONE_COLORS  = ['#F43F5E', '#8B5CF6', '#00A86B', '#1D4ED8', '#F59E0B'];

const zoneLabel = (z: string) => {
  const m: Record<string, string> = { zoneA: 'Zone A', zoneB: 'Zone B', zoneC: 'Zone C', zoneD: 'Zone D', zoneE: 'Zone E' };
  return m[z] || z;
};

const courierIcon = (name: string) => {
  const n = (name || '').toLowerCase();
  if (n.includes('delhivery')) return '/brands/delhivery.png';
  if (n.includes('maruti'))    return '/brands/shree_maruti.jpg';
  if (n.includes('bluedart'))  return '/brands/bluedart.png';
  if (n.includes('ekart'))     return '/brands/ekart.png';
  if (n.includes('shadowfax')) return '/brands/shadowfax.png';
  if (n.includes('ecom'))      return '/brands/ecom.png';
  return null;
};

const initials = (name: string) =>
  (name || '?').split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase();

/* ─── KPI design system ───────────────────────────────────────────────
   Metrics sit in one grouped container per section (hairline dividers, no floating cards).
   Value colour carries meaning, and only when there is something to act on: a zero is always neutral.
   Colours are Tailwind classes, so the build-time dark theme maps them. */
type Tone = 'neutral' | 'success' | 'warning' | 'critical';
const TONE_VALUE: Record<Tone, string> = {
  neutral: 'text-[#0F172A]', success: 'text-[#059669]', warning: 'text-[#D97706]', critical: 'text-[#DC2626]',
};
const TONE_ICON: Record<Tone, string> = {
  neutral: 'text-[#94A3B8]', success: 'text-[#10B981]', warning: 'text-[#F59E0B]', critical: 'text-[#EF4444]',
};
/** Icon tile (wide cells): brand green when neutral, else the value's colour. */
const TONE_TILE: Record<Tone, string> = {
  neutral: 'bg-[#F0FDF4] text-[#00A86B]', success: 'bg-[#ECFDF5] text-[#059669]', warning: 'bg-[#FFFBEB] text-[#D97706]', critical: 'bg-[#FEF2F2] text-[#DC2626]',
};
const isZero = (v: unknown) => /^[₹\s0.,%-]*$/.test(String(v ?? ''));
const toneOf = (tone: Tone | undefined, value: unknown): Tone => (!tone || isZero(value) ? 'neutral' : tone);

/** One white container; children are KpiCells. The -mr/-mb shift clips the outer edge of the hairlines. */
function KpiGroup({ cols, title, hint, className = '', children, separate = false }: { cols: string; title?: string; hint?: string; className?: string; children: React.ReactNode; separate?: boolean }) {
  if (separate) {
    return (
      <div className={className}>
        {title && (
          <div className="flex items-baseline justify-between gap-3 mt-4 mb-2.5 md:mt-0 md:mb-2">
            <h3 className="text-[13px] font-bold md:text-[14.5px] md:font-semibold md:tracking-[-0.015em] text-[#0F172A]">{title}</h3>
            {hint && <span className="hidden sm:inline text-[12px] text-[#94A3B8] truncate">{hint}</span>}
          </div>
        )}
        <div className={`gap-3 md:gap-2.5 grid ${cols}`}>{children}</div>
      </div>
    );
  }
  return (
    // phones: no container — the original separate cards (gap-3); md+: one grouped panel with hairlines
    <div className={`md:overflow-hidden md:rounded-xl md:border md:border-[#E2E8F0] md:bg-white md:shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${className}`}>
      {/* optional title strip inside the panel: no separate heading row, so panels stack with one even gap */}
      {title && (
        <div className="flex items-center justify-between gap-3 mt-4 mb-2.5 md:mt-0 md:mb-0 md:px-5 md:h-10 md:border-b md:border-[#EEF2F6] md:bg-[#FAFBFC]">
          <h3 className="text-[13px] font-bold md:text-[13.5px] md:font-semibold md:tracking-[-0.01em] text-[#0F172A]">{title}</h3>
          {hint && <span className="hidden sm:inline text-[11.5px] text-[#94A3B8] truncate">{hint}</span>}
        </div>
      )}
      <div className={`gap-3 md:gap-0 md:-mb-px md:-mr-px grid ${cols}`}>{children}</div>
    </div>
  );
}

/** One metric. The cell is a container: when it is at least 240px wide the icon sits in a tile on the right,
    vertically centred (label and value on the left); in narrower cells it moves next to the label so long
    ₹ amounts keep the full width. */
function KpiCell({ title, fullTitle, value, icon: Icon, tone, to, className = '', mobile, children, stacked = false, iconLg = false, strip = false, stripIcon = false, accent }: {
  stripIcon?: boolean; accent?: string; stacked?: boolean; iconLg?: boolean; strip?: boolean; title: string; fullTitle?: string; mobile?: React.ReactNode; value: React.ReactNode; icon?: React.ElementType; tone?: Tone; to?: string; className?: string; children?: React.ReactNode;
}) {
  const t = toneOf(tone, value);
  const body = (
    <>
      {/* phones: the original card body */}
      <div className="md:hidden flex-1 min-w-0">{mobile}</div>
      {/* md+ accent card: coloured left edge, label, large value; a zero reads grey */}
      {accent && (
        <>
          <span aria-hidden className="hidden md:block absolute left-0 inset-y-0 w-[3px]" style={{ backgroundColor: accent }} />
          <div className="hidden md:flex flex-1 flex-col min-w-0">
            <span title={fullTitle || title} className={`text-[13px] font-medium text-[#64748B] leading-tight truncate transition-colors ${to ? 'group-hover:text-[#0F172A]' : ''}`}>{title}</span>
            <div className={`mt-2 text-[24px] font-semibold tracking-[-0.025em] tabular-nums leading-none whitespace-nowrap overflow-hidden text-ellipsis ${isZero(value) ? 'text-[#94A3B8]' : 'text-[#0F172A]'}`}
              title={typeof value === 'string' ? value : undefined}>{value}</div>
          </div>
        </>
      )}
      {/* md+ strip: small caps label, large value, then the trend chip / caption — no icon */}
      {strip && (
        <div className="hidden md:flex flex-1 items-center gap-3 min-w-0">
          <div className="flex-1 flex flex-col min-w-0">
            <span title={fullTitle || title} className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B] leading-none truncate">{title}</span>
            <div className={`mt-2 text-[24px] font-semibold tracking-[-0.025em] tabular-nums leading-none whitespace-nowrap overflow-hidden text-ellipsis ${TONE_VALUE[t]}`}
              title={typeof value === 'string' ? value : undefined}>{value}</div>
            {children}
          </div>
          {/* optional neutral icon tile on the right (strip cells that pass stripIcon) */}
          {stripIcon && Icon && (
            <span aria-hidden className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 bg-[#F8FAFC] border border-[#EEF2F6] text-[#334155] transition-[color,transform] duration-200 ${to ? 'group-hover:text-[#0F172A] group-hover:scale-105' : ''}`}>
              <Icon className="w-[22px] h-[22px]" strokeWidth={1.6} fill="currentColor" fillOpacity={0.08} />
            </span>
          )}
        </div>
      )}
      {/* md+ stacked: label on top, value under it, neutral icon on the right — same order in every cell */}
      {stacked && (
        <div className="hidden md:flex flex-1 items-center gap-2 min-w-0">
          <div className="min-w-0 flex-1 flex flex-col">
            <span title={fullTitle || title} className={`text-[13px] font-medium leading-[1.3] text-[#64748B] truncate transition-colors ${to ? 'group-hover:text-[#0F172A]' : ''}`}>{title}</span>
            <div className={`pt-2.5 text-[24px] font-bold tracking-[-0.02em] tabular-nums leading-none whitespace-nowrap overflow-hidden text-ellipsis ${TONE_VALUE[t]}`}
              title={typeof value === 'string' ? value : undefined}>{value}</div>
          </div>
          {Icon && (
            <span aria-hidden className={`${iconLg ? 'w-11 h-11 rounded-xl' : 'w-9 h-9 rounded-[10px]'} flex items-center justify-center shrink-0 bg-[#F1F5F9] border border-[#E2E8F0] text-[#334155] transition-[color,transform] duration-200 ${to ? 'group-hover:text-[#0F172A] group-hover:scale-105' : ''}`}>
              {iconLg
                ? <Icon className="w-6 h-6" strokeWidth={1.6} fill="currentColor" fillOpacity={0.08} />
                : <Icon className="w-5 h-5" strokeWidth={1.8} />}
            </span>
          )}
        </div>
      )}
      {/* md+: label and value on the left, icon tile on the right (unchanged) */}
      <div className={`${stacked || strip || accent ? 'hidden' : 'hidden md:flex'} flex-1 items-center gap-3 min-w-0`}>
        <div className="min-w-0 flex-1 self-stretch flex flex-col">
          <div className="flex items-center gap-1.5 min-w-0">
            {Icon && <Icon className={`@[240px]:hidden w-[18px] h-[18px] shrink-0 ${TONE_ICON[t]}`} strokeWidth={1.9} aria-hidden />}
            {/* one-line label; the full name is the tooltip */}
            <span title={fullTitle || title} className={`min-w-0 flex-1 text-[13px] font-medium leading-[1.3] text-[#64748B] truncate transition-colors ${to ? 'group-hover:text-[#0F172A]' : ''}`}>{title}</span>
          </div>
          {/* mt-auto: values in one row line up */}
          <div className={`mt-auto pt-2.5 text-[24px] font-bold tracking-[-0.02em] tabular-nums leading-none whitespace-nowrap overflow-hidden text-ellipsis ${TONE_VALUE[t]}`}
            title={typeof value === 'string' ? value : undefined}>{value}</div>
          {children}
        </div>
        {Icon && (
          <span aria-hidden className={`hidden @[240px]:flex w-11 h-11 rounded-xl items-center justify-center shrink-0 transition-transform duration-200 ${to ? 'group-hover:scale-105' : ''} ${TONE_TILE[t]}`}>
            <Icon className="w-[22px] h-[22px]" strokeWidth={1.8} />
          </span>
        )}
      </div>
    </>
  );
  // a passed "hidden md:flex|block" controls display; otherwise the cell is a flex column
  const display = /(^|\s)hidden(\s|$)/.test(className) ? '' : 'flex';
  // phones: a separate white card as before; md+: a cell of the grouped panel
  const cls = `@container group relative min-w-0 ${display} flex-col bg-white rounded-xl border border-[#EEF2F6] shadow-[0_1px_2px_rgba(16,24,40,0.03),0_4px_16px_-6px_rgba(16,24,40,0.06)] ${accent ? 'md:overflow-hidden md:rounded-2xl md:border-[#E5E9EF] md:shadow-[0_1px_2px_rgba(16,24,40,0.04)] md:pl-5 md:pr-4 md:py-3.5 md:transition-[box-shadow,transform,border-color] md:duration-200 md:hover:-translate-y-px md:hover:shadow-[0_2px_4px_rgba(16,24,40,0.05),0_12px_24px_-14px_rgba(16,24,40,0.18)] md:hover:border-[#D9E0E8]' : `md:rounded-none md:shadow-none md:border-0 md:border-b md:border-r ${strip ? 'md:px-6 md:py-4' : 'md:px-5 md:py-4'}`} ${className.replace('md:block', 'md:flex')}`;
  if (to) {
    return (
      <Link to={to} className={`${cls} transition-colors ${accent ? 'max-md:hover:bg-[#F8FAFC]' : 'hover:bg-[#F8FAFC]'} focus-visible:outline-none focus-visible:bg-[#F8FAFC] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#00A86B]/40`}>
        {body}
      </Link>
    );
  }
  return <div className={cls}>{body}</div>;
}

/* ─── sub-components ──────────────────────────────────────────────── */
/** One icon size/style for the phone cards (duotone, brand green), as before. */
const DASH_ICON = 'w-7 h-7 text-[#00A86B]';

function StatCardWithTrend({ title, value, deskValue, trend, isUp, icon: Icon, tone, className = '' }: any) {
  // isUp true/false → growth vs previous period; undefined → neutral context line.
  const neutral = isUp === undefined;
  const cmp = / vs previous period$/.test(String(trend));
  const pct = String(trend).replace(/ vs previous period$/, '').replace(/^-/, '');
  const mobile = (
    <div className="p-3.5 flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[12px] font-medium text-[#64748B] leading-tight break-words">{title}</div>
        {Icon && <Icon className={`${DASH_ICON} shrink-0`} strokeWidth={1.4} fill="currentColor" fillOpacity={0.12} />}
      </div>
      <div className="mt-2 text-[clamp(15px,4.4vw,18px)] font-bold text-[#0F172A] tabular-nums leading-tight break-words">{value}</div>
      <div className="mt-1.5 min-w-0">
        {neutral ? (
          <span className="text-[11px] text-[#94A3B8] truncate">{trend}</span>
        ) : (
          <span className={`inline-flex items-center gap-0.5 h-5 px-1.5 rounded-md text-[11px] font-semibold tabular-nums ${isUp ? 'bg-[#F0FDF4] text-[#047857]' : 'bg-red-50 text-red-600'}`}>
            {isUp ? '↑' : '↓'} {String(trend).replace(/ vs previous period$/, '')}
          </span>
        )}
      </div>
    </div>
  );
  return (
    <KpiCell title={title} value={deskValue ?? value} fullTitle={deskValue != null ? `${title}: ${value}` : undefined} icon={Icon} tone={tone} className={className} mobile={mobile} strip>
      <div className="mt-3 min-w-0 h-[22px] flex items-center">
        {neutral ? (
          <span className="text-[13px] text-[#64748B] truncate">{trend}</span>
        ) : (
          <span title={cmp ? 'vs previous period' : undefined}
            className={`inline-flex items-center gap-1 h-[22px] px-2.5 rounded-full text-[12px] font-semibold tabular-nums ${isUp ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-[#FEF2F2] text-[#B91C1C]'}`}>
            <span aria-hidden className="text-[9px] leading-none">{isUp ? '▲' : '▼'}</span>
            <span className="sr-only">{isUp ? 'Up' : 'Down'} </span>{pct}
            {cmp && <span className="sr-only"> vs previous period</span>}
          </span>
        )}
      </div>
    </KpiCell>
  );
}

const DASH_TABS = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'orders', label: 'Orders', icon: ShoppingBag },
  { key: 'shipments', label: 'Shipments', icon: PackageCheck },
  { key: 'ndr', label: 'NDR', icon: AlertTriangle },
  { key: 'summary', label: 'Summary', icon: ClipboardList },
] as const;
type DashTab = typeof DASH_TABS[number]['key'];
/** Tabs hidden for now (kept in DASH_TABS so they can be switched back on). */
const HIDDEN_TABS: DashTab[] = ['orders'];

function DashboardTabs({ value, onChange, right }: { value: DashTab; onChange: (t: DashTab) => void; right?: React.ReactNode }) {
  return (
    <div className="mb-2 border-b border-[#E2E8F0] flex items-center gap-2">
    <div role="tablist" aria-label="Dashboard sections"
      className="relative flex-1 min-w-0 flex items-end gap-5 md:gap-8 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {DASH_TABS.filter(t => !HIDDEN_TABS.includes(t.key)).map(t => {
        const active = value === t.key;
        return (
          <button key={t.key} type="button" role="tab" aria-selected={active} onClick={() => onChange(t.key)}
            className={`group relative shrink-0 h-12 inline-flex items-center gap-2 text-[14px] md:text-[14.5px] tracking-[-0.005em] transition-colors focus-visible:outline-none ${active ? 'font-semibold text-[#0F172A]' : 'font-medium text-[#64748B] hover:text-[#0F172A]'}`}>
            <span className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${active ? 'bg-[#E8F7F0] text-[#00A86B]' : 'text-[#94A3B8] group-hover:bg-[#F1F5F9] group-hover:text-[#475569]'}`}>
              <t.icon className="w-4 h-4" strokeWidth={active ? 2.2 : 1.8} />
            </span>
            {t.label}
            {!active && <span aria-hidden className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-[#CBD5E1] scale-x-0 group-hover:scale-x-100 transition-transform origin-left duration-200" />}
            {active && <motion.span layoutId="dash-tab-underline" className="absolute inset-x-0 -bottom-px h-[3px] rounded-t-full bg-[#00A86B]" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
          </button>
        );
      })}
    </div>
    {right && <div className="shrink-0 pl-1">{right}</div>}
    </div>
  );
}

/** Action Needed: count of items waiting on someone; coloured only while the count is above zero.
    Phones keep the original card: tinted icon tile, then label and count; `short` is the phone label. */
const ACTION_TILE: Record<string, { bg: string; fg: string }> = {
  critical: { bg: 'bg-red-50', fg: 'text-red-500' },
};
function ActionCard({ title, short, fullTitle, value, icon: Icon, tone = 'warning', iconColor, iconBg, accent, to, className = '' }: any) {
  // "Action Needed" cards link through for sellers too (the other cards stay read-only on the seller side): each opens
  // the seller's own list of exactly those shipments (e.g. Pickup Delays → Orders › All ?delay=pickup). The cards
  // only admins see (KYC, negative wallet) are rendered for the admin view only.
  const bg = iconBg || ACTION_TILE[tone]?.bg || 'bg-[#F0FDF4]';
  const fg = iconColor || ACTION_TILE[tone]?.fg || 'text-[#00A86B]';
  const mobile = (
    <div className="h-full min-h-[76px] px-3 py-3 flex items-center gap-2.5">
      <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${bg}`}>
        {Icon && <Icon className={`w-[18px] h-[18px] ${fg}`} strokeWidth={2} />}
      </span>
      <div className="min-w-0">
        <div className="text-[12px] font-medium text-[#64748B] leading-tight break-words">{short || title}</div>
        <div className="mt-1 text-[19px] font-bold text-[#0F172A] tabular-nums leading-none">{value}</div>
      </div>
    </div>
  );
  // desktop label: the friendlier long name when given (matches the reference design)
  return <KpiCell title={accent && short ? short : title} fullTitle={fullTitle} value={value} icon={Icon} tone={tone} to={to} className={className} mobile={mobile} accent={accent} />;
}

function MiniStatCard({ title, value, deskValue, icon: Icon, deskIcon, stacked, iconLg, strip, stripIcon, tone, accent, to: toProp, className = '' }: any) {
  const to = useCardLinks() ? toProp : undefined;   // seller side: cards are not clickable
  const mobile = (
    <div className="px-3 py-2.5">
      <div className="flex items-start gap-1.5">
        {Icon && <Icon className="w-4 h-4 mt-px shrink-0 text-[#00A86B]" strokeWidth={1.8} fill="currentColor" fillOpacity={0.12} />}
        <div className="text-[12px] font-medium leading-[1.3] line-clamp-2 text-[#64748B]">{title}</div>
      </div>
      <div className="mt-0.5 pl-[5px] text-[clamp(14px,4.2vw,18px)] font-bold text-[#0F172A] tabular-nums tracking-[-0.01em] leading-tight whitespace-nowrap overflow-hidden text-ellipsis">{value}</div>
    </div>
  );
  // deskIcon/stacked change md+ only; phones keep the original icon and body
  return <KpiCell title={title} value={deskValue ?? value} fullTitle={deskValue != null ? `${title}: ${value}` : undefined} icon={deskIcon || Icon} stacked={stacked} iconLg={iconLg} strip={strip} stripIcon={stripIcon} tone={tone} to={to} className={className} mobile={mobile} accent={accent} />;
}

/** Mobile donut: total in the centre, legend with value + share beside it. */
function MobileDonut({ data, centerLabel }: { data: { name: string; value: number; color: string }[]; centerLabel: string }) {
  const total = data.reduce((sum, d) => sum + (Number(d.value) || 0), 0);
  return (
    <div className="flex items-center gap-4">
      <div className="relative w-[124px] h-[124px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} cx="50%" cy="50%" innerRadius={44} outerRadius={60} paddingAngle={data.length > 1 ? 2 : 0} dataKey="value" stroke="none" startAngle={90} endAngle={-270}>
              {data.map((d, i) => <Cell key={i} fill={d.color} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-[17px] font-bold text-[#0F172A] leading-tight tabular-nums">{total.toLocaleString('en-IN')}</span>
          <span className="text-[10px] font-medium text-[#94A3B8]">{centerLabel}</span>
        </div>
      </div>
      <ul className="flex-1 min-w-0 divide-y divide-[#F1F5F9]">
        {data.map((d, i) => {
          const pct = total > 0 ? Math.round(((Number(d.value) || 0) / total) * 100) : 0;
          return (
            <li key={i} className="flex items-center gap-2 py-1.5 first:pt-0 last:pb-0">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
              <span className="flex-1 min-w-0 text-[12px] font-medium text-[#334155] truncate">{d.name}</span>
              <span className="text-[12px] font-bold text-[#0F172A] tabular-nums">{Number(d.value || 0).toLocaleString('en-IN')}</span>
              <span className="w-9 text-right text-[11px] text-[#94A3B8] tabular-nums">{pct}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SectionHeading({ title, rightText }: any) {
  return (
    <div className="flex justify-between items-end mt-4 mb-2.5 md:mb-2">
      <h3 className="text-[13px] font-bold md:text-[14px] md:font-semibold md:tracking-[-0.01em] text-[#0F172A]">{title}</h3>
      {rightText && <span className="hidden md:inline text-[11px] font-medium text-[#94A3B8]">{rightText}</span>}
    </div>
  );
}

function BarRow({ name, value, maxValue, color }: { name: string; value: number; maxValue: number; color: string }) {
  const pct = maxValue > 0 ? (value / maxValue) * 100 : 0;
  return (
    <div className="flex items-center gap-3">
      <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
      <div className="w-[70px] text-[10px] font-semibold text-[#475569] truncate">{name}</div>
      <div className="flex-1 bg-gray-100 rounded-full h-1.5 overflow-hidden">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
      <div className="w-6 text-right text-[10px] font-bold" style={{ color }}>
        {String(value).padStart(2, '0')}
      </div>
    </div>
  );
}

/* ─── main component ──────────────────────────────────────────────── */
export function AdminDashboard() {
  const { isAdmin, adminTab, loadingAdminTab, isEmployee, setShowOnboarding } = useAdminTab();
  const { filters } = useDashboardFilters();
  const isAdminView = isAdmin && adminTab;
  const [dashTab, setDashTab] = useState<DashTab>('overview');
  const location = useLocation();
  // NDR tab: selected reason lives in the URL (?ndrReason=CODE) so it survives refresh and can be shared.
  const [ndrReason, setNdrReasonState] = useState<string | null>(() => new URLSearchParams(window.location.search).get('ndrReason'));
  const setNdrReason = (code: string | null) => {
    setNdrReasonState(code);
    const u = new URL(window.location.href);
    if (code) u.searchParams.set('ndrReason', code); else u.searchParams.delete('ndrReason');
    window.history.replaceState(window.history.state, '', u.toString());
  };
  const navigate = useNavigate();
  const isUserRoute = location.pathname === '/user/dashboard';
  const navBase = isUserRoute ? '/user' : '/admin';
  // Card counts are computed over the dashboard's date range, so the destination lists must open on the same range.
  // Counts that ignore the range (RTO In-Transit, weight discrepancies) open on a wide window instead.
  const ymdLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const rangeQ = `?startDate=${ymdLocal(filters.dateRange.start)}&endDate=${ymdLocal(filters.dateRange.end)}`;
  const allTimeQ = (() => { const s = new Date(); s.setFullYear(s.getFullYear() - 3); return `?startDate=${ymdLocal(s)}&endDate=${ymdLocal(new Date())}`; })();

  // ── Wallet recharge ad — user side only, first time per login session, appears 2s after page load ──
  const [showWalletAd, setShowWalletAd] = useState(false);
  useEffect(() => {
    const token = getToken();
    if (!token) return;
    if (sessionStorage.getItem(`walletAdSeen_${token}`) === '1') return;
    const timer = setTimeout(() => setShowWalletAd(true), 2000);
    return () => clearTimeout(timer);
  }, []);
  const dismissWalletAd = () => {
    const token = getToken();
    if (token) sessionStorage.setItem(`walletAdSeen_${token}`, '1');
    setShowWalletAd(false);
  };

  const { isLoading: loading, setIsLoading: setLoading } = useTableLoader(0);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  // Advanced (month-scoped) dashboard: the standard dashboard always opens first; Advanced only when switched to.
  const [advanced, setAdvanced] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const toggleAdvanced = () => setAdvanced(v => !v);
  // Standard ⇄ Advanced: hold a skeleton of the target view for 2 s, then fade it in.
  const { showSkeleton: switching } = useSkeletonReveal(advanced ? 'advanced' : 'standard', false, 2000, 2000);
  // Shimmer templates on first load and on every tab switch (1–1.8 s) — see hooks/useSkeletonReveal.
  const { showSkeleton } = useSkeletonReveal(dashTab, loading || loadingAdminTab);
  const [overview,    setOverview]    = useState<any>(null);
  const [insights,    setInsights]    = useState<any>(null);
  const [graphs,      setGraphs]      = useState<any>(null);
  const [cardData,    setCardData]    = useState<any>(null);
  const [weightData,  setWeightData]  = useState<any>({ total: 0, counts: {} });
  const [couriers,    setCouriers]    = useState<any[]>([]);
  const [actionCards, setActionCards] = useState<any>({ pendingKYC: 0, lowBalanceSellers: 0, newUsers: 0 });
  const [topSellers,     setTopSellers]     = useState<any[]>([]);
  const [topSellersErr,  setTopSellersErr]  = useState<string>('');
  // Summary tab: channel-wise orders, top customers, top states (/dashboard/getSummaryInsights)
  const [summary, setSummary] = useState<any>(null);
  const [kycComplete, setKycComplete] = useState(false);
  const [userDetails, setUserDetails] = useState<any>(null);
  const [contractAccepted, setContractAccepted] = useState(false);
  const [bankVerified, setBankVerified] = useState(false);

  // Seller search (admin-only) — selecting a seller loads their dashboard instead of the platform-wide one.
  const {
    userQuery, userSuggestions, userMongoId, setUserSuggestions,
    onQueryChange: onUserQueryChange, selectUser: selectUserSuggestion, clearUser: clearUserFilter,
  } = useUserSearchFilter(isAdminView);

  // Stable ISO strings as primitive deps so useCallback only recreates when dates actually change
  const startISO = filters.dateRange.start.toISOString();
  const endISO   = filters.dateRange.end.toISOString();
  const ndrOutcome = useNdrOutcome({ start: filters.dateRange.start, end: filters.dateRange.end, userId: isAdminView ? userMongoId : '' }, dashTab === 'ndr');
  const ndrInsights = useNdrInsights({ start: filters.dateRange.start, end: filters.dateRange.end, userId: isAdminView ? userMongoId : '' }, dashTab === 'ndr');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const userIdParam = isAdminView && userMongoId ? `&userId=${userMongoId}` : '';
    const dateParams = `?startDate=${startISO}&endDate=${endISO}${userIdParam}`;
    const plainParams = userIdParam ? `?${userIdParam.slice(1)}` : '';
    const [ovRes, insRes, grRes, cdRes, wdRes, crRes, acRes, tsRes, kycRes, agRes, bankRes, sumRes] =
      await Promise.allSettled([
        apiClient.get(`/dashboard/getDashboardOverview${dateParams}`),
        apiClient.get(`/dashboard/getBusinessInsights${plainParams}`),
        apiClient.get(`/dashboard/getOverviewGraphsData${dateParams}`),
        apiClient.get(`/dashboard/getOverviewCardData${dateParams}`),
        apiClient.get(`/dashboard/getWeightDisputeData${plainParams}`),
        apiClient.get(`/dashboard/getCourierComparison${dateParams}`),
        apiClient.get(`/dashboard/getAdminActionCards${plainParams}`),
        apiClient.get(`/dashboard/topSellersData?startDate=${startISO}&endDate=${endISO}`),
        apiClient.get(`/user/getUserDetails${plainParams}`),
        apiClient.get('/agreement/user/list'),
        apiClient.get('/getKyc/getBankAccount'),
        apiClient.get(`/dashboard/getSummaryInsights${dateParams}`),
      ]);
    setSummary(sumRes.status === 'fulfilled' ? sumRes.value.data?.data || null : null);

    // A failed call clears its section — it must never keep showing the previous seller's / range's numbers.
    setOverview(ovRes.status === 'fulfilled' ? ovRes.value.data?.data : null);
    setInsights(insRes.status === 'fulfilled' ? insRes.value.data?.data : null);
    setGraphs(grRes.status === 'fulfilled' ? grRes.value.data?.data : null);
    setCardData(cdRes.status === 'fulfilled' ? cdRes.value.data?.data : null);
    {
      const d = wdRes.status === 'fulfilled' ? wdRes.value.data : null;
      setWeightData({ total: d?.total || 0, counts: d?.counts || {} });
    }
    setCouriers(crRes.status === 'fulfilled' ? crRes.value.data?.data || [] : []);
    setActionCards(acRes.status === 'fulfilled' ? acRes.value.data?.data || {} : { pendingKYC: 0, lowBalanceSellers: 0, newUsers: 0 });
    if (tsRes.status === 'fulfilled') {
      const rows = tsRes.value.data?.data || [];
      setTopSellers(rows);
      setTopSellersErr(rows.length === 0 ? 'API returned empty array' : '');
    } else {
      const err = (tsRes as any).reason;
      const msg = err?.response?.data?.message || err?.response?.status || err?.message || 'unknown error';
      setTopSellersErr(`API failed: ${msg}`);
    }
    if (kycRes.status === 'fulfilled') {
      const u = kycRes.value.data?.user;
      setKycComplete(u?.kycDone === true);
      setUserDetails(u || null);
    }
    // Verified bank details live in the BankAccount collection (204 + empty body when none), not on the User doc
    if (bankRes.status === 'fulfilled') {
      const b = bankRes.value.data;
      setBankVerified(!!b?.accountNumber && b?.AccountStatus !== 'INVALID');
    }
    if (agRes.status === 'fulfilled') {
      const agreements = agRes.value.data?.agreements || [];
      setContractAccepted(agreements.every((a: any) => a?.isAccepted === true));
    }

    setLoading(false);
    setUpdatedAt(new Date());
  }, [startISO, endISO, isAdminView, userMongoId]);

  // Re-fetch when admin tab changes, date range changes, or the selected seller changes
  useEffect(() => {
    if (!loadingAdminTab) fetchAll();
  }, [fetchAll, adminTab, loadingAdminTab]);

  /* ── derived values ─────────────────────────────────────────────── */
  const ship        = overview?.shipmentStats || {};
  const ndr         = overview?.ndrStats      || {};
  const totalShip   = ship.total    || 0;
  const delivered   = ship.delivered || 0;
  const deliveryPct = totalShip > 0 ? ((delivered / totalShip) * 100).toFixed(1) : '0';

  const monthOrders      = insights?.statsBreakdown?.monthCount    || 0;
  // Orders placed in the selected range (cancelled excluded) vs the same-length period just before it
  const rangeOrders      = overview?.orders?.count        || 0;
  const rangeOrdersGrowth = overview?.orders?.countGrowth || '0';
  const rangeValue       = overview?.orders?.value        || 0;
  const rangeValueGrowth = overview?.orders?.valueGrowth  || '0';
  const revenueGrowth = (() => {
    const cur = Number(overview?.todaysRevenue) || 0, prev = Number(overview?.yesterdaysRevenue) || 0;
    return prev > 0 ? (((cur - prev) / prev) * 100).toFixed(2) : cur > 0 ? '100.00' : '0.00';
  })();
  const singleSeller = overview?.singleSeller === true;

  /* chart data */
  const courierChartData = (graphs?.couriersSplit || []).map((c: any, i: number) => ({
    name: c.name, value: c.value, color: CHART_COLORS[i % CHART_COLORS.length],
  }));
  void courierChartData;

  const _paymentChartData = (graphs?.paymentMode || []).map((p: any, i: number) => ({
    name: p.name, value: p.value,
    color: (p.name || '').toLowerCase().includes('cod') ? '#00A86B' : '#1D4ED8',
  }));

  const _zoneChartData = (cardData?.ordersByZone || []).map((z: any, i: number) => ({
    name: zoneLabel(z.zone), value: z.percentage, color: ZONE_COLORS[i % ZONE_COLORS.length],
  }));

  const weightChartData = (cardData?.weightSplit || []).map((w: any, i: number) => ({
    name: w.range, value: w.count, color: CHART_COLORS[i % CHART_COLORS.length],
  }));
  void weightChartData; void _zoneChartData;

  /* delivered vs rto vs undelivered */
  const druDelivered   = ship.delivered || 0;
  const druRto         = ship.rto       || 0;
  const druUndelivered = ndr.totalNdr   || 0;
  const druTotal       = druDelivered + druRto + druUndelivered;
  const dPct = druTotal > 0 ? Math.round((druDelivered / druTotal) * 100) : 0;
  const rPct = druTotal > 0 ? Math.round((druRto       / druTotal) * 100) : 0;
  const uPct = druTotal > 0 ? 100 - dPct - rPct : 0; // ensure always sums to 100
  void uPct; void druUndelivered;

  /* pickup & delivery performance (derived from existing shipment data) */
  const pickedUp   = totalShip > 0 ? totalShip - (ship.readyToShip || 0) : 0;
  const notPicked  = ship.readyToShip || 0;
  const pickupRate = totalShip > 0 ? ((pickedUp / totalShip) * 100).toFixed(1) : '0';
  const deliveryRate = totalShip > 0 ? ((delivered / totalShip) * 100).toFixed(1) : '0';
  void pickedUp; void notPicked; void pickupRate; void deliveryRate;

  /* date label */
  const fd = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

  /* Onboarding gate — see full logic below. Computed pre-loading so the header
     (which reacts to context, not local component state) knows to hide the
     date filter as soon as this page mounts, not after data finishes loading. */
  // hasAnyOrder = ever placed an order (lifetime). This month's count / the date range alone sent established
  // sellers with no order this month back to the setup screen.
  const hasPlacedOrder = insights?.hasAnyOrder === true || monthOrders > 0 || totalShip > 0;
  const showOnboardingNow = isUserRoute && !isEmployee && !loading && !loadingAdminTab && (!hasPlacedOrder || !kycComplete);
  useEffect(() => {
    setShowOnboarding(showOnboardingNow);
    return () => setShowOnboarding(false);
  }, [showOnboardingNow, setShowOnboarding]);

  /* ── loading ────────────────────────────────────────────────────── */
  if (loading || loadingAdminTab) {
    return (
      <AdminLayout>
        <div className="max-w-[1400px] mx-auto pb-16 min-w-0 overflow-x-hidden">
          <DashboardPageSkeleton isAdminView={!!isAdminView} />
        </div>
      </AdminLayout>
    );
  }

  /* ── Onboarding view ─────────────────────────────────────────────
     User side accounts see the account setup flow instead of the dashboard
     until they've both placed an order AND completed KYC. Employees are
     excluded — they're linked to a parent user whose setup they don't own.
     Order-activity check: lifetime month count (insights is fetched without
     a date filter) OR shipments in the selected range, so an established
     user narrowing to a quiet date range never drops back here. */
  if (showOnboardingNow) {
    return (
      <AdminLayout>
        <UserOnboarding
          status={{
            personalDone:  !!(userDetails?.fullname && userDetails?.phoneNumber),
            kycDone:       userDetails?.kycDone === true,
            bankDone:      bankVerified,
            contractDone:  contractAccepted,
            phoneVerified: userDetails?.isPhoneVerified === true,
            emailVerified: userDetails?.isEmailVerified === true,
          }}
        />
      </AdminLayout>
    );
  }

  // Admin: find a seller's dashboard + refresh (right of the tabs on lg, own row below)
  const adminSearchBar = isAdminView ? (
            <div className="flex items-center gap-2 w-full sm:w-auto sm:shrink-0">
              <div className="relative flex-1 min-w-0 sm:flex-none sm:w-[260px]">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8] pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search user..."
                  value={userQuery}
                  onChange={(e) => onUserQueryChange(e.target.value)}
                  className="w-full h-10 pl-10 pr-8 rounded-full border border-[#E2E8F0] bg-white text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10 transition-all"
                />
                {userMongoId && (
                  <button onClick={clearUserFilter} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-red-500">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                {userSuggestions.length > 0 && !userMongoId && (
                  <>
                    <div className="fixed inset-0 z-40 bg-slate-900/10" onClick={() => setUserSuggestions([])} />
                    <div className="absolute left-0 top-full mt-1.5 bg-white border border-[#EEF2F6] rounded-2xl shadow-xl z-50 w-full max-h-60 overflow-y-auto py-1.5">
                      {userSuggestions.map((u) => (
                        <button key={u._id} type="button"
                          onClick={() => selectUserSuggestion(u)}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-[#F0FDF4] flex items-start gap-2 transition-colors">
                          <div className="w-6 h-6 rounded-full bg-[#F0FDF4] text-[#00A86B] flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                            {(u.fullname || u.email || '?').charAt(0).toUpperCase()}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-bold text-[#0F172A] truncate">{u.fullname || '—'}</div>
                            <div className="text-[10px] text-[#94A3B8] truncate">{u.email}</div>
                          </div>
                          <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">{u.userId}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
              <button
                onClick={fetchAll}
                title="Refresh"
                className="w-10 h-10 rounded-full bg-[#00A86B] hover:bg-[#009960] text-white flex items-center justify-center shrink-0 shadow-sm transition-colors"
              >
                <RefreshCcw className="w-4 h-4" />
              </button>
            </div>
  ) : null;

  return (
    <AdminLayout>
      <CardLinksContext.Provider value={!!isAdminView}>
      <div className="max-w-[1400px] mx-auto text-[#0F172A] pb-10 min-w-0 overflow-x-hidden">

        {/* Admin announcements (seller's own dashboard) */}
        <AnnouncementBanner enabled={!isAdminView} className="mt-3 lg:mt-4" />

        {/* Filter bar: range pills + exact range, admin user search, Advanced switch, refresh */}
        <DashboardToolbar onRefresh={() => { clearOverviewCache(); setRefreshKey(k => k + 1); fetchAll(); }} refreshing={loading}
          advanced={advanced} onToggleAdvanced={toggleAdvanced}
          mobileTitle={!isAdminView ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#00A86B]">Overview</p>
              <h1 className="text-[20px] font-bold tracking-[-0.02em] text-[#0F172A] leading-tight">Your Shipments</h1>
            </div>
          ) : undefined}
          right={isAdminView ? (
            <div className="relative flex-1 min-w-0 lg:flex-none lg:w-[280px]">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8] pointer-events-none" />
              <input type="text" placeholder="Search user..." value={userQuery} onChange={(e) => onUserQueryChange(e.target.value)}
                className="w-full h-10 pl-10 pr-8 rounded-full border border-[#E2E8F0] bg-white text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10 transition-all" />
              {userMongoId && (
                <button onClick={clearUserFilter} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-red-500"><X className="w-3.5 h-3.5" /></button>
              )}
              {userSuggestions.length > 0 && !userMongoId && (
                <>
                  <div className="fixed inset-0 z-40 bg-slate-900/10" onClick={() => setUserSuggestions([])} />
                  <div className="absolute left-0 top-full mt-1.5 bg-white border border-[#EEF2F6] rounded-2xl shadow-xl z-50 w-full max-h-60 overflow-y-auto py-1.5">
                    {userSuggestions.map((u) => (
                      <button key={u._id} type="button" onClick={() => selectUserSuggestion(u)}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-[#F0FDF4] flex items-start gap-2 transition-colors">
                        <div className="w-6 h-6 rounded-full bg-[#F0FDF4] text-[#00A86B] flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">{(u.fullname || u.email || '?').charAt(0).toUpperCase()}</div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-[#0F172A] truncate">{u.fullname || '—'}</div>
                          <div className="text-[10px] text-[#94A3B8] truncate">{u.email}</div>
                        </div>
                        <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">{u.userId}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : undefined} />

        <AnimatePresence mode="wait" initial={false}>
          {switching ? (
            <motion.div key={`switch-${advanced ? 'adv' : dashTab}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
              <DashboardSkeleton tab={advanced ? 'advanced' : dashTab} isAdminView={!!isAdminView} />
            </motion.div>
          ) : advanced ? (
            <motion.div key="advanced" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
              <AdvancedDashboard userId={isAdminView ? userMongoId : ''} refreshKey={refreshKey} fmt={fmt} fmtN={fmtN} />
            </motion.div>
          ) : null}
        </AnimatePresence>
        <motion.div className={advanced || switching ? 'hidden' : ''}
          initial={false} animate={advanced || switching ? { opacity: 0, y: 8 } : { opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
        <DashboardTabs value={dashTab} onChange={setDashTab} />

        {/* Cross-fade: content stays mounted (no remount jank, no height jump) under a skeleton overlay that fades out. */}
        <div className="relative">
        <AnimatePresence>
          {showSkeleton && (
            <motion.div key={`sk-${dashTab}`} className="absolute inset-x-0 top-0 z-10 bg-[#F8FAFC]"
              initial={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease: 'easeOut' }}>
              <DashboardSkeleton tab={dashTab} isAdminView={!!isAdminView} />
            </motion.div>
          )}
        </AnimatePresence>
        <motion.div
          initial={false}
          animate={showSkeleton ? { opacity: 0, y: 6 } : { opacity: 1, y: 0 }}
          transition={showSkeleton ? { duration: 0 } : { duration: 0.5, ease: [0.22, 1, 0.36, 1], delay: 0.08 }}
          className={showSkeleton ? 'pointer-events-none min-h-[70vh]' : ''}
          aria-busy={showSkeleton}>
        {dashTab === 'shipments' && (
          <>
            <ShipmentsTab ship={ship} fmt={fmt} weightSplit={cardData?.weightSplit || []} couriersSplit={graphs?.couriersSplit || []} courierIcon={courierIcon} attempts={overview?.deliveryAttempts} onTime={overview?.onTimeStats} />
        {/* ── Row 3: Shipments Details — separate accent cards (same anatomy as Action Needed) ── */}
        <KpiGroup separate title="Shipments Details" hint="Where shipments booked in the range are now" className="mt-5" cols="grid-cols-2 md:grid-cols-4 xl:grid-cols-7">
          <MiniStatCard accent="#475569" title="Total Shipments" value={fmtN(ship.total)} icon={Package} iconColor="text-blue-500" iconBg="bg-blue-50" to={`${navBase}/orders/all${rangeQ}`} className="hidden md:block" />
          <MiniStatCard accent="#F59E0B" title="Pending Pickups" value={fmtN(ship.readyToShip)} icon={ShoppingCart} iconColor="text-purple-500" iconBg="bg-purple-50" to={`${navBase}/orders/ready-to-ship${rangeQ}`} />
          <MiniStatCard accent="#8B5CF6" title="In-Transit" value={fmtN(ship.inTransit)} icon={RefreshCcw} iconColor="text-amber-500" iconBg="bg-amber-50" to={`${navBase}/orders/in-transit${rangeQ}`} />
          <MiniStatCard accent="#0EA5A4" title="Out For Delivery" value={fmtN(ship.outForDelivery)} icon={Truck} iconColor="text-emerald-500" iconBg="bg-emerald-50" to={`${navBase}/orders/out-for-delivery${rangeQ}`} />
          <MiniStatCard accent="#00A86B" title="Delivered" value={fmtN(ship.delivered)} icon={CheckCircle2} tone="success" iconColor="text-purple-400" iconBg="bg-purple-50" to={`${navBase}/orders/delivered${rangeQ}`} />
          <MiniStatCard accent="#EF4444" title="Un-Delivered" value={fmtN(ndr.undelivered)} icon={AlertTriangle} tone="critical" iconColor="text-rose-500" iconBg="bg-rose-50" to={`${navBase}/ndr/undelivered${rangeQ}`} />
          <MiniStatCard accent="#F97316" title="RTO In-Transit" value={fmtN(ship.rtoInTransit)} icon={RotateCcw} tone="warning" iconColor="text-emerald-500" iconBg="bg-emerald-50" to={`${navBase}/orders/rto-in-transit${allTimeQ}`} />
        </KpiGroup>
          </>
        )}

        {dashTab === 'ndr' && (() => {
          const k = { totalNdr: Number(ndr.totalNdr) || 0, actionRequired: Number(ndr.actionRequired) || 0, actionRequested: Number(ndr.actionRequested) || 0, ndrDelivered: Number(ndr.ndrDelivered) || 0, rto: Number(ship.rto) || 0 };
          return (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[#0F172A]">NDR Details</h2>
                <span className="text-[12px] text-[#94A3B8]">{filters.dateRange.label}</span>
              </div>
              <KpiGroup separate cols="grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                <MiniStatCard accent="#475569" title="Total NDR"        value={fmtN(k.totalNdr)}        icon={AlertTriangle} to={`${navBase}/ndr/undelivered${rangeQ}`} />
                <MiniStatCard accent="#F59E0B" title="Action Required" value={fmtN(k.actionRequired)}  icon={FileText}      tone="warning"      to={`${navBase}/ndr/action-required${rangeQ}`} />
                <MiniStatCard accent="#8B5CF6" title="Action Requested" value={fmtN(k.actionRequested)} icon={Package}       to={`${navBase}/ndr/action-requested${rangeQ}`} />
                <MiniStatCard accent="#00A86B" title="Delivered"        value={fmtN(k.ndrDelivered)}    icon={CheckCircle2}  tone="success"  to={`${navBase}/ndr/delivered${rangeQ}`} />
                <MiniStatCard accent="#EF4444" title="RTO Delivered"    value={fmtN(k.rto)}             icon={RotateCcw}     tone="critical" to={`${navBase}/orders/rto-delivered${rangeQ}`} />
              </KpiGroup>
              <NdrOutcomeCharts data={ndrOutcome.data} loading={ndrOutcome.loading} error={ndrOutcome.error} onRetry={ndrOutcome.retry} isSample={ndrOutcome.isSample}
                onPickOutcome={(_branch, outcome) => navigate(`${navBase}/ndr/${outcome === 'delivered' ? 'delivered' : outcome === 'rto' ? 'rto-initiated' : 'undelivered'}${rangeQ}`)}
                onPickMode={mode => navigate(`${navBase}/ndr/undelivered${rangeQ}&payment=${mode}`)} />
              <NdrInsights data={ndrInsights.data} loading={ndrInsights.loading} error={ndrInsights.error}
                onRetry={ndrInsights.retry} isSample={ndrInsights.isSample}
                onReasonClick={(_code, payment) => navigate(`${navBase}/ndr/undelivered${rangeQ}${payment !== 'all' ? `&payment=${payment}` : ''}`)} />
            </section>
          );
        })()}

        {dashTab === 'summary' && (
          <SummaryTab isAdminView={!!isAdminView} topSellers={topSellers} topSellersErr={topSellersErr} couriers={couriers}
            channels={summary?.channels || []} topCustomers={summary?.topCustomers || []} topStates={summary?.topStates || []}
            fmt={fmt} fmtN={fmtN} courierIcon={courierIcon} initials={initials} />
        )}

        {dashTab !== 'overview' && dashTab !== 'shipments' && dashTab !== 'summary' && dashTab !== 'ndr' && (
          <div className="rounded-xl border border-dashed border-[#EEF2F6] bg-white py-16 text-center">
            <p className="text-[14px] font-semibold text-[#0F172A]">{DASH_TABS.find(t => t.key === dashTab)?.label} insights are coming soon</p>
            <p className="mt-1 text-[12.5px] text-[#64748B]">For now, everything is available under Overview.</p>
          </div>
        )}

        <div className={dashTab === 'overview' ? '' : 'hidden'}>
        {/* KYC Banner — never shown to employees (they're linked to parent user, not themselves) */}
        {!kycComplete && !isEmployee && (
          <div className="mb-3 bg-amber-50 border border-amber-200/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center shrink-0 text-amber-600">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-amber-900">KYC Verification Pending</h4>
                <p className="text-[10px] text-amber-700 font-medium mt-0.5">
                  Complete your KYC to unlock unlimited shipping, instant COD remittance, and secure wallet transfers.
                </p>
              </div>
            </div>
            <Link
              to={isUserRoute ? '/user/profile?tab=kyc' : '/admin/kyc'}
              className="shrink-0 h-9 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold flex items-center gap-1.5 shadow-sm transition-colors"
            >
              Complete KYC Now <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {/* ── Row 1: Top Metrics ─────────────────────────────────────── */}
        {/* Parked (removed for now, same logic when re-added):
            Delivery %  → value={`${deliveryPct}%`} icon={Percent} trend="Last 30 days" isUp
                          deliveryPct = delivered / totalShip * 100 (from /dashboard shipment overview)
            Total Orders Value → value={fmt(monthValue)} icon={IndianRupee}
                          trend={`${monthValueGrowth}% vs last month`} isUp={parseFloat(monthValueGrowth) >= 0}
            Avg. Ship Cost → value={fmt(overview?.avgShippingCost)} icon={Truck} trend="Last 30 days" isUp
            Total Shipments (orig. "Total Orders") → value={fmtN(monthOrders)} icon={CheckCircle2}
                          trend={`${monthGrowth}% vs last month`} isUp={parseFloat(monthGrowth) >= 0}
            Total Revenue → value={fmt(overview?.todaysRevenue)} icon={IndianRupee} trend="Last 30 days" isUp */}
        {/* ── Row 1b: Key metrics (seller 5 · admin 6, one row on desktop) ── */}
        <KpiGroup className="mb-3 md:rounded-2xl! md:border-[#E9EEF3]! md:shadow-[0_1px_2px_rgba(16,24,40,0.03),0_8px_24px_-16px_rgba(16,24,40,0.10)]!" cols={`grid-cols-2 md:grid-cols-3 ${isAdminView ? 'lg:grid-cols-6' : 'lg:grid-cols-5'}`}>
          <StatCardWithTrend
            title="Total Orders" icon={CheckCircle2}
            value={fmtN(rangeOrders)}
            trend={`${rangeOrdersGrowth}% vs previous period`}
            isUp={parseFloat(rangeOrdersGrowth) >= 0}
          />
          <StatCardWithTrend
            title="Total Orders Value" icon={IndianRupee}
            value={fmt(rangeValue)} deskValue={fmtINRShort(rangeValue)}
            trend={`${rangeValueGrowth}% vs previous period`}
            isUp={parseFloat(rangeValueGrowth) >= 0}
          />
          <StatCardWithTrend
            title={isAdminView ? 'Freight Billed' : 'Shipping Spend'} icon={IndianRupee}
            value={fmt(overview?.todaysRevenue)} deskValue={fmtINRShort(overview?.todaysRevenue)}
            trend={`${revenueGrowth}% vs previous period`}
            isUp={parseFloat(revenueGrowth) >= 0}
          />
          <StatCardWithTrend
            title="Avg. Ship Cost" icon={Truck}
            value={fmt(overview?.avgShippingCost)}
            trend="Selected range"
            className={isAdminView ? '' : 'hidden md:flex'}
          />
          <StatCardWithTrend
            title="Delivery %" icon={Percent} tone="success"
            value={`${deliveryPct}%`}
            trend={`${fmtN(delivered)} of ${fmtN(totalShip)} shipments`}
          />
          {isAdminView && (
            <StatCardWithTrend
              title="New Users" icon={Users}
              value={fmtN(actionCards?.newUsers)}
              trend="This month"
            />
          )}
        </KpiGroup>

        {/* ── Row 2: Action Needed ───────────────────────────────────── */}
        <KpiGroup separate title="Action Needed" hint="Open items in the selected range" cols={`grid-cols-2 sm:grid-cols-3 ${isAdminView ? 'lg:grid-cols-4 2xl:grid-cols-7' : 'lg:grid-cols-5'}`}>
          <ActionCard accent="#F59E0B" className="md:order-1" title="Pickup Delays"
            value={fmtN(overview?.delayStats?.pickupDelays || 0)}
            icon={Clock} iconColor="text-amber-500" iconBg="bg-amber-50"
            to={`${navBase}/orders/all${rangeQ}&delay=pickup`}
          />
          <ActionCard accent="#F97316" className="md:order-2" title="Late Deliveries" short="Delayed Deliveries" fullTitle="Delayed Deliveries"
            value={fmtN(overview?.delayStats?.delayedDeliveries || 0)}
            icon={AlertTriangle} iconColor="text-rose-500" iconBg="bg-rose-50"
            to={`${navBase}/orders/all${rangeQ}&delay=delivery`}
          />
          <ActionCard accent="#0EA5A4" className="md:order-6" title="Weight Disputes"
            value={fmtN(weightData?.counts?.New || 0)}
            icon={ShieldAlert} iconColor="text-purple-500" iconBg="bg-purple-50"
            to={`${navBase}/weight-discrepancy/pending${allTimeQ}`}
          />
          {isAdminView && (
            <ActionCard accent="#00A86B" className="md:order-3" title="KYC Pending" short="Pending KYC/Docs" fullTitle="Pending KYC / Documents"
              value={fmtN(actionCards?.pendingKYC)}
              icon={FileText} iconColor="text-blue-500" iconBg="bg-blue-50"
              to="/admin/users?kycStatus=pending"
            />
          )}
          {isAdminView && (
            <ActionCard accent="#EF4444" className="md:order-7" title="Negative Wallet" short="Negative Balance Sellers" fullTitle="Sellers with a negative wallet balance"
              value={fmtN(actionCards?.lowBalanceSellers)}
              icon={CreditCard} tone="critical" iconColor="text-red-500" iconBg="bg-red-50"
              to="/admin/users?balanceType=negative"
            />
          )}
          {/* TODO(backend): count of shipments with no tracking movement beyond the courier's threshold — not wired yet */}
          <ActionCard accent="#EA580C" title="Stuck Shipments" fullTitle="Shipments with no tracking movement" className="hidden md:block md:order-4"
            value={fmtN(overview?.delayStats?.stuckShipments || 0)}
            icon={PackageX} tone="critical" iconColor="text-orange-500" iconBg="bg-orange-50"
            to={`${navBase}/orders/in-transit${rangeQ}`}
          />
          <ActionCard accent="#8B5CF6" className="md:order-5" title="Pending NDR"
            value={fmtN(ndr?.actionRequired || 0)}
            icon={RotateCcw} iconColor="text-indigo-500" iconBg="bg-indigo-50"
            to={`${navBase}/ndr/action-required${rangeQ}`}
          />
        </KpiGroup>

        {/* ── Overview analytics ─────────────────────────────────────── */}
        <OverviewInsights
          ship={ship} ndr={ndr} overview={overview}
          zones={(cardData?.ordersByZone || []).map((z: any) => ({ zone: z.zone, label: zoneLabel(z.zone), count: z.count, percentage: z.percentage }))}
          navBase={navBase} rangeQ={rangeQ} fmt={fmt} isAdminView={!!isAdminView}
          paymentMode={graphs?.paymentMode || []}
          codSlot={isAdminView ? (
          <div>
                <SectionHeading title="COD Status" rightText="Current balances (not date filtered)" />
        <KpiGroup className="md:rounded-2xl! md:border-[#E9EEF3]! md:shadow-[0_1px_2px_rgba(16,24,40,0.03),0_8px_24px_-16px_rgba(16,24,40,0.10)]!" cols="grid-cols-2 md:grid-cols-4">
          <MiniStatCard smallIcon title="Total COD Pending" value={fmt(overview?.codTotal)} deskValue={fmtINRShort(overview?.codTotal)} strip stripIcon deskIcon={Wallet}        icon={FileText}   iconColor="text-purple-500"  iconBg="bg-purple-50"  to={isAdminView ? `${navBase}/cod/all-cod-orders` : `${navBase}/cod`} />
          {/* One seller: their last remittance. Whole platform: there is no single "last" one, so all-time remitted. */}
          <MiniStatCard smallIcon title={singleSeller ? 'Last COD Remitted' : 'Total COD Remitted'}
            value={fmt(singleSeller ? overview?.lastCODRemitted : overview?.codRemittedTotal)} deskValue={fmtINRShort(singleSeller ? overview?.lastCODRemitted : overview?.codRemittedTotal)} strip stripIcon deskIcon={Banknote} icon={RefreshCcw} tone="success" iconColor="text-emerald-500" iconBg="bg-emerald-50" to={isAdminView ? `${navBase}/cod/seller-cod-remittance` : `${navBase}/cod`} />
          <MiniStatCard smallIcon title="COD Initiated"      value={fmt(overview?.codAvailable)} deskValue={fmtINRShort(overview?.codAvailable)} strip stripIcon deskIcon={HandCoins}    icon={FileText}   iconColor="text-sky-500"     iconBg="bg-sky-50"     to={isAdminView ? `${navBase}/cod/all-cod-orders` : `${navBase}/cod`} />
          <MiniStatCard smallIcon title="COD To Be Remitted" value={fmt(overview?.codPending)} deskValue={fmtINRShort(overview?.codPending)} strip stripIcon deskIcon={CalendarClock}      icon={Clock}      iconColor="text-rose-400"    iconBg="bg-rose-50"    to={isAdminView ? `${navBase}/cod/seller-cod-remittance` : `${navBase}/cod`} />
        </KpiGroup>

          </div>
          ) : undefined}
        />

        {/* NDR Details → NDR tab */}

        {/* ── Row 5: Weight Discrepancy (admin) — sellers get the Weight & Remittance block below ── */}
        {isAdminView && <>
        <SectionHeading title="Weight Discrepancy Details" />
        <KpiGroup cols="grid-cols-2 md:grid-cols-4">
          <MiniStatCard title="Total Discrepancy" value={fmtN(weightData.total)}                          icon={AlertTriangle} to={`${navBase}/weight-discrepancy/all${allTimeQ}`} />
          <MiniStatCard title="New Discrepancy" value={fmtN(weightData.counts?.New || 0)}               icon={FileText}      tone="warning"  to={`${navBase}/weight-discrepancy/pending${allTimeQ}`} />
          <MiniStatCard title="Accepted Discrepancy" value={fmtN(weightData.counts?.Accepted || 0)}          icon={Package}       tone="success"  to={`${navBase}/weight-discrepancy/complete${allTimeQ}`} />
          <MiniStatCard title="Discrepancy Raised" value={fmtN(weightData.counts?.DiscrepancyRaised || 0)} icon={AlertTriangle} tone="critical" to={`${navBase}/weight-discrepancy/dispute${allTimeQ}`} />
        </KpiGroup>
        </>}

        {/* ── Seller: Weight & Remittance (bottom of Overview) ─────── */}
        {!isAdminView && (() => {
          const wTotal = Number(weightData.total) || 0;
          const wOpen = (Number(weightData.counts?.New) || 0) + (Number(weightData.counts?.DiscrepancyRaised) || 0);
          const wClosed = Math.max(wTotal - wOpen, 0);
          const panel = 'rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-sm';
          // Colours are Tailwind classes (not inline styles) so the build-time dark theme maps them too.
          // box/oValue/oIcon: the original phone boxes; tile/value: md+ divided row. Tailwind classes, so dark mode maps them.
          const TONES = {
            slate:  { box: 'bg-[#F8FAFC] border-[#E2E8F0]', oValue: 'text-[#0F172A]', oIcon: 'text-[#64748B]', tile: 'bg-[#F1F5F9] text-[#475569]', value: 'text-[#0F172A]' },
            amber:  { box: 'bg-[#FFF7ED] border-[#FED7AA]', oValue: 'text-[#C2410C]', oIcon: 'text-[#EA580C]', tile: 'bg-[#FFFBEB] text-[#D97706]', value: 'text-[#B45309]' },
            green:  { box: 'bg-[#F0FDF4] border-[#BBF7D0]', oValue: 'text-[#047857]', oIcon: 'text-[#00A86B]', tile: 'bg-[#ECFDF5] text-[#059669]', value: 'text-[#047857]' },
            blue:   { box: 'bg-[#EFF6FF] border-[#BFDBFE]', oValue: 'text-[#1D4ED8]', oIcon: 'text-[#2563EB]', tile: 'bg-[#F0FDF4] text-[#00A86B]', value: 'text-[#0F172A]' },
            violet: { box: 'bg-[#F5F3FF] border-[#DDD6FE]', oValue: 'text-[#5B21B6]', oIcon: 'text-[#7C3AED]', tile: 'bg-[#F1F5F9] text-[#475569]', value: 'text-[#0F172A]' },
          } as const;
          const Stat = ({ value, label, short, icon: Icon, tone }: { value: string; label: string; short?: string; icon: any; tone: keyof typeof TONES }) => {
            const t = TONES[tone];
            return (
              <>
                {/* phones (< md): the original tinted box */}
                <div className={`md:hidden min-w-0 rounded-xl border px-2.5 py-3 sm:px-4 sm:py-3.5 flex flex-col sm:flex-row items-start sm:justify-between gap-1.5 sm:gap-3 ${t.box}`}>
                  <Icon className={`sm:hidden w-5 h-5 shrink-0 ${t.oIcon}`} strokeWidth={1.6} fill="currentColor" fillOpacity={0.12} />
                  <div className="min-w-0 w-full">
                    <div className={`text-[clamp(15px,4.4vw,18px)] sm:text-[22px] font-bold tabular-nums leading-tight break-words ${t.oValue}`}>{value}</div>
                    <div className="mt-1 text-[11px] sm:text-[13px] leading-tight text-[#475569] break-words sm:truncate"><span className="sm:hidden">{short || label}</span><span className="hidden sm:inline">{label}</span></div>
                  </div>
                  <Icon className={`hidden sm:block w-7 h-7 shrink-0 ${t.oIcon}`} strokeWidth={1.4} fill="currentColor" fillOpacity={0.12} />
                </div>
                {/* md+: one cell of a divided row — tile + figure, left-aligned so the cell has no dead space */}
                <div className="hidden md:flex min-w-0 px-5 py-4 items-center gap-3.5">
                  <span aria-hidden className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${t.tile}`}>
                    <Icon className="w-6 h-6" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0">
                    <div className={`text-[22px] font-bold tracking-[-0.02em] tabular-nums leading-7 whitespace-nowrap ${t.value}`} title={value}>{value}</div>
                    <div className="mt-0.5 text-[12.5px] leading-4 text-[#64748B] truncate" title={label}>{short || label}</div>
                  </div>
                </div>
              </>
            );
          };
          return (
            <section className="mt-6">
              <h3 className="mb-3 text-[15px] font-semibold text-[#0F172A]">Weight &amp; Remittance</h3>

              {/* phones (< md): the original stacked panels, unchanged */}
              <div className="md:hidden grid grid-cols-1 gap-3 sm:gap-4">
                <div className={panel}>
                  <h4 className="text-[14px] font-semibold text-[#0F172A]">Weight Discrepancies</h4>
                  <p className="text-[12px] text-[#94A3B8]">Billed weight vs. declared weight disputes</p>
                  <div className="mt-3 sm:mt-4 grid grid-cols-3 gap-2 sm:gap-3">
                    <Stat value={fmtN(wTotal)} label="Total Discrepancies" short="Total" icon={Scale} tone="slate" />
                    <Stat value={fmtN(wOpen)} label="Open Discrepancies" short="Open" icon={AlertTriangle} tone="amber" />
                    <Stat value={fmtN(wClosed)} label="Closed Discrepancies" short="Closed" icon={CheckCircle2} tone="green" />
                  </div>
                </div>
                <div className={panel}>
                  <h4 className="text-[14px] font-semibold text-[#0F172A]">COD Remittance</h4>
                  <p className="text-[12px] text-[#94A3B8]">Cash-on-delivery payout schedule</p>
                  <div className="mt-3 sm:mt-4 grid grid-cols-2 gap-2 sm:gap-3">
                    <Stat value={fmt(overview?.codPending)} label="Upcoming Remittance Amount" short="Upcoming Remittance" icon={Wallet} tone="blue" />
                    <Stat value={fmt(overview?.lastCODRemitted)} label="Last Remitted" icon={Landmark} tone="violet" />
                  </div>
                </div>
              </div>

              {/* md+: two compact panels — title bar and one divided figures row. Columns are sized 3:2
                  to match the number of figures, so every figure cell is the same width. */}
              {(() => {
                const shell = 'flex flex-col rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden';
                const head = (title: string, action?: React.ReactNode) => (
                  <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-[#EEF2F6]">
                    <h4 className="text-[14px] font-semibold text-[#0F172A] leading-5">{title}</h4>
                    {action}
                  </div>
                );
                return (
                  <div className="hidden md:grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-4 items-stretch">
                    <div className={shell}>
                      {head('Weight Discrepancies')}
                      <div className="flex-1 grid grid-cols-3 divide-x divide-[#EEF2F6]">
                        <Stat value={fmtN(wTotal)} label="Total Discrepancies" short="Total" icon={Scale} tone="slate" />
                        <Stat value={fmtN(wOpen)} label="Open Discrepancies" short="Open" icon={AlertTriangle} tone="amber" />
                        <Stat value={fmtN(wClosed)} label="Closed Discrepancies" short="Closed" icon={CheckCircle2} tone="green" />
                      </div>
                    </div>
                    <div className={shell}>
                      {head('COD Remittance',
                        <Link to="/user/seller-remittance/early-cod" className="group shrink-0 inline-flex items-center gap-1 h-7 pl-2 pr-1.5 rounded-full bg-[#ECFDF5] text-[12px] font-semibold text-[#047857] hover:bg-[#D1FAE5] transition-colors">
                          <Zap className="w-3.5 h-3.5" />Get Early COD<ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                        </Link>)}
                      <div className="flex-1 grid grid-cols-2 divide-x divide-[#EEF2F6]">
                        <Stat value={fmt(overview?.codPending)} label="Upcoming Remittance" short="Upcoming Remittance" icon={Wallet} tone="blue" />
                        <Stat value={fmt(overview?.lastCODRemitted)} label="Last Remitted" icon={Landmark} tone="violet" />
                      </div>
                    </div>
                  </div>
                );
              })()}
            </section>
          );
        })()}

        {/* Row 7 (Couriers Split / Payment Mode / Pickup & Delivery Performance) → moved: courier split + pickup & delivery to Shipments tab, payment mode into OverviewInsights */}

        {/* Row 8 (Zone / Weight / Delivered vs RTO vs Undelivered) → all moved: zone + DRU live in OverviewInsights, weight in Shipments tab */}

        {/* Top Performing Sellers + Couriers Summary → Summary tab (SummaryTab.tsx) */}

        </div>
        </motion.div>
        </div>
        </motion.div>
      </div>
      </CardLinksContext.Provider>

      {/* ── Wallet Recharge ad — user side only, floating bottom-right, first time per login session ── */}
      {!isAdminView && (
        <AnimatePresence>
          {showWalletAd && (
            <motion.div
              key="wallet-ad"
              initial={{ opacity: 0, y: 56, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.85, transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
              transition={{ type: 'spring', stiffness: 340, damping: 26, mass: 0.9 }}
              className="fixed bottom-4 right-4 z-[300] w-[320px] max-w-[calc(100vw-32px)]"
              style={{ transformOrigin: 'bottom right' }}
            >
              <motion.div
                whileHover={{ scale: 1.015, y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 400, damping: 20 }}
                className="relative rounded-xl overflow-hidden border border-[#EEF2F6] shadow-[0_12px_40px_-8px_rgba(0,0,0,0.25)] bg-white"
              >
                <motion.button
                  type="button"
                  onClick={() => navigate('/user/wallet?tab=Wallet%20Recharge&recharge=1')}
                  className="block w-full text-left cursor-pointer"
                  aria-label="Recharge your wallet"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.35, delay: 0.3 }}
                >
                  <ProtectedAdImage src={walletRechargeAdImg} />
                </motion.button>
                <motion.button
                  onClick={(e) => { e.stopPropagation(); dismissWalletAd(); }}
                  aria-label="Dismiss ad"
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.25, delay: 0.45 }}
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-white/90 hover:bg-white shadow-sm border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] transition-colors"
                >
                  <X className="w-4 h-4" />
                </motion.button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </AdminLayout>
  );
}
