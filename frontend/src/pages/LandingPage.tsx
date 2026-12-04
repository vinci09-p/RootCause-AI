import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  FileSearch,
  Lock,
  Shield,
  Sparkles,
  Terminal,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/context/AuthContext";

const FEATURES = [
  {
    icon: BrainCircuit,
    title: "ML-Powered Diagnosis",
    description:
      "Random Forest classifier categorizes Memory Leak, CPU Overload, Database Failure, Network Latency, Disk I/O Bottleneck, and Application Error.",
    accent: "text-[#5865F2] bg-[#5865F2]/12 border-[#5865F2]/30",
  },
  {
    icon: Activity,
    title: "Anomaly Detection",
    description:
      "Isolation Forest detects multi-metric drift across CPU, memory, disk, network latency, error rate, and response time with z-score attribution.",
    accent: "text-[#27D7C5] bg-[#27D7C5]/12 border-[#27D7C5]/30",
  },
  {
    icon: Sparkles,
    title: "Explainable AI (SHAP)",
    description:
      "TreeExplainer computes genuine per-prediction SHAP values so engineers understand exactly which metric drove every classification.",
    accent: "text-[#9B78F5] bg-[#9B78F5]/12 border-[#9B78F5]/30",
  },
  {
    icon: FileSearch,
    title: "Log & CSV Analysis",
    description:
      "Drag-and-drop .log, .txt, and .csv files to parse exceptions, OOMs, deadlocks, timeouts, or run batch predictions on incident datasets.",
    accent: "text-[#EC5A9D] bg-[#EC5A9D]/12 border-[#EC5A9D]/30",
  },
  {
    icon: Terminal,
    title: "Remediation Playbooks",
    description:
      "Deterministic P0/P1/P2 corrective actions mapped directly to each diagnosed root cause and live severity context.",
    accent: "text-[#27D7C5] bg-[#27D7C5]/12 border-[#27D7C5]/30",
  },
  {
    icon: Lock,
    title: "FastAPI JWT & MongoDB Atlas",
    description:
      "Bcrypt-secured accounts, HttpOnly refresh cookies, and per-user data isolation persisted in MongoDB Atlas.",
    accent: "text-[#5865F2] bg-[#5865F2]/12 border-[#5865F2]/30",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Ingest Telemetry & Logs",
    desc: "Report incidents manually, drag-and-drop server logs, or batch-import CSV telemetry datasets.",
  },
  {
    step: "02",
    title: "Run Random Forest & Isolation Forest",
    desc: "Classify the root cause across 6 failure domains and score telemetry anomalies simultaneously.",
  },
  {
    step: "03",
    title: "Inspect SHAP Attribution & Remediate",
    desc: "Review feature contribution weights, timeline notes, and prioritized corrective actions.",
  },
];

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[#101116] text-[#F5F6FA]">
      {/* Top Navbar */}
      <header className="border-b border-[#262A38] bg-[#151720]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#5865F2]/15 text-[#5865F2] ring-1 ring-[#5865F2]/30">
              <Shield className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight">
              RootCause <span className="text-[#27D7C5]">AI</span>
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {user ? (
              <Link to="/dashboard">
                <Button variant="cyan" size="sm">
                  Open Console
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="sm">
                    Login
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="primary" size="sm">
                    Get Started
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
        {/* Hero */}
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#5865F2]/30 bg-[#5865F2]/12 px-3 py-1 text-xs font-medium text-[#8E98FF]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#27D7C5]" />
              Enterprise Incident Intelligence
            </div>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-[#F5F6FA] sm:text-5xl">
              Understand Incidents. Discover Root Causes.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-[#969BAA] sm:text-lg">
              An intelligent incident diagnosis platform powered by machine learning and explainable AI.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to={user ? "/dashboard" : "/register"}>
                <Button variant="primary" size="lg">
                  {user ? "Open Dashboard" : "Get Started"}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/login">
                <Button variant="secondary" size="lg">
                  Login to Console
                </Button>
              </Link>
            </div>
          </div>

          {/* Dashboard Preview Card (pure structured UI preview) */}
          <div className="lg:col-span-6">
            <div className="rounded-xl border border-[#262A38] bg-[#151720] p-4 shadow-2xl">
              <div className="mb-3 flex items-center justify-between border-b border-[#262A38] pb-2.5 text-xs">
                <span className="font-medium text-[#F5F6FA]">RootCause AI Console Preview</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[#27D7C5]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  RF + Isolation Forest + SHAP
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-[#262A38] bg-[#1A1D27] p-3">
                  <p className="text-[10px] uppercase text-[#969BAA]">Root Cause Engine</p>
                  <p className="mt-1 text-sm font-semibold text-[#5865F2]">6 Failure Classes</p>
                </div>
                <div className="rounded-lg border border-[#262A38] bg-[#1A1D27] p-3">
                  <p className="text-[10px] uppercase text-[#969BAA]">Anomaly Scoring</p>
                  <p className="mt-1 text-sm font-semibold text-[#27D7C5]">Isolation Forest</p>
                </div>
                <div className="rounded-lg border border-[#262A38] bg-[#1A1D27] p-3">
                  <p className="text-[10px] uppercase text-[#969BAA]">Explainability</p>
                  <p className="mt-1 text-sm font-semibold text-[#9B78F5]">SHAP Values</p>
                </div>
              </div>
              <div className="mt-3 rounded-lg border border-[#262A38] bg-[#1A1D27] p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#F5F6FA]">Example SHAP Attribution</span>
                  <span className="font-mono text-[11px] text-[#EC5A9D]">9 Telemetry Inputs</span>
                </div>
                <div className="mt-3 space-y-2 text-[11px]">
                  {[
                    { name: "Memory Utilization", w: "82%", color: "#9B78F5" },
                    { name: "Database Connections", w: "68%", color: "#5865F2" },
                    { name: "Network Latency", w: "54%", color: "#27D7C5" },
                  ].map((bar) => (
                    <div key={bar.name} className="space-y-1">
                      <div className="flex justify-between text-[#969BAA]">
                        <span>{bar.name}</span>
                        <span>Driver</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#202431]">
                        <div
                          className="h-full rounded-full"
                          style={{ width: bar.w, backgroundColor: bar.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Product Overview & Features */}
        <section className="mt-20">
          <div className="mb-8">
            <h2 className="text-xl font-semibold tracking-tight text-[#F5F6FA]">
              Built for Modern Reliability Teams
            </h2>
            <p className="mt-1 text-sm text-[#969BAA]">
              Unified telemetry diagnostics, anomaly detection, and explainable ML in one dark workspace.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="rounded-xl border border-[#262A38] bg-[#1A1D27] p-5 transition-colors hover:border-[#343A4E]"
                >
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border ${feat.accent}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-[#F5F6FA]">{feat.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#969BAA]">
                    {feat.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* How It Works */}
        <section className="mt-16 rounded-xl border border-[#262A38] bg-[#151720] p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-[#F5F6FA]">How It Works</h2>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {WORKFLOW_STEPS.map((item) => (
              <div key={item.step} className="rounded-lg border border-[#262A38] bg-[#1A1D27] p-4">
                <span className="font-mono text-xs font-semibold text-[#27D7C5]">{item.step}</span>
                <h3 className="mt-2 text-sm font-semibold text-[#F5F6FA]">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#969BAA]">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
