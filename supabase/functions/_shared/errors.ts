import { corsHeaders } from "./cors.ts";

export function errorResponse(message: string, status: number, code?: string, http_status?: number) {
  return new Response(JSON.stringify({ error: message, ...(code ? { code } : {}), ...(http_status ? { http_status } : {}) }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
