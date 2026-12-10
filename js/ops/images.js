// JPG/PNG images to PDF. Phone photos are turned upright using their EXIF orientation.
import { PDFDocument, savePdf, PdfError, degrees } from './pdf.js';

const PAGE_SIZES = { A4: [595.28, 841.89], Letter: [612, 792] };

/** Returns the EXIF orientation (1–8) of a JPEG, or 1 when there is none. */
export function readExifOrientation(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return 1;
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset);
    const length = view.getUint16(offset + 2);
    if (marker === 0xffe1 && view.getUint32(offset + 4) === 0x45786966) { // "Exif"
      const tiff = offset + 10;
      const little = view.getUint16(tiff) === 0x4949;
      const ifd = tiff + view.getUint32(tiff + 4, little);
      const entries = view.getUint16(ifd, little);
      for (let i = 0; i < entries; i++) {
        const entry = ifd + 2 + i * 12;
        if (view.getUint16(entry, little) === 0x0112) {
          const value = view.getUint16(entry + 8, little);
          return value >= 1 && value <= 8 ? value : 1;
        }
      }
      return 1;
    }
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) break;
    offset += 2 + length;
  }
  return 1;
}

export async function imagesToPdf(images, { pageSize = 'fit', orientation = 'auto', margin = 0 } = {}) {
  if (!images.length) throw new PdfError('BAD_RANGE', 'Add at least one image.');
  const doc = await PDFDocument.create();
  for (const { bytes, type } of images) {
    let img;
    let turn = 1;
    if (type === 'jpg') {
      img = await doc.embedJpg(bytes);
      turn = readExifOrientation(bytes);
    } else if (type === 'png') {
      img = await doc.embedPng(bytes);
    } else {
      throw new PdfError('UNSUPPORTED', 'This image format is not supported. Use JPG or PNG.');
    }
    // Only orientations 1, 3, 6 and 8 (plain rotations) are acted on.
    if (![1, 3, 6, 8].includes(turn)) turn = 1;
    const sideways = turn === 6 || turn === 8;
    const dw = sideways ? img.height : img.width;
    const dh = sideways ? img.width : img.height;

    let pw;
    let ph;
    if (pageSize === 'fit') {
      pw = dw + 2 * margin;
      ph = dh + 2 * margin;
    } else {
      const [a, b] = PAGE_SIZES[pageSize] ?? PAGE_SIZES.A4;
      const landscape = orientation === 'landscape' || (orientation === 'auto' && dw > dh);
      [pw, ph] = landscape ? [b, a] : [a, b];
    }
    const s = Math.min((pw - 2 * margin) / dw, (ph - 2 * margin) / dh, pageSize === 'fit' ? 1 : Infinity);
    const rw = dw * s;
    const rh = dh * s;
    const rx = (pw - rw) / 2;
    const ry = (ph - rh) / 2;

    const page = doc.addPage([pw, ph]);
    // pdf-lib rotates an image about its bottom-left corner (anticlockwise for positive angles).
    if (turn === 6) page.drawImage(img, { x: rx, y: ry + rh, width: rh, height: rw, rotate: degrees(-90) });
    else if (turn === 8) page.drawImage(img, { x: rx + rw, y: ry, width: rh, height: rw, rotate: degrees(90) });
    else if (turn === 3) page.drawImage(img, { x: rx + rw, y: ry + rh, width: rw, height: rh, rotate: degrees(180) });
    else page.drawImage(img, { x: rx, y: ry, width: rw, height: rh });
  }
  return savePdf(doc);
}
