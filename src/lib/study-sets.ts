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

export async function renameStudySet(id: string, title: string) {
  const { error } = await supabase.from("study_sets").update({ title }).eq("id", id);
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
      status: "processing",
    })
    .select("id")
    .single();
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

  const result = await response.json();
  if (!response.ok || !result.success) {
    const error = result.error || "Extraction failed";
    const errorCode = result.error_code;
    throw new Error(`${error}${errorCode ? ` (${errorCode})` : ""}`);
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
): Promise<void> {
  const sourceWithUrl = source as any;
  const isManualYoutube = source.type === "text" && sourceWithUrl.url && sourceWithUrl.url.includes("youtube");

  if (source.type === "youtube" || isManualYoutube) {
    const videoId = source.type === "youtube" ? (source as any).videoId : youtubeVideoId(sourceWithUrl.url);
    const { error } = await supabase.from("sources").insert({
      study_set_id: studySetId,
      source_type: "youtube",
      url: sourceWithUrl.url,
      metadata: { ...extracted.metadata, video_id: videoId, manual_transcript: isManualYoutube },
      segments: extracted.segments,
    });
    if (error) throw new Error("Could not save YouTube source.");
  } else if (source.type === "text") {
    const { error } = await supabase.from("sources").insert({
      study_set_id: studySetId,
      source_type: "text",
      metadata: extracted.metadata,
      segments: extracted.segments,
    });
    if (error) throw new Error("Could not save text source.");
  } else {
    for (const file of source.files) {
      const contentType = mimeForFile(file.name);
      if (!contentType) throw new Error(`${file.name} is not a supported file type.`);
      const path = `${source.files[0] ? "user" : "unknown"}/${studySetId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, { contentType, upsert: false });
      if (uploadError) throw new Error(`Could not upload ${file.name}.`);
      const { error } = await supabase.from("sources").insert({
        study_set_id: studySetId,
        source_type: "file",
        filename: file.name,
        metadata: { ...extracted.metadata, path, size: file.size, content_type: contentType },
        segments: extracted.segments,
      });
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