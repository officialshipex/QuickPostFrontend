import React, { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { getToken, isTokenExpired, getRoleFromToken, isEmployeeToken } from './utils/session';
import { isLandingDomain } from './utils/domainUrl';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Home } from './pages/Home';
const Track = lazy(() => import('./pages/Track').then(m => ({ default: m.Track })));
const Terms = lazy(() => import('./pages/Terms').then(m => ({ default: m.Terms })));
const MerchantAgreement = lazy(() => import('./pages/MerchantAgreement').then(m => ({ default: m.MerchantAgreement })));
const RefundPolicy = lazy(() => import('./pages/RefundPolicy').then(m => ({ default: m.RefundPolicy })));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy').then(m => ({ default: m.PrivacyPolicy })));
const Careers = lazy(() => import('./pages/Careers').then(m => ({ default: m.Careers })));
const Contact = lazy(() => import('./pages/Contact').then(m => ({ default: m.Contact })));
const About = lazy(() => import('./pages/About').then(m => ({ default: m.About })));
const RateCalculator = lazy(() => import('./pages/RateCalculator').then(m => ({ default: m.RateCalculator })));
const ResetPassword = lazy(() => import('./pages/ResetPassword').then(m => ({ default: m.ResetPassword })));
import { Login } from './pages/Login';
const Register = lazy(() => import('./pages/Register').then(m => ({ default: m.Register })));
const EmployeeLogin = lazy(() => import('./pages/EmployeeLogin').then(m => ({ default: m.EmployeeLogin })));
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { SessionChangeWatcher } from './components/layout/SessionChangeWatcher';
import { AdminUserProvider } from './context/AdminUserContext';
import { FeedbackPrompt } from './components/feedback/FeedbackPrompt';
import { ThemeProvider } from './context/ThemeContext';
import { DashboardFilterProvider } from './context/DashboardFilterContext';
import { NotificationListProvider } from './context/NotificationListContext';
import { OfflineOverlay } from './components/ui/OfflineOverlay';
import { EmailPreview } from './pages/dev/EmailPreview';



// Internal CRM Pages
const CRMShipmentListing = lazy(() => import('./pages/admin/CRMShipmentListing').then(m => ({ default: m.CRMShipmentListing })));
const CRMSellerAccounts = lazy(() => import('./pages/admin/CRMSellerAccounts').then(m => ({ default: m.CRMSellerAccounts })));
const CRMLeads = lazy(() => import('./pages/admin/CRMLeads').then(m => ({ default: m.CRMLeads })));
const CRMCourierPartners = lazy(() => import('./pages/admin/CRMCourierPartners').then(m => ({ default: m.CRMCourierPartners })));
const CRMEscalations = lazy(() => import('./pages/admin/CRMEscalations').then(m => ({ default: m.CRMEscalations })));
const CRMBusinessMetrics = lazy(() => import('./pages/admin/CRMBusinessMetrics').then(m => ({ default: m.CRMBusinessMetrics })));

