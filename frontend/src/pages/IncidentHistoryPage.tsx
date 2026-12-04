import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { Badge, Card } from "@/components/ui/Card";
import { useWorkspace } from "@/context/WorkspaceContext";
import { api } from "@/lib/api";
import { cn, formatDateTime, severityStyle, statusStyle } from "@/lib/utils";
import type { AuditLogItem, DiagnosisResult, Incident, InvestigationNote } from "@/types";

export default function IncidentHistoryPage() {
  const { refreshTick } = useWorkspace();
  const [tab, setTab] = useState<"diagnoses" | "incidents" | "notes" | "audit">("diagnoses");
  const [search, setSearch] = useState("");
  const [causeFilter, setCauseFilter] = useState("all");
  const [data, setData] = useState<{
    incidents: Incident[];
    diagnoses: DiagnosisResult[];
    notes: InvestigationNote[];
    audit_logs: AuditLogItem[];
  } | null>(null);

  useEffect(() => {
    api.getHistory(50).then(setData).catch(() => {});
  }, [refreshTick]);

  const query = search.trim().toLowerCase();

  const filteredDiagnoses = useMemo(
    () =>
      (data?.diagnoses ?? []).filter((d) => {
        const matchesCause = causeFilter === "all" || d.predicted_root_cause === causeFilter;
        const matchesSearch =
          !query ||
          d.predicted_root_cause.toLowerCase().includes(query) ||
          d.explanation_summary.toLowerCase().includes(query);
        return matchesCause && matchesSearch;
      }),
    [data, causeFilter, query],
  );

  const filteredIncidents = useMemo(
    () =>
      (data?.incidents ?? []).filter((i) => {
        const matchesCause =
          causeFilter === "all" || i.predicted_root_cause === causeFilter;
        const matchesSearch =
          !query ||
          i.title.toLowerCase().includes(query) ||
          i.service_name.toLowerCase().includes(query);
        return matchesCause && matchesSearch;
      }),
    [data, causeFilter, query],
  );

  const filteredNotes = useMemo(
    () =>
      (data?.notes ?? []).filter(
        (n) =>
          !query ||
          n.note.toLowerCase().includes(query) ||
          (n.author_name ?? "").toLowerCase().includes(query),
      ),
    [data, query],
  );

  const filteredAudits = useMemo(
    () =>
      (data?.audit_logs ?? []).filter(
        (a) =>
          !query ||
          a.action.toLowerCase().includes(query) ||
          a.entity_type.toLowerCase().includes(query),
      ),
    [data, query],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#F5F6FA]">
            Incident History & Audit Trail
          </h1>
          <p className="mt-0.5 text-xs text-[#969BAA]">
            Browse historical incidents, ML diagnoses, investigation notes, and audit logs
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-[#262A38] bg-[#1A1D27] p-1 text-xs">
          {(
            [
              ["diagnoses", "Diagnoses"],
              ["incidents", "Incidents"],
              ["notes", "Notes"],
              ["audit", "Audit Log"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                "rounded-md px-3 py-1.5 font-medium transition-colors",
                tab === key ? "bg-[#5865F2] text-white" : "text-[#969BAA] hover:text-[#F5F6FA]",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Search & Filter */}
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#969BAA]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search history by title, service, explanation, or action..."
              className="input-field pl-9"
            />
          </div>
          <select
            aria-label="Filter by root cause"
            value={causeFilter}
            onChange={(e) => setCauseFilter(e.target.value)}
            className="input-field"
          >
            <option value="all">All Root Causes</option>
            <option value="Memory Leak">Memory Leak</option>
            <option value="CPU Overload">CPU Overload</option>
            <option value="Database Failure">Database Failure</option>
            <option value="Network Latency">Network Latency</option>
            <option value="Disk I/O Bottleneck">Disk I/O Bottleneck</option>
            <option value="Application Error">Application Error</option>
          </select>
        </div>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          {tab === "diagnoses" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#262A38] bg-[#151720] text-[#969BAA]">
                <tr>
                  <th className="px-4 py-3 font-medium">Root Cause</th>
                  <th className="px-4 py-3 font-medium">Confidence</th>
                  <th className="px-4 py-3 font-medium">Explanation</th>
                  <th className="px-4 py-3 font-medium">Model</th>
                  <th className="px-4 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262A38]/80">
                {filteredDiagnoses.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#969BAA]">
                      No matching diagnosis records.
                    </td>
                  </tr>
                ) : (
                  filteredDiagnoses.map((d, idx) => (
                    <tr key={d.id ?? idx} className="hover:bg-[#202431]/60">
                      <td className="px-4 py-3 font-medium text-[#27D7C5]">
                        {d.incident_id ? (
                          <Link to={`/incidents/${d.incident_id}`} className="hover:underline">
                            {d.predicted_root_cause}
                          </Link>
                        ) : (
                          d.predicted_root_cause
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono">{(d.confidence * 100).toFixed(1)}%</td>
                      <td className="max-w-md truncate px-4 py-3 text-[#F5F6FA]/90">
                        {d.explanation_summary}
                      </td>
                      <td className="px-4 py-3 font-mono text-[#969BAA]">{d.model_version}</td>
                      <td className="px-4 py-3 text-[#969BAA]">{formatDateTime(d.created_at)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "incidents" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#262A38] bg-[#151720] text-[#969BAA]">
                <tr>
                  <th className="px-4 py-3 font-medium">Incident</th>
                  <th className="px-4 py-3 font-medium">Service</th>
                  <th className="px-4 py-3 font-medium">Severity</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Root Cause</th>
                  <th className="px-4 py-3 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262A38]/80">
                {filteredIncidents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#969BAA]">
                      No matching incident records.
                    </td>
                  </tr>
                ) : (
                  filteredIncidents.map((i) => (
                    <tr key={i.id} className="hover:bg-[#202431]/60">
                      <td className="px-4 py-3 text-[#F5F6FA]">
                        <Link to={`/incidents/${i.id}`} className="font-medium hover:text-[#27D7C5]">
                          {i.title}
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-mono text-[#969BAA]">{i.service_name}</td>
                      <td className="px-4 py-3">
                        <Badge className={severityStyle(i.severity)}>{i.severity}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge className={statusStyle(i.status)}>{i.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-[#27D7C5]">
                        {i.predicted_root_cause || "Undiagnosed"}
                      </td>
                      <td className="px-4 py-3 text-[#969BAA]">{formatDateTime(i.updated_at)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "notes" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#262A38] bg-[#151720] text-[#969BAA]">
                <tr>
                  <th className="px-4 py-3 font-medium">Author</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Note</th>
                  <th className="px-4 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262A38]/80">
                {filteredNotes.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[#969BAA]">
                      No matching investigation notes.
                    </td>
                  </tr>
                ) : (
                  filteredNotes.map((n) => (
                    <tr key={n.id} className="hover:bg-[#202431]/60">
                      <td className="px-4 py-3 text-[#F5F6FA]">{n.author_name || "Operator"}</td>
                      <td className="px-4 py-3">
                        <Badge className="border-[#2A2F40] bg-[#202431] text-[#969BAA]">
                          {n.note_type}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-[#F5F6FA]/90">
                        <Link to={`/incidents/${n.incident_id}`} className="hover:text-[#27D7C5]">
                          {n.note}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-[#969BAA]">{formatDateTime(n.created_at)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "audit" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#262A38] bg-[#151720] text-[#969BAA]">
                <tr>
                  <th className="px-4 py-3 font-medium">Entity</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Details</th>
                  <th className="px-4 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262A38]/80">
                {filteredAudits.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[#969BAA]">
                      No audit records found.
                    </td>
                  </tr>
                ) : (
                  filteredAudits.map((log) => (
                    <tr key={log.id} className="hover:bg-[#202431]/60">
                      <td className="px-4 py-3 font-mono text-[#F5F6FA]">{log.entity_type}</td>
                      <td className="px-4 py-3 text-[#27D7C5]">{log.action}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#969BAA]">
                        {JSON.stringify(log.details)}
                      </td>
                      <td className="px-4 py-3 text-[#969BAA]">{formatDateTime(log.created_at)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
}
