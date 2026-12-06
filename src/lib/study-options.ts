// Shared choices and input rules for study sets. Client-safe.

export const LANGUAGES = [
  { value: "english", label: "English", native: "English" },
  { value: "hindi", label: "Hindi", native: "हिन्दी" },
  { value: "marathi", label: "Marathi", native: "मराठी" },
] as const;

export const SUMMARY_LEVELS = [
  { value: "eli5", label: "ELI5", hint: "Explained like you're five" },
  { value: "quick", label: "Quick", hint: "Key points only" },
  { value: "detailed", label: "Detailed", hint: "Full, in-depth notes" },
] as const;

export const DIFFICULTIES = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
] as const;

export const SOURCE_TYPES = [
  { value: "youtube", label: "YouTube" },
  { value: "file", label: "File upload" },
  { value: "text", label: "Pasted text" },
] as const;

export const STATUSES = [
  { value: "pending", label: "Pending" },
  { value: "extracted", label: "Extracted" },
  { value: "processing", label: "Processing" },
  { value: "completed", label: "Completed" },
  { value: "ready", label: "Ready" },
  { value: "failed", label: "Failed" },
] as const;

export type Language = (typeof LANGUAGES)[number]["value"];
export type SummaryLevel = (typeof SUMMARY_LEVELS)[number]["value"];
export type Difficulty = (typeof DIFFICULTIES)[number]["value"];
export type SourceType = (typeof SOURCE_TYPES)[number]["value"];

export function labelFor(
  options: ReadonlyArray<{ value: string; label: string }>,
  value: string | null | undefined,
): string {
  return options.find((o) => o.value === value)?.label ?? "—";
}

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_FILES = 5;
export const MAX_TEXT_CHARS = 100_000;
export const MIN_TEXT_CHARS = 50;
export const MAX_TITLE_CHARS = 120;

/** Normalizes titles the same way as the per-user unique database index. */
export function normalizeTitle(title: string): string {
  return title.trim().toLowerCase();
}

export const ACCEPTED_EXTENSIONS = ["pdf", "pptx", "docx", "txt"] as const;
export const ACCEPT_ATTRIBUTE = ".pdf,.pptx,.docx,.txt";

const MIME_BY_EXTENSION: Record<(typeof ACCEPTED_EXTENSIONS)[number], string> = {
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
};

function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot === -1 ? "" : filename.slice(dot + 1).toLowerCase();
}

/** The content type to store a file under, or null when the file type is not accepted. */
export function mimeForFile(filename: string): string | null {
  const ext = extensionOf(filename);
  return ACCEPTED_EXTENSIONS.includes(ext as (typeof ACCEPTED_EXTENSIONS)[number])
    ? MIME_BY_EXTENSION[ext as (typeof ACCEPTED_EXTENSIONS)[number]]
    : null;
}

/** Returns a message when the file cannot be used, or null when it is fine. */
export function fileProblem(file: { name: string; size: number }): string | null {
  if (!mimeForFile(file.name)) return `${file.name}: only PDF, PPTX, DOCX and TXT files are supported.`;
  if (file.size === 0) return `${file.name} is empty.`;
  if (file.size > MAX_FILE_BYTES) return `${file.name} is larger than 20 MB.`;
  return null;
}

/** Extracts the video id from a YouTube link, or null when the link is not a YouTube video. */
export function youtubeVideoId(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, "");
  let id: string | null = null;
  if (host === "youtu.be") {
    id = url.pathname.split("/")[1] ?? null;
  } else if (host === "youtube.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const match = /^\/(shorts|embed|live)\/([^/]+)/.exec(url.pathname);
      id = match?.[2] ?? null;
    }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

/** Keeps a filename safe to use inside a storage path. */
export function safeFileName(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+/, "");
  return cleaned.slice(-100) || "file";
}
