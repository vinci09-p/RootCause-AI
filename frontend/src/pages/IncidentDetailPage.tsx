import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, BrainCircuit, Clock, MessageSquarePlus, Pencil, Trash2 } from "lucide-react";
import { DiagnosisResultPanel } from "@/components/DiagnosisResultPanel";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/context/ToastContext";
import { api } from "@/lib/api";
import { formatDateTime, severityStyle, statusStyle } from "@/lib/utils";
import type {
  AuditLogItem,
  DiagnosisResult,
  Incident,
  IncidentStatus,
  InvestigationNote,
} from "@/types";

export default function IncidentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [incident, setIncident] = useState<Incident | null>(null);
  const [diagnoses, setDiagnoses] = useState<DiagnosisResult[]>([]);
  const [notes, setNotes] = useState<InvestigationNote[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningDiag, setRunningDiag] = useState(false);

  const [newNote, setNewNote] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editSeverity, setEditSeverity] = useState("high");
  const [editDescription, setEditDescription] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [res, histRes] = await Promise.all([
        api.getIncidentDetail(id),
        api.getIncidentHistory(id).catch(() => null),
      ]);
      setIncident(res.incident);
      setDiagnoses(res.diagnoses);
      setNotes(res.notes);
      if (histRes) setAuditLogs(histRes.audit_logs);
      setEditTitle(res.incident.title);
      setEditSeverity(res.incident.severity);
      setEditDescription(res.incident.description ?? "");
    } catch (err) {
      notify({
        type: "error",
        title: "Failed to load incident",
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setLoading(false);
    }
  }, [id, notify]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleRunDiagnosis = async () => {
    if (!incident) return;
    setRunningDiag(true);
    try {
      const res = await api.runDiagnosis({ incident_id: incident.id });
      notify({
        type: "success",
        title: `Diagnosis complete: ${res.predicted_root_cause}`,
        message: `Confidence ${(res.confidence * 100).toFixed(1)}%`,
      });
      await loadDetail();
    } catch (err) {
      notify({
        type: "error",
        title: "Diagnosis failed",
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setRunningDiag(false);
    }
  };

  const handleStatusChange = async (nextStatus: IncidentStatus) => {
    if (!incident) return;
    try {
      const updated = await api.updateIncidentStatus(incident.id, nextStatus);
      setIncident(updated);
      notify({ type: "success", title: `Status updated to ${nextStatus}` });
      await loadDetail();
    } catch (err) {
      notify({
        type: "error",
        title: "Status update failed",
        message: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident || newNote.trim().length < 2) return;
    setSavingNote(true);
    try {
      await api.addIncidentNote(incident.id, newNote.trim());
      setNewNote("");
      notify({ type: "success", title: "Investigation note added" });
      await loadDetail();
    } catch (err) {
      notify({
        type: "error",
        title: "Could not save note",
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingNote(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident) return;
    setSavingEdit(true);
    try {
      await api.updateIncident(incident.id, {
        title: editTitle,
        severity: editSeverity,
        description: editDescription,
      });
      setEditOpen(false);
      notify({ type: "success", title: "Incident updated" });
      await loadDetail();
    } catch (err) {
      notify({
        type: "error",
        title: "Update failed",
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    if (!incident) return;
    await api.deleteIncident(incident.id);
    notify({ type: "success", title: "Incident deleted" });
    navigate("/incidents");
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-[#969BAA]">Loading incident...</div>;
  }

  if (!incident) {
    return (
      <div className="py-12 text-center">
        <p className="text-sm text-[#969BAA]">Incident not found.</p>
        <Button className="mt-4" variant="secondary" onClick={() => navigate("/incidents")}>
          Back to Incidents
        </Button>
      </div>
    );
  }

  const latestDiagnosis = diagnoses[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => navigate("/incidents")}
            className="inline-flex items-center gap-1 text-xs text-[#969BAA] hover:text-[#F5F6FA]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Incidents
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[#F5F6FA]">
              {incident.title}
            </h1>
            <Badge className={severityStyle(incident.severity)}>{incident.severity}</Badge>
            <Badge className={statusStyle(incident.status)}>{incident.status}</Badge>
          </div>
          <p className="font-mono text-xs text-[#969BAA]">
            #{incident.id.slice(-6)} · {incident.service_name} · {incident.environment} · Created{" "}
            {formatDateTime(incident.created_at)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Update incident status"
            value={incident.status}
            onChange={(e) => handleStatusChange(e.target.value as IncidentStatus)}
            className="rounded-lg border border-[#2A2F40] bg-[#202431] px-3 py-1.5 text-xs text-[#F5F6FA]"
          >
            <option value="open">Open</option>
            <option value="investigating">Investigating</option>
            <option value="mitigated">Mitigated</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>

          <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button variant="cyan" size="sm" loading={runningDiag} onClick={handleRunDiagnosis}>
            <BrainCircuit className="h-3.5 w-3.5" />
            Run ML Diagnosis
          </Button>
          <Button variant="danger" size="sm" onClick={handleDelete}>
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        </div>
      </div>

      {/* Telemetry Snapshot */}
      <Card>
        <CardHeader
          title="Incident Description & Telemetry"
          description={incident.description || "Captured system & service telemetry snapshot"}
        />
        <CardBody className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-9">
          {[
            { label: "CPU", value: `${incident.cpu_utilization.toFixed(1)}%` },
            { label: "Memory", value: `${incident.memory_utilization.toFixed(1)}%` },
            { label: "Disk", value: `${incident.disk_utilization.toFixed(1)}%` },
            { label: "Latency", value: `${incident.network_latency.toFixed(0)}ms` },
            { label: "Error Rate", value: `${incident.error_rate.toFixed(1)}%` },
            { label: "Resp Time", value: `${incident.response_time.toFixed(0)}ms` },
            { label: "Avail", value: `${incident.service_availability.toFixed(2)}%` },
            { label: "DB Conns", value: `${incident.database_connections}` },
            { label: "Req Rate", value: `${incident.request_rate.toFixed(0)}/s` },
          ].map((m) => (
            <div key={m.label} className="rounded-lg border border-[#262A38] bg-[#202431]/70 p-3">
              <p className="text-[11px] text-[#969BAA]">{m.label}</p>
              <p className="mt-1 font-mono text-sm font-semibold text-[#F5F6FA]">{m.value}</p>
            </div>
          ))}
        </CardBody>
      </Card>

      {/* Latest Diagnosis */}
      {latestDiagnosis ? (
        <DiagnosisResultPanel diagnosis={latestDiagnosis} severity={incident.severity} />
      ) : (
        <Card className="p-6 text-center">
          <p className="text-sm text-[#969BAA]">
            No ML diagnosis has been run for this incident yet.
          </p>
          <Button className="mt-3" variant="cyan" loading={runningDiag} onClick={handleRunDiagnosis}>
            <BrainCircuit className="h-4 w-4" />
            Execute Random Forest + SHAP Diagnosis
          </Button>
        </Card>
      )}

      {/* Notes & Incident Timeline */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Investigation Notes" />
          <CardBody className="space-y-4">
            <form onSubmit={handleAddNote} className="flex gap-2">
              <input
                type="text"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder="Document hypothesis or remediation steps..."
                className="input-field flex-1"
              />
              <Button type="submit" loading={savingNote}>
                <MessageSquarePlus className="h-4 w-4" />
                Add Note
              </Button>
            </form>

            <div className="space-y-2.5">
              {notes.length === 0 ? (
                <p className="text-xs text-[#969BAA]">No investigation notes yet.</p>
              ) : (
                notes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg border border-[#262A38] bg-[#151720] px-4 py-3 text-xs"
                  >
                    <div className="flex items-center justify-between text-[#969BAA]">
                      <span className="font-medium text-[#F5F6FA]">
                        {n.author_name || "Operator"}
                      </span>
                      <span>{formatDateTime(n.created_at)}</span>
                    </div>
                    <p className="mt-1.5 text-[#F5F6FA]/90">{n.note}</p>
                  </div>
                ))
              )}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Incident Timeline"
            description="Status updates, ML runs, and audit events"
            action={<Clock className="h-4 w-4 text-[#5865F2]" />}
          />
          <CardBody>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-[#969BAA]">No timeline events recorded yet.</p>
            ) : (
              <div className="space-y-3 border-l border-[#262A38] pl-4">
                {auditLogs.map((log) => (
                  <div key={log.id} className="relative text-xs">
                    <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-[#5865F2] ring-2 ring-[#1A1D27]" />
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[#F5F6FA]">
                        {log.entity_type} · {log.action}
                      </span>
                      <span className="text-[11px] text-[#969BAA]">
                        {formatDateTime(log.created_at)}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-[#969BAA]">
                      {JSON.stringify(log.details)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Incident">
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#F5F6FA]">Title</label>
            <input
              className="input-field"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#F5F6FA]">Severity</label>
            <select
              className="input-field"
              value={editSeverity}
              onChange={(e) => setEditSeverity(e.target.value)}
            >
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#F5F6FA]">Description</label>
            <textarea
              rows={3}
              className="input-field"
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingEdit}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
