// Simple error reporting (replaces lovable-error-reporting)
export function reportLovableError(error: unknown, _context: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;

  // In production, you could integrate with Sentry, LogRocket, etc.
  // For now, just log to console
  console.error("[PadhAI Error]", error);
}