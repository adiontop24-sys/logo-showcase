import { describe, expect, it } from "vitest";

import { scanPixels } from "@/lib/documentScan";
import { isImageFile, jpegInfo, jpegToPdf } from "@/lib/imagePdf";

/** A gray "photo" whose paper darkens left→right (a shadow), with a dark ink stroke in the middle. */
function shadedPage(w: number, h: number) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const paper = 210 - (x / w) * 90; // 210 → 120: uneven lighting
      const ink = y >= h / 2 - 2 && y <= h / 2 + 2 && x > 20 && x < w - 20;
      const v = ink ? paper * 0.3 : paper;
      const p = (y * w + x) * 4;
      rgba[p] = v;
      rgba[p + 1] = v;
      rgba[p + 2] = v;
      rgba[p + 3] = 255;
    }
  }
  return rgba;
}

describe("document scan filter", () => {
  it("turns shaded paper pure white and keeps ink black", () => {
    const w = 200;
    const h = 120;
    const out = scanPixels(shadedPage(w, h), w, h);
    const px = (x: number, y: number) => out[(y * w + x) * 4]!;
    // Paper in both the bright and the shadowed side becomes #FFFFFF.
    expect(px(30, 15)).toBe(255);
    expect(px(170, 15)).toBe(255);
    expect(px(170, 105)).toBe(255);
    // Ink becomes black on both sides.
    expect(px(40, h / 2)).toBe(0);
    expect(px(160, h / 2)).toBe(0);
  });
});

describe("photo to PDF", () => {
  it("only treats images as photos", () => {
    expect(isImageFile(new File([""], "a.jpg", { type: "image/jpeg" }))).toBe(true);
    expect(isImageFile(new File([""], "paste.png", { type: "image/png" }))).toBe(true);
    expect(isImageFile(new File([""], "notes.pdf", { type: "application/pdf" }))).toBe(false);
    expect(isImageFile(new File([""], "notes.docx", { type: "" }))).toBe(false);
  });

  it("wraps JPEG bytes in a one-page PDF", () => {
    // SOI, SOF0 (8-bit, 300x400, 3 components), EOI.
    const jpeg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x90, 0x01, 0x2c, 0x03, 0x01, 0x22, 0x00,
      0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff, 0xd9,
    ]);
    expect(jpegInfo(jpeg)).toEqual({ width: 300, height: 400, components: 3 });
    const text = new TextDecoder("latin1").decode(jpegToPdf(jpeg));
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("/Count 1");
    expect(text).toContain("/Width 300 /Height 400");
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    const xref = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(xref, xref + 4)).toBe("xref");
  });
});
