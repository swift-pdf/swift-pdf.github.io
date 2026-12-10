// Browser-only image helpers: turn any image the browser can open into PNG bytes.
import { PdfError } from '../ops/pdf.js';
import { readBytes } from '../core/ui.js';

export function imageKind(file) {
  const name = file.name.toLowerCase();
  if (file.type === 'image/jpeg' || /\.jpe?g$/.test(name)) return 'jpg';
  if (file.type === 'image/png' || name.endsWith('.png')) return 'png';
  if (/heic|heif/.test(file.type) || /\.(heic|heif)$/.test(name)) return 'heic';
  if (file.type.startsWith('image/') || /\.(webp|gif|bmp|avif)$/.test(name)) return 'other';
  return 'unknown';
}

export async function toPng(file) {
  const kind = imageKind(file);
  if (kind === 'png') return readBytes(file);
  if (kind === 'heic' || kind === 'unknown') {
    throw new PdfError('UNSUPPORTED', `"${file.name}" is not a supported image. Use JPG, PNG or WebP.`);
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new PdfError('UNSUPPORTED', `"${file.name}" couldn't be opened as an image.`);
  }
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

/** JPG stays JPG (keeps its EXIF orientation); everything else becomes PNG. */
export async function toEmbeddable(file) {
  const kind = imageKind(file);
  if (kind === 'jpg') return { bytes: await readBytes(file), type: 'jpg' };
  return { bytes: await toPng(file), type: 'png' };
}
