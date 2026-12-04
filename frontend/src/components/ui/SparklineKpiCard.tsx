import React from "react";
import { Card } from "@/components/ui/Card";
import { cn } from "@/lib/utils";

export function SparklineKpiCard({
  label,
  value,
  hint,
  icon,
  trend,
  sparkData,
  strokeColor = "#27D7C5",
  accentClass = "border-[#27D7C5]/30 bg-[#27D7C5]/12 text-[#27D7C5]",
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: React.ReactNode;
  trend?: { text: string; tone?: "positive" | "negative" | "neutral" };
  sparkData?: number[];
  strokeColor?: string;
  accentClass?: string;
}) {
  const points = sparkData && sparkData.length >= 2 ? sparkData : null;
  let polyline = "";
  if (points) {
    const min = Math.min(...points);
    const max = Math.max(...points);
    const span = max - min || 1;
    polyline = points
      .map((val, idx) => {
        const x = (idx / (points.length - 1)) * 76 + 2;
        const y = 24 - ((val - min) / span) * 20;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }

  return (
    <Card className="p-4 transition-colors hover:border-[#343A4E]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[#969BAA]">
          {label}
        </span>
        <span
          className={cn("flex h-7 w-7 items-center justify-center rounded-lg border", accentClass)}
        >
          {icon}
        </span>
      </div>

      <div className="mt-3 flex items-end justify-between gap-2">
        <div>
          <div className="text-2xl font-semibold tracking-tight text-[#F5F6FA] tabular-nums">
            {value}
          </div>
          {trend && (
            <span
              className={cn(
                "mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium",
                trend.tone === "positive"
                  ? "bg-[#27D7C5]/12 text-[#27D7C5]"
                  : trend.tone === "negative"
                    ? "bg-[#EC5A9D]/12 text-[#EC5A9D]"
                    : "bg-[#202431] text-[#969BAA]",
              )}
            >
              {trend.text}
            </span>
          )}
        </div>

        {polyline && (
          <svg viewBox="0 0 80 28" className="h-7 w-20 shrink-0" aria-hidden="true">
            <polyline
              fill="none"
              stroke={strokeColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polyline}
            />
          </svg>
        )}
      </div>

      {hint && <p className="mt-1.5 text-[11px] text-[#969BAA]">{hint}</p>}
    </Card>
  );
}
