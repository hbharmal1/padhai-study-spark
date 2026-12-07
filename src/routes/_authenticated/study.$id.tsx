import { lazy, Suspense, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, AudioLines, BookOpen, BrainCircuit, ChevronLeft, FileText, Layers, ListChecks, MessagesSquare, NotebookText, Sparkles, type LucideIcon } from "lucide-react";

import { StatusBadge } from "@/components/status-badge";
import { ChatPanel } from "@/components/workspace/chat-panel";
import { SourcePanel } from "@/components/workspace/source-panel";
import { StudioPanel, type StudioOutput } from "@/components/workspace/studio-panel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import {
  flashcardsQuery,
  notesQuery,
  quizAttemptsQuery,
  quizQuery,
  studySetKeys,
  studySetQuery,
  studySetSourcesQuery,
} from "@/lib/study-sets";

const NotesViewer = lazy(() => import("@/components/notes-viewer").then((module) => ({ default: module.NotesViewer })));
const FlashcardsViewer = lazy(() => import("@/components/flashcards-viewer").then((module) => ({ default: module.FlashcardsViewer })));
const QuizViewer = lazy(() => import("@/components/quiz-viewer").then((module) => ({ default: module.QuizViewer })));

export const Route = createFileRoute("/_authenticated/study/$id")({
  head: () => ({ meta: [{ title: "Study Workspace — PadhAI" }] }),
  component: StudyWorkspace,
});

type MobileTab = "sources" | "chat" | "studio";

function outputInfo(output: StudioOutput) {
  const info: Record<StudioOutput, { title: string; icon: LucideIcon }> = {
    notes: { title: "Notes", icon: NotebookText },
    flashcards: { title: "Flashcards", icon: Layers },
    quiz: { title: "Quiz", icon: ListChecks },
    mindmap: { title: "Mind Map", icon: BrainCircuit },
    audio: { title: "Audio Overview", icon: AudioLines },
    diagrams: { title: "Diagrams", icon: Sparkles },
  };
  return info[output];
}

