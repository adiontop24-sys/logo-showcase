import { Upload } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const ZONE_ATTR = "data-file-dropzone";

const hasFiles = (dt: DataTransfer | null) => !!dt && Array.from(dt.types).includes("Files");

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

/** Files from a paste: copied files first, then clipboard items such as screenshots. */
function filesFromClipboard(data: DataTransfer | null): File[] {
  if (!data) return [];
  if (data.files && data.files.length > 0) return Array.from(data.files);
  return Array.from(data.items ?? [])
    .filter((item) => item.kind === "file")
    .map((item) => item.getAsFile())
    .filter((f): f is File => !!f);
}

/**
 * Adds drag & drop and paste (Ctrl/Cmd+V) to the file input passed as children.
 * A dropped or pasted file is placed on that input and a normal `change` event is
 * fired, so it runs through the input's own `onChange` handler, `required` check
 * and validation exactly like a file picked with the browse button.
 */
export function FileDropzone({ children, className }: { children: ReactNode; className?: string }) {
  const zoneRef = useRef<HTMLDivElement>(null);
  const depth = useRef(0);
  const [dragging, setDragging] = useState(false);

  const deliver = (files: File[]) => {
    const input = zoneRef.current?.querySelector<HTMLInputElement>('input[type="file"]');
    const [first] = files;
    if (!input || !first || input.disabled) return false;
    try {
      const dt = new DataTransfer();
      dt.items.add(first);
      input.files = dt.files;
    } catch {
      return false;
    }
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  };

  // Paste anywhere on the page while this upload area is showing — unless the
  // user is typing in a field, or another dialog sits on top of it.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const zone = zoneRef.current;
      if (!zone || zone.offsetParent === null) return;
      if (isTypingTarget(document.activeElement) || isTypingTarget(e.target as Element | null))
        return;
      const dialogs = Array.from(
        document.querySelectorAll('[role="dialog"], [role="alertdialog"]'),
      );
      if (dialogs.length > 0 && !dialogs.some((d) => d.contains(zone))) return;
      const files = filesFromClipboard(e.clipboardData);
      if (files.length === 0) return;
      if (deliver(files)) e.preventDefault();
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);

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
    if (!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    depth.current += 1;
    setDragging(true);
  };
  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };
  const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(e.dataTransfer)) return;
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setDragging(false);
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    depth.current = 0;
    setDragging(false);
    deliver(Array.from(e.dataTransfer.files ?? []));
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
        dragging && "border-primary bg-primary/10",
        className,
      )}
    >
      {children}
      <span className="text-xs text-muted-foreground/80">
        or drag &amp; drop, or paste (Ctrl/⌘+V) a PDF or photo here
      </span>
      {dragging && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 rounded-md bg-background/85 text-sm font-medium text-primary">
          <Upload className="size-4" />
          Drop file here
        </div>
      )}
    </div>
  );
}
