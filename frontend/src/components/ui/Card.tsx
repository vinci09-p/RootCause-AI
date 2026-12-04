import React from "react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-[#262A38] bg-[#1A1D27] shadow-[0_2px_8px_rgba(0,0,0,0.28)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4 border-b border-[#262A38] px-5 py-4",
        className,
      )}
    >
      <div>
        <h3 className="text-sm font-semibold tracking-tight text-[#F5F6FA]">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-[#969BAA]">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function CardBody({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn("p-5", className)}>{children}</div>;
}

export function Badge({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  icon,
  trend,
  accentClass = "text-[#27D7C5] bg-[#27D7C5]/10 border-[#27D7C5]/25",
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: React.ReactNode;
  trend?: { text: string; tone?: "positive" | "negative" | "neutral" };
  accentClass?: string;
}) {
  return (
    <Card className="p-4 transition-colors hover:border-[#343A4E]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[#969BAA]">
          {label}
        </span>
        <span className={cn("flex h-7 w-7 items-center justify-center rounded-lg border", accentClass)}>
          {icon}
        </span>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <div className="text-2xl font-semibold tracking-tight text-[#F5F6FA] tabular-nums">
          {value}
        </div>
        {trend && (
          <span
            className={cn(
              "rounded px-1.5 py-0.5 text-[10px] font-medium",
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
      {hint && <p className="mt-1 text-xs text-[#969BAA]">{hint}</p>}
    </Card>
  );
}
