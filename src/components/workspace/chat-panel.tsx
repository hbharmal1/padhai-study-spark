import { ArrowUp, Bot, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const SUGGESTIONS = [
  "What are the main ideas?",
  "Explain the key concepts simply",
  "What should I remember for a test?",
];

export function ChatPanel() {
  return (
    <section aria-labelledby="chat-panel-title" className="flex h-full min-h-[360px] flex-col">
      <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-brand/10 text-brand">
          <Bot aria-hidden="true" className="size-7" />
        </span>
        <h2 id="chat-panel-title" className="mt-5 text-xl font-semibold text-foreground">Ask anything about your material</h2>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          Your sources are ready. Ask a question to explore the important ideas.
        </p>
        <div className="mt-6 flex max-w-2xl flex-wrap justify-center gap-2">
          {SUGGESTIONS.map((suggestion) => (
            <span key={suggestion} className="rounded-full border border-border bg-card px-3 py-2 text-sm text-muted-foreground">
              {suggestion}
            </span>
          ))}
        </div>
      </div>
      <div className="border-t border-border p-4 sm:p-5">
        <label htmlFor="workspace-chat-input" className="sr-only">Ask about your study material</label>
        <div className="flex items-end gap-2 rounded-2xl border border-border bg-card p-2 shadow-sm focus-within:ring-2 focus-within:ring-ring">
          <Textarea
            id="workspace-chat-input"
            placeholder="Ask a question about your sources…"
            disabled
            rows={1}
            className="max-h-32 min-h-10 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 disabled:cursor-not-allowed disabled:opacity-70"
          />
          <Button type="button" size="icon" disabled aria-label="Send message">
            <ArrowUp aria-hidden="true" className="size-4" />
          </Button>
        </div>
        <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <Sparkles aria-hidden="true" className="size-3.5 text-amber" /> Chat is coming in Phase 2.
        </p>
      </div>
    </section>
  );
}
