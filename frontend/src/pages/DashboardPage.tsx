import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Cpu,
  FileSearch,
  Flame,
  HardDrive,
  Network,
  Plus,
  Sparkles,
} from "lucide-react";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { SparklineKpiCard } from "@/components/ui/SparklineKpiCard";
import { HealthScoreGauge } from "@/components/visuals/HealthScoreGauge";
import { ServiceTopologyGraph } from "@/components/visuals/ServiceTopologyGraph";
import { StatusBubbles } from "@/components/visuals/StatusBubbles";
import { useAuth } from "@/context/AuthContext";
import { filterByDateRange, useWorkspace, type DateRangeOption } from "@/context/WorkspaceContext";
import { api } from "@/lib/api";
import {
  cn,
  formatDateTime,
  formatDurationMinutes,
  rootCauseAccent,
  severityStyle,
  statusStyle,
} from "@/lib/utils";
import type { AnomalyEvent, AuditLogItem, DashboardSummary, DiagnosisResult, Incident } from "@/types";

const DONUT_COLORS = ["#5865F2", "#27D7C5", "#9B78F5", "#EC5A9D", "#F59E0B", "#64748B"];

export default function DashboardPage() {
  const { user } = useAuth();
  const { dateRange, refreshTick } = useWorkspace();
  const [trendRange, setTrendRange] = useState<DateRangeOption>(dateRange);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [allIncidents, setAllIncidents] = useState<Incident[]>([]);
  const [latestDiagnoses, setLatestDiagnoses] = useState<DiagnosisResult[]>([]);
  const [activeAnomalies, setActiveAnomalies] = useState<AnomalyEvent[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTrendRange(dateRange);
  }, [dateRange]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sumRes, incRes, diagRes, anomRes, histRes] = await Promise.allSettled([
        api.getDashboardSummary(),
        api.listIncidents({ page_size: 100, sort_by: "created_at", sort_dir: "desc" }),
        api.getLatestDiagnoses(5),
        api.listAnomalies(true),
        api.getHistory(10),
      ]);

      if (sumRes.status === "fulfilled") {
        setSummary(sumRes.value);
      } else {
        throw sumRes.reason;
      }

      if (incRes.status === "fulfilled") setAllIncidents(incRes.value.items);
      if (diagRes.status === "fulfilled") setLatestDiagnoses(diagRes.value);
      if (anomRes.status === "fulfilled") setActiveAnomalies(anomRes.value.slice(0, 5));
      if (histRes.status === "fulfilled") setAuditLogs(histRes.value.audit_logs.slice(0, 6));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard telemetry");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, refreshTick]);

  const incidentsSource = allIncidents.length > 0 ? allIncidents : (summary?.recent_incidents ?? []);
  const rangedIncidents = useMemo(
    () => filterByDateRange(incidentsSource, (i) => i.created_at, trendRange),
    [incidentsSource, trendRange],
  );

  // Dual-series incident trend (total & critical) from real MongoDB timestamps
  const volumeTrendData = useMemo(() => {
    if (rangedIncidents.length === 0) return summary?.incident_trends ?? [];

    const buckets = new Map<string, { label: string; total: number; critical: number }>();
    const byHour = trendRange === "24h";

    for (const inc of [...rangedIncidents].reverse()) {
      const dt = new Date(inc.created_at);
      if (Number.isNaN(dt.getTime())) continue;
      const key = byHour ? `${dt.toISOString().slice(0, 13)}:00` : dt.toISOString().slice(0, 10);
      const label = byHour
        ? dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        : dt.toLocaleDateString([], { month: "short", day: "numeric" });
      const prev = buckets.get(key) ?? { label, total: 0, critical: 0 };
      prev.total += 1;
      if (inc.severity === "critical") prev.critical += 1;
      buckets.set(key, prev);
    }
    return Array.from(buckets.values());
  }, [rangedIncidents, summary, trendRange]);

  const systemHealth = useMemo(() => {
    const source = rangedIncidents;
    if (source.length === 0) {
      return { cpu: 0, memory: 0, disk: 0, latency: 0, errorRate: 0, hasData: false };
    }
    const n = source.length;
    const sum = source.reduce(
      (acc, i) => ({
        cpu: acc.cpu + i.cpu_utilization,
        memory: acc.memory + i.memory_utilization,
        disk: acc.disk + i.disk_utilization,
        latency: acc.latency + i.network_latency,
        errorRate: acc.errorRate + i.error_rate,
      }),
      { cpu: 0, memory: 0, disk: 0, latency: 0, errorRate: 0 },
    );
    return {
      cpu: Number((sum.cpu / n).toFixed(1)),
      memory: Number((sum.memory / n).toFixed(1)),
      disk: Number((sum.disk / n).toFixed(1)),
      latency: Number((sum.latency / n).toFixed(0)),
      errorRate: Number((sum.errorRate / n).toFixed(2)),
      hasData: true,
    };
  }, [rangedIncidents]);

  const kpis = summary?.kpis;

  // Deterministic Health Score derived strictly from real active/critical/anomaly ratios
  const healthScore = useMemo(() => {
    if (!kpis || kpis.total_incidents === 0) return null;
    const activeRatio = kpis.active_incidents / kpis.total_incidents;
    const critRatio = kpis.critical_incidents / kpis.total_incidents;
    const raw = Math.round(100 - activeRatio * 35 - critRatio * 40 - Math.min(20, kpis.detected_anomalies * 2));
    return Math.max(10, Math.min(100, raw));
  }, [kpis]);

  const statusBreakdown = useMemo(() => {
    const openCount = incidentsSource.filter((i) => i.status === "open").length;
    const activeInvestigating = incidentsSource.filter(
      (i) => i.status === "investigating" || i.status === "mitigated",
    ).length;
    const resolvedCount = incidentsSource.filter(
      (i) => i.status === "resolved" || i.status === "closed",
    ).length;
    return { openCount, activeInvestigating, resolvedCount };
  }, [incidentsSource]);

  const totalTrend = useMemo(() => {
    if (allIncidents.length < 2) return undefined;
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const windowDays = trendRange === "24h" ? 1 : trendRange === "7d" ? 7 : 30;
    const curStart = now - windowDays * dayMs;
    const prevStart = curStart - windowDays * dayMs;
    const curCount = allIncidents.filter((i) => new Date(i.created_at).getTime() >= curStart).length;
    const prevCount = allIncidents.filter((i) => {
      const t = new Date(i.created_at).getTime();
      return t >= prevStart && t < curStart;
    }).length;
    if (prevCount === 0) return undefined;
    const pct = Math.round(((curCount - prevCount) / prevCount) * 100);
    return {
      text: `${pct >= 0 ? "+" : ""}${pct}%`,
      tone: (pct > 0 ? "negative" : "positive") as "positive" | "negative",
    };
  }, [allIncidents, trendRange]);

  const sparkTotal = useMemo(() => (summary?.incident_trends ?? []).map((t) => t.total), [summary]);
  const sparkCrit = useMemo(() => (summary?.incident_trends ?? []).map((t) => t.critical), [summary]);
  const sparkRes = useMemo(() => (summary?.resolution_trends ?? []).map((t) => t.resolved), [summary]);
  const sparkAnom = useMemo(() => (summary?.anomaly_trends ?? []).map((t) => t.anomalies), [summary]);

  const topRootCause = useMemo(() => {
    const dist = (summary?.root_cause_distribution ?? []).filter((d) => d.name !== "Undiagnosed");
    return dist.length > 0 ? dist[0] : null;
  }, [summary]);

  const severityList = summary?.severity_distribution ?? [];
  const rootCauseData = summary?.root_cause_distribution ?? [];
  const recentIncidents = summary?.recent_incidents ?? [];
  const firstName = (user?.full_name || user?.email?.split("@")[0] || "Operator").split(" ")[0];

  const totalStatuses = Math.max(
    1,
    statusBreakdown.openCount + statusBreakdown.activeInvestigating + statusBreakdown.resolvedCount,
  );

  return (
    <div className="space-y-6">
      {/* Image 2 Inspired Greeting & Allocation Strip */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#262A38] bg-[#151720] p-5 lg:flex-row lg:items-center">
        <div className="space-y-2.5">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#F5F6FA]">
              Welcome back, <span className="text-[#969BAA]">{firstName}</span>
            </h1>
            <p className="mt-0.5 text-xs text-[#969BAA]">
              Monitor, investigate, diagnose, and resolve production incidents in real time.
            </p>
          </div>
          {/* Pill allocation indicators from real status counts */}
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded-full bg-[#EC5A9D] px-3 py-1 font-semibold text-white">
              Open {Math.round((statusBreakdown.openCount / totalStatuses) * 100)}%
            </span>
            <span className="rounded-full bg-[#F5F6FA] px-3 py-1 font-semibold text-[#101116]">
              Investigating {Math.round((statusBreakdown.activeInvestigating / totalStatuses) * 100)}%
            </span>
            <span className="rounded-full bg-[#202431] px-3 py-1 font-medium text-[#27D7C5] border border-[#27D7C5]/30">
              Resolved {Math.round((statusBreakdown.resolvedCount / totalStatuses) * 100)}%
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/diagnosis">
            <Button variant="secondary" size="sm">
              <BrainCircuit className="h-3.5 w-3.5 text-[#27D7C5]" />
              Run AI Diagnosis
            </Button>
          </Link>
          <Link to="/incidents/new">
            <Button variant="primary" size="sm">
              <Plus className="h-3.5 w-3.5" />
              Create Incident
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#EC5A9D]/35 bg-[#EC5A9D]/10 p-4 text-sm text-[#EC5A9D]">
          {error}
        </div>
      )}

      {/* Image 3 Inspired Top Sparkline KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <SparklineKpiCard
          label="Total Incidents"
          value={loading && !kpis ? "—" : (kpis?.total_incidents ?? 0)}
          trend={totalTrend}
          sparkData={sparkTotal}
          strokeColor="#5865F2"
          icon={<AlertTriangle className="h-4 w-4" />}
          accentClass="border-[#5865F2]/30 bg-[#5865F2]/12 text-[#5865F2]"
        />
        <SparklineKpiCard
          label="Active Incidents"
          value={loading && !kpis ? "—" : (kpis?.active_incidents ?? 0)}
          hint="Open & investigating"
          strokeColor="#9B78F5"
          icon={<Flame className="h-4 w-4" />}
          accentClass="border-[#9B78F5]/30 bg-[#9B78F5]/12 text-[#9B78F5]"
        />
        <SparklineKpiCard
          label="Critical Incidents"
          value={loading && !kpis ? "—" : (kpis?.critical_incidents ?? 0)}
          sparkData={sparkCrit}
          strokeColor="#EC5A9D"
          icon={<AlertOctagon className="h-4 w-4" />}
          accentClass="border-[#EC5A9D]/30 bg-[#EC5A9D]/12 text-[#EC5A9D]"
        />
        <SparklineKpiCard
          label="Resolved Incidents"
          value={loading && !kpis ? "—" : (kpis?.resolved_incidents ?? 0)}
          hint={`${kpis?.resolution_rate ?? 0}% resolution rate`}
          sparkData={sparkRes}
          strokeColor="#27D7C5"
          icon={<CheckCircle2 className="h-4 w-4" />}
          accentClass="border-[#27D7C5]/30 bg-[#27D7C5]/12 text-[#27D7C5]"
        />
        <SparklineKpiCard
          label="Detected Anomalies"
          value={loading && !kpis ? "—" : (kpis?.detected_anomalies ?? 0)}
          sparkData={sparkAnom}
          strokeColor="#27D7C5"
          icon={<Activity className="h-4 w-4" />}
          accentClass="border-[#27D7C5]/30 bg-[#27D7C5]/12 text-[#27D7C5]"
        />
        <SparklineKpiCard
          label="Avg Resolution Time"
          value={loading && !kpis ? "—" : formatDurationMinutes(kpis?.avg_resolution_time_minutes ?? 0)}
          hint="Mean time to resolve"
          icon={<Clock className="h-4 w-4" />}
          accentClass="border-[#5865F2]/30 bg-[#5865F2]/12 text-[#8E98FF]"
        />
      </div>

      {/* Image 1 & 2 Inspired 12-Column Command Grid */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Column: Semi-Circular Health Score Gauge + Blue AI Spotlight Card */}
        <div className="space-y-5 lg:col-span-3">
          <Card>
            <CardHeader
              title="Incident Health Score"
              description="Live posture from active & critical ratios"
            />
            <CardBody>
              <HealthScoreGauge
                score={healthScore}
                activeCount={kpis?.active_incidents ?? 0}
                criticalCount={kpis?.critical_incidents ?? 0}
                avgResolutionText={formatDurationMinutes(kpis?.avg_resolution_time_minutes ?? 0)}
                resolutionRate={kpis?.resolution_rate ?? 0}
              />
            </CardBody>
          </Card>

          {/* Image 2 Vibrant Indigo/Blue Highlight Card */}
          <div className="rounded-xl bg-[#5865F2] p-5 text-white shadow-lg">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/80">
                AI Investigation
              </span>
              <Link
                to="/diagnosis"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
                title="Open AI Diagnosis"
              >
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-white/90">
              {latestDiagnoses[0]?.explanation_summary ||
                "Run Random Forest & SHAP attribution on any incident to identify its root cause."}
            </p>
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#101116]">
                <span>Top Root Cause</span>
                <span className="text-[#5865F2]">{topRootCause?.name ?? "None yet"}</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-white/90 px-3 py-2 text-xs font-semibold text-[#101116]">
                <span>Active Anomalies</span>
                <span className="font-mono">{activeAnomalies.length}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Center Column: Service Topology + Incident Volume Spline */}
        <div className="space-y-5 lg:col-span-6">
          <Card>
            <CardHeader
              title="Service & Anomaly Topology"
              description="Live infrastructure map from reported service incidents & Isolation Forest signals"
            />
            <CardBody>
              <ServiceTopologyGraph
                services={summary?.service_breakdown ?? []}
                topRootCause={topRootCause?.name ?? null}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Incident Volume Trend"
              description="Total incidents vs critical events over selected timeframe"
              action={
                <div className="inline-flex rounded-lg border border-[#262A38] bg-[#151720] p-0.5 text-[11px]">
                  {(
                    [
                      ["24h", "24h"],
                      ["7d", "7d"],
                      ["30d", "30d"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTrendRange(key)}
                      className={cn(
                        "rounded-md px-2.5 py-1 font-medium transition-colors",
                        trendRange === key
                          ? "bg-[#5865F2] text-white"
                          : "text-[#969BAA] hover:text-[#F5F6FA]",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              }
            />
            <CardBody className="h-60">
              {volumeTrendData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={volumeTrendData}>
                    <defs>
                      <linearGradient id="dashTotalGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#5865F2" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#5865F2" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="dashCritGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#EC5A9D" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#EC5A9D" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262A38" vertical={false} />
                    <XAxis
                      dataKey={volumeTrendData[0] && "label" in volumeTrendData[0] ? "label" : "date"}
                      stroke="#969BAA"
                      fontSize={11}
                    />
                    <YAxis stroke="#969BAA" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#151720",
                        borderColor: "#262A38",
                        borderRadius: "10px",
                        fontSize: "12px",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="total"
                      stroke="#5865F2"
                      strokeWidth={2.2}
                      fill="url(#dashTotalGrad)"
                      name="Total"
                    />
                    <Area
                      type="monotone"
                      dataKey="critical"
                      stroke="#EC5A9D"
                      strokeWidth={2.2}
                      fill="url(#dashCritGrad)"
                      name="Critical"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <EmptyStatePanel text="No incident telemetry in this time window yet." />
              )}
            </CardBody>
          </Card>
        </div>

        {/* Right Column: Live Timeline Feed + Quick AI Actions */}
        <div className="space-y-5 lg:col-span-3">
          <Card>
            <CardHeader
              title="Live Event Timeline"
              description="Recent ML runs & incident transitions"
              action={<Sparkles className="h-4 w-4 text-[#27D7C5]" />}
            />
            <CardBody>
              {auditLogs.length === 0 ? (
                <EmptyStatePanel text="No events recorded yet." />
              ) : (
                <div className="space-y-3 border-l border-[#262A38] pl-3.5">
                  {auditLogs.slice(0, 5).map((log) => (
                    <div key={log.id} className="relative flex items-start justify-between gap-2 text-xs">
                      <span className="absolute -left-[19px] top-1 h-2 w-2 rounded-full bg-[#27D7C5]" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#F5F6FA]">
                          {log.entity_type} · {log.action}
                        </p>
                        <p className="text-[10px] text-[#969BAA]">
                          {formatDateTime(log.created_at)}
                        </p>
                      </div>
                      <Badge className="shrink-0 border-[#262A38] bg-[#202431] text-[#27D7C5]">
                        {log.action.split("_")[0]}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>

          {/* Image 2 Inspired Quick AI Actions */}
          <Card>
            <CardHeader
              title={`Hi, ${firstName}`}
              description="Jump directly into ML workflows"
            />
            <CardBody className="grid grid-cols-2 gap-2.5">
              <Link
                to="/diagnosis"
                className="flex flex-col gap-1.5 rounded-lg border border-[#262A38] bg-[#202431]/70 p-3 text-xs hover:border-[#5865F2]/50"
              >
                <BrainCircuit className="h-4 w-4 text-[#5865F2]" />
                <span className="font-medium text-[#F5F6FA]">AI Diagnosis</span>
              </Link>
              <Link
                to="/anomalies"
                className="flex flex-col gap-1.5 rounded-lg border border-[#262A38] bg-[#202431]/70 p-3 text-xs hover:border-[#27D7C5]/50"
              >
                <Activity className="h-4 w-4 text-[#27D7C5]" />
                <span className="font-medium text-[#F5F6FA]">Scan Anomalies</span>
              </Link>
              <Link
                to="/explainability"
                className="flex flex-col gap-1.5 rounded-lg border border-[#262A38] bg-[#202431]/70 p-3 text-xs hover:border-[#9B78F5]/50"
              >
                <Sparkles className="h-4 w-4 text-[#9B78F5]" />
                <span className="font-medium text-[#F5F6FA]">SHAP Explain</span>
              </Link>
              <Link
                to="/logs"
                className="flex flex-col gap-1.5 rounded-lg border border-[#262A38] bg-[#202431]/70 p-3 text-xs hover:border-[#EC5A9D]/50"
              >
                <FileSearch className="h-4 w-4 text-[#EC5A9D]" />
                <span className="font-medium text-[#F5F6FA]">Log & CSV</span>
              </Link>
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Bottom Row: Root Cause Donut + Status Bubbles + System Health Overview */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Root Cause Distribution Donut */}
        <Card>
          <CardHeader
            title="Root Cause Distribution"
            description="Predicted failure classes from Random Forest"
          />
          <CardBody className="flex h-64 flex-col justify-between">
            {rootCauseData.length > 0 ? (
              <>
                <div className="h-40">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={rootCauseData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={44}
                        outerRadius={66}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {rootCauseData.map((entry, idx) => (
                          <Cell
                            key={entry.name}
                            fill={
                              entry.name === "Undiagnosed"
                                ? "#32374B"
                                : DONUT_COLORS[idx % DONUT_COLORS.length]
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#151720",
                          borderColor: "#262A38",
                          borderRadius: "10px",
                          fontSize: "12px",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                  {rootCauseData.slice(0, 6).map((item, idx) => (
                    <div key={item.name} className="flex items-center justify-between gap-1.5">
                      <span className="flex items-center gap-1.5 truncate text-[#969BAA]">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              item.name === "Undiagnosed"
                                ? "#32374B"
                                : DONUT_COLORS[idx % DONUT_COLORS.length],
                          }}
                        />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="font-mono font-medium text-[#F5F6FA]">{item.value}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <EmptyStatePanel text="Run ML diagnosis on incidents to populate root cause distribution." />
            )}
          </CardBody>
        </Card>

        {/* Image 2 Inspired Proportional Status Bubbles + Severity Bars */}
        <Card>
          <CardHeader
            title="Incident Status & Severity"
            description="Proportional breakdown across open, active, and resolved"
          />
          <CardBody className="space-y-3">
            <StatusBubbles
              openCount={statusBreakdown.openCount}
              activeInvestigating={statusBreakdown.activeInvestigating}
              resolvedCount={statusBreakdown.resolvedCount}
            />
            {severityList.some((s) => s.value > 0) && (
              <div className="grid grid-cols-4 gap-2 border-t border-[#262A38] pt-3 text-center text-[11px]">
                {severityList.map((sev) => (
                  <div key={sev.key} className="rounded-lg bg-[#202431]/70 p-1.5">
                    <p className="text-[#969BAA]">{sev.name}</p>
                    <p className="font-mono font-semibold text-[#F5F6FA]">{sev.value}</p>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>

        {/* System Health Overview */}
        <Card>
          <CardHeader
            title="System Health Monitor"
            description="Average telemetry across stored incidents"
          />
          <CardBody className="space-y-3.5">
            {systemHealth.hasData ? (
              <>
                <HealthMeter
                  icon={<Cpu className="h-3.5 w-3.5 text-[#5865F2]" />}
                  label="CPU Usage"
                  value={`${systemHealth.cpu}%`}
                  pct={systemHealth.cpu}
                  barClass="bg-[#5865F2]"
                />
                <HealthMeter
                  icon={<Activity className="h-3.5 w-3.5 text-[#9B78F5]" />}
                  label="Memory Usage"
                  value={`${systemHealth.memory}%`}
                  pct={systemHealth.memory}
                  barClass="bg-[#9B78F5]"
                />
                <HealthMeter
                  icon={<HardDrive className="h-3.5 w-3.5 text-[#27D7C5]" />}
                  label="Disk Utilization"
                  value={`${systemHealth.disk}%`}
                  pct={systemHealth.disk}
                  barClass="bg-[#27D7C5]"
                />
                <HealthMeter
                  icon={<Network className="h-3.5 w-3.5 text-[#5865F2]" />}
                  label="Network Latency"
                  value={`${systemHealth.latency} ms`}
                  pct={Math.min(100, (systemHealth.latency / 1000) * 100)}
                  barClass="bg-[#5865F2]"
                />
                <HealthMeter
                  icon={<AlertTriangle className="h-3.5 w-3.5 text-[#EC5A9D]" />}
                  label="Error Rate"
                  value={`${systemHealth.errorRate}%`}
                  pct={Math.min(100, systemHealth.errorRate * 2)}
                  barClass="bg-[#EC5A9D]"
                />
              </>
            ) : (
              <EmptyStatePanel text="Create or import an incident to monitor CPU, memory, disk, latency, and error rates." />
            )}
          </CardBody>
        </Card>
      </div>

      {/* Recent Incidents Radar Table */}
      <Card>
        <CardHeader
          title="Recent Incidents Radar"
          description="Latest persisted incidents with ML root cause predictions"
          action={
            <Link
              to="/incidents"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#27D7C5] hover:underline"
            >
              View all incidents <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#262A38] bg-[#151720] text-[#969BAA]">
              <tr>
                <th className="px-4 py-3 font-medium">Incident ID</th>
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Severity</th>
                <th className="px-4 py-3 font-medium">Predicted Root Cause</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262A38]/80">
              {recentIncidents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#969BAA]">
                    No incidents recorded yet. Create an incident or upload a CSV dataset to begin.
                  </td>
                </tr>
              ) : (
                recentIncidents.map((inc) => (
                  <tr key={inc.id} className="transition-colors hover:bg-[#202431]/60">
                    <td className="px-4 py-3 font-mono text-[11px] text-[#969BAA]">
                      #{inc.id.slice(-6)}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#F5F6FA]">
                      <Link to={`/incidents/${inc.id}`} className="hover:text-[#27D7C5]">
                        {inc.title}
                      </Link>
                      <span className="ml-2 font-mono text-[11px] text-[#969BAA]">
                        {inc.service_name}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={severityStyle(inc.severity)}>{inc.severity}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      {inc.predicted_root_cause ? (
                        <span
                          className="inline-flex items-center gap-1.5 font-medium"
                          style={{ color: rootCauseAccent(inc.predicted_root_cause) }}
                        >
                          <BrainCircuit className="h-3.5 w-3.5" />
                          {inc.predicted_root_cause}
                        </span>
                      ) : (
                        <span className="text-[#969BAA]">Pending diagnosis</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={statusStyle(inc.status)}>{inc.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-[#969BAA]">{formatDateTime(inc.created_at)}</td>
                    <td className="px-4 py-3 text-right">
                      <Link to={`/incidents/${inc.id}`}>
                        <Button variant="ghost" size="sm">
                          Inspect
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function HealthMeter({
  icon,
  label,
  value,
  pct,
  barClass,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  pct: number;
  barClass: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="flex items-center gap-2 text-[#F5F6FA]">
          {icon}
          {label}
        </span>
        <span className="font-mono font-medium text-[#969BAA]">{value}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#202431]">
        <div
          className={cn("h-full rounded-full transition-all", barClass)}
          style={{ width: `${Math.max(2, Math.min(100, pct))}%` }}
        />
      </div>
    </div>
  );
}

function EmptyStatePanel({ text }: { text: string }) {
  return (
    <div className="flex h-full min-h-[120px] items-center justify-center rounded-lg border border-dashed border-[#262A38] bg-[#151720]/50 px-4 text-center text-xs text-[#969BAA]">
      {text}
    </div>
  );
}
