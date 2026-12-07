// Study set reads and writes from the browser. Row-level security limits every call to the
// signed-in user's own rows, so these only run in components (never in SSR loaders).
import type { Theme } from "@/lib/theme";
import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import {
  mimeForFile,
  safeFileName,
  parseYouTubeUrl,
  type Difficulty,
  type Language,
  type SummaryLevel,
} from "@/lib/study-options";

const BUCKET = "study-files";
const SET_COLUMNS =
  "id, title, language, summary_level, difficulty, status, error_message, created_at, sources(id, source_type, url, filename)";

export const studySetKeys = {
  all: ["study-sets"] as const,
  detail: (id: string) => ["study-sets", id] as const,
};

async function fetchStudySets() {
  const { data, error } = await supabase
    .from("study_sets")
    .select(SET_COLUMNS)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not load your study sets.");
  return data;
}

export type StudySetSummary = Awaited<ReturnType<typeof fetchStudySets>>[number];

export const studySetsQuery = () =>
  queryOptions({ queryKey: studySetKeys.all, queryFn: fetchStudySets });

export const studySetQuery = (id: string) =>
  queryOptions({
    queryKey: studySetKeys.detail(id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("study_sets")
        .select(SET_COLUMNS)
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error("Could not load this study set.");
      return data;
    },
  });

export const studySetSourcesQuery = (studySetId: string) =>
  queryOptions({
    queryKey: ["study-set-sources", studySetId] as const,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sources")
        .select("id, source_type, url, filename, metadata, segments, created_at")
        .eq("study_set_id", studySetId)
        .order("created_at", { ascending: true });
      if (error) throw new Error("Could not load sources.");
      return data ?? [];
    },
  });

export const studySetTitlesQuery = (userId: string) => queryOptions({
  queryKey: [...studySetKeys.all, "titles", userId] as const,
  queryFn: async () => {
    const { data, error } = await supabase.from("study_sets").select("id, title").eq("user_id", userId);
    if (error) throw new Error("Could not check existing study set names.");
    return data ?? [];
  },
});

export async function renameStudySet(id: string, title: string) {
  const { error } = await supabase.from("study_sets").update({ title }).eq("id", id);
  if (error?.code === "23505") throw new Error("You already have a study set with this name");
  if (error) throw new Error("Could not rename the study set.");
}

async function removeFilesOf(studySetId: string) {
  const { data } = await supabase
    .from("sources")
    .select("metadata")
    .eq("study_set_id", studySetId)
    .eq("source_type", "file");
  const paths = (data ?? [])
    .map((row) => {
      const meta = row.metadata;
      if (meta && typeof meta === "object" && !Array.isArray(meta)) {
        const path = meta["path"];
        return typeof path === "string" ? path : null;
      }
      return null;
    })
    .filter((p): p is string => p !== null);
  if (paths.length > 0) await supabase.storage.from(BUCKET).remove(paths);
}

export async function deleteStudySet(id: string) {
  await removeFilesOf(id);
  const { error } = await supabase.from("study_sets").delete().eq("id", id);
  if (error) throw new Error("Could not delete the study set.");
}

export async function markStudySetReady(id: string) {
  const { error } = await supabase
    .from("study_sets")
    .update({ status: "ready", error_message: null })
    .eq("id", id)
    .eq("status", "processing");
  if (error) throw new Error("Could not finish setting up the study set.");
}

export type NewStudySet = {
  userId: string;
  title: string;
  language: Language;
  summaryLevel: SummaryLevel;
  difficulty: Difficulty;
  source:
    | { type: "youtube"; url: string; videoId: string }
    | { type: "file"; files: File[] }
    | { type: "text"; text: string };
};

