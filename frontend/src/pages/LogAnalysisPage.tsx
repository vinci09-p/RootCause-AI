import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Search,
  Upload,
  UploadCloud,
} from "lucide-react";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/context/ToastContext";
import { api } from "@/lib/api";
import { cn, formatBytes, formatDateTime, severityStyle } from "@/lib/utils";
import type { CSVUploadResponse, LogUpload } from "@/types";

export default function LogAnalysisPage() {
  const { notify } = useToast();
  const [tab, setTab] = useState<"logs" | "csv">("logs");

  // Drag-and-drop & Logs state
  const [dragActive, setDragActive] = useState(false);
  const [logFile, setLogFile] = useState<File | null>(null);
  const [uploadingLog, setUploadingLog] = useState(false);
  const [logUploads, setLogUploads] = useState<LogUpload[]>([]);
  const [selectedLog, setSelectedLog] = useState<LogUpload | null>(null);
  const [logSearch, setLogSearch] = useState("");
  const [entrySearch, setEntrySearch] = useState("");
  const logInputRef = useRef<HTMLInputElement | null>(null);

  // CSV batch state
  const [csvDragActive, setCsvDragActive] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [uploadingCsv, setUploadingCsv] = useState(false);
  const [csvResult, setCsvResult] = useState<CSVUploadResponse | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const loadLogs = useCallback(async () => {
    try {
      const list = await api.listLogUploads(logSearch.trim() || undefined);
      setLogUploads(list);
      if (list.length > 0 && !selectedLog) {
        setSelectedLog(list[0]);
      }
    } catch {
      // ignore initial empty fetch
    }
  }, [logSearch, selectedLog]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleUploadLog = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!logFile) return;
    setUploadingLog(true);
    try {
      const created = await api.uploadLogFile(logFile);
      setSelectedLog(created);
      setLogFile(null);
      notify({
        type: "success",
        title: "Log parsed successfully",
        message: created.summary ?? undefined,
      });
      await loadLogs();
    } catch (err) {
      notify({
        type: "error",
        title: "Log upload failed",
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setUploadingLog(false);
    }
  };

  const handleUploadCsv = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!csvFile) return;
    setUploadingCsv(true);
    try {
      const res = await api.uploadCsvDataset(csvFile);
      setCsvResult(res);
      setCsvFile(null);
      notify({
        type: "success",
        title: `Processed ${res.rows_processed} CSV rows`,
        message: `${res.anomalous_count} anomalies detected and persisted.`,
      });
    } catch (err) {
      notify({
        type: "error",
        title: "CSV processing failed",
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setUploadingCsv(false);
    }
  };

  const downloadBatchResultsCsv = () => {
    if (!csvResult) return;
    const headers = [
      "row_number",
      "incident_id",
      "title",
      "service_name",
      "severity",
      "predicted_root_cause",
      "confidence",
      "is_anomalous",
      "anomaly_score",
      "top_recommendation",
    ];
    const rows = csvResult.results.map((r) =>
      headers
        .map((h) => `"${String(r[h as keyof typeof r] ?? "").replace(/"/g, '""')}"`)
        .join(","),
    );
    const blob = new Blob([[headers.join(","), ...rows].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `diagnosed_${csvResult.filename}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredEntries = (selectedLog?.parsed_entries ?? []).filter((entry) => {
    if (!entrySearch.trim()) return true;
    const q = entrySearch.toLowerCase();
    return (
      entry.message.toLowerCase().includes(q) ||
      entry.level.toLowerCase().includes(q) ||
      entry.categories.some((c) => c.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#F5F6FA]">
            Log & CSV Batch Analysis
          </h1>
          <p className="mt-0.5 text-xs text-[#969BAA]">
            Drag-and-drop .log, .txt, or .csv telemetry to extract failure patterns or run batch ML diagnosis
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-[#262A38] bg-[#1A1D27] p-1">
          <button
            type="button"
            onClick={() => setTab("logs")}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              tab === "logs" ? "bg-[#5865F2] text-white" : "text-[#969BAA] hover:text-[#F5F6FA]",
            )}
          >
            Log Analysis
          </button>
          <button
            type="button"
            onClick={() => setTab("csv")}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              tab === "csv" ? "bg-[#5865F2] text-white" : "text-[#969BAA] hover:text-[#F5F6FA]",
            )}
          >
            CSV Batch ML
          </button>
        </div>
      </div>

      {tab === "logs" ? (
        <div className="space-y-5">
          {/* Drag and Drop Zone */}
          <Card>
            <CardHeader
              title="Upload Server or Application Logs"
              description="Supports .log, .txt, and .csv up to 5 MB"
            />
            <CardBody>
              <form onSubmit={handleUploadLog} className="space-y-4">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) setLogFile(file);
                  }}
                  onClick={() => logInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") logInputRef.current?.click();
                  }}
                  className={cn(
                    "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors",
                    dragActive
                      ? "border-[#27D7C5] bg-[#27D7C5]/8"
                      : "border-[#2A2F40] bg-[#151720]/70 hover:border-[#5865F2]/60",
                  )}
                >
                  <UploadCloud className="h-8 w-8 text-[#5865F2]" />
                  <p className="mt-2.5 text-sm font-medium text-[#F5F6FA]">
                    {logFile ? logFile.name : "Drag and drop a log file here, or click to browse"}
                  </p>
                  <p className="mt-1 text-xs text-[#969BAA]">
                    {logFile
                      ? `${formatBytes(logFile.size)} · Ready for parsing`
                      : "Extracts errors, warnings, exceptions, timeouts, DB deadlocks, and OOMs"}
                  </p>
                  <input
                    ref={logInputRef}
                    type="file"
                    accept=".log,.txt,.csv"
                    className="hidden"
                    onChange={(e) => setLogFile(e.target.files?.[0] ?? null)}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#969BAA]">
                    {uploadingLog ? "Processing log file..." : logFile ? "Selected file ready" : "Select a file to analyze"}
                  </span>
                  <Button type="submit" variant="cyan" disabled={!logFile} loading={uploadingLog}>
                    <Upload className="h-4 w-4" />
                    Analyze Log File
                  </Button>
                </div>
              </form>
            </CardBody>
          </Card>

          <div className="grid gap-5 lg:grid-cols-3">
            <Card>
              <CardHeader title="Uploaded Logs" />
              <CardBody className="space-y-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#969BAA]" />
                  <input
                    className="input-field pl-8"
                    placeholder="Filter uploads..."
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  {logUploads.length === 0 ? (
                    <p className="text-xs text-[#969BAA]">No log files uploaded yet.</p>
                  ) : (
                    logUploads.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedLog(item)}
                        className={cn(
                          "w-full rounded-lg border p-3 text-left text-xs transition-colors",
                          selectedLog?.id === item.id
                            ? "border-[#5865F2]/50 bg-[#5865F2]/12"
                            : "border-[#262A38] bg-[#151720] hover:border-[#363C50]",
                        )}
                      >
                        <div className="flex items-center justify-between font-medium text-[#F5F6FA]">
                          <span className="flex items-center gap-1.5 truncate">
                            <FileText className="h-3.5 w-3.5 text-[#27D7C5]" />
                            {item.filename}
                          </span>
                          <span className="text-[10px] text-[#969BAA]">
                            {formatBytes(item.file_size_bytes)}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#969BAA]">
                          {item.error_count} errors · {item.warning_count} warnings ·{" "}
                          {formatDateTime(item.created_at)}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </CardBody>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader
                title={selectedLog ? selectedLog.filename : "Parsed Log Inspector"}
                description={
                  selectedLog?.summary || "Select an uploaded log file to inspect extracted events"
                }
                action={
                  selectedLog && (
                    <Badge className="border-[#27D7C5]/30 bg-[#27D7C5]/12 text-[#27D7C5]">
                      <CheckCircle2 className="mr-1 h-3 w-3" />
                      Parsed
                    </Badge>
                  )
                }
              />
              <CardBody className="space-y-4">
                {selectedLog ? (
                  <>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-7">
                      {[
                        ["Errors", selectedLog.error_count],
                        ["Warnings", selectedLog.warning_count],
                        ["Exceptions", selectedLog.exception_count],
                        ["Timeouts", selectedLog.timeout_count],
                        ["DB Fail", selectedLog.db_failure_count],
                        ["Conn Err", selectedLog.connection_error_count],
                        ["OOM", selectedLog.oom_count],
                      ].map(([label, val]) => (
                        <div
                          key={String(label)}
                          className="rounded-lg border border-[#262A38] bg-[#202431]/70 p-2 text-center"
                        >
                          <p className="text-[10px] text-[#969BAA]">{label}</p>
                          <p className="font-mono text-sm font-semibold text-[#F5F6FA]">{val}</p>
                        </div>
                      ))}
                    </div>

                    <input
                      className="input-field"
                      placeholder="Search extracted log lines (e.g. deadlock, OOM, 504)..."
                      value={entrySearch}
                      onChange={(e) => setEntrySearch(e.target.value)}
                    />

                    <div className="max-h-80 space-y-1.5 overflow-y-auto rounded-lg border border-[#262A38] bg-[#101116] p-3 font-mono text-[11px]">
                      {filteredEntries.length === 0 ? (
                        <p className="text-[#969BAA]">No matching log lines.</p>
                      ) : (
                        filteredEntries.map((entry) => (
                          <div
                            key={`${entry.line_number}-${entry.message.slice(0, 12)}`}
                            className="border-b border-[#262A38]/60 pb-1.5"
                          >
                            <span className="mr-2 text-[#969BAA]">L{entry.line_number}</span>
                            <span
                              className={
                                entry.level === "ERROR"
                                  ? "mr-2 text-[#EC5A9D]"
                                  : entry.level === "WARN"
                                    ? "mr-2 text-[#9B78F5]"
                                    : "mr-2 text-[#27D7C5]"
                              }
                            >
                              [{entry.level}]
                            </span>
                            <span className="text-[#F5F6FA]">{entry.message}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                ) : (
                  <p className="py-10 text-center text-xs text-[#969BAA]">
                    Upload or select a log file to inspect errors, exceptions, and diagnosis summary.
                  </p>
                )}
              </CardBody>
            </Card>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <Card>
            <CardHeader
              title="Batch Incident CSV Upload"
              description="Validates metric columns, imputes missing values, runs Random Forest + Isolation Forest, and persists incidents."
              action={
                <a href={api.getSampleCsvUrl()} download="rootcause_sample_incidents.csv">
                  <Button variant="secondary" size="sm">
                    <Download className="h-3.5 w-3.5" />
                    Sample CSV
                  </Button>
                </a>
              }
            />
            <CardBody>
              <form onSubmit={handleUploadCsv} className="space-y-4">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setCsvDragActive(true);
                  }}
                  onDragLeave={() => setCsvDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setCsvDragActive(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) setCsvFile(file);
                  }}
                  onClick={() => csvInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") csvInputRef.current?.click();
                  }}
                  className={cn(
                    "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors",
                    csvDragActive
                      ? "border-[#27D7C5] bg-[#27D7C5]/8"
                      : "border-[#2A2F40] bg-[#151720]/70 hover:border-[#5865F2]/60",
                  )}
                >
                  <FileSpreadsheet className="h-8 w-8 text-[#27D7C5]" />
                  <p className="mt-2.5 text-sm font-medium text-[#F5F6FA]">
                    {csvFile ? csvFile.name : "Drag and drop a CSV dataset here, or click to browse"}
                  </p>
                  <p className="mt-1 text-xs text-[#969BAA]">
                    {csvFile
                      ? `${formatBytes(csvFile.size)} · Ready for batch ML inference`
                      : "Up to 500 rows per batch; automatically runs Random Forest & Isolation Forest"}
                  </p>
                  <input
                    ref={csvInputRef}
                    type="file"
                    accept=".csv"
                    className="hidden"
                    onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" variant="cyan" disabled={!csvFile} loading={uploadingCsv}>
                    <FileSpreadsheet className="h-4 w-4" />
                    Process CSV Dataset
                  </Button>
                </div>
              </form>
            </CardBody>
          </Card>

          {csvResult && (
            <Card>
              <CardHeader
                title={`Batch Results: ${csvResult.filename}`}
                description={`Processed ${csvResult.rows_processed} rows · ${csvResult.anomalous_count} anomalies · ${csvResult.missing_values_imputed} missing values imputed`}
                action={
                  <Button variant="secondary" size="sm" onClick={downloadBatchResultsCsv}>
                    <Download className="h-3.5 w-3.5" />
                    Download Results CSV
                  </Button>
                }
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#262A38] bg-[#151720] text-[#969BAA]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Row</th>
                      <th className="px-4 py-3 font-medium">Title</th>
                      <th className="px-4 py-3 font-medium">Service</th>
                      <th className="px-4 py-3 font-medium">Severity</th>
                      <th className="px-4 py-3 font-medium">Root Cause</th>
                      <th className="px-4 py-3 font-medium">Confidence</th>
                      <th className="px-4 py-3 font-medium">Anomaly</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262A38]/80">
                    {csvResult.results.map((r) => (
                      <tr key={r.incident_id} className="hover:bg-[#202431]/60">
                        <td className="px-4 py-3 font-mono text-[#969BAA]">#{r.row_number}</td>
                        <td className="px-4 py-3 text-[#F5F6FA]">{r.title}</td>
                        <td className="px-4 py-3 font-mono text-[#969BAA]">{r.service_name}</td>
                        <td className="px-4 py-3">
                          <Badge className={severityStyle(r.severity)}>{r.severity}</Badge>
                        </td>
                        <td className="px-4 py-3 text-[#27D7C5]">{r.predicted_root_cause}</td>
                        <td className="px-4 py-3 font-mono">{(r.confidence * 100).toFixed(1)}%</td>
                        <td className="px-4 py-3 font-mono">
                          {r.is_anomalous
                            ? `Anomalous (${(r.anomaly_score * 100).toFixed(0)}%)`
                            : "Normal"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
