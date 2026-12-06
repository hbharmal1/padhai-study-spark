import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { format } from "date-fns";
import { BookOpen, FileText, MoreVertical, Pencil, Plus, Search, Trash2, Type, Youtube } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/status-badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { LANGUAGES, labelFor, MAX_TITLE_CHARS, normalizeTitle, SOURCE_TYPES } from "@/lib/study-options";
import {
  deleteStudySet,
  renameStudySet,
  studySetKeys,
  studySetsQuery,
  type StudySetSummary,
} from "@/lib/study-sets";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — PadhAI" }] }),
  component: Dashboard,
});

const SOURCE_ICONS = { youtube: Youtube, file: FileText, text: Type } as const;

function sourceTypeOf(set: StudySetSummary): string | undefined {
  return set.sources[0]?.source_type;
}

function StudySetCard({
  set,
  onRename,
  onDelete,
}: {
  set: StudySetSummary;
  onRename: () => void;
  onDelete: () => void;
}) {
  const sourceType = sourceTypeOf(set);
  const Icon =
    sourceType && sourceType in SOURCE_ICONS
      ? SOURCE_ICONS[sourceType as keyof typeof SOURCE_ICONS]
      : BookOpen;
  const title = (
    <h2 className="truncate text-base font-semibold text-foreground group-hover:text-brand">
      {set.title}
    </h2>
  );

  return (
    <li className="group relative flex flex-col rounded-2xl border border-border bg-card p-5 transition-shadow hover:shadow-md">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          {set.status === "processing" || set.status === "pending" ? (
            <Link
              to="/processing/$id"
              params={{ id: set.id }}
              className="block rounded-sm after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-hidden focus-visible:after:ring-2 focus-visible:after:ring-ring"
            >
              {title}
            </Link>
          ) : (
            <Link
              to="/study/$id"
              params={{ id: set.id }}
              className="block rounded-sm after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-hidden focus-visible:after:ring-2 focus-visible:after:ring-ring"
            >
              {title}
            </Link>
          )}
          <p className="mt-0.5 truncate text-sm text-muted-foreground">
            {labelFor(SOURCE_TYPES, sourceType)} · {labelFor(LANGUAGES, set.language)}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative z-10 -mr-2 -mt-1 shrink-0"
              aria-label={`Actions for ${set.title}`}
            >
              <MoreVertical aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onRename}>
              <Pencil aria-hidden="true" /> Rename
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onDelete} className="text-destructive focus:text-destructive">
              <Trash2 aria-hidden="true" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="mt-5 flex items-center justify-between gap-3">
        <StatusBadge status={set.status} />
        <time dateTime={set.created_at} className="text-xs text-muted-foreground">
          {format(new Date(set.created_at), "d MMM yyyy")}
        </time>
      </div>
    </li>
  );
}

function Dashboard() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const { data: sets, isPending, isError, refetch } = useQuery(studySetsQuery());
  const [search, setSearch] = useState("");
  const [renaming, setRenaming] = useState<StudySetSummary | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<StudySetSummary | null>(null);

  const renameMutation = useMutation({
    mutationFn: (input: { id: string; title: string }) => renameStudySet(input.id, input.title),
    onSuccess: async (_data, input) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: studySetKeys.all }),
        queryClient.invalidateQueries({ queryKey: studySetKeys.detail(input.id) }),
      ]);
      setRenaming(null);
      toast.success("Study set renamed.");
    },
    onError: (error) => {
      if (error.message === "You already have a study set with this name") setRenameError(error.message);
      else toast.error(error.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteStudySet(id),
    onSuccess: async (_data, id) => {
      queryClient.removeQueries({ queryKey: studySetKeys.detail(id) });
      await queryClient.invalidateQueries({ queryKey: studySetKeys.all });
      setDeleting(null);
      toast.success("Study set deleted.");
    },
    onError: (error) => toast.error(error.message),
  });

  const firstName = (user.user_metadata?.full_name ?? user.user_metadata?.name ?? user.name ?? "").trim().split(/\s+/)[0];
  const term = search.trim().toLowerCase();
  const visible = (sets ?? []).filter((set) => set.title.toLowerCase().includes(term));

  const submitRename = (event: FormEvent) => {
    event.preventDefault();
    const title = renameValue.trim();
    if (!renaming || !title || renameMutation.isPending) return;
    if ((sets ?? []).some((set) => set.id !== renaming.id && normalizeTitle(set.title) === normalizeTitle(title))) {
      setRenameError("You already have a study set with this name");
      return;
    }
    setRenameError(null);
    renameMutation.mutate({ id: renaming.id, title });
  };

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-3xl font-bold tracking-tight text-foreground">
            {firstName ? `Welcome back, ${firstName}` : "Welcome back"}
          </h1>
          <p className="mt-1 text-muted-foreground">Content daalo, gyaan nikalo.</p>
        </div>
        <Button asChild size="lg" className="shrink-0">
          <Link to="/create">
            <Plus aria-hidden="true" /> New Study Set
          </Link>
        </Button>
      </div>

      {sets && sets.length > 0 ? (
        <div className="relative mt-8 max-w-md">
          <Label htmlFor="search-sets" className="sr-only">
            Search study sets
          </Label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="search-sets"
            type="search"
            placeholder="Search study sets"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="bg-card pl-9"
          />
        </div>
      ) : null}

      <section aria-label="Your study sets" aria-busy={isPending} className="mt-6">
        {isPending ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((n) => (
              <Skeleton key={n} className="h-36 rounded-2xl" />
            ))}
          </div>
        ) : isError ? (
          <div role="alert" className="rounded-2xl border border-border bg-card p-8 text-center">
            <p className="font-medium text-foreground">Could not load your study sets.</p>
            <Button variant="outline" className="mt-4" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        ) : sets.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
            <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
              <BookOpen aria-hidden="true" className="size-7" />
            </span>
            <h2 className="mt-5 text-xl font-semibold text-foreground">No study sets yet</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-muted-foreground">
              Add a YouTube link, upload a file or paste some text to create your first one.
            </p>
            <Button asChild size="lg" className="mt-6">
              <Link to="/create">
                <Plus aria-hidden="true" /> New Study Set
              </Link>
            </Button>
          </div>
        ) : visible.length === 0 ? (
          <p role="status" className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
            No study sets match "{search.trim()}".
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((set) => (
              <StudySetCard
                key={set.id}
                set={set}
                onRename={() => {
                  setRenameValue(set.title);
                  setRenameError(null);
                  setRenaming(set);
                }}
                onDelete={() => setDeleting(set)}
              />
            ))}
          </ul>
        )}
      </section>

      <Dialog open={renaming !== null} onOpenChange={(open) => { if (!open) { setRenaming(null); setRenameError(null); } }}>
        <DialogContent>
          <form onSubmit={submitRename}>
            <DialogHeader>
              <DialogTitle>Rename study set</DialogTitle>
              <DialogDescription>Give this study set a new title.</DialogDescription>
            </DialogHeader>
            <div className="my-5 space-y-2">
              <Label htmlFor="rename-title">Title</Label>
              <Input
                id="rename-title"
                value={renameValue}
                maxLength={MAX_TITLE_CHARS}
                onChange={(event) => { setRenameValue(event.target.value); setRenameError(null); }}
                required
                autoFocus
              />
              {renameError && <p className="text-sm text-destructive" role="alert">{renameError}</p>}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRenaming(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!renameValue.trim() || renameMutation.isPending}>
                {renameMutation.isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this study set?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleting?.title}" and everything in it will be removed for good.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteMutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (deleting) deleteMutation.mutate(deleting.id);
              }}
            >
              {deleteMutation.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
