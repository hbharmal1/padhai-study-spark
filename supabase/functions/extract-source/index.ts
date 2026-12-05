import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import JSZip from "https://esm.sh/jszip@3.10.1";
import * as unpdf from "https://esm.sh/unpdf@0.10.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface ExtractRequest {
  study_set_id: string;
  source_type: "youtube" | "file" | "text";
  url?: string;
  file_data?: string; // base64 encoded
  file_name?: string;
  file_type?: string;
  text?: string;
}

interface ExtractResponse {
  success: boolean;
  segments?: Array<{ text: string; start_seconds?: number; page?: number; slide?: number; section?: string }>;
  metadata?: Record<string, unknown>;
  error?: string;
  error_code?: string;
}

const GEMINI_MODEL = "gemini-4-hydrogen";

function parseYouTubeUrl(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^(www\.|m\.|music\.)/, "");
    if (host === "youtu.be") {
      return u.pathname.split("/")[1]?.split("?")[0] ?? null;
    }
    if (host === "youtube.com") {
      if (u.pathname === "/watch") return u.searchParams.get("v");
      const match = /^\/(shorts|embed|live)\/([^/]+)/.exec(u.pathname);
      return match?.[2] ?? null;
    }
  } catch {}
  return null;
}

function isBotCheckPage(html: string): boolean {
  const lower = html.toLowerCase();
  return lower.includes("sign in to confirm you") ||
         lower.includes("not a bot") ||
         lower.includes("consent") ||
         lower.includes("before you continue") ||
         lower.includes("captcha") ||
         lower.includes("unusual traffic");
}

function parseTranscriptXml(xml: string): Array<{ text: string; start_seconds: number }> {
  const segments: Array<{ text: string; start_seconds: number }> = [];
  const textRegex = /<text[^>]*start="([^"]*)"[^>]*dur="([^"]*)"[^>]*>([^<]*)<\/text>/g;
  let match;
  while ((match = textRegex.exec(xml)) !== null) {
    const start = parseFloat(match[1]);
    const text = match[3]
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
    if (text.trim()) {
      segments.push({ text: text.trim(), start_seconds: start });
    }
  }
  return segments;
}

function groupTranscriptSegments(
  segments: Array<{ text: string; start_seconds: number }>,
  targetDuration: number = 45
): Array<{ text: string; start_seconds: number }> {
  if (segments.length === 0) return [];
  const grouped: Array<{ text: string; start_seconds: number }> = [];
  let currentText = "";
  let currentStart = segments[0].start_seconds;

  for (const seg of segments) {
    currentText += (currentText ? " " : "") + seg.text;
    if (seg.start_seconds - currentStart >= targetDuration) {
      grouped.push({ text: currentText.trim(), start_seconds: currentStart });
      currentText = "";
      currentStart = seg.start_seconds;
    }
  }
  if (currentText.trim()) {
    grouped.push({ text: currentText.trim(), start_seconds: currentStart });
  }
  return grouped;
}

function sanitizeDebug(debug: Record<string, unknown>): Record<string, unknown> {
  return {
    attempt_method: debug.attempt_method ?? null,
    http_status: debug.http_status ?? null,
    playability_status: debug.playability_status ?? null,
    caption_tracks_count: debug.caption_tracks_count ?? null,
    gemini_http_status: debug.gemini_http_status ?? null,
    gemini_error: debug.gemini_error ?? null,
  };
}

function shortGeminiError(message: unknown): string | null {
  if (typeof message !== "string") return null;
  return message
    .replace(/https?:\/\/\S+/gi, "[URL]")
    .replace(/(key|token|authorization)\s*[:=]\s*[^\s,;]+/gi, "$1=[redacted]")
    .slice(0, 180);
}

async function geminiFallback(
  videoId: string,
  debug: Record<string, unknown>,
): Promise<Array<{ text: string; start_seconds?: number }>> {
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (!geminiKey) return [];

  debug.attempt_method = "gemini";
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": geminiKey,
    },
    body: JSON.stringify({
      model: GEMINI_MODEL,
      input: [
        {
          type: "text",
          text: `Extract a verbatim transcript from this public YouTube video. Return only JSON with a segments array; each item has text and start_seconds only when the timestamp is known. Use an empty segments array if you cannot access a transcript. Do not invent timestamps.`,
        },
        { type: "video", uri: `https://www.youtube.com/watch?v=${videoId}` },
      ],
    }),
  });

  debug.gemini_http_status = response.status;
  const data = await response.json();
  if (!response.ok) {
    debug.gemini_error = shortGeminiError(data?.error?.message);
    return [];
  }

  const outputText = typeof data?.output_text === "string"
    ? data.output_text
    : data?.output?.flatMap((item: any) => item?.content ?? [])
      .find((item: any) => typeof item?.text === "string")?.text;
  if (typeof outputText !== "string") return [];

  try {
    const jsonText = outputText.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    const parsed = JSON.parse(jsonText);
    return Array.isArray(parsed?.segments)
      ? parsed.segments
        .filter((segment: any) => typeof segment.text === "string" && segment.text.trim())
        .map((segment: any) => ({
          text: segment.text.trim(),
          ...(typeof segment.start_seconds === "number" ? { start_seconds: segment.start_seconds } : {}),
        }))
      : [];
  } catch {
    debug.gemini_error = "Gemini returned an invalid transcript response";
    return [];
  }
}

