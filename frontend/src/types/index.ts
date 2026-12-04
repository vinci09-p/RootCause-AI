export type Severity = "low" | "medium" | "high" | "critical";
export type IncidentStatus = "open" | "investigating" | "mitigated" | "resolved" | "closed";
export type Environment = "production" | "staging" | "development";

export interface IncidentMetrics {
  cpu_utilization: number;
  memory_utilization: number;
  disk_utilization: number;
  network_latency: number;
  error_rate: number;
  response_time: number;
  service_availability: number;
  database_connections: number;
  request_rate: number;
}

export interface Incident extends IncidentMetrics {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  service_name: string;
  environment: Environment;
  severity: Severity;
  status: IncidentStatus;
  predicted_root_cause: string | null;
  diagnosis_confidence: number | null;
  is_anomalous: boolean;
  anomaly_score: number | null;
  source: string;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface IncidentListResponse {
  items: Incident[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface FeatureImportanceItem {
  feature: string;
  label: string;
  importance: number;
  value: number;
}

export interface ShapContributionItem {
  feature: string;
  label: string;
  value: number;
  shap_value: number;
  abs_shap: number;
  direction: "increases_likelihood" | "decreases_likelihood";
}

export interface RecommendationAction {
  priority: string;
  category: string;
  title: string;
  description: string;
}

export interface RecommendationBundle {
  root_cause: string;
  summary: string;
  context_alerts: string[];
  actions: RecommendationAction[];
}

export interface AffectedMetric {
  metric: string;
  label: string;
  observed: number;
  baseline_mean: number;
  z_score: number;
  severity: "warning" | "critical";
}

export interface AnomalyResult {
  status: "normal" | "anomalous";
  is_anomalous: boolean;
  anomaly_score: number;
  raw_decision_score?: number;
  severity: Severity;
  affected_metrics: AffectedMetric[];
  model_version: string;
}

export interface DiagnosisResult {
  id?: string | null;
  incident_id?: string | null;
  predicted_root_cause: string;
  confidence: number;
  class_probabilities: Record<string, number>;
  important_features: FeatureImportanceItem[];
  shap_values: ShapContributionItem[];
  explanation_summary: string;
  recommendations: RecommendationBundle;
  model_version: string;
  anomaly?: AnomalyResult | null;
  created_at?: string | null;
}

export interface InvestigationNote {
  id: string;
  incident_id: string;
  user_id: string;
  author_name: string | null;
  note: string;
  note_type: "investigation" | "status_change" | "diagnosis" | "remediation";
  created_at: string;
}

export interface AnomalyEvent {
  id: string;
  incident_id: string | null;
  service_name: string;
  is_anomalous: boolean;
  anomaly_score: number;
  severity: Severity;
  affected_metrics: AffectedMetric[];
  metrics_snapshot: Record<string, number>;
  model_version: string;
  detected_at: string;
}

export interface LogEntry {
  line_number: number;
  timestamp: string | null;
  level: "INFO" | "WARN" | "ERROR";
  categories: string[];
  message: string;
}

export interface LogUpload {
  id: string;
  incident_id: string | null;
  filename: string;
  file_type: string;
  file_size_bytes: number;
  total_lines: number;
  error_count: number;
  warning_count: number;
  exception_count: number;
  timeout_count: number;
  db_failure_count: number;
  connection_error_count: number;
  oom_count: number;
  parsed_entries: LogEntry[];
  summary: string | null;
  created_at: string;
}

export interface CSVUploadResponse {
  filename: string;
  rows_processed: number;
  anomalous_count: number;
  normal_count: number;
  missing_values_imputed: number;
  root_cause_breakdown: Record<string, number>;
  results: Array<{
    row_number: number;
    incident_id: string;
    title: string;
    service_name: string;
    severity: string;
    predicted_root_cause: string;
    confidence: number;
    is_anomalous: boolean;
    anomaly_score: number;
    top_recommendation: string;
  }>;
}

export interface DashboardSummary {
  kpis: {
    total_incidents: number;
    active_incidents: number;
    resolved_incidents: number;
    critical_incidents: number;
    detected_anomalies: number;
    avg_resolution_time_minutes: number;
    resolution_rate: number;
  };
  incident_trends: Array<{ date: string; total: number; critical: number }>;
  severity_distribution: Array<{ name: string; key: string; value: number }>;
  root_cause_distribution: Array<{ name: string; value: number }>;
  resolution_trends: Array<{ date: string; created: number; resolved: number }>;
  anomaly_trends: Array<{ date: string; anomalies: number }>;
  system_performance_metrics: Array<{
    date: string;
    avg_cpu: number;
    avg_memory: number;
    avg_latency: number;
    avg_error_rate: number;
  }>;
  service_breakdown: Array<{ service: string; incidents: number; anomalies: number }>;
  recent_incidents?: Incident[];
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  role: string;
  organization: string;
  avatar_url: string | null;
  notification_preferences: Record<string, boolean>;
  created_at: string;
  updated_at: string;
}

export interface AuditLogItem {
  id: string;
  entity_type: string;
  entity_id: string | null;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
}
