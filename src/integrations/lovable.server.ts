// Supabase integration - no Lovable auth
// Use @/integrations/supabase/client for Supabase operations
export const lovable = {
  auth: {
    getClientSession: async () => null,
  },
};