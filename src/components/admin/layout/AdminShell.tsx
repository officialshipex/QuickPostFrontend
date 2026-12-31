import React, { useState, useEffect, Suspense } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AdminSidebar } from './AdminSidebar';
import { AdminHeader } from './AdminHeader';
import { TableLoader } from '../../ui/TableLoader';
import { AccessDeniedModal } from '../../ui/AccessDeniedModal';
import { useAdminTab } from '../../../context/AdminUserContext';
import { adminEmployeeLanding, canAccessRoute, canOpenSalesPanel, hasPermission, NO_ACCESS_MESSAGE, SALES_PANEL_PATHS } from '../../../utils/permissions';
import { AdminLayoutShellProvider } from './AdminLayoutContext';
import { WhatsNewCard } from '../../ui/WhatsNewCard';
import { SellerDuesBanner } from './SellerDuesBanner';
import { EmployeeActivityTracker } from '../../monitoring/EmployeeActivityTracker';
import { ShippingModeProvider } from '../../../context/ShippingModeProvider';
import { useShippingMode } from '../../../context/shippingMode';
import { isAdminPanelPath, isCargoAllowedPath } from '../../../config/cargo';
import { employeePanelMode, getToken } from '../../../utils/session';
import { modeUrl } from '../../../utils/shippingMode';
import { useApplyPanelTheme } from '../../../context/ThemeContext';

const SALES_PATHS = SALES_PANEL_PATHS;

// In Cargo mode only the sections in config/cargo.ts are reachable; anything else lands on Home.
function CargoRouteGuard() {
  const { pathname } = useLocation();
  const { isCargo } = useShippingMode();
  // An employee works only in the panel they were created in — another panel's URL (typed, bookmarked or
  // an old link) moves them back to the same page in their own panel. Different URL space: full navigation.
  const employeeMode = employeePanelMode(getToken());
  const wrongPanel = !!employeeMode && employeeMode !== (isCargo ? 'cargo' : 'b2c');
  useEffect(() => {
    if (wrongPanel) window.location.replace(modeUrl(employeeMode!, pathname));
  }, [wrongPanel, employeeMode, pathname]);
  const { isSalesEmployee, salesHasAdminAccess, isEmployee, isAdmin, adminTab, employeeAccessRights, employeeRightsLoaded, isKamEmployee, isHrEmployee } = useAdminTab();
  if (wrongPanel) return null;
  // KAM employees work from the KAM Dashboard (pages under /admin/kam); everything else lands there.
  // Escalations are shared by Operations, Sales, KAM and Technical: open for all of them.
  const escalations = pathname === '/admin/escalations' || pathname.startsWith('/admin/escalations/');
  if (isKamEmployee && !escalations && !pathname.startsWith('/admin/kam/') && pathname !== '/admin/profile') return <Navigate to="/admin/kam/dashboard" replace />;
  // HR employees land on the HR Dashboard; the rest of their granted modules stay reachable.
  if (isHrEmployee && (pathname === '/admin/dashboard' || pathname === '/admin')) return <Navigate to="/admin/hr/dashboard" replace />;
  // Sales employees work in the Sales panel. Anything else lands there, except the admin-panel modules they were
  // also given (Orders, NDR, …; the main dashboard only with the Dashboard permission).
  if (isSalesEmployee && !escalations && !SALES_PATHS.includes(pathname)) {
    const opensHere = salesHasAdminAccess && canAccessRoute(employeeAccessRights, pathname) &&
      (pathname !== '/admin/dashboard' || hasPermission(employeeAccessRights, 'dashboard', 'view'));
    if (!opensHere) return <Navigate to="/admin/sales" replace />;
  }
  // Admin-panel employees without the Dashboard permission go to their first permitted page instead.
  if (isEmployee && isAdmin && adminTab && employeeRightsLoaded && pathname === '/admin/dashboard'
    && !hasPermission(employeeAccessRights, 'dashboard', 'view')) {
    return <Navigate to={adminEmployeeLanding(employeeAccessRights)} replace />;
  }
  if (isCargo && pathname.startsWith('/user/') && !isCargoAllowedPath(pathname)) {
    return <Navigate to="/user/home" replace />;
  }
  if (isCargo && isAdminPanelPath(pathname) && !isCargoAllowedPath(pathname)) {
    return <Navigate to="/admin/dashboard" replace />;
  }
  // Pages are loaded on demand (App.tsx lazy imports): the sidebar/header stay put while a page's code arrives.
  return <Suspense fallback={<TableLoader />}><Outlet /></Suspense>;
}

