import { setupTool, renderThumbnails, readBytes, optionsBox, baseName } from '../core/ui.js';
import { addPageNumbers } from '../ops/stamp.js';

optionsBox().innerHTML = `
  <label class="field">Position
    <select id="position"><option value="bottom-center">Bottom centre</option><option value="bottom-right">Bottom right</option><option value="top-right">Top right</option></select>
  </label>
  <label class="field">Style
    <select id="format"><option value="{n}">1, 2, 3</option><option value="{n} / {total}">1 / 10</option><option value="Page {n}">Page 1</option><option value="Page {n} of {total}">Page 1 of 10</option></select>
  </label>
  <label class="field">First number
    <input id="start" type="number" min="0" value="1">
  </label>
  <label class="field">Text size
    <input id="size" type="number" min="6" max="48" value="11">
  </label>`;
let file; let bytes;
const tool = setupTool({
  accept: '.pdf,application/pdf',
  onFiles: async ([f]) => {
    file = f; bytes = await readBytes(f);
    await renderThumbnails(document.querySelector('#files'), bytes);
    tool.enable();
  },
  run: async () => ({
    name: `${baseName(file)}-numbered.pdf`,
    bytes: await addPageNumbers(bytes, {
      position: document.querySelector('#position').value,
      format: document.querySelector('#format').value,
      start: Number(document.querySelector('#start').value) || 0,
      fontSize: Number(document.querySelector('#size').value) || 11,
    }),
  }),
});
