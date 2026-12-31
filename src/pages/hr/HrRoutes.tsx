import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

/* All HR pages, mounted at /admin/hr/* (and the owner's /admin/hr-monitoring). Each page checks access itself (HrPage). */
const HrDashboard = lazy(() => import('./HrDashboard').then(m => ({ default: m.HrDashboard })));
const HrJobs = lazy(() => import('./HrJobs').then(m => ({ default: m.HrJobs })));
const HrCandidates = lazy(() => import('./HrCandidates').then(m => ({ default: m.HrCandidates })));
const HrCandidateProfile = lazy(() => import('./HrCandidateProfile').then(m => ({ default: m.HrCandidateProfile })));
const HrInterviews = lazy(() => import('./HrInterviews').then(m => ({ default: m.HrInterviews })));
const HrFollowUps = lazy(() => import('./HrPipeline').then(m => ({ default: m.HrFollowUps })));
const HrOffers = lazy(() => import('./HrPipeline').then(m => ({ default: m.HrOffers })));
const HrOnboarding = lazy(() => import('./HrPipeline').then(m => ({ default: m.HrOnboarding })));
const HrEmployees = lazy(() => import('./HrPeople').then(m => ({ default: m.HrEmployees })));
const HrAttendance = lazy(() => import('./HrPeople').then(m => ({ default: m.HrAttendance })));
const HrCommunication = lazy(() => import('./HrDaily').then(m => ({ default: m.HrCommunication })));
const HrReports = lazy(() => import('./HrDaily').then(m => ({ default: m.HrReports })));
const HrTasks = lazy(() => import('./HrDaily').then(m => ({ default: m.HrTasks })));
const HrPerformancePage = lazy(() => import('./HrDaily').then(m => ({ default: m.HrPerformancePage })));
const AdminHrMonitoring = lazy(() => import('./AdminHrMonitoring').then(m => ({ default: m.AdminHrMonitoring })));

export default function HrRoutes({ admin }: { admin?: boolean }) {
  if (admin) return <AdminHrMonitoring />;
  return (
    <Routes>
      <Route index element={<Navigate to="dashboard" replace />} />
      <Route path="dashboard" element={<HrDashboard />} />
      <Route path="jobs" element={<HrJobs />} />
      <Route path="candidates" element={<HrCandidates />} />
      <Route path="candidates/:id" element={<HrCandidateProfile />} />
      <Route path="interviews" element={<HrInterviews />} />
      <Route path="follow-ups" element={<HrFollowUps />} />
      <Route path="offers" element={<HrOffers />} />
      <Route path="onboarding" element={<HrOnboarding />} />
      <Route path="employees" element={<HrEmployees />} />
      <Route path="attendance" element={<HrAttendance />} />
      <Route path="communication" element={<HrCommunication />} />
      <Route path="reports" element={<HrReports />} />
      <Route path="tasks" element={<HrTasks />} />
      <Route path="performance" element={<HrPerformancePage />} />
      <Route path="*" element={<Navigate to="dashboard" replace />} />
    </Routes>
  );
}