export function AdminShell() {
  useApplyPanelTheme(); // dark mode lives only inside the signed-in panel
  const location = useLocation();
  const navigate = useNavigate();
  const { loadingAdminTab, isEmployee, isAdmin, adminTab, employeeAccessRights, isSalesEmployee } = useAdminTab();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [accessDeniedMsg, setAccessDeniedMsg] = useState<string | null>(null);
  const isImpersonating = !!localStorage.getItem('admin_token_backup');

  useEffect(() => {
    const handler = (e: Event) => {
      setAccessDeniedMsg((e as CustomEvent).detail || 'You do not have permission to perform this action.');
    };
    window.addEventListener('access-denied', handler);
    return () => window.removeEventListener('access-denied', handler);
  }, []);

  // Employees may only open what their rights allow. The forbidden page is never mounted (so it
  // never fetches), the popup explains why, and OK returns them to their own dashboard.
  // (Sales people are redirected to the Sales panel instead — see CargoRouteGuard.)
  // The Sales panel is a sales person's own: anyone else (an operations employee, even with an old "Sales Dashboard"
  // right) only with Sales Management "Team", as on the server — otherwise the page would call it and get refused.
  const salesPanelRefused = SALES_PATHS.includes(location.pathname) && !canOpenSalesPanel(employeeAccessRights);
  const employeeBlocked = isEmployee && !isSalesEmployee && !loadingAdminTab &&
    (salesPanelRefused || !canAccessRoute(employeeAccessRights, location.pathname));
  const landing = isAdmin && adminTab ? '/admin/dashboard' : '/user/dashboard';

  const showHeader =
    location.pathname.startsWith('/admin/') ||
    location.pathname.startsWith('/user/') ||
    location.pathname.startsWith('/internal-crm/');

  // Strip the tab-slug segment so switching tabs within the same page
  // (/admin/orders/pending → /admin/orders/delivered) doesn't retrigger the animation.
  const parts = location.pathname.split('/').filter(Boolean);
  const animKey = '/' + parts.slice(0, 2).join('/');

  return (
    <AdminLayoutShellProvider>
      <ShippingModeProvider>
        <div className="admin-dashboard-layout flex min-h-screen bg-[#F8FAFC] text-[#0F172A] selection:bg-[#00A86B]/20 selection:text-[#00A86B] text-sm">

          {loadingAdminTab && (
            <div className="fixed inset-0 z-[400] bg-white">
              <TableLoader />
            </div>
          )}

          <AdminSidebar
            isMobileOpen={isMobileSidebarOpen}
            onMobileClose={() => setIsMobileSidebarOpen(false)}
          />

          <div className={`flex-1 flex flex-col min-w-0 md:ml-[68px] `}>
            {showHeader && (
              <AdminHeader onMobileMenuToggle={() => setIsMobileSidebarOpen(true)} />
            )}
            {/* Dashboard: tighter top padding so the page title sits close to the navbar */}
            <main className={`flex-1 p-4 md:p-6 w-full min-w-0 overflow-x-hidden ${/^\/(admin|user)\/dashboard\/?$/.test(location.pathname) ? '!pt-0' : ''}`}>
              {/* seller panel only: unpaid wallet dues (Wallet Recovery) */}
              {location.pathname.startsWith('/user/') && !loadingAdminTab && <SellerDuesBanner />}
              <motion.div
                key={animKey}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
              >
                {employeeBlocked ? null : <CargoRouteGuard />}
              </motion.div>
            </main>
          </div>

          <WhatsNewCard />
          {/* QuickPost admin-panel employees: login time, late-login alert, activity log */}
          <EmployeeActivityTracker />

          {employeeBlocked ? (
            <AccessDeniedModal message={NO_ACCESS_MESSAGE} onClose={() => navigate(landing, { replace: true })} />
          ) : (
            accessDeniedMsg && <AccessDeniedModal message={accessDeniedMsg} onClose={() => setAccessDeniedMsg(null)} />
          )}
        </div>
      </ShippingModeProvider>
    </AdminLayoutShellProvider>
  );
}
