import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const GEMINI_MODEL = "gemini-3.5-flash";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface GenerateRequest {
  study_set_id: string;
  language: "english" | "hindi" | "marathi";
  summary_level: "eli5" | "quick" | "detailed";
  difficulty: "easy" | "medium" | "hard";
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function sanitizeGeminiError(message: unknown): string {
  if (typeof message !== "string") return "Unknown error";
  return message
    .replace(/https?:\/\/\S+/gi, "[URL]")
    .replace(/(key|token|authorization)\s*[:=]\s*[^\s,;]+/gi, "$1=[redacted]")
    .slice(0, 200);
}

function logStage(part: string, status: string, msg: string) {
  console.log(`[generate-study-material] ${part}: ${status} ${msg}`);
}

function buildNotesPrompt(segments: any[], language: string, summaryLevel: string): string {
  const langNames = { english: "English", hindi: "Hindi", marathi: "Marathi" };
  const targetLang = langNames[language as keyof typeof langNames] ?? "English";
  const segmentsText = segments.map((s, i) => `${i + 1}. [Segment ${i+1}] ${s.text}`).join("\n\n");
  return `Expert study assistant. Create notes in ${targetLang} from these segments. ONLY from segments. Markdown with headings/bullets. Use [Segment n] as source references. Level: ${summaryLevel}.\n\nSegments:\n${segmentsText}\n\nJSON schema: {"title": "string", "content": "markdown string"}`;
}

function buildFlashcardsPrompt(segments: any[], language: string, difficulty: string): string {
  const langNames = { english: "English", hindi: "Hindi", marathi: "Marathi" };
  const targetLang = langNames[language as keyof typeof langNames] ?? "English";
  const segmentsText = segments.map((s, i) => `${i + 1}. [Segment ${i+1}] ${s.text}`).join("\n\n");
  return `Create flashcards in ${targetLang} from segments. ONLY from segments. 10-20 cards. Difficulty: ${difficulty}.\n\nSegments:\n${segmentsText}\n\nJSON schema: {"cards": [{"front": "string", "back": "string with Segment n reference"}]}`;
}

function buildQuizPrompt(segments: any[], language: string, difficulty: string): string {
  const langNames = { english: "English", hindi: "Hindi", marathi: "Marathi" };
  const targetLang = langNames[language as keyof typeof langNames] ?? "English";
  const segmentsText = segments.map((s, i) => `${i + 1}. [Segment ${i+1}] ${s.text}`).join("\n\n");
  return `Create 10-question MCQ quiz in ${targetLang} from segments. 4 options per question. ONLY from segments. Difficulty: ${difficulty}.\n\nSegments:\n${segmentsText}\n\nJSON schema: {"questions": [{"question": "string", "options": ["A", "B", "C", "D"], "correct_index": integer, "explanation": "string with Segment n reference", "source_ref": "string"}]}`;
}

async function callGemini(prompt: string, responseSchema: any, key: string): Promise<any> {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", responseSchema }
    }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw { status: response.status, message: err?.error?.message || `Gemini HTTP ${response.status}` };
  }
  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw { status: 500, message: "Empty Gemini response" };
  return JSON.parse(text);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let study_set_id = "";

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !user) throw new Error("Unauthorized");

    const body: GenerateRequest = await req.json();
    study_set_id = body.study_set_id;
    if (!study_set_id) throw new Error("study_set_id is required");

    console.log(`[Generate] Starting for set ${study_set_id}`);

    const { data: set } = await supabase.from("study_sets").select("*").eq("id", study_set_id).eq("user_id", user.id).single();
    if (!set) throw new Error("Study set not found");

    await supabase.from("study_sets").update({ status: "processing", error_message: null }).eq("id", study_set_id);

    const { data: sources } = await supabase.from("sources").select("segments").eq("study_set_id", study_set_id);
    const allSegments = (sources || []).flatMap((s: any) => s.segments || []);
    if (allSegments.length === 0) throw new Error("No content segments found");

    const key = Deno.env.get("GEMINI_API_KEY")!;
    if (!key) throw new Error("GEMINI_API_KEY is not set");

    console.log("[Generate] Dispatching Promise.allSettled for notes, cards, quiz");
    const [notesRes, cardsRes, quizRes] = await Promise.allSettled([
      callGemini(buildNotesPrompt(allSegments, set.language, set.summary_level), { type: "object", properties: { title: { type: "string" }, content: { type: "string" } }, required: ["title", "content"] }, key),
      callGemini(buildFlashcardsPrompt(allSegments, set.language, set.difficulty), { type: "object", properties: { cards: { type: "array", items: { type: "object", properties: { front: { type: "string" }, back: { type: "string" } }, required: ["front", "back"] } } }, required: ["cards"] }, key),
      callGemini(buildQuizPrompt(allSegments, set.language, set.difficulty), { type: "object", properties: { questions: { type: "array", items: { type: "object", properties: { question: { type: "string" }, options: { type: "array", items: { type: "string" } }, correct_index: { type: "integer" }, explanation: { type: "string" }, source_ref: { type: "string" } }, required: ["question", "options", "correct_index", "explanation", "source_ref"] } } }, required: ["questions"] }, key)
    ]);

    const errors: string[] = [];
    let savedCount = 0;

    // Delete existing
    await supabase.from("notes").delete().eq("study_set_id", study_set_id);
    await supabase.from("flashcards").delete().eq("study_set_id", study_set_id);
    await supabase.from("quizzes").delete().eq("study_set_id", study_set_id);

    // Save Notes
    if (notesRes.status === "fulfilled") {
      const { error } = await supabase.from("notes").insert({ study_set_id, user_id: user.id, note_type: "summary", content: { title: notesRes.value.title, markdown: notesRes.value.content } });
      if (error) {
        errors.push(`notes: DB ${error.code}`);
        logStage("notes", "DB_ERROR", error.message);
      } else {
        savedCount++;
        logStage("notes", "SAVED", "Notes saved successfully");
      }
    } else {
      const reason = notesRes.reason;
      errors.push(`notes: HTTP ${reason.status || 500} ${sanitizeGeminiError(reason.message)}`);
      logStage("notes", String(reason.status || 500), reason.message);
    }

    // Save Flashcards
    if (cardsRes.status === "fulfilled") {
      const cards = cardsRes.value.cards.map((c: any, i: number) => ({ study_set_id, user_id: user.id, front: c.front, back: c.back, position: i }));
      const { error } = await supabase.from("flashcards").insert(cards);
      if (error) {
        errors.push(`flashcards: DB ${error.code}`);
        logStage("flashcards", "DB_ERROR", error.message);
      } else {
        savedCount++;
        logStage("flashcards", "SAVED", `${cards.length} flashcards saved`);
      }
    } else {
      const reason = cardsRes.reason;
      errors.push(`flashcards: HTTP ${reason.status || 500} ${sanitizeGeminiError(reason.message)}`);
      logStage("flashcards", String(reason.status || 500), reason.message);
    }

    // Save Quiz
    if (quizRes.status === "fulfilled") {
      const { error } = await supabase.from("quizzes").insert({ study_set_id, user_id: user.id, questions: quizRes.value.questions, difficulty: set.difficulty });
      if (error) {
        errors.push(`quiz: DB ${error.code}`);
        logStage("quiz", "DB_ERROR", error.message);
      } else {
        savedCount++;
        logStage("quiz", "SAVED", "Quiz saved successfully");
      }
    } else {
      const reason = quizRes.reason;
      errors.push(`quiz: HTTP ${reason.status || 500} ${sanitizeGeminiError(reason.message)}`);
      logStage("quiz", String(reason.status || 500), reason.message);
    }

    const finalStatus = savedCount > 0 ? "completed" : "failed";
    const errorMessage = errors.length > 0 ? errors.join(" | ").slice(0, 500) : null;

    await supabase.from("study_sets").update({ status: finalStatus, error_message: errorMessage }).eq("id", study_set_id);
    logStage("final", finalStatus, errorMessage ?? "Success");

    return new Response(JSON.stringify({ success: savedCount > 0, savedCount, error_message: errorMessage }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });

  } catch (error: any) {
    console.error("[Generate] Fatal error:", error);
    const msg = sanitizeGeminiError(error.message || String(error));
    if (study_set_id) {
      await supabase.from("study_sets").update({ status: "failed", error_message: msg }).eq("id", study_set_id);
    }
    return new Response(JSON.stringify({ success: false, error: msg }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});