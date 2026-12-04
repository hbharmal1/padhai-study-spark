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

async function fetchYouTubeTranscript(videoId: string): Promise<Array<{ text: string; start_seconds: number }>> {
  // Use youtube-transcript package approach
  const transcriptUrl = `https://www.youtube.com/api/timedtext?v=${videoId}&lang=en&fmt=json3`;
  const response = await fetch(transcriptUrl);
  if (!response.ok) {
    // Try alternative languages
    for (const lang of ["en", "en-US", "en-GB", "hi", "mr", "es", "fr", "de"]) {
      const altUrl = `https://www.youtube.com/api/timedtext?v=${videoId}&lang=${lang}&fmt=json3`;
      const altResponse = await fetch(altUrl);
      if (altResponse.ok) {
        return parseTranscriptXml(await altResponse.text());
      }
    }
    throw new Error("NO_TRANSCRIPT");
  }
  return parseTranscriptXml(await response.text());
}

function parseTranscriptXml(xml: string): Array<{ text: string; start_seconds: number }> {
  const segments: Array<{ text: string; start_seconds: number }> = [];
  const textRegex = /<text[^>]*start="([^"]*)"[^>]*dur="([^"]*)"[^>]*>([^<]*)<\/text>/g;
  let match;
  while ((match = textRegex.exec(xml)) !== null) {
    const start = parseFloat(match[1]);
    const text = match[3].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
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
      // Extract text from <a:t> tags
      const textMatches = content.match(/<a:t[^>]*>([^<]*)<\/a:t>/g);
      if (textMatches) {
        const slideText = textMatches
          .map((m) => m.replace(/<a:t[^>]*>/, "").replace("</a:t>", ""))
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        if (slideText) {
          // Try to find title (first text in slide, often in a placeholder)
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

    // Parse paragraphs with style info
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

function detectFileType(buffer: Uint8Array, fileName: string): string | null {
  // Magic bytes detection
  const header = Array.from(buffer.slice(0, 8)).map((b) => b.toString(16).padStart(2, "0")).join(" ");
  if (header.startsWith("25 50 44 46")) return "pdf"; // %PDF
  if (header.startsWith("50 4b 03 04") || header.startsWith("50 4b 05 06") || header.startsWith("50 4b 07 08")) {
    // ZIP-based: PPTX, DOCX, etc. Check internal structure
    return "zip";
  }
  if (header.startsWith("ef bb bf") || /^[\x00-\x7F]*$/.test(new TextDecoder().decode(buffer.slice(0, 100)))) {
    return "txt";
  }
  return null;
}

serve(async (req) => {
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

  // Verify study_set belongs to user
  const { data: studySet, error: setError } = await supabase
    .from("study_sets")
    .select("id, user_id")
    .eq("id", study_set_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (setError || !studySet) {
    return new Response(JSON.stringify({ success: false, error: "Study set not found or access denied" }), {
      status: 403,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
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

      let segments: Array<{ text: string; start_seconds: number }>;
      let metadata: Record<string, unknown>;
      try {
        const rawSegments = await fetchYouTubeTranscript(videoId);
        if (rawSegments.length === 0) throw new Error("NO_TRANSCRIPT");
        segments = groupTranscriptSegments(rawSegments);
        const meta = await fetchYouTubeMetadata(videoId);
        metadata = { video_id: videoId, title: meta.title, thumbnail: meta.thumbnail };
      } catch (e) {
        if (e instanceof Error && e.message === "NO_TRANSCRIPT") {
          return new Response(JSON.stringify({ success: false, error: "No transcript available for this video", error_code: "NO_TRANSCRIPT" }), {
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

      const segments = extractTxtText(text);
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
    console.error("Extraction error:", error);
    return new Response(JSON.stringify({ success: false, error: error instanceof Error ? error.message : "Extraction failed" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});