import { PDFDocument } from "pdf-lib";

import { compressImageBlob } from "./imagesToPdf";

const OPTIMIZER_MAX_IMAGE_EDGE = 1600;
const OPTIMIZER_IMAGE_JPEG_QUALITY = 0.78;
const OPTIMIZER_PDF_RENDER_SCALE = 1.5;
const OPTIMIZER_PDF_JPEG_QUALITY = 0.75;

/**
 * Downscale and JPEG-compress an existing image file in memory (max 1600px edge, 0.78 quality).
 */
export async function optimizeImageBlob(sourceBlob: Blob): Promise<Blob> {
  const { blob } = await compressImageBlob(
    sourceBlob,
    OPTIMIZER_MAX_IMAGE_EDGE,
    OPTIMIZER_IMAGE_JPEG_QUALITY,
  );
  return blob;
}

/**
 * Re-render each page of a PDF at 1.5x scale onto a canvas and re-encode as
 * 0.75 quality JPEG pages inside a new pdf-lib PDF.
 */
export async function optimizePdfBlob(
  sourceBlob: Blob,
  onProgress?: (page: number, total: number) => void,
): Promise<Blob> {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    const workerMod = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;
  }

  const sourceBytes = new Uint8Array(await sourceBlob.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data: sourceBytes });
  let pdfDoc: Awaited<typeof loadingTask.promise> | null = null;

  try {
    pdfDoc = await loadingTask.promise;
    const outPdf = await PDFDocument.create();
    const totalPages = pdfDoc.numPages;

    for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
      onProgress?.(pageNum, totalPages);
      const page = await pdfDoc.getPage(pageNum);
      try {
        const baseViewport = page.getViewport({ scale: 1 });
        const renderViewport = page.getViewport({ scale: OPTIMIZER_PDF_RENDER_SCALE });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(renderViewport.width));
        canvas.height = Math.max(1, Math.round(renderViewport.height));
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Your browser can't render PDF pages.");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvas, canvasContext: ctx, viewport: renderViewport }).promise;

        const jpegBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", OPTIMIZER_PDF_JPEG_QUALITY),
        );
        if (!jpegBlob) throw new Error(`Could not compress page ${pageNum}.`);

        const embedded = await outPdf.embedJpg(new Uint8Array(await jpegBlob.arrayBuffer()));
        const outPage = outPdf.addPage([baseViewport.width, baseViewport.height]);
        outPage.drawImage(embedded, {
          x: 0,
          y: 0,
          width: baseViewport.width,
          height: baseViewport.height,
        });
      } finally {
        page.cleanup();
      }
    }

    const outBytes = await outPdf.save();
    return new Blob([new Uint8Array(outBytes)], { type: "application/pdf" });
  } finally {
    if (pdfDoc) await pdfDoc.cleanup();
    await loadingTask.destroy();
  }
}