/** Creates the study set with its source(s). Cleans up after itself when any step fails. */
export async function createStudySet(input: NewStudySet): Promise<string> {
  const { data: created, error: createError } = await supabase
    .from("study_sets")
    .insert({
      title: input.title,
      language: input.language,
      summary_level: input.summaryLevel,
      difficulty: input.difficulty,
      status: "pending",
    })
    .select("id")
    .single();
  if (createError?.code === "23505") throw new Error("You already have a study set with this name");
  if (createError || !created) throw new Error("Could not create the study set.");
  const studySetId = created.id;
  const uploaded: string[] = [];

  try {
    if (input.source.type === "youtube") {
      const { error } = await supabase.from("sources").insert({
        study_set_id: studySetId,
        source_type: "youtube",
        url: input.source.url,
        metadata: { video_id: input.source.videoId },
      });
      if (error) throw new Error("Could not save the YouTube link.");
    } else if (input.source.type === "text") {
      const { error } = await supabase.from("sources").insert({
        study_set_id: studySetId,
        source_type: "text",
        metadata: { characters: input.source.text.length },
        segments: [{ index: 0, text: input.source.text }],
      });
      if (error) throw new Error("Could not save the pasted text.");
    } else {
      for (const file of input.source.files) {
        const contentType = mimeForFile(file.name);
        if (!contentType) throw new Error(`${file.name} is not a supported file type.`);
        const path = `${input.userId}/${studySetId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
        const { error: uploadError } = await supabase.storage
          .from(BUCKET)
          .upload(path, file, { contentType, upsert: false });
        if (uploadError) throw new Error(`Could not upload ${file.name}.`);
        uploaded.push(path);
        const { error } = await supabase.from("sources").insert({
          study_set_id: studySetId,
          source_type: "file",
          filename: file.name,
          metadata: { path, size: file.size, content_type: contentType },
        });
        if (error) throw new Error(`Could not save ${file.name}.`);
      }
    }
  } catch (error) {
    if (uploaded.length > 0) await supabase.storage.from(BUCKET).remove(uploaded);
    await supabase.from("study_sets").delete().eq("id", studySetId);
    throw error;
  }
  return studySetId;
}

export interface ExtractedSource {
  segments: Array<{ text: string; start_seconds?: number; page?: number; slide?: number; section?: string }>;
  metadata?: Record<string, unknown>;
}

/** Calls the extract-source Edge Function to extract content from a source. */
export async function extractSource(
  studySetId: string,
  source: NewStudySet["source"],
  userId: string,
  accessToken: string,
): Promise<ExtractedSource> {
  let body: Record<string, unknown> = {
    study_set_id: studySetId,
    source_type: source.type,
  };

  if (source.type === "youtube") {
    body.url = source.url;
  } else if (source.type === "text") {
    body.text = source.text;
    // Pass URL for manual YouTube transcript paste so edge function can parse timestamps
    if ((source as any).url) body.url = (source as any).url;
  } else if (source.type === "file" && source.files.length > 0) {
    const file = source.files[0];
    body.file_data = await fileToBase64(file);
    body.file_name = file.name;
    body.file_type = file.type;
  }

  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/extract-source`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
  });

  const responseText = await response.text();
  let result: Record<string, any>;
  try {
    result = JSON.parse(responseText);
  } catch {
    const detail = response.status === 404
      ? "The extract-source function isn't deployed to the connected Supabase project yet."
      : `The extract-source function returned an unexpected response (HTTP ${response.status}).`;
    throw new Error(detail);
  }
  if (!response.ok || !result.success) {
    const error = result.error || "Extraction failed";
    const errorCode = result.error_code;
    const debug = result.debug as Record<string, unknown> | undefined;
    const geminiError = typeof debug?.gemini_error === "string" ? debug.gemini_error : null;
    const geminiStatus = typeof debug?.gemini_http_status === "number" ? `Gemini HTTP ${debug.gemini_http_status}` : null;
    const diagnostics = [geminiStatus, geminiError].filter(Boolean).join(": ");
    throw new Error(`${error}${errorCode ? ` (${errorCode})` : ""}${diagnostics ? ` — ${diagnostics}` : ""}`);
  }
  return { segments: result.segments, metadata: result.metadata };
}

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/** Saves extracted segments to the sources table. */
export async function saveExtractedSource(
  studySetId: string,
  source: NewStudySet["source"],
  extracted: ExtractedSource,
  userId: string,
): Promise<void> {
  const sourceWithUrl = source as any;
  const isManualYoutube = source.type === "text" && sourceWithUrl.url && sourceWithUrl.url.includes("youtube");

  if (source.type === "youtube" || isManualYoutube) {
    const videoId = source.type === "youtube" ? (source as any).videoId : youtubeVideoId(sourceWithUrl.url);
    const values = {
      url: sourceWithUrl.url,
      metadata: { ...extracted.metadata, video_id: videoId, manual_transcript: isManualYoutube },
      segments: extracted.segments,
    };
    const { data: existing } = await supabase.from("sources")
      .select("id")
      .eq("study_set_id", studySetId)
      .eq("source_type", "youtube")
      .maybeSingle();
    const { error } = existing
      ? await supabase.from("sources").update(values).eq("id", existing.id)
      : await supabase.from("sources").insert({ study_set_id: studySetId, source_type: "youtube", ...values });
    if (error) throw new Error("Could not save YouTube source.");
  } else if (source.type === "text") {
    const values = { metadata: extracted.metadata, segments: extracted.segments };
    const { data: existing } = await supabase.from("sources")
      .select("id")
      .eq("study_set_id", studySetId)
      .eq("source_type", "text")
      .maybeSingle();
    const { error } = existing
      ? await supabase.from("sources").update(values).eq("id", existing.id)
      : await supabase.from("sources").insert({ study_set_id: studySetId, source_type: "text", ...values });
    if (error) throw new Error("Could not save text source.");
  } else {
    // For file sources: files were already uploaded in createStudySet.
    // We only need to save the source records with existing metadata (path, size, content_type).
    // The segments from extraction replace the placeholder segments.
    for (const file of source.files) {
      const contentType = mimeForFile(file.name);
      if (!contentType) throw new Error(`${file.name} is not a supported file type.`);
      // Find the existing source record to get the path
      const { data: existingSource } = await supabase
        .from("sources")
        .select("id, metadata")
        .eq("study_set_id", studySetId)
        .eq("source_type", "file")
        .eq("filename", file.name)
        .maybeSingle();

      const path = existingSource?.metadata?.path ?? `${userId}/${studySetId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;

      const values = {
        filename: file.name,
        metadata: { ...extracted.metadata, path, size: file.size, content_type: contentType },
        segments: extracted.segments,
      };
      const { error } = existingSource
        ? await supabase.from("sources").update(values).eq("id", existingSource.id)
        : await supabase.from("sources").insert({ study_set_id: studySetId, source_type: "file", ...values });
      if (error) throw new Error(`Could not save ${file.name}.`);
    }
  }
}

export const profileQuery = (userId: string) =>
  queryOptions({
    queryKey: ["profile", userId] as const,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("display_name, email, avatar_url, preferred_language, theme")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw new Error("Could not load your profile.");
      return data;
    },
  });

export async function saveProfile(
  userId: string,
  values: { displayName: string; preferredLanguage: Language },
) {
  // Upsert, not update: accounts that signed in before profiles existed have no row yet.
  const { error } = await supabase.from("profiles").upsert(
    {
      user_id: userId,
      display_name: values.displayName || null,
      preferred_language: values.preferredLanguage,
    },
    { onConflict: "user_id" },
  );
  if (error) throw new Error("Could not save your settings.");
}

/** Creates or updates profile from Supabase Auth user (for OTP/OAuth flows). */
export async function upsertProfileFromAuthUser(user: import("@supabase/supabase-js").User): Promise<void> {
  const { error } = await supabase.from("profiles").upsert(
    {
      user_id: user.id,
      display_name: user.user_metadata?.full_name ?? user.user_metadata?.name ?? null,
      email: user.email ?? null,
      avatar_url: user.user_metadata?.avatar_url ?? user.user_metadata?.picture ?? null,
    },
    { onConflict: "user_id" },
  );
  if (error) throw new Error("Could not create or update profile.");
}

/** Saves the theme choice on the account so it follows the person across devices. */
export async function saveThemePreference(userId: string, theme: Theme) {
  const { error } = await supabase
    .from("profiles")
    .upsert({ user_id: userId, theme }, { onConflict: "user_id" });
  if (error) throw new Error("Could not save your theme.");
}

export interface GenerateStudyMaterialInput {
  study_set_id: string;
  language: Language;
  summary_level: SummaryLevel;
  difficulty: Difficulty;
}

export interface GenerationProgress {
  phase: "reading" | "summarizing" | "creating";
  completed: number;
  total: number;
}

/** Calls the generate-study-material Edge Function to create notes, flashcards, and quiz. */
export async function generateStudyMaterial(
  input: GenerateStudyMaterialInput,
  accessToken: string,
  onProgress?: (progress: GenerationProgress) => void,
): Promise<{ notes_id?: string; flashcards_id?: string; quizzes_id?: string }> {
  const endpoint = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-study-material`;
  const requestPhase = async (body: Record<string, unknown>) => {
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        signal: AbortSignal.timeout(70_000),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ ...input, ...body }),
      });
    } catch (cause) {
      if (cause instanceof Error && cause.name === "TimeoutError") {
        throw new Error("A file section took too long. Press Retry; completed sections will be reused.");
      }
      throw cause;
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) {
      const error = new Error(result.error || "Generation failed") as Error & { status?: number };
      error.status = response.status;
      throw error;
    }
    return result;
  };

  onProgress?.({ phase: "reading", completed: 0, total: 0 });
  const start = await requestPhase({ phase: "start" });
  const levels = Array.isArray(start.levels) ? start.levels as number[] : [];
  const completedByLevel = (start.completed ?? {}) as Record<string, number[]>;
  const totalTasks = levels.reduce((sum, count) => sum + count, 0);
  let completedTasks = levels.reduce((sum, count, level) => {
    const validCompleted = (completedByLevel[String(level)] ?? [])
      .filter((index) => Number.isInteger(index) && index >= 0 && index < count);
    return sum + new Set(validCompleted).size;
  }, 0);

  if (totalTasks > 0) {
    onProgress?.({ phase: "summarizing", completed: completedTasks, total: totalTasks });
    for (const [level, count] of levels.entries()) {
      const done = new Set(completedByLevel[String(level)] ?? []);
      let nextIndex = 0;
      let failure: unknown;

      const worker = async () => {
        while (failure === undefined) {
          const chunkIndex = nextIndex++;
          if (chunkIndex >= count) return;
          if (done.has(chunkIndex)) continue;

          let lastError: unknown;
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              await requestPhase({ phase: "summarize", level, chunk_index: chunkIndex });
              lastError = undefined;
              break;
            } catch (error) {
              lastError = error;
              const status = (error as { status?: number })?.status;
              const retryable = status === 429 || status === 502 || status === 503 || error instanceof TypeError ||
                (error instanceof Error && error.name === "TimeoutError");
              if (!retryable || attempt === 2) break;
              await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
            }
          }

          if (lastError !== undefined) {
            failure = lastError;
            return;
          }
          done.add(chunkIndex);
          completedTasks++;
          onProgress?.({ phase: "summarizing", completed: completedTasks, total: totalTasks });
        }
      };

      await Promise.all(Array.from({ length: Math.min(6, count) }, () => worker()));
      if (failure !== undefined) throw failure;
    }
  }

  onProgress?.({ phase: "creating", completed: 0, total: 1 });
  const result = await requestPhase({ phase: "finalize", final_level: levels.length ? levels.length - 1 : -1 });
  onProgress?.({ phase: "creating", completed: 1, total: 1 });
  return { notes_id: result.notes_id, flashcards_id: result.flashcards_id, quizzes_id: result.quizzes_id };
}

