import { setupTool, renderThumbnails, readBytes, optionsBox, baseName } from '../core/ui.js';
import { cropPages } from '../ops/stamp.js';
import { parseRanges } from '../ops/pages.js';

optionsBox().innerHTML = `
  <p class="hint">How much to trim from each edge, in millimetres.</p>
  <div class="grid-4">
    <label class="field">Top <input id="top" type="number" min="0" value="10"></label>
    <label class="field">Bottom <input id="bottom" type="number" min="0" value="10"></label>
    <label class="field">Left <input id="left" type="number" min="0" value="10"></label>
    <label class="field">Right <input id="right" type="number" min="0" value="10"></label>
  </div>
  <label class="field">Pages (leave empty for all) <input id="ranges" type="text" placeholder="1-3"></label>`;
let file; let bytes; let thumbs;
const num = (id) => Math.max(0, Number(document.querySelector(id).value) || 0);
const tool = setupTool({
  accept: '.pdf,application/pdf',
  onFiles: async ([f]) => {
    file = f; bytes = await readBytes(f);
    thumbs = await renderThumbnails(document.querySelector('#files'), bytes);
    tool.enable();
  },
  run: async () => {
    const typed = document.querySelector('#ranges').value.trim();
    const pages = typed ? [...new Set(parseRanges(typed, thumbs.count).flat())] : undefined;
    const out = await cropPages(bytes, { top: num('#top'), bottom: num('#bottom'), left: num('#left'), right: num('#right') }, pages);
    return { name: `${baseName(file)}-cropped.pdf`, bytes: out };
  },
});