// Admin Pages
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const AdminOrders = lazy(() => import('./pages/admin/AdminOrders').then(m => ({ default: m.AdminOrders })));
const AdminShipments = lazy(() => import('./pages/admin/AdminShipments').then(m => ({ default: m.AdminShipments })));
const AdminNDR = lazy(() => import('./pages/admin/AdminNDR').then(m => ({ default: m.AdminNDR })));
const AdminWallet = lazy(() => import('./pages/admin/AdminWallet').then(m => ({ default: m.AdminWallet })));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers').then(m => ({ default: m.AdminUsers })));
const AdminVendors = lazy(() => import('./pages/admin/AdminVendors').then(m => ({ default: m.AdminVendors })));
const AdminCouriers = lazy(() => import('./pages/admin/AdminCouriers').then(m => ({ default: m.AdminCouriers })));
const AdminSupport = lazy(() => import('./pages/admin/AdminSupport').then(m => ({ default: m.AdminSupport })));
const SellerSop = lazy(() => import('./pages/support/SellerSop').then(m => ({ default: m.SellerSop })));
const SellerClaims = lazy(() => import('./pages/support/SellerClaims').then(m => ({ default: m.SellerClaims })));
const AdminClaims = lazy(() => import('./pages/admin/AdminClaims').then(m => ({ default: m.AdminClaims })));
const AdminReportsHub = lazy(() => import('./pages/admin/AdminReportsHub').then(m => ({ default: m.AdminReportsHub })));
const AdminPerformance = lazy(() => import('./pages/admin/AdminPerformance').then(m => ({ default: m.AdminPerformance })));
const AdminCOD = lazy(() => import('./pages/admin/AdminCOD').then(m => ({ default: m.AdminCOD })));
const AdminWalletRecovery = lazy(() => import('./pages/admin/AdminWalletRecovery').then(m => ({ default: m.AdminWalletRecovery })));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings').then(m => ({ default: m.AdminSettings })));
const AdminCompanies = lazy(() => import('./pages/admin/companies/AdminCompanies').then(m => ({ default: m.AdminCompanies })));
const AdminAuditLogs = lazy(() => import('./pages/admin/AdminAuditLogs').then(m => ({ default: m.AdminAuditLogs })));
import { SensitiveGate } from './components/security/SensitiveGate';
import { SensitiveOtpListener } from './components/security/SensitiveOtpListener';
import { AgreementGate } from './components/agreement/AgreementGate';
const AdminWeightDiscrepancy = lazy(() => import('./pages/admin/AdminWeightDiscrepancy').then(m => ({ default: m.AdminWeightDiscrepancy })));
const AdminAnnouncements = lazy(() => import('./pages/admin/AdminAnnouncements').then(m => ({ default: m.AdminAnnouncements })));
const AdminManageVas = lazy(() => import('./pages/admin/AdminManageVas').then(m => ({ default: m.AdminManageVas })));
const AdminNotification = lazy(() => import('./pages/admin/AdminNotification').then(m => ({ default: m.AdminNotification })));
const AdminRoles = lazy(() => import('./pages/admin/AdminRoles').then(m => ({ default: m.AdminRoles })));
const AdminAllocateSellers = lazy(() => import('./pages/admin/AdminAllocateSellers').then(m => ({ default: m.AdminAllocateSellers })));
const AdminStatusMap = lazy(() => import('./pages/admin/AdminStatusMap').then(m => ({ default: m.AdminStatusMap })));
const AdminEDDMapping = lazy(() => import('./pages/admin/AdminEDDMapping').then(m => ({ default: m.AdminEDDMapping })));
const AdminEPDMapping = lazy(() => import('./pages/admin/AdminEPDMapping').then(m => ({ default: m.AdminEPDMapping })));
const AdminReferral = lazy(() => import('./pages/admin/AdminReferral').then(m => ({ default: m.AdminReferral })));
const AdminSellerFeedback = lazy(() => import('./pages/admin/AdminSellerFeedback').then(m => ({ default: m.AdminSellerFeedback })));
const AdminCallbackRequests = lazy(() => import('./pages/admin/AdminCallbackRequests').then(m => ({ default: m.AdminCallbackRequests })));
const AdminSystemLogs = lazy(() => import('./pages/admin/AdminSystemLogs').then(m => ({ default: m.AdminSystemLogs })));
const UserReferral = lazy(() => import('./pages/admin/UserReferral').then(m => ({ default: m.UserReferral })));
const AdminRateCard = lazy(() => import('./pages/admin/AdminRateCard').then(m => ({ default: m.AdminRateCard })));
const AdminRateCalculator = lazy(() => import('./pages/admin/AdminRateCalculator').then(m => ({ default: m.AdminRateCalculator })));
const AdminAddOrder = lazy(() => import('./pages/admin/AdminAddOrder').then(m => ({ default: m.AdminAddOrder })));
const AdminTracking = lazy(() => import('./pages/admin/AdminTracking').then(m => ({ default: m.AdminTracking })));
const AdminProfile = lazy(() => import('./pages/admin/AdminProfile').then(m => ({ default: m.AdminProfile })));
const AdminOrderTracking = lazy(() => import('./pages/admin/AdminOrderTracking').then(m => ({ default: m.AdminOrderTracking })));
import { CARGO_BASE, appPathname, isCargoUrl } from './utils/shippingMode';
const BookSession = lazy(() => import('./pages/BookSession').then(m => ({ default: m.BookSession })));
const SalesDashboard = lazy(() => import('./pages/admin/sales/SalesDashboard').then(m => ({ default: m.SalesDashboard })));
const SalesTasks = lazy(() => import('./pages/admin/sales/SalesTasks').then(m => ({ default: m.SalesTasks })));
const SalesManagement = lazy(() => import('./pages/admin/sales/SalesManagement').then(m => ({ default: m.SalesManagement })));
// KAM (Key Account Manager) panel — frontend only until the KAM APIs are live (src/pages/kam/KAM_API_REQUIREMENTS.md)
const KamRoutes = lazy(() => import('./pages/kam/KamRoutes'));
const HrRoutes = lazy(() => import('./pages/hr/HrRoutes'));
// Centralized escalations (Operations, Sales, KAM, Technical) — frontend only until the APIs are live (src/pages/escalations/ESCALATION_API_REQUIREMENTS.md)
const EscRoutes = lazy(() => import('./pages/escalations/EscRoutes'));
const VasHub = lazy(() => import('./pages/admin/vas/VasHub').then(m => ({ default: m.VasHub })));
const NdrFollowups = lazy(() => import('./pages/admin/vas/NdrFollowups').then(m => ({ default: m.NdrFollowups })));
const ModeRoute = lazy(() => import('./pages/cargo/ModeRoute').then(m => ({ default: m.ModeRoute })));
const CargoHome = lazy(() => import('./pages/cargo/CargoHome').then(m => ({ default: m.CargoHome })));
const CargoRateCalculator = lazy(() => import('./pages/cargo/CargoRateCalculator').then(m => ({ default: m.CargoRateCalculator })));
const CargoAnnouncements = lazy(() => import('./pages/cargo/CargoAnnouncements').then(m => ({ default: m.CargoAnnouncements })));
const CargoCRMBusinessMetrics = lazy(() => import('./pages/cargo/CargoCRMBusinessMetrics').then(m => ({ default: m.CargoCRMBusinessMetrics })));
const CargoCRMCourierPartners = lazy(() => import('./pages/cargo/CargoCRMCourierPartners').then(m => ({ default: m.CargoCRMCourierPartners })));
const CargoCRMEscalations = lazy(() => import('./pages/cargo/CargoCRMEscalations').then(m => ({ default: m.CargoCRMEscalations })));
const CargoCRMLeads = lazy(() => import('./pages/cargo/CargoCRMLeads').then(m => ({ default: m.CargoCRMLeads })));
const CargoCRMSellerAccounts = lazy(() => import('./pages/cargo/CargoCRMSellerAccounts').then(m => ({ default: m.CargoCRMSellerAccounts })));
const CargoCRMShipmentListing = lazy(() => import('./pages/cargo/CargoCRMShipmentListing').then(m => ({ default: m.CargoCRMShipmentListing })));
const CargoCouriers = lazy(() => import('./pages/cargo/CargoCouriers').then(m => ({ default: m.CargoCouriers })));
const CargoPickupAddress = lazy(() => import('./pages/cargo/CargoPickupAddress').then(m => ({ default: m.CargoPickupAddress })));
const CargoRateCard = lazy(() => import('./pages/cargo/CargoRateCard').then(m => ({ default: m.CargoRateCard })));
const CargoDashboard = lazy(() => import('./pages/cargo/CargoDashboard').then(m => ({ default: m.CargoDashboard })));
const CargoOrders = lazy(() => import('./pages/cargo/CargoOrders').then(m => ({ default: m.CargoOrders })));
const CargoNDR = lazy(() => import('./pages/cargo/CargoNDR').then(m => ({ default: m.CargoNDR })));
const CargoLabelSettings = lazy(() => import('./pages/cargo/CargoLabelSettings').then(m => ({ default: m.CargoLabelSettings })));
const CargoApiWebhooks = lazy(() => import('./pages/cargo/CargoApiWebhooks').then(m => ({ default: m.CargoApiWebhooks })));
const AdminSettingsHub = lazy(() => import('./pages/admin/AdminSettingsHub').then(m => ({ default: m.AdminSettingsHub })));
const AdminChannels = lazy(() => import('./pages/admin/AdminChannels').then(m => ({ default: m.AdminChannels })));
const AdminEarlyCodRemittance = lazy(() => import('./pages/admin/AdminSellerRemittance').then(m => ({ default: m.AdminEarlyCodRemittance })));
const AdminAutoSecure = lazy(() => import('./pages/admin/AdminValueAddedServices').then(m => ({ default: m.AdminAutoSecure })));
const AdminRtoScore = lazy(() => import('./pages/admin/AdminValueAddedServices').then(m => ({ default: m.AdminRtoScore })));
const AdminDeliveryBoost = lazy(() => import('./pages/admin/AdminValueAddedServices').then(m => ({ default: m.AdminDeliveryBoost })));
const AdminNotify = lazy(() => import('./pages/admin/AdminValueAddedServices').then(m => ({ default: m.AdminNotify })));
const AdminShipsure = lazy(() => import('./pages/admin/AdminValueAddedServices').then(m => ({ default: m.AdminShipsure })));
const AdminCourierSetup = lazy(() => import('./pages/admin/AdminCourierSetup').then(m => ({ default: m.AdminCourierSetup })));
const AdminTwoFactor = lazy(() => import('./pages/admin/AdminTwoFactor').then(m => ({ default: m.AdminTwoFactor })));
const AdminWebhookSettings = lazy(() => import('./pages/admin/AdminWebhookSettings').then(m => ({ default: m.AdminWebhookSettings })));
const AdminLabelSettings = lazy(() => import('./pages/admin/AdminLabelSettings').then(m => ({ default: m.AdminLabelSettings })));
const AdminInvoiceSettings = lazy(() => import('./pages/admin/AdminInvoiceSettings').then(m => ({ default: m.AdminInvoiceSettings })));
const AdminChangePassword = lazy(() => import('./pages/admin/AdminChangePassword').then(m => ({ default: m.AdminChangePassword })));
const AdminKYC = lazy(() => import('./pages/admin/AdminKYC').then(m => ({ default: m.AdminKYC })));
const AdminKycReview = lazy(() => import('./pages/admin/AdminKycReview').then(m => ({ default: m.AdminKycReview })));
const AdminAgreement = lazy(() => import('./pages/admin/AdminAgreement').then(m => ({ default: m.AdminAgreement })));
const AdminAgreementSettings = lazy(() => import('./pages/admin/AdminAgreementSettings').then(m => ({ default: m.AdminAgreementSettings })));
const AdminPickupAddress = lazy(() => import('./pages/admin/AdminPickupAddress').then(m => ({ default: m.AdminPickupAddress })));
const RateComparison = lazy(() => import('./pages/admin/rateComparison/RateComparison').then(m => ({ default: m.RateComparison })));
const AdminCustomers = lazy(() => import('./pages/admin/customers/AdminCustomers').then(m => ({ default: m.AdminCustomers })));
const AddCustomer = lazy(() => import('./pages/admin/customers/AddCustomer').then(m => ({ default: m.AddCustomer })));
const AdminPickupManifestDetails = lazy(() => import('./pages/admin/AdminPickupManifestDetails').then(m => ({ default: m.AdminPickupManifestDetails })));
const AdminCatalogue = lazy(() => import('./pages/admin/catalogue/AdminCatalogue').then(m => ({ default: m.AdminCatalogue })));
const AdminEmployeeMonitoring = lazy(() => import('./pages/admin/monitoring/AdminEmployeeMonitoring').then(m => ({ default: m.AdminEmployeeMonitoring })));
import { AdminShell } from './components/admin/layout/AdminShell';