export interface NotesData {
  id: string;
  content: { title: string; markdown: string };
  created_at: string;
  updated_at: string;
}

export interface FlashcardData {
  id: string;
  front: string;
  back: string;
  position: number;
}

export interface QuizData {
  id: string;
  questions: Array<{
    question: string;
    options: string[];
    correct_index: number;
    explanation: string;
    source_ref: string;
  }>;
  difficulty: string;
  created_at: string;
}

export interface QuizAttemptData {
  id: string;
  answers: Record<number, number>;
  score: number;
  total: number;
  created_at: string;
}

export const notesQuery = (studySetId: string) =>
  queryOptions({
    queryKey: ["notes", studySetId] as const,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notes")
        .select("id, content, created_at, updated_at")
        .eq("study_set_id", studySetId)
        .eq("note_type", "summary")
        .maybeSingle();
      if (error) throw new Error("Could not load notes.");
      return data as NotesData | null;
    },
  });

export const flashcardsQuery = (studySetId: string) =>
  queryOptions({
    queryKey: ["flashcards", studySetId] as const,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("flashcards")
        .select("id, front, back, position")
        .eq("study_set_id", studySetId)
        .order("position", { ascending: true });
      if (error) throw new Error("Could not load flashcards.");
      return data as FlashcardData[];
    },
  });

