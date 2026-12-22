// Ductus – sbix-Bildschrift (Apple-Farbbitmaps): die Bilder der Glyphen (Glyph › Add Image…) werden beim Export
// in den gewählten Pixelgrößen als PNG in eine sbix-Tabelle geschrieben. Einstellung im Fenster Color Palettes,
// gespeichert als Parameter „Export sbix Table“ (Größen, z. B. „32 64 160“).
import { app } from './app.js';
import * as opentype from 'opentype.js';
import { niceNameResolver } from '../engine/prodnames.js';
import { setTables } from '../engine/fontbuilder.js';

// Größen: eigener Parameter „Ductus sbix Sizes“ (früher unter „Export sbix Table“ gespeichert – das heißt in Glyphs
// aber nur „sbix-Tabelle schreiben ja/nein“ und wird jetzt so verstanden; alte Dateien werden beim Lesen übernommen)
export const SBIX = 'Ductus sbix Sizes', SBIX_ON = 'Export sbix Table';
const cpOf = (project, n) => (project.customParams || []).find((x) => x && x.name === n && !x.disabled);
const isList = (v) => /\d\s*[\s,;]\s*\d|^\s*(?:[89]|[1-9]\d+)\s*$/.test(String([].concat(v).join(' ')));
export function sbixSizes(project) {
  const c = cpOf(project, SBIX) || ((x) => (x && isList(x.value) ? x : null))(cpOf(project, SBIX_ON)); if (!c) return [];
  return [...new Set(String([].concat(c.value).join(' ')).split(/[\s,;]+/).map(Number).filter((n) => n >= 8 && n <= 512))].sort((a, b) => a - b);
}
export const sbixEnabled = (project) => { const c = cpOf(project, SBIX_ON); return !c || isList(c.value) || !!+c.value; };
export function setSbixSizes(project, sizes) {
  project.customParams = (project.customParams || []).filter((x) => x.name !== SBIX && !(x.name === SBIX_ON && isList(x.value)));
  if (sizes.length) project.customParams.push({ name: SBIX, value: sizes.join(' ') }); if (!project.customParams.length) delete project.customParams;
}
const loadImg = (src) => new Promise((res) => { const e = new Image(); e.onload = () => res(e); e.onerror = () => res(null); e.src = src; });
const pngOf = (cv) => new Promise((res) => cv.toBlob(async (b) => res(b ? new Uint8Array(await b.arrayBuffer()) : null), 'image/png'));