/** Employee Monitoring page (always on; the backend allows the admin only). */
function EmployeeMonitoringRoute() {
  return <SensitiveGate><AdminEmployeeMonitoring /></SensitiveGate>;
}
const UserHome = lazy(() => import('./pages/admin/UserHome').then(m => ({ default: m.UserHome })));
const BrandedTrackingBuilder = lazy(() => import('./pages/admin/brandedTracking/builder/BrandedTrackingBuilder').then(m => ({ default: m.BrandedTrackingBuilder })));
const BrandedTrackingPublicPage = lazy(() => import('./pages/admin/brandedTracking/BrandedTrackingPublicPage').then(m => ({ default: m.BrandedTrackingPublicPage })));

function GlobalOrderClickInterceptor() {
  const navigate = useNavigate();

  useEffect(() => {
    const getColumnHeader = (element: HTMLElement): string => {
      // Table: find the header cell for the clicked column
      const cell = element.closest('td, th') as HTMLTableCellElement | null;
      if (cell) {
        const row = cell.closest('tr');
        if (!row) return "";
        const table = row.closest('table');
        if (!table) return "";
        const cellIndex = cell.cellIndex;
        const headerRow = table.querySelector('thead tr') || table.querySelector('tr');
        if (!headerRow) return "";
        const headerCell = headerRow.children[cellIndex];
        return headerCell?.textContent?.trim().toLowerCase() || "";
      }
      // Card/div layout (mobile cards): check the previous sibling element for a label
      // e.g. <span>Mobile</span><span>9876543210</span> — prev sibling is the label
      const prev = element.previousElementSibling;
      if (prev) {
        const t = prev.textContent?.trim().toLowerCase() || "";
        if (t) return t;
      }
      // Also try parent's previous sibling for wrapper-per-field patterns
      const parentPrev = element.parentElement?.previousElementSibling;
      if (parentPrev) return parentPrev.textContent?.trim().toLowerCase() || "";
      return "";
    };

    const handleGlobalClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target) return;

      // Skip on KYC/Support pages — IDs in those pages false-positive as AWB/order IDs
      if (window.location.pathname.includes('/kyc') || window.location.pathname.includes('/support')) return;

      // Skip form elements and currency text early
      if (target.closest('input, select, textarea')) return;
      const text = target.textContent?.trim() || "";
      if (text.includes('₹') || text.includes('Rs') || text.includes('$')) return;

      const cleanText = text.replace(/,/g, '');

      // Prefixed order IDs (QP/ORD) — unambiguous in any context
      const isPrefixedOrderId = /^(QP\d+|ORD\d+)$/i.test(cleanText);
      // AWB: 9+ digit number OR courier code (1–6 letters followed by 6+ digits)
      const isAwb = !isPrefixedOrderId && /^(\d{9,}|[A-Z]{1,6}\d{6,})$/i.test(cleanText);
      // Bare numeric ID: only a candidate — must confirm column header below
      const isNumericCandidate = !isPrefixedOrderId && !isAwb && /^\d{5,8}$/.test(cleanText);

      if (!isPrefixedOrderId && !isAwb && !isNumericCandidate) return;

      const headerText = getColumnHeader(target);

      // Bare numbers are order IDs ONLY when the column is explicitly "order"
      if (isNumericCandidate && headerText !== 'order') return;

      // For AWBs, skip phone/mobile/pin/contact/tel columns to avoid false positives
      if (isAwb && (
        headerText.includes('phone') || headerText.includes('mobile') ||
        headerText.includes('pin') || headerText.includes('contact') ||
        headerText.includes('tel')
      )) return;
      // Indian mobile numbers (10 digits, starts with 6–9) are never AWBs on this platform
      if (isAwb && /^[6-9]\d{9}$/.test(cleanText)) return;

      event.preventDefault();
      event.stopPropagation();
      const panel = appPathname().startsWith('/user/') ? '/user' : '/admin';
      if (isAwb) {
        navigate(`${panel}/tracking?awb=${cleanText}`);
      } else {
        navigate(`${panel}/order-tracking?id=${cleanText}`);
      }
    };

    document.addEventListener('click', handleGlobalClick, true);
    return () => {
      document.removeEventListener('click', handleGlobalClick, true);
    };
  }, [navigate]);

  return null;
}