export const quizQuery = (studySetId: string) =>
  queryOptions({
    queryKey: ["quiz", studySetId] as const,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("quizzes")
        .select("id, questions, difficulty, created_at")
        .eq("study_set_id", studySetId)
        .maybeSingle();
      if (error) throw new Error("Could not load quiz.");
      return data as QuizData | null;
    },
  });

export const quizAttemptsQuery = (studySetId: string) =>
  queryOptions({
    queryKey: ["quiz-attempts", studySetId] as const,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("quiz_attempts")
        .select("id, answers, score, total, created_at")
        .eq("study_set_id", studySetId)
        .order("created_at", { ascending: false });
      if (error) throw new Error("Could not load quiz attempts.");
      return data as QuizAttemptData[];
    },
  });

export async function saveQuizAttempt(
  studySetId: string,
  quizId: string,
  userId: string,
  answers: Record<number, number>,
  score: number,
  total: number,
): Promise<void> {
  const { error } = await supabase.from("quiz_attempts").insert({
    study_set_id: studySetId,
    quiz_id: quizId,
    user_id: userId,
    answers,
    score,
    total,
  });
  if (error) throw new Error("Could not save quiz attempt.");
}

export async function saveFlashcardSession(
  studySetId: string,
  userId: string,
  results: Array<{ flashcard_id: string; known: boolean }>,
  knownCount: number,
  unknownCount: number,
): Promise<void> {
  const { error } = await supabase.from("flashcard_sessions").insert({
    study_set_id: studySetId,
    user_id: userId,
    results,
    known_count: knownCount,
    unknown_count: unknownCount,
    completed_at: new Date().toISOString(),
  });
  if (error) throw new Error("Could not save flashcard session.");
}
