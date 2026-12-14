import { Link } from "@tanstack/react-router";
import { Download, Eye, ExternalLink, Share2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  contributorKey,
  branchesLabel,
  formatExamType,
  formatFileSize,
  formatUnit,
  getFileUrl,
  isImageResource,
  prepareDownload,
  resourceFileExt,
  safeUrl,
  whatsappShareUrl,
  yearLabel,
  type Resource,
} from "@/lib/vaultStore";

import { AdGateModal, type GateSource } from "./AdGateModal";
import { FilePreview } from "./FilePreview";
import { Markdown } from "./Markdown";

export { Markdown };

import { Tag, cardClass } from "./ui";

export type ResourceSubject = {
  slug: string;
  name: string;
  code?: string | null;
  branches?: string[];
  year?: number;
};

export function shareOnWhatsApp(text: string, path: string) {
  window.open(whatsappShareUrl(`${text} ${window.location.origin}${path}`), "_blank", "noopener");
}

export function ComposerCredit({ r }: { r: Pick<Resource, "composer_name" | "composer_branch" | "composer_year"> }) {
  const where = [r.composer_branch, r.composer_year].filter(Boolean).join(", ");
  return (
    <Link
      to="/contributors"
      search={{ c: contributorKey(r.composer_name) }}
      className="inline-flex max-w-full text-xs text-muted-foreground hover:text-teal"
    >
      <span className="truncate">
        Composed by <span className="font-medium text-teal">{r.composer_name}</span>
        {where && ` · ${where}`}
      </span>
    </Link>
  );
}

export function ResourceBadges({ r }: { r: Resource }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {formatUnit(r.unit) && <Tag tone={r.type === "notes" ? "teal" : "muted"}>{formatUnit(r.unit)}</Tag>}
      {formatExamType(r.exam_type) && <Tag tone="teal">{formatExamType(r.exam_type)}</Tag>}
      {r.session?.trim() && <Tag tone="gold">{r.session.trim()}</Tag>}
      {r.type === "pyq" && r.exam_year && <Tag>{r.exam_year}</Tag>}
      {(r.is_solved ?? r.solved ?? false) && <Tag tone="green">Solved</Tag>}
      {formatFileSize(r.file_size_bytes) && <Tag>{formatFileSize(r.file_size_bytes)}</Tag>}
      {r.type === "pyq" && r.frequency_tag && <Tag tone="gold">{r.frequency_tag}</Tag>}
      {r.type === "assignment" && r.assignment_label && <Tag tone="teal">{r.assignment_label}</Tag>}
      {r.type === "assignment" && !(r.is_solved ?? r.solved ?? false) && <Tag>Questions Only</Tag>}
    </div>
  );
}

