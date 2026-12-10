import { setupTool, renderThumbnails, readBytes, optionsBox, baseName } from '../core/ui.js';
import { signPdf } from '../ops/sign.js';
import { toPng } from './image-utils.js';
import { PdfError } from '../ops/pdf.js';

optionsBox().innerHTML = `
  <fieldset><legend>Your signature</legend>
    <label><input type="radio" name="how" value="draw" checked> Draw</label>
    <label><input type="radio" name="how" value="type"> Type</label>
    <label><input type="radio" name="how" value="upload"> Upload</label>
  </fieldset>
  <div id="draw-box">
    <canvas id="pad" width="600" height="200" aria-label="Draw your signature here"></canvas>
    <button type="button" class="btn-secondary" id="clear-pad">Clear</button>
  </div>
  <label class="field" id="type-box" hidden>Your name <input id="typed" type="text" maxlength="40" placeholder="Your name"></label>
  <label class="field" id="upload-box" hidden>Signature image <input id="sig-file" type="file" accept="image/png,image/jpeg,image/webp"></label>
  <label class="field">Page <select id="page"></select></label>
  <label class="field">Size <input id="sig-width" type="range" min="0.1" max="0.6" step="0.02" value="0.3"></label>
  <label class="field"><span><input id="all-pages" type="checkbox"> Put it on every page</span></label>
  <p class="hint">Tap the page preview to place the signature.</p>
  <div id="place-wrap"><canvas id="preview" aria-label="Page preview: tap to place the signature"></canvas><img id="sig-ghost" alt="" hidden></div>`;

const $ = (s) => document.querySelector(s);
const how = () => document.querySelector('input[name=how]:checked').value;
document.querySelectorAll('input[name=how]').forEach((r) => r.addEventListener('change', () => {
  $('#draw-box').hidden = how() !== 'draw';
  $('#type-box').hidden = how() !== 'type';
  $('#upload-box').hidden = how() !== 'upload';
  refreshGhost();
}));

// Drawing pad
const pad = $('#pad');
const pctx = pad.getContext('2d');
pctx.lineWidth = 3; pctx.lineCap = 'round'; pctx.strokeStyle = '#0f172a';
let drawing = false; let drawn = false;
const point = (e) => {
  const r = pad.getBoundingClientRect();
  return [(e.clientX - r.left) * (pad.width / r.width), (e.clientY - r.top) * (pad.height / r.height)];
};
pad.addEventListener('pointerdown', (e) => { drawing = true; pad.setPointerCapture(e.pointerId); pctx.beginPath(); pctx.moveTo(...point(e)); });
pad.addEventListener('pointermove', (e) => { if (!drawing) return; pctx.lineTo(...point(e)); pctx.stroke(); drawn = true; });
pad.addEventListener('pointerup', () => { drawing = false; refreshGhost(); });
$('#clear-pad').addEventListener('click', () => { pctx.clearRect(0, 0, pad.width, pad.height); drawn = false; refreshGhost(); });
$('#typed').addEventListener('input', () => refreshGhost());
$('#sig-file').addEventListener('change', () => refreshGhost());
$('#sig-width').addEventListener('input', () => placeGhost());

function trimmedCanvasPng(src) {
  const { width, height } = src;
  const data = src.getContext('2d').getImageData(0, 0, width, height).data;
  let x0 = width; let y0 = height; let x1 = -1; let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 0) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    }
  }
  if (x1 < 0) return null;
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 8; out.height = y1 - y0 + 8;
  out.getContext('2d').drawImage(src, x0 - 4, y0 - 4, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

async function signaturePng() {
  if (how() === 'draw') {
    const c = drawn && trimmedCanvasPng(pad);
    if (!c) throw new PdfError('BAD_RANGE', 'Draw your signature first.');
    return canvasBytes(c);
  }
  if (how() === 'type') {
    const text = $('#typed').value.trim();
    if (!text) throw new PdfError('BAD_RANGE', 'Type your name first.');
    const c = document.createElement('canvas');
    c.width = 900; c.height = 220;
    const ctx = c.getContext('2d');
    ctx.font = 'italic 110px "Segoe Script", "Brush Script MT", "Snell Roundhand", cursive';
    ctx.fillStyle = '#0f172a';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 10, 110, 880);
    return canvasBytes(trimmedCanvasPng(c));
  }
  const f = $('#sig-file').files[0];
  if (!f) throw new PdfError('BAD_RANGE', 'Choose your signature image.');
  return toPng(f);
}

async function canvasBytes(c) {
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

// Placement preview
let file; let bytes; let thumbs;
let place = { x: 0.55, y: 0.8 };
const preview = $('#preview');
const ghost = $('#sig-ghost');

async function refreshGhost() {
  try {
    const png = await signaturePng();
    ghost.src = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
    ghost.hidden = false;
    placeGhost();
  } catch {
    ghost.hidden = true;
  }
}

function placeGhost() {
  ghost.style.left = `${place.x * 100}%`;
  ghost.style.top = `${place.y * 100}%`;
  ghost.style.width = `${Number($('#sig-width').value) * 100}%`;
}

async function drawPreview() {
  const page = await thumbs.pdf.getPage(Number($('#page').value));
  const vp0 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: Math.min(1.5, 700 / vp0.width) });
  preview.width = vp.width; preview.height = vp.height;
  await page.render({ canvasContext: preview.getContext('2d'), viewport: vp, canvas: preview }).promise;
}

preview.addEventListener('click', (e) => {
  const r = preview.getBoundingClientRect();
  place = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  placeGhost();
});
$('#page').addEventListener('change', drawPreview);

const tool = setupTool({
  accept: '.pdf,application/pdf',
  onFiles: async ([f]) => {
    file = f; bytes = await readBytes(f);
    thumbs = await renderThumbnails(document.querySelector('#files'), bytes);
    $('#page').replaceChildren(...Array.from({ length: thumbs.count }, (_, i) => new Option(`Page ${i + 1}`, i + 1)));
    await drawPreview();
    placeGhost();
    tool.enable();
  },
  run: async () => {
    const png = await signaturePng();
    const width = Number($('#sig-width').value);
    const pages = $('#all-pages').checked ? Array.from({ length: thumbs.count }, (_, i) => i + 1) : [Number($('#page').value)];
    const out = await signPdf(bytes, png, pages.map((page) => ({ page, x: place.x, y: place.y, width })));
    return { name: `${baseName(file)}-signed.pdf`, bytes: out };
  },
});
