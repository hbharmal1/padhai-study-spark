import { Badge } from "@/components/ui/badge";
import { labelFor, STATUSES } from "@/lib/study-options";
import { cn } from "@/lib/utils";

const STYLES: Record<string, string> = {
  completed: "border-success/30 bg-success/10 text-success",
  ready: "border-success/30 bg-success/10 text-success",
  processing: "border-amber/40 bg-amber-soft text-foreground",
  pending: "border-border bg-muted text-muted-foreground",
  failed: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={cn("font-medium", STYLES[status] ?? STYLES["pending"])}>
      {labelFor(STATUSES, status)}
    </Badge>
  );
}