async function fetchYouTubeTranscript(
  videoId: string,
  debug: Record<string, unknown>,
): Promise<{ segments: Array<{ text: string; start_seconds?: number }>; source: "captions" | "gemini" }> {
  let hadBlockedFetch = false;
  let playabilityStatus: string | undefined;
  let captionTracksCount: number | undefined;

  // Try 1: Direct timedtext endpoint (legacy)
  const timedtextLangs = ["en", "en-US", "en-GB", "hi", "mr", "es", "fr", "de", "ja", "ko", "pt", "ru", "zh"];
  for (const lang of timedtextLangs) {
    const url = `https://www.youtube.com/api/timedtext?v=${videoId}&lang=${lang}&fmt=json3`;
    debug.attempt_method = "timedtext";
    try {
      const response = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; PadhAI/1.0)" } });
      debug.http_status = response.status;
      const text = await response.text();
      const isBlockedPage = isBotCheckPage(text);
      if (isBlockedPage) hadBlockedFetch = true;

      if (!response.ok) continue;
      if (isBlockedPage) continue;

      const segments = parseTranscriptXml(text);
      if (segments.length > 0) {
        return { segments, source: "captions" };
      }
    } catch (e) {
      debug.http_status = null;
      hadBlockedFetch ||= e instanceof Error && /bot|captcha|sign in/i.test(e.message);
    }
  }

  // Try 2: Innertube player endpoint (modern)
  const innertubeUrl = `https://www.youtube.com/youtubei/v1/player?key=${Deno.env.get("YOUTUBE_INNERTUBE_KEY") ?? "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8"}`;
  const innertubeBody = {
    context: {
      client: {
        clientName: "WEB",
        clientVersion: "2.20240101.00.00",
        hl: "en",
        gl: "US",
      },
    },
    videoId,
    playbackContext: {
      contentPlaybackContext: {
        html5Preference: "HTML5_PREF_WANTS",
      },
    },
  };
  debug.attempt_method = "innertube";
  try {
    const response = await fetch(innertubeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (compatible; PadhAI/1.0)",
        "Origin": "https://www.youtube.com",
        "Referer": `https://www.youtube.com/watch?v=${videoId}`,
      },
      body: JSON.stringify(innertubeBody),
    });
    debug.http_status = response.status;
    const data = await response.json();

    const playability = data?.playabilityStatus;
    playabilityStatus = typeof playability?.status === "string" ? playability.status : undefined;
    debug.playability_status = playabilityStatus ?? null;
    const tracks = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
    captionTracksCount = Array.isArray(tracks) ? tracks.length : 0;
    debug.caption_tracks_count = captionTracksCount;

    if (playabilityStatus !== "OK") {
      hadBlockedFetch = true;
    } else if (response.ok && captionTracksCount > 0) {
      // Prefer English tracks
      const enTrack = tracks.find((t: any) => t.languageCode?.startsWith("en")) ?? tracks[0];
      if (enTrack?.baseUrl) {
        const captionResponse = await fetch(enTrack.baseUrl, {
          headers: { "User-Agent": "Mozilla/5.0 (compatible; PadhAI/1.0)" },
        });
        const captionText = await captionResponse.text();
        const segments = parseTranscriptXml(captionText);
        if (segments.length > 0) {
          return { segments, source: "captions" };
        }
      }
    }
  } catch (e) {
    debug.http_status = null;
  }

  try {
    const segments = await geminiFallback(videoId, debug);
    if (segments.length > 0) return { segments, source: "gemini" };
  } catch (e) {
    debug.gemini_error = shortGeminiError(e instanceof Error ? e.message : "Gemini request failed");
  }

  if (hadBlockedFetch || (playabilityStatus !== undefined && playabilityStatus !== "OK")) {
    throw new Error("FETCH_BLOCKED");
  }
  if (playabilityStatus === "OK" && captionTracksCount === 0) {
    throw new Error("NO_CAPTIONS");
  }
  throw new Error("NO_TRANSCRIPT");
}

