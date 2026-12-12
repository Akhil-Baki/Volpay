import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Globe,
  Image as ImageIcon,
  Lock,
  Mail,
  User as UserIcon,
} from "lucide-react";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { FormField, Input, PasswordInput, Select } from "@/components/ui/FormPrimitives";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { apiRequest } from "@/services/api";
import type { AuthResponse, User, Workspace } from "@/types";

const BUSINESS_TYPES = [
  "Freelancer",
  "Design agency",
  "Software agency",
  "Marketing agency",
  "Consultant",
  "Other",
];

const STEP_LABELS = ["Account", "Workspace", "Profile", "Ready"];

function passwordStrength(password: string): { score: number; label: string; color: string } {
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  if (score <= 1) return { score, label: "Weak", color: "bg-rose-500" };
  if (score === 2) return { score, label: "Fair", color: "bg-amber-500" };
  if (score === 3) return { score, label: "Good", color: "bg-indigo-500" };
  return { score, label: "Strong", color: "bg-emerald-500" };
}

export function MorphingOnboardingWizard() {
  const navigate = useNavigate();
  const { user, workspace, setSession } = useAuth();
  const { toast } = useToast();

  const initialStep = useMemo(() => {
    if (!user) return 1;
    if (user.onboarding_completed) return 4;
    return Math.min(Math.max(user.onboarding_step || 2, 2), 4);
  }, [user]);

  const [step, setStep] = useState<number>(initialStep);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1 — Account (never persisted to browser storage)
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Step 2 — Workspace
  const [workspaceName, setWorkspaceName] = useState(workspace?.name || "");
  const [businessType, setBusinessType] = useState(workspace?.business_type || "Freelancer");
  const [website, setWebsite] = useState(workspace?.website || "");
  const [billingCountry, setBillingCountry] = useState(workspace?.billing_country || "IN");

  // Step 3 — Profile
  const [profileName, setProfileName] = useState(user?.full_name || "");
  const [jobTitle, setJobTitle] = useState(user?.job_title || "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || "");

  useEffect(() => {
    if (user) {
      setFullName((prev) => prev || user.full_name);
      setProfileName((prev) => prev || user.full_name);
      setEmail((prev) => prev || user.email);
      if (user.onboarding_completed && step < 4) {
        setStep(4);
      } else if (!user.onboarding_completed && step === 1) {
        setStep(Math.max(user.onboarding_step || 2, 2));
      }
    }
    if (workspace) {
      setWorkspaceName((prev) => prev || workspace.name);
      setBusinessType((prev) => prev || workspace.business_type);
      setWebsite((prev) => prev || workspace.website || "");
      setBillingCountry((prev) => prev || workspace.billing_country || "IN");
    }
  }, [user, workspace]);

  const strength = passwordStrength(password);

  async function handleContinue() {
    setError(null);
    setSubmitting(true);
    try {
      if (step === 1) {
        if (!fullName.trim() || fullName.trim().length < 2) {
          throw new Error("Please enter your full name.");
        }
        if (!email.includes("@")) {
          throw new Error("Please enter a valid work email address.");
        }
        if (password.length < 8) {
          throw new Error("Password must be at least 8 characters long.");
        }
        if (password !== confirmPassword) {
          throw new Error("Passwords do not match.");
        }
        const res = await apiRequest<AuthResponse>("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({ full_name: fullName.trim(), email: email.trim(), password }),
        });
        setSession({ user: res.user, workspace: res.workspace });
        setProfileName(res.user.full_name);
        setPassword("");
        setConfirmPassword("");
        setStep(2);
      } else if (step === 2) {
        if (!workspaceName.trim() || workspaceName.trim().length < 2) {
          throw new Error("Please enter a workspace name.");
        }
        const res = await apiRequest<AuthResponse>("/api/auth/onboarding/workspace", {
          method: "POST",
          body: JSON.stringify({
            workspace_name: workspaceName.trim(),
            business_type: businessType,
            website: website.trim() || null,
            billing_country: billingCountry,
          }),
        });
        setSession({ user: res.user, workspace: res.workspace });
        setStep(3);
      } else if (step === 3) {
        if (!profileName.trim() || profileName.trim().length < 2) {
          throw new Error("Please enter your full name.");
        }
        const res = await apiRequest<{ user: User; workspace: Workspace | null }>("/api/auth/onboarding/profile", {
          method: "POST",
          body: JSON.stringify({
            full_name: profileName.trim(),
            job_title: jobTitle.trim() || null,
            avatar_url: avatarUrl.trim() || null,
            complete_onboarding: true,
          }),
        });
        setSession({ user: res.user, workspace: res.workspace });
        toast("Workspace is ready!", "success");
        setStep(4);
      } else if (step === 4) {
        navigate("/dashboard");
      }
    } catch (err: any) {
      setError(err?.message || "Something went wrong. Please check your details.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleBack() {
    setError(null);
    if (step === 3) setStep(2);
    else if (step === 2 && !user) setStep(1);
    else if (step === 4) setStep(3);
  }

  const progressHeader = (
    <div className="mb-5">
      <div className="grid grid-cols-4 gap-2 mb-2.5">
        {[1, 2, 3, 4].map((idx) => (
          <div key={idx} className="h-1.5 rounded-full bg-[#E8EAF0] dark:bg-slate-800 overflow-hidden">
            <motion.div
              className="h-full rounded-full bg-[#635BFF]"
              initial={false}
              animate={{ width: idx <= step ? "100%" : "0%" }}
              transition={{ duration: 0.25, ease: "easeOut" }}
            />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between text-xs text-[#737789] dark:text-slate-400">
        <span>
          Step <strong className="text-[#171923] dark:text-white">{step}</strong> of 4
        </span>
        <span className="font-medium text-[#171923] dark:text-slate-200">{STEP_LABELS[step - 1]}</span>
      </div>
    </div>
  );

  return (
    <AuthLayout maxWidthClass="max-w-[470px]" topSlot={progressHeader}>
      <motion.div
        layout
        transition={{ duration: 0.22, ease: "easeOut" }}
        className="rounded-[14px] border border-[#E8EAF0] dark:border-slate-800 bg-white dark:bg-[#131622] p-7 shadow-card"
      >
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="space-y-4"
            >
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-[#171923] dark:text-white">
                  Create your account
                </h1>
                <p className="mt-1 text-sm text-[#737789] dark:text-slate-400">
                  Start managing client projects and connect Claude in minutes.
                </p>
              </div>

              <div className="space-y-3.5">
                <FormField label="Full Name" htmlFor="reg-name">
                  <Input
                    id="reg-name"
                    type="text"
                    autoComplete="name"
                    leftIcon={<UserIcon className="h-4 w-4" />}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Akhil Verma"
                  />
                </FormField>

                <FormField label="Work Email" htmlFor="reg-email">
                  <Input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    leftIcon={<Mail className="h-4 w-4" />}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@studio.com"
                  />
                </FormField>

                <FormField label="Password" htmlFor="reg-password">
                  <PasswordInput
                    id="reg-password"
                    autoComplete="new-password"
                    leftIcon={<Lock className="h-4 w-4" />}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                  />
                  {password && (
                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex-1 flex gap-1">
                        {[1, 2, 3, 4].map((n) => (
                          <div
                            key={n}
                            className={`h-1 flex-1 rounded-full ${
                              n <= strength.score ? strength.color : "bg-[#E8EAF0] dark:bg-slate-800"
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-xs font-medium text-[#737789]">{strength.label}</span>
                    </div>
                  )}
                </FormField>

                <FormField label="Confirm Password" htmlFor="reg-confirm">
                  <PasswordInput
                    id="reg-confirm"
                    autoComplete="new-password"
                    leftIcon={<Lock className="h-4 w-4" />}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                  />
                </FormField>
              </div>

              <p className="text-xs text-[#737789] dark:text-slate-400">
                By creating an account you agree to our{" "}
                <a href="#terms" onClick={(e) => e.preventDefault()} className="text-[#635BFF] hover:underline">
                  Terms
                </a>{" "}
                and{" "}
                <a href="#privacy" onClick={(e) => e.preventDefault()} className="text-[#635BFF] hover:underline">
                  Privacy Policy
                </a>
                .
              </p>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step-2"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="space-y-4"
            >
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-[#171923] dark:text-white">
                  Create your workspace.
                </h1>
                <p className="mt-1 text-sm text-[#737789] dark:text-slate-400">
                  Your workspace isolates all clients, projects, portals, and Claude MCP operations.
                </p>
              </div>

              <div className="space-y-3.5">
                <FormField label="Workspace Name" htmlFor="ws-name">
                  <Input
                    id="ws-name"
                    type="text"
                    leftIcon={<Building2 className="h-4 w-4" />}
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    placeholder="Akhil's Creative Studio"
                  />
                </FormField>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#737789] dark:text-slate-400 mb-1.5">
                    Business Type
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {BUSINESS_TYPES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setBusinessType(cat)}
                        className={`h-10 rounded-[10px] border px-3 text-left text-sm font-medium transition ${
                          businessType === cat
                            ? "border-[#635BFF] bg-[#EEF0FF] text-[#635BFF] dark:bg-[#635BFF]/20 dark:text-indigo-300"
                            : "border-[#E8EAF0] dark:border-slate-700 text-[#171923] dark:text-slate-200 hover:bg-[#F8F9FC] dark:hover:bg-slate-800"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormField label="Billing Region" htmlFor="ws-country">
                    <Select
                      id="ws-country"
                      value={billingCountry}
                      onChange={(e) => setBillingCountry(e.target.value)}
                    >
                      <option value="IN">India (INR ₹)</option>
                      <option value="US">United States (USD $)</option>
                      <option value="GB">United Kingdom (USD $)</option>
                      <option value="SG">Singapore (USD $)</option>
                      <option value="CA">Canada (USD $)</option>
                      <option value="AU">Australia (USD $)</option>
                    </Select>
                  </FormField>
                  <FormField label="Website (Optional)" htmlFor="ws-website">
                    <Input
                      id="ws-website"
                      type="url"
                      leftIcon={<Globe className="h-4 w-4" />}
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      placeholder="https://studio.com"
                    />
                  </FormField>
                </div>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step-3"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="space-y-4"
            >
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-[#171923] dark:text-white">
                  Complete your profile
                </h1>
                <p className="mt-1 text-sm text-[#737789] dark:text-slate-400">
                  This helps personalize your dashboard and activity timeline.
                </p>
              </div>

              <div className="space-y-3.5">
                <FormField label="Full Name" htmlFor="prof-name">
                  <Input
                    id="prof-name"
                    type="text"
                    leftIcon={<UserIcon className="h-4 w-4" />}
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder="Akhil Verma"
                  />
                </FormField>

                <FormField label="Job Title" htmlFor="prof-title">
                  <Input
                    id="prof-title"
                    type="text"
                    leftIcon={<Briefcase className="h-4 w-4" />}
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="Founder & Design Director"
                  />
                </FormField>

                <FormField label="Profile Picture URL (Optional)" htmlFor="prof-avatar">
                  <Input
                    id="prof-avatar"
                    type="url"
                    leftIcon={<ImageIcon className="h-4 w-4" />}
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </FormField>
              </div>
            </motion.div>
          )}

          {step === 4 && (
            <motion.div
              key="step-4"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="space-y-5 text-center py-2"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-[#171923] dark:text-white">
                  You&apos;re ready to get things done.
                </h1>
                <p className="mt-1.5 text-sm text-[#737789] dark:text-slate-400">
                  Your ClientFlow workspace is live and ready for projects, portals, and Claude MCP.
                </p>
              </div>

              <div className="rounded-[12px] border border-[#E8EAF0] dark:border-slate-800 bg-[#F8F9FC] dark:bg-[#0F121D] p-4 text-left space-y-2.5 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-[#737789]">Workspace</span>
                  <span className="font-medium text-[#171923] dark:text-white truncate">
                    {workspace?.name || workspaceName}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#737789]">Account</span>
                  <span className="font-medium text-[#171923] dark:text-white truncate">
                    {user?.full_name || profileName}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#737789]">Email</span>
                  <span className="font-medium text-[#171923] dark:text-white truncate">{user?.email || email}</span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {error && (
          <div className="mt-4 rounded-[10px] border border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Footer actions */}
        <div className="mt-6 flex items-center justify-between gap-3 pt-4 border-t border-[#E8EAF0] dark:border-slate-800">
          {step > 1 && !(step === 2 && user) ? (
            <button type="button" onClick={handleBack} className="cf-btn-secondary">
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
          ) : (
            <p className="text-xs sm:text-sm text-[#737789] dark:text-slate-400">
              Already have an account?{" "}
              <Link to="/login" className="font-medium text-[#635BFF] hover:underline">
                Sign in
              </Link>
            </p>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={handleContinue}
            className="cf-btn-primary shrink-0"
          >
            {submitting ? "Saving..." : step === 4 ? "Go to Dashboard" : "Continue"}
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </div>
      </motion.div>
    </AuthLayout>
  );
}
