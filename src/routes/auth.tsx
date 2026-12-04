import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { AlertCircle, Mail } from "lucide-react";

import { Wordmark } from "@/components/brand/wordmark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthActions } from "@/hooks/use-auth-actions";

type AuthSearch = { mode?: "signup"; error?: string; error_description?: string };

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

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z" />
    </svg>
  );
}

function AuthPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { busy, start } = useAuthActions();
  const mode = search.mode === "signup" ? "signup" : "login";

  const errorMessage = search.error
    ? search.error === "access_denied"
      ? "This account isn't allowed to sign in."
      : (search.error_description ?? "Something interrupted the sign-in. Please try again.")
    : null;

  const panel = (kind: "signIn" | "signUp") => (
    <div className="space-y-3">
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full"
        disabled={busy}
        onClick={() => start(kind, "google")}
      >
        <GoogleIcon /> Continue with Google
      </Button>
      <Button
        type="button"
        size="lg"
        className="w-full"
        disabled={busy}
        onClick={() => start(kind, "email")}
      >
        <Mail aria-hidden="true" /> Continue with email
      </Button>
      <p className="pt-1 text-center text-xs text-muted-foreground">
        With email, we send a one-time code to your inbox — no password to remember.
      </p>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-background bg-hero">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="rounded-md">
          <Wordmark />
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

          <Tabs
            value={mode}
            onValueChange={(value) =>
              void navigate({ search: value === "signup" ? { mode: "signup" } : {}, replace: true })
            }
            className="mt-6"
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Log in</TabsTrigger>
              <TabsTrigger value="signup">Sign up</TabsTrigger>
            </TabsList>
            <TabsContent value="login" className="mt-5">
              {panel("signIn")}
            </TabsContent>
            <TabsContent value="signup" className="mt-5">
              {panel("signUp")}
            </TabsContent>
          </Tabs>
        </div>
      </main>
    </div>
  );
}
