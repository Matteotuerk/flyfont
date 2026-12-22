// Ductus – extra layer data in .glyphs files: annotations, background image (layer) and global guides (master)
// Ductus model: L.annotations = [{ type: 'text'|'arrow'|'circle'|'plus'|'minus', x, y, text?, angle?, width? }]
//                L.image = { path, data?, x, y, sx, sy, angle, locked, alpha, crop? }
//                project.masterGuides = { [master]: [{ x, y, angle, name?, locked? }] }
import { plistTuple as T } from '../engine/glyphsfile.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const TYPES = ['', 'text', 'arrow', 'circle', 'plus', 'minus'];
const posOf = (o) => { const p = o.pos || (typeof o.position === 'string' ? o.position.replace(/[{}]/g, '').split(',') : [0, 0]); return [+p[0] || 0, +p[1] || 0]; };
const typeOf = (t) => (typeof t === 'number' || /^\d+$/.test(String(t)) ? TYPES[+t] : String(t || '').toLowerCase()) || 'text';
export function guideIn(g) { const [x, y] = posOf(g); const o = { x, y, angle: +g.angle || 0 }; if (g.name) o.name = String(g.name); if (+g.locked) o.locked = true; if (g.filter) o.filter = String(g.filter); return o; }
function guideOut(g, v3) { const o = {}; if (g.angle) o.angle = r3(+g.angle); if (g.locked) o.locked = 1; if (g.name) o.name = g.name; if (g.filter) o.filter = g.filter; if (v3) o.pos = T(r3(g.x), r3(g.y)); else o.position = '{' + r3(g.x) + ', ' + r3(g.y) + '}'; return o; }
// transform "{a, b, c, d, tx, ty}" (v2) or angle/pos/scale (v3) → x, y, sx, sy, angle
export function imageIn(bi) {
  const im = { path: String(bi.imagePath || ''), x: 0, y: 0, sx: 1, sy: 1, angle: 0, locked: !!+bi.locked, alpha: bi.alpha != null ? +bi.alpha / 100 : 0.5 };
  if (bi.transform) { const t = String(bi.transform).replace(/[{}()"]/g, '').split(',').map(Number); if (t.length === 6) { im.sx = Math.hypot(t[0], t[1]); im.sy = Math.hypot(t[2], t[3]); im.angle = Math.atan2(t[1], t[0]) * 180 / Math.PI; im.x = t[4]; im.y = t[5]; } }
  if (bi.pos) { const [x, y] = posOf(bi); im.x = x; im.y = y; }
  if (bi.scale) { const s = Array.isArray(bi.scale) ? bi.scale : String(bi.scale).replace(/[()]/g, '').split(','); im.sx = +s[0] || 1; im.sy = +(s[1] ?? s[0]) || 1; }
  if (bi.angle != null) im.angle = +bi.angle;
  if (bi.crop) im.crop = bi.crop;
  const ud = bi.userData || {}; if (ud['com.flyfont.data']) im.data = String(ud['com.flyfont.data']);
  return im;
}
export function imageOut(im, v3) {
  const o = { imagePath: im.path || 'image.png' }; if (im.crop) o.crop = im.crop; if (im.locked) o.locked = v3 ? 1 : '1';
  if (v3) { if (im.angle) o.angle = r3(im.angle); if (im.x || im.y) o.pos = T(r3(im.x), r3(im.y)); if (im.sx !== 1 || im.sy !== 1) o.scale = T(r3(im.sx), r3(im.sy)); }
  else { const a = (im.angle || 0) * Math.PI / 180; o.transform = '{' + [im.sx * Math.cos(a), im.sx * Math.sin(a), -im.sy * Math.sin(a), im.sy * Math.cos(a), im.x, im.y].map(r3).join(', ') + '}'; }
  if (im.alpha != null && Math.abs(im.alpha - 0.5) > 0.001) o.alpha = Math.round(im.alpha * 100);
  if (im.data && !im.linked) o.userData = { 'com.flyfont.data': im.data }; // Web: Bild in der Datei; Windows-App: wie Glyphs nur verlinkt (imagePath), imagelinks.js
  return o;
}
function eachMasterLayer(d, font, fn) {
  const ids = (d.fontMaster || []).map((m) => m.id); const names = font.masters;
  for (const gd of d.glyphs || []) { const g = font.glyph(gd.glyphname); if (!g) continue;
    for (const L of gd.layers || []) { if (L.associatedMasterId) continue; const m = names[ids.indexOf(L.layerId)]; const FL = m && g.layers[m]; if (FL) fn(L, FL, m); } }
}
export function readLayerExtras(d, font) {
  eachMasterLayer(d, font, (L, FL) => {
    if (L.annotations && L.annotations.length) FL.annotations = L.annotations.map((a) => { const [x, y] = posOf(a); const o = { type: typeOf(a.type), x, y }; if (a.text != null) o.text = String(a.text); if (a.angle != null) o.angle = +a.angle; if (a.width != null) o.width = +a.width; return o; });
    if (L.backgroundImage) FL.image = imageIn(L.backgroundImage);
  });
  const mg = {}; (d.fontMaster || []).forEach((fm, i) => { const gl = fm.guides || fm.guideLines; const m = font.masters[i]; if (m && gl && gl.length) mg[m] = gl.map(guideIn); });
  if (Object.keys(mg).length) font.project.masterGuides = mg; else delete font.project.masterGuides;
  // Variable Font Settings (Exports +): instances with type = variable
  const vfs = (d.instances || []).filter((it) => it.type === 'variable').map((it) => ({ name: String(it.name || 'Regular'), active: !(it.exports === 0 || it.exports === '0'), customParameters: undefined, customParams: (it.customParameters || []).map((c) => ({ name: c.name, value: c.value, ...(c.disabled ? { disabled: true } : {}) })) }));
  for (const v of vfs) delete v.customParameters;
  if (vfs.length) font.project.vfSettings = vfs; else delete font.project.vfSettings;
}
export function writeLayerExtras(d, font) {
  const v3 = +d['.formatVersion'] >= 3;
  eachMasterLayer(d, font, (L, FL) => {
    delete L.annotations; delete L.backgroundImage;
    if (FL.annotations && FL.annotations.length) L.annotations = FL.annotations.map((a) => { const o = {}; if (a.angle) o.angle = r3(a.angle); if (v3) o.pos = T(r3(a.x), r3(a.y)); else o.position = '{' + r3(a.x) + ', ' + r3(a.y) + '}'; if (a.text != null && a.type === 'text') o.text = a.text; o.type = a.type[0].toUpperCase() + a.type.slice(1); if (a.width) o.width = r3(a.width); return o; });
    if (FL.image) L.backgroundImage = imageOut(FL.image, v3);
  });
  const mg = font.project.masterGuides || {};
  (d.fontMaster || []).forEach((fm, i) => { const m = font.masters[i]; delete fm.guides; delete fm.guideLines; const gl = mg[m]; if (gl && gl.length) fm[v3 ? 'guides' : 'guideLines'] = gl.map((g) => guideOut(g, v3)); });
  const vfs = font.project.vfSettings || [];
  if (vfs.length) { d.instances = (d.instances || []).filter((it) => it.type !== 'variable').concat(vfs.map((v) => { const o = {}; if (v.customParams && v.customParams.length) o.customParameters = v.customParams.map((c) => ({ ...(c.disabled ? { disabled: 1 } : {}), name: c.name, value: c.value })); if (v.active === false) o.exports = 0; o.name = v.name || 'Regular'; o.type = 'variable'; return o; })); }
}
