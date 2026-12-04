import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BrainCircuit,
  FileText,
  Layers,
  ListChecks,
  MessagesSquare,
  NotebookText,
  Sparkles,
  Upload,
  Youtube,
} from "lucide-react";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { LANGUAGES } from "@/lib/study-options";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PadhAI — Stop Making Notes. Start Understanding." },
      {
        name: "description",
        content:
          "Drop in a YouTube link, a PDF or your own text and PadhAI turns it into notes, flashcards and quizzes in English, Hindi or Marathi.",
      },
      { property: "og:title", content: "PadhAI — Stop Making Notes. Start Understanding." },
      {
        property: "og:description",
        content:
          "Drop in a YouTube link, a PDF or your own text and PadhAI turns it into notes, flashcards and quizzes in English, Hindi or Marathi.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const FEATURES = [
  { icon: NotebookText, title: "Smart notes", body: "Clean, structured notes at the depth you pick: ELI5, Quick or Detailed." },
  { icon: Layers, title: "Flashcards", body: "Key ideas turned into cards you can flip through before an exam." },
  { icon: ListChecks, title: "Quizzes", body: "Test yourself at Easy, Medium or Hard and see what still needs work." },
  { icon: MessagesSquare, title: "AI Chat", body: "Ask questions about your material and get answers grounded in it." },
  { icon: BrainCircuit, title: "Mind maps", body: "See how the topics in a chapter connect at a glance." },
  { icon: Upload, title: "Any source", body: "YouTube lectures, PDF, PPTX, DOCX, TXT or text you paste in." },
];

const STEPS = [
  { title: "Content daalo", body: "Paste a YouTube link, upload your files or drop in text." },
  { title: "Choose your style", body: "Pick the language, summary level and difficulty that suit you." },
  { title: "Gyaan nikalo", body: "Open your study set and learn with notes, cards and quizzes." },
];

function HeroPreview() {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto mt-14 w-full max-w-3xl rounded-2xl border border-border bg-card p-4 text-left shadow-elegant sm:p-6"
    >
      <div className="flex items-center gap-3 border-b border-border pb-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
          <Youtube className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">Photosynthesis — Class 10 Biology</p>
          <p className="text-xs text-muted-foreground">YouTube · Hindi · Detailed</p>
        </div>
        <span className="ml-auto shrink-0 rounded-full bg-amber px-2.5 py-1 text-xs font-semibold text-amber-foreground">
          Ready
        </span>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-background p-4 sm:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Notes</p>
          <div className="mt-3 space-y-2">
            <div className="h-2.5 w-11/12 rounded-full bg-muted" />
            <div className="h-2.5 w-4/5 rounded-full bg-muted" />
            <div className="h-2.5 w-full rounded-full bg-muted" />
            <div className="h-2.5 w-3/5 rounded-full bg-muted" />
          </div>
        </div>
        <div className="rounded-xl bg-primary p-4 text-primary-foreground">
          <p className="text-xs font-semibold uppercase tracking-wide opacity-80">Flashcard</p>
          <p className="mt-3 text-sm font-medium">Where does the light reaction take place?</p>
        </div>
      </div>
    </div>
  );
}

function Index() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader />
      <main id="main" className="flex-1">
        <section className="bg-hero">
          <div className="mx-auto max-w-6xl px-4 pb-16 pt-16 text-center sm:px-6 sm:pb-24 sm:pt-24">
            <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-sm font-medium text-foreground">
              <Sparkles aria-hidden="true" className="size-4 text-amber" />
              Content daalo, gyaan nikalo
            </p>
            <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-extrabold tracking-tight text-foreground sm:text-6xl">
              Stop Making Notes. <span className="text-primary">Start Understanding.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
              PadhAI turns lectures, documents and text into notes, flashcards and quizzes — in
              English, Hindi or Marathi.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button asChild size="lg" className="w-full sm:w-auto">
                <Link to="/auth" search={{ mode: "signup" }}>
                  Start studying free <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
                <a href="#how-it-works">See how it works</a>
              </Button>
            </div>
            <HeroPreview />
          </div>
        </section>

        <section aria-labelledby="features-heading" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="max-w-2xl">
            <h2 id="features-heading" className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Everything you need to actually learn it
            </h2>
            <p className="mt-3 text-lg text-muted-foreground">One upload, a full study kit.</p>
          </div>
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="rounded-2xl border border-border bg-card p-6">
                <span className="flex size-11 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <h3 className="mt-4 text-lg font-semibold text-foreground">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="how-it-works" aria-labelledby="how-heading" className="scroll-mt-20 border-y border-border bg-card">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
            <h2 id="how-heading" className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              How it works
            </h2>
            <ol className="mt-10 grid gap-8 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title}>
                  <span className="flex size-10 items-center justify-center rounded-full bg-amber text-base font-bold text-amber-foreground">
                    {index + 1}
                  </span>
                  <h3 className="mt-4 text-xl font-semibold text-foreground">{step.title}</h3>
                  <p className="mt-1.5 text-muted-foreground">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="languages-heading" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="grid items-center gap-10 md:grid-cols-2">
            <div>
              <h2 id="languages-heading" className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                Learn in the language you think in
              </h2>
              <p className="mt-3 text-lg text-muted-foreground">
                Pick the language for each study set. An English lecture can become Hindi notes, or
                a Marathi PDF an English quiz.
              </p>
            </div>
            <ul className="grid gap-4 sm:grid-cols-3 md:grid-cols-1 lg:grid-cols-3">
              {LANGUAGES.map((language) => (
                <li
                  key={language.value}
                  className="rounded-2xl border border-border bg-card p-6 text-center"
                >
                  <p lang={language.value === "english" ? "en" : language.value === "hindi" ? "hi" : "mr"} className="text-2xl font-bold text-primary">
                    {language.native}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">{language.label}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="cta-heading" className="px-4 pb-16 sm:px-6 sm:pb-24">
          <div className="mx-auto max-w-6xl rounded-3xl bg-primary px-6 py-14 text-center text-primary-foreground sm:px-12 sm:py-20">
            <FileText aria-hidden="true" className="mx-auto size-10 text-amber" />
            <h2 id="cta-heading" className="mx-auto mt-4 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
              Your next chapter, understood in minutes
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-primary-foreground/85">
              Create your first study set for free.
            </p>
            <Button asChild size="lg" className="mt-8 bg-amber text-amber-foreground hover:bg-amber/90">
              <Link to="/auth" search={{ mode: "signup" }}>
                Get started free <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
