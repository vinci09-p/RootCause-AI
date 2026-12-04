import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Badge, Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/context/ToastContext";
import { filterByDateRange, useWorkspace, type DateRangeOption } from "@/context/WorkspaceContext";
import { api } from "@/lib/api";
import { formatDateTime, severityStyle, statusStyle } from "@/lib/utils";
import type { Incident } from "@/types";

const ROOT_CAUSE_OPTIONS = [
  "Memory Leak",
  "CPU Overload",
  "Database Failure",
  "Network Latency",
  "Disk I/O Bottleneck",
  "Application Error",
];

export default function IncidentsPage() {
  const { notify } = useToast();
  const { globalSearch, dateRange, refreshTick } = useWorkspace();

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState(globalSearch);
  const [status, setStatus] = useState("all");
  const [severity, setSeverity] = useState("all");
  const [rootCause, setRootCause] = useState("all");
  const [localDateFilter, setLocalDateFilter] = useState<DateRangeOption>(dateRange);
  const [sortBy, setSortBy] = useState("created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchLoading, setBatchLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Incident | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setSearch(globalSearch);
    setPage(1);
  }, [globalSearch]);

  useEffect(() => {
    setLocalDateFilter(dateRange);
  }, [dateRange]);

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listIncidents({
        search: search.trim() || undefined,
        status,
        severity,
        root_cause: rootCause,
        sort_by: sortBy,
        sort_dir: sortDir,
        page,
        page_size: 10,
      });
      setIncidents(res.items);
      setTotal(res.total);
      setTotalPages(res.total_pages);
    } catch (err) {
      notify({
        type: "error",
        title: "Failed to fetch incidents",
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setLoading(false);
    }
  }, [search, status, severity, rootCause, sortBy, sortDir, page, notify]);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents, refreshTick]);

  const visibleIncidents = useMemo(
    () => filterByDateRange(incidents, (i) => i.created_at, localDateFilter),
    [incidents, localDateFilter],
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleBatchDiagnosis = async () => {
    if (selectedIds.length === 0) return;
    setBatchLoading(true);
    try {
      const res = await api.runBatchDiagnosis(selectedIds);
      notify({
        type: "success",
        title: `Diagnosed ${res.processed} incident(s)`,
        message: "Random Forest, Isolation Forest, and SHAP results persisted.",
      });
      setSelectedIds([]);
      await loadIncidents();
    } catch (err) {
      notify({
        type: "error",
        title: "Batch diagnosis failed",
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBatchLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteIncident(deleteTarget.id);
      notify({ type: "success", title: "Incident deleted" });
      setDeleteTarget(null);
      await loadIncidents();
    } catch (err) {
      notify({
        type: "error",
        title: "Delete failed",
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#F5F6FA]">
            Incident Management
          </h1>
          <p className="mt-0.5 text-xs text-[#969BAA]">
            Search, filter, sort, and diagnose production incidents ({total} total)
          </p>
        </div>

        <div className="flex items-center gap-2">
          {selectedIds.length > 0 && (
            <Button variant="cyan" size="sm" loading={batchLoading} onClick={handleBatchDiagnosis}>
              <BrainCircuit className="h-3.5 w-3.5" />
              Batch Diagnose ({selectedIds.length})
            </Button>
          )}
          <Link to="/incidents/new">
            <Button variant="primary" size="sm">
              <Plus className="h-3.5 w-3.5" />
              Create Incident
            </Button>
          </Link>
        </div>
      </div>

      {/* Filters Toolbar */}
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-6">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#969BAA]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search title, service, root cause..."
              className="input-field pl-9"
            />
          </div>

          <select
            aria-label="Filter status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="input-field"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="investigating">Investigating</option>
            <option value="mitigated">Mitigated</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>

          <select
            aria-label="Filter severity"
            value={severity}
            onChange={(e) => {
              setSeverity(e.target.value);
              setPage(1);
            }}
            className="input-field"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            aria-label="Filter root cause"
            value={rootCause}
            onChange={(e) => {
              setRootCause(e.target.value);
              setPage(1);
            }}
            className="input-field"
          >
            <option value="all">All Root Causes</option>
            {ROOT_CAUSE_OPTIONS.map((rc) => (
              <option key={rc} value={rc}>
                {rc}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              aria-label="Filter date range"
              value={localDateFilter}
              onChange={(e) => setLocalDateFilter(e.target.value as DateRangeOption)}
              className="input-field"
            >
              <option value="24h">24h</option>
              <option value="7d">7d</option>
              <option value="30d">30d</option>
              <option value="all">All dates</option>
            </select>
            <select
              aria-label="Sort field"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="input-field"
            >
              <option value="created_at">Date</option>
              <option value="severity">Severity</option>
              <option value="cpu_utilization">CPU</option>
              <option value="memory_utilization">Memory</option>
              <option value="error_rate">Error</option>
            </select>
            <Button
              variant="secondary"
              size="md"
              onClick={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
              title="Toggle sort direction"
            >
              {sortDir === "desc" ? "↓" : "↑"}
            </Button>
          </div>
        </div>
      </Card>

      {/* Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#262A38] bg-[#151720] text-[#969BAA]">
              <tr>
                <th className="w-10 px-4 py-3">
                  <span className="sr-only">Select</span>
                </th>
                <th className="px-4 py-3 font-medium">Incident</th>
                <th className="px-4 py-3 font-medium">Service</th>
                <th className="px-4 py-3 font-medium">Severity</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Telemetry (CPU / Mem / Err)</th>
                <th className="px-4 py-3 font-medium">Root Cause</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262A38]/80">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-[#969BAA]">
                    Loading incidents...
                  </td>
                </tr>
              ) : visibleIncidents.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-[#969BAA]">
                    No matching incidents found for the active filters.
                  </td>
                </tr>
              ) : (
                visibleIncidents.map((inc) => (
                  <tr key={inc.id} className="transition-colors hover:bg-[#202431]/60">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(inc.id)}
                        onChange={() => toggleSelect(inc.id)}
                        aria-label={`Select ${inc.title}`}
                        className="rounded border-[#2A2F40] bg-[#151720] text-[#5865F2]"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/incidents/${inc.id}`}
                        className="font-medium text-[#F5F6FA] hover:text-[#27D7C5]"
                      >
                        {inc.title}
                      </Link>
                      {inc.is_anomalous && (
                        <span className="ml-2 inline-flex items-center gap-1 rounded bg-[#EC5A9D]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#EC5A9D]">
                          <Activity className="h-3 w-3" />
                          Anomaly
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#969BAA]">{inc.service_name}</td>
                    <td className="px-4 py-3">
                      <Badge className={severityStyle(inc.severity)}>{inc.severity}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={statusStyle(inc.status)}>{inc.status}</Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-[#F5F6FA]">
                      {inc.cpu_utilization.toFixed(0)}% / {inc.memory_utilization.toFixed(0)}% /{" "}
                      {inc.error_rate.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3">
                      {inc.predicted_root_cause ? (
                        <span className="text-[#27D7C5]">
                          {inc.predicted_root_cause}{" "}
                          <span className="font-mono text-[10px] text-[#969BAA]">
                            ({((inc.diagnosis_confidence ?? 0) * 100).toFixed(0)}%)
                          </span>
                        </span>
                      ) : (
                        <span className="text-[#969BAA]">Not diagnosed</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#969BAA]">{formatDateTime(inc.created_at)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link to={`/incidents/${inc.id}`}>
                          <Button variant="ghost" size="sm">
                            Details
                          </Button>
                        </Link>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Delete ${inc.title}`}
                          onClick={() => setDeleteTarget(inc)}
                          className="text-[#969BAA] hover:text-[#EC5A9D]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-[#262A38] px-4 py-3 text-xs text-[#969BAA]">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Incident"
        description="This permanently removes the incident, its diagnoses, and investigation notes."
      >
        <p className="text-sm text-[#969BAA]">
          Delete <strong className="text-[#F5F6FA]">{deleteTarget?.title}</strong>?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" loading={deleting} onClick={handleDelete}>
            Delete Incident
          </Button>
        </div>
      </Modal>
    </div>
  );
}
