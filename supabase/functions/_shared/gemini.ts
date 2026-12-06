type GeminiOptions = {
  model: string;
  prompt: string;
  responseSchema?: Record<string, unknown>;
  responseMimeType?: string;
  generationConfig?: Record<string, unknown>;
  parseJson?: boolean;
};

export class GeminiError extends Error {
  constructor(public http_status: number, message: string) { super(message); }
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function safeMessage(value: unknown) {
  if (typeof value !== "string") return "The AI service could not complete the request.";
  return value.replace(/https?:\/\/\S+/gi, "[URL]")
    .replace(/(key|token|authorization)\s*[:=]\s*[^\s,;]+/gi, "$1=[redacted]")
    .slice(0, 160) || "The AI service could not complete the request.";
}

export async function callGemini<T = string>(options: GeminiOptions): Promise<T> {
  const key = Deno.env.get("GEMINI_API_KEY")?.trim();
  if (!key) throw new GeminiError(503, "AI service is not configured");
  let invalidJsonRetried = false;
  let rateRetries = 0;
  while (true) {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${options.model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: options.prompt }] }],
        generationConfig: {
          ...options.generationConfig,
          ...(options.responseSchema ? { responseMimeType: options.responseMimeType ?? "application/json", responseSchema: options.responseSchema } : {}),
        },
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 429 && rateRetries < 2) {
      rateRetries++;
      await pause(350 * rateRetries);
      continue;
    }
    if (!response.ok) throw new GeminiError(response.status, safeMessage(payload?.error?.message));
    const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text !== "string" || !text.trim()) throw new GeminiError(response.status, "The AI service returned an empty response.");
    if (!options.parseJson) return text as T;
    try { return JSON.parse(text) as T; }
    catch {
      if (!invalidJsonRetried) { invalidJsonRetried = true; continue; }
      throw new GeminiError(response.status, "The AI service returned invalid JSON.");
    }
  }
}
