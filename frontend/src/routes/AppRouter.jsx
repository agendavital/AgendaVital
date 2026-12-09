import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ROUTES } from "../constants/routes";
import MainLayout from "../layouts/MainLayout";
import PublicLayout from "../layouts/PublicLayout";
import { MODULE_PERMISSIONS } from "../constants/navigation";
import ProtectedRoute from "./ProtectedRoute";
import RoleRoute from "./RoleRoute";

const AppointmentsPage = lazy(() => import("../pages/AppointmentsPage"));
const AuditPage = lazy(() => import("../pages/AuditPage"));
const AccessControlPage = lazy(() => import("../pages/AccessControlPage"));
const CandidatesPage = lazy(() => import("../pages/CandidatesPage"));
const CandidatePortalPage = lazy(() => import("../pages/CandidatePortalPage"));
const CompanyPortalPage = lazy(() => import("../pages/CompanyPortalPage"));
const ClinicManagementPage = lazy(() => import("../pages/ClinicManagementPage"));
const DashboardPage = lazy(() => import("../pages/DashboardPage"));
const DocumentsPage = lazy(() => import("../pages/DocumentsPage"));
const ForgotPasswordPage = lazy(() => import("../pages/ForgotPasswordPage"));
const LandingPage = lazy(() => import("../pages/LandingPage"));
const LoginPage = lazy(() => import("../pages/LoginPage"));
const MedicalResultsPage = lazy(() => import("../pages/MedicalResultsPage"));
const MedicalStaffPage = lazy(() => import("../pages/MedicalStaffPage"));
const NotificationsPage = lazy(() => import("../pages/NotificationsPage"));
const ReportsPage = lazy(() => import("../pages/ReportsPage"));
const ProcessesPage = lazy(() => import("../pages/ProcessesPage"));
const ExamRequestsPage = lazy(() => import("../pages/ExamRequestsPage"));
const ResetPasswordPage = lazy(() => import("../pages/ResetPasswordPage"));
const LegalPage = lazy(() => import("../pages/LegalPage"));

export default function AppRouter() {
  return (
    <Suspense fallback={<main className="route-loading" role="status">Cargando AgendaVital…</main>}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path={ROUTES.privacy} element={<LegalPage />} />
        <Route path={ROUTES.terms} element={<LegalPage />} />
        <Route element={<PublicLayout />}>
          <Route path={ROUTES.login} element={<LoginPage />} />
          <Route path={ROUTES.forgotPassword} element={<ForgotPasswordPage />} />
          <Route path={ROUTES.resetPassword} element={<ResetPasswordPage />} />
        </Route>
        <Route
          element={
            <ProtectedRoute>
              <MainLayout />
            </ProtectedRoute>
          }
        >
          <Route
            path={ROUTES.dashboard}
            element={
              <RoleRoute requiredPermission={MODULE_PERMISSIONS.dashboard}>
                <DashboardPage />
              </RoleRoute>
            }
          />
          <Route
            path={ROUTES.candidates}
            element={
              <RoleRoute requiredPermission={MODULE_PERMISSIONS.candidates}>
                <CandidatesPage />
              </RoleRoute>
            }
          />
          <Route
            path={ROUTES.processes}
            element={
              <RoleRoute requiredPermission={MODULE_PERMISSIONS.processes}>
                <ProcessesPage />
              </RoleRoute>
            }
          />
          <Route
            path={ROUTES.companyPortal}
            element={
              <RoleRoute
                requiredPermission={MODULE_PERMISSIONS.companyPortal}
                requiredRole="HR"
              >
                <CompanyPortalPage />
              </RoleRoute>
            }
          />
          <Route
            path={ROUTES.examRequests}
            element={
              <RoleRoute requiredPermission={MODULE_PERMISSIONS.examRequests}>
                <ExamRequestsPage />
              </RoleRoute>
            }
          />
          <Route
            path={ROUTES.appointments}
            element={
              <RoleRoute requiredPermission={MODULE_PERMISSIONS.appointments}>
                <AppointmentsPage />
              </RoleRoute>
            }
          />
          <Route
            path={ROUTES.clinicManagement}
            element={
              <RoleRoute requiredPermission={MODULE_PERMISSIONS.clinicManagement}>
                <ClinicManagementPage />
              </RoleRoute>
            }
          />
          <Route
            path={ROUTES.medicalStaff}
            element={
              <RoleRoute requiredPermission={MODULE_PERMISSIONS.medicalStaff}>
                <MedicalStaffPage />
              </RoleRoute>
            }
          />
          <Route
            path={ROUTES.audit}
            element={
              <RoleRoute requiredPermission={MODULE_PERMISSIONS.audit}>
                <AuditPage />
              </RoleRoute>
            }
          />
          <Route
            path={ROUTES.documents}
            element={
              <RoleRoute requiredPermission={MODULE_PERMISSIONS.documents}>
                <DocumentsPage />
              </RoleRoute>
            }
          />
          <Route
            path={ROUTES.medicalResults}
            element={
              <RoleRoute requiredPermission={MODULE_PERMISSIONS.medicalResults}>
                <MedicalResultsPage />
              </RoleRoute>
            }
          />
          <Route
            path={ROUTES.reports}
            element={
              <RoleRoute requiredPermission={MODULE_PERMISSIONS.reports}>
                <ReportsPage />
              </RoleRoute>
            }
          />
          <Route
            path={ROUTES.notifications}
            element={
              <RoleRoute requiredPermission={MODULE_PERMISSIONS.notifications}>
                <NotificationsPage />
              </RoleRoute>
            }
          />
          <Route
            path={ROUTES.accessControl}
            element={
              <RoleRoute requiredPermission={MODULE_PERMISSIONS.accessControl}>
                <AccessControlPage />
              </RoleRoute>
            }
          />
          <Route
            path={ROUTES.candidatePortal}
            element={
              <RoleRoute requiredPermission={MODULE_PERMISSIONS.candidatePortal}>
                <CandidatePortalPage />
              </RoleRoute>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
