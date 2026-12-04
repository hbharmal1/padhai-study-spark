// Created by the Lovable Auth integration. Edit to tune SDK options; it is
// only re-created when deleted.
import { createAuthServer, type AuthServer } from "@lovable.dev/lovable-auth-js/server";

import { AUTH_SETUP } from "@/integrations/auth/setup";

let instance: AuthServer | null = null;

export function getAuth(): AuthServer {
  if (!instance) {
    instance = createAuthServer({
      setup: AUTH_SETUP,
      trustRequestOrigin: true,
      errorURL: "/auth",
      hooks: {
        session: {
          create: {
            // Creates the user's profile row on sign-in; optional, so failures never block sign-in.
            before: async ({ user }) => {
              try {
                const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
                const { error } = await supabaseAdmin.from("profiles").upsert(
                  {
                    user_id: user.id,
                    display_name: user.name ?? user.email ?? null,
                    avatar_url: user.image ?? null,
                  },
                  { onConflict: "user_id", ignoreDuplicates: true },
                );
                if (error) console.error("Could not initialize optional user profile", error);
              } catch (error) {
                console.error("Could not initialize optional user profile", error);
              }
            },
          },
        },
      },
    });
  }
  return instance;
}
