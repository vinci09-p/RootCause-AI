import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, CheckCircle2, Clock, TrendingUp } from "lucide-react";
import { Card, CardBody, CardHeader, KpiCard } from "@/components/ui/Card";
import { useWorkspace } from "@/context/WorkspaceContext";
import { api } from "@/lib/api";
import { formatDurationMinutes } from "@/lib/utils";
import type { DashboardSummary } from "@/types";

export default function AnalyticsPage() {
  const { refreshTick } = useWorkspace();
  const [analytics, setAnalytics] = useState<DashboardSummary | null>(null);

  useEffect(() => {
    api.getAnalytics().then(setAnalytics).catch(() => {});
  }, [refreshTick]);

  const kpis = analytics?.kpis;

  const resolutionAnomalyMerged = (analytics?.resolution_trends ?? []).map((item, idx) => ({
    ...item,
    anomalies: analytics?.anomaly_trends?.[idx]?.anomalies ?? 0,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#F5F6FA]">
          Incident & Telemetry Analytics
        </h1>
        <p className="mt-0.5 text-xs text-[#969BAA]">
          Aggregated from persisted MongoDB Atlas incidents, diagnoses, and Isolation Forest events
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Incident Frequency"
          value={kpis?.total_incidents ?? 0}
          hint="Total recorded incidents"
          icon={<TrendingUp className="h-4 w-4" />}
          accentClass="border-[#5865F2]/30 bg-[#5865F2]/12 text-[#5865F2]"
        />
        <KpiCard
          label="Resolution Rate"
          value={`${kpis?.resolution_rate ?? 0}%`}
          hint={`${kpis?.resolved_incidents ?? 0} resolved`}
          icon={<CheckCircle2 className="h-4 w-4" />}
          accentClass="border-[#27D7C5]/30 bg-[#27D7C5]/12 text-[#27D7C5]"
        />
        <KpiCard
          label="Avg Resolution Time"
          value={formatDurationMinutes(kpis?.avg_resolution_time_minutes ?? 0)}
          icon={<Clock className="h-4 w-4" />}
          accentClass="border-[#9B78F5]/30 bg-[#9B78F5]/12 text-[#9B78F5]"
        />
        <KpiCard
          label="Anomaly Statistics"
          value={kpis?.detected_anomalies ?? 0}
          hint="Flagged by Isolation Forest"
          icon={<Activity className="h-4 w-4" />}
          accentClass="border-[#EC5A9D]/30 bg-[#EC5A9D]/12 text-[#EC5A9D]"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Root Cause Distribution" />
          <CardBody className="h-72">
            {(analytics?.root_cause_distribution ?? []).length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.root_cause_distribution ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262A38" vertical={false} />
                  <XAxis dataKey="name" stroke="#969BAA" fontSize={10} />
                  <YAxis stroke="#969BAA" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#151720",
                      borderColor: "#262A38",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="value" fill="#27D7C5" radius={[6, 6, 0, 0]} name="Incidents" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyAnalyticsChart />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Resolution & Anomaly Trends" />
          <CardBody className="h-72">
            {resolutionAnomalyMerged.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={resolutionAnomalyMerged}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262A38" vertical={false} />
                  <XAxis dataKey="date" stroke="#969BAA" fontSize={11} />
                  <YAxis stroke="#969BAA" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#151720",
                      borderColor: "#262A38",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Line type="monotone" dataKey="created" stroke="#5865F2" strokeWidth={2} name="Created" />
                  <Line type="monotone" dataKey="resolved" stroke="#27D7C5" strokeWidth={2} name="Resolved" />
                  <Line type="monotone" dataKey="anomalies" stroke="#EC5A9D" strokeWidth={2} name="Anomalies" />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <EmptyAnalyticsChart />
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Incident & Severity Trends" />
          <CardBody className="h-72">
            {(analytics?.incident_trends ?? []).length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics?.incident_trends ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262A38" vertical={false} />
                  <XAxis dataKey="date" stroke="#969BAA" fontSize={11} />
                  <YAxis stroke="#969BAA" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#151720",
                      borderColor: "#262A38",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="#5865F2"
                    fill="#5865F2"
                    fillOpacity={0.18}
                    name="Total"
                  />
                  <Area
                    type="monotone"
                    dataKey="critical"
                    stroke="#EC5A9D"
                    fill="#EC5A9D"
                    fillOpacity={0.18}
                    name="Critical"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <EmptyAnalyticsChart />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Incidents & Anomalies by Service" />
          <CardBody className="h-72">
            {(analytics?.service_breakdown ?? []).length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.service_breakdown ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262A38" vertical={false} />
                  <XAxis dataKey="service" stroke="#969BAA" fontSize={10} />
                  <YAxis stroke="#969BAA" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#151720",
                      borderColor: "#262A38",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="incidents" fill="#5865F2" radius={[6, 6, 0, 0]} name="Incidents" />
                  <Bar dataKey="anomalies" fill="#EC5A9D" radius={[6, 6, 0, 0]} name="Anomalies" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyAnalyticsChart />
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function EmptyAnalyticsChart() {
  return (
    <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-[#262A38] text-xs text-[#969BAA]">
      No records available yet to plot this chart.
    </div>
  );
}
