import { setupTool, renderThumbnails, readBytes, optionsBox, baseName } from '../core/ui.js';
import { parseRanges, removePages } from '../ops/pages.js';
import { PdfError } from '../ops/pdf.js';

optionsBox().innerHTML = `
  <p class="hint">Tap the pages to remove, or type them below.</p>
  <label class="field">Pages to remove
    <input id="ranges" type="text" inputmode="numeric" placeholder="2, 5-7">
  </label>`;

let file; let bytes; let thumbs;
const tool = setupTool({
  accept: '.pdf,application/pdf',
  onFiles: async ([f]) => {
    file = f; bytes = await readBytes(f);
    thumbs = await renderThumbnails(document.querySelector('#files'), bytes, { selectable: true });
    tool.enable();
  },
  run: async () => {
    const typed = document.querySelector('#ranges').value.trim();
    const pages = typed ? [...new Set(parseRanges(typed, thumbs.count).flat())] : thumbs.selected();
    if (!pages.length) throw new PdfError('BAD_RANGE', 'Choose at least one page.');
    return { name: `${baseName(file)}-edited.pdf`, bytes: await removePages(bytes, pages) };
  },
});
