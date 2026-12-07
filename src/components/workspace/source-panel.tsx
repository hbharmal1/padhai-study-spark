import { BookText, ChevronLeft, ChevronRight, FileText, Plus, Youtube } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DIFFICULTIES, LANGUAGES, labelFor, SUMMARY_LEVELS } from "@/lib/study-options";
import { cn } from "@/lib/utils";

type Source = {
  id: string;
  source_type: string;
  filename: string | null;
  url: string | null;
  segments: unknown;
};

interface SourcePanelProps {
  title: string;
  language: string;
  summaryLevel: string;
  difficulty: string;
  status: string;
  sources: Source[];
  isLoading: boolean;
  collapsed: boolean;
  onToggleCollapse?: () => void;
}

function sourceLabel(source: Source) {
  if (source.filename) return source.filename;
  if (source.source_type === "youtube") return "YouTube video";
  if (source.source_type === "text") return "Pasted text";
  return "Study source";
}

function sourceIcon(type: string) {
  if (type === "youtube") return Youtube;
  if (type === "file") return FileText;
  return BookText;
}

export function SourcePanel({ title, language, summaryLevel, difficulty, status, sources, isLoading, collapsed, onToggleCollapse }: SourcePanelProps) {
  if (collapsed) {
    return (
      <aside className="hidden h-full flex-col items-center gap-3 border-r border-border bg-card/40 py-4 lg:flex" aria-label="Sources panel collapsed">
        <Button type="button" variant="ghost" size="icon" aria-label="Expand sources panel" onClick={onToggleCollapse}>
          <ChevronRight aria-hidden="true" />
        </Button>
        <span className="text-xs font-semibold text-muted-foreground [writing-mode:vertical-rl]">SOURCES</span>
      </aside>
    );
  }

  return (
    <aside className={cn("flex h-full min-h-0 flex-col border-r border-border bg-card/40", "lg:min-w-0")} aria-label="Sources">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold text-foreground">Sources <span className="ml-1 text-muted-foreground">{sources.length}</span></h2>
        <div className="flex items-center gap-1">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0}>
                  <Button type="button" size="icon" variant="ghost" disabled aria-label="Add source, coming soon">
                    <Plus aria-hidden="true" className="size-4" />
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>Coming soon</TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <Button type="button" variant="ghost" size="icon" className="hidden lg:inline-flex" onClick={onToggleCollapse} aria-label="Collapse sources panel">
            <ChevronLeft aria-hidden="true" />
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div>
          <p className="break-words text-base font-semibold leading-snug text-foreground">{title}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Badge variant="secondary">{labelFor(LANGUAGES, language)}</Badge>
            <Badge variant="secondary">{labelFor(SUMMARY_LEVELS, summaryLevel)}</Badge>
            <Badge variant="secondary">{labelFor(DIFFICULTIES, difficulty)}</Badge>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-2" aria-label="Loading sources" aria-busy="true">
            <Skeleton className="h-[74px] w-full rounded-xl" />
            <Skeleton className="h-[74px] w-full rounded-xl" />
          </div>
        ) : sources.length ? (
          <ul className="space-y-2">
            {sources.map((source) => {
              const Icon = sourceIcon(source.source_type);
              const segmentCount = Array.isArray(source.segments) ? source.segments.length : 0;
              return (
                <li key={source.id} className="rounded-xl border border-border bg-background/70 p-3">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                      <Icon aria-hidden="true" className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-medium text-foreground">{sourceLabel(source)}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <span className="capitalize">{source.source_type}</span>
                        <span aria-hidden="true">·</span>
                        <span>{segmentCount} {segmentCount === 1 ? "segment" : "segments"}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{status}</span>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="rounded-xl border border-dashed border-border px-4 py-7 text-center">
            <FileText aria-hidden="true" className="mx-auto size-7 text-muted-foreground" />
            <p className="mt-2 text-sm font-medium text-foreground">No sources yet</p>
            <p className="mt-1 text-xs text-muted-foreground">Sources added to this set will appear here.</p>
          </div>
        )}
      </div>
    </aside>
  );
}
