"use client";

import { cn } from "@/lib/utils";

interface AuthDividerProps {
  className?: string;
}

export function AuthDivider({ className }: AuthDividerProps) {
  return (
    <div className={cn("relative my-6", className)}>
      <div className="absolute inset-0 flex items-center">
        <span className="w-full border-t border-border" />
      </div>
      <div className="relative flex justify-center text-xs uppercase text-muted-foreground">
        <span className="bg-background px-2">or</span>
      </div>
    </div>
  );
}