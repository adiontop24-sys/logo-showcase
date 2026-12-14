import { ArrowDown, ArrowUp, Camera, FileText, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DOCUMENT_ACCEPT, isImageFile, isPdfFile } from "@/lib/imagesToPdf";
import { fileUploadError } from "@/lib/vaultStore";
import { cn } from "@/lib/utils";

const ZONE_ATTR = "data-file-dropzone";
/** Active drag-over highlight. */
const DRAG_CLASS = "border-amber-400 bg-amber-500/10";
const DEFAULT_HINT = "Drag & drop PDF/Image here, paste with Ctrl+V, or click to browse";

const hasFiles = (dt: DataTransfer | null) => !!dt && Array.from(dt.types).includes("Files");

/** Every file in a paste: copied files first, else clipboard items such as screenshots. */
function filesFromClipboard(data: DataTransfer | null): File[] {
  if (!data) return [];
  if (data.files && data.files.length > 0) return Array.from(data.files);
  return Array.from(data.items ?? [])
    .filter((item) => item.kind === "file")
    .map((item) => item.getAsFile())
    .filter((f): f is File => !!f);
}

/** True while the user is typing somewhere a paste should go into the text, not the upload. */
function isTypingTarget(el: Element | null) {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLInputElement) {
    return ![
      "file",
      "checkbox",
      "radio",
      "button",
      "submit",
      "reset",
      "range",
      "color",
      "image",
    ].includes(el.type);
  }
  return (el as HTMLElement).isContentEditable === true;
}

/** One queued page photo, with a stable id so reordering keeps its thumbnail. */
export type QueuedImage = { id: string; file: File };
/** The picker's value: either a single ready PDF, or an ordered image queue. */
export type UploadSelection = { pdf: File | null; images: QueuedImage[] };

export const emptySelection = (): UploadSelection => ({ pdf: null, images: [] });