export function ResourceActions({
  r,
  subject,
  downloadLabel,
  prominent = false,
  hideView = false,
}: {
  r: Resource;
  subject: ResourceSubject;
  downloadLabel?: string;
  prominent?: boolean;
  hideView?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  /** Where the file lives, kept for the "open in new tab" fallback. */
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  /** Fallback src when an external image cannot be fetched via CORS. */
  const [fallbackSrc, setFallbackSrc] = useState<string | null>(null);
  /** A stored file re-wrapped as an in-memory object URL for single-fetch preview + download reuse. */
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const blobRef = useRef<string | null>(null);
  const previewBlobRef = useRef<Blob | null>(null);
  const previewFetchRef = useRef<Promise<Blob | null> | null>(null);
  const link = safeUrl(r.external_url);
  const fullTitle = `${subject.name} — ${r.title}`;
  const fileName = `${subject.name} - ${r.title}`;
  const isImage = isImageResource(r);
  const fileExt = resourceFileExt(r);
  const effectiveDownloadLabel = r.file_path ? (downloadLabel ?? (isImage ? "Download Image" : "Download PDF")) : "Download";

  // Swap the held object URL, releasing the previous one so it can't leak.
  const putBlob = (url: string | null) => {
    if (blobRef.current) URL.revokeObjectURL(blobRef.current);
    blobRef.current = url;
    setBlobUrl(url);
  };
  // Free the in-memory copy of a viewed file when the card goes away.
  useEffect(
    () => () => {
      if (blobRef.current) URL.revokeObjectURL(blobRef.current);
      previewBlobRef.current = null;
    },
    [],
  );

  const closePreview = (next: boolean) => {
    setOpen(next);
    if (!next) putBlob(null);
  };

  const view = async () => {
    setOpen(true);
    if (blobUrl) return;
    if (previewBlobRef.current) {
      putBlob(URL.createObjectURL(previewBlobRef.current));
      return;
    }
    if (previewFetchRef.current) {
      try {
        const pending = await previewFetchRef.current;
        if (pending) putBlob(URL.createObjectURL(pending));
      } catch {
        // Error state handled by the in-flight fetch owner.
      }
      return;
    }
    setFailed(false);
    setFallbackSrc(null);
    let url: string;
    try {
      url = getFileUrl(r);
      setPreviewUrl(url);
    } catch (e) {
      setFailed(true);
      toast.error(e instanceof Error ? e.message : "Could not open the file.");
      return;
    }

    const fetchTask = (async (): Promise<Blob | null> => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(String(res.status));
      if (isImage) {
        const raw = await res.blob();
        const contentType = raw.type || res.headers.get("content-type") || "image/jpeg";
        return raw.type ? raw : new Blob([raw], { type: contentType });
      }
      // Read the bytes and re-wrap them as application/pdf so the browser
      // renders the file inline instead of stalling or downloading it.
      const buffer = await res.arrayBuffer();
      return new Blob([buffer], { type: "application/pdf" });
    })();

    previewFetchRef.current = fetchTask;
    try {
      const blob = await fetchTask;
      if (blob) {
        previewBlobRef.current = blob;
        putBlob(URL.createObjectURL(blob));
      }
    } catch {
      if (isImage) {
        setFallbackSrc(url);
      } else {
        setFailed(true);
      }
    } finally {
      if (previewFetchRef.current === fetchTask) previewFetchRef.current = null;
    }
  };

  const loadForDownload = async () => {
    if (previewBlobRef.current) {
      return { blob: previewBlobRef.current };
    }
    if (previewFetchRef.current) {
      try {
        const pending = await previewFetchRef.current;
        if (pending) {
          previewBlobRef.current = pending;
          return { blob: pending };
        }
      } catch {
        // Fall back to standard download preparation below.
      }
    }
    const prepared = await prepareDownload(r, fileName);
    if (prepared.blob) previewBlobRef.current = prepared.blob;
    return prepared;
  };

  const source: GateSource | null = r.file_path || link
    ? { kind: "file", load: loadForDownload, ext: fileExt }
    : r.content_md
      ? { kind: "sheet", markdown: r.content_md, credit: `Composed by ${r.composer_name} · GBP Vault` }
      : null;
  const download = () => setGateOpen(true);
  const downloadFromPreview = () => {
    setOpen(false);
    setGateOpen(true);
  };
  const imageSrc = isImage ? (blobUrl ?? fallbackSrc) : null;
  const pdfSrc = !isImage && blobUrl ? `${blobUrl}#toolbar=1&navpanes=0` : null;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {!hideView && (r.content_md || r.file_path || link) && (
          <Button size="sm" variant="secondary" onClick={view}>
            <Eye />
            Preview
          </Button>
        )}
        {(r.content_md || r.file_path || link) && (
          <Button size={prominent ? "default" : "sm"} variant={prominent ? "default" : "outline"} onClick={download}>
            <Download />
            {effectiveDownloadLabel}
          </Button>
        )}
        {link && !r.file_path && !r.content_md && (
          <Button size="sm" variant="secondary" asChild>
            <a href={link} target="_blank" rel="noopener noreferrer">
              <ExternalLink />
              Open link
            </a>
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          className="text-teal"
          onClick={() => shareOnWhatsApp(`${subject.name}: ${r.title} on GBP Vault`, `/subject/${subject.slug}?tab=${r.type}`)}
        >
          <Share2 />
          Share on WhatsApp
        </Button>
      </div>

      {source && (
        <AdGateModal open={gateOpen} onOpenChange={setGateOpen} title={fullTitle} fileName={fileName} source={source} />
      )}

      <Dialog open={open} onOpenChange={closePreview}>
        <DialogContent className="max-h-[94vh] overflow-y-auto sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>{r.title}</DialogTitle>
            <DialogDescription>
              {subject.name}{subject.code ? ` (${subject.code})` : ""} · Composed by {r.composer_name}
            </DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-secondary/40 p-3 text-xs sm:grid-cols-3 lg:grid-cols-4">
            <Metadata label="Title" value={r.title} />
            <Metadata label="Subject" value={`${subject.name}${subject.code ? ` (${subject.code})` : ""}`} />
            <Metadata
              label="Branch & Year"
              value={[
                subject.branches?.length ? branchesLabel(subject.branches) : null,
                subject.year ? yearLabel(subject.year) : null,
              ].filter(Boolean).join(" · ") || null}
            />
            <Metadata label="Session / Year" value={r.session?.trim() || null} />
            <Metadata label="Exam Type" value={formatExamType(r.exam_type)} />
            <Metadata label="Unit / Module" value={formatUnit(r.unit)} />
            <Metadata label="Solutions" value={(r.is_solved ?? r.solved ?? false) ? "Solved" : "Not marked solved"} />
            <Metadata label="Contributor" value={r.composer_name || null} />
            <Metadata label="File Size" value={formatFileSize(r.file_size_bytes)} />
          </dl>
          {imageSrc ? (
            <div className="grid gap-2">
              <FilePreview src={imageSrc} title={r.title} isImage />
              {previewUrl && (
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-teal hover:underline"
                >
                  Open image in New Tab
                </a>
              )}
            </div>
          ) : pdfSrc ? (
            <div className="grid gap-2">
              <FilePreview src={pdfSrc} title={r.title} isImage={false} />
              {previewUrl && (
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-teal hover:underline"
                >
                  Open PDF in New Tab
                </a>
              )}
            </div>
          ) : r.file_path || link ? (
            <p className="text-sm text-muted-foreground">
              {failed ? "This file couldn't be shown here. Open it in a new tab instead." : "Opening preview…"}
            </p>
          ) : r.content_md ? (
            <Markdown>{r.content_md}</Markdown>
          ) : (
            <p className="text-sm text-muted-foreground">No preview is available.</p>
          )}
          <div>
            <Button size="lg" onClick={downloadFromPreview}>
              <Download />
              {effectiveDownloadLabel}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Metadata({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate font-medium text-foreground">{value ?? "—"}</dd>
    </div>
  );
}

export function ResourceCard({ r, subject }: { r: Resource; subject: ResourceSubject }) {
  return (
    <article className={`${cardClass} grid gap-3 p-4`}>
      <div className="grid gap-2">
        <ResourceBadges r={r} />
        <h3 className="text-base leading-snug font-bold">{r.title}</h3>
        <ComposerCredit r={r} />
      </div>
      <ResourceActions r={r} subject={subject} />
    </article>
  );
}
