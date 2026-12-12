import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, KeyRound, Lock, Mail } from "lucide-react";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { FormField, Input, PasswordInput } from "@/components/ui/FormPrimitives";
import { apiRequest } from "@/services/api";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [stage, setStage] = useState<"request" | "reset" | "done">("request");
  const [devToken, setDevToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string; dev_reset_token?: string }>("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      if (res.dev_reset_token) {
        setDevToken(res.dev_reset_token);
        setToken(res.dev_reset_token);
      }
      setStage("reset");
    } catch (err: any) {
      setError(err?.message || "Failed to request password reset.");
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiRequest("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, new_password: newPassword }),
      });
      setStage("done");
    } catch (err: any) {
      setError(err?.message || "Failed to reset password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout maxWidthClass="max-w-[430px]">
      <div className="rounded-[14px] border border-[#E8EAF0] dark:border-slate-800 bg-white dark:bg-[#131622] p-7 shadow-card">
        {stage === "request" && (
          <>
            <h1 className="text-xl font-semibold text-[#171923] dark:text-white">Reset your password</h1>
            <p className="mt-1 text-sm text-[#737789] dark:text-slate-400">
              Enter your account email to generate a secure reset token.
            </p>
            <form onSubmit={handleRequest} className="mt-5 space-y-4">
              <FormField label="Work Email" htmlFor="forgot-email">
                <Input
                  id="forgot-email"
                  type="email"
                  required
                  leftIcon={<Mail className="h-4 w-4" />}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@studio.com"
                />
              </FormField>
              {error && <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}
              <button type="submit" disabled={loading} className="w-full h-11 cf-btn-primary">
                {loading ? "Sending..." : "Continue"}
              </button>
            </form>
          </>
        )}

        {stage === "reset" && (
          <>
            <h1 className="text-xl font-semibold text-[#171923] dark:text-white">Set a new password</h1>
            <p className="mt-1 text-sm text-[#737789] dark:text-slate-400">
              Enter the reset token and choose a new password.
            </p>
            {devToken && (
              <div className="mt-3 rounded-[10px] bg-[#EEF0FF] dark:bg-[#635BFF]/15 p-3 text-xs text-[#635BFF] dark:text-indigo-300 break-all">
                Development reset token pre-filled: <code>{devToken}</code>
              </div>
            )}
            <form onSubmit={handleReset} className="mt-5 space-y-4">
              <FormField label="Reset Token" htmlFor="reset-token">
                <Input
                  id="reset-token"
                  type="text"
                  required
                  leftIcon={<KeyRound className="h-4 w-4" />}
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste reset token"
                />
              </FormField>
              <FormField label="New Password" htmlFor="reset-password">
                <PasswordInput
                  id="reset-password"
                  required
                  minLength={8}
                  leftIcon={<Lock className="h-4 w-4" />}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                />
              </FormField>
              {error && <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}
              <button type="submit" disabled={loading} className="w-full h-11 cf-btn-primary">
                {loading ? "Updating..." : "Update password"}
              </button>
            </form>
          </>
        )}

        {stage === "done" && (
          <div className="text-center space-y-4 py-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-semibold text-[#171923] dark:text-white">Password updated</h1>
            <p className="text-sm text-[#737789] dark:text-slate-400">
              You can now sign in with your new password.
            </p>
            <Link to="/login" className="w-full h-11 cf-btn-primary">
              Back to Sign in
            </Link>
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-[#E8EAF0] dark:border-slate-800">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#737789] hover:text-[#171923] dark:hover:text-white transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Sign in
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