// Bitmap einer Glyphe für eine Pixelgröße: Bild auf ppem/UPM skaliert, Versatz in Pixeln (y nach oben)
async function strikeGlyph(im, ppem, upm) {
  const el = await loadImg(im.data); if (!el || !el.naturalWidth) return null; const k = ppem / upm;
  const w = Math.max(1, Math.round(el.naturalWidth * Math.abs(im.sx || 1) * k)), h = Math.max(1, Math.round(el.naturalHeight * Math.abs(im.sy || 1) * k));
  const x = Math.round((im.x || 0) * k), y = Math.round((im.y || 0) * k);
  /* Handbuch F117: Bild hat schon genau die Pixelgröße → Originaldaten (PNG oder JPEG) unverändert übernehmen, sonst neu als PNG gerechnet */
  { const m = /^data:image\/(png|jpeg|jpg);base64,(.*)$/i.exec(im.data || ''); if (m && w === el.naturalWidth && h === el.naturalHeight) { const bin = atob(m[2]); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return { x, y, png: u, tag: /png/i.test(m[1]) ? 'png ' : 'jpg ' }; } }
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(el, 0, 0, w, h);
  const png = await pngOf(cv); return png ? { x, y, png, tag: 'png ' } : null;
}
export async function buildSbix(bytes, sizes, master) {
  const f = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)); const n = f.numGlyphs; const upm = f.unitsPerEm;
  const nice = niceNameResolver(app.font.glyphs); const names = []; for (let i = 0; i < n; i++) names.push(nice(f.glyphs.get(i).name));
  // je Pixelgröße: Bild der iColor-Ebene mit genau dieser Größe, sonst das Glyphenbild der Master-Ebene
  const imgAt = (nm, ppem) => { const L = nm && app.font.glyph(nm) ? app.font.layer(nm, master) : null; if (!L) return null; const S = (L.assoc || []).find((e) => e.editable && +((e.attr || {}).sbixSize) === ppem && e.image && e.image.data); return S ? S.image : L.image && L.image.data ? L.image : null; };
  if (!sizes.some((pp) => names.some((nm) => imgAt(nm, pp)))) return null;
  const strikes = [];
  for (const ppem of sizes) { const datas = []; for (let i = 0; i < n; i++) { const im = imgAt(names[i], ppem); const r = im ? await strikeGlyph(im, ppem, upm) : null; datas.push(r); } strikes.push({ ppem, datas }); }
  // Tabelle zusammensetzen
  const parts = []; let size = 8 + 4 * strikes.length; const offs = [];
  for (const s of strikes) {
    offs.push(size); const hdr = 4 + 4 * (n + 1); let o = hdr; const go = []; const bodies = [];
    for (const d of s.datas) { go.push(o); if (d) { const b = new Uint8Array(8 + d.png.length); const dv = new DataView(b.buffer); dv.setInt16(0, d.x); dv.setInt16(2, d.y); b.set([...(d.tag || 'png ')].map((c) => c.charCodeAt(0)), 4); b.set(d.png, 8); bodies.push(b); o += b.length; } }
    go.push(o); const head = new Uint8Array(hdr); const dv = new DataView(head.buffer); dv.setUint16(0, s.ppem); dv.setUint16(2, 72); go.forEach((v, i) => dv.setUint32(4 + 4 * i, v));
    parts.push(head, ...bodies); size += o;
  }
  const out = new Uint8Array(size); const dv = new DataView(out.buffer); dv.setUint16(0, 1); dv.setUint16(2, 1); dv.setUint32(4, strikes.length); offs.forEach((v, i) => dv.setUint32(8 + 4 * i, v));
  let p = 8 + 4 * strikes.length; for (const b of parts) { out.set(b, p); p += b.length; }
  return out;
}
// Nach dem Export: sbix in OTF/TTF schreiben (WOFF: Hinweis)
// Größen aus dem Parameter und aus den iColor-Ebenen (attr sbixSize) aller Glyphen
export function allSbixSizes(font) { const s = new Set(sbixSizes(font.project)); for (const g of font.glyphs) for (const L of Object.values(g.layers)) for (const e of (L && L.assoc) || []) { const v = +((e.attr || {}).sbixSize); if (v >= 8 && v <= 512 && e.image) s.add(v); } return [...s].sort((a, b) => a - b); }
// SVG-Ebenen (attr svg = 1) mit eingebettetem SVG-Bild → SVG-Tabelle (ein Dokument je Glyphe, y nach unten, Grundlinie y = 0)
// größtes Bild der Glyphe: iColor-Ebene mit der größten Pixelgröße, sonst das Bild der Master-Ebene
/* SBIX to SVG (Handbuch): Wert = Pixelgröße. Genau diese iColor-Größe, sonst die kleinste darüber, sonst die nächstgrößte vorhandene; 1/true = größte */
export function bitmapOf(L, px) { const ic = (L.assoc || []).filter((e) => +((e.attr || {}).sbixSize) > 0 && e.image).sort((a, b) => +a.attr.sbixSize - +b.attr.sbixSize);
  let pick = null; const want = +px; if (ic.length) { if (want > 1) pick = ic.find((e) => +e.attr.sbixSize >= want) || ic[ic.length - 1]; else pick = ic[ic.length - 1]; }
  return pick ? pick.image : L.image && L.image.data ? L.image : null; }
