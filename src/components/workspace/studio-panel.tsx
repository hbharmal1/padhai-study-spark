import { AudioLines, ChevronLeft, ChevronRight, GitFork, Layers, ListChecks, NotebookText, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type StudioOutput = "notes" | "flashcards" | "quiz" | "mindmap" | "audio" | "diagrams";

type OutputStatus = "ready" | "not-generated" | "coming-soon";
interface StudioItem {
  id: StudioOutput;
  title: string;
  description: string;
  status: OutputStatus;
  count?: number;
  icon: typeof NotebookText;
}

interface StudioPanelProps {
  hasNotes: boolean;
  flashcardCount: number;
  quizCount: number;
  collapsed: boolean;
  onToggleCollapse?: () => void;
  onOpen: (output: StudioOutput) => void;
}

function statusLabel(item: StudioItem) {
  if (item.status === "coming-soon") return "Coming soon";
  if (item.status === "not-generated") return "Not generated";
  return item.count !== undefined ? `${item.count} ${item.id === "flashcards" ? "cards" : "questions"}` : "Ready";
}

export function StudioPanel({ hasNotes, flashcardCount, quizCount, collapsed, onToggleCollapse, onOpen }: StudioPanelProps) {
  if (collapsed) {
    return (
      <aside className="hidden h-full flex-col items-center gap-3 border-l border-border bg-card/40 py-4 lg:flex" aria-label="Studio panel collapsed">
        <Button type="button" variant="ghost" size="icon" aria-label="Expand studio panel" onClick={onToggleCollapse}>
          <ChevronLeft aria-hidden="true" />
        </Button>
        <span className="text-xs font-semibold text-muted-foreground [writing-mode:vertical-rl]">STUDIO</span>
      </aside>
    );
  }

  const items: StudioItem[] = [
    { id: "notes", title: "Notes", description: "A clear summary of your sources", status: hasNotes ? "ready" : "not-generated", icon: NotebookText },
    { id: "flashcards", title: "Flashcards", description: "Review key terms and ideas", status: flashcardCount ? "ready" : "not-generated", count: flashcardCount, icon: Layers },
    { id: "quiz", title: "Quiz", description: "Check what you have learned", status: quizCount ? "ready" : "not-generated", count: quizCount, icon: ListChecks },
    { id: "mindmap", title: "Mind Map", description: "See how topics connect", status: "coming-soon", icon: GitFork },
    { id: "audio", title: "Audio Overview", description: "Listen to an overview", status: "coming-soon", icon: AudioLines },
    { id: "diagrams", title: "Diagrams", description: "Explore ideas visually", status: "coming-soon", icon: Sparkles },
  ];

  return (
    <aside className="flex h-full min-h-0 flex-col border-l border-border bg-card/40" aria-label="Studio">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Studio</h2>
          <p className="text-xs text-muted-foreground">Study tools</p>
        </div>
        <Button type="button" variant="ghost" size="icon" className="hidden lg:inline-flex" onClick={onToggleCollapse} aria-label="Collapse studio panel">
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-1">
          {items.map((item) => {
            const Icon = item.icon;
            const disabled = item.status === "coming-soon";
            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => onOpen(item.id)}
                className={cn(
                  "group min-w-0 rounded-xl border border-border bg-background/70 p-3 text-left transition-colors",
                  disabled ? "cursor-not-allowed opacity-75" : "hover:border-brand/40 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                )}
                aria-label={`${item.title}: ${statusLabel(item)}${disabled ? ", coming soon" : ", open"}`}
              >
                <div className="flex items-center gap-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <span className="min-w-0 truncate text-sm font-semibold text-foreground">{item.title}</span>
                </div>
                <p className="mt-2 line-clamp-2 min-h-8 text-xs leading-4 text-muted-foreground">{item.description}</p>
                <Badge variant={item.status === "ready" ? "secondary" : "outline"} className="mt-2 max-w-full truncate text-[10px]">
                  {statusLabel(item)}
                </Badge>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
