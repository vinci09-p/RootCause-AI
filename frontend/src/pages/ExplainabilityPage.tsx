import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Info, Sparkles } from "lucide-react";
import { DiagnosisResultPanel } from "@/components/DiagnosisResultPanel";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/Card";
import { useWorkspace } from "@/context/WorkspaceContext";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { DiagnosisResult } from "@/types";

export default function ExplainabilityPage() {
  const { refreshTick } = useWorkspace();
  const [diagnoses, setDiagnoses] = useState<DiagnosisResult[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [modelInfo, setModelInfo] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    Promise.all([api.getLatestDiagnoses(20), api.getModelInfo()])
      .then(([list, info]) => {
        setDiagnoses(list);
        setModelInfo(info);
      })
      .catch(() => {});
  }, [refreshTick]);

  const current = diagnoses[selectedIndex] ?? null;
  const rfInfo = modelInfo?.root_cause_classifier as
    | {
        synthetic_test_accuracy?: number;
        synthetic_macro_f1?: number;
        feature_importances?: Record<string, number>;
      }
    | undefined;

  const globalChartData = rfInfo?.feature_importances
    ? Object.entries(rfInfo.feature_importances)
        .map(([feature, importance]) => ({
          feature,
          importance: Number((importance * 100).toFixed(2)),
        }))
        .sort((a, b) => b.importance - a.importance)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#F5F6FA]">
            Explainable AI (SHAP)
          </h1>
          <p className="mt-0.5 text-xs text-[#969BAA]">
            Inspect TreeExplainer per-prediction feature contributions and global Random Forest rankings
          </p>
        </div>

        {diagnoses.length > 0 && (
          <select
            aria-label="Select diagnosis record"
            value={selectedIndex}
            onChange={(e) => setSelectedIndex(Number(e.target.value))}
            className="rounded-lg border border-[#262A38] bg-[#1A1D27] px-3 py-1.5 text-xs text-[#F5F6FA]"
          >
            {diagnoses.map((d, idx) => (
              <option key={d.id ?? idx} value={idx}>
                {d.predicted_root_cause} ({(d.confidence * 100).toFixed(1)}%) —{" "}
                {formatDateTime(d.created_at)}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Global Feature Importance & Synthetic Evaluation Notice */}
      {modelInfo && (
        <Card>
          <CardHeader
            title="Global Random Forest Feature Importance"
            description={String(modelInfo.dataset_note || "")}
            action={
              <Badge className="border-[#27D7C5]/30 bg-[#27D7C5]/12 font-mono text-[#27D7C5]">
                {String(modelInfo.model_version)}
              </Badge>
            }
          />
          <CardBody className="grid gap-5 lg:grid-cols-3">
            <div className="space-y-3">
              <div className="rounded-lg border border-[#262A38] bg-[#202431]/70 p-3.5">
                <p className="text-xs text-[#969BAA]">Held-Out Synthetic Accuracy</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[#27D7C5]">
                  {((rfInfo?.synthetic_test_accuracy ?? 0) * 100).toFixed(1)}%
                </p>
              </div>
              <div className="rounded-lg border border-[#262A38] bg-[#202431]/70 p-3.5">
                <p className="text-xs text-[#969BAA]">Held-Out Synthetic Macro F1</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[#5865F2]">
                  {((rfInfo?.synthetic_macro_f1 ?? 0) * 100).toFixed(1)}%
                </p>
              </div>
              <div className="flex items-start gap-2 rounded-lg border border-[#262A38] bg-[#151720] p-3 text-[11px] text-[#969BAA]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9B78F5]" />
                <span>
                  Synthetic metrics measure held-out separation on simulated profiles and do not guarantee real-world production accuracy.
                </span>
              </div>
            </div>

            <div className="h-60 lg:col-span-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={globalChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262A38" vertical={false} />
                  <XAxis dataKey="feature" stroke="#969BAA" fontSize={10} />
                  <YAxis stroke="#969BAA" fontSize={11} tickFormatter={(v) => `${v}%`} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#151720",
                      borderColor: "#262A38",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="importance"
                    fill="#5865F2"
                    radius={[6, 6, 0, 0]}
                    name="Importance %"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardBody>
        </Card>
      )}

      {current ? (
        <DiagnosisResultPanel diagnosis={current} />
      ) : (
        <Card className="p-10 text-center">
          <Sparkles className="mx-auto h-6 w-6 text-[#27D7C5]" />
          <p className="mt-2 text-sm text-[#969BAA]">
            No saved diagnosis predictions yet. Run an AI diagnosis on an incident to inspect real SHAP attributions.
          </p>
        </Card>
      )}
    </div>
  );
}
