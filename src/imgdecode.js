// Ductus – Bilder, die der Browser nicht selbst anzeigt (Handbuch: Hintergrundbilder auch als PDF, TIFF, PSD; FT3-199).
// Die Decoder werden erst beim ersten solchen Bild aus dem Internet geladen (nicht mitgeliefert, siehe LIZENZEN.md):
// pdf.js (Apache-2.0) rendert die erste PDF-Seite, UTIF2 (MIT) liest TIFF, ag-psd (MIT) das zusammengesetzte PSD-Bild.
// Ergebnis ist ein PNG (Daten-URL); settings.imgLibBase kann auf einen eigenen Ordner zeigen.
import * as pako from 'pako';
import { app } from './app.js';
const LIB = { pdf: 'pdfjs-dist@3.11.174/build/', tif: 'utif2@4.1.0/', psd: 'ag-psd@34.2.8/dist/' };
const base = () => ((app.settings && app.settings.imgLibBase) || 'https://cdn.jsdelivr.net/npm/').replace(/\/?$/, '/');
const loads = new Map();
function script(url) {
  if (!loads.has(url)) loads.set(url, new Promise((res, rej) => { const s = document.createElement('script'); s.src = url; s.onload = () => res(); s.onerror = () => { loads.delete(url); rej(new Error('Could not load ' + url.replace(/[?#].*$/, ''))); }; document.head.appendChild(s); }));
  return loads.get(url);
}
export const kindOf = (f) => { const n = (f && f.name) || '', t = (f && f.type) || ''; return /\.pdf$/i.test(n) || t === 'application/pdf' ? 'pdf' : /\.tiff?$/i.test(n) || t === 'image/tiff' ? 'tif' : /\.psd$/i.test(n) || /photoshop|image\/(vnd\.adobe\.)?psd/.test(t) ? 'psd' : null; };
export const ACCEPT = 'image/png,image/jpeg,image/gif,image/webp,image/svg+xml,image/tiff,application/pdf,.pdf,.tif,.tiff,.psd';
const MAXPX = 2400; /* Längste Seite der gerenderten PDF-Seite */
const toURL = (cv) => cv.toDataURL('image/png');
export async function decodeImage(file) {
  const k = kindOf(file); if (!k) return null; const buf = await file.arrayBuffer();
  if (k === 'pdf') {
    await script(base() + LIB.pdf + 'pdf.min.js'); const lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = base() + LIB.pdf + 'pdf.worker.min.js';
    const doc = await lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise; const pg = await doc.getPage(1); const v0 = pg.getViewport({ scale: 1 });
    const sc = MAXPX / Math.max(v0.width, v0.height); const vp = pg.getViewport({ scale: sc }); const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
    await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp, background: 'rgba(0,0,0,0)' }).promise;
    /* Maße wie Glyphs: Punkte der PDF-Seite (1 pt = 1 Einheit bei 100 %) */ return { data: toURL(cv), w: cv.width, h: cv.height, ptW: v0.width, ptH: v0.height, pages: doc.numPages };
  }
  if (k === 'tif') {
    if (!window.pako) window.pako = pako; await script(base() + LIB.tif + 'UTIF.js'); const U = window.UTIF; const ifds = U.decode(buf); const im = ifds.find((x) => x.t256) || ifds[0]; U.decodeImage(buf, im);
    const rgba = U.toRGBA8(im); const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.length), im.width, im.height), 0, 0);
    return { data: toURL(cv), w: im.width, h: im.height };
  }
  await script(base() + LIB.psd + 'bundle.js'); const psd = window.agPsd.readPsd(new Uint8Array(buf), { skipLayerImageData: true, skipThumbnail: true });
  if (!psd.canvas) throw new Error('This PSD file has no composite image (save it with “Maximize compatibility”).');
  return { data: toURL(psd.canvas), w: psd.width, h: psd.height };
}
