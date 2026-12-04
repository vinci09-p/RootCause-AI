import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { BrainCircuit, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { useToast } from "@/context/ToastContext";
import { api } from "@/lib/api";

const createIncidentSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(255),
  description: z.string().max(4000).optional(),
  service_name: z.string().min(2, "Service name is required").max(120),
  environment: z.enum(["production", "staging", "development"]),
  severity: z.enum(["low", "medium", "high", "critical"]),
  cpu_utilization: z.coerce.number().min(0).max(100),
  memory_utilization: z.coerce.number().min(0).max(100),
  disk_utilization: z.coerce.number().min(0).max(100),
  network_latency: z.coerce.number().min(0).max(60000),
  error_rate: z.coerce.number().min(0).max(100),
  response_time: z.coerce.number().min(0).max(120000),
  service_availability: z.coerce.number().min(0).max(100),
  database_connections: z.coerce.number().int().min(0).max(50000),
  request_rate: z.coerce.number().min(0).max(1000000),
  run_diagnosis_immediately: z.boolean(),
});

type FormValues = z.infer<typeof createIncidentSchema>;

const PRESETS: Record<string, Partial<FormValues>> = {
  "Memory Leak": {
    title: "Checkout service heap exhaustion",
    service_name: "checkout-service",
    severity: "critical",
    cpu_utilization: 64,
    memory_utilization: 94.5,
    disk_utilization: 45,
    network_latency: 36,
    error_rate: 7.2,
    response_time: 760,
    service_availability: 94.5,
    database_connections: 64,
    request_rate: 235,
  },
  "Database Failure": {
    title: "Orders PostgreSQL pool saturation",
    service_name: "orders-api",
    severity: "critical",
    cpu_utilization: 58,
    memory_utilization: 69,
    disk_utilization: 66,
    network_latency: 54,
    error_rate: 25.5,
    response_time: 2150,
    service_availability: 84,
    database_connections: 250,
    request_rate: 315,
  },
  "CPU Overload": {
    title: "Auth worker CPU saturation during traffic spike",
    service_name: "auth-service",
    severity: "high",
    cpu_utilization: 95.8,
    memory_utilization: 61,
    disk_utilization: 42,
    network_latency: 38,
    error_rate: 8.1,
    response_time: 890,
    service_availability: 93.8,
    database_connections: 80,
    request_rate: 880,
  },
};

export default function CreateIncidentPage() {
  const navigate = useNavigate();
  const { notify } = useToast();

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(createIncidentSchema),
    defaultValues: {
      title: "",
      description: "",
      service_name: "",
      environment: "production",
      severity: "high",
      cpu_utilization: 45,
      memory_utilization: 55,
      disk_utilization: 42,
      network_latency: 35,
      error_rate: 2.0,
      response_time: 220,
      service_availability: 99.5,
      database_connections: 55,
      request_rate: 220,
      run_diagnosis_immediately: true,
    },
  });

  const applyPreset = (key: string) => {
    const preset = PRESETS[key];
    if (!preset) return;
    Object.entries(preset).forEach(([field, val]) => {
      setValue(field as keyof FormValues, val as never, { shouldValidate: true });
    });
  };

  const onSubmit = async (values: FormValues) => {
    try {
      const created = await api.createIncident(values);
      notify({
        type: "success",
        title: "Incident created",
        message: created.predicted_root_cause
          ? `ML diagnosed: ${created.predicted_root_cause}`
          : "Saved to MongoDB Atlas.",
      });
      navigate(`/incidents/${created.id}`);
    } catch (err) {
      notify({
        type: "error",
        title: "Failed to create incident",
        message: err instanceof Error ? err.message : undefined,
      });
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#F5F6FA]">Create Incident</h1>
          <p className="mt-0.5 text-xs text-[#969BAA]">
            Capture service telemetry and execute ML root cause diagnosis
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#969BAA]">Quick templates:</span>
          {Object.keys(PRESETS).map((name) => (
            <Button
              key={name}
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => applyPreset(name)}
            >
              {name}
            </Button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <Card>
          <CardHeader title="Incident Metadata" />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="title" className="mb-1.5 block text-xs font-medium text-[#F5F6FA]">
                Incident Title
              </label>
              <input
                id="title"
                className="input-field"
                placeholder="e.g. Payment API elevated 5xx and latency"
                {...register("title")}
              />
              {errors.title && (
                <p className="mt-1 text-xs text-[#EC5A9D]">{errors.title.message}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="service_name"
                className="mb-1.5 block text-xs font-medium text-[#F5F6FA]"
              >
                Service Name
              </label>
              <input
                id="service_name"
                className="input-field font-mono"
                placeholder="payments-api"
                {...register("service_name")}
              />
              {errors.service_name && (
                <p className="mt-1 text-xs text-[#EC5A9D]">{errors.service_name.message}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="environment"
                  className="mb-1.5 block text-xs font-medium text-[#F5F6FA]"
                >
                  Environment
                </label>
                <select id="environment" className="input-field" {...register("environment")}>
                  <option value="production">Production</option>
                  <option value="staging">Staging</option>
                  <option value="development">Development</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="severity"
                  className="mb-1.5 block text-xs font-medium text-[#F5F6FA]"
                >
                  Severity
                </label>
                <select id="severity" className="input-field" {...register("severity")}>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="description"
                className="mb-1.5 block text-xs font-medium text-[#F5F6FA]"
              >
                Description / Observed Symptoms
              </label>
              <textarea
                id="description"
                rows={3}
                className="input-field"
                placeholder="Alerts triggered, customer impact, recent deployments..."
                {...register("description")}
              />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="System Telemetry Metrics"
            description="All 9 metrics feed directly into the Random Forest & Isolation Forest pipelines"
          />
          <CardBody className="grid gap-4 sm:grid-cols-3">
            {[
              { name: "cpu_utilization", label: "CPU Utilization (%)" },
              { name: "memory_utilization", label: "Memory Utilization (%)" },
              { name: "disk_utilization", label: "Disk Utilization (%)" },
              { name: "network_latency", label: "Network Latency (ms)" },
              { name: "error_rate", label: "Error Rate (%)" },
              { name: "response_time", label: "Response Time (ms)" },
              { name: "service_availability", label: "Service Availability (%)" },
              { name: "database_connections", label: "Database Connections" },
              { name: "request_rate", label: "Request Rate (req/s)" },
            ].map((field) => {
              const err = errors[field.name as keyof FormValues];
              return (
                <div key={field.name}>
                  <label
                    htmlFor={field.name}
                    className="mb-1.5 block text-xs font-medium text-[#969BAA]"
                  >
                    {field.label}
                  </label>
                  <input
                    id={field.name}
                    type="number"
                    step="any"
                    className="input-field font-mono"
                    {...register(field.name as keyof FormValues)}
                  />
                  {err && <p className="mt-1 text-xs text-[#EC5A9D]">{err.message}</p>}
                </div>
              );
            })}
          </CardBody>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#262A38] bg-[#1A1D27] px-5 py-4">
          <label className="flex items-center gap-2.5 text-sm text-[#F5F6FA]">
            <input
              type="checkbox"
              className="rounded border-[#2A2F40] bg-[#151720] text-[#5865F2]"
              {...register("run_diagnosis_immediately")}
            />
            <span className="flex items-center gap-1.5">
              <BrainCircuit className="h-4 w-4 text-[#27D7C5]" />
              Run Random Forest, Isolation Forest & SHAP immediately on save
            </span>
          </label>

          <Button type="submit" loading={isSubmitting}>
            <Save className="h-4 w-4" />
            Save Incident
          </Button>
        </div>
      </form>
    </div>
  );
}
