import { setupTool, renderFileList, optionsBox } from '../core/ui.js';
import { imagesToPdf } from '../ops/images.js';
import { toEmbeddable } from './image-utils.js';

optionsBox().innerHTML = `
  <label class="field">Page size
    <select id="size"><option value="A4">A4</option><option value="Letter">US Letter</option><option value="fit">Same as image</option></select>
  </label>
  <label class="field">Orientation
    <select id="orientation"><option value="auto">Automatic</option><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select>
  </label>
  <label class="field">Margin
    <select id="margin"><option value="0">None</option><option value="20" selected>Small</option><option value="40">Large</option></select>
  </label>`;
let list;
const tool = setupTool({
  accept: 'image/*,.heic,.heif',
  multiple: true,
  onFiles: (files) => {
    if (list) list.add(files);
    else list = renderFileList(document.querySelector('#files'), files, (items) => tool.enable(items.length > 0));
    tool.enable(list.get().length > 0);
  },
  run: async () => {
    const images = [];
    for (const f of list.get()) images.push(await toEmbeddable(f));
    const bytes = await imagesToPdf(images, {
      pageSize: document.querySelector('#size').value,
      orientation: document.querySelector('#orientation').value,
      margin: Number(document.querySelector('#margin').value),
    });
    return { name: 'images.pdf', bytes };
  },
});
