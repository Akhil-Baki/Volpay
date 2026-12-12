import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Lock, Mail } from "lucide-react";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { FormField, Input, PasswordInput } from "@/components/ui/FormPrimitives";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";

export function LoginPage() {
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await login(email.trim(), password);
      toast(`Welcome back, ${res.user.full_name}`, "success");
      if (!res.user.onboarding_completed || !res.workspace) {
        navigate("/register");
      } else {
        navigate("/dashboard");
      }
    } catch (err: any) {
      setError(err?.message || "Invalid email or password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout maxWidthClass="max-w-[430px]">
      <div className="rounded-[14px] border border-[#E8EAF0] dark:border-slate-800 bg-white dark:bg-[#131622] p-7 shadow-card">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#171923] dark:text-white">
            Sign in to ClientFlow
          </h1>
          <p className="mt-1 text-sm text-[#737789] dark:text-slate-400">
            Enter your credentials to access your workspace.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <FormField label="Email" htmlFor="login-email">
            <Input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              leftIcon={<Mail className="h-4 w-4" />}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@studio.com"
            />
          </FormField>

          <FormField
            label="Password"
            htmlFor="login-password"
            action={
              <Link to="/forgot-password" className="text-xs font-medium text-[#635BFF] hover:underline">
                Forgot password?
              </Link>
            }
          >
            <PasswordInput
              id="login-password"
              required
              autoComplete="current-password"
              leftIcon={<Lock className="h-4 w-4" />}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
            />
          </FormField>

          {error && (
            <div className="rounded-[10px] border border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="w-full h-11 cf-btn-primary">
            {loading ? "Signing in..." : "Sign in"}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#E8EAF0] dark:border-slate-800 text-center text-sm text-[#737789] dark:text-slate-400">
          New to ClientFlow?{" "}
          <Link to="/register" className="font-medium text-[#635BFF] hover:underline">
            Create an account
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
