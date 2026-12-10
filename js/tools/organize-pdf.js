import { setupTool, renderThumbnails, readBytes, optionsBox, baseName } from '../core/ui.js';
import { reorderPages } from '../ops/pages.js';

optionsBox().innerHTML = '<p class="hint">Drag the pages, or use the arrows, to put them in the order you want.</p>';
let file; let bytes; let thumbs;
const tool = setupTool({
  accept: '.pdf,application/pdf',
  onFiles: async ([f]) => {
    file = f; bytes = await readBytes(f);
    thumbs = await renderThumbnails(document.querySelector('#files'), bytes, { sortable: true });
    tool.enable();
  },
  run: async () => ({ name: `${baseName(file)}-organized.pdf`, bytes: await reorderPages(bytes, thumbs.order()) }),
});
