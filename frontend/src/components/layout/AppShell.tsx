import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  BrainCircuit,
  Calendar,
  ChevronDown,
  FileSearch,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useWorkspace, type DateRangeOption } from "@/context/WorkspaceContext";
import { api } from "@/lib/api";
import { cn, formatDateTime } from "@/lib/utils";
import type { AnomalyEvent, Incident } from "@/types";
import { Button } from "@/components/ui/Button";

const SIDEBAR_ITEMS = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/incidents", label: "Incidents", icon: AlertTriangle },
  { to: "/diagnosis", label: "AI Diagnosis", icon: BrainCircuit },
  { to: "/anomalies", label: "Anomaly Detection", icon: Activity },
  { to: "/explainability", label: "Explainability", icon: Sparkles },
  { to: "/logs", label: "Log Analysis", icon: FileSearch },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/history", label: "History", icon: History },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const [alertIncidents, setAlertIncidents] = useState<Incident[]>([]);
  const [alertAnomalies, setAlertAnomalies] = useState<AnomalyEvent[]>([]);

  const { user, signOut } = useAuth();
  const { globalSearch, setGlobalSearch, dateRange, setDateRange, refreshTick, triggerRefresh } =
    useWorkspace();
  const navigate = useNavigate();
  const location = useLocation();

  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      api.listIncidents({ severity: "critical", page_size: 5 }),
      api.listAnomalies(true),
    ]).then(([incRes, anomRes]) => {
      if (!active) return;
      if (incRes.status === "fulfilled") setAlertIncidents(incRes.value.items);
      if (anomRes.status === "fulfilled") setAlertAnomalies(anomRes.value.slice(0, 5));
    });
    return () => {
      active = false;
    };
  }, [refreshTick]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const handleSignOut = async () => {
    await signOut();
    navigate("/login");
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!location.pathname.startsWith("/incidents")) {
      navigate("/incidents");
    }
  };

  const alertCount = alertIncidents.length + alertAnomalies.length;
  const initials = (user?.full_name || user?.email || "RC")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const renderSidebar = (isMobile = false) => {
    const isCompact = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col border-r border-[#262A38] bg-[#151720]">
        {/* Brand & Collapse */}
        <div
          className={cn(
            "flex h-16 items-center border-b border-[#262A38]",
            isCompact ? "justify-center px-2" : "justify-between px-4",
          )}
        >
          <Link to="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5865F2]/15 text-[#5865F2] ring-1 ring-[#5865F2]/30">
              <Shield className="h-4 w-4" />
            </div>
            {!isCompact && (
              <div className="truncate">
                <span className="text-sm font-semibold tracking-tight text-[#F5F6FA]">
                  RootCause
                </span>
                <span className="ml-1 text-xs font-semibold text-[#27D7C5]">AI</span>
              </div>
            )}
          </Link>

          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-1.5 text-[#969BAA] hover:bg-[#202431] hover:text-[#F5F6FA]"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            !isCompact && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                className="rounded-lg p-1.5 text-[#969BAA] hover:bg-[#202431] hover:text-[#F5F6FA]"
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )
          )}
        </div>

        {isCompact && (
          <div className="flex justify-center border-b border-[#262A38] py-2">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="rounded-lg p-1.5 text-[#969BAA] hover:bg-[#202431] hover:text-[#F5F6FA]"
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4" aria-label="Primary">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/incidents"}
                title={isCompact ? item.label : undefined}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    isCompact && "justify-center px-2",
                    isActive
                      ? "bg-[#5865F2]/15 text-[#F5F6FA] border border-[#5865F2]/35"
                      : "text-[#969BAA] border border-transparent hover:bg-[#202431] hover:text-[#F5F6FA]",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        isActive ? "text-[#27D7C5]" : "text-[#969BAA]",
                      )}
                    />
                    {!isCompact && <span className="truncate">{item.label}</span>}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Quick Create CTA + User Footer */}
        <div className="border-t border-[#262A38] p-3">
          {!isCompact && (
            <Link to="/incidents/new" onClick={() => setMobileOpen(false)} className="mb-3 block">
              <Button variant="primary" size="sm" className="w-full">
                <Plus className="h-3.5 w-3.5" />
                Report Incident
              </Button>
            </Link>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign out"
            className={cn(
              "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[#969BAA] transition-colors hover:bg-[#202431] hover:text-[#EC5A9D]",
              isCompact && "justify-center",
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!isCompact && <span>Sign out</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-[#101116] text-[#F5F6FA]">
      <aside className={cn("hidden shrink-0 transition-all duration-200 lg:block", collapsed ? "w-[72px]" : "w-64")}>
        {renderSidebar(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-64">{renderSidebar(true)}</div>
          <div
            className="flex-1 bg-black/65"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#262A38] bg-[#151720]/95 px-4 backdrop-blur-md lg:px-6">
          <div className="flex flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-[#262A38] bg-[#202431] p-2 text-[#969BAA] hover:text-[#F5F6FA] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>

            <form onSubmit={handleSearchSubmit} className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#969BAA]" />
              <input
                type="search"
                aria-label="Global search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search incidents, services, root causes..."
                className="w-full rounded-lg border border-[#262A38] bg-[#101116] py-1.5 pl-9 pr-3 text-xs text-[#F5F6FA] placeholder:text-[#969BAA]/65 focus:border-[#5865F2] focus:outline-none"
              />
            </form>
          </div>

          <div className="flex items-center gap-2">
            {/* Date Range Selector */}
            <div className="hidden items-center gap-1.5 rounded-lg border border-[#262A38] bg-[#202431] px-2.5 py-1 sm:flex">
              <Calendar className="h-3.5 w-3.5 text-[#969BAA]" />
              <select
                aria-label="Global date range"
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value as DateRangeOption)}
                className="bg-transparent text-xs font-medium text-[#F5F6FA] focus:outline-none"
              >
                <option value="24h" className="bg-[#1A1D27]">Last 24 hours</option>
                <option value="7d" className="bg-[#1A1D27]">Last 7 days</option>
                <option value="30d" className="bg-[#1A1D27]">Last 30 days</option>
                <option value="all" className="bg-[#1A1D27]">All time</option>
              </select>
            </div>

            {/* Refresh */}
            <Button
              variant="secondary"
              size="sm"
              onClick={triggerRefresh}
              aria-label="Refresh workspace data"
              title="Refresh data"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#27D7C5]" />
              <span className="hidden md:inline">Refresh</span>
            </Button>

            {/* Notifications */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-[#262A38] bg-[#202431] text-[#969BAA] hover:text-[#F5F6FA]"
              >
                <Bell className="h-4 w-4" />
                {alertCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#EC5A9D] px-1 text-[10px] font-semibold text-white">
                    {alertCount > 9 ? "9+" : alertCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-[#262A38] bg-[#1A1D27] p-3 shadow-2xl">
                  <div className="mb-2 flex items-center justify-between border-b border-[#262A38] pb-2">
                    <span className="text-xs font-semibold text-[#F5F6FA]">
                      Active Alerts ({alertCount})
                    </span>
                    <Link
                      to="/anomalies"
                      onClick={() => setNotifOpen(false)}
                      className="text-[11px] text-[#27D7C5] hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                  {alertCount === 0 ? (
                    <p className="py-4 text-center text-xs text-[#969BAA]">
                      No critical incidents or active anomalies.
                    </p>
                  ) : (
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {alertIncidents.map((inc) => (
                        <Link
                          key={inc.id}
                          to={`/incidents/${inc.id}`}
                          onClick={() => setNotifOpen(false)}
                          className="block rounded-lg border border-[#262A38] bg-[#202431]/70 p-2.5 text-xs hover:border-[#EC5A9D]/40"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-[#F5F6FA] truncate">{inc.title}</span>
                            <span className="ml-2 shrink-0 text-[10px] font-semibold text-[#EC5A9D]">
                              CRITICAL
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#969BAA]">
                            {inc.service_name} · {formatDateTime(inc.created_at)}
                          </p>
                        </Link>
                      ))}
                      {alertAnomalies.map((ev) => (
                        <Link
                          key={ev.id}
                          to="/anomalies"
                          onClick={() => setNotifOpen(false)}
                          className="block rounded-lg border border-[#262A38] bg-[#202431]/70 p-2.5 text-xs hover:border-[#27D7C5]/40"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-[#F5F6FA]">{ev.service_name}</span>
                            <span className="font-mono text-[10px] text-[#27D7C5]">
                              {(ev.anomaly_score * 100).toFixed(0)}% score
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#969BAA]">
                            Isolation Forest anomaly · {formatDateTime(ev.detected_at)}
                          </p>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* User Avatar & Profile Menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 rounded-lg border border-[#262A38] bg-[#202431] py-1 pl-1.5 pr-2.5 text-xs hover:border-[#3A4158]"
                aria-label="User profile menu"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#5865F2]/25 text-[11px] font-semibold text-[#F5F6FA]">
                  {initials}
                </div>
                <span className="hidden max-w-[110px] truncate font-medium text-[#F5F6FA] md:inline">
                  {user?.full_name || user?.email || "Operator"}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[#969BAA]" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-[#262A38] bg-[#1A1D27] p-2 shadow-2xl">
                  <div className="border-b border-[#262A38] px-2.5 py-2">
                    <p className="truncate text-xs font-semibold text-[#F5F6FA]">
                      {user?.full_name || "Operator"}
                    </p>
                    <p className="truncate text-[11px] text-[#969BAA]">{user?.email}</p>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    <Link
                      to="/profile"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[#F5F6FA] hover:bg-[#202431]"
                    >
                      <User className="h-3.5 w-3.5 text-[#969BAA]" />
                      User Profile
                    </Link>
                    <Link
                      to="/settings"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[#F5F6FA] hover:bg-[#202431]"
                    >
                      <Settings className="h-3.5 w-3.5 text-[#969BAA]" />
                      Workspace Settings
                    </Link>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[#EC5A9D] hover:bg-[#202431]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
