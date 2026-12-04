// Supabase client - no Lovable auth integration
// Use @/integrations/supabase/client for Supabase operations
import { supabase } from "@/integrations/supabase/client";

export const lovable = {
  auth: {
    useSession: () => ({ data: { session: null }, error: null }),
    signIn: () => Promise.resolve({ error: null }),
    signUp: () => Promise.resolve({ error: null }),
    signOut: () => Promise.resolve({ error: null }),
    openAccount: () => Promise.resolve({ error: null }),
  },
};