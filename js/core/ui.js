// Shared browser UI: dropzone, file list, page thumbnails, download, errors.
// Nothing here uploads files: everything stays in the visitor's browser.
import { MAX_BYTES, PdfError } from '../ops/pdf.js';
import { makeZip } from './zip.js';

let pdfjsPromise;
export function getPdfjs() {
  pdfjsPromise ??= import('../../vendor/pdfjs/pdf.min.mjs').then((lib) => {
    lib.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
    return lib;
  });
  return pdfjsPromise;
}

const $ = (sel, root = document) => root.querySelector(sel);

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  for (const c of children.flat()) node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return node;
}

const MESSAGES = {
  ENCRYPTED: 'This PDF is password-protected. Remove the password first, then try again.',
  UNREADABLE: "This file couldn't be read as a PDF. It may be damaged.",
  TOO_LARGE: 'This file is larger than 100 MB, the most this browser tool can handle.',
  UNSUPPORTED: 'This file format is not supported here.',
};

export function showError(err) {
  const box = $('#error');
  const msg = err instanceof PdfError
    ? (err.code === 'BAD_RANGE' || err.code === 'UNSUPPORTED' ? err.message : MESSAGES[err.code])
    : 'Something went wrong while processing this file. Please try again.';
  if (!(err instanceof PdfError)) console.warn(err);
  box.textContent = msg;
  box.hidden = false;
}

export function clearError() {
  const box = $('#error');
  box.textContent = '';
  box.hidden = true;
}

export function setBusy(busy, label = 'Working…') {
  const btn = $('#run');
  if (!btn.dataset.label) btn.dataset.label = btn.textContent;
  btn.disabled = busy;
  btn.textContent = busy ? label : btn.dataset.label;
  document.body.classList.toggle('busy', busy);
}

export function mountDropzone(zone, { accept, multiple, onFiles }) {
  const input = el('input', { type: 'file', accept, multiple, class: 'visually-hidden', id: 'file-input' });
  zone.append(input);
  const take = (list) => {
    clearError();
    const files = [...list];
    const big = files.find((f) => f.size > MAX_BYTES);
    if (big) {
      showError(new PdfError('TOO_LARGE'));
      return;
    }
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  };
  zone.addEventListener('click', (e) => { if (e.target !== input) input.click(); });
  zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  input.addEventListener('change', () => { take(input.files); input.value = ''; });
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('over'); take(e.dataTransfer.files); });
  return input;
}

export async function readBytes(file) {
  return new Uint8Array(await file.arrayBuffer());
}

