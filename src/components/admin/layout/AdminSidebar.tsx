import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../../../hooks/useAuth';
import { useTheme } from '../../../context/ThemeContext';
import { NavLink, useLocation } from 'react-router-dom';
import { useAdminTab } from '../../../context/AdminUserContext';
import { useShippingMode } from '../../../context/shippingMode';
import { isAdminPanelPath, isCargoAllowedPath } from '../../../config/cargo';
import { ModeSwitch } from './ModeSwitch';
import { AdminCargoSwitch } from './AdminCargoSwitch';
import { hasPermission, hasAnyView, showAccessDenied } from '../../../utils/permissions';
import {
  Home,
  Wallet,
  Wrench,
  Settings,
  Truck,
  Monitor,
  Star,
  Users,
  ShoppingCart,
  FileText,
  Banknote,
  HandCoins,
  Scale,
  Bell,
  AlertCircle,
  Route,
  Calendar,
  Mail,
  ShieldAlert,
  Building2,
  Target, Gauge, PhoneCall, BellRing,
  RotateCcw,
  X,
  ChevronRight,
  ChevronDown,
  LogOut,
  MapPin,
  HelpCircle,
  TrendingUp,
  Zap,
  ShieldCheck,
  Palette,
  LayoutDashboard,
  Lock,
  ListChecks,
  MessageSquare,
  ScrollText,
  Contact,
  History,
  LifeBuoy,
  Boxes,
  UserCheck,
  LineChart,
  Briefcase,
  BadgePercent,
  MessageSquareWarning,
  CalendarCheck,
  ClipboardList,
  CalendarClock,
  UserSearch,
  IdCard,
} from 'lucide-react';

const LOGO_URL = '/logo-white.png';

// `permission` is a module key from utils/permissions.ts. Employees SEE every item of their panel;
// the ones they hold no View right for are locked (a click opens the "no access" popup).
interface MenuItem {
  name: string;
  path: string;
  icon: any;
  adminOnly?: boolean;
  userOnly?: boolean;
  permission?: string;
  noEmployee?: boolean; // owner-only: hidden from all employees regardless of their access rights
  isNew?: boolean;
}

interface MenuGroup {
  label?: string;
  icon?: any;
  path?: string;
  isBeta?: boolean;
  adminOnly?: boolean;
  userOnly?: boolean;
  items?: MenuItem[];
  divider?: boolean;
  permission?: string; // only for groups that are themselves a link (no items)
  salesEmployeeOnly?: boolean;
  /** KAM (Key Account Manager) panel: shown only to KAM employees */
  kamOnly?: boolean;
  /** HR panel: shown to HR employees (next to the modules they were granted) */
  hrOnly?: boolean;
  /** Centralized escalations: Operations, Sales and Technical in the admin panel (KAM has its own entry above). */
  escalation?: boolean;
}