function AppRootHandler() {
  if (window.location.hostname === 'app.quickpost.in') {
    const token = getToken();
    const isValid = token && !isTokenExpired(token);
    if (isValid) {
      const role = getRoleFromToken(token!);
      return <Navigate to={role === 'admin' ? '/admin/dashboard' : '/user/home'} replace />;
    }
    return <Navigate to="/login" replace />;
  }
  // The app domain has no public homepage; elsewhere (localhost, previews) logged-out users still see it.
  if (window.location.hostname === 'app.quickpost.in') return <Navigate to="/login" replace />;
  return <Home />;
}

function AuthRedirect({ children }: { children: React.ReactNode }) {
  const token = getToken();
  const isValid = token && !isTokenExpired(token);
  if (!isValid) return <>{children}</>;
  const role = getRoleFromToken(token!);
  return <Navigate to={role === 'admin' ? '/admin/dashboard' : '/user/home'} replace />;
}

// The employee login page only skips ahead when an EMPLOYEE is already signed in. An owner's
// token (same browser storage, other tab) must not bounce them away: they are here to log in
// as an employee.
function EmployeeAuthRedirect({ children }: { children: React.ReactNode }) {
  const token = getToken();
  const isValid = token && !isTokenExpired(token);
  if (!isValid || !isEmployeeToken(token!)) return <>{children}</>;
  const role = getRoleFromToken(token!);
  return <Navigate to={role === 'admin' ? '/admin/dashboard' : '/user/dashboard'} replace />;
}

