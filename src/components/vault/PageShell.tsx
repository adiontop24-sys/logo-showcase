import { Link } from "@tanstack/react-router";
import { Trophy, Upload } from "lucide-react";
import { useState, type ReactNode } from "react";

import logo from "@/assets/logo.png.asset.json";
import { Button } from "@/components/ui/button";

import { SubmitDialog } from "./SubmitDialog";

export function PageShell({ bg, children }: { bg: string; children: ReactNode }) {
  const [submitOpen, setSubmitOpen] = useState(false);
  return (
    <div className="relative flex min-h-screen flex-col">
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-10 bg-background bg-cover bg-center"
        style={{
          backgroundImage: `linear-gradient(color-mix(in oklab, var(--background) 72%, transparent), color-mix(in oklab, var(--background) 90%, transparent)), url(${bg})`,
        }}
      />
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <img src={logo.url} alt="GBP Vault crest" width={40} height={40} className="size-10 shrink-0" />
            <span className="min-w-0">
              <span className="block truncate font-display text-lg leading-tight font-extrabold tracking-wide">
                GBP VAULT
              </span>
              <span className="hidden truncate text-[10px] tracking-[0.2em] text-primary sm:block">
                NOTES • PYQS • CHEATSHEETS
              </span>
            </span>
          </Link>
          <nav className="flex shrink-0 items-center gap-1.5">
            <Link
              to="/contributors"
              className="inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground hover:text-teal"
              activeProps={{ className: "text-teal" }}
            >
              <Trophy className="size-4" />
              <span className="hidden sm:inline">Contributors</span>
            </Link>
            <Button size="sm" onClick={() => setSubmitOpen(true)}>
              <Upload />
              Submit
            </Button>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
      <footer className="border-t border-border bg-background/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground">
          <span>Independent student-run study archive</span>
          <Link to="/admin" className="hover:text-teal">
            Moderators
          </Link>
        </div>
      </footer>
      <SubmitDialog open={submitOpen} onOpenChange={setSubmitOpen} />
    </div>
  );
}

export function PageError({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">{message}</h1>
      <Link to="/" className="mt-4 inline-block text-teal underline-offset-4 hover:underline">
        Back to all subjects
      </Link>
    </div>
  );
}
