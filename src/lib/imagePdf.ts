// Browser-side helpers that turn a photo into a one-page PDF, so image uploads
// travel through the same PDF-only storage, review and download pipeline.

/** Longest side, in pixels, kept when an unscanned ("Original") photo is stored. */
const ORIGINAL_MAX_SIDE = 3200;
/** PDF page size: the longer edge matches A4's long edge (in points). */
const PAGE_LONG_EDGE_PT = 842;

const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i;

/** True for photos and screenshots (`image/*`). PDFs and anything else are not images. */
export function isImageFile(file: File): boolean {
  if (file.type) return file.type.startsWith("image/");
  return IMAGE_EXTENSIONS.test(file.name);
}

/** JPEGs produced by our own canvas: already upright and plain RGB, so they embed as-is. */
const canvasJpegs = new WeakSet<File>();

/** Decodes an image file. The browser applies the photo's EXIF orientation. */
export function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that photo. Try a JPG or PNG image, or a PDF."));
    };
    img.src = url;
  });
}

/** Draws an image on a white canvas, scaled down so its longest side fits `maxSide`. */
export function drawToCanvas(img: HTMLImageElement, maxSide: number): HTMLCanvasElement {
  const w0 = img.naturalWidth || img.width;
  const h0 = img.naturalHeight || img.height;
  if (!w0 || !h0) throw new Error("That photo looks empty.");
  const scale = Math.min(1, maxSide / Math.max(w0, h0));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w0 * scale));
  canvas.height = Math.max(1, Math.round(h0 * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Your browser could not process that photo.");
  ctx.fillStyle = "#ffffff"; // transparent screenshots get a paper-white background
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Exports a canvas as a compressed JPEG `File` under the given name. */
export function canvasToJpegFile(
  canvas: HTMLCanvasElement,
  name: string,
  quality: number,
): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error("Your browser could not process that photo."));
        const file = new File([blob], name, { type: "image/jpeg", lastModified: Date.now() });
        canvasJpegs.add(file);
        resolve(file);
      },
      "image/jpeg",
      quality,
    );
  });
}

/** Reads width, height and colour channels from a baseline/progressive JPEG header. */
export function jpegInfo(
  b: Uint8Array,
): { width: number; height: number; components: number } | null {
  const at = (k: number) => b[k] ?? 0;
  if (at(0) !== 0xff || at(1) !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (at(i) !== 0xff) return null;
    const marker = at(i + 1);
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      i += 2;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) return null;
    const length = (at(i + 2) << 8) | at(i + 3);
    const isFrame =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) {
      return {
        height: (at(i + 5) << 8) | at(i + 6),
        width: (at(i + 7) << 8) | at(i + 8),
        components: at(i + 9),
      };
    }
    i += 2 + length;
  }
  return null;
}

/** Wraps JPEG bytes in a minimal single-page PDF whose page matches the image's shape. */
export function jpegToPdf(jpeg: Uint8Array): Uint8Array<ArrayBuffer> {
  const info = jpegInfo(jpeg);
  if (!info || !info.width || !info.height)
    throw new Error("Could not read that photo. Try a JPG or PNG image.");
  const colorSpace =
    info.components === 1 ? "/DeviceGray" : info.components === 4 ? "/DeviceCMYK" : "/DeviceRGB";
  const ratio = PAGE_LONG_EDGE_PT / Math.max(info.width, info.height);
  const pw = +(info.width * ratio).toFixed(2);
  const ph = +(info.height * ratio).toFixed(2);
  const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;

  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (chunk: string | Uint8Array) => {
    const bytes = typeof chunk === "string" ? enc.encode(chunk) : chunk;
    parts.push(bytes);
    size += bytes.length;
  };
  const object = (body: string) => {
    offsets.push(size);
    push(`${offsets.length} 0 obj\n${body}\nendobj\n`);
  };

  push("%PDF-1.4\n%âãÏÓ\n");
  object("<< /Type /Catalog /Pages 2 0 R >>");
  object("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] ` +
      "/Resources << /XObject << /Im0 4 0 R >> /ProcSet [/PDF /ImageB /ImageC] >> /Contents 5 0 R >>",
  );
  offsets.push(size);
  push(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${info.width} /Height ${info.height} ` +
      `/ColorSpace ${colorSpace} /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
  );
  push(jpeg);
  push("\nendstream\nendobj\n");
  object(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);

  const xrefAt = size;
  const rows = offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  push(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${rows}`);
  push(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);

  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function pdfName(name: string): string {
  return `${name.replace(/\.[^./\\]+$/, "") || "photo"}.pdf`;
}

const pdfCache = new WeakMap<File, Promise<File>>();

async function convert(file: File): Promise<File> {
  let jpeg = file;
  if (!canvasJpegs.has(file)) {
    // Re-encode through a canvas: applies EXIF rotation and handles PNG/WebP/etc.
    const img = await loadImage(file);
    jpeg = await canvasToJpegFile(drawToCanvas(img, ORIGINAL_MAX_SIDE), file.name, 0.9);
  }
  const pdf = jpegToPdf(new Uint8Array(await jpeg.arrayBuffer()));
  return new File([pdf], pdfName(file.name), { type: "application/pdf", lastModified: Date.now() });
}

/** A photo as a one-page PDF. Repeated calls for the same file reuse the first result. */
export function imageFileToPdf(file: File): Promise<File> {
  let pending = pdfCache.get(file);
  if (!pending) {
    pending = convert(file);
    pdfCache.set(file, pending);
    pending.catch(() => pdfCache.delete(file));
  }
  return pending;
}
