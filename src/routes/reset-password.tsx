import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { AlertCircle, Loader2, Mail, Lock, Eye, EyeOff } from "lucide-react";
import { useState, type FormEvent, type ChangeEvent } from "react";

import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

const PASSWORD_MIN_LENGTH = 8;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type ResetPasswordSearch = {
  token?: string;
  type?: string;
};

export const Route = createFileRoute("/reset-password")({
  validateSearch: (s: Record<string, unknown>): ResetPasswordSearch => {
    return {
      ...(typeof s["token"] === "string" ? { token: s["token"] } : {}),
      ...(typeof s["type"] === "string" ? { type: s["type"] } : {}),
    };
  },
  beforeLoad: ({ context }) => {
    if (context.session) throw redirect({ to: "/dashboard" });
  },
  head: () => ({
    meta: [
      { title: "Reset password — PadhAI" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const hasToken = !!search.token && search.type === "recovery";

  const [step, setStep] = useState<"email" | "password">(hasToken ? "password" : "email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [supabase, setSupabase] = useState<import("@supabase/supabase-js").SupabaseClient | null>(null);

  useState(() => {
    import("@/integrations/supabase/client").then((m) => setSupabase(m.supabase));
  }, []);

  const validateEmail = (value: string): string | null => {
    if (!value.trim()) return "Email is required.";
    if (!EMAIL_REGEX.test(value)) return "Enter a valid email address.";
    return null;
  };

  const validatePassword = (value: string): string | null => {
    if (!value) return "Password is required.";
    if (value.length < PASSWORD_MIN_LENGTH) return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
    return null;
  };

  const validateConfirmPassword = (value: string): string | null => {
    if (value !== password) return "Passwords do not match.";
    return null;
  };

  const handleEmailChange = (e: ChangeEvent<HTMLInputElement>) => {
    setEmail(e.target.value);
    setError(null);
    setSuccess(null);
  };

  const handlePasswordChange = (e: ChangeEvent<HTMLInputElement>) => {
    setPassword(e.target.value);
    setError(null);
  };

  const handleConfirmPasswordChange = (e: ChangeEvent<HTMLInputElement>) => {
    setConfirmPassword(e.target.value);
    setError(null);
  };

  const handleEmailSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) return;

    const emailError = validateEmail(email);
    if (emailError) return setError(emailError);

    setBusy(true);
    setError(null);
    setSuccess(null);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) {
        setError(error.message);
        return;
      }
      setSuccess("Check your email for a password reset link. It expires in 1 hour.");
      setStep("email");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) return;

    const passwordError = validatePassword(password);
    if (passwordError) return setError(passwordError);

    const confirmError = validateConfirmPassword(confirmPassword);
    if (confirmError) return setError(confirmError);

    setBusy(true);
    setError(null);

    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        if (error.message.includes("expired") || error.message.includes("invalid")) {
          setError("Reset link expired or invalid. Please request a new one.");
          setStep("email");
          return;
        }
        setError(error.message);
        return;
      }
      setSuccess("Password updated. Redirecting to sign in…");
      setTimeout(() => {
        void navigate({ to: "/auth", replace: true });
      }, 1500);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background bg-hero">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="rounded-md">
          <Logo />
        </Link>
        <ThemeToggle />
      </header>
      <main id="main" className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-elegant sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {step === "email" ? "Reset your password" : "Set new password"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {step === "email"
              ? "Enter your email and we'll send you a reset link."
              : "Your reset link is valid for 1 hour. Choose a strong password."}
          </p>

          {error ? (
            <Alert variant="destructive" className="mt-5">
              <AlertCircle aria-hidden="true" className="size-4" />
              <AlertTitle>Error</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : success ? (
            <Alert className="mt-5" variant="default">
              <AlertCircle aria-hidden="true" className="size-4" />
              <AlertTitle>Success</AlertTitle>
              <AlertDescription>{success}</AlertDescription>
            </Alert>
          ) : null}

          <form onSubmit={step === "email" ? handleEmailSubmit : handlePasswordSubmit} className="mt-6 space-y-4" noValidate>
            {step === "email" ? (
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={handleEmailChange}
                    className="pl-10 bg-card"
                    disabled={busy}
                    required
                  />
                </div>
                <Button type="submit" size="lg" className="w-full" disabled={busy}>
                  {busy ? <Loader2 className="animate-spin size-4" /> : "Send reset link"}
                </Button>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="password">New password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden="true" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      inputMode="text"
                      autoComplete="new-password"
                      placeholder="••••••••"
                      value={password}
                      onChange={handlePasswordChange}
                      className="pl-10 pr-10 bg-card"
                      disabled={busy}
                      required
                    />
                    <button
                      type="button"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground">At least {PASSWORD_MIN_LENGTH} characters</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm-password">Confirm password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden="true" />
                    <Input
                      id="confirm-password"
                      type={showConfirmPassword ? "text" : "password"}
                      inputMode="text"
                      autoComplete="new-password"
                      placeholder="••••••••"
                      value={confirmPassword}
                      onChange={handleConfirmPasswordChange}
                      className="pl-10 pr-10 bg-card"
                      disabled={busy}
                      required
                    />
                    <button
                      type="button"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                    >
                      {showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
                <Button type="submit" size="lg" className="w-full" disabled={busy}>
                  {busy ? <Loader2 className="animate-spin size-4" /> : "Update password"}
                </Button>
              </>
            )}
          </form>

          <div className="mt-6 text-center">
            <p className="text-sm text-muted-foreground">
              <Link to="/auth" className="text-brand font-medium hover:underline">
                Back to sign in
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}