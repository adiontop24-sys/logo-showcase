import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export const inputClass =
  "h-10 w-full rounded-md border border-input bg-background/70 px-3 text-sm text-foreground outline-hidden placeholder:text-muted-foreground/70 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

export const cardClass = "rounded-xl border border-border bg-card";

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("grid gap-1.5 text-sm", className)}>
      <span className="text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

export function pillClass(active: boolean) {
  return cn(
    "inline-flex shrink-0 items-center rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
    active
      ? "border-teal bg-teal text-teal-foreground"
      : "border-border bg-card/80 text-muted-foreground hover:border-teal/60 hover:text-foreground",
  );
}

export function Tag({
  children,
  tone = "muted",
}: {
  children: ReactNode;
  tone?: "muted" | "gold" | "teal" | "green";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
        tone === "gold" && "border-primary/40 bg-primary/15 text-primary",
        tone === "teal" && "border-teal/40 bg-teal/10 text-teal",
        tone === "green" && "border-emerald-500/40 bg-emerald-500/10 text-emerald-400",
        tone === "muted" && "border-border bg-background/60 text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}
