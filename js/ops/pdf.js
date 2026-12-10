// Loading and saving PDFs, plus the error type every tool uses.
import { PDFDocument, EncryptedPDFError, degrees, rgb, StandardFonts } from '../../vendor/pdf-lib.esm.min.js';

export const MAX_BYTES = 100 * 1024 * 1024;

export class PdfError extends Error {
  /** @param {'ENCRYPTED'|'UNREADABLE'|'TOO_LARGE'|'BAD_RANGE'|'UNSUPPORTED'} code */
  constructor(code, message) {
    super(message || code);
    this.name = 'PdfError';
    this.code = code;
  }
}

export async function loadPdf(bytes) {
  if (bytes.byteLength > MAX_BYTES) {
    throw new PdfError('TOO_LARGE', 'This file is larger than 100 MB.');
  }
  try {
    return await PDFDocument.load(bytes);
  } catch (err) {
    if (err instanceof EncryptedPDFError || /encrypt/i.test(err?.message || '')) {
      throw new PdfError('ENCRYPTED', 'This PDF is password-protected.');
    }
    throw new PdfError('UNREADABLE', "This file couldn't be read as a PDF.");
  }
}

export async function savePdf(doc) {
  return doc.save();
}

export { PDFDocument, degrees, rgb, StandardFonts };
