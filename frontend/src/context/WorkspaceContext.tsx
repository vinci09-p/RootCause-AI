import React, { createContext, useCallback, useContext, useState } from "react";

export type DateRangeOption = "24h" | "7d" | "30d" | "all";

interface WorkspaceContextValue {
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  dateRange: DateRangeOption;
  setDateRange: (range: DateRangeOption) => void;
  refreshTick: number;
  triggerRefresh: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [globalSearch, setGlobalSearch] = useState("");
  const [dateRange, setDateRange] = useState<DateRangeOption>("30d");
  const [refreshTick, setRefreshTick] = useState(0);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  return (
    <WorkspaceContext.Provider
      value={{
        globalSearch,
        setGlobalSearch,
        dateRange,
        setDateRange,
        refreshTick,
        triggerRefresh,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    return {
      globalSearch: "",
      setGlobalSearch: () => {},
      dateRange: "30d" as DateRangeOption,
      setDateRange: () => {},
      refreshTick: 0,
      triggerRefresh: () => {},
    };
  }
  return ctx;
}

export function filterByDateRange<T>(
  items: T[],
  getDate: (item: T) => string | null | undefined,
  range: DateRangeOption,
): T[] {
  if (range === "all") return items;
  const now = Date.now();
  const hours = range === "24h" ? 24 : range === "7d" ? 24 * 7 : 24 * 30;
  const cutoff = now - hours * 60 * 60 * 1000;
  return items.filter((item) => {
    const raw = getDate(item);
    if (!raw) return true;
    const ms = new Date(raw).getTime();
    return Number.isNaN(ms) ? true : ms >= cutoff;
  });
}
