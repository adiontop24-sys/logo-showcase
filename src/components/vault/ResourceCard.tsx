import { Link } from "@tanstack/react-router";
import { Download, Eye, ExternalLink, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  contributorKey,
  branchesLabel,
  formatExamType,
  formatFileSize,
  formatUnit,
  prepareDownload,
  preparePreview,
  safeUrl,
  whatsappShareUrl,
  yearLabel,
  type Resource,
} from "@/lib/vaultStore";

import { AdGateModal, type GateSource } from "./AdGateModal";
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
  downloadLabel = "Download PDF",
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
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const link = safeUrl(r.external_url);
  const fullTitle = `${subject.name} — ${r.title}`;
  const fileName = `${subject.name} - ${r.title}`;
  const effectiveDownloadLabel = r.file_path ? downloadLabel : "Download";

  // Free the in-memory copy of a viewed PDF when the card goes away.
  useEffect(() => () => void (fileUrl?.startsWith("blob:") && URL.revokeObjectURL(fileUrl)), [fileUrl]);

  const view = async () => {
    setOpen(true);
    if (r.file_path && !fileUrl) {
      try {
        const file = await preparePreview(r);
        setFileUrl(file.blob ? URL.createObjectURL(file.blob) : file.url);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not open the file.");
      }
    }
  };

  const source: GateSource | null = r.file_path
    ? { kind: "file", load: () => prepareDownload(r, fileName) }
    : r.content_md
      ? { kind: "sheet", markdown: r.content_md, credit: `Composed by ${r.composer_name} · GBP Vault` }
      : null;
  const download = () => setGateOpen(true);
  const downloadFromPreview = () => {
    setOpen(false);
    setGateOpen(true);
  };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {!hideView && (r.content_md || r.file_path) && (
          <Button size="sm" variant="secondary" onClick={view}>
            <Eye />
            Preview
          </Button>
        )}
        {(r.content_md || r.file_path) && (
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

      <Dialog open={open} onOpenChange={setOpen}>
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
          {r.file_path && fileUrl ? (
            <div className="grid gap-2">
              <iframe
                src={fileUrl}
                title={`PDF preview: ${r.title}`}
                className="h-[55vh] min-h-72 w-full rounded-md border border-border bg-background sm:h-[65vh]"
              />
              <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-teal hover:underline">
                PDF not displaying? Open in New Tab
              </a>
            </div>
          ) : r.file_path ? (
            <p className="text-sm text-muted-foreground">Opening PDF preview…</p>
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
