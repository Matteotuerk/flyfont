// Flyfont – sbix-Bildschrift (Apple-Farbbitmaps): die Bilder der Glyphen (Glyph › Add Image…) werden beim Export
// in den gewählten Pixelgrößen als PNG in eine sbix-Tabelle geschrieben. Einstellung im Fenster Color Palettes,
// gespeichert als Parameter „Export sbix Table“ (Größen, z. B. „32 64 160“).
import { app } from './app.js';
import * as opentype from 'opentype.js';
import { setTables } from '../engine/fontbuilder.js';

export const SBIX = 'Export sbix Table';
export function sbixSizes(project) {
  const c = (project.customParams || []).find((x) => x && x.name === SBIX && !x.disabled); if (!c) return [];
  return [...new Set(String([].concat(c.value).join(' ')).split(/[\s,;]+/).map(Number).filter((n) => n >= 8 && n <= 512))].sort((a, b) => a - b);
}
export function setSbixSizes(project, sizes) {
  project.customParams = (project.customParams || []).filter((x) => x.name !== SBIX);
  if (sizes.length) project.customParams.push({ name: SBIX, value: sizes.join(' ') }); if (!project.customParams.length) delete project.customParams;
}
const loadImg = (src) => new Promise((res) => { const e = new Image(); e.onload = () => res(e); e.onerror = () => res(null); e.src = src; });
const pngOf = (cv) => new Promise((res) => cv.toBlob(async (b) => res(b ? new Uint8Array(await b.arrayBuffer()) : null), 'image/png'));

// Bitmap einer Glyphe für eine Pixelgröße: Bild auf ppem/UPM skaliert, Versatz in Pixeln (y nach oben)
async function strikeGlyph(im, ppem, upm) {
  const el = await loadImg(im.data); if (!el || !el.naturalWidth) return null; const k = ppem / upm;
  const w = Math.max(1, Math.round(el.naturalWidth * Math.abs(im.sx || 1) * k)), h = Math.max(1, Math.round(el.naturalHeight * Math.abs(im.sy || 1) * k));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(el, 0, 0, w, h);
  const png = await pngOf(cv); return png ? { x: Math.round((im.x || 0) * k), y: Math.round((im.y || 0) * k), png } : null;
}
export async function buildSbix(bytes, sizes, master) {
  const f = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)); const n = f.numGlyphs; const upm = f.unitsPerEm;
  const names = []; for (let i = 0; i < n; i++) names.push(f.glyphs.get(i).name);
  const imgs = names.map((nm) => { const L = nm && app.font.glyph(nm) ? app.font.layer(nm, master) : null; return L && L.image && L.image.data ? L.image : null; });
  if (!imgs.some(Boolean)) return null;
  const strikes = [];
  for (const ppem of sizes) { const datas = []; for (let i = 0; i < n; i++) { const r = imgs[i] ? await strikeGlyph(imgs[i], ppem, upm) : null; datas.push(r); } strikes.push({ ppem, datas }); }
  // Tabelle zusammensetzen
  const parts = []; let size = 8 + 4 * strikes.length; const offs = [];
  for (const s of strikes) {
    offs.push(size); const hdr = 4 + 4 * (n + 1); let o = hdr; const go = []; const bodies = [];
    for (const d of s.datas) { go.push(o); if (d) { const b = new Uint8Array(8 + d.png.length); const dv = new DataView(b.buffer); dv.setInt16(0, d.x); dv.setInt16(2, d.y); b.set([112, 110, 103, 32], 4); b.set(d.png, 8); bodies.push(b); o += b.length; } }
    go.push(o); const head = new Uint8Array(hdr); const dv = new DataView(head.buffer); dv.setUint16(0, s.ppem); dv.setUint16(2, 72); go.forEach((v, i) => dv.setUint32(4 + 4 * i, v));
    parts.push(head, ...bodies); size += o;
  }
  const out = new Uint8Array(size); const dv = new DataView(out.buffer); dv.setUint16(0, 1); dv.setUint16(2, 1); dv.setUint32(4, strikes.length); offs.forEach((v, i) => dv.setUint32(8 + 4 * i, v));
  let p = 8 + 4 * strikes.length; for (const b of parts) { out.set(b, p); p += b.length; }
  return out;
}
// Nach dem Export: sbix in OTF/TTF schreiben (WOFF: Hinweis)
export async function sbixPostExport(res, opts) {
  const sizes = sbixSizes(app.font.project); if (!sizes.length || opts.variable) return res;
  const master = (opts.instances && opts.instances[0] && app.font.masters.includes(opts.instances[0].name)) ? opts.instances[0].name : app.font.masters[0]; let n = 0;
  for (const f of res.files) {
    if (!/\.(otf|ttf)$/i.test(f.name)) { if (/\.woff2?$/i.test(f.name)) (res.warnings = res.warnings || []).push('sbix bitmaps are only added to OTF/TTF files, not to ' + f.name + '.'); continue; }
    try { const t = await buildSbix(f.data, sizes, master); if (t) { f.data = setTables(f.data, { sbix: t }); n++; } } catch (e) { (res.warnings = res.warnings || []).push('sbix: ' + e.message); }
  }
  res.sbix = n; return res;
}
