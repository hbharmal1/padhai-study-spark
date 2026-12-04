import { createFileRoute, Link } from "@tanstack/react-router";
import { Check } from "lucide-react";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — PadhAI" },
      { name: "description", content: "PadhAI is free to start. A Pro plan with more for serious learners is coming soon." },
      { property: "og:title", content: "Pricing — PadhAI" },
      { property: "og:description", content: "PadhAI is free to start. A Pro plan with more for serious learners is coming soon." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PricingPage,
});

const FREE = [
  "Study sets from YouTube links, files and pasted text",
  "Notes, flashcards and quizzes",
  "English, Hindi and Marathi",
  "ELI5, Quick and Detailed summaries",
];
const PRO = [
  "Everything in Free",
  "More study sets and longer content",
  "AI Chat with your study material",
  "Mind maps for every topic",
];

function PricingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader />
      <main id="main" className="flex-1 bg-hero">
        <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-2xl text-center">
            <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">
              Simple pricing for students
            </h1>
            <p className="mt-4 text-lg text-muted-foreground">
              Start for free today. Pro is on the way.
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2">
            <article className="flex flex-col rounded-2xl border border-border bg-card p-6 sm:p-8">
              <h2 className="text-xl font-semibold text-foreground">Free</h2>
              <p className="mt-1 text-sm text-muted-foreground">Everything you need to get started.</p>
              <p className="mt-6 text-4xl font-extrabold tracking-tight text-foreground">
                ₹0<span className="text-base font-medium text-muted-foreground"> / forever</span>
              </p>
              <ul className="mt-6 flex-1 space-y-3 text-sm text-foreground">
                {FREE.map((item) => (
                  <li key={item} className="flex gap-3">
                    <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                    {item}
                  </li>
                ))}
              </ul>
              <Button asChild size="lg" className="mt-8">
                <Link to="/auth" search={{ mode: "signup" }}>
                  Get started free
                </Link>
              </Button>
            </article>

            <article className="relative flex flex-col rounded-2xl border-2 border-primary bg-card p-6 shadow-elegant sm:p-8">
              <Badge className="absolute -top-3 right-6 bg-amber text-amber-foreground hover:bg-amber">
                Coming Soon
              </Badge>
              <h2 className="text-xl font-semibold text-foreground">Pro</h2>
              <p className="mt-1 text-sm text-muted-foreground">For serious exam prep.</p>
              <p className="mt-6 text-4xl font-extrabold tracking-tight text-foreground">Coming Soon</p>
              <ul className="mt-6 flex-1 space-y-3 text-sm text-foreground">
                {PRO.map((item) => (
                  <li key={item} className="flex gap-3">
                    <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                    {item}
                  </li>
                ))}
              </ul>
              <Button size="lg" className="mt-8" disabled>
                Coming Soon
              </Button>
            </article>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
