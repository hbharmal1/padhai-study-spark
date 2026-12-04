"use client";

import { useState, useEffect, type FormEvent, type KeyboardEvent } from "react";
import { Loader2, Mail, ArrowLeft, AlertCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

interface AuthOtpFormProps {
  mode: "signup" | "login";
  onSwitchMode: () => void;
  onSuccess: () => void;
}

const OTP_LENGTH = 6;

export function AuthOtpForm({ mode, onSwitchMode, onSuccess }: AuthOtpFormProps) {
  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState(Array(OTP_LENGTH).fill(""));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpFocusedIndex, setOtpFocusedIndex] = useState(0);

  const [supabase, setSupabase] = useState<import("@supabase/supabase-js").SupabaseClient | null>(null);

  useEffect(() => {
    import("@/integrations/supabase/client").then((m) => setSupabase(m.supabase));
  }, []);

  const handleEmailSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setError(null);
    if (!email.trim() || !email.includes("@")) {
      return setError("Enter a valid email address.");
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          shouldCreateUser: mode === "signup",
        },
      });
      if (error) {
        if (mode === "login" && error.message.includes("User not found")) {
          setError("No account found with this email. Switch to Sign up?");
        } else if (mode === "signup" && error.message.includes("already registered")) {
          setError("An account with this email already exists. Switch to Log in?");
        } else {
          setError(error.message);
        }
        return;
      }
      setStep("otp");
      setResendCooldown(60);
      startResendTimer();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleOtpSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setError(null);
    const code = otp.join("");
    if (code.length !== OTP_LENGTH) {
      return setError("Enter the 6-digit code.");
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: code,
        type: "email",
      });
      if (error) {
        if (error.message.includes("expired")) {
          setError("Code expired. Request a new one.");
        } else if (error.message.includes("invalid")) {
          setError("Invalid code. Please try again.");
        } else {
          setError(error.message);
        }
        return;
      }
      onSuccess();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || !supabase) return;
    setError(null);
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: mode === "signup" },
      });
      if (error) {
        setError(error.message);
        return;
      }
      setResendCooldown(60);
      startResendTimer();
      setOtp(Array(OTP_LENGTH).fill(""));
      setOtpFocusedIndex(0);
    } catch {
      setError("Could not resend code. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const startResendTimer = () => {
    const interval = setInterval(() => {
      setResendCooldown((c) => {
        if (c <= 1) {
          clearInterval(interval);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
  };

  const handleOtpChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const nextOtp = [...otp];
    nextOtp[index] = value.slice(0, 1);
    setOtp(nextOtp);
    if (value && index < OTP_LENGTH - 1) {
      setOtpFocusedIndex(index + 1);
    }
  };

  const handleOtpKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace" && !otp[index] && index > 0) {
      setOtpFocusedIndex(index - 1);
    }
    if (event.key === "ArrowLeft" && index > 0) {
      setOtpFocusedIndex(index - 1);
    }
    if (event.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      setOtpFocusedIndex(index + 1);
    }
  };

  const handleOtpPaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const text = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    const nextOtp = text.split("").map((d, i) => (i < OTP_LENGTH ? d : ""));
    while (nextOtp.length < OTP_LENGTH) nextOtp.push("");
    setOtp(nextOtp);
    setOtpFocusedIndex(Math.min(text.length, OTP_LENGTH - 1));
  };

  const goBackToEmail = () => {
    setStep("email");
    setError(null);
    setOtp(Array(OTP_LENGTH).fill(""));
    setOtpFocusedIndex(0);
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

      <form onSubmit={step === "email" ? handleEmailSubmit : handleOtpSubmit} className="space-y-4" noValidate>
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
                onChange={(e) => setEmail(e.target.value)}
                className="pl-10 bg-card"
                disabled={busy}
                required
              />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              {busy ? <Loader2 className="animate-spin size-4" /> : "Continue with email"}
            </Button>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted-foreground text-center">
              Enter the 6-digit code sent to <strong>{email}</strong>
            </p>
            <div className="flex gap-2 justify-center" role="group" aria-label="OTP code">
              {Array.from({ length: OTP_LENGTH }).map((_, i) => (
                <Input
                  key={i}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  autoComplete="one-time-code"
                  value={otp[i]}
                  onChange={(e) => handleOtpChange(i, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(i, e)}
                  onPaste={handleOtpPaste}
                  onFocus={() => setOtpFocusedIndex(i)}
                  className={cn(
                    "w-10 h-12 text-center text-2xl font-semibold",
                    otpFocusedIndex === i && "ring-2 ring-brand ring-offset-2"
                  )}
                  disabled={busy}
                  aria-label={`Digit ${i + 1}`}
                />
              ))}
            </div>
            <div className="flex items-center justify-between">
              <Button type="button" variant="ghost" size="sm" onClick={goBackToEmail} disabled={busy}>
                <ArrowLeft className="size-4 mr-1" /> Change email
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={handleResend} disabled={busy || resendCooldown > 0}>
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
              </Button>
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              {busy ? <Loader2 className="animate-spin size-4" /> : "Verify & Continue"}
            </Button>
          </>
        )}
      </form>

      <div className="mt-6 text-center">
        <p className="text-sm text-muted-foreground">
          {mode === "signup" ? "Already have an account?" : "Don't have an account?"}{" "}
          <button
            type="button"
            onClick={() => {
              setStep("email");
              setError(null);
              onSwitchMode();
            }}
            className="text-brand font-medium hover:underline focus:outline-none"
            disabled={busy}
          >
            {mode === "signup" ? "Log in" : "Sign up"}
          </button>
        </p>
      </div>
    </div>
  );
}