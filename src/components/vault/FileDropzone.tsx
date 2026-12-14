import { Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const ZONE_ATTR = "data-file-dropzone";
/** Active drag-over highlight. */
const DRAG_CLASS = "border-amber-400 bg-amber-500/10";

const hasFiles = (dt: DataTransfer | null) => !!dt && Array.from(dt.types).includes("Files");

/** The first file in a paste: a copied file, else a clipboard item such as a screenshot. */
function fileFromClipboard(data: DataTransfer | null): File | null {
  const copied = data?.files?.[0];
  if (copied) return copied;
  for (const item of Array.from(data?.items ?? [])) {
    if (item.kind !== "file") continue;
    const file = item.getAsFile();
    if (file) return file;
  }
  return null;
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

export type FileDropzoneProps = {
  /**
   * The unified sink: a picked, dropped or pasted file arrives here. Validate and
   * keep it in the caller's state so every path behaves exactly the same.
   */
  onFile: (file: File) => void;
  /** Arm the window paste listener only while true (e.g. the dialog is open). */
  enabled?: boolean;
  /** Blocks drops and pastes, e.g. while an upload is in flight. */
  disabled?: boolean;
  /** Idle hint shown under the picker. */
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
};

/**
 * A dropzone box around a file picker. Dropped or pasted files are mirrored onto
 * the child `input[type="file"]` (so its label and `required` check stay correct)
 * and then handed to `onFile`, the same handler the picker's `onChange` calls —
 * so PDFs and images behave identically whether they're picked, dropped or pasted.
 */
export function FileDropzone({
  onFile,
  enabled = true,
  disabled = false,
  hint = "Drag & drop PDF/Image here, paste with Ctrl+V, or click to browse",
  children,
  className,
}: FileDropzoneProps) {
  const zoneRef = useRef<HTMLDivElement>(null);
  const depth = useRef(0);
  const [dragging, setDragging] = useState(false);

  // Always call the latest handler without re-subscribing the paste listener.
  const latest = useRef({ onFile, disabled });
  useEffect(() => {
    latest.current = { onFile, disabled };
  });

  const deliver = useCallback((file: File | null | undefined) => {
    if (!file || latest.current.disabled) return;
    // Mirror onto the child picker so its filename label and `required` update.
    const input = zoneRef.current?.querySelector<HTMLInputElement>('input[type="file"]');
    if (input && !input.disabled) {
      try {
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
      } catch {
        /* the file still reaches onFile */
      }
    }
    latest.current.onFile(file);
  }, []);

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
      const file = fileFromClipboard(e.clipboardData);
      if (!file) return;
      e.preventDefault();
      deliver(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [enabled, deliver]);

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
    deliver(e.dataTransfer?.files?.[0]);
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
        "relative grid gap-1.5 rounded-md border border-dashed border-border/70 p-2 transition-colors",
        dragging && DRAG_CLASS,
        className,
      )}
    >
      {children}
      <span className="text-xs text-muted-foreground/80">{hint}</span>
      {dragging && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 rounded-md bg-background/85 text-sm font-medium text-amber-500">
          <Upload className="size-4" />
          Drop file here
        </div>
      )}
    </div>
  );
}
