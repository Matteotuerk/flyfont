// Ductus – Bilder in der Schriftübersicht (Handbuch „Font View: Images“):
// Kacheln zeigen Bilder bei View › Show Image (leere Glyphen immer), Bild auf eine Kachel ziehen,
// Glyph › Add Image… mit mehreren Dateien ordnet nach Dateinamen zu (Thorn.png → Thorn).
import { app, curTab, recordLayers, toast, changed } from './app.js';
import { tileUnderHooks, glyphAt, draw as drawFont } from './fontview.js';
import { imageEl, imageData, addImageFile, pickImage } from './editextras.js';
import { replaceCmd } from './extras.js';
const isFont = () => curTab() && curTab().type === 'font';
const clone = (o) => JSON.parse(JSON.stringify(o));
async function imageOf(file) {
  const rd = await imageData(file); if (!rd) return false; const { data, h } = rd; const p = app.font.project;
  const H = (p.ascender - p.descender) || 1000; const s = Math.round(H / h * 1000) / 1000;
  return { path: file.name, data, x: 0, y: p.descender, sx: s, sy: s, angle: 0, locked: false, alpha: 0.5 };
}
/* Dateiname → Glyphe: genauer Name, sonst ohne Größenangabe („rainbow 32“), sonst ohne Rücksicht auf Groß/klein (nur eindeutig) */
export function glyphForFile(name) {
  const base = String(name).replace(/\.[^.]+$/, ''); const F = app.font;
  for (const n of [base, base.replace(/\s+\d+$/, '')]) { const g = F.glyph(n); if (g) return g; }
  const lo = base.toLowerCase(); const hits = F.glyphs.filter((g) => g.name.toLowerCase() === lo); return hits.length === 1 ? hits[0] : null;
}
async function putImage(g, file) {
  const L = g.layers[app.master]; if (!L) return false; if (g.extra && +g.extra.locked) return false;
  const im = await imageOf(file); if (!im) return false; const before = clone(L); L.image = im;
  recordLayers('Add Image', g.name, { [app.master]: { before, after: clone(L) } }); return true;
}
/* mehrere Dateien: je Datei die gleichnamige Glyphe; eine Datei ohne passenden Namen: an die gewählte(n) Glyphe(n) */
export async function addImages(files, target) {
  files = files.filter((f) => /^image\//.test(f.type) || /\.(png|jpe?g|gif|webp|svg)$/i.test(f.name)); if (!files.length) return 0;
  let n = 0; const miss = [];
  if (target && files.length === 1) { if (await putImage(target, files[0])) n++; }
  else if (files.length === 1 && !glyphForFile(files[0].name) && app.fontSel.size) { for (const nm of app.fontSel) { const g = app.font.glyph(nm); if (g && await putImage(g, files[0])) n++; } }
  else for (const f of files) { const g = glyphForFile(f.name) || (files.length === 1 ? target : null); if (g && await putImage(g, f)) n++; else miss.push(f.name); }
  if (n) { app.settings.showImage = app.settings.showImage === false ? false : true; changed('layer'); try { drawFont(); } catch (e) { /* */ } }
  toast(n + ' image' + (n === 1 ? '' : 's') + ' added' + (miss.length ? ' · no glyph named like: ' + miss.slice(0, 5).join(', ') + (miss.length > 5 ? ' …' : '') : '') + '.', miss.length ? 'warn' : 'ok', 4000);
  return n;
}
export function initOverviewImages() {
  if (typeof window !== 'undefined') window.__ffOvImg = { hooks: tileUnderHooks, addImages, glyphForFile, glyphAt };
  tileUnderHooks.push((ctx, g, T, s, r, hasPaths) => {
    const L = g.layers && g.layers[app.master]; const im = L && L.image; if (!im) return; if (hasPaths && app.settings.showImage === false) return;
    const el = imageEl(im); if (!el) return; const a = (im.angle || 0) * Math.PI / 180; const O = T([im.x, im.y]), X = T([im.x + Math.cos(a), im.y + Math.sin(a)]);
    const sc = Math.hypot(X[0] - O[0], X[1] - O[1]); const ang = Math.atan2(X[1] - O[1], X[0] - O[0]);
    ctx.save(); ctx.globalAlpha = hasPaths ? Math.min(0.5, im.alpha ?? 0.5) : 0.85; ctx.translate(O[0], O[1]); ctx.rotate(ang); ctx.scale(sc * im.sx, sc * im.sy); ctx.translate(0, -el.naturalHeight); ctx.drawImage(el, 0, 0); ctx.restore();
  });
  /* Bild aus dem Explorer auf eine Kachel ziehen */
  const cv = document.getElementById('fontCanvas');
  if (cv) {
    cv.addEventListener('dragover', (e) => { if ([...(e.dataTransfer.items || [])].some((i) => i.kind === 'file')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    cv.addEventListener('drop', (e) => { const fs = [...(e.dataTransfer.files || [])]; if (!fs.length) return; e.preventDefault(); e.stopPropagation(); const g = glyphAt(e); addImages(fs, g && !g.missing ? g : null); });
  }
  /* Glyph › Add Image…: mehrere Dateien möglich */
  replaceCmd('addImage', 'Glyph', 'Add Image…', '', async () => {
    const fs = await pickImage(true); if (!fs || !fs.length) return;
    if (!isFont() && fs.length === 1) return addImageFile(fs[0]);
    if (isFont()) return addImages(fs, null);
    const named = fs.filter((f) => glyphForFile(f.name)); if (named.length) return addImages(named, null); return addImageFile(fs[0]);
  }, { syn: 'image picture sketch scan background trace multiple files' });
}
