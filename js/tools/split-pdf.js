import { setupTool, renderThumbnails, readBytes, optionsBox, baseName } from '../core/ui.js';
import { parseRanges, splitPdf, splitEvery } from '../ops/pages.js';

optionsBox().innerHTML = `
  <fieldset><legend>How to split</legend>
    <label><input type="radio" name="mode" value="ranges" checked> By page ranges</label>
    <label><input type="radio" name="mode" value="every"> Every few pages</label>
  </fieldset>
  <label class="field" id="ranges-field">Page ranges (each becomes a file)
    <input id="ranges" type="text" inputmode="numeric" placeholder="1-3, 4-6, 7">
  </label>
  <label class="field" id="every-field" hidden>Pages per file
    <input id="every" type="number" min="1" value="1">
  </label>`;
const mode = () => document.querySelector('input[name=mode]:checked').value;
document.querySelectorAll('input[name=mode]').forEach((r) => r.addEventListener('change', () => {
  document.querySelector('#ranges-field').hidden = mode() !== 'ranges';
  document.querySelector('#every-field').hidden = mode() !== 'every';
}));

let file; let bytes; let thumbs;
const tool = setupTool({
  accept: '.pdf,application/pdf',
  onFiles: async ([f]) => {
    file = f; bytes = await readBytes(f);
    thumbs = await renderThumbnails(document.querySelector('#files'), bytes);
    tool.enable();
  },
  run: async () => {
    const parts = mode() === 'every'
      ? await splitEvery(bytes, Number(document.querySelector('#every').value))
      : await splitPdf(bytes, parseRanges(document.querySelector('#ranges').value, thumbs.count));
    const stem = baseName(file);
    return { files: parts.map((p) => ({ name: `${stem}-${p.name}`, bytes: p.bytes })), zipName: `${stem}-split.zip` };
  },
});
