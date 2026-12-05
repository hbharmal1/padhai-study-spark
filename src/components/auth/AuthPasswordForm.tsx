"use client";

import { useState, type FormEvent, type ChangeEvent } from "react";
import { Loader2, Mail, Lock, Eye, EyeOff, AlertCircle, ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

interface AuthPasswordFormProps {
  mode: "signup" | "login";
  onSwitchMode: () => void;
  onSwitchToOtp: () => void;
  onSuccess: () => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN_LENGTH = 8;

export function AuthPasswordForm({ mode, onSwitchMode, onSwitchToOtp, onSuccess }: AuthPasswordFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
    if (mode === "signup" && value !== password) return "Passwords do not match.";
    return null;
  };

  const handleEmailChange = (e: ChangeEvent<HTMLInputElement>) => {
    setEmail(e.target.value);
    if (error) setError(null);
  };

  const handlePasswordChange = (e: ChangeEvent<HTMLInputElement>) => {
    setPassword(e.target.value);
    if (error) setError(null);
  };

  const handleConfirmPasswordChange = (e: ChangeEvent<HTMLInputElement>) => {
    setConfirmPassword(e.target.value);
    if (error) setError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) return;

    const emailError = validateEmail(email);
    if (emailError) return setError(emailError);

    const passwordError = validatePassword(password);
    if (passwordError) return setError(passwordError);

    if (mode === "signup") {
      const confirmError = validateConfirmPassword(confirmPassword);
      if (confirmError) return setError(confirmError);
    }

    setBusy(true);
    setError(null);

    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) {
          if (error.message.includes("already registered") || error.message.includes("already exists")) {
            setError("An account with this email already exists. Try logging in.");
          } else if (error.message.includes("weak_password")) {
            setError("Password is too weak. Use at least 8 characters with mixed case and numbers.");
          } else {
            setError(error.message);
          }
          return;
        }
        // Email confirmation sent - show success message
        setError("Check your email to confirm your account. Then sign in.");
        return;
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          if (error.message.includes("Invalid login credentials") || error.message.includes("wrong password")) {
            setError("Wrong email or password. Please try again.");
          } else if (error.message.includes("Email not confirmed")) {
            setError("Please confirm your email first. Check your inbox.");
          } else {
            setError(error.message);
          }
          return;
        }
        onSuccess();
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = () => {
    // Navigate to reset password page
    window.location.href = "/reset-password";
  };

  return (
    <div className="w-full max-w-md mx-auto">
      {error ? (
        <Alert variant="destructive" className="mb-5">
          <AlertCircle aria-hidden="true" className="size-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              inputMode="text"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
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
          {mode === "signup" && (
            <p className="text-xs text-muted-foreground">At least {PASSWORD_MIN_LENGTH} characters</p>
          )}
        </div>

        {mode === "signup" && (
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
        )}

        <div className="flex items-center justify-between">
          <Button type="button" variant="ghost" size="sm" onClick={onSwitchToOtp} disabled={busy}>
            <ArrowLeft className="size-4 mr-1" /> Sign in with a code instead
          </Button>
          {mode === "login" && (
            <Button type="button" variant="ghost" size="sm" onClick={handleForgotPassword} disabled={busy}>
              Forgot password?
            </Button>
          )}
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? <Loader2 className="animate-spin size-4" /> : mode === "signup" ? "Create account" : "Sign in"}
        </Button>
      </form>

      <div className="mt-6 text-center">
        <p className="text-sm text-muted-foreground">
          {mode === "signup" ? "Already have an account?" : "Don't have an account?"}{" "}
          <button
            type="button"
            onClick={() => {
              setError(null);
              onSwitchMode();
            }}
            className="text-brand font-medium hover:underline focus:outline-none"
            disabled={busy}
          >
            {mode === "signup" ? "Sign in" : "Sign up"}
          </button>
        </p>
      </div>
    </div>
  );
}