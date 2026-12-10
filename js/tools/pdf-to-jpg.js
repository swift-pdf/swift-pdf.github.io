import { setupTool, renderThumbnails, readBytes, optionsBox, baseName } from '../core/ui.js';

optionsBox().innerHTML = `
  <label class="field">Image quality
    <select id="dpi"><option value="72">Screen (72 dpi)</option><option value="150" selected>Standard (150 dpi)</option><option value="300">High (300 dpi)</option></select>
  </label>
  <p class="hint">Each page becomes one JPG. Several pages download as a ZIP file.</p>`;
let file; let bytes; let thumbs;
const tool = setupTool({
  accept: '.pdf,application/pdf',
  busyLabel: 'Converting…',
  onFiles: async ([f]) => {
    file = f; bytes = await readBytes(f);
    thumbs = await renderThumbnails(document.querySelector('#files'), bytes);
    tool.enable();
  },
  run: async () => {
    const scale = Number(document.querySelector('#dpi').value) / 72;
    const stem = baseName(file);
    const files = [];
    for (let n = 1; n <= thumbs.count; n++) {
      const page = await thumbs.pdf.getPage(n);
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
      files.push({ name: `${stem}-page-${n}.jpg`, bytes: new Uint8Array(await blob.arrayBuffer()) });
      canvas.width = 0; // free memory
    }
    return { files, zipName: `${stem}-jpg.zip` };
  },
});
