import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { AlertCircle, Mail } from "lucide-react";
import { useState } from "react";

import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AuthPasswordForm } from "@/components/auth/AuthPasswordForm";
import { AuthOtpForm } from "@/components/auth/AuthOtpForm";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { AuthDivider } from "@/components/auth/AuthDivider";

type AuthSearch = {
  mode?: "signup";
  error?: string;
  error_description?: string;
};

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): AuthSearch => {
    const error = s["error"];
    const description = s["error_description"];
    return {
      ...(s["mode"] === "signup" ? { mode: "signup" as const } : {}),
      ...(typeof error === "string" ? { error } : {}),
      ...(typeof description === "string" ? { error_description: description } : {}),
    };
  },
  beforeLoad: ({ context }) => {
    if (context.session) throw redirect({ to: "/dashboard" });
  },
  head: () => ({
    meta: [
      { title: "Log in or sign up — PadhAI" },
      { name: "description", content: "Log in to PadhAI or create a free account with email or Google." },
      { property: "og:title", content: "Log in or sign up — PadhAI" },
      { property: "og:description", content: "Log in to PadhAI or create a free account with email or Google." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const mode = search.mode === "signup" ? "signup" : "login";
  const [useOtp, setUseOtp] = useState(false);

  const errorMessage = search.error
    ? search.error === "access_denied"
      ? "This account isn't allowed to sign in."
      : (search.error_description ?? "Something interrupted the sign-in. Please try again.")
    : null;

  const handleSuccess = async () => {
    // The auth state change will be detected by the root component
    // and will redirect to dashboard automatically
    await navigate({ to: "/dashboard", replace: true });
  };

  const handleSwitchMode = () => {
    setUseOtp(false);
    void navigate({
      search: mode === "signup" ? {} : { mode: "signup" },
      replace: true,
    });
  };

  const handleSwitchToOtp = () => {
    setUseOtp(true);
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
            {mode === "signup" ? "Create your PadhAI account" : "Welcome back"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Content daalo, gyaan nikalo.</p>

          {errorMessage ? (
            <Alert variant="destructive" className="mt-5">
              <AlertCircle aria-hidden="true" className="size-4" />
              <AlertTitle>Sign-in did not complete</AlertTitle>
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}

          <GoogleAuthButton />

          <AuthDivider />

          {useOtp ? (
            <AuthOtpForm mode={mode} onSwitchMode={handleSwitchMode} onSuccess={handleSuccess} />
          ) : (
            <AuthPasswordForm
              mode={mode}
              onSwitchMode={handleSwitchMode}
              onSwitchToOtp={handleSwitchToOtp}
              onSuccess={handleSuccess}
            />
          )}
        </div>
      </main>
    </div>
  );
}