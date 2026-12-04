import { authService, getAccessToken, notifyUnauthorized } from "@/lib/auth";
import type {
  AnomalyEvent,
  AuditLogItem,
  CSVUploadResponse,
  DashboardSummary,
  DiagnosisResult,
  Incident,
  IncidentListResponse,
  IncidentMetrics,
  InvestigationNote,
  LogUpload,
  UserProfile,
} from "@/types";

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, "") ||
  (import.meta.env.DEV ? "http://127.0.0.1:8000/api/v1" : "/api/v1");

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function executeFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const token = getAccessToken();
  const headers = new Headers(options.headers);

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: "include",
    headers,
  });
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response = await executeFetch(path, options);

  // On 401, try a single silent refresh via HttpOnly refresh cookie
  if (response.status === 401 && !path.startsWith("/auth/")) {
    const refreshed = await authService.refresh();
    if (refreshed) {
      response = await executeFetch(path, options);
    } else {
      notifyUnauthorized();
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    const detail =
      typeof payload === "object" && payload !== null && "detail" in payload
        ? String((payload as { detail: unknown }).detail)
        : `Request failed with status ${response.status}`;
    throw new ApiError(detail, response.status);
  }

  return payload as T;
}

export const api = {
  health: () =>
    request<{
      status: string;
      model_version: string;
      database?: { provider: string; database: string; connected: boolean; error: string | null };
    }>("/health"),

  getDashboardSummary: (params?: { severity?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.severity && params.severity !== "all") qs.set("severity", params.severity);
    if (params?.status && params.status !== "all") qs.set("status", params.status);
    const query = qs.toString();
    return request<DashboardSummary>(`/dashboard/summary${query ? `?${query}` : ""}`);
  },

  getAnalytics: () => request<DashboardSummary>("/analytics"),

  listIncidents: (params: Record<string, string | number | boolean | undefined>) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "" && v !== "all") qs.set(k, String(v));
    });
    return request<IncidentListResponse>(`/incidents?${qs.toString()}`);
  },

  createIncident: (data: Record<string, unknown>) =>
    request<Incident>("/incidents", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getIncidentDetail: (id: string) =>
    request<{
      incident: Incident;
      diagnoses: DiagnosisResult[];
      notes: InvestigationNote[];
      anomaly_events: Array<{
        id: string;
        is_anomalous: boolean;
        anomaly_score: number;
        severity: string;
        affected_metrics: AnomalyEvent["affected_metrics"];
        model_version: string;
        detected_at: string;
      }>;
    }>(`/incidents/${id}`),

  updateIncident: (id: string, data: Record<string, unknown>) =>
    request<Incident>(`/incidents/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  updateIncidentStatus: (id: string, status: string, note?: string) =>
    request<Incident>(`/incidents/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, note }),
    }),

  deleteIncident: (id: string) =>
    request<void>(`/incidents/${id}`, {
      method: "DELETE",
    }),

  addIncidentNote: (id: string, note: string, note_type = "investigation") =>
    request<InvestigationNote>(`/incidents/${id}/notes`, {
      method: "POST",
      body: JSON.stringify({ note, note_type }),
    }),

  getIncidentHistory: (id: string) =>
    request<{
      incident: Incident;
      diagnoses: DiagnosisResult[];
      notes: InvestigationNote[];
      audit_logs: AuditLogItem[];
    }>(`/incidents/${id}/history`),

  runDiagnosis: (payload: { incident_id?: string; metrics?: IncidentMetrics }) =>
    request<DiagnosisResult>("/diagnosis/run", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  runBatchDiagnosis: (incident_ids: string[]) =>
    request<{ processed: number; results: Array<Record<string, unknown>> }>("/diagnosis/batch", {
      method: "POST",
      body: JSON.stringify({ incident_ids }),
    }),

  getLatestDiagnoses: (limit = 20) =>
    request<DiagnosisResult[]>(`/diagnosis/latest?limit=${limit}`),

  getModelInfo: () => request<Record<string, unknown>>("/diagnosis/model-info"),

  listAnomalies: (anomalousOnly = false) =>
    request<AnomalyEvent[]>(`/anomalies?anomalous_only=${anomalousOnly}`),

  detectAnomaly: (payload: {
    incident_id?: string;
    service_name: string;
    cpu_utilization: number;
    memory_utilization: number;
    disk_utilization: number;
    network_latency: number;
    error_rate: number;
    response_time: number;
  }) =>
    request<AnomalyEvent>("/anomalies/detect", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listLogUploads: (search?: string) => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : "";
    return request<LogUpload[]>(`/uploads/logs${qs}`);
  },

  uploadLogFile: (file: File, incidentId?: string) => {
    const formData = new FormData();
    formData.append("file", file);
    if (incidentId) formData.append("incident_id", incidentId);
    return request<LogUpload>("/uploads/logs", {
      method: "POST",
      body: formData,
    });
  },

  uploadCsvDataset: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return request<CSVUploadResponse>("/uploads/csv", {
      method: "POST",
      body: formData,
    });
  },

  getSampleCsvUrl: () => `${API_BASE_URL}/uploads/csv/sample`,

  getHistory: (limit = 50) =>
    request<{
      incidents: Incident[];
      diagnoses: DiagnosisResult[];
      notes: InvestigationNote[];
      audit_logs: AuditLogItem[];
    }>(`/history?limit=${limit}`),

  getProfile: () => request<UserProfile>("/profile"),

  updateProfile: (
    data: Partial<
      Pick<UserProfile, "full_name" | "role" | "organization" | "notification_preferences">
    >,
  ) =>
    request<UserProfile>("/profile", {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
};
