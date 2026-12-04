import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Save, Server } from "lucide-react";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/context/ToastContext";
import { api } from "@/lib/api";

export default function SettingsPage() {
  const { notify } = useToast();
  const [prefs, setPrefs] = useState({
    critical_alerts: true,
    anomaly_alerts: true,
    daily_digest: false,
  });
  const [saving, setSaving] = useState(false);
  const [health, setHealth] = useState<{
    status: string;
    model_version: string;
    database?: { provider: string; database: string; connected: boolean; error: string | null };
  } | null>(null);

  useEffect(() => {
    api
      .getProfile()
      .then((res) => {
        setPrefs({
          critical_alerts: Boolean(res.notification_preferences?.critical_alerts ?? true),
          anomaly_alerts: Boolean(res.notification_preferences?.anomaly_alerts ?? true),
          daily_digest: Boolean(res.notification_preferences?.daily_digest ?? false),
        });
      })
      .catch(() => {});

    api.health().then(setHealth).catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateProfile({ notification_preferences: prefs });
      notify({ type: "success", title: "Settings saved" });
    } catch (err) {
      notify({
        type: "error",
        title: "Could not save settings",
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#F5F6FA]">Workspace Settings</h1>
        <p className="mt-0.5 text-xs text-[#969BAA]">
          Configure alerting preferences and inspect backend ML & MongoDB Atlas runtime health
        </p>
      </div>

      <Card>
        <CardHeader title="Alerting & Notification Preferences" />
        <CardBody>
          <form onSubmit={handleSave} className="space-y-4">
            {[
              {
                key: "critical_alerts",
                title: "Critical Incident Alerts",
                desc: "Trigger immediate alerts when critical severity incidents are logged.",
              },
              {
                key: "anomaly_alerts",
                title: "Isolation Forest Anomaly Alerts",
                desc: "Notify when multi-metric telemetry deviates outside baseline bounds.",
              },
              {
                key: "daily_digest",
                title: "Daily Reliability Digest",
                desc: "Receive summary counts of resolved vs open incidents.",
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-start justify-between gap-4 rounded-lg border border-[#262A38] bg-[#151720] p-3.5"
              >
                <div>
                  <p className="text-sm font-medium text-[#F5F6FA]">{item.title}</p>
                  <p className="text-xs text-[#969BAA]">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs[item.key as keyof typeof prefs]}
                  onChange={(e) => setPrefs((p) => ({ ...p, [item.key]: e.target.checked }))}
                  className="mt-1 rounded border-[#2A2F40] bg-[#101116] text-[#5865F2]"
                />
              </label>
            ))}

            <div className="flex justify-end">
              <Button type="submit" loading={saving}>
                <Save className="h-4 w-4" />
                Save Preferences
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Backend, MongoDB Atlas & ML Status"
          action={<Server className="h-4 w-4 text-[#27D7C5]" />}
        />
        <CardBody className="space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#F5F6FA]">
              {health?.database?.connected ? (
                <CheckCircle2 className="h-4 w-4 text-[#27D7C5]" />
              ) : (
                <AlertCircle className="h-4 w-4 text-[#EC5A9D]" />
              )}
              <span>
                API: {health?.status ?? "checking..."} · MongoDB Atlas:{" "}
                {health?.database?.connected
                  ? `connected (${health.database.database})`
                  : "disconnected"}
              </span>
            </div>
            <Badge className="border-[#27D7C5]/30 bg-[#27D7C5]/12 font-mono text-[#27D7C5]">
              {health?.model_version ?? "loading"}
            </Badge>
          </div>
          {health?.database?.error && (
            <p className="text-[11px] text-[#EC5A9D]">{health.database.error}</p>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
