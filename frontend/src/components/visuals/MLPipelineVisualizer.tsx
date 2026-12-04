import type { ShapContributionItem } from "@/types";

const ROOT_CAUSES = [
  "Memory Leak",
  "CPU Overload",
  "Database Failure",
  "Network Latency",
  "Disk I/O Bottleneck",
  "Application Error",
];

export function MLPipelineVisualizer({
  shapValues,
  predictedCause,
  confidence,
}: {
  shapValues?: ShapContributionItem[];
  predictedCause?: string;
  confidence?: number;
}) {
  const topInputs = (shapValues ?? []).slice(0, 5);
  const inputLabels =
    topInputs.length > 0
      ? topInputs.map((s) => ({
          name: s.label.replace(/\s*\(.*?\)/g, ""),
          active: s.shap_value > 0,
          score: s.shap_value,
        }))
      : [
          { name: "CPU Utilization", active: false, score: 0 },
          { name: "Memory Usage", active: false, score: 0 },
          { name: "Disk I/O", active: false, score: 0 },
          { name: "Network Latency", active: false, score: 0 },
          { name: "Error Rate", active: false, score: 0 },
        ];

  const inputY = [28, 62, 96, 130, 164];
  const hiddenY = [46, 96, 146];
  const outputY = [22, 52, 82, 112, 142, 172];

  return (
    <div className="rounded-xl border border-[#262A38] bg-[#12141C] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <span className="font-semibold text-[#F5F6FA]">
            RootCause ML Inference Pipeline
          </span>
          <span className="ml-2 text-[#969BAA]">
            StandardScaler → Random Forest (100 trees) + Isolation Forest → SHAP TreeExplainer
          </span>
        </div>
        {predictedCause && (
          <span className="rounded-md border border-[#27D7C5]/35 bg-[#27D7C5]/12 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#27D7C5]">
            {predictedCause} ({((confidence ?? 0) * 100).toFixed(1)}%)
          </span>
        )}
      </div>

      <svg viewBox="0 0 760 194" className="h-48 w-full">
        {/* Input -> Hidden Connections */}
        {inputY.map((iy, i) =>
          hiddenY.map((hy, j) => (
            <line
              key={`ih-${i}-${j}`}
              x1="158"
              y1={iy}
              x2="346"
              y2={hy}
              stroke={inputLabels[i]?.active ? "#27D7C5" : "#2A2F40"}
              strokeOpacity={inputLabels[i]?.active ? 0.55 : 0.45}
              strokeWidth={inputLabels[i]?.active ? 1.5 : 1}
            />
          )),
        )}

        {/* Hidden -> Output Connections */}
        {hiddenY.map((hy, i) =>
          outputY.map((oy, j) => {
            const isTarget = ROOT_CAUSES[j] === predictedCause;
            return (
              <line
                key={`ho-${i}-${j}`}
                x1="414"
                y1={hy}
                x2="588"
                y2={oy}
                stroke={isTarget ? "#5865F2" : "#2A2F40"}
                strokeOpacity={isTarget ? 0.8 : 0.4}
                strokeWidth={isTarget ? 1.8 : 1}
              />
            );
          }),
        )}

        {/* Layer 1: Telemetry Inputs */}
        {inputLabels.map((inp, idx) => (
          <g key={inp.name} transform={`translate(16, ${inputY[idx] - 12})`}>
            <rect
              width="142"
              height="24"
              rx="6"
              fill="#1A1D27"
              stroke={inp.active ? "#27D7C5" : "#262A38"}
            />
            <circle cx="12" cy="12" r="3.5" fill={inp.active ? "#27D7C5" : "#5865F2"} />
            <text x="22" y="15.5" fill="#F5F6FA" fontSize="9.5">
              {inp.name.slice(0, 18)}
            </text>
          </g>
        ))}

        {/* Layer 2: Model Stages */}
        {[
          { label: "StandardScaler", sub: "Leak-Free Norm", color: "#9B78F5" },
          { label: "Random Forest", sub: "100 Estimators", color: "#27D7C5" },
          { label: "SHAP + IsoForest", sub: "Local Attribution", color: "#5865F2" },
        ].map((stage, idx) => (
          <g key={stage.label} transform={`translate(322, ${hiddenY[idx] - 16})`}>
            <rect width="116" height="32" rx="8" fill="#1A1D27" stroke={stage.color} strokeWidth="1.4" />
            <text x="58" y="14" textAnchor="middle" fill="#F5F6FA" fontSize="9.5" fontWeight="600">
              {stage.label}
            </text>
            <text x="58" y="25" textAnchor="middle" fill="#969BAA" fontSize="8">
              {stage.sub}
            </text>
          </g>
        ))}

        {/* Layer 3: 6 Root Cause Classes */}
        {ROOT_CAUSES.map((cause, idx) => {
          const active = cause === predictedCause;
          return (
            <g key={cause} transform={`translate(588, ${outputY[idx] - 11})`}>
              <rect
                width="156"
                height="22"
                rx="6"
                fill={active ? "#5865F2" : "#1A1D27"}
                fillOpacity={active ? 0.25 : 1}
                stroke={active ? "#27D7C5" : "#262A38"}
                strokeWidth={active ? 1.5 : 1}
              />
              <circle cx="12" cy="11" r="3.5" fill={active ? "#27D7C5" : "#363C50"} />
              <text
                x="22"
                y="14.5"
                fill={active ? "#F5F6FA" : "#969BAA"}
                fontSize="9.5"
                fontWeight={active ? "600" : "400"}
              >
                {cause}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
