import { Suspense, lazy } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { AuthProvider } from "@/context/AuthContext";
import { ToastProvider } from "@/context/ToastContext";
import { WorkspaceProvider } from "@/context/WorkspaceContext";

const LandingPage = lazy(() => import("@/pages/LandingPage"));
const LoginPage = lazy(() => import("@/pages/LoginPage"));
const RegisterPage = lazy(() => import("@/pages/RegisterPage"));
const DashboardPage = lazy(() => import("@/pages/DashboardPage"));
const IncidentsPage = lazy(() => import("@/pages/IncidentsPage"));
const CreateIncidentPage = lazy(() => import("@/pages/CreateIncidentPage"));
const IncidentDetailPage = lazy(() => import("@/pages/IncidentDetailPage"));
const AIDiagnosisPage = lazy(() => import("@/pages/AIDiagnosisPage"));
const AnomalyDetectionPage = lazy(() => import("@/pages/AnomalyDetectionPage"));
const ExplainabilityPage = lazy(() => import("@/pages/ExplainabilityPage"));
const LogAnalysisPage = lazy(() => import("@/pages/LogAnalysisPage"));
const AnalyticsPage = lazy(() => import("@/pages/AnalyticsPage"));
const IncidentHistoryPage = lazy(() => import("@/pages/IncidentHistoryPage"));
const ProfilePage = lazy(() => import("@/pages/ProfilePage"));
const SettingsPage = lazy(() => import("@/pages/SettingsPage"));
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage"));

function PageLoader() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center text-[#969BAA]">
      <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#5865F2]" />
      <span className="text-sm">Loading view...</span>
    </div>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route
          element={
            <ProtectedRoute>
              <WorkspaceProvider>
                <AppShell />
              </WorkspaceProvider>
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/incidents" element={<IncidentsPage />} />
          <Route path="/incidents/new" element={<CreateIncidentPage />} />
          <Route path="/incidents/:id" element={<IncidentDetailPage />} />
          <Route path="/diagnosis" element={<AIDiagnosisPage />} />
          <Route path="/anomalies" element={<AnomalyDetectionPage />} />
          <Route path="/explainability" element={<ExplainabilityPage />} />
          <Route path="/logs" element={<LogAnalysisPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/history" element={<IncidentHistoryPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
