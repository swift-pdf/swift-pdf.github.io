// Stamping: page numbers, watermarks and cropping.
// Positions are worked out in the page's *visual* frame (as the reader sees it,
// after rotation), then mapped back to PDF coordinates.
import { loadPdf, savePdf, PdfError, degrees, rgb, StandardFonts } from './pdf.js';

const MM = 72 / 25.4;

/** The page as the reader sees it: size after rotation, plus a mapper to PDF space. */
export function visualFrame(page) {
  const box = page.getCropBox();
  const rotation = ((page.getRotation().angle % 360) + 360) % 360;
  const sideways = rotation === 90 || rotation === 270;
  const width = sideways ? box.height : box.width;
  const height = sideways ? box.width : box.height;
  /** Visual point (u right, v down, from the top-left) → PDF point. */
  const toPdf = (u, v) => {
    switch (rotation) {
      case 90: return { x: box.x + v, y: box.y + u };
      case 180: return { x: box.x + box.width - u, y: box.y + v };
      case 270: return { x: box.x + box.width - v, y: box.y + box.height - u };
      default: return { x: box.x + u, y: box.y + box.height - v };
    }
  };
  return { box, rotation, width, height, toPdf };
}

function targetPages(doc, pages) {
  const all = doc.getPages();
  const list = pages ?? all.map((_, i) => i + 1);
  for (const p of list) {
    if (!Number.isInteger(p) || p < 1 || p > all.length) {
      throw new PdfError('BAD_RANGE', `Page ${p} doesn't exist in this file.`);
    }
  }
  return list.map((p) => all[p - 1]);
}

/** Draws text whose baseline starts at visual point (u, v), turned `angle` degrees anticlockwise as seen. */
function drawVisualText(page, frame, text, u, v, { font, size, color, opacity = 1, angle = 0 }) {
  const { x, y } = frame.toPdf(u, v);
  page.drawText(text, { x, y, size, font, color, opacity, rotate: degrees(frame.rotation + angle) });
}

export async function addPageNumbers(bytes, {
  position = 'bottom-center', start = 1, format = '{n}', fontSize = 11, margin = 24, pages,
} = {}) {
  const doc = await loadPdf(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const total = doc.getPageCount();
  const list = targetPages(doc, pages);
  const all = doc.getPages();
  for (const page of list) {
    const index = all.indexOf(page);
    const text = format.replace('{n}', String(start + index)).replace('{total}', String(start + total - 1));
    const frame = visualFrame(page);
    const tw = font.widthOfTextAtSize(text, fontSize);
    const u = position === 'bottom-center' ? (frame.width - tw) / 2 : frame.width - margin - tw;
    const v = position === 'top-right' ? margin + fontSize : frame.height - margin;
    drawVisualText(page, frame, text, u, v, { font, size: fontSize, color: rgb(0.1, 0.1, 0.1) });
  }
  return savePdf(doc);
}

export async function addTextWatermark(bytes, {
  text, opacity = 0.25, fontSize = 48, diagonal = true, pages,
} = {}) {
  if (!text || !String(text).trim()) throw new PdfError('BAD_RANGE', 'Type the watermark text.');
  const doc = await loadPdf(bytes);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const angle = diagonal ? 45 : 0;
  const rad = (angle * Math.PI) / 180;
  for (const page of targetPages(doc, pages)) {
    const frame = visualFrame(page);
    const tw = font.widthOfTextAtSize(text, fontSize);
    const capH = fontSize * 0.7;
    // Centre the text on the page: step back half its length along its direction
    // and half its height along its "up" direction (v grows downward).
    const along = [Math.cos(rad), -Math.sin(rad)];
    const up = [-Math.sin(rad), -Math.cos(rad)];
    const u = frame.width / 2 - along[0] * tw / 2 - up[0] * capH / 2;
    const v = frame.height / 2 - along[1] * tw / 2 - up[1] * capH / 2;
    drawVisualText(page, frame, text, u, v, { font, size: fontSize, color: rgb(0.4, 0.4, 0.4), opacity, angle });
  }
  return savePdf(doc);
}

export async function embedImage(doc, image, type) {
  if (type === 'png') return doc.embedPng(image);
  if (type === 'jpg') return doc.embedJpg(image);
  throw new PdfError('UNSUPPORTED', 'Use a JPG or PNG image.');
}

/** Draws an image whose top-left is at visual (u, v), with visual size w × h. */
export function drawVisualImage(page, frame, img, u, v, w, h, opacity = 1) {
  const { x, y } = frame.toPdf(u, v + h);
  page.drawImage(img, { x, y, width: w, height: h, opacity, rotate: degrees(frame.rotation) });
}

export async function addImageWatermark(bytes, image, { type, opacity = 0.25, scale = 0.5, pages } = {}) {
  const doc = await loadPdf(bytes);
  const img = await embedImage(doc, image, type);
  for (const page of targetPages(doc, pages)) {
    const frame = visualFrame(page);
    const w = frame.width * scale;
    const h = w * (img.height / img.width);
    drawVisualImage(page, frame, img, (frame.width - w) / 2, (frame.height - h) / 2, w, h, opacity);
  }
  return savePdf(doc);
}

export async function cropPages(bytes, { top = 0, right = 0, bottom = 0, left = 0 } = {}, pages) {
  const doc = await loadPdf(bytes);
  for (const page of targetPages(doc, pages)) {
    const frame = visualFrame(page);
    const u0 = left * MM;
    const v0 = top * MM;
    const u1 = frame.width - right * MM;
    const v1 = frame.height - bottom * MM;
    if (u1 - u0 < 1 || v1 - v0 < 1) {
      throw new PdfError('BAD_RANGE', 'That crop would leave nothing of the page.');
    }
    const a = frame.toPdf(u0, v0);
    const b = frame.toPdf(u1, v1);
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    page.setCropBox(x, y, Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  }
  return savePdf(doc);
}
