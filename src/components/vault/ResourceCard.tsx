import { Link } from "@tanstack/react-router";
import { Download, Eye, ExternalLink, Share2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { contributorKey, getFileUrl, safeUrl, whatsappShareUrl, type Resource } from "@/lib/vaultStore";

import { Tag, cardClass } from "./ui";

export function Markdown({ children }: { children: string }) {
  return (
    <div className="vault-md">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{children}</ReactMarkdown>
    </div>
  );
}

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Opens the browser's print dialog for one sheet, so it can be printed or saved as a PDF. */
function printSheet(title: string, credit: string, html: string) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) return;
  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
    body{font:13px/1.5 system-ui,sans-serif;color:#111;margin:18mm}
    h1{font-size:20px;margin:0 0 2px} h2{font-size:15px;margin:14px 0 4px}
    .credit{color:#555;font-size:11px;margin-bottom:12px}
    table{border-collapse:collapse;margin:8px 0} th,td{border:1px solid #999;padding:3px 8px;text-align:left}
    pre{background:#f3f3f3;padding:8px;border-radius:4px;white-space:pre-wrap} code{font-size:12px}
    ul,ol{padding-left:20px}
  </style></head><body><h1>${escapeHtml(title)}</h1><div class="credit">${escapeHtml(credit)}</div>${html}</body></html>`);
  doc.close();
  frame.contentWindow?.focus();
  frame.contentWindow?.print();
  window.setTimeout(() => frame.remove(), 60_000);
}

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
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);
  const link = safeUrl(r.external_url);
  const credit = `Composed by ${r.composer_name} · GBP Vault`;

  useEffect(() => {
    if (!printing) return;
    if (printRef.current) printSheet(`${subject.name} — ${r.title}`, credit, printRef.current.innerHTML);
    setPrinting(false);
  }, [printing, subject.name, r.title, credit]);

  const view = async () => {
    setOpen(true);
    if (r.file_path && !fileUrl) {
      try {
        setFileUrl(await getFileUrl(r));
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not open the file.");
      }
    }
  };

  const download = async () => {
    if (r.file_path) {
      try {
        window.location.assign(await getFileUrl(r, `${subject.name} - ${r.title}.pdf`));
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not download the file.");
      }
    } else if (r.content_md) {
      setPrinting(true);
    }
  };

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

      {printing && r.content_md && (
        <div ref={printRef} hidden>
          <Markdown>{r.content_md}</Markdown>
        </div>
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
