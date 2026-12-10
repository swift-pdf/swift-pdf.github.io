import { setupTool, renderThumbnails, readBytes, optionsBox, baseName, el } from '../core/ui.js';
import { addTextWatermark, addImageWatermark } from '../ops/stamp.js';
import { parseRanges } from '../ops/pages.js';
import { toPng } from './image-utils.js';
import { PdfError } from '../ops/pdf.js';

optionsBox().innerHTML = `
  <fieldset><legend>Watermark type</legend>
    <label><input type="radio" name="kind" value="text" checked> Text</label>
    <label><input type="radio" name="kind" value="image"> Image (logo)</label>
  </fieldset>
  <label class="field" id="text-field">Text <input id="wm-text" type="text" value="CONFIDENTIAL" maxlength="60"></label>
  <label class="field" id="image-field" hidden>Image (JPG or PNG) <input id="wm-image" type="file" accept="image/png,image/jpeg,image/webp"></label>
  <label class="field">Opacity <input id="opacity" type="range" min="0.05" max="1" step="0.05" value="0.25"></label>
  <label class="field"><span><input id="diagonal" type="checkbox" checked> Diagonal</span></label>
  <label class="field">Pages (leave empty for all) <input id="ranges" type="text" placeholder="1-3, 8"></label>`;
const kind = () => document.querySelector('input[name=kind]:checked').value;
document.querySelectorAll('input[name=kind]').forEach((r) => r.addEventListener('change', () => {
  document.querySelector('#text-field').hidden = kind() !== 'text';
  document.querySelector('#image-field').hidden = kind() !== 'image';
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
    const typed = document.querySelector('#ranges').value.trim();
    const pages = typed ? [...new Set(parseRanges(typed, thumbs.count).flat())] : undefined;
    const opacity = Number(document.querySelector('#opacity').value);
    let out;
    if (kind() === 'text') {
      out = await addTextWatermark(bytes, { text: document.querySelector('#wm-text').value, opacity, diagonal: document.querySelector('#diagonal').checked, pages });
    } else {
      const img = document.querySelector('#wm-image').files[0];
      if (!img) throw new PdfError('BAD_RANGE', 'Choose an image for the watermark.');
      out = await addImageWatermark(bytes, await toPng(img), { type: 'png', opacity, pages });
    }
    return { name: `${baseName(file)}-watermarked.pdf`, bytes: out };
  },
});
void el;
