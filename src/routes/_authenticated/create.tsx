import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { FileText, Loader2, Sparkles, Type, Upload, X, Youtube } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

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
  SUMMARY_LEVELS,
  youtubeVideoId,
  type Difficulty,
  type Language,
  type SummaryLevel,
} from "@/lib/study-options";
import { createStudySet, studySetKeys, type NewStudySet } from "@/lib/study-sets";

export const Route = createFileRoute("/_authenticated/create")({
  head: () => ({ meta: [{ title: "New Study Set — PadhAI" }] }),
  component: CreateStudySet,
});

type SourceTab = "youtube" | "file" | "text";

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function CreateStudySet() {
  const { user } = Route.useRouteContext();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();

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

    submittedRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const id = await createStudySet({
        userId: user.id,
        title: cleanTitle,
        language,
        summaryLevel,
        difficulty,
        source,
      });
      await queryClient.invalidateQueries({ queryKey: studySetKeys.all });
      await navigate({ to: "/processing/$id", params: { id } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
      submittedRef.current = false;
      setSubmitting(false);
    }
  };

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
              onChange={(event) => setTitle(event.target.value)}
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
                  <Upload aria-hidden="true" className="size-7 text-primary" />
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
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}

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
      </form>
    </div>
  );
}
