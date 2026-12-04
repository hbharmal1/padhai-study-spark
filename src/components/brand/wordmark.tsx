import { cn } from "@/lib/utils";

/** Compact wordmark: "Padh" regular + "AI" bold amber. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      aria-label="PadhAI"
      className={cn("text-xl font-normal tracking-tight text-foreground", className)}
    >
      <span aria-hidden="true">
        Padh<span className="font-bold text-amber">AI</span>
      </span>
    </span>
  );
}
