// Client-side "document scanner": turns a photo of a page into a clean,
// high-contrast black-on-white image using only an HTML5 canvas.

import { canvasToJpegFile, drawToCanvas, isImageFile, loadImage } from "./imagePdf";

/** Longest side, in pixels, of a scanned page (about A4 at 300 dpi). */
const SCAN_MAX_SIDE = 2480;
/** Ratio to the local paper brightness at or above which a pixel becomes pure white. */
const WHITE_POINT = 0.88;
/** Strength of the unsharp-mask pass that keeps small text crisp. */
const SHARPEN = 0.8;

/** Separable box blur with clamped edges (radius `r`). */
function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let d = -r; d <= r; d++) sum += src[row + Math.min(w - 1, Math.max(0, d))]!;
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum * k;
      sum += src[row + Math.min(w - 1, x + r + 1)]! - src[row + Math.max(0, x - r)]!;
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let d = -r; d <= r; d++) sum += tmp[Math.min(h - 1, Math.max(0, d)) * w + x]!;
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum * k;
      sum += tmp[Math.min(h - 1, y + r + 1) * w + x]! - tmp[Math.max(0, y - r) * w + x]!;
    }
  }
  return out;
}

/**
 * Estimates the paper brightness around every pixel: the brightest value per
 * block (ink is dark, so it drops out), widened over neighbouring blocks to
 * skip bold headings, smoothed, then stretched back to full size.
 */
function estimateBackground(gray: Float32Array, w: number, h: number): Float32Array {
  const block = Math.max(8, Math.round(Math.max(w, h) / 96));
  const bw = Math.ceil(w / block);
  const bh = Math.ceil(h / block);
  const peak = new Float32Array(bw * bh);
  for (let y = 0; y < h; y++) {
    const by = ((y / block) | 0) * bw;
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const i = by + ((x / block) | 0);
      const v = gray[row + x]!;
      if (v > peak[i]!) peak[i] = v;
    }
  }
  const widened = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      let m = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = Math.min(bh - 1, Math.max(0, y + dy));
        for (let dx = -1; dx <= 1; dx++) {
          const v = peak[yy * bw + Math.min(bw - 1, Math.max(0, x + dx))]!;
          if (v > m) m = v;
        }
      }
      widened[y * bw + x] = m;
    }
  }
  const smooth = boxBlur(boxBlur(widened, bw, bh, 2), bw, bh, 2);

  // Bilinear upsample back to the image size.
  const out = new Float32Array(w * h);
  const x0 = new Int32Array(w);
  const x1 = new Int32Array(w);
  const fx = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const s = Math.min(bw - 1, Math.max(0, (x + 0.5) / block - 0.5));
    x0[x] = s | 0;
    x1[x] = Math.min(bw - 1, x0[x]! + 1);
    fx[x] = s - x0[x]!;
  }
  for (let y = 0; y < h; y++) {
    const s = Math.min(bh - 1, Math.max(0, (y + 0.5) / block - 0.5));
    const r0 = (s | 0) * bw;
    const r1 = Math.min(bh - 1, (s | 0) + 1) * bw;
    const fy = s - (s | 0);
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const left = x0[x]!;
      const right = x1[x]!;
      const f = fx[x]!;
      const a0 = smooth[r0 + left]!;
      const b0 = smooth[r1 + left]!;
      const a = a0 + (smooth[r0 + right]! - a0) * f;
      const b = b0 + (smooth[r1 + right]! - b0) * f;
      out[row + x] = a + (b - a) * fy;
    }
  }
  return out;
}

/** Picks the black point from the ink itself, so faint pencil turns as dark as printed text. */
function blackPoint(ratio: Float32Array): number {
  const bins = new Uint32Array(256);
  let ink = 0;
  for (let i = 0; i < ratio.length; i++) {
    const v = ratio[i]!;
    if (v < 0.75) {
      const bin = Math.max(0, Math.min(255, (v * 255) | 0));
      bins[bin] = bins[bin]! + 1;
      ink++;
    }
  }
  if (ink < ratio.length * 0.001) return 0.5;
  let seen = 0;
  for (let b = 0; b < 256; b++) {
    seen += bins[b]!;
    if (seen >= ink / 2) return Math.min(0.66, Math.max(0.4, b / 255 + 0.1));
  }
  return 0.5;
}

/**
 * The scan filter on raw RGBA pixels (modified in place and returned):
 * grayscale → divide by the local paper brightness (removes shadows and
 * creases) → unsharp mask → levels + S-curve, so paper is #FFFFFF and ink #000000.
 */
export function scanPixels(rgba: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const n = w * h;
  const ratio = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    ratio[i] = 0.299 * rgba[p]! + 0.587 * rgba[p + 1]! + 0.114 * rgba[p + 2]!;
  }
  const bg = estimateBackground(ratio, w, h);
  for (let i = 0; i < n; i++) ratio[i] = Math.min(1.25, ratio[i]! / Math.max(8, bg[i]!));

  const lo = blackPoint(ratio);
  const span = WHITE_POINT - lo;
  const soft = boxBlur(ratio, w, h, 1);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const sharp = ratio[i]! + SHARPEN * (ratio[i]! - soft[i]!);
    let t = (sharp - lo) / span;
    t = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
    const v = Math.round(t * 255);
    rgba[p] = v;
    rgba[p + 1] = v;
    rgba[p + 2] = v;
    rgba[p + 3] = 255;
  }
  return rgba;
}

/** Lets the browser paint a "Scanning…" state before the heavy pixel work starts. */
const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 16));

/**
 * Returns a scanned copy of a photo as a compressed JPEG `File` with the same
 * file name. Non-image files (PDFs etc.) are returned untouched.
 */
export async function scanDocumentImage(file: File): Promise<File> {
  if (!isImageFile(file)) return file;
  const img = await loadImage(file);
  await nextFrame();
  const canvas = drawToCanvas(img, SCAN_MAX_SIDE);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Your browser could not process that photo.");
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  scanPixels(data.data, canvas.width, canvas.height);
  ctx.putImageData(data, 0, 0);
  return canvasToJpegFile(canvas, file.name, 0.85);
}
