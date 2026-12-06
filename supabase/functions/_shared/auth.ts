import { createClient, type SupabaseClient, type User } from "https://esm.sh/@supabase/supabase-js@2";
import { errorResponse } from "./errors.ts";

export type AuthResult = { client: SupabaseClient; user: User } | { response: Response };

export async function verifyJwt(request: Request): Promise<AuthResult> {
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return { response: errorResponse("Unauthorized", 401, "UNAUTHORIZED") };
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return { response: errorResponse("Service unavailable", 503, "SERVICE_UNAVAILABLE") };
  const client = createClient(url, serviceKey);
  const { data: { user }, error } = await client.auth.getUser(authorization.slice(7));
  if (error || !user) return { response: errorResponse("Unauthorized", 401, "UNAUTHORIZED") };
  return { client, user };
}

export async function verifyStudySetOwnership(client: SupabaseClient, studySetId: string, userId: string) {
  const { data, error } = await client.from("study_sets").select("id, user_id, language")
    .eq("id", studySetId).eq("user_id", userId).maybeSingle();
  return { studySet: error ? null : data, error };
}