async function fetchYouTubeMetadata(videoId: string): Promise<{ title: string; thumbnail: string }> {
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`;
    const response = await fetch(oembedUrl);
    if (response.ok) {
      const data = await response.json();
      return { title: data.title, thumbnail: data.thumbnail_url };
    }
  } catch {}
  return { title: `YouTube Video (${videoId})`, thumbnail: `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg` };
}

async function extractPdfText(fileData: Uint8Array): Promise<Array<{ text: string; page: number }>> {
  try {
    const pdf = await unpdf.getDocument(new Uint8Array(fileData));
    const segments: Array<{ text: string; page: number }> = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const text = textContent.items
        .map((item: any) => item.str)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (text) {
        segments.push({ text, page: i });
      }
    }
    return segments;
  } catch (error) {
    console.error("PDF extraction error:", error);
    throw new Error("Failed to extract text from PDF. File may be corrupted or password-protected.");
  }
}

async function extractPptxText(fileData: Uint8Array): Promise<Array<{ text: string; slide: number; section?: string }>> {
  try {
    const zip = await JSZip.loadAsync(fileData);
    const segments: Array<{ text: string; slide: number; section?: string }> = [];
    const slideFiles = Object.keys(zip.files).filter((name) => name.startsWith("ppt/slides/slide") && name.endsWith(".xml")).sort((a, b) => {
      const numA = parseInt(a.match(/slide(\d+)\.xml/)?.[1] ?? "0", 10);
      const numB = parseInt(b.match(/slide(\d+)\.xml/)?.[1] ?? "0", 10);
      return numA - numB;
    });

    for (const slideFile of slideFiles) {
      const slideNum = parseInt(slideFile.match(/slide(\d+)\.xml/)?.[1] ?? "0", 10);
      const content = await zip.files[slideFile].async("text");
      const textMatches = content.match(/<a:t[^>]*>([^<]*)<\/a:t>/g);
      if (textMatches) {
        const slideText = textMatches
          .map((m) => m.replace(/<a:t[^>]*>/, "").replace("</a:t>", ""))
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        if (slideText) {
          const sectionMatch = slideText.match(/^[^.!?]{1,100}[.!?]/);
          const section = sectionMatch ? sectionMatch[0] : `Slide ${slideNum}`;
          segments.push({ text: slideText, slide: slideNum, section });
        }
      }
    }
    return segments;
  } catch (error) {
    console.error("PPTX extraction error:", error);
    throw new Error("Failed to extract text from PPTX. File may be corrupted.");
  }
}

async function extractDocxText(fileData: Uint8Array): Promise<Array<{ text: string; section?: string }>> {
  try {
    const zip = await JSZip.loadAsync(fileData);
    const content = await zip.files["word/document.xml"]?.async("text");
    if (!content) throw new Error("No document.xml found");

    const segments: Array<{ text: string; section?: string }> = [];
    let currentSection = "Document";
    let currentText = "";

    const paraRegex = /<w:p[^>]*>.*?<\/w:p>/g;
    const styleRegex = /<w:pStyle[^>]*w:val="([^"]*)"[^>]*\/>/;
    const textRegex = /<w:t[^>]*>([^<]*)<\/w:t>/g;

    let match;
    while ((match = paraRegex.exec(content)) !== null) {
      const para = match[0];
      const styleMatch = styleRegex.exec(para);
      const style = styleMatch?.[1] ?? "";
      const texts = [...para.matchAll(textRegex)].map((m) => m[1]).join("");
      const cleanText = texts.replace(/\s+/g, " ").trim();

      if (!cleanText) continue;

      const isHeading = style.startsWith("Heading");

      if (isHeading && currentText) {
        segments.push({ text: currentText.trim(), section: currentSection });
        currentText = "";
      }
      if (isHeading) {
        currentSection = cleanText;
      } else {
        currentText += (currentText ? "\n\n" : "") + cleanText;
      }
    }
    if (currentText) {
      segments.push({ text: currentText.trim(), section: currentSection });
    }
    return segments;
  } catch (error) {
    console.error("DOCX extraction error:", error);
    throw new Error("Failed to extract text from DOCX. File may be corrupted.");
  }
}

function extractTxtText(text: string): Array<{ text: string }> {
  const chunks = text
    .split(/\n\s*\n/)
    .map((c) => c.trim())
    .filter((c) => c.length > 0);
  return chunks.map((chunk) => ({ text: chunk }));
}

function parseManualTranscript(text: string): Array<{ text: string; start_seconds?: number }> {
  const lines = text.split("\n").map(l => l.trim()).filter(l => l.length > 0);
  const segments: Array<{ text: string; start_seconds?: number }> = [];

  // Pattern: timestamp on its own line (YouTube "Show transcript" format)
  // e.g., "0:12", "1:02:45", "[12:30]", "00:12:30"
  const timestampRegex = /^(?:\[)?(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\])?$/;

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const tsMatch = line.match(timestampRegex);
    if (tsMatch && i + 1 < lines.length) {
      // This line is a timestamp, next line is text
      const hours = parseInt(tsMatch[3] ?? "0", 10);
      const minutes = parseInt(tsMatch[1], 10);
      const seconds = parseInt(tsMatch[2], 10);
      const startSeconds = hours * 3600 + minutes * 60 + seconds;
      const transcriptText = lines[i + 1];
      if (transcriptText.trim()) {
        segments.push({ text: transcriptText.trim(), start_seconds: startSeconds });
      }
      i += 2;
    } else {
      // No timestamp, just text
      if (line.trim()) {
        segments.push({ text: line.trim() });
      }
      i++;
    }
  }
  return segments;
}

function detectFileType(buffer: Uint8Array, fileName: string): string | null {
  const header = Array.from(buffer.slice(0, 8)).map((b) => b.toString(16).padStart(2, "0")).join(" ");
  if (header.startsWith("25 50 44 46")) return "pdf";
  if (header.startsWith("50 4b 03 04") || header.startsWith("50 4b 05 06") || header.startsWith("50 4b 07 08")) {
    return "zip";
  }
  if (header.startsWith("ef bb bf") || /^[\x00-\x7F]*$/.test(new TextDecoder().decode(buffer.slice(0, 100)))) {
    return "txt";
  }
  return null;
}

serve(async (req) => {
  const debug: Record<string, unknown> = {};
  try {
    if (req.method === "OPTIONS") {
      return new Response("ok", { headers: corsHeaders });
    }

    if (req.method !== "POST") {
      return new Response(JSON.stringify({ success: false, error: "Method not allowed" }), {
        status: 405,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Verify JWT from Authorization header
    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ success: false, error: "Missing or invalid authorization" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.slice(7);
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return new Response(JSON.stringify({ success: false, error: "Invalid or expired token" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Use service role client with explicit user_id check (works even if SUPABASE_ANON_KEY is not set)
    // For the study_sets lookup, we verify ownership explicitly without relying on RLS
    let body: ExtractRequest;
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ success: false, error: "Invalid JSON body" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { study_set_id, source_type, url, file_data, file_name, file_type, text } = body;

    // Validate study_set_id
    if (!study_set_id || typeof study_set_id !== "string") {
      return new Response(JSON.stringify({ success: false, error: "study_set_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify study_set belongs to user using service role client with explicit user_id check
    // (avoids RLS issues; ownership is explicit)
    const { data: studySet, error: setError } = await supabase
      .from("study_sets")
      .select("id, user_id")
      .eq("id", study_set_id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (setError) {
      console.error("Study set query error", { message: setError.message, code: setError.code, hint: setError.hint });
      return new Response(JSON.stringify({ success: false, error: `Could not verify study set: ${setError.code}` }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!studySet) {
      return new Response(JSON.stringify({
        success: false,
        error: "Study set not found or access denied"
      }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (source_type === "youtube") {
      if (!url || typeof url !== "string") {
        return new Response(JSON.stringify({ success: false, error: "YouTube URL is required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const videoId = parseYouTubeUrl(url);
      if (!videoId) {
        return new Response(JSON.stringify({ success: false, error: "Invalid YouTube URL format" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      let segments: Array<{ text: string; start_seconds?: number }>;
      let metadata: Record<string, unknown>;
      try {
        const result = await fetchYouTubeTranscript(videoId, debug);
        segments = result.segments;
        const meta = await fetchYouTubeMetadata(videoId);
        metadata = {
          video_id: videoId,
          title: meta.title,
          thumbnail: meta.thumbnail,
          transcript_source: result.source,
        };
      } catch (e) {
        if (e instanceof Error && e.message === "NO_CAPTIONS") {
          return new Response(JSON.stringify({
            success: false,
            error: "This video has no captions available",
            error_code: "NO_CAPTIONS",
            debug: sanitizeDebug(debug),
          }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        if (e instanceof Error && e.message === "FETCH_BLOCKED") {
          return new Response(JSON.stringify({
            success: false,
            error: "We couldn't fetch captions automatically. Paste the transcript below.",
            error_code: "FETCH_BLOCKED",
            debug: sanitizeDebug(debug),
          }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        if (e instanceof Error && e.message === "NO_TRANSCRIPT") {
          return new Response(JSON.stringify({
            success: false,
            error: "We couldn't extract a transcript from this video",
            error_code: "NO_TRANSCRIPT",
            debug: sanitizeDebug(debug),
          }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        throw e;
      }

      return new Response(JSON.stringify({ success: true, segments, metadata }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (source_type === "text") {
      if (!text || typeof text !== "string") {
        return new Response(JSON.stringify({ success: false, error: "Text content is required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Check if this is a manual YouTube transcript paste with timestamps
      const isManualYoutube = url && parseYouTubeUrl(url);
      let segments: Array<{ text: string; start_seconds?: number }>;
      if (isManualYoutube) {
        segments = parseManualTranscript(text);
        const meta = await fetchYouTubeMetadata(parseYouTubeUrl(url)!);
        const metadata = {
          video_id: parseYouTubeUrl(url),
          title: meta.title,
          thumbnail: meta.thumbnail,
          transcript_source: "manual",
        };
        return new Response(JSON.stringify({ success: true, segments, metadata }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      segments = extractTxtText(text);
      return new Response(JSON.stringify({ success: true, segments, metadata: { characters: text.length } }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (source_type === "file") {
      if (!file_data || !file_name) {
        return new Response(JSON.stringify({ success: false, error: "File data and name are required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const MAX_SIZE = 25 * 1024 * 1024; // 25 MB
      const fileBuffer = Uint8Array.from(atob(file_data), (c) => c.charCodeAt(0));
      if (fileBuffer.length > MAX_SIZE) {
        return new Response(JSON.stringify({ success: false, error: "File exceeds 25 MB limit" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Detect actual file type
      const detectedType = detectFileType(fileBuffer, file_name);
      const ext = file_name.split(".").pop()?.toLowerCase() ?? "";

      if (ext === "ppt" || ext === "doc") {
        return new Response(JSON.stringify({ success: false, error: "Please save as PPTX/DOCX and upload again" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      let segments: Array<{ text: string; page?: number; slide?: number; section?: string }> = [];
      let metadata: Record<string, unknown> = { filename: file_name, size: fileBuffer.length, content_type: file_type };

      if (ext === "pdf" || detectedType === "pdf") {
        segments = await extractPdfText(fileBuffer);
      } else if (ext === "pptx") {
        segments = await extractPptxText(fileBuffer);
      } else if (ext === "docx") {
        segments = await extractDocxText(fileBuffer);
      } else if (ext === "txt" || detectedType === "txt") {
        const textContent = new TextDecoder().decode(fileBuffer);
        segments = extractTxtText(textContent);
      } else {
        return new Response(JSON.stringify({ success: false, error: "Unsupported file type. Use PDF, PPTX, DOCX, or TXT." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (segments.length === 0) {
        return new Response(JSON.stringify({ success: false, error: "This file has no readable text. OCR is not supported yet, please upload a text-based file." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true, segments, metadata }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: false, error: "Invalid source_type" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({
      success: false,
      error: "Something went wrong",
      error_code: "INTERNAL",
      debug: { message: error instanceof Error ? error.message : String(error) },
    }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
