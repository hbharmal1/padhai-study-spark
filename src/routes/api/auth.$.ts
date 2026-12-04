import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/auth/$")({
  // Supabase auth endpoint - redirect to dashboard on success
  async GET(request: Request) {
    const { supabase } = await import("@/integrations/supabase/client");
    const { data, error } = await supabase.auth.getSession();
    if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400, headers: { "Content-Type": "application/json" } });
    if (data.session) return new Response(JSON.stringify({ success: true, session: data.session }), { status: 200, headers: { "Content-Type": "application/json" } });
    return new Response(JSON.stringify({ success: false, error: "no_session" }), { status: 400, headers: { "Content-Type": "application/json" } });
  },
  async POST(request: Request) {
    const { supabase } = await import("@/integrations/supabase/client");
    const { email, password } = await request.json();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400, headers: { "Content-Type": "application/json" } });
    return new Response(JSON.stringify({ success: true, session: data.session }), { status: 200, headers: { "Content-Type": "application/json" } });
  },
});