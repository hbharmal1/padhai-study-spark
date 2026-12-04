import { useNavigate, useRouter } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { lovable } from "@/integrations/lovable-client";

const LOCALE = "en";
type Method = "google" | "email";

/** Sign-in controls. Each action calls the SDK synchronously so the browser allows its popup. */
export function useAuthActions() {
  const router = useRouter();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const start = useCallback(
    (kind: "signIn" | "signUp", method?: Method) => {
      const options = {
        callbackURL: "/dashboard",
        errorCallbackURL: "/auth",
        locale: LOCALE,
        ...(method ? { loginMethod: method } : {}),
      };
      const pending = kind === "signIn" ? lovable.auth.signIn(options) : lovable.auth.signUp(options);
      setBusy(true);
      void pending
        .then(async ({ error }) => {
          if (error) {
            toast.error("Sign-in did not complete. Please try again.");
            return;
          }
          await router.invalidate();
          await navigate({ to: "/dashboard" });
        })
        .catch(() => toast.error("Sign-in did not complete. Please try again."))
        .finally(() => setBusy(false));
    },
    [navigate, router],
  );

  const signOut = useCallback(() => {
    const pending = lovable.auth.signOut({ callbackURL: "/" });
    void pending
      .then(async ({ error }) => {
        if (error) toast.error("Could not sign out completely. Please try again.");
        await router.invalidate();
        await navigate({ to: "/" });
      })
      .catch(() => toast.error("Could not sign out. Please try again."));
  }, [navigate, router]);

  const openAccount = useCallback(() => {
    const { error } = lovable.auth.openAccount({ locale: LOCALE });
    if (error) toast.error("Could not open your account page. Please allow pop-ups and try again.");
  }, []);

  return { busy, start, signOut, openAccount };
}
