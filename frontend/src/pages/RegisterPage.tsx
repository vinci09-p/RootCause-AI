import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertCircle, Shield } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { useAuth } from "@/context/AuthContext";

const registerSchema = z
  .object({
    fullName: z.string().min(2, "Full name must be at least 2 characters"),
    email: z.string().email("Enter a valid email address"),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setErrorMsg(null);
    const { error } = await signUp(values.email, values.password, values.fullName);
    if (error) {
      setErrorMsg(error);
      return;
    }
    navigate("/dashboard", { replace: true });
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
          <h1 className="mt-4 text-xl font-semibold text-[#F5F6FA]">Create operator account</h1>
          <p className="mt-1 text-xs text-[#969BAA]">
            Provision isolated incident records and ML diagnosis pipelines
          </p>
        </div>

        <Card>
          <CardBody>
            {errorMsg && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#EC5A9D]/35 bg-[#EC5A9D]/10 p-3 text-xs text-[#EC5A9D]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div>
                <label htmlFor="fullName" className="mb-1.5 block text-xs font-medium text-[#F5F6FA]">
                  Full Name
                </label>
                <input
                  id="fullName"
                  type="text"
                  placeholder="Alex Mercer"
                  className="input-field"
                  {...register("fullName")}
                />
                {errors.fullName && (
                  <p className="mt-1 text-xs text-[#EC5A9D]">{errors.fullName.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="reg-email" className="mb-1.5 block text-xs font-medium text-[#F5F6FA]">
                  Work Email
                </label>
                <input
                  id="reg-email"
                  type="email"
                  placeholder="sre@company.com"
                  className="input-field"
                  {...register("email")}
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-[#EC5A9D]">{errors.email.message}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-password"
                  className="mb-1.5 block text-xs font-medium text-[#F5F6FA]"
                >
                  Password
                </label>
                <input
                  id="reg-password"
                  type="password"
                  placeholder="Minimum 8 characters"
                  className="input-field"
                  {...register("password")}
                />
                {errors.password && (
                  <p className="mt-1 text-xs text-[#EC5A9D]">{errors.password.message}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="confirmPassword"
                  className="mb-1.5 block text-xs font-medium text-[#F5F6FA]"
                >
                  Confirm Password
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  placeholder="Re-enter password"
                  className="input-field"
                  {...register("confirmPassword")}
                />
                {errors.confirmPassword && (
                  <p className="mt-1 text-xs text-[#EC5A9D]">{errors.confirmPassword.message}</p>
                )}
              </div>

              <Button type="submit" className="w-full" loading={isSubmitting}>
                Create Account
              </Button>
            </form>

            <p className="mt-4 text-center text-xs text-[#969BAA]">
              Already have an account?{" "}
              <Link to="/login" className="font-medium text-[#27D7C5] hover:underline">
                Sign in
              </Link>
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