export async function buildSvgLayers(bytes, master, toSvg = false) {
  const f = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)); const docs = [];
  for (let i = 0; i < f.numGlyphs; i++) { const nm = f.glyphs.get(i).name; const L = nm && app.font.glyph(nm) ? app.font.layer(nm, master) : null; if (!L) continue;
    const S = (L.assoc || []).find((e) => e.editable && +((e.attr || {}).svg) === 1 && e.image && /^data:image\/svg\+xml/.test(e.image.data || ''));
    if (!S) { const B = toSvg && bitmapOf(L, toSvg); if (B) { const el = await loadImg(B.data); if (el && el.naturalWidth) { const w = el.naturalWidth * Math.abs(B.sx || 1), h = el.naturalHeight * Math.abs(B.sy || 1); // SBIX to SVG: Bitmap als <image>
      docs.push({ gid: i, text: '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1"><g id="glyph' + i + '"><image x="' + (B.x || 0) + '" y="' + -((B.y || 0) + h) + '" width="' + w + '" height="' + h + '" xlink:href="' + B.data + '"/></g></svg>' }); } } continue; }
    const im = S.image;
    const u = im.data; const txt = /;base64,/.test(u) ? decodeURIComponent(escape(atob(u.split(',')[1]))) : decodeURIComponent(u.split(',').slice(1).join(','));
    const el = await loadImg(u); const h = el && el.naturalHeight ? el.naturalHeight : 100; const w = el && el.naturalWidth ? el.naturalWidth : 100;
    const inner = txt.replace(/<\?xml[^>]*>/, '').replace(/<!DOCTYPE[^>]*>/i, '').replace(/<svg\b/, '<svg width="' + w + '" height="' + h + '"').replace(/(<svg[^>]*?)\swidth="[^"]*"([^>]*?)\swidth="[^"]*"/, '$1 width="' + w + '"$2').replace(/(<svg[^>]*?)\sheight="[^"]*"([^>]*?)\sheight="[^"]*"/, '$1 height="' + h + '"$2');
    const tf = 'translate(' + (im.x || 0) + ' ' + -((im.y || 0) + h * (im.sy || 1)) + ') scale(' + (im.sx || 1) + ' ' + (im.sy || 1) + ')';
    docs.push({ gid: i, text: '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1"><g id="glyph' + i + '" transform="' + tf + '">' + inner + '</g></svg>' }); }
  if (!docs.length) return null; const enc = (t) => new TextEncoder().encode(t); const bodies = docs.map((d) => enc(d.text));
  const n = docs.length; const listLen = 2 + 12 * n; const docOff = 10; let total = docOff + listLen; const offs = []; for (const b of bodies) { offs.push(total - docOff); total += b.length; }
  const out = new Uint8Array(total); const dv = new DataView(out.buffer); dv.setUint16(0, 0); dv.setUint32(2, docOff); dv.setUint32(6, 0); dv.setUint16(docOff, n);
  docs.forEach((d, k) => { const o = docOff + 2 + 12 * k; dv.setUint16(o, d.gid); dv.setUint16(o + 2, d.gid); dv.setUint32(o + 4, offs[k]); dv.setUint32(o + 8, bodies[k].length); });
  let p = docOff + listLen; for (const b of bodies) { out.set(b, p); p += b.length; } return out;
}
export async function sbixPostExport(res, opts) {
  if (!opts.variable) { const master0 = (opts.instances && opts.instances[0] && app.font.masters.includes(opts.instances[0].name)) ? opts.instances[0].name : app.font.masters[0];
    for (const f of res.files) { if (!/\.(otf|ttf|woff)$/i.test(f.name) || /\.woff2$/i.test(f.name)) continue; if (/\.woff$/i.test(f.name)) continue;
      try { const { readTables } = await import('../engine/fontbuilder.js'); if (readTables(f.data).tables['SVG ']) { (res.warnings = res.warnings || []).push('SVG layers: the font already has an SVG table from the color layers; SVG pictures were not added.'); continue; }
        const ip = (opts.instances || []).map((i) => (i.customParams || []).find((x) => x && x.name === 'SBIX to SVG' && !x.disabled)).find(Boolean); const sv = ip || cpOf(app.font.project, 'SBIX to SVG'); /* Instanz-Parameter vor Schrift-Parameter */
        const t = await buildSvgLayers(f.data, master0, sv && +sv.value ? +sv.value : false); if (t) f.data = setTables(f.data, { 'SVG ': t }); } catch (e) { (res.warnings = res.warnings || []).push('SVG layers: ' + e.message); } } }
  const sizes = allSbixSizes(app.font); if (!sizes.length || opts.variable || !sbixEnabled(app.font.project)) return res;
  const master = (opts.instances && opts.instances[0] && app.font.masters.includes(opts.instances[0].name)) ? opts.instances[0].name : app.font.masters[0]; let n = 0;
  for (const f of res.files) {
    if (!/\.(otf|ttf)$/i.test(f.name)) { if (/\.woff2?$/i.test(f.name)) (res.warnings = res.warnings || []).push('sbix bitmaps are only added to OTF/TTF files, not to ' + f.name + '.'); continue; }
    try { const t = await buildSbix(f.data, sizes, master); if (t) { f.data = setTables(f.data, { sbix: t }); n++; } } catch (e) { (res.warnings = res.warnings || []).push('sbix: ' + e.message); }
  }
  res.sbix = n; return res;
}
if (typeof window !== 'undefined') window.__ffSbix = { pick: (L, px) => bitmapOf(L, px), build: (b, s, m) => buildSbix(b, s, m), sizes: () => sbixSizes(app.font.project), enabled: () => sbixEnabled(app.font.project) };