function Thumb({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return url ? (
    <img
      src={url}
      alt=""
      className="size-11 shrink-0 rounded border border-white/10 object-cover"
    />
  ) : (
    <span className="size-11 shrink-0 rounded bg-secondary" />
  );
}

export type FileDropzoneProps = {
  value: UploadSelection;
  onChange: (next: UploadSelection) => void;
  /** Largest file accepted, in bytes; anything bigger is rejected with a toast. */
  maxBytes: number;
  /** Arm the window paste listener only while true (e.g. the dialog is open). */
  enabled?: boolean;
  /** Blocks drops, pastes and picking, e.g. while an upload is in flight. */
  disabled?: boolean;
  /** Idle hint shown under the buttons. */
  hint?: ReactNode;
  className?: string;
};

/**
 * The whole file-acquisition surface for an upload: a normal gallery/file picker,
 * a camera "Scan / Take Photo" button, drag & drop, and Ctrl/Cmd+V. PDFs replace
 * the selection; page photos are appended to an ordered queue that is compiled
 * into a single PDF on submit (see `imagesToPdf`).
 */
export function FileDropzone({
  value,
  onChange,
  maxBytes,
  enabled = true,
  disabled = false,
  hint = DEFAULT_HINT,
  className,
}: FileDropzoneProps) {
  const zoneRef = useRef<HTMLDivElement>(null);
  const browseRef = useRef<HTMLInputElement>(null);
  const scanRef = useRef<HTMLInputElement>(null);
  const depth = useRef(0);
  const [dragging, setDragging] = useState(false);

  // Always route through the latest props without re-subscribing the listeners.
  const latest = useRef({ value, onChange, maxBytes, disabled });
  useEffect(() => {
    latest.current = { value, onChange, maxBytes, disabled };
  });

  /** The one gate for every path a file can arrive by: pick, drop, paste or scan. */
  const ingest = useCallback((incoming: File[]) => {
    const { value: current, onChange: emit, maxBytes: max, disabled: off } = latest.current;
    if (off || incoming.length === 0) return;
    const accepted = incoming.filter((file) => {
      const problem = fileUploadError(file, max);
      if (problem) toast.error(problem);
      return !problem;
    });
    if (accepted.length === 0) return;
    // A PDF stands alone and replaces whatever was selected.
    const pdf = accepted.find(isPdfFile);
    if (pdf) {
      emit({ pdf, images: [] });
      return;
    }
    // Page photos append to the queue in the exact order they arrived in.
    const images = accepted.filter(isImageFile);
    if (images.length === 0) return;
    emit({
      pdf: null,
      images: [...current.images, ...images.map((file) => ({ id: crypto.randomUUID(), file }))],
    });
  }, []);

  const move = (index: number, delta: number) => {
    const next = [...value.images];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(index + delta, 0, item);
    onChange({ ...value, images: next });
  };
  const remove = (index: number) =>
    onChange({ ...value, images: value.images.filter((_, i) => i !== index) });

  // Ctrl/Cmd+V anywhere on the page while this zone is on screen — unless the
  // user is typing in a field, or another dialog sits on top of it.
  useEffect(() => {
    if (!enabled) return;
    const onPaste = (e: ClipboardEvent) => {
      const zone = zoneRef.current;
      if (!zone || zone.offsetParent === null) return;
      if (isTypingTarget(document.activeElement) || isTypingTarget(e.target as Element | null))
        return;
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"]'));
      if (dialogs.length > 0 && !dialogs.some((d) => d.contains(zone))) return;
      const files = filesFromClipboard(e.clipboardData);
      if (files.length === 0) return;
      e.preventDefault();
      ingest(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [enabled, ingest]);

  // A file dropped just outside the zone must not make the browser open it in a new tab.
  useEffect(() => {
    const guard = (e: globalThis.DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return;
      if ((e.target as Element | null)?.closest?.(`[${ZONE_ATTR}]`)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "none";
    };
    const reset = () => {
      depth.current = 0;
      setDragging(false);
    };
    window.addEventListener("dragover", guard);
    window.addEventListener("drop", guard);
    window.addEventListener("dragend", reset);
    window.addEventListener("drop", reset);
    return () => {
      window.removeEventListener("dragover", guard);
      window.removeEventListener("drop", guard);
      window.removeEventListener("dragend", reset);
      window.removeEventListener("drop", reset);
    };
  }, []);

  const onDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (disabled || !hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    depth.current += 1;
    setDragging(true);
  };
  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (disabled || !hasFiles(e.dataTransfer)) return;
    // Both stop the browser from opening the file in a new tab and from ignoring the drop.
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "copy";
  };
  const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(e.dataTransfer)) return;
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setDragging(false);
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    depth.current = 0;
    setDragging(false);
    if (disabled) return;
    ingest(Array.from(e.dataTransfer?.files ?? []));
  };

  return (
    <div
      ref={zoneRef}
      {...{ [ZONE_ATTR]: "" }}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        "relative grid gap-2 rounded-md border border-dashed border-border/70 p-2 transition-colors",
        dragging && DRAG_CLASS,
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() => browseRef.current?.click()}
        >
          <Upload />
          Browse
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={(e) => {
            // Don't let this bubble into the zone's own browse click handler.
            e.stopPropagation();
            scanRef.current?.click();
          }}
        >
          <Camera />
          Scan / Take Photo
        </Button>
      </div>

      {/* Normal gallery/file picker — no `capture`, so it opens the file browser. */}
      <input
        ref={browseRef}
        type="file"
        multiple
        accept={DOCUMENT_ACCEPT}
        className="hidden"
        onChange={(e) => {
          ingest(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      {/* Camera capture — appends each shot to the page queue in capture order. */}
      <input
        ref={scanRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          ingest(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />

      <span className="text-xs text-muted-foreground/80">{hint}</span>

      {value.pdf && (
        <div className="flex items-center gap-2 rounded-md border border-border/70 bg-background/40 p-1.5">
          <FileText className="size-4 shrink-0 text-teal" />
          <span className="truncate text-xs">{value.pdf.name}</span>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Remove file"
            className="ml-auto size-7 text-destructive"
            onClick={() => onChange({ pdf: null, images: [] })}
          >
            <Trash2 />
          </Button>
        </div>
      )}

      {value.images.length > 0 && (
        <div className="grid gap-1.5">
          <ol className="grid gap-1.5">
            {value.images.map((image, index) => (
              <li
                key={image.id}
                className="flex items-center gap-2 rounded-md border border-border/70 bg-background/40 p-1.5"
              >
                <Thumb file={image.file} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold">Page {index + 1}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{image.file.name}</p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Move page ${index + 1} up`}
                    className="size-7"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Move page ${index + 1} down`}
                    className="size-7"
                    disabled={index === value.images.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Remove page ${index + 1}`}
                    className="size-7 text-destructive"
                    onClick={() => remove(index)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ol>
          <button
            type="button"
            disabled={disabled}
            className="justify-self-start text-xs text-teal hover:underline"
            onClick={() => browseRef.current?.click()}
          >
            + Add More Pages
          </button>
        </div>
      )}

      {dragging && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 rounded-md bg-background/85 text-sm font-medium text-amber-500">
          <Upload className="size-4" />
          Drop file here
        </div>
      )}
    </div>
  );
}