const MENU_GROUPS: MenuGroup[] = [
  {
    label: 'Home',
    icon: Home,
    path: '/user/home',
    userOnly: true,
  },
  {
    label: 'Dashboard',
    icon: LayoutDashboard,
    path: '/admin/dashboard'
  },
  {
    label: 'Internal CRM',
    icon: Building2,
    path: '/internal-crm/shipments',
    isBeta: true,
    adminOnly: true,
    permission: 'internalCrm',
  },
  {
    label: 'Sales Dashboard',
    icon: Target,
    path: '/admin/sales',
    adminOnly: true,
    permission: 'sales',
    salesEmployeeOnly: true,
  },
  // ---- KAM panel (KAM employees only; pages under /admin/kam) ----
  { label: 'Dashboard', icon: LayoutDashboard, path: '/admin/kam/dashboard', kamOnly: true },
  { label: 'My Sellers', icon: Users, path: '/admin/kam/sellers', kamOnly: true },
  { label: 'Seller Analytics', icon: LineChart, path: '/admin/kam/analytics', kamOnly: true },
  { label: 'Shipments', icon: Truck, path: '/admin/kam/shipments', kamOnly: true },
  { label: 'Follow-ups', icon: CalendarCheck, path: '/admin/kam/follow-ups', kamOnly: true },
  { label: 'Escalations', icon: MessageSquareWarning, path: '/admin/escalations', kamOnly: true },
  { label: 'Finance', icon: Wallet, path: '/admin/kam/finance', kamOnly: true },
  { label: 'Pricing & Requests', icon: BadgePercent, path: '/admin/kam/requests', kamOnly: true },
  { label: 'Communication', icon: PhoneCall, path: '/admin/kam/communication', kamOnly: true },
  { label: 'Reports', icon: FileText, path: '/admin/kam/reports', kamOnly: true },
  { label: 'My Performance', icon: Gauge, path: '/admin/kam/performance', kamOnly: true },
  // ---- HR panel (HR employees; pages under /admin/hr) ----
  { label: 'HR Dashboard', icon: LayoutDashboard, path: '/admin/hr/dashboard', hrOnly: true },
  {
    label: 'Recruitment', icon: UserSearch, hrOnly: true, items: [
      { name: 'Job Openings', path: '/admin/hr/jobs', icon: Briefcase },
      { name: 'Recruitment CRM', path: '/admin/hr/candidates', icon: Users },
      { name: 'Interviews', path: '/admin/hr/interviews', icon: CalendarClock },
      { name: 'Follow-ups', path: '/admin/hr/follow-ups', icon: CalendarCheck },
    ],
  },
  {
    label: 'Hiring', icon: UserCheck, hrOnly: true, items: [
      { name: 'Offer Management', path: '/admin/hr/offers', icon: ScrollText },
      { name: 'Onboarding', path: '/admin/hr/onboarding', icon: ListChecks },
    ],
  },
  {
    label: 'People', icon: IdCard, hrOnly: true, items: [
      { name: 'Employee Directory', path: '/admin/hr/employees', icon: Users },
      { name: 'Attendance & Leaves', path: '/admin/hr/attendance', icon: CalendarCheck },
    ],
  },
  { label: 'HR Communication', icon: PhoneCall, path: '/admin/hr/communication', hrOnly: true },
  { label: 'Daily Reports', icon: ClipboardList, path: '/admin/hr/reports', hrOnly: true },
  { label: 'My Tasks', icon: ListChecks, path: '/admin/hr/tasks', hrOnly: true },
  { label: 'My HR Performance', icon: Gauge, path: '/admin/hr/performance', hrOnly: true },
  {
    label: 'Tasks',
    icon: ListChecks,
    path: '/admin/tasks',
    adminOnly: true,
    permission: 'sales',
    salesEmployeeOnly: true,
  },
  {
    label: 'Rate Comparison',
    icon: Scale,
    path: '/admin/rate-comparison',
    adminOnly: true,
    permission: 'sales',
    salesEmployeeOnly: true,
  },
  {
    label: 'Orders',
    icon: ShoppingCart,
    path: '/admin/orders',
    permission: 'orders',
  },
  {
    label: 'NDR',
    icon: RotateCcw,
    path: '/admin/ndr',
    permission: 'ndr',
  },
  { label: 'Escalations', icon: MessageSquareWarning, path: '/admin/escalations', escalation: true },

  { divider: true },
  {
    label: 'Finance',
    icon: Wallet,
    items: [
      { name: 'Wallet', path: '/admin/wallet', icon: Wallet, permission: 'wallet' },
      { name: 'COD', path: '/admin/cod', icon: Banknote, permission: 'cod' },
      // admin panel only: sellers see their own dues in the banner, never this queue (without adminOnly the seller
      // panel showed it as /user/wallet-recovery, a page that does not exist: blank screen)
      { name: 'Wallet Recovery', path: '/admin/wallet-recovery', icon: HandCoins, adminOnly: true, permission: 'walletRecovery' },
    ]
  },
  {
    label: 'Reports',
    icon: FileText,
    items: [
      { name: 'Reports', path: '/admin/reports', icon: FileText, permission: 'reportsHub' },
      { name: 'Performance', path: '/admin/performance', icon: TrendingUp, adminOnly: true, permission: 'performance' },
    ]
  },
  {
    label: 'Tools',
    icon: Wrench,
    items: [
      { name: 'Weight Discrepancy', path: '/admin/weight-discrepancy', icon: Scale, permission: 'weightDiscrepancy' },
      { name: 'Notification', path: '/admin/notification', icon: Bell, permission: 'notification' },
      { name: 'Announcements', path: '/admin/announcement', icon: AlertCircle, adminOnly: true, permission: 'announcement' },
      { name: 'Manage VAS', path: '/admin/vas', icon: Zap, adminOnly: true, noEmployee: true },
      { name: 'Rate Calculator', path: '/user/rate-calculator', icon: Wrench, userOnly: true, permission: 'rateCalculator' },
    ]
  },
  {
    label: 'Value Added Services',
    icon: Zap,
    userOnly: true,
    items: [
      { name: 'Seller Remittance', path: '/user/seller-remittance/early-cod', icon: Wallet, userOnly: true, permission: 'sellerRemittance' },
      { name: 'RTO Score', path: '/user/vas/rto-score', icon: Gauge, userOnly: true },
      { name: 'Secure', path: '/user/vas/auto-secure', icon: ShieldCheck, userOnly: true, permission: 'vasSecure' },
      { name: 'Branded Tracking Page', path: '/user/vas/branded-tracking', icon: Palette, userOnly: true, permission: 'brandedTracking' },
      { name: 'NDR Follow-ups', path: '/user/vas/ndr-followups', icon: PhoneCall, userOnly: true },
      // Hidden for now:       { name: 'QuickBoost', path: '/user/vas/delivery-boost', icon: Rocket, userOnly: true },
      { name: 'Notify', path: '/user/vas/notify', icon: BellRing, userOnly: true },
      // Hidden for now:       { name: 'QuickSure', path: '/user/vas/shipsure', icon: PackageCheck, userOnly: true, isNew: true },
      { name: 'View all VAS', path: '/user/vas', icon: Zap, userOnly: true },
    ]
  },
  {
    label: 'Setup & Manage',
    icon: Settings,
    items: [
      { name: 'Users', path: '/admin/users', icon: Users, adminOnly: true, permission: 'users' },
      { name: 'KYC Review', path: '/admin/kyc-review', icon: ShieldCheck, adminOnly: true, permission: 'users' },
      { name: 'Employees', path: '/admin/roles', icon: Users, adminOnly: true, permission: 'employees' },
      { name: 'Status Map', path: '/admin/status-map', icon: Route, adminOnly: true, permission: 'statusMap' },
      { name: 'EDD Mapping', path: '/admin/edd-mapping', icon: Calendar, adminOnly: true, permission: 'eddMapping' },
      { name: 'EPD Mapping', path: '/admin/epd-mapping', icon: Calendar, adminOnly: true, permission: 'epdMapping' },
      { name: 'Agreement', path: '/admin/agreement', icon: FileText, adminOnly: true, permission: 'agreement' },
      { name: 'Complete KYC', path: '/admin/kyc', icon: FileText, userOnly: true, noEmployee: true },
      { name: 'Employees', path: '/user/employees', icon: Users, userOnly: true, noEmployee: true },
      { name: 'Pickup Address', path: '/admin/settings/pickup-address', icon: MapPin, permission: 'pickupAddress' },
      { name: 'Customers', path: '/user/customers', icon: Contact, userOnly: true, isNew: true },
      { name: 'Catalogue', path: '/user/catalogue', icon: Boxes, userOnly: true, isNew: true },
      { name: 'Channels', path: '/user/channels', icon: ShoppingCart, userOnly: true, permission: 'channels' },
      { name: 'Courier', path: '/user/courier-setup', icon: Truck, userOnly: true, permission: 'courierSetup' },
      { name: 'Settings', path: '/user/settings', icon: Settings, userOnly: true, permission: 'settings' },
    ]
  },
  {
    label: 'Courier',
    icon: Truck,
    adminOnly: true,
    items: [
      { name: 'Couriers', path: '/admin/couriers', icon: Truck, permission: 'couriers' },
      { name: 'Rate Card', path: '/admin/rate-card', icon: Banknote, permission: 'rateCard' },
    ]
  },
  {
    label: 'System',
    icon: Monitor,
    adminOnly: true,
    items: [
      { name: 'Support Tickets', path: '/admin/support', icon: Mail, permission: 'support' },
      { name: 'Claims', path: '/admin/claims', icon: ShieldAlert, permission: 'support', isNew: true },
      // { name: 'System Settings', path: '/admin/settings', icon: Settings, noEmployee: true },
      { name: 'Companies', path: '/admin/companies', icon: Building2, noEmployee: true },
      { name: 'Sales Management', path: '/admin/sales-management', icon: Target, permission: 'salesTeam|salesKyc' },
      { name: 'KAM Management', path: '/admin/kam-management', icon: Briefcase, noEmployee: true, isNew: true },
      { name: 'HR Monitoring', path: '/admin/hr-monitoring', icon: UserSearch, noEmployee: true, isNew: true },
      { name: 'Seller Feedback', path: '/admin/seller-feedback', icon: MessageSquare, permission: 'sellerFeedback' },
      { name: 'Callback Requests', path: '/admin/callback-requests', icon: PhoneCall, permission: 'callbackRequests' },
      { name: 'System Logs', path: '/admin/system-logs', icon: ScrollText, noEmployee: true },
      { name: 'Audit Logs', path: '/admin/audit', icon: History, noEmployee: true },
      { name: 'Employee Monitoring', path: '/admin/employee-monitoring', icon: UserCheck, noEmployee: true, isNew: true },
    ]
  },
  {
    label: 'Referral',
    icon: Star,
    path: '/admin/referral',
    adminOnly: true,
    permission: 'referral',
  },
  {
    label: 'Support',
    icon: HelpCircle,
    path: '/admin/support',
    userOnly: true,
    permission: 'support',
  },
  // lost & damage claims (/user/claims; B2C only — Cargo's allowed paths leave it out)
  {
    label: 'Claims',
    icon: ShieldAlert,
    path: '/admin/claims',
    userOnly: true,
    permission: 'support',
  },
];

