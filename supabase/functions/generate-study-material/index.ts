import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const GEMINI_MODEL = "gemini-3.5-flash-lite";
const CHUNK_CHAR_LIMIT = 32_000;
const REDUCE_GROUP_SIZE = 4;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type Phase = "start" | "summarize" | "finalize";
interface GenerateRequest {
  study_set_id: string;
  phase: Phase;
  level?: number;
  chunk_index?: number;
  final_level?: number;
  language?: "english" | "hindi" | "marathi";
  summary_level?: "eli5" | "quick" | "detailed";
  difficulty?: "easy" | "medium" | "hard";
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

function sanitizeError(message: unknown): string {
  if (typeof message !== "string") return "Unknown error";
  return message
    .replace(/https?:\/\/\S+/gi, "[URL]")
    .replace(/(key|token|authorization)\s*[:=]\s*[^\s,;]+/gi, "$1=[redacted]")
    .slice(0, 220);
}

function logStage(part: string, status: string, message: string) {
  console.log(`[generate-study-material] ${part}: ${status} ${message}`);
}

function chunkSourceSegments(segments: Array<{ text?: unknown }>): string[] {
  const chunks: string[] = [];
  let current = "";

  for (const [index, segment] of segments.entries()) {
    if (typeof segment.text !== "string" || !segment.text.trim()) continue;
    let remaining = segment.text.trim();
    const label = `[Segment ${index + 1}] `;
    const partLimit = CHUNK_CHAR_LIMIT - label.length;

    while (remaining) {
      let part = remaining.slice(0, partLimit);
      if (part.length < remaining.length) {
        const boundary = part.lastIndexOf(" ");
        if (boundary > partLimit * 0.7) part = part.slice(0, boundary);
      }
      const labeledPart = `${label}${part.trim()}`;
      if (current && current.length + labeledPart.length + 1 > CHUNK_CHAR_LIMIT) {
        chunks.push(current);
        current = "";
      }
      current += `${current ? "\n" : ""}${labeledPart}`;
      remaining = remaining.slice(part.length).trimStart();
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

function buildSummaryPrompt(text: string): string {
  return `Summarize the educational material below in the same language as the material. Keep definitions, key facts, steps, formulas, examples, and important distinctions. Do not add outside facts. Preserve the original references such as [Segment 12] exactly beside the facts they support. Write a compact but useful study summary, about 250 words.\n\nMaterial:\n${text}`;
}

function buildPackPrompt(material: string, language: string, summaryLevel: string, difficulty: string): string {
  const languageNames = { english: "English", hindi: "Hindi", marathi: "Marathi" };
  const targetLanguage = languageNames[language as keyof typeof languageNames] ?? "English";
  return `Create a study pack in ${targetLanguage} using ONLY the source material below. Do not add facts that are not in it. Keep original source references in the form [Segment n].\n\nNotes: clear headings and bullets, detail level ${summaryLevel}.\nFlashcards: exactly 10 useful cards at ${difficulty} difficulty; include a source reference in every answer.\nQuiz: exactly 10 multiple-choice questions, four options each, correct_index from 0 to 3, and an explanation and source_ref that contain an original source reference.\n\nSource material:\n${material}`;
}

const summarySchema = {
  type: "object",
  properties: { summary: { type: "string" } },
  required: ["summary"],
};

const studyPackSchema = {
  type: "object",
  properties: {
    notes: {
      type: "object",
      properties: { title: { type: "string" }, content: { type: "string" } },
      required: ["title", "content"],
    },
    cards: {
      type: "array",
      items: {
        type: "object",
        properties: { front: { type: "string" }, back: { type: "string" } },
        required: ["front", "back"],
      },
    },
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          options: { type: "array", items: { type: "string" } },
          correct_index: { type: "integer" },
          explanation: { type: "string" },
          source_ref: { type: "string" },
        },
        required: ["question", "options", "correct_index", "explanation", "source_ref"],
      },
    },
  },
  required: ["notes", "cards", "questions"],
};

async function callGemini(prompt: string, schema: unknown, maxOutputTokens: number): Promise<any> {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) throw new Error("GEMINI_API_KEY is not set");

  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
    method: "POST",
    signal: AbortSignal.timeout(55_000),
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: schema,
        maxOutputTokens,
        thinkingConfig: { thinkingLevel: "minimal" },
      },
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    const failure = new Error(error?.error?.message || `Gemini HTTP ${response.status}`);
    (failure as Error & { status?: number }).status = response.status;
    throw failure;
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Gemini returned an empty response");
  return JSON.parse(text);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let studySetId = "";
  let ownerId = "";

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ success: false, error: "Unauthorized" }, 401);

    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.slice(7));
    if (authError || !user) return json({ success: false, error: "Unauthorized" }, 401);

    const body: GenerateRequest = await req.json();
    studySetId = body.study_set_id;
    if (!studySetId) return json({ success: false, error: "study_set_id is required" }, 400);

    const { data: studySet, error: setError } = await supabase
      .from("study_sets")
      .select("id, user_id, language, summary_level, difficulty")
      .eq("id", studySetId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (setError || !studySet) return json({ success: false, error: "Study set not found" }, 404);
    ownerId = user.id;

    if (body.phase === "start") {
      const { data: sources, error: sourceError } = await supabase
        .from("sources")
        .select("segments")
        .eq("study_set_id", studySetId)
        .order("id");
      if (sourceError) throw new Error("Could not load source content");

      const segments = (sources ?? []).flatMap((source: any) => Array.isArray(source.segments) ? source.segments : []);
      const chunks = chunkSourceSegments(segments);
      if (!chunks.length) throw new Error("No readable content was found in this file");

      if (chunks.length > 1) {
        for (let offset = 0; offset < chunks.length; offset += 40) {
          const chunkRows = chunks.slice(offset, offset + 40).map((content, index) => ({
            study_set_id: studySetId,
            level: 0,
            chunk_index: offset + index,
            content,
          }));
          const { error: cacheError } = await supabase.from("generation_chunks").upsert(chunkRows, {
            onConflict: "study_set_id,level,chunk_index",
            ignoreDuplicates: true,
          });
          if (cacheError) throw new Error("Could not prepare large file sections");
        }
      }

      const levels: number[] = [];
      if (chunks.length > 1) {
        let count = chunks.length;
        while (true) {
          levels.push(count);
          if (count <= REDUCE_GROUP_SIZE) break;
          count = Math.ceil(count / REDUCE_GROUP_SIZE);
        }
      }

      const { error: statusError } = await supabase
        .from("study_sets")
        .update({ status: "processing", error_message: null })
        .eq("id", studySetId)
        .eq("user_id", user.id);
      if (statusError) throw new Error("Could not start study generation");

      const { data: saved, error: savedError } = await supabase
        .from("generation_chunks")
        .select("level, chunk_index, summary")
        .eq("study_set_id", studySetId);
      if (savedError) throw new Error("Could not resume previous generation");

      const completed: Record<number, number[]> = {};
      for (const row of saved ?? []) {
        if (!row.summary) continue;
        completed[row.level] ??= [];
        completed[row.level].push(row.chunk_index);
      }

      return json({ success: true, total_chunks: chunks.length, levels, completed });
    }

    if (body.phase === "summarize") {
      const level = body.level;
      const chunkIndex = body.chunk_index;
      if (!Number.isInteger(level) || !Number.isInteger(chunkIndex) || level! < 0 || chunkIndex! < 0) {
        return json({ success: false, error: "Invalid chunk position" }, 400);
      }

      const { data: existing } = await supabase
        .from("generation_chunks")
        .select("summary")
        .eq("study_set_id", studySetId)
        .eq("level", level)
        .eq("chunk_index", chunkIndex)
        .maybeSingle();
      if (existing?.summary) return json({ success: true, cached: true });

      let material: string;
      if (level === 0) {
        const { data: sourceChunk, error: chunkError } = await supabase
          .from("generation_chunks")
          .select("content")
          .eq("study_set_id", studySetId)
          .eq("level", 0)
          .eq("chunk_index", chunkIndex!)
          .maybeSingle();
        if (chunkError || !sourceChunk?.content) return json({ success: false, error: "Source chunk not found" }, 404);
        material = sourceChunk.content;
      } else {
        const from = chunkIndex! * REDUCE_GROUP_SIZE;
        const { data: previous, error: previousError } = await supabase
          .from("generation_chunks")
          .select("chunk_index, summary")
          .eq("study_set_id", studySetId)
          .eq("level", level! - 1)
          .gte("chunk_index", from)
          .lt("chunk_index", from + REDUCE_GROUP_SIZE)
          .order("chunk_index");
        if (previousError || !previous?.length) throw new Error("Previous summary chunks are missing; retry generation");
        material = previous.map((row: any) => row.summary).join("\n\n");
      }

      const result = await callGemini(buildSummaryPrompt(material), summarySchema, 1024);
      if (typeof result?.summary !== "string" || !result.summary.trim()) throw new Error("Gemini returned an empty source summary");

      const { error: saveError } = await supabase.from("generation_chunks").upsert({
        study_set_id: studySetId,
        level,
        chunk_index: chunkIndex,
        // Once summarized, release the cached raw text while keeping the result
        // so retries don't need to send the same source to Gemini again.
        content: null,
        summary: result.summary.trim(),
      }, { onConflict: "study_set_id,level,chunk_index" });
      if (saveError) throw new Error(`Could not save a source summary (${saveError.code})`);
      return json({ success: true, cached: false });
    }

    if (body.phase === "finalize") {
      let material: string;
      if (Number.isInteger(body.final_level) && body.final_level! >= 0) {
        const { data: summaries, error: summaryError } = await supabase
          .from("generation_chunks")
          .select("summary")
          .eq("study_set_id", studySetId)
          .eq("level", body.final_level)
          .order("chunk_index");
        if (summaryError || !summaries?.length) throw new Error("Source summaries are missing; retry generation");
        material = summaries.map((row: any) => row.summary).join("\n\n");
      } else {
        const { data: sources, error: sourceError } = await supabase
          .from("sources")
          .select("segments")
          .eq("study_set_id", studySetId)
          .order("id");
        if (sourceError) throw new Error("Could not load source content");
        const segments = (sources ?? []).flatMap((source: any) => Array.isArray(source.segments) ? source.segments : []);
        material = chunkSourceSegments(segments).join("\n\n");
      }

      const pack = await callGemini(
        buildPackPrompt(material, studySet.language, studySet.summary_level, studySet.difficulty),
        studyPackSchema,
        8192,
      );
      const noteTitle = typeof pack?.notes?.title === "string" ? pack.notes.title.trim() : "";
      const noteContent = typeof pack?.notes?.content === "string" ? pack.notes.content.trim() : "";
      if (!noteTitle || !noteContent) {
        const returnedKeys = Object.keys(pack ?? {}).join(", ") || "none";
        throw new Error(`Gemini did not return usable notes (returned fields: ${returnedKeys})`);
      }

      // Models can return fewer than the requested ten items or omit optional
      // citations. Keep valid cards/questions instead of discarding the notes
      // and failing the entire study set because one array is imperfect.
      const validCards = (Array.isArray(pack?.cards) ? pack.cards : [])
        .filter((card: any) => typeof card?.front === "string" && card.front.trim() && typeof card?.back === "string" && card.back.trim())
        .slice(0, 10);
      const validQuestions = (Array.isArray(pack?.questions) ? pack.questions : [])
        .filter((question: any) =>
          typeof question?.question === "string" && question.question.trim() &&
          Array.isArray(question.options) && question.options.length === 4 &&
          question.options.every((option: unknown) => typeof option === "string" && option.trim()) &&
          Number.isInteger(question.correct_index) && question.correct_index >= 0 && question.correct_index < 4 &&
          typeof question.explanation === "string" && question.explanation.trim(),
        )
        .slice(0, 10)
        .map((question: any) => ({
          question: question.question.trim(),
          options: question.options.map((option: string) => option.trim()),
          correct_index: question.correct_index,
          explanation: question.explanation.trim(),
          source_ref: typeof question.source_ref === "string" ? question.source_ref.trim() : "",
        }));
      const missingModules = [
        ...(validCards.length ? [] : ["flashcards"]),
        ...(validQuestions.length ? [] : ["quiz"]),
      ];

      const deletions: Array<PromiseLike<{ error: { code: string } | null }>> = [
        supabase.from("notes").delete().eq("study_set_id", studySetId),
      ];
      if (validCards.length) deletions.push(supabase.from("flashcards").delete().eq("study_set_id", studySetId));
      if (validQuestions.length) deletions.push(supabase.from("quizzes").delete().eq("study_set_id", studySetId));
      const deleteResults = await Promise.all(deletions);
      const deleteError = deleteResults.find((result) => result.error)?.error;
      if (deleteError) throw new Error(`Could not replace previous study material (${deleteError.code})`);

      const cards = validCards.map((card: any, index: number) => ({
        study_set_id: studySetId,
        user_id: user.id,
        front: card.front.trim(),
        back: card.back.trim(),
        position: index,
      }));
      const writeTasks: Array<PromiseLike<{ error: { code: string } | null }>> = [
        supabase.from("notes").insert({
          study_set_id: studySetId,
          user_id: user.id,
          note_type: "summary",
          content: { title: noteTitle, markdown: noteContent },
        }),
      ];
      if (cards.length) writeTasks.push(supabase.from("flashcards").insert(cards));
      if (validQuestions.length) writeTasks.push(supabase.from("quizzes").insert({
          study_set_id: studySetId,
          user_id: user.id,
        questions: validQuestions,
          difficulty: studySet.difficulty,
      }));
      const writes = await Promise.all(writeTasks);
      const writeError = writes.find((write) => write.error)?.error;
      if (writeError) throw new Error(`Could not save study material (${writeError.code})`);

      const { error: finishError } = await supabase
        .from("study_sets")
        .update({
          status: "completed",
          error_message: missingModules.length ? `Generated notes; missing ${missingModules.join(" and ")}.` : null,
        })
        .eq("id", studySetId)
        .eq("user_id", user.id);
      if (finishError) throw new Error("Could not finish study material generation");

      await supabase.from("generation_chunks").delete().eq("study_set_id", studySetId);
      logStage("final", "completed", `Saved material from ${material.length} summarized characters`);
      return json({ success: true, savedCount: writes.length, missing_modules: missingModules });
    }

    return json({ success: false, error: "Invalid generation phase" }, 400);
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : String(error);
    const message = error instanceof Error && error.name === "TimeoutError"
      ? "A large section took too long to process. Retry to continue from the saved sections."
      : sanitizeError(rawMessage);
    console.error("[Generate] Failed:", message);
    if (studySetId && ownerId) {
      await supabase.from("study_sets")
        .update({ status: "failed", error_message: message })
        .eq("id", studySetId)
        .eq("user_id", ownerId);
    }
    const upstreamStatus = typeof (error as { status?: unknown })?.status === "number"
      ? (error as { status: number }).status
      : undefined;
    const status = error instanceof Error && error.name === "TimeoutError"
      ? 504
      : upstreamStatus && upstreamStatus >= 400 && upstreamStatus <= 599
        ? upstreamStatus
        : 500;
    return json({ success: false, error: message }, status);
  }
});
