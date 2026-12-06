import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { FileText, Loader2, Sparkles, Type, Upload, X, Youtube, AlertCircle } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  ACCEPT_ATTRIBUTE,
  DIFFICULTIES,
  fileProblem,
  LANGUAGES,
  MAX_FILES,
  MAX_TEXT_CHARS,
  MAX_TITLE_CHARS,
  MIN_TEXT_CHARS,
  normalizeTitle,
  SUMMARY_LEVELS,
  youtubeVideoId,
  type Difficulty,
  type Language,
  type SummaryLevel,
} from "@/lib/study-options";
import { createStudySet, extractSource, saveExtractedSource, studySetKeys, studySetTitlesQuery, type NewStudySet } from "@/lib/study-sets";

export const Route = createFileRoute("/_authenticated/create")({
  head: () => ({ meta: [{ title: "New Study Set — PadhAI" }] }),
  component: CreateStudySet,
});

type SourceTab = "youtube" | "file" | "text";
type CreateStep = "form" | "extracting" | "manual-transcript";

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function CreateStudySet() {
  const { user } = Route.useRouteContext();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { refetch: refetchTitles } = useQuery(studySetTitlesQuery(user.id));

  const [tab, setTab] = useState<SourceTab>("youtube");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [text, setText] = useState("");
  const [language, setLanguage] = useState<Language>("english");
  const [summaryLevel, setSummaryLevel] = useState<SummaryLevel>("quick");
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<CreateStep>("form");
  const [manualTranscript, setManualTranscript] = useState("");
  const [pendingSource, setPendingSource] = useState<NewStudySet["source"] | null>(null);
  const [pendingStudySetId, setPendingStudySetId] = useState<string | null>(null);
  // State updates are async; the ref blocks a second click in the same tick.
  const submittedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    for (const file of Array.from(list)) {
      const problem = fileProblem(file);
      if (problem) {
        toast.error(problem);
        continue;
      }
      if (next.some((f) => f.name === file.name && f.size === file.size)) continue;
      if (next.length >= MAX_FILES) {
        toast.error(`You can add up to ${MAX_FILES} files.`);
        break;
      }
      next.push(file);
    }
    setFiles(next);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const buildSource = (): NewStudySet["source"] | string => {
    if (tab === "youtube") {
      const videoId = youtubeVideoId(url);
      return videoId ? { type: "youtube", url: url.trim(), videoId } : "Enter a valid YouTube video link.";
    }
    if (tab === "file") {
      return files.length > 0 ? { type: "file", files } : "Add at least one file.";
    }
    const trimmed = text.trim();
    if (trimmed.length < MIN_TEXT_CHARS) return `Paste at least ${MIN_TEXT_CHARS} characters of text.`;
    if (trimmed.length > MAX_TEXT_CHARS) return "That text is too long. Please shorten it.";
    return { type: "text", text: trimmed };
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submittedRef.current) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) return setError("Give your study set a title.");
    const source = buildSource();
    if (typeof source === "string") return setError(source);

    // A fresh form submission must never reuse the last attempt's extraction ID.
    setPendingSource(null);
    setPendingStudySetId(null);
    submittedRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const { data: existingTitles } = await refetchTitles();
      if ((existingTitles ?? []).some((studySet) => normalizeTitle(studySet.title) === normalizeTitle(cleanTitle))) {
        setError("You already have a study set with this name");
        submittedRef.current = false;
        setSubmitting(false);
        return;
      }
      const id = await createStudySet({
        userId: user.id,
        title: cleanTitle,
        language,
        summaryLevel,
        difficulty,
        source,
      });
      await queryClient.invalidateQueries({ queryKey: studySetKeys.all });

      // If text source, it's already saved, go to processing
      if (source.type === "text") {
        await navigate({ to: "/processing/$id", params: { id } });
        return;
      }

      // For YouTube and file, extract content
      setPendingSource(source);
      setPendingStudySetId(id);
      setStep("extracting");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
      submittedRef.current = false;
      setSubmitting(false);
    }
  };

  const handleExtraction = async () => {
    if (!pendingSource || !pendingStudySetId) {
      setError("Study set ID is missing. Please start over.");
      setStep("form");
      setSubmitting(false);
      submittedRef.current = false;
      return;
    }

    try {
      // Get the session token
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("No active session");

      if (pendingSource.type === "file") {
        // Process every selected file independently. The extraction endpoint accepts
        // one file per request, and each file must keep its own text segments.
        const results = await Promise.all(pendingSource.files.map(async (file) => {
          const singleFileSource = { type: "file" as const, files: [file] };
          const extracted = await extractSource(pendingStudySetId, singleFileSource, user.id, session.access_token);
          return { source: singleFileSource, extracted };
        }));
        for (const result of results) {
          await saveExtractedSource(pendingStudySetId, result.source, result.extracted, user.id);
        }
      } else {
        const extracted = await extractSource(pendingStudySetId, pendingSource, user.id, session.access_token);
        await saveExtractedSource(pendingStudySetId, pendingSource, extracted, user.id);
      }

      // Mark study set as extracted
      await supabase.from("study_sets").update({ status: "extracted" }).eq("id", pendingStudySetId);

      // Navigate to processing (processing page will trigger generate-study-material)
      await queryClient.invalidateQueries({ queryKey: studySetKeys.all });
      await navigate({ to: "/processing/$id", params: { id: pendingStudySetId } });
    } catch (cause) {
      const errorMessage = cause instanceof Error ? cause.message : "Extraction failed. Please try again.";
      if ((errorMessage.includes("NO_CAPTIONS") || errorMessage.includes("FETCH_BLOCKED") || errorMessage.includes("NO_TRANSCRIPT")) && pendingSource?.type === "youtube") {
        setStep("manual-transcript");
        // Keep the sanitized extraction diagnostics visible so a failed
        // automatic retry explains whether setup, model access, or YouTube failed.
        setError(errorMessage);
        setSubmitting(false);
        submittedRef.current = false;
      } else {
        // Mark study set as failed
        await supabase.from("study_sets").update({ status: "failed", error_message: errorMessage }).eq("id", pendingStudySetId);
        setError(errorMessage);
        setStep("form");
        submittedRef.current = false;
        setSubmitting(false);
      }
    }
  };

  const handleManualTranscriptSubmit = async () => {
    const trimmed = manualTranscript.trim();
    if (trimmed.length < MIN_TEXT_CHARS) {
      return setError(`Paste at least ${MIN_TEXT_CHARS} characters of transcript text.`);
    }
    if (!pendingStudySetId || !pendingSource) return;

    setSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("No active session");

      // Send as text source with the original YouTube URL so the edge function parses timestamps
      const sourceWithUrl = { type: "text", text: trimmed, url: (pendingSource as any).url };
      const extracted = await extractSource(pendingStudySetId, sourceWithUrl, user.id, session.access_token);

      // The extractSource call will detect the YouTube URL and parse timestamps
      await saveExtractedSource(pendingStudySetId, { type: "text", text: trimmed }, extracted, user.id);

      await queryClient.invalidateQueries({ queryKey: studySetKeys.all });
      await navigate({ to: "/processing/$id", params: { id: pendingStudySetId } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to save transcript. Please try again.");
      setSubmitting(false);
    }
  };

  // Auto-start extraction when in extracting step
  useEffect(() => {
    if (step === "extracting") {
      handleExtraction();
    }
  }, [step, pendingSource, pendingStudySetId, user.id]);

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-3xl font-bold tracking-tight text-foreground">New Study Set</h1>
      <p className="mt-1 text-muted-foreground">Add your content and choose how you want to study it.</p>

      <form onSubmit={onSubmit} noValidate className="mt-8 space-y-8">
        <fieldset disabled={submitting} className="space-y-8">
          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              value={title}
              maxLength={MAX_TITLE_CHARS}
              placeholder="e.g. Photosynthesis — Chapter 6"
              onChange={(event) => { setTitle(event.target.value); setError(null); }}
              className="bg-card"
              required
            />
          </div>

          <section aria-labelledby="source-heading" className="rounded-2xl border border-border bg-card p-4 sm:p-6">
            <h2 id="source-heading" className="text-base font-semibold text-foreground">
              Your content
            </h2>
            <Tabs value={tab} onValueChange={(value) => { setTab(value as SourceTab); setError(null); }} className="mt-4">
              <TabsList className="grid h-auto w-full grid-cols-3">
                <TabsTrigger value="youtube" className="gap-1.5 py-2">
                  <Youtube aria-hidden="true" className="size-4 shrink-0" />
                  <span className="truncate">YouTube<span className="hidden sm:inline"> link</span></span>
                </TabsTrigger>
                <TabsTrigger value="file" className="gap-1.5 py-2">
                  <Upload aria-hidden="true" className="size-4 shrink-0" />
                  <span className="truncate">Upload<span className="hidden sm:inline"> files</span></span>
                </TabsTrigger>
                <TabsTrigger value="text" className="gap-1.5 py-2">
                  <Type aria-hidden="true" className="size-4 shrink-0" />
                  <span className="truncate">Paste<span className="hidden sm:inline"> text</span></span>
                </TabsTrigger>
              </TabsList>

              <TabsContent value="youtube" className="mt-5 space-y-2">
                <Label htmlFor="youtube-url">YouTube link</Label>
                <Input
                  id="youtube-url"
                  type="url"
                  inputMode="url"
                  placeholder="https://www.youtube.com/watch?v=…"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                />
              </TabsContent>

              <TabsContent value="file" className="mt-5 space-y-3">
                <Label htmlFor="file-input">Files</Label>
                <label
                  htmlFor="file-input"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (!submitting) addFiles(event.dataTransfer.files);
                  }}
                  className="flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-border bg-background px-4 py-8 text-center transition-colors hover:border-primary focus-within:border-primary"
                >
                  <Upload aria-hidden="true" className="size-7 text-brand" />
                  <span className="mt-2 font-medium text-foreground">Choose files or drop them here</span>
                  <span className="mt-1 text-sm text-muted-foreground">
                    PDF, PPTX, DOCX or TXT · up to 20 MB each · {MAX_FILES} files max
                  </span>
                  <input
                    ref={fileInputRef}
                    id="file-input"
                    type="file"
                    multiple
                    accept={ACCEPT_ATTRIBUTE}
                    className="sr-only"
                    onChange={(event) => addFiles(event.target.files)}
                  />
                </label>
                {files.length > 0 ? (
                  <ul aria-label="Selected files" className="space-y-2">
                    {files.map((file) => (
                      <li
                        key={`${file.name}-${file.size}`}
                        className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-border bg-background px-3 py-2"
                      >
                        <FileText aria-hidden="true" className="size-4 text-muted-foreground" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-foreground">{file.name}</span>
                          <span className="text-xs text-muted-foreground">{formatSize(file.size)}</span>
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${file.name}`}
                          onClick={() => setFiles(files.filter((f) => f !== file))}
                        >
                          <X aria-hidden="true" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </TabsContent>

              <TabsContent value="text" className="mt-5 space-y-2">
                <Label htmlFor="pasted-text">Your text</Label>
                <Textarea
                  id="pasted-text"
                  rows={9}
                  maxLength={MAX_TEXT_CHARS}
                  placeholder="Paste your notes, an article or a chapter here…"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                />
                <p className="text-right text-xs text-muted-foreground">
                  {text.length.toLocaleString("en-IN")} / {MAX_TEXT_CHARS.toLocaleString("en-IN")}
                </p>
              </TabsContent>
            </Tabs>
          </section>

          <section aria-labelledby="options-heading" className="rounded-2xl border border-border bg-card p-4 sm:p-6">
            <h2 id="options-heading" className="text-base font-semibold text-foreground">
              Study options
            </h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="language">Language</Label>
                <Select value={language} onValueChange={(value) => setLanguage(value as Language)}>
                  <SelectTrigger id="language" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LANGUAGES.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="summary-level">Summary level</Label>
                <Select value={summaryLevel} onValueChange={(value) => setSummaryLevel(value as SummaryLevel)}>
                  <SelectTrigger id="summary-level" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUMMARY_LEVELS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="difficulty">Difficulty</Label>
                <Select value={difficulty} onValueChange={(value) => setDifficulty(value as Difficulty)}>
                  <SelectTrigger id="difficulty" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DIFFICULTIES.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </section>
        </fieldset>

        {error ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4">
            <p className="text-sm font-medium text-destructive">{error}</p>
            {step === "form" && pendingSource && pendingStudySetId && (
              <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => { setStep("extracting"); setSubmitting(true); }}>
                Retry extraction
              </Button>
            )}
          </div>
        ) : null}

        {step === "extracting" ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-card p-6 text-center">
              <Loader2 aria-hidden="true" className="mx-auto size-10 animate-spin text-brand motion-reduce:animate-none" />
              <h2 className="mt-4 text-lg font-semibold text-foreground">Extracting content…</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {pendingSource?.type === "youtube"
                  ? "Fetching transcript and video details…"
                  : "Reading and processing your file…"}
              </p>
            </div>
            <Button type="button" variant="outline" onClick={() => { setStep("form"); submittedRef.current = false; setSubmitting(false); }}>
              Cancel
            </Button>
          </div>
        ) : step === "manual-transcript" ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-amber-200/30 dark:border-amber-800/30 bg-amber-50/50 dark:bg-amber-900/20 p-4">
              <div className="flex gap-3">
                <AlertCircle aria-hidden="true" className="size-5 shrink-0 text-amber-600 dark:text-amber-400" />
                <div>
                  <h3 className="font-medium text-amber-900 dark:text-amber-100">Transcript needed</h3>
                  <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">
                    We couldn't fetch captions automatically. Paste the transcript below.
                  </p>
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-transcript">Video transcript</Label>
              <Textarea
                id="manual-transcript"
                rows={12}
                placeholder="Paste the transcript here…"
                value={manualTranscript}
                onChange={(event) => setManualTranscript(event.target.value)}
              />
              <div className="flex gap-3 justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => { setError(null); setSubmitting(true); setStep("extracting"); }}
                  disabled={submitting}
                >
                  Retry automatic fetch
                </Button>
                <Button type="button" variant="outline" onClick={() => { setStep("form"); submittedRef.current = false; setSubmitting(false); }}>
                  Go back
                </Button>
                <Button type="button" onClick={handleManualTranscriptSubmit} disabled={submitting || !manualTranscript.trim()}>
                  {submitting ? (
                    <>
                      <Loader2 aria-hidden="true" className="animate-spin" /> Save & Continue
                    </>
                  ) : (
                    <> Save & Continue </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 aria-hidden="true" className="animate-spin" /> Generating…
                </>
              ) : (
                <>
                  <Sparkles aria-hidden="true" /> Generate Study Material
                </>
              )}
            </Button>
          </>
        )}
      </form>
    </div>
  );
}
