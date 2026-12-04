import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Badge, Card, CardBody, CardHeader, KpiCard } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/context/ToastContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import { api } from "@/lib/api";
import { formatDateTime, severityStyle } from "@/lib/utils";
import type { AnomalyEvent } from "@/types";

export default function AnomalyDetectionPage() {
  const { notify } = useToast();
  const { refreshTick } = useWorkspace();
  const [events, setEvents] = useState<AnomalyEvent[]>([]);
  const [anomalousOnly, setAnomalousOnly] = useState(false);
  const [scanning, setScanning] = useState(false);

  const [form, setForm] = useState({
    service_name: "checkout-api",
    cpu_utilization: 89,
    memory_utilization: 91,
    disk_utilization: 54,
    network_latency: 220,
    error_rate: 14.5,
    response_time: 1450,
  });

  const loadAnomalies = useCallback(async () => {
    try {
      const list = await api.listAnomalies(anomalousOnly);
      setEvents(list);
    } catch (err) {
      notify({
        type: "error",
        title: "Failed to load anomaly events",
        message: err instanceof Error ? err.message : undefined,
      });
    }
  }, [anomalousOnly, notify]);

  useEffect(() => {
    loadAnomalies();
  }, [loadAnomalies, refreshTick]);

  const handleDetect = async (e: React.FormEvent) => {
    e.preventDefault();
    setScanning(true);
    try {
      const created = await api.detectAnomaly(form);
      notify({
        type: created.is_anomalous ? "error" : "success",
        title: created.is_anomalous ? "Anomaly Detected" : "Telemetry Within Baseline",
        message: `Isolation Forest score: ${(created.anomaly_score * 100).toFixed(1)}%`,
      });
      await loadAnomalies();
    } catch (err) {
      notify({
        type: "error",
        title: "Scan failed",
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setScanning(false);
    }
  };

  const anomalousCount = events.filter((e) => e.is_anomalous).length;
  const normalCount = events.length - anomalousCount;
  const latestScore = events[0] ? `${(events[0].anomaly_score * 100).toFixed(1)}%` : "—";

  const metricChartData = useMemo(
    () =>
      [...events]
        .slice(0, 20)
        .reverse()
        .map((ev) => ({
          time: formatDateTime(ev.detected_at),
          cpu: ev.metrics_snapshot?.cpu_utilization ?? 0,
          memory: ev.metrics_snapshot?.memory_utilization ?? 0,
          network: ev.metrics_snapshot?.network_latency ?? 0,
        })),
    [events],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#F5F6FA]">
          Anomaly Detection (Isolation Forest)
        </h1>
        <p className="mt-0.5 text-xs text-[#969BAA]">
          Monitor multi-metric telemetry drift across CPU, memory, disk, network, error rate, and response time
        </p>
      </div>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Latest Anomaly Score"
          value={latestScore}
          hint="Most recent Isolation Forest scan"
          icon={<Activity className="h-4 w-4" />}
          accentClass="border-[#27D7C5]/30 bg-[#27D7C5]/12 text-[#27D7C5]"
        />
        <KpiCard
          label="Anomalous Events"
          value={anomalousCount}
          hint="Outside baseline thresholds"
          icon={<AlertTriangle className="h-4 w-4" />}
          accentClass="border-[#EC5A9D]/30 bg-[#EC5A9D]/12 text-[#EC5A9D]"
        />
        <KpiCard
          label="Normal Baseline Scans"
          value={normalCount}
          hint="Within healthy profile"
          icon={<CheckCircle2 className="h-4 w-4" />}
          accentClass="border-[#5865F2]/30 bg-[#5865F2]/12 text-[#5865F2]"
        />
      </div>

      {/* Live Scan Form */}
      <Card>
        <CardHeader title="Run Live Isolation Forest Telemetry Scan" />
        <CardBody>
          <form onSubmit={handleDetect} className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] text-[#969BAA]">Service Name</label>
              <input
                className="input-field font-mono"
                value={form.service_name}
                onChange={(e) => setForm((p) => ({ ...p, service_name: e.target.value }))}
                required
              />
            </div>
            {(
              [
                ["cpu_utilization", "CPU (%)"],
                ["memory_utilization", "Memory (%)"],
                ["disk_utilization", "Disk (%)"],
                ["network_latency", "Network (ms)"],
                ["error_rate", "Error Rate (%)"],
                ["response_time", "Response (ms)"],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className="mb-1 block text-[11px] text-[#969BAA]">{label}</label>
                <input
                  type="number"
                  step="any"
                  className="input-field font-mono"
                  value={form[key]}
                  onChange={(e) => setForm((p) => ({ ...p, [key]: Number(e.target.value) }))}
                />
              </div>
            ))}
            <div className="flex items-end">
              <Button type="submit" variant="cyan" className="w-full" loading={scanning}>
                <Activity className="h-4 w-4" />
                Scan Telemetry
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      {/* CPU, Memory & Network Metric Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="CPU & Memory Telemetry"
            description="Observed CPU (%) and Memory (%) across anomaly scan history"
          />
          <CardBody className="h-64">
            {metricChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={metricChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262A38" vertical={false} />
                  <XAxis dataKey="time" stroke="#969BAA" fontSize={10} />
                  <YAxis domain={[0, 100]} stroke="#969BAA" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#151720",
                      borderColor: "#262A38",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Line type="monotone" dataKey="cpu" stroke="#5865F2" strokeWidth={2} name="CPU %" />
                  <Line type="monotone" dataKey="memory" stroke="#9B78F5" strokeWidth={2} name="Memory %" />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-[#262A38] text-xs text-[#969BAA]">
                Run an anomaly scan to chart CPU and memory telemetry.
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Network Latency Telemetry"
            description="Observed network RTT (ms) across anomaly scan history"
          />
          <CardBody className="h-64">
            {metricChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={metricChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262A38" vertical={false} />
                  <XAxis dataKey="time" stroke="#969BAA" fontSize={10} />
                  <YAxis stroke="#969BAA" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#151720",
                      borderColor: "#262A38",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="network"
                    stroke="#27D7C5"
                    strokeWidth={2}
                    name="Network (ms)"
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-[#262A38] text-xs text-[#969BAA]">
                Run an anomaly scan to chart network latency.
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Anomaly History Table */}
      <Card>
        <CardHeader
          title="Anomaly History"
          action={
            <label className="flex items-center gap-2 text-xs text-[#F5F6FA]">
              <input
                type="checkbox"
                checked={anomalousOnly}
                onChange={(e) => setAnomalousOnly(e.target.checked)}
                className="rounded border-[#2A2F40] bg-[#151720] text-[#5865F2]"
              />
              Anomalous only
            </label>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#262A38] bg-[#151720] text-[#969BAA]">
              <tr>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Service</th>
                <th className="px-4 py-3 font-medium">Anomaly Score</th>
                <th className="px-4 py-3 font-medium">Severity</th>
                <th className="px-4 py-3 font-medium">Affected Metrics</th>
                <th className="px-4 py-3 font-medium">Detected At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262A38]/80">
              {events.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#969BAA]">
                    No anomaly scan events recorded yet.
                  </td>
                </tr>
              ) : (
                events.map((ev) => (
                  <tr key={ev.id} className="transition-colors hover:bg-[#202431]/60">
                    <td className="px-4 py-3">
                      {ev.is_anomalous ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#EC5A9D]">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Anomalous
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#27D7C5]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Normal
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#F5F6FA]">{ev.service_name}</td>
                    <td className="px-4 py-3 font-mono text-[#27D7C5]">
                      {(ev.anomaly_score * 100).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={severityStyle(ev.severity)}>{ev.severity}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {ev.affected_metrics.length === 0 ? (
                          <span className="text-[#969BAA]">None</span>
                        ) : (
                          ev.affected_metrics.map((m) => (
                            <Badge
                              key={m.metric}
                              className="border-[#9B78F5]/30 bg-[#9B78F5]/10 text-[#B79DFF]"
                            >
                              {m.metric}: {m.observed} (z={m.z_score})
                            </Badge>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#969BAA]">{formatDateTime(ev.detected_at)}</td>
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
