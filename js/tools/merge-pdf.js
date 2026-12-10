import { setupTool, renderFileList, readBytes } from '../core/ui.js';
import { mergePdfs } from '../ops/pages.js';

let list;
const tool = setupTool({
  accept: '.pdf,application/pdf',
  multiple: true,
  onFiles: (files) => {
    if (list) list.add(files);
    else list = renderFileList(document.querySelector('#files'), files, (items) => tool.enable(items.length >= 2));
    tool.enable(list.get().length >= 2);
  },
  run: async () => {
    const bytes = await Promise.all(list.get().map(readBytes));
    return { name: 'merged.pdf', bytes: await mergePdfs(bytes) };
  },
});
