import { ExternalLink, Loader2, ScanLine } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Switch } from "@/components/ui/switch";
import { scanDocumentImage } from "@/lib/documentScan";
import { isImageFile } from "@/lib/imagePdf";
import { cn } from "@/lib/utils";

type ScanStatus = "idle" | "scanning" | "ready" | "failed";

/**
 * Holds the file picked for upload. Photos are scanned in the background
 * straight away; `uploadFile` is what to hand to the upload call — the scanned
 * copy while Scanned Mode is on, otherwise the file exactly as chosen.
 */
export function useScannableFile() {
  const [file, setFile] = useState<File | null>(null);
  const [scanned, setScanned] = useState<File | null>(null);
  const [status, setStatus] = useState<ScanStatus>("idle");
  const [scanOn, setScanOn] = useState(true);
  const run = useRef(0);

  useEffect(
    () => () => {
      run.current += 1;
    },
    [],
  );

  const select = useCallback((next: File | null) => {
    const id = ++run.current;
    setFile(next);
    setScanned(null);
    setScanOn(true);
    if (!next || !isImageFile(next)) {
      setStatus("idle");
      return;
    }
    setStatus("scanning");
    scanDocumentImage(next).then(
      (out) => {
        if (run.current !== id) return;
        setScanned(out);
        setStatus("ready");
      },
      () => {
        if (run.current === id) setStatus("failed");
      },
    );
  }, []);

  const isImage = !!file && isImageFile(file);
  const uploadFile = isImage && scanOn && scanned ? scanned : file;
  return { file, scanned, status, scanOn, setScanOn, select, isImage, uploadFile };
}

export type ScannableFile = ReturnType<typeof useScannableFile>;

function useObjectUrl(file: File | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

function Tile({
  label,
  src,
  selected,
  loading,
  onSelect,
}: {
  label: string;
  src: string | null;
  selected: boolean;
  loading?: boolean;
  onSelect?: (() => void) | undefined;
}) {
  return (
    <div className="grid gap-1">
      <button
        type="button"
        onClick={onSelect}
        disabled={!onSelect}
        aria-pressed={selected}
        aria-label={`Use ${label.toLowerCase()} version`}
        className={cn(
          "relative flex h-48 items-center justify-center overflow-hidden rounded-md border-2 bg-white transition-colors sm:h-60",
          selected ? "border-primary" : "border-border hover:border-teal/60",
          !onSelect && "cursor-default",
        )}
      >
        {src ? (
          <img src={src} alt={`${label} preview`} className="h-full w-full object-contain" />
        ) : loading ? (
          <span className="flex items-center gap-2 text-xs text-neutral-600">
            <Loader2 className="size-4 animate-spin" />
            Scanning…
          </span>
        ) : (
          <span className="px-2 text-center text-xs text-neutral-600">Preview unavailable</span>
        )}
        <span
          className={cn(
            "absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[11px] font-semibold",
            selected ? "bg-primary text-primary-foreground" : "bg-background/85 text-foreground",
          )}
        >
          {label}
        </span>
      </button>
      {src && (
        <a
          href={src}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-1 text-xs text-teal hover:underline"
        >
          <ExternalLink className="size-3" />
          View full size
        </a>
      )}
    </div>
  );
}

/** Side-by-side Original / Scanned preview with a Scanned Mode toggle. Renders nothing for PDFs. */
export function ScanPreview({ scan }: { scan: ScannableFile }) {
  const originalUrl = useObjectUrl(scan.isImage ? scan.file : null);
  const scannedUrl = useObjectUrl(scan.scanned);
  if (!scan.isImage) return null;

  const ready = scan.status === "ready";
  const usingScan = ready && scan.scanOn;

  return (
    <div className="grid gap-3 rounded-lg border border-border bg-background/40 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="grid gap-0.5">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <ScanLine className="size-4 text-primary" />
            Scanned Mode: {usingScan ? "ON" : "Original"}
          </p>
          <p className="text-xs text-muted-foreground">
            {scan.status === "scanning"
              ? "Cleaning up your photo…"
              : scan.status === "failed"
                ? "This photo couldn't be scanned, so the original will be uploaded."
                : "Check the text is easy to read, then submit. Photos are saved as a one-page PDF."}
          </p>
        </div>
        <Switch
          checked={usingScan}
          disabled={!ready}
          onCheckedChange={scan.setScanOn}
          aria-label="Scanned mode"
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Tile
          label="Original"
          src={originalUrl}
          selected={!usingScan}
          onSelect={ready ? () => scan.setScanOn(false) : undefined}
        />
        <Tile
          label="Scanned"
          src={scannedUrl}
          loading={scan.status === "scanning"}
          selected={usingScan}
          onSelect={ready ? () => scan.setScanOn(true) : undefined}
        />
      </div>
    </div>
  );
}
