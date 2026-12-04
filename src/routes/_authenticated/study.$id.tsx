import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  BrainCircuit,
  Layers,
  ListChecks,
  MessagesSquare,
  NotebookText,
  type LucideIcon,
} from "lucide-react";

import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DIFFICULTIES, LANGUAGES, labelFor, SOURCE_TYPES, SUMMARY_LEVELS } from "@/lib/study-options";
import { studySetQuery } from "@/lib/study-sets";

const TABS: ReadonlyArray<{ value: string; label: string; icon: LucideIcon; empty: string; hint: string }> = [
  { value: "notes", label: "Notes", icon: NotebookText, empty: "No notes yet", hint: "Your notes for this study set will appear here." },
  { value: "flashcards", label: "Flashcards", icon: Layers, empty: "No flashcards yet", hint: "Flashcards for quick revision will appear here." },
  { value: "quiz", label: "Quiz", icon: ListChecks, empty: "No quiz yet", hint: "Practice questions for this study set will appear here." },
  { value: "chat", label: "AI Chat", icon: MessagesSquare, empty: "No messages yet", hint: "Your questions and answers about this material will appear here." },
  { value: "mindmap", label: "Mind Map", icon: BrainCircuit, empty: "No mind map yet", hint: "A map of how the topics connect will appear here." },
];

export const Route = createFileRoute("/_authenticated/study/$id")({
  validateSearch: (s: Record<string, unknown>): { tab?: string } => {
    const tab = s["tab"];
    return typeof tab === "string" && TABS.some((t) => t.value === tab) ? { tab } : {};
  },
  head: () => ({ meta: [{ title: "Study Workspace — PadhAI" }] }),
  component: StudyWorkspace,
});

function StudyWorkspace() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: set, isPending, isError } = useQuery(studySetQuery(id));
  const activeTab = search.tab ?? "notes";

  if (isPending) {
    return (
      <div aria-busy="true" className="space-y-6">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (isError || !set) {
    return (
      <div role="alert" className="mx-auto max-w-md rounded-2xl border border-border bg-card p-8 text-center">
        <h1 className="text-xl font-semibold text-foreground">
          {isError ? "Could not load this study set" : "Study set not found"}
        </h1>
        <p className="mt-1.5 text-muted-foreground">It may have been deleted.</p>
        <Button asChild className="mt-6">
          <Link to="/dashboard">Back to dashboard</Link>
        </Button>
      </div>
    );
  }

  return (
    <div>
      <Button asChild variant="ghost" size="sm" className="-ml-3 text-muted-foreground">
        <Link to="/dashboard">
          <ArrowLeft aria-hidden="true" /> Dashboard
        </Link>
      </Button>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <h1 className="min-w-0 break-words text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {set.title}
        </h1>
        <StatusBadge status={set.status} />
      </div>
      <ul aria-label="Study set details" className="mt-3 flex flex-wrap gap-2">
        <li><Badge variant="secondary">{labelFor(SOURCE_TYPES, set.sources[0]?.source_type)}</Badge></li>
        <li><Badge variant="secondary">{labelFor(LANGUAGES, set.language)}</Badge></li>
        <li><Badge variant="secondary">{labelFor(SUMMARY_LEVELS, set.summary_level)}</Badge></li>
        <li><Badge variant="secondary">{labelFor(DIFFICULTIES, set.difficulty)}</Badge></li>
      </ul>

      {set.status === "failed" ? (
        <p role="alert" className="mt-5 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {set.error_message ?? "We couldn't prepare this study set."}
        </p>
      ) : null}

      <Tabs
        value={activeTab}
        onValueChange={(tab) => void navigate({ search: { tab }, replace: true })}
        className="mt-8"
      >
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <TabsList className="h-auto w-max">
            {TABS.map(({ value, label, icon: Icon }) => (
              <TabsTrigger key={value} value={value} className="gap-1.5 px-3 py-2">
                <Icon aria-hidden="true" className="size-4" />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {TABS.map(({ value, icon: Icon, empty, hint }) => (
          <TabsContent key={value} value={value} className="mt-5">
            <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
              <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
                <Icon aria-hidden="true" className="size-7" />
              </span>
              <h2 className="mt-5 text-lg font-semibold text-foreground">{empty}</h2>
              <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted-foreground">{hint}</p>
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
