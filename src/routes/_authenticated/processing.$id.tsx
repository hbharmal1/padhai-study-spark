import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, Check, Loader2, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { generateStudyMaterial, studySetKeys, studySetQuery, type GenerationProgress } from "@/lib/study-sets";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/processing/$id")({
  head: () => ({ meta: [{ title: "Preparing your study set — PadhAI" }] }),
  component: Processing,
});

const STEPS = ["Saving your content", "Extracting & generating material", "Opening your workspace"];

function Processing() {
  const { id } = Route.useParams();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { data: set, isPending, isError } = useQuery({
    ...studySetQuery(id),
    refetchInterval: 2000,
    staleTime: 0,
  });

  const generatingRef = useRef(false);
  const lastProgressAtRef = useRef<number>(Date.now());
  const [timedOut, setTimedOut] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [generationProgress, setGenerationProgress] = useState<GenerationProgress | null>(null);

  const status = set?.status;

  // Large files run in saved chunks. Only show retry after progress has stopped.
  useEffect(() => {
    const timer = setInterval(() => {
      if (Date.now() - lastProgressAtRef.current > 120 * 1000) {
        setTimedOut(true);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  // Trigger generation if pending or extracted
  useEffect(() => {
    if (!set) return;
    if (status === "completed" || status === "ready") {
      void navigate({ to: "/study/$id", params: { id }, replace: true });
      return;
    }

    if ((status === "pending" || status === "extracted") && !generatingRef.current) {
      generatingRef.current = true;
      console.log(`[Processing] Triggering generate-study-material for set ${id}`);

      supabase.auth.getSession().then(async ({ data: { session } }) => {
        if (!session?.access_token) {
          console.error("[Processing] No active session token");
          generatingRef.current = false;
          return;
        }

        try {
          console.log("[Processing] Calling generateStudyMaterial...");
          const res = await generateStudyMaterial(
            {
              study_set_id: id,
              language: (set.language as any) ?? "english",
              summary_level: (set.summary_level as any) ?? "quick",
              difficulty: (set.difficulty as any) ?? "medium",
            },
            session.access_token,
            (progress) => {
              lastProgressAtRef.current = Date.now();
              setGenerationProgress(progress);
            },
          );
          console.log("[Processing] generateStudyMaterial success:", res);
          await queryClient.invalidateQueries({ queryKey: studySetKeys.detail(id) });
        } catch (error: any) {
          console.error("[Processing] generateStudyMaterial error:", error);
          const msg = error instanceof Error ? error.message : String(error);
          await supabase
            .from("study_sets")
            .update({ status: "failed", error_message: msg })
            .eq("id", id);
          await queryClient.invalidateQueries({ queryKey: studySetKeys.detail(id) });
        } finally {
          generatingRef.current = false;
        }
      });
    }
  }, [set, status, id, navigate, queryClient, retryCount]);

  const retryGeneration = async () => {
    try {
      generatingRef.current = false;
      lastProgressAtRef.current = Date.now();
      setTimedOut(false);
      setGenerationProgress(null);
      setRetryCount((c) => c + 1);

      await supabase
        .from("study_sets")
        .update({ status: "extracted", error_message: null })
        .eq("id", id);
      await queryClient.invalidateQueries({ queryKey: studySetKeys.detail(id) });
      toast.info("Retrying generation…");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not retry");
    }
  };

  const problem =
    (timedOut ? "Taking too long to prepare this study set." : null) ??
    (isError ? "Could not load this study set." : null) ??
    (!isPending && !set ? "This study set doesn't exist." : null) ??
    (status === "failed" ? (set?.error_message ?? "We couldn't prepare this study set.") : null);

  if (problem) {
    return (
      <div role="alert" className="mx-auto max-w-md rounded-2xl border border-border bg-card p-8 text-center">
        <AlertTriangle aria-hidden="true" className="mx-auto size-10 text-destructive" />
        <h1 className="mt-4 text-xl font-semibold text-foreground">Something went wrong</h1>
        <p className="mt-1.5 text-muted-foreground">{problem}</p>
        <div className="mt-6 flex gap-3 justify-center">
          <Button variant="outline" onClick={retryGeneration}>
            <RefreshCw aria-hidden="true" className="mr-2 size-4" /> Retry
          </Button>
          <Button asChild>
            <Link to="/dashboard">Back to dashboard</Link>
          </Button>
        </div>
      </div>
    );
  }

  const stepIndex =
    status === "completed" ? 2 : status === "processing" ? 1 : 0;

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-6 sm:p-8">
      <h1 className="truncate text-xl font-semibold text-foreground">
        {set?.title ?? "Preparing your study set"}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">Status: <span className="font-medium capitalize">{status ?? "pending"}</span></p>
      {generationProgress && (
        <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
          {generationProgress.phase === "reading"
            ? "Reading the uploaded material…"
            : generationProgress.phase === "summarizing"
              ? `Processing large file sections: ${generationProgress.completed} / ${generationProgress.total}`
              : "Creating notes, flashcards, and quiz…"}
        </p>
      )}
      <Progress
        value={status === "completed" ? 100 : status === "processing" ? 66 : 33}
        aria-label="Progress"
        className="mt-6"
      />
      <ol aria-live="polite" className="mt-6 space-y-3">
        {STEPS.map((label, index) => (
          <li
            key={label}
            className={cn(
              "flex items-center gap-3 text-sm",
              index <= stepIndex ? "text-foreground" : "text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full border",
                index < stepIndex ? "border-primary bg-primary text-primary-foreground" : "border-border",
              )}
            >
              {index < stepIndex ? (
                <Check aria-hidden="true" className="size-3.5" />
              ) : index === stepIndex ? (
                <Loader2 aria-hidden="true" className="size-3.5 animate-spin text-brand motion-reduce:animate-none" />
              ) : null}
            </span>
            {label}
          </li>
        ))}
      </ol>
    </div>
  );
}
