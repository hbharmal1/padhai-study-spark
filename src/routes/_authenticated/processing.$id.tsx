import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, Check, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { markStudySetReady, studySetKeys, studySetQuery } from "@/lib/study-sets";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/processing/$id")({
  head: () => ({ meta: [{ title: "Preparing your study set — PadhAI" }] }),
  component: Processing,
});

const STEPS = ["Saving your content", "Setting up your study set", "Opening your workspace"];
const STEP_MS = 900;

function Processing() {
  const { id } = Route.useParams();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { data: set, isPending, isError } = useQuery(studySetQuery(id));
  const [step, setStep] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const status = set?.status;

  useEffect(() => {
    if (status === "ready") {
      void navigate({ to: "/study/$id", params: { id }, replace: true });
      return;
    }
    if (status !== "processing" && status !== "pending") return;
    if (step < STEPS.length - 1) {
      const timer = window.setTimeout(() => setStep((s) => s + 1), STEP_MS);
      return () => window.clearTimeout(timer);
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      markStudySetReady(id)
        .then(async () => {
          await queryClient.invalidateQueries({ queryKey: studySetKeys.all });
          if (!cancelled) await navigate({ to: "/study/$id", params: { id }, replace: true });
        })
        .catch((error: unknown) => {
          if (!cancelled) setFailed(error instanceof Error ? error.message : "Something went wrong.");
        });
    }, STEP_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [id, navigate, queryClient, status, step]);

  const problem =
    failed ??
    (isError ? "Could not load this study set." : null) ??
    (!isPending && !set ? "This study set doesn't exist." : null) ??
    (status === "failed" ? (set?.error_message ?? "We couldn't prepare this study set.") : null);

  if (problem) {
    return (
      <div role="alert" className="mx-auto max-w-md rounded-2xl border border-border bg-card p-8 text-center">
        <AlertTriangle aria-hidden="true" className="mx-auto size-10 text-destructive" />
        <h1 className="mt-4 text-xl font-semibold text-foreground">Something went wrong</h1>
        <p className="mt-1.5 text-muted-foreground">{problem}</p>
        <Button asChild className="mt-6">
          <Link to="/dashboard">Back to dashboard</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-6 sm:p-8">
      <h1 className="truncate text-xl font-semibold text-foreground">
        {set?.title ?? "Preparing your study set"}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">This only takes a moment.</p>
      <Progress
        value={((step + 1) / STEPS.length) * 100}
        aria-label="Progress"
        className="mt-6"
      />
      <ol aria-live="polite" className="mt-6 space-y-3">
        {STEPS.map((label, index) => (
          <li
            key={label}
            className={cn(
              "flex items-center gap-3 text-sm",
              index <= step ? "text-foreground" : "text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full border",
                index < step ? "border-primary bg-primary text-primary-foreground" : "border-border",
              )}
            >
              {index < step ? (
                <Check aria-hidden="true" className="size-3.5" />
              ) : index === step ? (
                <Loader2 aria-hidden="true" className="size-3.5 animate-spin text-primary motion-reduce:animate-none" />
              ) : null}
            </span>
            {label}
            {index < step ? <span className="sr-only">(done)</span> : null}
          </li>
        ))}
      </ol>
    </div>
  );
}
