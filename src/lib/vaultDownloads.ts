// Browser-side helpers that hand a file to the visitor.

/** A stored file ready for the final click: the bytes when they could be fetched, else a link that downloads. */
export type PreparedFile = { blob: Blob; url?: undefined } | { blob?: undefined; url: string };

export function safeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 120) || "download";
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Phones get the share sheet ("Save to Files"); everything else downloads. Call it straight from a click. */
export async function deliverFile(blob: Blob, filename: string): Promise<void> {
  const file = new File([blob], filename, { type: blob.type });
  const touch = window.matchMedia?.("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
  }
  downloadBlob(blob, filename);
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** A self-contained, print-ready page for a written resource. `bodyHtml` is already-rendered, escaped markup. */
export function buildSheetHtml(title: string, credit: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font: 14px/1.55 system-ui, -apple-system, "Segoe UI", sans-serif; color: #111; max-width: 780px; margin: 24px auto; padding: 0 16px; }
  h1 { font-size: 22px; margin: 0 0 2px; }
  h2 { font-size: 16px; margin: 18px 0 6px; color: #0b6b62; }
  .credit { color: #555; font-size: 12px; margin-bottom: 14px; }
  table { border-collapse: collapse; margin: 8px 0; }
  th, td { border: 1px solid #999; padding: 4px 9px; text-align: left; }
  pre { background: #f3f3f3; padding: 9px; border-radius: 4px; white-space: pre-wrap; break-inside: avoid; }
  code { font-size: 13px; }
  ul, ol { padding-left: 22px; }
  tr, li { break-inside: avoid; }
  .bar { margin: 0 0 16px; }
  .bar button { font: inherit; padding: 8px 14px; border: 0; border-radius: 6px; background: #E6B85C; cursor: pointer; }
  @media print { .bar { display: none; } body { margin: 0; padding: 0; max-width: none; } }
</style></head>
<body>
<div class="bar"><button onclick="window.print()">Print / Save as PDF</button></div>
<h1>${escapeHtml(title)}</h1>
<div class="credit">${escapeHtml(credit)}</div>
${bodyHtml}
</body></html>`;
}
