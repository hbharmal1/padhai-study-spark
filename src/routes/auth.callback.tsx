import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { Loader2, AlertCircle, CheckCircle } from "lucide-react";

import { Logo } from "@/components/brand/logo";
import { Toaster } from "@/components/ui/sonner";

export const Route = createFileRoute("/auth/callback")({
  beforeLoad: async ({ search }) => {
    const { error, error_description, code } = search as Record<string, string | undefined>;
    if (error) {
      console.error("OAuth callback error:", error, error_description);
      throw redirect({ to: "/auth", search: { error, error_description } });
    }
    return { code };
  },
  head: () => ({
    meta: [
      { title: "Completing sign-in — PadhAI" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthCallback,
});

function AuthCallback() {
  const { code } = Route.useLoaderData();

  useEffect(() => {
    if (!code) return;
    const handleCallback = async () => {
      try {
        const supabase = await import("@/integrations/supabase/client").then((m) => m.supabase);
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          console.error("Code exchange error:", error);
          // The redirect will happen via onAuthStateChange in RootComponent
        }
      } catch (err) {
        console.error("Callback error:", err);
      }
    };
    handleCallback();
  }, [code]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-elegant text-center">
        <Logo size="auth" className="mx-auto mb-6" />
        <div className="flex items-center justify-center gap-3 mb-4">
          <Loader2 className="size-8 animate-spin text-brand motion-reduce:animate-none" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-semibold text-foreground">Completing sign-in…</h1>
        <p className="mt-2 text-sm text-muted-foreground">Please wait while we redirect you.</p>
      </div>
      <Toaster richColors position="top-center" />
    </div>
  );
}