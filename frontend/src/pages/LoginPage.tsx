import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertCircle, CheckCircle2, Shield } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { useAuth } from "@/context/AuthContext";
import { authService } from "@/lib/auth";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [authError, setAuthError] = useState<string | null>(null);

  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetStatus, setResetStatus] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);

  const from =
    (location.state as { from?: { pathname: string } } | null)?.from?.pathname || "/dashboard";

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setAuthError(null);
    const { error } = await signIn(values.email, values.password);
    if (error) {
      setAuthError(error);
      return;
    }
    navigate(from, { replace: true });
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetStatus(null);
    setResetBusy(true);
    try {
      const res = await authService.forgotPassword(resetEmail);
      setResetStatus(res.message);
      if (res.dev_reset_token) {
        setResetToken(res.dev_reset_token);
      }
    } catch (err) {
      setResetError(err instanceof Error ? err.message : "Could not initiate password reset");
    } finally {
      setResetBusy(false);
    }
  };

  const handleCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetBusy(true);
    try {
      const res = await authService.resetPassword(resetToken, newPassword);
      setResetStatus(res.message);
      setResetToken("");
      setNewPassword("");
    } catch (err) {
      setResetError(err instanceof Error ? err.message : "Password reset failed");
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#101116] px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#5865F2]/15 text-[#5865F2] ring-1 ring-[#5865F2]/30">
              <Shield className="h-5 w-5" />
            </div>
            <span className="text-lg font-semibold text-[#F5F6FA]">
              RootCause <span className="text-[#27D7C5]">AI</span>
            </span>
          </Link>
          <h1 className="mt-4 text-xl font-semibold text-[#F5F6FA]">Sign in to your workspace</h1>
          <p className="mt-1 text-xs text-[#969BAA]">
            Access incident diagnostics, anomaly telemetry, and SHAP explanations
          </p>
        </div>

        <Card>
          <CardBody>
            {authError && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#EC5A9D]/35 bg-[#EC5A9D]/10 p-3 text-xs text-[#EC5A9D]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div>
                <label htmlFor="email" className="mb-1.5 block text-xs font-medium text-[#F5F6FA]">
                  Work Email
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="sre@company.com"
                  className="input-field"
                  {...register("email")}
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-[#EC5A9D]">{errors.email.message}</p>
                )}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="password" className="block text-xs font-medium text-[#F5F6FA]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setResetOpen(true)}
                    className="text-[11px] font-medium text-[#27D7C5] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="input-field"
                  {...register("password")}
                />
                {errors.password && (
                  <p className="mt-1 text-xs text-[#EC5A9D]">{errors.password.message}</p>
                )}
              </div>

              <Button type="submit" className="w-full" loading={isSubmitting}>
                Sign in
              </Button>
            </form>

            <p className="mt-4 text-center text-xs text-[#969BAA]">
              Need an operator account?{" "}
              <Link to="/register" className="font-medium text-[#27D7C5] hover:underline">
                Register
              </Link>
            </p>
          </CardBody>
        </Card>
      </div>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset Account Password"
        description="Generate a short-lived reset token and set a new password"
      >
        <div className="space-y-4">
          {resetError && (
            <div className="flex items-start gap-2 rounded-lg border border-[#EC5A9D]/35 bg-[#EC5A9D]/10 p-2.5 text-xs text-[#EC5A9D]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{resetError}</span>
            </div>
          )}
          {resetStatus && (
            <div className="flex items-start gap-2 rounded-lg border border-[#27D7C5]/35 bg-[#27D7C5]/10 p-2.5 text-xs text-[#27D7C5]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{resetStatus}</span>
            </div>
          )}

          <form onSubmit={handleRequestReset} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs text-[#F5F6FA]">Account Email</label>
              <input
                type="email"
                className="input-field"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="sre@company.com"
                required
              />
            </div>
            <Button type="submit" variant="secondary" size="sm" loading={resetBusy}>
              Request Reset Token
            </Button>
          </form>

          <form onSubmit={handleCompleteReset} className="space-y-3 border-t border-[#262A38] pt-4">
            <div>
              <label className="mb-1 block text-xs text-[#F5F6FA]">Reset Token</label>
              <input
                type="text"
                className="input-field font-mono"
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="Paste reset token"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#F5F6FA]">New Password</label>
              <input
                type="password"
                className="input-field"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                minLength={8}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setResetOpen(false)}>
                Close
              </Button>
              <Button type="submit" variant="cyan" loading={resetBusy}>
                Update Password
              </Button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}
