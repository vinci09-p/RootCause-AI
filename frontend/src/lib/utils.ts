import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatDurationMinutes(minutes: number): string {
  if (!minutes || minutes <= 0) return "0m";
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hrs = Math.floor(minutes / 60);
  const rem = Math.round(minutes % 60);
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function severityStyle(severity: string): string {
  switch (severity.toLowerCase()) {
    case "critical":
      return "border-[#EC5A9D]/35 bg-[#EC5A9D]/12 text-[#EC5A9D]";
    case "high":
      return "border-[#9B78F5]/35 bg-[#9B78F5]/12 text-[#9B78F5]";
    case "medium":
      return "border-[#5865F2]/35 bg-[#5865F2]/12 text-[#8E98FF]";
    default:
      return "border-[#2A2F40] bg-[#202431] text-[#969BAA]";
  }
}

export function statusStyle(status: string): string {
  switch (status.toLowerCase()) {
    case "open":
      return "border-[#EC5A9D]/35 bg-[#EC5A9D]/12 text-[#EC5A9D]";
    case "investigating":
      return "border-[#9B78F5]/35 bg-[#9B78F5]/12 text-[#B79DFF]";
    case "mitigated":
      return "border-[#5865F2]/35 bg-[#5865F2]/12 text-[#8E98FF]";
    case "resolved":
    case "closed":
      return "border-[#27D7C5]/35 bg-[#27D7C5]/12 text-[#27D7C5]";
    default:
      return "border-[#2A2F40] bg-[#202431] text-[#969BAA]";
  }
}

export function rootCauseAccent(cause: string | null | undefined): string {
  switch (cause) {
    case "Memory Leak":
      return "#9B78F5";
    case "CPU Overload":
      return "#EC5A9D";
    case "Database Failure":
      return "#5865F2";
    case "Network Latency":
      return "#27D7C5";
    case "Disk I/O Bottleneck":
      return "#F59E0B";
    case "Application Error":
      return "#F43F5E";
    default:
      return "#969BAA";
  }
}
