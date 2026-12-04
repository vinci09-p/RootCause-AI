import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/layout/AppShell";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { AuthProvider } from "@/context/AuthContext";
import { ToastProvider } from "@/context/ToastContext";
import { WorkspaceProvider } from "@/context/WorkspaceContext";
import { api } from "@/lib/api";
import { authService, setAccessToken } from "@/lib/auth";
import AIDiagnosisPage from "@/pages/AIDiagnosisPage";
import AnomalyDetectionPage from "@/pages/AnomalyDetectionPage";
import CreateIncidentPage from "@/pages/CreateIncidentPage";
import DashboardPage from "@/pages/DashboardPage";
import ExplainabilityPage from "@/pages/ExplainabilityPage";
import LandingPage from "@/pages/LandingPage";
import LoginPage from "@/pages/LoginPage";
import NotFoundPage from "@/pages/NotFoundPage";
import RegisterPage from "@/pages/RegisterPage";

describe("RootCause AI Redesigned Enterprise Frontend", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setAccessToken(null);
  });

  it("renders LandingPage with hero heading and features", () => {
    vi.spyOn(authService, "refresh").mockResolvedValue(null);
    render(
      <MemoryRouter>
        <AuthProvider>
          <LandingPage />
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText(/Understand Incidents\. Discover Root Causes\./i)).toBeInTheDocument();
    expect(screen.getByText(/FastAPI JWT & MongoDB Atlas/i)).toBeInTheDocument();
  });

  it("validates LoginPage form, submits credentials, and redirects to dashboard", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "refresh").mockResolvedValue(null);
    const loginSpy = vi.spyOn(authService, "login").mockResolvedValue({
      access_token: "jwt-token-123",
      token_type: "bearer",
      expires_in: 1800,
      user: {
        id: "user-1",
        email: "sre@rootcause.ai",
        full_name: "Alex Mercer",
        role: "engineer",
        is_active: true,
        created_at: "2026-12-05T00:00:00Z",
      },
    });
    vi.spyOn(api, "getDashboardSummary").mockResolvedValue({
      kpis: {
        total_incidents: 3,
        active_incidents: 1,
        resolved_incidents: 2,
        critical_incidents: 1,
        detected_anomalies: 2,
        avg_resolution_time_minutes: 25,
        resolution_rate: 66.7,
      },
      incident_trends: [],
      severity_distribution: [],
      root_cause_distribution: [],
      resolution_trends: [],
      anomaly_trends: [],
      system_performance_metrics: [],
      service_breakdown: [],
      recent_incidents: [],
    });
    vi.spyOn(api, "listIncidents").mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 100,
      total_pages: 1,
    });
    vi.spyOn(api, "getLatestDiagnoses").mockResolvedValue([]);
    vi.spyOn(api, "listAnomalies").mockResolvedValue([]);
    vi.spyOn(api, "getHistory").mockResolvedValue({
      incidents: [],
      diagnoses: [],
      notes: [],
      audit_logs: [],
    });

    render(
      <MemoryRouter initialEntries={["/login"]}>
        <AuthProvider>
          <ToastProvider>
            <WorkspaceProvider>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
              </Routes>
            </WorkspaceProvider>
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByText(/Enter a valid email address/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Work Email/i), "sre@rootcause.ai");
    await user.type(screen.getByLabelText(/Password/i), "secret123");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith("sre@rootcause.ai", "secret123");
      expect(screen.getByText(/Welcome back,/i)).toBeInTheDocument();
      expect(screen.getByText(/Incident Health Score/i)).toBeInTheDocument();
    });
  });

  it("registers a new user on RegisterPage and handles API errors", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "refresh").mockResolvedValue(null);
    const regSpy = vi
      .spyOn(authService, "register")
      .mockRejectedValueOnce(new Error("An account with this email address already exists."))
      .mockResolvedValueOnce({
        access_token: "jwt-reg-1",
        token_type: "bearer",
        expires_in: 1800,
        user: {
          id: "user-2",
          email: "new.sre@rootcause.ai",
          full_name: "Dana Scully",
          role: "engineer",
          is_active: true,
          created_at: "2026-12-05T00:00:00Z",
        },
      });

    render(
      <MemoryRouter initialEntries={["/register"]}>
        <AuthProvider>
          <ToastProvider>
            <Routes>
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/dashboard" element={<div>Dashboard Ready</div>} />
            </Routes>
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText(/Full Name/i), "Dana Scully");
    await user.type(screen.getByLabelText(/Work Email/i), "new.sre@rootcause.ai");
    await user.type(screen.getByLabelText(/^Password$/i), "StrongPass123!");
    await user.type(screen.getByLabelText(/Confirm Password/i), "StrongPass123!");
    await user.click(screen.getByRole("button", { name: /Create Account/i }));

    expect(
      await screen.findByText(/An account with this email address already exists/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Create Account/i }));
    await waitFor(() => {
      expect(regSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByText("Dashboard Ready")).toBeInTheDocument();
    });
  });

  it("redirects unauthenticated users from ProtectedRoute to /login", async () => {
    vi.spyOn(authService, "refresh").mockResolvedValue(null);

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<div>Login Gate</div>} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <div>Private Dashboard</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Login Gate")).toBeInTheDocument();
  });

  it("supports collapsible sidebar, session persistence, and logout in AppShell", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "refresh").mockResolvedValue({
      access_token: "restored-token",
      token_type: "bearer",
      expires_in: 1800,
      user: {
        id: "user-1",
        email: "persisted@rootcause.ai",
        full_name: "Persisted User",
        role: "engineer",
        is_active: true,
        created_at: "2026-12-05T00:00:00Z",
      },
    });
    vi.spyOn(api, "listIncidents").mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 5,
      total_pages: 1,
    });
    vi.spyOn(api, "listAnomalies").mockResolvedValue([]);
    const logoutSpy = vi.spyOn(authService, "logout").mockResolvedValue();

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AuthProvider>
          <ToastProvider>
            <WorkspaceProvider>
              <Routes>
                <Route path="/login" element={<div>Signed Out Screen</div>} />
                <Route
                  element={
                    <ProtectedRoute>
                      <AppShell />
                    </ProtectedRoute>
                  }
                >
                  <Route path="/dashboard" element={<div>Authenticated Content</div>} />
                </Route>
              </Routes>
            </WorkspaceProvider>
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Authenticated Content")).toBeInTheDocument();
    expect(screen.getByText("Persisted User")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Collapse sidebar/i }));
    expect(screen.getByRole("button", { name: /Expand sidebar/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Sign out/i }));
    await waitFor(() => {
      expect(logoutSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Signed Out Screen")).toBeInTheDocument();
    });
  });

  it("runs AI Diagnosis and renders SHAP, Confidence, and Recommendations", async () => {
    const user = userEvent.setup();
    vi.spyOn(api, "listIncidents").mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 50,
      total_pages: 1,
    });
    vi.spyOn(api, "runDiagnosis").mockResolvedValue({
      predicted_root_cause: "CPU Overload",
      confidence: 0.94,
      class_probabilities: { "CPU Overload": 0.94, "Memory Leak": 0.06 },
      important_features: [
        { feature: "cpu_utilization", label: "CPU Utilization (%)", importance: 0.32, value: 93 },
      ],
      shap_values: [
        {
          feature: "cpu_utilization",
          label: "CPU Utilization (%)",
          value: 93,
          shap_value: 0.412,
          abs_shap: 0.412,
          direction: "increases_likelihood",
        },
      ],
      explanation_summary: "Random Forest classified this incident as 'CPU Overload'.",
      recommendations: {
        root_cause: "CPU Overload",
        summary: "Compute cores saturated.",
        context_alerts: [],
        actions: [
          {
            priority: "P0",
            category: "Immediate Mitigation",
            title: "Scale out compute replicas",
            description: "Trigger horizontal autoscaling.",
          },
        ],
      },
      model_version: "rf-if-v1.0.0",
      anomaly: {
        status: "anomalous",
        is_anomalous: true,
        anomaly_score: 0.88,
        severity: "high",
        affected_metrics: [],
        model_version: "rf-if-v1.0.0",
      },
    });

    render(
      <MemoryRouter>
        <ToastProvider>
          <AIDiagnosisPage />
        </ToastProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: /Run Root Cause Diagnosis/i }));
    expect(await screen.findByRole("heading", { name: "CPU Overload" })).toBeInTheDocument();
    expect(screen.getByText("94.0%")).toBeInTheDocument();
    expect(screen.getByText("Scale out compute replicas")).toBeInTheDocument();
  });

  it("renders AnomalyDetectionPage, ExplainabilityPage, CreateIncidentPage error handling, and 404", async () => {
    const user = userEvent.setup();
    vi.spyOn(api, "listAnomalies").mockResolvedValue([]);
    vi.spyOn(api, "getLatestDiagnoses").mockResolvedValue([]);
    vi.spyOn(api, "getModelInfo").mockResolvedValue({
      model_version: "rf-if-v1.0.0",
      dataset_note: "Synthetic evaluation",
      root_cause_classifier: {
        synthetic_test_accuracy: 1.0,
        synthetic_macro_f1: 1.0,
        feature_importances: { cpu_utilization: 0.2 },
      },
    });
    vi.spyOn(api, "createIncident").mockRejectedValue(new Error("MongoDB unavailable"));

    const { unmount } = render(
      <MemoryRouter>
        <ToastProvider>
          <WorkspaceProvider>
            <AnomalyDetectionPage />
          </WorkspaceProvider>
        </ToastProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Anomaly Detection \(Isolation Forest\)/i)).toBeInTheDocument();
    unmount();

    const exp = render(
      <MemoryRouter>
        <WorkspaceProvider>
          <ExplainabilityPage />
        </WorkspaceProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Explainable AI \(SHAP\)/i)).toBeInTheDocument();
    exp.unmount();

    const ci = render(
      <MemoryRouter>
        <ToastProvider>
          <CreateIncidentPage />
        </ToastProvider>
      </MemoryRouter>,
    );
    await user.click(screen.getByRole("button", { name: "Memory Leak" }));
    await user.click(screen.getByRole("button", { name: /Save Incident/i }));
    expect(await screen.findByText(/Failed to create incident/i)).toBeInTheDocument();
    ci.unmount();

    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Route not found/i)).toBeInTheDocument();
  });
});
