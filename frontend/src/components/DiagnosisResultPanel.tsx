import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BrainCircuit,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/Card";
import { MLPipelineVisualizer } from "@/components/visuals/MLPipelineVisualizer";
import { cn, rootCauseAccent, severityStyle } from "@/lib/utils";
import type { DiagnosisResult } from "@/types";

export function DiagnosisResultPanel({
  diagnosis,
  severity,
}: {
  diagnosis: DiagnosisResult;
  severity?: string;
}) {
  const probData = Object.entries(diagnosis.class_probabilities).map(([name, prob]) => ({
    name,
    probability: Number((prob * 100).toFixed(1)),
  }));

  const shapData = diagnosis.shap_values.map((item) => ({
    name: item.label.replace(/\s*\(.*?\)/g, ""),
    shap: item.shap_value,
    value: item.value,
    direction: item.direction,
  }));

  const resolvedSeverity = severity || diagnosis.anomaly?.severity || "medium";
  const accentColor = rootCauseAccent(diagnosis.predicted_root_cause);

  return (
    <div className="space-y-5">
      {/* Prominent Diagnosis Hero Result Card */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="relative overflow-hidden p-5 lg:col-span-2">
          <div
            className="absolute left-0 top-0 h-full w-1"
            style={{ backgroundColor: accentColor }}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 pl-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#969BAA]">
              <BrainCircuit className="h-3.5 w-3.5 text-[#27D7C5]" />
              Random Forest Root Cause Diagnosis
            </span>
            <div className="flex items-center gap-2">
              <Badge className={severityStyle(resolvedSeverity)}>
                {resolvedSeverity.toUpperCase()} SEVERITY
              </Badge>
              <Badge className="border-[#5865F2]/30 bg-[#5865F2]/12 font-mono text-[#8E98FF]">
                {diagnosis.model_version}
              </Badge>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-baseline gap-4 pl-2">
            <h3 className="text-2xl font-semibold tracking-tight text-[#F5F6FA] sm:text-3xl">
              {diagnosis.predicted_root_cause}
            </h3>
            <div className="flex items-center gap-2">
              <span className="font-mono text-lg font-semibold text-[#27D7C5]">
                {(diagnosis.confidence * 100).toFixed(1)}%
              </span>
              <span className="text-xs text-[#969BAA]">confidence</span>
            </div>
          </div>

          <div className="mt-3 pl-2">
            <div className="h-1.5 w-full max-w-md overflow-hidden rounded-full bg-[#202431]">
              <div
                className="h-full rounded-full bg-[#27D7C5] transition-all"
                style={{ width: `${Math.min(100, diagnosis.confidence * 100)}%` }}
              />
            </div>
          </div>

          <p className="mt-4 pl-2 text-sm leading-relaxed text-[#F5F6FA]/90">
            {diagnosis.explanation_summary}
          </p>
        </Card>

        {/* Anomaly Result Card */}
        <Card className="p-5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#969BAA]">
            Isolation Forest Anomaly Check
          </span>
          {diagnosis.anomaly ? (
            <div className="mt-3 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {diagnosis.anomaly.is_anomalous ? (
                    <AlertTriangle className="h-5 w-5 text-[#EC5A9D]" />
                  ) : (
                    <CheckCircle2 className="h-5 w-5 text-[#27D7C5]" />
                  )}
                  <span className="text-lg font-semibold capitalize text-[#F5F6FA]">
                    {diagnosis.anomaly.status}
                  </span>
                </div>
                <Badge className={severityStyle(diagnosis.anomaly.severity)}>
                  {diagnosis.anomaly.severity}
                </Badge>
              </div>
              <div className="rounded-lg border border-[#262A38] bg-[#202431]/70 p-2.5">
                <p className="text-[11px] text-[#969BAA]">Anomaly Score</p>
                <p className="font-mono text-base font-semibold text-[#27D7C5]">
                  {(diagnosis.anomaly.anomaly_score * 100).toFixed(1)}%
                </p>
              </div>
              {diagnosis.anomaly.affected_metrics.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {diagnosis.anomaly.affected_metrics.slice(0, 4).map((m) => (
                    <Badge
                      key={m.metric}
                      className="border-[#EC5A9D]/30 bg-[#EC5A9D]/10 text-[#EC5A9D]"
                    >
                      {m.metric} (z={m.z_score})
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="mt-3 text-xs leading-relaxed text-[#969BAA]">
              Stored diagnosis record. Run a live diagnosis to refresh Isolation Forest baseline scoring.
            </p>
          )}
        </Card>
      </div>

      {/* ML Pipeline Flow Visualizer (Image 3 Inspired) */}
      <MLPipelineVisualizer
        shapValues={diagnosis.shap_values}
        predictedCause={diagnosis.predicted_root_cause}
        confidence={diagnosis.confidence}
      />

      {/* Metrics Used For Diagnosis */}
      <Card>
        <CardHeader
          title="Telemetry Metrics Used for Inference"
          description="Exact observed values and global feature importances ranked by Random Forest"
        />
        <CardBody className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-9">
          {diagnosis.important_features.map((feat) => (
            <div
              key={feat.feature}
              className="rounded-lg border border-[#262A38] bg-[#202431]/65 p-3"
            >
              <p className="truncate text-[11px] text-[#969BAA]" title={feat.label}>
                {feat.label.replace(/\s*\(.*?\)/g, "")}
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-[#F5F6FA]">{feat.value}</p>
              <p className="mt-0.5 font-mono text-[10px] text-[#5865F2]">
                wt {(feat.importance * 100).toFixed(1)}%
              </p>
            </div>
          ))}
        </CardBody>
      </Card>

      {/* Probabilities & SHAP Contributions */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Class Probability Distribution"
            description="Random Forest probability across all 6 root cause categories"
          />
          <CardBody className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={probData} layout="vertical" margin={{ left: 20, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#262A38" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  stroke="#969BAA"
                  fontSize={11}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={132}
                  stroke="#F5F6FA"
                  fontSize={11}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#151720",
                    borderColor: "#262A38",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                  formatter={(val: number) => [`${val}%`, "Probability"]}
                />
                <Bar dataKey="probability" radius={[0, 6, 6, 0]}>
                  {probData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={
                        entry.name === diagnosis.predicted_root_cause ? "#27D7C5" : "#5865F2"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="SHAP Feature Contributions"
            description="TreeExplainer impact pushing toward (+) or away (-) from predicted cause"
            action={<Sparkles className="h-4 w-4 text-[#27D7C5]" />}
          />
          <CardBody className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={shapData} layout="vertical" margin={{ left: 20, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#262A38" horizontal={false} />
                <XAxis type="number" stroke="#969BAA" fontSize={11} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={135}
                  stroke="#F5F6FA"
                  fontSize={11}
                />
                <ReferenceLine x={0} stroke="#363C50" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#151720",
                    borderColor: "#262A38",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                  formatter={(val: number) => [val.toFixed(4), "SHAP contribution"]}
                />
                <Bar dataKey="shap" radius={[0, 6, 6, 0]}>
                  {shapData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={entry.shap >= 0 ? "#27D7C5" : "#EC5A9D"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardBody>
        </Card>
      </div>

      {/* Top Contributing Features Breakdown */}
      <Card>
        <CardHeader
          title="Top Contributing Signals"
          description="Direction of each feature's SHAP contribution for this prediction"
        />
        <CardBody className="grid gap-2.5 sm:grid-cols-3">
          {diagnosis.shap_values.slice(0, 6).map((item) => {
            const positive = item.shap_value >= 0;
            return (
              <div
                key={item.feature}
                className="flex items-center justify-between rounded-lg border border-[#262A38] bg-[#151720] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-medium text-[#F5F6FA]">
                    {item.label.replace(/\s*\(.*?\)/g, "")}
                  </p>
                  <p className="font-mono text-[11px] text-[#969BAA]">Observed: {item.value}</p>
                </div>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] font-semibold",
                    positive
                      ? "bg-[#27D7C5]/12 text-[#27D7C5]"
                      : "bg-[#EC5A9D]/12 text-[#EC5A9D]",
                  )}
                >
                  {positive ? (
                    <ArrowUpRight className="h-3 w-3" />
                  ) : (
                    <ArrowDownRight className="h-3 w-3" />
                  )}
                  {item.shap_value >= 0 ? `+${item.shap_value.toFixed(3)}` : item.shap_value.toFixed(3)}
                </span>
              </div>
            );
          })}
        </CardBody>
      </Card>

      {/* Recommendations */}
      <Card>
        <CardHeader
          title="Recommended Corrective Actions"
          description={diagnosis.recommendations.summary}
          action={<Wrench className="h-4 w-4 text-[#5865F2]" />}
        />
        <CardBody className="space-y-4">
          {diagnosis.recommendations.context_alerts.length > 0 && (
            <div className="space-y-1.5 rounded-lg border border-[#EC5A9D]/30 bg-[#EC5A9D]/10 p-3">
              {diagnosis.recommendations.context_alerts.map((alert) => (
                <div key={alert} className="flex items-center gap-2 text-xs text-[#EC5A9D]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{alert}</span>
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-3">
            {diagnosis.recommendations.actions.map((action) => (
              <div
                key={action.title}
                className="rounded-lg border border-[#262A38] bg-[#202431]/70 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge
                    className={cn(
                      action.priority === "P0"
                        ? "border-[#EC5A9D]/35 bg-[#EC5A9D]/12 text-[#EC5A9D]"
                        : action.priority === "P1"
                          ? "border-[#9B78F5]/35 bg-[#9B78F5]/12 text-[#B79DFF]"
                          : "border-[#5865F2]/35 bg-[#5865F2]/12 text-[#8E98FF]",
                    )}
                  >
                    {action.priority}
                  </Badge>
                  <span className="text-[11px] font-medium text-[#969BAA]">
                    {action.category}
                  </span>
                </div>
                <h4 className="mt-2.5 text-sm font-semibold text-[#F5F6FA]">{action.title}</h4>
                <p className="mt-1.5 text-xs leading-relaxed text-[#969BAA]">
                  {action.description}
                </p>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2 border-t border-[#262A38] pt-3 text-xs text-[#969BAA]">
            <ShieldCheck className="h-4 w-4 text-[#27D7C5]" />
            <span>
              Global top Random Forest feature:{" "}
              <strong className="text-[#F5F6FA]">
                {diagnosis.important_features[0]?.label}
              </strong>{" "}
              (importance {(diagnosis.important_features[0]?.importance * 100).toFixed(1)}%)
            </span>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
