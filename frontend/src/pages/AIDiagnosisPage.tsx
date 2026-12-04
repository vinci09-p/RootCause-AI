import { useEffect, useState } from "react";
import { BrainCircuit } from "lucide-react";
import { DiagnosisResultPanel } from "@/components/DiagnosisResultPanel";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { useToast } from "@/context/ToastContext";
import { api } from "@/lib/api";
import type { DiagnosisResult, Incident, IncidentMetrics } from "@/types";

const DEFAULT_METRICS: IncidentMetrics = {
  cpu_utilization: 93,
  memory_utilization: 61,
  disk_utilization: 43,
  network_latency: 40,
  error_rate: 8.5,
  response_time: 870,
  service_availability: 94.2,
  database_connections: 76,
  request_rate: 840,
};

export default function AIDiagnosisPage() {
  const { notify } = useToast();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>("");
  const [metrics, setMetrics] = useState<IncidentMetrics>(DEFAULT_METRICS);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<DiagnosisResult | null>(null);

  useEffect(() => {
    api
      .listIncidents({ page_size: 50 })
      .then((res) => setIncidents(res.items))
      .catch(() => {});
  }, []);

  const selectedIncident = incidents.find((i) => i.id === selectedIncidentId);

  const handleSelectIncident = (incId: string) => {
    setSelectedIncidentId(incId);
    const found = incidents.find((i) => i.id === incId);
    if (found) {
      setMetrics({
        cpu_utilization: found.cpu_utilization,
        memory_utilization: found.memory_utilization,
        disk_utilization: found.disk_utilization,
        network_latency: found.network_latency,
        error_rate: found.error_rate,
        response_time: found.response_time,
        service_availability: found.service_availability,
        database_connections: found.database_connections,
        request_rate: found.request_rate,
      });
    }
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    try {
      const payload = selectedIncidentId
        ? { incident_id: selectedIncidentId }
        : { metrics };
      const res = await api.runDiagnosis(payload);
      setResult(res);
      notify({
        type: "success",
        title: `Predicted: ${res.predicted_root_cause}`,
        message: `Confidence ${(res.confidence * 100).toFixed(1)}%`,
      });
    } catch (err) {
      notify({
        type: "error",
        title: "Diagnosis failed",
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#F5F6FA]">
          AI Root Cause Diagnosis
        </h1>
        <p className="mt-0.5 text-xs text-[#969BAA]">
          Classify incidents across Memory Leak, CPU Overload, Database Failure, Network Latency, Disk I/O Bottleneck, and Application Error
        </p>
      </div>

      <Card>
        <CardHeader
          title="Telemetry Input"
          description="Select an existing stored incident or enter live system metrics for real-time Random Forest + SHAP inference"
        />
        <CardBody>
          <form onSubmit={handleRun} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#F5F6FA]">
                Target Stored Incident (optional)
              </label>
              <select
                aria-label="Target Stored Incident"
                value={selectedIncidentId}
                onChange={(e) => handleSelectIncident(e.target.value)}
                className="input-field"
              >
                <option value="">-- Ad-hoc Custom Telemetry --</option>
                {incidents.map((inc) => (
                  <option key={inc.id} value={inc.id}>
                    {inc.title} ({inc.service_name})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {(
                [
                  ["cpu_utilization", "CPU (%)"],
                  ["memory_utilization", "Memory (%)"],
                  ["disk_utilization", "Disk (%)"],
                  ["network_latency", "Network (ms)"],
                  ["error_rate", "Error Rate (%)"],
                  ["response_time", "Response (ms)"],
                  ["service_availability", "Availability (%)"],
                  ["database_connections", "DB Conns"],
                  ["request_rate", "Req Rate (/s)"],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label className="mb-1 block text-[11px] text-[#969BAA]">{label}</label>
                  <input
                    type="number"
                    step="any"
                    disabled={Boolean(selectedIncidentId)}
                    value={metrics[key]}
                    onChange={(e) =>
                      setMetrics((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                    }
                    className="input-field font-mono"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <Button type="submit" variant="cyan" loading={running}>
                <BrainCircuit className="h-4 w-4" />
                Run Root Cause Diagnosis
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      {result && (
        <DiagnosisResultPanel diagnosis={result} severity={selectedIncident?.severity} />
      )}
    </div>
  );
}
