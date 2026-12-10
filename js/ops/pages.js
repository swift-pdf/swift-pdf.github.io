// Page-level operations: merge, split, remove, extract, reorder, rotate.
import { PDFDocument, loadPdf, savePdf, PdfError, degrees } from './pdf.js';

export async function mergePdfs(files) {
  if (!files.length) throw new PdfError('BAD_RANGE', 'Add at least one PDF.');
  const out = await PDFDocument.create();
  for (const bytes of files) {
    const src = await loadPdf(bytes);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  return savePdf(out);
}

/** "1-3, 5" → [[1,2,3],[5]]. Pages are 1-based. */
export function parseRanges(text, pageCount) {
  const raw = String(text).replace(/\s+/g, '');
  if (!raw) throw new PdfError('BAD_RANGE', 'Enter the pages to use, for example 1-3, 5.');
  return raw.split(',').map((item) => {
    if (!item) throw new PdfError('BAD_RANGE', 'There is an empty item between two commas.');
    const m = item.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) throw new PdfError('BAD_RANGE', `"${item}" isn't a page or a range.`);
    const from = Number(m[1]);
    const to = m[2] === undefined ? from : Number(m[2]);
    if (from < 1 || to < 1) throw new PdfError('BAD_RANGE', `"${item}": pages start at 1.`);
    if (from > pageCount || to > pageCount) {
      throw new PdfError('BAD_RANGE', `"${item}": this file has only ${pageCount} pages.`);
    }
    if (to < from) throw new PdfError('BAD_RANGE', `"${item}": the first page must come before the last.`);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  });
}

function checkPages(pages, count) {
  for (const p of pages) {
    if (!Number.isInteger(p) || p < 1 || p > count) {
      throw new PdfError('BAD_RANGE', `Page ${p} doesn't exist in this file.`);
    }
  }
}

async function copyToNew(src, pages) {
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, pages.map((p) => p - 1));
  copied.forEach((p) => out.addPage(p));
  return savePdf(out);
}

export async function splitPdf(bytes, groups) {
  const src = await loadPdf(bytes);
  const parts = [];
  for (const [i, group] of groups.entries()) {
    checkPages(group, src.getPageCount());
    parts.push({ name: `part-${i + 1}.pdf`, bytes: await copyToNew(src, group) });
  }
  return parts;
}

export async function splitEvery(bytes, n) {
  if (!Number.isInteger(n) || n < 1) throw new PdfError('BAD_RANGE', 'Pages per file must be 1 or more.');
  const count = (await loadPdf(bytes)).getPageCount();
  const groups = [];
  for (let start = 1; start <= count; start += n) {
    groups.push(Array.from({ length: Math.min(n, count - start + 1) }, (_, i) => start + i));
  }
  return splitPdf(bytes, groups);
}

export async function extractPages(bytes, pages) {
  const src = await loadPdf(bytes);
  if (!pages.length) throw new PdfError('BAD_RANGE', 'Choose at least one page.');
  checkPages(pages, src.getPageCount());
  return copyToNew(src, pages);
}

export async function removePages(bytes, pages) {
  const src = await loadPdf(bytes);
  const count = src.getPageCount();
  checkPages(pages, count);
  const drop = new Set(pages);
  const keep = Array.from({ length: count }, (_, i) => i + 1).filter((p) => !drop.has(p));
  if (!keep.length) throw new PdfError('BAD_RANGE', "You can't remove every page.");
  return copyToNew(src, keep);
}

export async function reorderPages(bytes, order) {
  const src = await loadPdf(bytes);
  const count = src.getPageCount();
  const sorted = [...order].sort((a, b) => a - b);
  if (order.length !== count || sorted.some((p, i) => p !== i + 1)) {
    throw new PdfError('BAD_RANGE', 'The new order must use every page exactly once.');
  }
  return copyToNew(src, order);
}

export async function rotatePages(bytes, angle, pages) {
  if (![90, 180, 270].includes(angle)) throw new PdfError('BAD_RANGE', 'Rotate by 90, 180 or 270 degrees.');
  const doc = await loadPdf(bytes);
  const all = doc.getPages();
  const targets = pages ?? all.map((_, i) => i + 1);
  checkPages(targets, all.length);
  for (const p of targets) {
    const page = all[p - 1];
    page.setRotation(degrees((page.getRotation().angle + angle) % 360));
  }
  return savePdf(doc);
}
