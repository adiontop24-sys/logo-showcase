import { PDFDocument } from "pdf-lib";

import { slugify } from "./vaultStore";

/** What a file input accepts for the whole document (PDF or a page photo). */
export const DOCUMENT_ACCEPT =
  ".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp";

/** Whether a file is one of the image formats we can turn into PDF pages. */
export function isImageFile(file: File): boolean {
  return /^image\/(png|jpeg|webp)$/i.test(file.type) || /\.(png|jpe?g|webp)$/i.test(file.name);
}

/** Whether a file is already a PDF (uploaded untouched). */
export function isPdfFile(file: File): boolean {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

type Decoded = {
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  release: () => void;
};

/**
 * Decode an image upright (EXIF orientation applied) in a WEBP-safe way. A
 * bitmap is preferred; an `<img>` is the fallback when `createImageBitmap` is
 * missing or refuses the file.
 */
async function decode(file: File): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close(),
      };
    } catch {
      // Fall through to the <img> path below.
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  try {
    img.src = url;
    await img.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new Error("Could not read one of the images. Try retaking that page.");
  }
  return {
    source: img,
    width: img.naturalWidth,
    height: img.naturalHeight,
    release: () => URL.revokeObjectURL(url),
  };
}

/** Re-encode one image to clean, opaque JPEG bytes at its natural pixel size. */
async function toJpeg(file: File): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const { source, width, height, release } = await decode(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser can't prepare images for a PDF.");
    // White base so transparent PNG/WEBP don't turn black when saved as JPEG.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9),
    );
    if (!blob) throw new Error("Could not process one of the images.");
    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      width: canvas.width,
      height: canvas.height,
    };
  } finally {
    release();
  }
}

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 18;

/**
 * Compile ordered images into a single PDF, one page per image in the exact
 * order given (Page 1 → Page N). Each page is A4-proportioned, oriented to the
 * image, and the image is scaled to fit inside a small margin so nothing is
 * ever clipped. Returns a `.pdf` File ready to upload like any other PDF.
 */
export async function imagesToPdf(files: File[], title: string): Promise<File> {
  const images = files.filter(isImageFile);
  if (images.length === 0) throw new Error("Add at least one page photo.");

  const pdf = await PDFDocument.create();
  for (const file of images) {
    const { bytes, width, height } = await toJpeg(file);
    const embedded = await pdf.embedJpg(bytes);
    const landscape = width > height;
    const pageWidth = landscape ? A4.height : A4.width;
    const pageHeight = landscape ? A4.width : A4.height;
    const page = pdf.addPage([pageWidth, pageHeight]);
    const scale = Math.min((pageWidth - MARGIN * 2) / width, (pageHeight - MARGIN * 2) / height);
    const drawWidth = width * scale;
    const drawHeight = height * scale;
    page.drawImage(embedded, {
      x: (pageWidth - drawWidth) / 2,
      y: (pageHeight - drawHeight) / 2,
      width: drawWidth,
      height: drawHeight,
    });
  }

  pdf.setTitle(title.trim() || "Study notes");
  const bytes = await pdf.save();
  const name = `${slugify(title || "notes")}.pdf`;
  return new File([new Uint8Array(bytes)], name, { type: "application/pdf" });
}