const queryClient = new QueryClient();

function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <OfflineOverlay />
        <SessionChangeWatcher />
        <Router basename={isCargoUrl() ? CARGO_BASE : undefined}>
          <GlobalOrderClickInterceptor />
          {/* OTP popup when a protected action is refused on this computer (backend SENSITIVE_OTP_ENABLED) */}
          <SensitiveOtpListener />
          {/* Merchant Agreement reminder / "bookings paused" popup on seller pages (QuickPost) */}
          <AgreementGate />
          {/* Every page except the landing page and login is loaded on demand (lazy imports above), so a visitor
              downloads only the pages they open instead of the whole app. */}
          <Suspense fallback={<div className="min-h-screen" />}>
          <Routes>
            {/* Dev-only: preview every transactional email template with sample data.
              import.meta.env.DEV is statically replaced by Vite at build time, so this
              route (and the EmailPreview import) is dropped entirely from prod bundles. */}
            {import.meta.env.DEV && <Route path="/dev/email-preview" element={<EmailPreview />} />}
            <Route path="/" element={<AppRootHandler />} />
            <Route path="/track" element={<Track />} />
            <Route path="/track/:storeSlug" element={<BrandedTrackingPublicPage />} />
            <Route path="/terms-and-conditions" element={<Terms />} />
            <Route path="/merchant-agreement" element={<MerchantAgreement />} />
            <Route path="/refund-and-cancellation-policy" element={<RefundPolicy />} />
            <Route path="/privacy-policy" element={<PrivacyPolicy />} />
            <Route path="/careers" element={<Careers />} />
            <Route path="/contact-us" element={<Contact />} />
            <Route path="/about-us" element={<About />} />
            <Route path="/rate-calculator" element={<RateCalculator />} />
            <Route path="/login" element={<AuthRedirect><Login /></AuthRedirect>} />
            <Route path="/register" element={<AuthRedirect><Register /></AuthRedirect>} />
            <Route path="/employee-login" element={<EmployeeAuthRedirect><EmployeeLogin /></EmployeeAuthRedirect>} />
            {/* Forgot password is now a mail sent from the login form; an old link just lands there */}
            <Route path="/forgot-password" element={<Navigate to="/login" replace />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Protected Routes — auth check + context providers */}
            <Route element={<AdminUserProvider><DashboardFilterProvider><NotificationListProvider><ProtectedRoute /><FeedbackPrompt /></NotificationListProvider></DashboardFilterProvider></AdminUserProvider>}>

              {/* Standalone (no sidebar/header) — opens in its own tab from Home */}
              <Route path="/user/book-session" element={<BookSession />} />

              {/* Persistent shell — sidebar + header mount once, only content area animates */}
              <Route element={<AdminShell />}>

                {/* ── Admin-only routes (/admin/*, /internal-crm/*) ── */}
                <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                  <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
                  <Route path="/admin/dashboard" element={<ModeRoute b2c={<AdminDashboard />} cargo={<CargoDashboard />} />} />
                  <Route path="/admin/users" element={<SensitiveGate><AdminUsers /></SensitiveGate>} />
                  <Route path="/admin/roles" element={<SensitiveGate><AdminRoles /></SensitiveGate>} />
                  <Route path="/admin/allocate-sellers" element={<AdminAllocateSellers />} />
                  <Route path="/admin/status-map" element={<AdminStatusMap />} />
                  <Route path="/admin/edd-mapping" element={<AdminEDDMapping />} />
                  <Route path="/admin/epd-mapping" element={<AdminEPDMapping />} />
                  <Route path="/admin/vendors" element={<AdminVendors />} />
                  <Route path="/admin/couriers" element={<SensitiveGate><ModeRoute b2c={<AdminCouriers />} cargo={<CargoCouriers />} /></SensitiveGate>} />
                  <Route path="/admin/couriers/:tabSlug" element={<SensitiveGate><ModeRoute b2c={<AdminCouriers />} cargo={<CargoCouriers />} /></SensitiveGate>} />
                  <Route path="/admin/orders" element={<ModeRoute b2c={<AdminOrders />} cargo={<CargoOrders />} />} />
                  <Route path="/admin/orders/:tabSlug" element={<ModeRoute b2c={<AdminOrders />} cargo={<CargoOrders />} />} />
                  <Route path="/admin/shipments" element={<AdminShipments />} />
                  <Route path="/admin/ndr" element={<ModeRoute b2c={<AdminNDR />} cargo={<CargoNDR />} />} />
                  <Route path="/admin/ndr/:tabSlug" element={<ModeRoute b2c={<AdminNDR />} cargo={<CargoNDR />} />} />
                  <Route path="/admin/cod" element={<SensitiveGate><AdminCOD /></SensitiveGate>} />
                  <Route path="/admin/cod/:tabSlug" element={<SensitiveGate><AdminCOD /></SensitiveGate>} />
                  <Route path="/admin/wallet" element={<SensitiveGate><AdminWallet /></SensitiveGate>} />
                  <Route path="/admin/wallet-recovery" element={<SensitiveGate><AdminWalletRecovery /></SensitiveGate>} />
                  <Route path="/admin/reports" element={<AdminReportsHub />} />
                  <Route path="/admin/performance" element={<AdminPerformance />} />
                  <Route path="/admin/support" element={<AdminSupport />} />
                  <Route path="/admin/support/:tabSlug" element={<AdminSupport />} />
                  {/* Customer Operational SOPs (static path wins over :tabSlug) */}
                  <Route path="/admin/support/sop" element={<SellerSop />} />
                  {/* Lost & damage claims: review, approve (wallet credit) / reject */}
                  <Route path="/admin/claims" element={<AdminClaims />} />
                  {/* <Route path="/admin/settings" element={<AdminSettings />} /> */}
                  {/* Old "System → Admin Accounts" link: same page as Setup & Manage → Employees */}
                  <Route path="/admin/accounts" element={<Navigate to="/admin/roles" replace />} />
                  <Route path="/admin/companies" element={<SensitiveGate><AdminCompanies /></SensitiveGate>} />
                  <Route path="/admin/sales" element={<SalesDashboard />} />
                  <Route path="/admin/kam/*" element={<KamRoutes />} />
                  <Route path="/admin/kam-management" element={<KamRoutes admin />} />
                  <Route path="/admin/hr/*" element={<HrRoutes />} />
                  <Route path="/admin/hr-monitoring" element={<HrRoutes admin />} />
                  <Route path="/admin/escalations/*" element={<EscRoutes />} />
                  <Route path="/admin/tasks" element={<SalesTasks />} />
                  <Route path="/admin/rate-comparison" element={<SensitiveGate><Suspense fallback={null}><RateComparison /></Suspense></SensitiveGate>} />
                  <Route path="/admin/sales-management" element={<SensitiveGate><SalesManagement /></SensitiveGate>} />
                  <Route path="/admin/audit" element={<SensitiveGate><AdminAuditLogs /></SensitiveGate>} />
                  <Route path="/admin/employee-monitoring" element={<EmployeeMonitoringRoute />} />
                  <Route path="/admin/profile" element={<SensitiveGate><AdminProfile /></SensitiveGate>} />
                  <Route path="/admin/company" element={<AdminSettings />} />
                  <Route path="/admin/weight-discrepancy" element={<ModeRoute b2c={<AdminWeightDiscrepancy />} cargo={<AdminWeightDiscrepancy />} />} />
                  <Route path="/admin/weight-discrepancy/:tabSlug" element={<ModeRoute b2c={<AdminWeightDiscrepancy />} cargo={<AdminWeightDiscrepancy />} />} />
                  <Route path="/admin/announcement" element={<ModeRoute b2c={<AdminAnnouncements />} cargo={<CargoAnnouncements />} />} />
                  <Route path="/admin/vas" element={<SensitiveGate><AdminManageVas /></SensitiveGate>} />
                  <Route path="/admin/notification" element={<AdminNotification />} />
                  <Route path="/admin/notification/:tabSlug" element={<AdminNotification />} />
                  <Route path="/admin/rate-calculator" element={<AdminRateCalculator />} />
                  <Route path="/admin/add-order" element={<AdminAddOrder />} />
                  <Route path="/admin/tracking" element={<AdminTracking />} />
                  <Route path="/admin/referral" element={<SensitiveGate><AdminReferral /></SensitiveGate>} />
                  <Route path="/admin/seller-feedback" element={<AdminSellerFeedback />} />
                  <Route path="/admin/callback-requests" element={<AdminCallbackRequests />} />
                  <Route path="/admin/system-logs" element={<SensitiveGate><AdminSystemLogs /></SensitiveGate>} />
                  <Route path="/admin/rate-card" element={<SensitiveGate><ModeRoute b2c={<AdminRateCard />} cargo={<CargoRateCard />} /></SensitiveGate>} />
                  <Route path="/admin/order-tracking" element={<AdminOrderTracking />} />
                  <Route path="/admin/kyc" element={<AdminKYC />} />
                  <Route path="/admin/kyc-review" element={<SensitiveGate><AdminKycReview /></SensitiveGate>} />
                  <Route path="/admin/agreement" element={<AdminAgreement />} />
                  <Route path="/admin/settings/pickup-address" element={<ModeRoute b2c={<AdminPickupAddress />} cargo={<CargoPickupAddress />} />} />
                  <Route path="/admin/pickup-manifest/:pickupId" element={<AdminPickupManifestDetails />} />
                  <Route path="/internal-crm/shipments" element={<ModeRoute b2c={<CRMShipmentListing />} cargo={<CargoCRMShipmentListing />} />} />
                  <Route path="/internal-crm/sellers" element={<ModeRoute b2c={<CRMSellerAccounts />} cargo={<CargoCRMSellerAccounts />} />} />
                  <Route path="/internal-crm/leads" element={<ModeRoute b2c={<CRMLeads />} cargo={<CargoCRMLeads />} />} />
                  <Route path="/internal-crm/couriers" element={<ModeRoute b2c={<CRMCourierPartners />} cargo={<CargoCRMCourierPartners />} />} />
                  <Route path="/internal-crm/escalations" element={<ModeRoute b2c={<CRMEscalations />} cargo={<CargoCRMEscalations />} />} />
                  <Route path="/internal-crm/metrics" element={<ModeRoute b2c={<CRMBusinessMetrics />} cargo={<CargoCRMBusinessMetrics />} />} />
                </Route>

                {/* ── User-only routes (/user/*) ── */}
                <Route element={<ProtectedRoute allowedRoles={['user']} />}>
                  <Route path="/user/home" element={<ModeRoute b2c={<UserHome />} cargo={<CargoHome />} />} />
                  <Route path="/user/dashboard" element={<ModeRoute b2c={<AdminDashboard />} cargo={<CargoDashboard />} />} />
                  <Route path="/user/orders" element={<ModeRoute b2c={<AdminOrders />} cargo={<CargoOrders />} />} />
                  <Route path="/user/orders/:tabSlug" element={<ModeRoute b2c={<AdminOrders />} cargo={<CargoOrders />} />} />
                  <Route path="/user/ndr" element={<ModeRoute b2c={<AdminNDR />} cargo={<CargoNDR />} />} />
                  <Route path="/user/ndr/:tabSlug" element={<ModeRoute b2c={<AdminNDR />} cargo={<CargoNDR />} />} />
                  <Route path="/user/wallet" element={<SensitiveGate><AdminWallet /></SensitiveGate>} />
                  <Route path="/user/cod" element={<SensitiveGate><AdminCOD /></SensitiveGate>} />
                  <Route path="/user/reports" element={<AdminReportsHub />} />
                  <Route path="/user/weight-discrepancy" element={<ModeRoute b2c={<AdminWeightDiscrepancy />} cargo={<AdminWeightDiscrepancy />} />} />
                  <Route path="/user/weight-discrepancy/:tabSlug" element={<ModeRoute b2c={<AdminWeightDiscrepancy />} cargo={<AdminWeightDiscrepancy />} />} />
                  <Route path="/user/notification" element={<AdminNotification />} />
                  <Route path="/user/notification/:tabSlug" element={<AdminNotification />} />
                  <Route path="/user/kyc" element={<Navigate to="/user/profile?tab=kyc" replace />} />
                  <Route path="/user/referral" element={<SensitiveGate><UserReferral /></SensitiveGate>} />
                  <Route path="/user/support" element={<AdminSupport />} />
                  <Route path="/user/support/:tabSlug" element={<AdminSupport />} />
                  <Route path="/user/support/sop" element={<SellerSop />} />
                  <Route path="/user/claims" element={<SellerClaims />} />
                  <Route path="/user/rate-calculator" element={<ModeRoute b2c={<AdminRateCalculator />} cargo={<CargoRateCalculator />} />} />
                  <Route path="/user/add-order" element={<AdminAddOrder />} />
                  <Route path="/user/tracking" element={<AdminTracking />} />
                  <Route path="/user/profile" element={<AdminProfile />} />
                  <Route path="/user/order-tracking" element={<AdminOrderTracking />} />
                  <Route path="/user/settings" element={<AdminSettingsHub />} />
                  <Route path="/user/settings/change-password" element={<AdminChangePassword />} />
                  <Route path="/user/settings/two-factor" element={<AdminTwoFactor />} />
                  <Route path="/user/settings/label" element={<ModeRoute b2c={<AdminLabelSettings />} cargo={<CargoLabelSettings />} />} />
                  <Route path="/user/settings/invoice" element={<AdminInvoiceSettings />} />
                  {/* Cargo: B2B API key + B2B webhooks (separate from the B2C webhooks) */}
                  <Route path="/user/settings/webhook" element={<ModeRoute b2c={<AdminWebhookSettings />} cargo={<CargoApiWebhooks />} />} />
                  <Route path="/user/settings/agreement" element={<AdminAgreementSettings />} />
                  <Route path="/user/settings/pickup-address" element={<ModeRoute b2c={<AdminPickupAddress />} cargo={<CargoPickupAddress />} />} />
                  <Route path="/user/pickup-manifest/:pickupId" element={<AdminPickupManifestDetails />} />
                  <Route path="/user/employees" element={<AdminRoles />} />
                  <Route path="/user/channels" element={<AdminChannels />} />
                  <Route path="/user/courier-setup" element={<SensitiveGate><AdminCourierSetup /></SensitiveGate>} />
                  <Route path="/user/customers" element={<AdminCustomers />} />
                  <Route path="/user/catalogue" element={<AdminCatalogue />} />
                  <Route path="/user/customers/new" element={<AddCustomer />} />
                  <Route path="/user/customers/:id/edit" element={<AddCustomer />} />
                  <Route path="/user/seller-remittance/early-cod" element={<SensitiveGate><AdminEarlyCodRemittance /></SensitiveGate>} />
                  <Route path="/user/vas" element={<VasHub />} />
                  <Route path="/user/vas/ndr-followups" element={<NdrFollowups />} />
                  <Route path="/user/vas/auto-secure" element={<AdminAutoSecure />} />
                  <Route path="/user/vas/rto-score" element={<AdminRtoScore />} />
                  <Route path="/user/vas/delivery-boost" element={<AdminDeliveryBoost />} />
                  {/* <Route path="/user/vas/secure-x" element={<AdminSecureX />} /> */}
                  {/* <Route path="/user/vas/brand-boost" element={<AdminBrandBoost />} /> */}
                  <Route path="/user/vas/notify" element={<AdminNotify />} />
                  <Route path="/user/vas/shipsure" element={<AdminShipsure />} />
                  <Route path="/user/vas/branded-tracking" element={<BrandedTrackingBuilder />} />
                </Route>

              </Route>{/* /AdminShell */}
            </Route>
          </Routes>
          </Suspense>
        </Router>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