/** A list of files with move up / move down / remove buttons. Returns a getter for the current order. */
export function renderFileList(container, files, onChange = () => {}) {
  let items = [...files];
  const draw = () => {
    container.replaceChildren(el('ol', { class: 'file-list' }, items.map((f, i) => el('li', {},
      el('span', { class: 'file-name' }, f.name),
      el('span', { class: 'file-size' }, `${(f.size / 1024 / 1024).toFixed(1)} MB`),
      el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move ${f.name} up`, disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
      el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move ${f.name} down`, disabled: i === items.length - 1, onclick: () => move(i, 1) }, '↓'),
      el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${f.name}`, onclick: () => { items.splice(i, 1); draw(); onChange(items); } }, '✕'),
    ))));
  };
  const move = (i, d) => {
    [items[i], items[i + d]] = [items[i + d], items[i]];
    draw();
    onChange(items);
  };
  draw();
  return {
    get: () => items,
    add: (more) => { items = items.concat(more); draw(); onChange(items); },
  };
}

/**
 * Page thumbnails, drawn lazily as they scroll into view.
 * selectable: click to toggle a page. sortable: move pages with arrow buttons or drag.
 * Returns { count, selected(): number[], order(): number[] } with 1-based page numbers.
 */
export async function renderThumbnails(container, bytes, { selectable = false, sortable = false, onChange = () => {} } = {}) {
  const pdfjs = await getPdfjs();
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  let order = Array.from({ length: doc.numPages }, (_, i) => i + 1);
  const selected = new Set();
  const cards = new Map();

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      const n = Number(entry.target.dataset.page);
      doc.getPage(n).then((page) => {
        const vp = page.getViewport({ scale: 0.3 });
        const canvas = entry.target.querySelector('canvas');
        canvas.width = vp.width;
        canvas.height = vp.height;
        return page.render({ canvasContext: canvas.getContext('2d'), viewport: vp, canvas }).promise;
      }).catch(() => {});
    }
  }, { rootMargin: '200px' });

  const grid = el('div', { class: 'thumbs' });
  const draw = () => {
    grid.replaceChildren(...order.map((n, i) => cards.get(n)));
    order.forEach((n, i) => {
      const card = cards.get(n);
      card.querySelector('.thumb-label').textContent = sortable ? `${i + 1} (p${n})` : `${n}`;
      card.querySelectorAll('.move-left').forEach((b) => { b.disabled = i === 0; });
      card.querySelectorAll('.move-right').forEach((b) => { b.disabled = i === order.length - 1; });
    });
  };
  const move = (n, d) => {
    const i = order.indexOf(n);
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    draw();
    onChange();
  };

  for (const n of order) {
    const card = el('figure', { class: 'thumb', 'data-page': n, draggable: sortable ? 'true' : false },
      el('canvas', { 'aria-hidden': 'true' }),
      el('figcaption', {}, el('span', { class: 'thumb-label' }, String(n))));
    if (selectable) {
      card.tabIndex = 0;
      card.setAttribute('role', 'checkbox');
      card.setAttribute('aria-checked', 'false');
      card.setAttribute('aria-label', `Page ${n}`);
      const toggle = () => {
        if (selected.has(n)) selected.delete(n); else selected.add(n);
        card.classList.toggle('selected', selected.has(n));
        card.setAttribute('aria-checked', String(selected.has(n)));
        onChange();
      };
      card.addEventListener('click', toggle);
      card.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); } });
    }
    if (sortable) {
      card.querySelector('figcaption').prepend(el('button', { type: 'button', class: 'icon-btn move-left', 'aria-label': `Move page ${n} earlier`, onclick: () => move(n, -1) }, '←'));
      card.querySelector('figcaption').append(el('button', { type: 'button', class: 'icon-btn move-right', 'aria-label': `Move page ${n} later`, onclick: () => move(n, 1) }, '→'));
      card.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', String(n)));
      card.addEventListener('dragover', (e) => e.preventDefault());
      card.addEventListener('drop', (e) => {
        e.preventDefault();
        const from = Number(e.dataTransfer.getData('text/plain'));
        if (!from || from === n) return;
        order.splice(order.indexOf(from), 1);
        order.splice(order.indexOf(n), 0, from);
        draw();
        onChange();
      });
    }
    cards.set(n, card);
    observer.observe(card);
  }
  draw();
  container.replaceChildren(grid);
  return {
    count: doc.numPages,
    selected: () => [...selected].sort((a, b) => a - b),
    order: () => [...order],
    pdf: doc,
  };
}

let lastUrl;
/** Shows the result box with a download button. `files` is one {name, bytes} or several (zipped). */
export function offerDownload(files, zipName = 'swift-pdf.zip') {
  const list = Array.isArray(files) ? files : [files];
  const single = list.length === 1;
  const name = single ? list[0].name : zipName;
  const bytes = single ? list[0].bytes : makeZip(list);
  const type = name.endsWith('.pdf') ? 'application/pdf' : name.endsWith('.jpg') ? 'image/jpeg' : 'application/zip';
  if (lastUrl) URL.revokeObjectURL(lastUrl);
  lastUrl = URL.createObjectURL(new Blob([bytes], { type }));
  const link = $('#download');
  link.href = lastUrl;
  link.download = name;
  link.textContent = `Download ${name}`;
  $('#result-size').textContent = `${(bytes.length / 1024 / 1024).toFixed(2)} MB`;
  $('#result').hidden = false;
  link.focus();
}

export function hideResult() {
  $('#result').hidden = true;
}

/**
 * Wires a tool page: dropzone → onFiles, run button → run().
 * run() returns what offerDownload takes.
 */
export function setupTool({ accept, multiple = false, onFiles, run, busyLabel }) {
  const zone = $('#dropzone');
  const btn = $('#run');
  mountDropzone(zone, {
    accept,
    multiple,
    onFiles: async (files) => {
      hideResult();
      try {
        await onFiles(files);
        document.body.classList.add('has-files');
      } catch (err) {
        showError(err);
      }
    },
  });
  btn.addEventListener('click', async () => {
    clearError();
    hideResult();
    setBusy(true, busyLabel);
    // Let the browser paint the busy state before heavy work.
    await new Promise((r) => setTimeout(r));
    try {
      const out = await run();
      if (out) offerDownload(out.files ?? out, out.zipName);
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  });
  return { enable: (on = true) => { btn.disabled = !on; } };
}

export function baseName(file) {
  return file.name.replace(/\.[^.]+$/, '') || 'document';
}

export const optionsBox = () => $('#options');
