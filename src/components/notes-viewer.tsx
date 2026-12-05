import { BookOpen, FileText, Timer, LayoutGrid } from "lucide-react";
import { useMemo } from "react";
import { cn } from "@/lib/utils";

interface CitationRef {
  type: "timestamp" | "page" | "slide" | "section";
  value: number | string;
}

interface CitationChip {
  label: string;
  href?: string;
  onClick?: () => void;
  type: "timestamp" | "page" | "slide" | "section";
}

interface NotesViewerProps {
  markdown: string;
  segments: Array<{ text: string; start_seconds?: number; page?: number; slide?: number; section?: string }>;
  youtubeId?: string;
}

function parseMarkdownWithCitations(markdown: string): Array<{ type: "text" | "citation"; content: string; refs?: CitationRef[] }> {
  const parts: Array<{ type: "text" | "citation"; content: string; refs?: CitationRef[] }> = [];
  let lastIndex = 0;

  const citationRegex = /\[(\d+(?:[,\-]\s*\d+)*)\]/g;
  let match;

  while ((match = citationRegex.exec(markdown)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: "text", content: markdown.slice(lastIndex, match.index) });
    }

    const refStr = match[1];
    const refs: CitationRef[] = [];
    const numbers = refStr.split(/[,\-]/).map((n) => parseInt(n.trim(), 10)).filter((n) => !isNaN(n));

    for (const num of numbers) {
      refs.push({ type: "section", value: num });
    }

    parts.push({ type: "citation", content: match[0], refs });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < markdown.length) {
    parts.push({ type: "text", content: markdown.slice(lastIndex) });
  }

  return parts;
}

function resolveCitationRefs(
  refs: CitationRef[],
  segments: Array<{ text: string; start_seconds?: number; page?: number; slide?: number; section?: string }>,
  youtubeId?: string,
): CitationChip[] {
  return refs.map((ref) => {
    const idx = typeof ref.value === "number" ? (ref.value as number) - 1 : -1;
    const segment = idx >= 0 && idx < segments.length ? segments[idx] : null;

    if (!segment) {
      return { label: String(ref.value), type: "section" as const };
    }

    if (segment.start_seconds != null) {
      const seconds = Math.floor(segment.start_seconds);
      const mins = Math.floor(seconds / 60);
      const secs = seconds % 60;
      return {
        label: `${mins}:${String(secs).padStart(2, "0")}`,
        href: youtubeId ? `https://www.youtube.com/watch?v=${youtubeId}&t=${seconds}` : undefined,
        type: "timestamp" as const
      };
    }

    if (segment.page != null) {
      return { label: `Page ${segment.page}`, type: "page" as const };
    }

    if (segment.slide != null) {
      return { label: `Slide ${segment.slide}`, type: "slide" as const };
    }

    return { label: segment.section ?? `Section ${ref.value}`, type: "section" as const };
  });
}

export function NotesViewer({ markdown, segments, youtubeId }: NotesViewerProps) {
  const parsed = useMemo(() => parseMarkdownWithCitations(markdown), [markdown]);

  return (
    <div className="prose prose-slate dark:prose-invert max-w-none">
      {parsed.map((part, index) => {
        if (part.type === "text") {
          return <p key={index} className="whitespace-pre-wrap">{part.content}</p>;
        }

        const chips = part.refs ? resolveCitationRefs(part.refs, segments, youtubeId) : [];
        return (
          <span key={index} className="flex flex-wrap gap-1.5">
            {chips.map((chip, ci) => (
              <a
                key={ci}
                href={chip.href}
                target={chip.href ? "_blank" : undefined}
                rel={chip.href ? "noopener noreferrer" : undefined}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary transition-colors hover:bg-primary/20",
                  chip.href && "cursor-pointer hover:underline",
                )}
              >
                {chip.type === "timestamp" && <Timer className="size-3" />}
                {chip.type === "page" && <FileText className="size-3" />}
                {chip.type === "slide" && <LayoutGrid className="size-3" />}
                {chip.type === "section" && <BookOpen className="size-3" />}
                {chip.label}
              </a>
            ))}
          </span>
        );
      })}
    </div>
  );
}