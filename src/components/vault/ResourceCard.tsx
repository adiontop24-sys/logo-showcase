import { Link } from "@tanstack/react-router";
import { Download, Eye, ExternalLink, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  contributorKey,
  prepareDownload,
  safeUrl,
  whatsappShareUrl,
  type Resource,
} from "@/lib/vaultStore";

import { AdGateModal, type GateSource } from "./AdGateModal";
import { Markdown } from "./Markdown";

export { Markdown };

import { Tag, cardClass } from "./ui";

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
      {r.type === "notes" && r.unit && <Tag tone="teal">Unit {r.unit}</Tag>}
      {r.type === "pyq" && r.exam_type && (
        <Tag tone="teal">{r.exam_type === "CT" ? "CT · Mid-Sem" : "Sem · End-Sem"}</Tag>
      )}
      {r.type === "pyq" && r.exam_year && <Tag>{r.exam_year}</Tag>}
      {r.type === "pyq" && r.frequency_tag && <Tag tone="gold">{r.frequency_tag}</Tag>}
      {r.type === "assignment" && r.assignment_label && <Tag tone="teal">{r.assignment_label}</Tag>}
      {r.type === "assignment" && r.solved !== null && (
        <Tag tone={r.solved ? "gold" : "muted"}>{r.solved ? "✅ Solved PDF" : "📄 Questions Only"}</Tag>
      )}
    </div>
  );
}

export function ResourceActions({
  r,
  subject,
  downloadLabel = "Download",
  prominent = false,
  hideView = false,
}: {
  r: Resource;
  subject: { slug: string; name: string };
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

  // Free the in-memory copy of a viewed PDF when the card goes away.
  useEffect(() => () => void (fileUrl?.startsWith("blob:") && URL.revokeObjectURL(fileUrl)), [fileUrl]);

  const view = async () => {
    setOpen(true);
    if (r.file_path && !fileUrl) {
      try {
        const file = await prepareDownload(r, fileName);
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

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {!hideView && (r.content_md || r.file_path) && (
          <Button size="sm" variant="secondary" onClick={view}>
            <Eye />
            View
          </Button>
        )}
        {(r.content_md || r.file_path) && (
          <Button size={prominent ? "default" : "sm"} variant={prominent ? "default" : "outline"} onClick={download}>
            <Download />
            {downloadLabel}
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
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{r.title}</DialogTitle>
            <DialogDescription>
              {subject.name} · Composed by {r.composer_name}
            </DialogDescription>
          </DialogHeader>
          {r.content_md ? (
            <Markdown>{r.content_md}</Markdown>
          ) : fileUrl ? (
            <div className="grid gap-2">
              <iframe src={fileUrl} title={r.title} className="h-[65vh] w-full rounded-md border border-border bg-background" />
              <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-teal hover:underline">
                Open in a new tab
              </a>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Opening…</p>
          )}
          <div>
            <Button onClick={download}>
              <Download />
              {downloadLabel}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ResourceCard({ r, subject }: { r: Resource; subject: { slug: string; name: string } }) {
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
