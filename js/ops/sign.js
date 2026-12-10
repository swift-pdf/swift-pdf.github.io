// Places a signature image on pages. Placements use fractions of the visual page,
// measured from its top-left, exactly as in the browser preview.
import { loadPdf, savePdf, PdfError } from './pdf.js';
import { visualFrame, drawVisualImage } from './stamp.js';

/** @param {{page:number, x:number, y:number, width:number}[]} placements  x, y = top-left corner */
export async function signPdf(bytes, png, placements) {
  const doc = await loadPdf(bytes);
  const pages = doc.getPages();
  const img = await doc.embedPng(png);
  for (const { page: n, x, y, width } of placements) {
    if (!Number.isInteger(n) || n < 1 || n > pages.length) {
      throw new PdfError('BAD_RANGE', `Page ${n} doesn't exist in this file.`);
    }
    const page = pages[n - 1];
    const frame = visualFrame(page);
    const w = width * frame.width;
    const h = w * (img.height / img.width);
    drawVisualImage(page, frame, img, x * frame.width, y * frame.height, w, h);
  }
  return savePdf(doc);
}
