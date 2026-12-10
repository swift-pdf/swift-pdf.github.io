import { setupTool, renderThumbnails, readBytes, optionsBox, baseName } from '../core/ui.js';
import { rotatePages } from '../ops/pages.js';

optionsBox().innerHTML = `
  <label class="field">Turn pages
    <select id="angle"><option value="90">90° clockwise</option><option value="180">180°</option><option value="270">90° anticlockwise</option></select>
  </label>
  <p class="hint">Tap pages to rotate only those. With none selected, every page is rotated.</p>`;
let file; let bytes; let thumbs;
const tool = setupTool({
  accept: '.pdf,application/pdf',
  onFiles: async ([f]) => {
    file = f; bytes = await readBytes(f);
    thumbs = await renderThumbnails(document.querySelector('#files'), bytes, { selectable: true });
    tool.enable();
  },
  run: async () => {
    const pages = thumbs.selected();
    const angle = Number(document.querySelector('#angle').value);
    return { name: `${baseName(file)}-rotated.pdf`, bytes: await rotatePages(bytes, angle, pages.length ? pages : undefined) };
  },
});
