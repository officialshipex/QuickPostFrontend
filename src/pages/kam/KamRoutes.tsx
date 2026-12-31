import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

/* All KAM pages, mounted at /admin/kam/* (and the owner's /admin/kam-management). Each page checks access itself (KamPage). */
const KamDashboard = lazy(() => import('./KamDashboard').then(m => ({ default: m.KamDashboard })));
const KamSellers = lazy(() => import('./KamSellers').then(m => ({ default: m.KamSellers })));
const KamSellerProfile = lazy(() => import('./KamSellerProfile').then(m => ({ default: m.KamSellerProfile })));
const KamAnalytics = lazy(() => import('./KamAnalytics').then(m => ({ default: m.KamAnalytics })));
const KamShipments = lazy(() => import('./KamShipments').then(m => ({ default: m.KamShipments })));
const KamFollowUps = lazy(() => import('./KamFollowUps').then(m => ({ default: m.KamFollowUps })));
const KamEscalations = lazy(() => import('./KamEscalations').then(m => ({ default: m.KamEscalations })));
const KamFinance = lazy(() => import('./KamFinance').then(m => ({ default: m.KamFinance })));
const KamRequests = lazy(() => import('./KamRequests').then(m => ({ default: m.KamRequests })));
const KamCommunication = lazy(() => import('./KamCommunication').then(m => ({ default: m.KamCommunication })));
const KamReports = lazy(() => import('./KamReports').then(m => ({ default: m.KamReports })));
const KamPerformancePage = lazy(() => import('./KamPerformance').then(m => ({ default: m.KamPerformancePage })));
const AdminKamManagement = lazy(() => import('./AdminKamManagement').then(m => ({ default: m.AdminKamManagement })));

export default function KamRoutes({ admin }: { admin?: boolean }) {
  if (admin) return <AdminKamManagement />;
  return (
    <Routes>
      <Route index element={<Navigate to="dashboard" replace />} />
      <Route path="dashboard" element={<KamDashboard />} />
      <Route path="sellers" element={<KamSellers />} />
      <Route path="sellers/:id" element={<KamSellerProfile />} />
      <Route path="analytics" element={<KamAnalytics />} />
      <Route path="shipments" element={<KamShipments />} />
      <Route path="follow-ups" element={<KamFollowUps />} />
      {/* KAM escalations now live in the shared module (/admin/escalations); the old page stays for reference */}
      <Route path="escalations" element={<Navigate to="/admin/escalations" replace />} />
      <Route path="escalations-legacy" element={<KamEscalations />} />
      <Route path="finance" element={<KamFinance />} />
      <Route path="requests" element={<KamRequests />} />
      <Route path="communication" element={<KamCommunication />} />
      <Route path="reports" element={<KamReports />} />
      <Route path="performance" element={<KamPerformancePage />} />
      <Route path="*" element={<Navigate to="dashboard" replace />} />
    </Routes>
  );
}