function StudyWorkspace() {
  const { id } = Route.useParams();
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [repairing, setRepairing] = useState(false);
  const [repairError, setRepairError] = useState<string | null>(null);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>("chat");
  const [activeOutput, setActiveOutput] = useState<StudioOutput | null>(null);

  const { data: set, isPending, isError } = useQuery(studySetQuery(id));
  const sourceQueryState = useQuery(studySetSourcesQuery(id));
  const notesQueryState = useQuery(notesQuery(id));
  const flashcardsQueryState = useQuery(flashcardsQuery(id));
  const quizQueryState = useQuery(quizQuery(id));
  const attemptsQueryState = useQuery(quizAttemptsQuery(id));
  const sources = sourceQueryState.data ?? [];
  const notes = notesQueryState.data;
  const flashcards = flashcardsQueryState.data ?? [];
  const quiz = quizQueryState.data;
  const quizAttempts = attemptsQueryState.data ?? [];
  const allSegments = sources.flatMap((source) => {
    if (!Array.isArray(source.segments)) return [];
    return source.segments.flatMap((segment) => {
      if (!segment || typeof segment !== "object" || !("text" in segment) || typeof segment["text"] !== "string") return [];
      return [{
        text: segment["text"],
        ...(typeof segment["start_seconds"] === "number" ? { start_seconds: segment["start_seconds"] } : {}),
        ...(typeof segment["page"] === "number" ? { page: segment["page"] } : {}),
        ...(typeof segment["slide"] === "number" ? { slide: segment["slide"] } : {}),
        ...(typeof segment["section"] === "string" ? { section: segment["section"] } : {}),
      }];
    });
  });
  const youtubeSource = sources.find((source) => source.source_type === "youtube");
  const youtubeId = youtubeSource?.metadata && typeof youtubeSource.metadata === "object" && "video_id" in youtubeSource.metadata
    ? String(youtubeSource.metadata["video_id"])
    : undefined;

  const allMaterialLoaded = !notesQueryState.isPending && !flashcardsQueryState.isPending && !quizQueryState.isPending;
  const materialLoadFailed = notesQueryState.isError || flashcardsQueryState.isError || quizQueryState.isError;
  const missingMaterial = allMaterialLoaded && !materialLoadFailed && (!notes || !flashcards.length || !quiz);
  const canRepairMaterial = (missingMaterial || materialLoadFailed) && (set?.status === "completed" || set?.status === "ready" || set?.status === "failed");

  if (!user) return null;

  const regenerateMaterial = async () => {
    if (!set || repairing) return;
    setRepairing(true);
    setRepairError(null);
    try {
      const { error } = await supabase.from("study_sets")
        .update({ status: "extracted", error_message: null })
        .eq("id", id)
        .eq("user_id", user.id);
      if (error) throw new Error("Could not restart material generation.");
      queryClient.setQueryData(studySetKeys.detail(id), { ...set, status: "extracted", error_message: null });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["notes", id] }),
        queryClient.invalidateQueries({ queryKey: ["flashcards", id] }),
        queryClient.invalidateQueries({ queryKey: ["quiz", id] }),
      ]);
      await navigate({ to: "/processing/$id", params: { id } });
    } catch (error) {
      setRepairError(error instanceof Error ? error.message : "Could not restart material generation.");
      setRepairing(false);
    }
  };

  const openOutput = (output: StudioOutput) => {
    setActiveOutput(output);
    setMobileTab("chat");
  };
  const closeOutput = () => setActiveOutput(null);

  if (isPending) {
    return (
      <div aria-busy="true" className="-mx-4 -my-8 space-y-5 p-5 sm:-mx-6 sm:-my-10">
        <Skeleton className="h-12 w-full" />
        <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)_320px]">
          <Skeleton className="h-[70vh] rounded-2xl" />
          <Skeleton className="h-[70vh] rounded-2xl" />
          <Skeleton className="h-[70vh] rounded-2xl" />
        </div>
      </div>
    );
  }

  if (isError || !set) {
    return (
      <div role="alert" className="mx-auto max-w-md rounded-2xl border border-border bg-card p-8 text-center">
        <h1 className="text-xl font-semibold text-foreground">{isError ? "Could not load this study set" : "Study set not found"}</h1>
        <p className="mt-1.5 text-muted-foreground">It may have been deleted.</p>
        <Button asChild className="mt-6"><Link to="/dashboard">Back to dashboard</Link></Button>
      </div>
    );
  }

  const viewerLoading = <div aria-busy="true" className="space-y-4 p-5"><Skeleton className="h-8 w-1/2" /><Skeleton className="h-40 w-full" /><Skeleton className="h-40 w-full" /></div>;
  const mobileOnlyPanel = (tab: MobileTab) => mobileTab === tab || undefined;
  const titleAndStatus = (
    <>
      <div className="flex min-w-0 items-center gap-3">
        <Button asChild variant="ghost" size="icon" className="shrink-0" aria-label="Back to dashboard">
          <Link to="/dashboard"><ArrowLeft aria-hidden="true" /></Link>
        </Button>
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold text-foreground sm:text-lg">{set.title}</h1>
          <div className="mt-0.5 flex items-center gap-2"><StatusBadge status={set.status} /></div>
        </div>
      </div>
      {canRepairMaterial && (
        <Button type="button" variant="outline" size="sm" onClick={regenerateMaterial} disabled={repairing} className="shrink-0">
          {repairing ? "Starting…" : "Regenerate"}
        </Button>
      )}
    </>
  );

  const gridColumns = leftCollapsed
    ? rightCollapsed ? "lg:grid-cols-[56px_minmax(0,1fr)_56px]" : "lg:grid-cols-[56px_minmax(0,1fr)_320px]"
    : rightCollapsed ? "lg:grid-cols-[280px_minmax(0,1fr)_56px]" : "lg:grid-cols-[280px_minmax(0,1fr)_320px]";
  const selectedOutput = activeOutput ? outputInfo(activeOutput) : null;

  return (
    <div className="relative left-1/2 -mx-4 -my-8 flex h-[calc(100dvh-4rem)] w-screen max-w-none -translate-x-1/2 flex-col overflow-hidden bg-background sm:-mx-6 sm:-my-10">
      <header className="flex min-h-16 shrink-0 items-center justify-between gap-2 border-b border-border bg-background px-2 sm:px-5">
        {titleAndStatus}
      </header>

      {(set.status === "failed" || (set.status === "processing" && set.error_message)) && (
        <div role="alert" className="shrink-0 border-b border-destructive/20 bg-destructive/5 px-4 py-2.5 text-sm text-destructive sm:px-6">
          {set.error_message ?? "We couldn't prepare this study set."}
          {repairError && <span className="ml-2 font-medium">{repairError}</span>}
        </div>
      )}
      {materialLoadFailed && (
        <div role="alert" className="shrink-0 border-b border-destructive/20 bg-destructive/5 px-4 py-2.5 text-sm text-destructive sm:px-6">
          Study materials could not be loaded. Refresh the page and try again.
        </div>
      )}
      {canRepairMaterial && (
        <div className="hidden shrink-0 items-center justify-between border-b border-amber/30 bg-amber-soft px-6 py-2 text-sm lg:flex">
          <span className="text-foreground">{materialLoadFailed ? "Some materials could not be loaded." : "Some study materials are missing."}</span>
          {repairError && <span role="alert" className="text-destructive">{repairError}</span>}
          <Button type="button" size="sm" variant="outline" onClick={regenerateMaterial} disabled={repairing}>
            {repairing ? "Starting…" : "Generate missing materials"}
          </Button>
        </div>
      )}

      <div className={`grid min-h-0 flex-1 grid-cols-1 ${gridColumns}`}>
        <div className={`${mobileOnlyPanel("sources") ? "flex" : "hidden"} min-h-0 lg:flex`}>
          <SourcePanel
            title={set.title}
            language={set.language}
            summaryLevel={set.summary_level}
            difficulty={set.difficulty}
            status={set.status}
            sources={sources}
            isLoading={sourceQueryState.isPending}
            collapsed={leftCollapsed && mobileTab !== "sources"}
            onToggleCollapse={() => setLeftCollapsed((value) => !value)}
          />
        </div>

        <main className={`${mobileOnlyPanel("chat") || activeOutput ? "flex" : "hidden"} min-h-0 min-w-0 flex-col bg-background lg:flex`} aria-label="Study workspace">
          {activeOutput && selectedOutput ? (
            <>
              <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3 sm:px-5">
                <Button type="button" variant="ghost" size="icon" onClick={closeOutput} aria-label="Back to chat">
                  <ChevronLeft aria-hidden="true" />
                </Button>
                <selectedOutput.icon aria-hidden="true" className="size-5 text-brand" />
                <h2 className="truncate font-semibold text-foreground">{selectedOutput.title}</h2>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6">
                {activeOutput === "notes" && (
                  notesQueryState.isPending ? viewerLoading : notes ? (
                    <Suspense fallback={viewerLoading}>
                      <NotesViewer markdown={notes.content.markdown} segments={allSegments} {...(youtubeId ? { youtubeId } : {})} />
                    </Suspense>
                  ) : <EmptyOutput title="No notes yet" hint="Generate study material to create notes for this study set." icon={NotebookText} />
                )}
                {activeOutput === "flashcards" && (
                  flashcardsQueryState.isPending ? viewerLoading : (
                    <Suspense fallback={viewerLoading}>
                      <FlashcardsViewer flashcards={flashcards} studySetId={id} userId={user.id} />
                    </Suspense>
                  )
                )}
                {activeOutput === "quiz" && (
                  quizQueryState.isPending || attemptsQueryState.isPending ? viewerLoading : (
                    <Suspense fallback={viewerLoading}>
                      <QuizViewer quiz={quiz ?? null} studySetId={id} userId={user.id} previousAttempts={quizAttempts} />
                    </Suspense>
                  )
                )}
                {activeOutput === "mindmap" && <EmptyOutput title="Mind Map coming soon" hint="Topic maps will be available in a future update." icon={BrainCircuit} />}
                {activeOutput === "audio" && <EmptyOutput title="Audio Overview coming soon" hint="Listen to a spoken overview of your study set in a future update." icon={AudioLines} />}
                {activeOutput === "diagrams" && <EmptyOutput title="Diagrams coming soon" hint="Visual diagrams for your material will be available in a future update." icon={Sparkles} />}
              </div>
            </>
          ) : (
            <ChatPanel />
          )}
        </main>

        <div className={`${mobileOnlyPanel("studio") ? "flex" : "hidden"} min-h-0 lg:flex`}>
          <StudioPanel
            hasNotes={Boolean(notes)}
            flashcardCount={flashcards.length}
            quizCount={quiz?.questions.length ?? 0}
            collapsed={rightCollapsed && mobileTab !== "studio"}
            onToggleCollapse={() => setRightCollapsed((value) => !value)}
            onOpen={openOutput}
          />
        </div>
      </div>

      {!activeOutput && (
        <nav aria-label="Workspace panels" className="grid shrink-0 grid-cols-3 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
          <MobileTabButton active={mobileTab === "sources"} label="Sources" icon={FileText} onClick={() => setMobileTab("sources")} />
          <MobileTabButton active={mobileTab === "chat"} label="Chat" icon={MessagesSquare} onClick={() => setMobileTab("chat")} />
          <MobileTabButton active={mobileTab === "studio"} label="Studio" icon={BookOpen} onClick={() => setMobileTab("studio")} />
        </nav>
      )}
    </div>
  );
}

function MobileTabButton({ active, label, icon: Icon, onClick }: { active: boolean; label: string; icon: LucideIcon; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={`flex min-h-14 flex-col items-center justify-center gap-1 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${active ? "text-brand" : "text-muted-foreground"}`}
    >
      <Icon aria-hidden="true" className="size-5" />
      {label}
    </button>
  );
}

function EmptyOutput({ title, hint, icon: Icon }: { title: string; hint: string; icon: LucideIcon }) {
  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground"><Icon aria-hidden="true" className="size-7" /></span>
      <h3 className="mt-4 text-lg font-semibold text-foreground">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{hint}</p>
    </div>
  );
}
