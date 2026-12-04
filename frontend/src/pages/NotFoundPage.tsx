import { Link } from "react-router-dom";
import { ArrowLeft, Compass } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#101116] px-4 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#262A38] bg-[#1A1D27] text-[#27D7C5]">
        <Compass className="h-6 w-6" />
      </div>
      <p className="mt-4 font-mono text-xs uppercase tracking-widest text-[#27D7C5]">Error 404</p>
      <h1 className="mt-2 text-2xl font-semibold text-[#F5F6FA]">Route not found</h1>
      <p className="mt-2 max-w-md text-sm text-[#969BAA]">
        The requested telemetry view or incident route does not exist in this workspace.
      </p>
      <div className="mt-6 flex gap-3">
        <Link to="/dashboard">
          <Button variant="primary">
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Button>
        </Link>
        <Link to="/">
          <Button variant="secondary">Landing Page</Button>
        </Link>
      </div>
    </div>
  );
}
