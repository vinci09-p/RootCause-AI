import { cn } from "@/lib/utils";

interface HealthScoreGaugeProps {
  score: number | null;
  activeCount: number;
  criticalCount: number;
  avgResolutionText: string;
  resolutionRate: number;
}

export function HealthScoreGauge({
  score,
  activeCount,
  criticalCount,
  avgResolutionText,
  resolutionRate,
}: HealthScoreGaugeProps) {
  const displayScore = score ?? 100;
  const clamped = Math.max(0, Math.min(100, displayScore));
  const statusLabel =
    score === null
      ? "No Data"
      : clamped >= 85
        ? "Excellent"
        : clamped >= 65
          ? "Moderate"
          : "Degraded";
  const statusColor =
    score === null
      ? "text-[#969BAA]"
      : clamped >= 85
        ? "text-[#27D7C5]"
        : clamped >= 65
          ? "text-[#9B78F5]"
          : "text-[#EC5A9D]";

  // Semi-circle arc math (radius 78, center 100,92)
  const r = 74;
  const circumference = Math.PI * r;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div className="flex flex-col justify-between">
      <div className="relative mx-auto flex w-full max-w-[230px] flex-col items-center pt-1">
        <svg viewBox="0 0 200 112" className="w-full overflow-visible" aria-label="Incident Health Score Gauge">
          <defs>
            <linearGradient id="healthArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#EC5A9D" />
              <stop offset="50%" stopColor="#5865F2" />
              <stop offset="100%" stopColor="#27D7C5" />
            </linearGradient>
          </defs>
          {/* Background track */}
          <path
            d="M 26 96 A 74 74 0 0 1 174 96"
            fill="none"
            stroke="#202431"
            strokeWidth="12"
            strokeLinecap="round"
          />
          {/* Active progress arc */}
          <path
            d="M 26 96 A 74 74 0 0 1 174 96"
            fill="none"
            stroke="url(#healthArcGrad)"
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-500"
          />
        </svg>

        <div className="-mt-12 text-center">
          <div className="flex items-baseline justify-center gap-0.5">
            <span className="font-mono text-3xl font-semibold tracking-tight text-[#F5F6FA]">
              {score === null ? "—" : clamped}
            </span>
            {score !== null && <span className="text-xs text-[#969BAA]">/100</span>}
          </div>
          <p className={cn("mt-0.5 text-xs font-semibold", statusColor)}>{statusLabel}</p>
        </div>
      </div>

      <div className="mt-5 space-y-2.5 border-t border-[#262A38] pt-4 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-[#969BAA]">Active Incidents</span>
          <span className="font-mono font-semibold text-[#F5F6FA]">{activeCount}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#969BAA]">Critical Cases</span>
          <span className="font-mono font-semibold text-[#EC5A9D]">{criticalCount}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#969BAA]">Avg Resolution</span>
          <span className="font-mono font-semibold text-[#F5F6FA]">{avgResolutionText}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#969BAA]">Resolution Rate</span>
          <span className="font-mono font-semibold text-[#27D7C5]">{resolutionRate}%</span>
        </div>
      </div>
    </div>
  );
}
