import { Download } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { buildSheetHtml, deliverFile, safeFileName, type PreparedFile } from "@/lib/vaultDownloads";

import { Markdown } from "./Markdown";

/** How long the gate stays locked. The clock only runs while the tab is visible. */
export const AD_WAIT_SECONDS = 30;

export type GateSource =
  /** A stored PDF: fetched while the visitor waits, so the final click downloads at once. */
  | { kind: "file"; load: () => Promise<PreparedFile> }
  /** A written resource with no PDF yet: saved as a formatted, printable page. */
  | { kind: "sheet"; markdown: string; credit: string };

export function AdGateModal({
  open,
  onOpenChange,
  title,
  fileName,
  source,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  fileName: string;
  source: GateSource;
}) {
  const [left, setLeft] = useState(AD_WAIT_SECONDS);
  const [file, setFile] = useState<PreparedFile | null>(null);
  const [failed, setFailed] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const load = source.kind === "file" ? source.load : null;

  const prepare = useCallback(() => {
    if (!load) return;
    setFailed(false);
    setFile(null);
    load().then(setFile, () => setFailed(true));
  }, [load]);

  useEffect(() => {
    if (!open) return;
    setLeft(AD_WAIT_SECONDS);
    prepare();
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") setLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
    // Restart only when the gate opens, not when the parent re-renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const unlocked = left === 0;
  const ready = source.kind === "sheet" || file !== null;

  // Runs straight from the click, with the file already in hand, so phones don't block it.
  const download = () => {
    if (source.kind === "sheet") {
      const html = buildSheetHtml(title, source.credit, sheetRef.current?.innerHTML ?? "");
      void deliverFile(new Blob([html], { type: "text/html;charset=utf-8" }), `${safeFileName(fileName)}.html`);
    } else if (file?.blob) {
      void deliverFile(file.blob, `${safeFileName(fileName)}.pdf`);
    } else if (file?.url) {
      window.location.assign(file.url);
    }
    onOpenChange(false);
  };

  const adBox =
    "items-center justify-center rounded-md border border-dashed border-border bg-background/60 text-xs text-muted-foreground";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto border-primary/30 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-primary">Your download is almost ready</DialogTitle>
          <DialogDescription className="break-words">{title}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-2">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-muted-foreground">{unlocked ? "Unlocked" : "Unlocking your file"}</span>
            <span className="font-display text-2xl font-extrabold text-teal" aria-live="off">
              {left}s
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Time until download unlocks"
            aria-valuemin={0}
            aria-valuemax={AD_WAIT_SECONDS}
            aria-valuenow={AD_WAIT_SECONDS - left}
            className="h-2 overflow-hidden rounded-full bg-secondary"
          >
            <div
              className="h-full rounded-full bg-teal transition-[width] duration-1000 ease-linear"
              style={{ width: `${((AD_WAIT_SECONDS - left) / AD_WAIT_SECONDS) * 100}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">The timer pauses if you switch to another tab.</p>
        </div>

        <section aria-label="Advertisement" className="grid justify-items-center gap-1.5">
          <p className="text-[10px] tracking-widest text-muted-foreground uppercase">Advertisement</p>
          {/* AD SLOT 1 — 300x250 rectangle (larger screens).
              Paste your non-adult / SFW ad network script or tag inside this box.
              Do not place anything that looks like a download button here. */}
          <div className={`hidden h-[250px] w-[300px] sm:flex ${adBox}`}>300 × 250</div>
          {/* AD SLOT 2 — 320x50 mobile banner (phones).
              Paste your non-adult / SFW mobile banner script or tag inside this box. */}
          <div className={`flex h-[50px] w-[320px] max-w-full sm:hidden ${adBox}`}>320 × 50</div>
        </section>

        {source.kind === "sheet" && (
          <>
            <p className="text-xs text-muted-foreground">
              This one has no PDF yet, so it saves as a formatted page. Open it and choose Print → Save as PDF.
            </p>
            <div ref={sheetRef} hidden>
              <Markdown>{source.markdown}</Markdown>
            </div>
          </>
        )}

        {failed ? (
          <div className="grid gap-2">
            <p role="alert" className="text-sm text-destructive">
              The file couldn't be fetched.
            </p>
            <Button variant="outline" onClick={prepare}>
              Try again
            </Button>
          </div>
        ) : (
          <Button size="lg" disabled={!unlocked || !ready} onClick={download}>
            <Download />
            {!unlocked ? `Unlocking in ${left}s...` : ready ? "Download File Now" : "Preparing file…"}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
