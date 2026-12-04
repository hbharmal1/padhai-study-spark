import { useNavigate, useRouter } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { toast } from "sonner";

export function useAuthActions() {
  const router = useRouter();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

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
    // Redirect to settings or dashboard
    navigate({ to: "/dashboard" });
  }, [navigate]);

  return { busy, signOut, openAccount };
}