interface AdminSidebarProps {
  isMobileOpen?: boolean;
  onMobileClose?: () => void;
}

export function AdminSidebar({ isMobileOpen = false, onMobileClose }: AdminSidebarProps) {
  const location = useLocation();
  const [mobileExpandedGroup, setMobileExpandedGroup] = useState<string | null>(null);
  // Desktop flyouts open upward only when their icon sits in the lower half of the screen. Counting groups instead
  // opened a short menu (e.g. Internal CRM + System) upward, and its top items (Support Tickets) went under the header.
  const [flyUp, setFlyUp] = useState<Record<number, boolean>>({});
  const { isAdmin, adminTab, isEmployee, employeeAccessRights, isSalesEmployee, salesHasAdminAccess, isKamEmployee, isHrEmployee } = useAdminTab();
  const { logout } = useAuth();
  const isDark = useTheme().theme === 'dark';
  const isAdminView = isAdmin && adminTab;
  const isImpersonating = !!localStorage.getItem('admin_token_backup');
  const { isCargo } = useShippingMode();
  const cargoView = isCargo;

  // Replace /admin/ prefix with /user/ when in user mode
  const resolvePath = (path: string) => {
    if (!isAdminView && path.startsWith('/admin/')) {
      return path.replace('/admin/', '/user/');
    }
    return path;
  };

  // Visible to the employee but not permitted ("a|b": either module opens it)
  const isLocked = (permission?: string) =>
    isEmployee && !!permission && !hasAnyView(employeeAccessRights, permission);

  // Admin-panel employees only see the modules they were given View access to (no locked items).
  const hideLocked = isEmployee && isAdminView;

  const notifyLocked = (label?: string) =>
    showAccessDenied(`You don't have access to ${label ? `"${label}"` : 'this page'}. Please contact your administrator.`);

  const filterItems = (items?: MenuItem[]) =>
    (items || []).filter(item => {
      if (item.adminOnly && !isAdminView) return false;
      if (item.userOnly && isAdminView) return false;
      if (cargoView && !isCargoAllowedPath(resolvePath(item.path))) return false;
      if (isEmployee && item.noEmployee) return false;
      if (hideLocked && isLocked(item.permission)) return false;
      return true;
    });

  const filterItemsOk = (group: MenuGroup) => !group.items || filterItems(group.items).length > 0;
  const shouldShowGroup = (group: MenuGroup) => {
    // Sales people: their Sales Dashboard, Tasks and Rate Comparison always; next to them only the admin-panel
    // modules they were also given (the rules below, like any admin-panel employee).
    // KAM people see only their KAM panel; the KAM groups are hidden from everyone else.
    if (isKamEmployee) return !!group.kamOnly;
    if (group.kamOnly) return false;
    if (group.escalation) return isAdminView && !isHrEmployee;
    // HR people get the HR panel on top of their granted modules; their landing page is the HR Dashboard.
    if (group.hrOnly) return isHrEmployee && filterItemsOk(group);
    if (isHrEmployee && group.path === '/admin/dashboard') return false;
    if (isSalesEmployee && group.salesEmployeeOnly) return true;
    if (isSalesEmployee && !salesHasAdminAccess) return false;
    if (group.divider) return true;
    if (group.salesEmployeeOnly) return false;
    // Main dashboard: admin-panel employees (sales people included) only see it with the Dashboard permission.
    if (hideLocked && group.path === '/admin/dashboard' && !hasPermission(employeeAccessRights, 'dashboard', 'view')) return false;
    if (group.adminOnly && !isAdminView) return false;
    if (group.userOnly && isAdminView) return false;
    if (cargoView && group.path && !isCargoAllowedPath(group.path === '/admin/dashboard' ? (isAdminView ? '/admin/dashboard' : '/user/dashboard') : resolvePath(group.path))) return false;
    if (hideLocked && group.path && isLocked(group.permission)) return false;
    if (group.items) return filterItems(group.items).length > 0;
    return true;
  };

  const getIsGroupActive = (items?: MenuItem[]) => {
    if (!items) return false;
    return filterItems(items).some(item => location.pathname.startsWith(resolvePath(item.path)));
  };

  // Dashboard is active on both /admin/dashboard and /user/dashboard
  const dashboardPath = location.pathname === '/user/dashboard' ? '/user/dashboard' : '/admin/dashboard';

  const handleMobileNavClick = () => {
    onMobileClose?.();
    setMobileExpandedGroup(null);
  };

  const visibleGroups = MENU_GROUPS.filter(shouldShowGroup);

  // ── mobile drawer helpers ──
  // Help & Support shortcut in the drawer footer — only when the support page is in this user's menu and unlocked
  const supportPath = (() => {
    for (const g of visibleGroups) {
      if (g.path === '/admin/support') return isLocked(g.permission) ? null : resolvePath(g.path);
      const it = filterItems(g.items).find(i => i.path === '/admin/support');
      if (it) return isLocked(it.permission) ? null : resolvePath(it.path);
    }
    return null;
  })();
  // Opening the drawer expands the group holding the current page; lock page scroll behind it
  useEffect(() => {
    if (!isMobileOpen) return;
    const activeGroup = visibleGroups.find(g => !g.path && filterItems(g.items).length > 1 && getIsGroupActive(g.items));
    setMobileExpandedGroup(activeGroup?.label ?? null);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMobileOpen]);

  // Cargo trims most groups to one entry (e.g. System → only Support Tickets); a group shown as that single
  // link takes the entry's own icon and name there, so it doesn't show the group's (System's monitor icon).
  const groupDisplay = (group: MenuGroup, singleItem?: MenuItem) => {
    if (cargoView && singleItem) {
      const isSupport = singleItem.path === '/admin/support';
      return {
        Icon: (isSupport ? HelpCircle : singleItem.icon) as React.ComponentType<{ className?: string; strokeWidth?: number }>,
        label: isSupport ? 'Support' : singleItem.name,
      };
    }
    return { Icon: group.icon as React.ComponentType<{ className?: string; strokeWidth?: number }>, label: group.label };
  };

  return (
    <>
      {/* Desktop Sidebar — hidden on mobile */}
      <aside className={`hidden md:flex fixed left-0 w-[68px] bg-[#0F172A] z-[100] flex-col items-center py-4 border-r border-[#1E293B] top-0 h-screen`}>

        {/* Logo */}
        <div className="w-full flex justify-center mb-8">
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
            <img src={LOGO_URL} alt="QP" className="w-6 object-contain" />
          </div>
        </div>

        {/* Navigation Menu */}
        <nav className="flex-1 w-full flex flex-col gap-2 items-center px-2">
          {visibleGroups.map((group, index) => {
            if (group.divider) {
              return <div key={index} className="w-8 border-b border-[#1E293B] my-1 opacity-50" />;
            }

            const filteredGroupItems = group.items ? filterItems(group.items) : [];
            // If only one item is visible after filtering (e.g. user sees "Reports" but not "Performance"),
            // navigate directly instead of opening a flyout popup.
            const singleItem = !group.path && filteredGroupItems.length === 1 ? filteredGroupItems[0] : undefined;
            const resolvedGroupPath = group.path
              ? resolvePath(group.path)
              : (singleItem ? resolvePath(singleItem.path) : undefined);
            const linkPermission = group.path ? group.permission : singleItem?.permission;
            const linkLocked = isLocked(linkPermission);

            const isActive = resolvedGroupPath
              ? (location.pathname.startsWith(resolvedGroupPath) ||
                 (group.path === '/admin/dashboard' && location.pathname === '/user/dashboard'))
              : getIsGroupActive(group.items);

            const { Icon, label: groupLabel } = groupDisplay(group, singleItem);

            return (
              <div
                key={index}
                className="relative group w-full"
                onMouseEnter={e => {
                  const up = e.currentTarget.getBoundingClientRect().top > window.innerHeight / 2;
                  setFlyUp(p => (p[index] === up ? p : { ...p, [index]: up }));
                }}
              >
                {/* Main Icon Button */}
                {resolvedGroupPath ? (
                  linkLocked ? (
                    <button
                      type="button"
                      title={`${groupLabel} — no access`}
                      onClick={() => notifyLocked(singleItem?.name ?? group.label)}
                      className="relative w-full h-12 flex items-center justify-center rounded-xl transition-all duration-200 text-[#94A3B8]/50 hover:bg-white/5"
                    >
                      <Icon className="w-[22px] h-[22px]" strokeWidth={2} />
                      <Lock className="absolute bottom-1.5 right-2.5 w-2.5 h-2.5 text-[#94A3B8]" strokeWidth={2.5} />
                    </button>
                  ) : (
                    <NavLink
                      to={group.path === '/admin/dashboard' ? dashboardPath : resolvedGroupPath}
                      title={groupLabel}
                      className={`w-full h-12 flex items-center justify-center rounded-xl transition-all duration-200
                        ${isActive
                          ? 'bg-[#00A86B] text-white shadow-lg shadow-[#00A86B]/20'
                          : 'text-[#94A3B8] hover:bg-white/10 hover:text-white'}`}
                    >
                      <Icon className="w-[22px] h-[22px]" strokeWidth={2} />
                    </NavLink>
                  )
                ) : (
                  <div
                    className={`w-full h-12 flex items-center justify-center rounded-xl cursor-pointer transition-all duration-200
                      ${isActive
                        ? 'bg-[#00A86B]/10 text-[#00A86B]'
                        : 'text-[#94A3B8] hover:bg-white/10 hover:text-white'}`}
                  >
                    <Icon className="w-[22px] h-[22px]" strokeWidth={isActive ? 2.5 : 2} />
                  </div>
                )}

                {/* Flyout Menu Container — only shown when 2+ items are visible */}
                {filteredGroupItems.length > 1 && (
                  <div className={`absolute left-full ml-2 invisible opacity-0 group-hover:visible group-hover:opacity-100 transition-all duration-200 z-[100] ${flyUp[index] ? 'bottom-0' : 'top-0'}`}>
                    <div className="bg-white rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.15)] border border-[#E2E8F0] min-w-[200px] overflow-hidden py-2">
                      <div className="px-4 py-2 border-b border-[#E2E8F0] mb-2 flex justify-between items-center">
                        <p className="text-[12px] font-bold text-[#64748B] uppercase tracking-wider">{group.label}</p>
                        {group.isBeta && <span className="text-[9px] font-bold bg-[#00A86B]/10 text-[#00A86B] px-1.5 py-0.5 rounded-md">BETA</span>}
                      </div>

                      <div className="flex flex-col">
                        {filteredGroupItems.map((item, i) => {
                          const resolvedItemPath = resolvePath(item.path);
                          const isSubActive = location.pathname === resolvedItemPath;
                          if (isLocked(item.permission)) {
                            return (
                              <button
                                key={i}
                                type="button"
                                title="You don't have access"
                                onClick={() => notifyLocked(item.name)}
                                className="flex items-center gap-3 px-4 py-2.5 text-left text-[#94A3B8] hover:bg-[#F8FAFC] transition-colors"
                              >
                                <item.icon className="w-[18px] h-[18px]" strokeWidth={2} />
                                <span className="text-[13px] font-medium">{item.name}</span>
                                <Lock className="ml-auto w-3 h-3 shrink-0" strokeWidth={2.5} />
                              </button>
                            );
                          }
                          return (
                            <NavLink
                              key={i}
                              to={resolvedItemPath}
                              className={`flex items-center gap-3 px-4 py-2.5 transition-colors
                                ${isSubActive
                                  ? 'bg-[#F0FDF4] text-[#00A86B]'
                                  : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'}`}
                            >
                              <item.icon className="w-[18px] h-[18px]" strokeWidth={2} />
                              <span className={`text-[13px] ${isSubActive ? 'font-bold' : 'font-medium'}`}>
                                {item.name}
                              </span>
                              {item.isNew && <span className="ml-auto text-[9px] font-bold bg-[#00A86B] text-white px-1.5 py-0.5 rounded-md shrink-0">New</span>}
                            </NavLink>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

              </div>
            );
          })}
        </nav>

      </aside>

      {/* Mobile Sidebar Drawer — visible only on mobile when toggled */}
      <AnimatePresence>
        {isMobileOpen && (
          <div className="md:hidden fixed inset-0 z-[200]">
            {/* Backdrop */}
            <motion.div
              className="absolute inset-0 bg-[#0F172A]/45 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={handleMobileNavClick}
            />
            {/* Drawer */}
            <motion.aside
              className="absolute left-0 top-0 h-full w-[min(66vw,240px)] bg-white rounded-r-[20px] shadow-[8px_0_40px_-12px_rgba(15,23,42,0.35)] flex flex-col overflow-hidden"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 420, damping: 40, mass: 0.8 }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={{ left: 0.35, right: 0 }}
              onDragEnd={(_, info) => { if (info.offset.x < -80 || info.velocity.x < -500) handleMobileNavClick(); }}
            >
              {/* Header: logo + close */}
              <div className="flex items-center justify-between pl-5 pr-3 pt-4 pb-3 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <img src={isDark ? '/logo-white-wide.png' : '/logo-color-wide.png'} alt="QuickPost" className="h-9 w-auto max-w-[150px] object-contain" />
                  {(isSalesEmployee || cargoView) && (
                    <span className="text-[9.5px] font-bold tracking-[0.14em] uppercase text-[#00875A] bg-[#E8F7F0] px-1.5 py-0.5 rounded">
                      {isSalesEmployee ? 'Sales' : 'Cargo'}
                    </span>
                  )}
                </div>
                <button
                  onClick={handleMobileNavClick}
                  aria-label="Close menu"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] active:bg-[#E2E8F0] transition-colors"
                >
                  <X className="w-[18px] h-[18px]" />
                </button>
              </div>

              {!isAdminView && location.pathname === '/user/home' && (
                <div className="px-4 pb-3 shrink-0">
                  <ModeSwitch variant="light" layoutId="mode-switch-pill-drawer" />
                </div>
              )}
              {isAdminPanelPath(location.pathname) && !isSalesEmployee && (
                <div className="px-4 pb-3 shrink-0">
                  <AdminCargoSwitch variant="light" />
                </div>
              )}

              <div className="mx-4 border-t border-[#EEF2F6] shrink-0" />

              {/* Navigation */}
              <nav className="flex-1 overflow-y-auto overscroll-contain px-3 py-2.5">
                {visibleGroups.map((group, index) => {
                  if (group.divider) {
                    return <div key={index} className="mx-3 my-2 border-t border-[#EEF2F6]" />;
                  }

                  const filteredGroupItems = group.items ? filterItems(group.items) : [];
                  const singleItem = !group.path && filteredGroupItems.length === 1 ? filteredGroupItems[0] : undefined;
                  const resolvedGroupPath = group.path
                    ? resolvePath(group.path)
                    : (singleItem ? resolvePath(singleItem.path) : undefined);
                  const linkPermission = group.path ? group.permission : singleItem?.permission;
                  const linkLocked = isLocked(linkPermission);

                  const isActive = resolvedGroupPath
                    ? (location.pathname.startsWith(resolvedGroupPath) ||
                       (group.path === '/admin/dashboard' && location.pathname === '/user/dashboard'))
                    : getIsGroupActive(group.items);

                  const { Icon, label: groupLabel } = groupDisplay(group, singleItem);
                  const rowBase = 'relative w-full flex items-center gap-2.5 min-h-[42px] py-1.5 pl-2 pr-2.5 rounded-xl mb-1.5 text-left transition-colors';
                  const iconTile = (active: boolean) => (
                    <span className={`w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 transition-colors ${active ? 'bg-[#00A86B] text-white shadow-[0_4px_10px_-4px_rgba(0,168,107,0.7)]' : 'bg-[#F1F5F9] text-[#475569]'}`}>
                      <Icon className="w-[17px] h-[17px]" strokeWidth={2} />
                    </span>
                  );

                  // Direct link (also handles single-item groups collapsed to one path)
                  if (resolvedGroupPath) {
                    if (linkLocked) {
                      return (
                        <button key={index} type="button" onClick={() => notifyLocked(singleItem?.name ?? group.label)} className={`${rowBase} text-[#94A3B8]`}>
                          <span className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 bg-[#F8FAFC] text-[#CBD5E1]"><Icon className="w-[17px] h-[17px]" strokeWidth={2} /></span>
                          <span className="text-[14px] font-medium">{groupLabel}</span>
                          <Lock className="w-3.5 h-3.5 ml-auto" strokeWidth={2.5} />
                        </button>
                      );
                    }
                    return (
                      <NavLink
                        key={index}
                        to={group.path === '/admin/dashboard' ? dashboardPath : resolvedGroupPath}
                        onClick={handleMobileNavClick}
                        className={`${rowBase} ${isActive ? 'bg-[#E8F7F0] text-[#00875A]' : 'text-[#1E293B] active:bg-[#F1F5F9]'}`}
                      >
                        {isActive && <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-[#00A86B]" />}
                        {iconTile(isActive)}
                        <span className={`text-[14px] leading-[18px] ${isActive ? 'font-semibold' : 'font-medium'}`}>{groupLabel}</span>
                        {group.isBeta && <span className="ml-auto text-[9px] font-bold tracking-wide bg-[#E8F7F0] text-[#00875A] px-1.5 py-0.5 rounded">BETA</span>}
                      </NavLink>
                    );
                  }

                  // Expandable group
                  const isExpanded = mobileExpandedGroup === group.label;
                  return (
                    <div key={index} className="mb-1.5">
                      <button
                        onClick={() => setMobileExpandedGroup(isExpanded ? null : (group.label || null))}
                        aria-expanded={isExpanded}
                        className={`${rowBase} !mb-0 ${isActive ? 'text-[#00875A]' : 'text-[#1E293B]'} ${isExpanded ? 'bg-[#F8FAFC]' : 'active:bg-[#F1F5F9]'}`}
                      >
                        {iconTile(isActive)}
                        <span className={`text-[14px] leading-[18px] ${isActive ? 'font-semibold' : 'font-medium'}`}>{group.label}</span>
                        <ChevronDown className={`w-4 h-4 ml-auto text-[#94A3B8] transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                      </button>
                      <AnimatePresence initial={false}>
                        {isExpanded && filteredGroupItems.length > 0 && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                            className="overflow-hidden"
                          >
                            <div className="relative ml-[23px] mt-1 mb-1.5 pl-4 flex flex-col gap-0.5 before:absolute before:left-0 before:top-1 before:bottom-1 before:w-px before:bg-[#E2E8F0]">
                              {filteredGroupItems.map((item, i) => {
                                const resolvedItemPath = resolvePath(item.path);
                                const isSubActive = location.pathname === resolvedItemPath;
                                if (isLocked(item.permission)) {
                                  return (
                                    <button key={i} type="button" onClick={() => notifyLocked(item.name)} className="flex items-center h-10 px-3 rounded-lg text-left text-[#94A3B8]">
                                      <span className="text-[13px] font-medium">{item.name}</span>
                                      <Lock className="ml-auto w-3 h-3 shrink-0" strokeWidth={2.5} />
                                    </button>
                                  );
                                }
                                return (
                                  <NavLink
                                    key={i}
                                    to={resolvedItemPath}
                                    onClick={handleMobileNavClick}
                                    className={`relative flex items-center h-10 px-3 rounded-lg transition-colors ${isSubActive ? 'bg-[#E8F7F0] text-[#00875A]' : 'text-[#475569] active:bg-[#F1F5F9]'}`}
                                  >
                                    {isSubActive && <span className="absolute -left-[19px] top-1/2 -translate-y-1/2 w-[7px] h-[7px] rounded-full bg-[#00A86B] ring-[3px] ring-white" />}
                                    <span className={`text-[13px] ${isSubActive ? 'font-semibold' : 'font-medium'}`}>{item.name}</span>
                                    {item.isNew && <span className="ml-auto text-[9px] font-bold bg-[#00A86B] text-white px-1.5 py-0.5 rounded shrink-0">New</span>}
                                  </NavLink>
                                );
                              })}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </nav>

              {/* Footer: help + sign out */}
              <div className="shrink-0 border-t border-[#EEF2F6] p-3 pb-[max(12px,env(safe-area-inset-bottom))] flex items-center gap-2 bg-white">
                {supportPath && (
                  <NavLink
                    to={supportPath}
                    onClick={handleMobileNavClick}
                    className="flex-1 min-w-0 flex items-center gap-2.5 h-11 px-3 rounded-xl bg-[#F8FAFC] border border-[#EEF2F6] active:bg-[#F1F5F9]"
                  >
                    <LifeBuoy className="w-[18px] h-[18px] text-[#00A86B] shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-[12.5px] font-semibold text-[#0F172A] leading-tight truncate">Help &amp; Support</span>
                      <span className="block text-[10.5px] text-[#64748B] leading-tight truncate">Raise or track a ticket</span>
                    </span>
                  </NavLink>
                )}
                <button
                  onClick={() => { handleMobileNavClick(); logout(); }}
                  className={`h-11 rounded-xl border border-[#FDE2E2] text-[#DC2626] active:bg-[#FEF2F2] flex items-center justify-center gap-2 text-[12.5px] font-semibold ${supportPath ? 'w-11 shrink-0' : 'flex-1'}`}
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="w-[17px] h-[17px]" />
                  {!supportPath && 'Sign out'}
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
