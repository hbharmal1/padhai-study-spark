import { useNavigate, useRouter } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { toast } from "sonner";

type SignInError = {
  email?: string;
  password?: string;
  general?: string;
};

export function useAuthActions() {
  const router = useRouter();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const start = useCallback(
    async (kind: "signIn" | "signUp", email: string, password: string) => {
      setBusy(true);
      try {
        const supabase = await import("@/integrations/supabase/client").then((m) => m.supabase);

        if (kind === "signIn") {
          const { error } = await supabase.auth.signInWithPassword({ email, password });
          if (error) {
            toast.error("Sign-in did not complete. Please try again.");
            return;
          }
        } else if (kind === "signUp") {
          const { error } = await supabase.auth.signUp({ email, password });
          if (error) {
            toast.error("Sign-up did not complete. Please try again.");
            return;
          }
        }

        await router.invalidate();
        await navigate({ to: "/dashboard" });
      } catch (cause) {
        toast.error("Sign-in did not complete. Please try again.");
      } finally {
        setBusy(false);
      }
    },
    [navigate, router],
  );

  const signOut = useCallback(async () => {
    setBusy(true);
    try {
      const supabase = await import("@/integrations/supabase/client").then((m) => m.supabase);
      const { error } = await supabase.auth.signOut();
      if (error) toast.error("Could not sign out completely. Please try again.");
      await router.invalidate();
      await navigate({ to: "/" });
    } catch (cause) {
      toast.error("Could not sign out. Please try again.");
    } finally {
      setBusy(false);
    }
  }, [navigate, router]);

  const openAccount = useCallback(() => {
    // No-op: redirect to settings or dashboard
    navigate({ to: "/dashboard" });
  }, [navigate]);

  return { busy, start, signOut, openAccount };
}