// Ductus – edit view extras: background image (Sketching), Annotation tool, global guides and guides from the rulers,
// Placeholder, kerning marks in the text, Show Group Members, measurement line (Measurement tool / Show Measurement Line)
import { app, changed, onChange, curTab, activeGlyphName, activeLayer, editLayer, editFont, snapshotLayer, recordLayer, snapshotFont, recordFont, toast, cmdById, cmd, hooks, saveSettings } from './app.js';
import { evHooks, evApi, insertText, layout, ctxPoint, drawGuideLock } from './editview.js';
import { dialog } from './main.js';
import { PH, nameAt, gridStep } from './textline.js';
import { kernValue } from './model.js';
import { tracePath } from './geom.js';
import { drawLayeredStack } from './coloraxis.js';
import { pickLinkedFiles, storedPath, initImageLinks } from './imagelinks.js';
import { guideShown } from './guidescope.js';
import { predicateError } from '../engine/predicate.js';
import { decodeImage, kindOf as imgKind, ACCEPT as IMG_ACCEPT } from './imgdecode.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const UI = '11px system-ui, "Segoe UI", sans-serif';
const fmt = (v) => String(Math.round(v * 10) / 10);
const rg = (v) => { const g = gridStep(); return g ? Math.round(v / g) * g : Math.round(v * 100) / 100; };
const isEdit = () => { const t = curTab(); return t && t.type === 'edit'; };
const COL = { guideG: 'rgba(222,52,46,0.85)', anno: '#d93b3b', annoBg: 'rgba(255,240,240,0.95)',  /* pos/neg: negativ blau, positiv gelb (siehe unten) */ };
/* Kerning-Farben aus Settings › Appearance (Handbuch: Kerning-Anzeige-Farben einstellbar) */
const rgbaOf = (hex, d) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return d; const n = parseInt(m[1], 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ','; };
Object.defineProperty(COL, 'neg', { get: () => rgbaOf(((app.settings || {}).drawColors || {}).kernNeg, 'rgba(47,111,223,') });
Object.defineProperty(COL, 'pos', { get: () => rgbaOf(((app.settings || {}).drawColors || {}).kernPos, 'rgba(206,150,0,') });
export const sel = { kind: null, k: null, ks: null }; // own selection: 'anno' | 'mg' (global guide) | 'img'; ks = mehrere Anmerkungen
const annoSel = () => (sel.kind === 'anno' ? (sel.ks && sel.ks.size ? [...sel.ks] : sel.k != null ? [sel.k] : []) : []);
const annoOn = (k) => sel.kind === 'anno' && (sel.ks && sel.ks.size ? sel.ks.has(k) : sel.k === k);
const TXT_LH = 15; /* Zeilenhöhe Text-Anmerkung (Bildschirm) */
function annoLines(ctx, an) { const w = an.width ? an.width : 0; const out = []; for (const para of String(an.text || '').split('\n')) { if (!w) { out.push(para); continue; } let line = ''; for (const word of para.split(' ')) { const t2 = line ? line + ' ' + word : word; if (line && ctx.measureText(t2).width > w - 12) { out.push(line); line = word; } else line = t2; } out.push(line); } return out.length ? out : ['']; }
function textBox(ctx, an, s) { ctx.font = UI; const ls = annoLines(ctx, { ...an, width: an.width ? an.width * s : 0 }); const w = an.width ? an.width * s : Math.max(40, Math.max(...ls.map((l) => ctx.measureText(l).width)) + 12); return { w, h: ls.length * TXT_LH + 6, ls }; }
const clearSel = () => { sel.kind = null; sel.k = null; sel.ks = null; };
let mouse = null; // glyph coordinates of the active item, last pointer position over the canvas
let drag = null;

// ---------- background image ----------
const imgCache = new Map();
function imageEl(im) {
  const src = im.data || ''; if (!src) return null; let e = imgCache.get(src);
  if (!e) { e = new Image(); e.onload = () => changed('view'); e.src = src; imgCache.set(src, e); }
  return e.complete && e.naturalWidth ? e : null;
}
/* Zuschnitt wie Glyphs: crop = "{{x, y}, {w, h}}" in Bildpixeln, Ursprung unten links */
export function cropOf(im) { if (!im || im.crop == null) return null; const n = String(im.crop).match(/-?\d+(\.\d+)?/g); if (!n || n.length < 4) return null; const r = n.slice(0, 4).map(Number); return r[2] > 0 && r[3] > 0 ? r : null; }
function imageCorners(im, el) { // glyph coordinates of the 4 corners (of the crop, if any)
  const w = el ? el.naturalWidth : 100, h = el ? el.naturalHeight : 100; const a = (im.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const P = (u, v) => [im.x + c * u * im.sx - s * v * im.sy, im.y + s * u * im.sx + c * v * im.sy];
  const cr = el && cropOf(im); if (cr) { const x0 = Math.max(0, cr[0]), y0 = Math.max(0, cr[1]), x1 = Math.min(w, cr[0] + cr[2]), y1 = Math.min(h, cr[1] + cr[3]); return [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)]; }
  return [P(0, 0), P(w, 0), P(w, h), P(0, h)];
}
/* Glyph-Koordinate → Bildpixel (Umkehrung von imageCorners) */
export function toImagePx(im, g) { const a = (im.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); const dx = g[0] - im.x, dy = g[1] - im.y; return [(c * dx + s * dy) / (im.sx || 1), (-s * dx + c * dy) / (im.sy || 1)]; }
function cropToLayer() {
  const L = activeLayer(); const im = L && L.image; const el = im && imageEl(im); if (!el) return toast('The image file is missing, so it cannot be cropped.', 'warn');
  const p = app.font.project; const m = (p.masters || []).find((x) => x.name === app.master) || {}; const asc = +(m.ascender ?? p.ascender ?? 800), desc = +(m.descender ?? p.descender ?? -200);
  const pts = [[0, desc], [L.width, desc], [L.width, asc], [0, asc]].map((g) => toImagePx(im, g)); const W = el.naturalWidth, H = el.naturalHeight;
  const x0 = Math.max(0, Math.floor(Math.min(...pts.map((q) => q[0])))), x1 = Math.min(W, Math.ceil(Math.max(...pts.map((q) => q[0])))), y0 = Math.max(0, Math.floor(Math.min(...pts.map((q) => q[1])))), y1 = Math.min(H, Math.ceil(Math.max(...pts.map((q) => q[1]))));
  if (x1 <= x0 || y1 <= y0) return toast('The image lies outside the layer bounds.', 'warn');
  editLayer('Set Crop to Layer Bounds', (L2) => { if (L2.image) L2.image.crop = '{{' + x0 + ', ' + y0 + '}, {' + (x1 - x0) + ', ' + (y1 - y0) + '}}'; });
}
/* Kontextmenü auf dem Bild (Handbuch: Unlock Image, Set Crop to Layer Bounds, Reset Crop) */
function imageCtx(d, ids) {
  if (d.items || d.where !== 'edit' || d.hit || app.sel.size) return ids; const L = activeLayer(); const im = L && L.image; if (!im || !imgShown(L)) return ids;
  const p = ctxPoint(); if (!p || !inPoly(p, imageCorners(im, imageEl(im)))) return ids;
  const items = [im.locked ? { label: 'Unlock Image', run: () => editLayer('Unlock Image', (L2) => { if (L2.image) L2.image.locked = false; }) } : { label: 'Lock Image', run: () => { editLayer('Lock Image', (L2) => { if (L2.image) L2.image.locked = true; }); clearSel(); } },
    { label: 'Set Crop to Layer Bounds', run: cropToLayer }, { label: 'Reset Crop', disabled: !im.crop, run: () => editLayer('Reset Crop', (L2) => { if (L2.image) delete L2.image.crop; }) }];
  return [...items, '-', ...ids];
}
function inPoly(p, poly) { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) r = !r; } return r; }
evHooks.activeUnder.push((ctx, it, T, L) => { drawLayeredStack(ctx, it.name, L, T, tracePath); }); /* Handbuch: Layered Color Font – sichtbare Master gefüllt, erster oben */
evHooks.activeUnder.push((ctx, it, T, L) => {
  const im = L.image; if (!im || !imgShown(L)) return;
  const el = imageEl(im); const cs = imageCorners(im, el);
  if (el) { const O = T([im.x, im.y]), X = T([im.x + Math.cos((im.angle || 0) * Math.PI / 180), im.y + Math.sin((im.angle || 0) * Math.PI / 180)]);
    const s = Math.hypot(X[0] - O[0], X[1] - O[1]); const ang = Math.atan2(X[1] - O[1], X[0] - O[0]);
    ctx.save(); ctx.globalAlpha = im.alpha ?? 0.5; ctx.translate(O[0], O[1]); ctx.rotate(ang); ctx.scale(s * im.sx, s * im.sy); ctx.translate(0, -el.naturalHeight); const cr = cropOf(im); if (cr) { const W = el.naturalWidth, H = el.naturalHeight; const x0 = Math.max(0, cr[0]), y0 = Math.max(0, cr[1]), x1 = Math.min(W, cr[0] + cr[2]), y1 = Math.min(H, cr[1] + cr[3]); if (x1 > x0 && y1 > y0) ctx.drawImage(el, x0, H - y1, x1 - x0, y1 - y0, x0, H - y1, x1 - x0, y1 - y0); } else ctx.drawImage(el, 0, 0); ctx.restore(); }
  else { ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(47,111,223,0.5)'; ctx.beginPath(); cs.forEach((q, i) => { const S = T(q); i ? ctx.lineTo(S[0], S[1]) : ctx.moveTo(S[0], S[1]); }); ctx.closePath(); ctx.stroke(); const S = T(cs[3]); ctx.fillStyle = 'rgba(47,111,223,0.8)'; ctx.font = UI; ctx.textBaseline = 'top'; ctx.fillText('Image: ' + (im.path || '') + ' (not embedded)', S[0] + 4, S[1] + 4);
    /* Warnsymbol wie Glyphs: Datei fehlt (Doppelklick → Relink…) */ const c0 = T(cs[0]), c2 = T(cs[2]); const cx = (c0[0] + c2[0]) / 2, cy = (c0[1] + c2[1]) / 2, r = 16;
    ctx.setLineDash([]); ctx.fillStyle = '#fff4d6'; ctx.strokeStyle = '#d68910'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 1.1, cy + r * 0.8); ctx.lineTo(cx - r * 1.1, cy + r * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#b06d00'; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', cx, cy + 3); ctx.restore(); }
  if (sel.kind === 'img') { ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 1.2; ctx.beginPath(); cs.forEach((q, i) => { const S = T(q); i ? ctx.lineTo(S[0], S[1]) : ctx.moveTo(S[0], S[1]); }); ctx.closePath(); ctx.stroke(); }
});
/* Handbuch (FT3-200): View › Show Image aus blendet das Bild nur aus, wenn die Glyphe schon Umrisse oder Komponenten hat – in leeren Glyphen bleibt es zum Nachzeichnen sichtbar */
export const imgShown = (L) => app.settings.showImage !== false || !L || (!(L.paths || []).length && !(L.components || []).length);
async function pickImage(multi) {
  { const wf = await pickLinkedFiles(multi); if (wf) return multi ? wf : wf[0] || null; } /* Windows-App: Dateidialog mit Pfad → Bild nur verlinkt (imagelinks.js) */
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = IMG_ACCEPT; if (multi) inp.multiple = true;
  return new Promise((res) => { inp.onchange = () => res(multi ? [...inp.files] : inp.files[0] || null); inp.click(); });
}
const readURL = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
const imgSize = (url) => new Promise((res) => { const e = new Image(); e.onload = () => res([e.naturalWidth, e.naturalHeight]); e.onerror = () => res([100, 100]); e.src = url; });
/* Handbuch: Bilder (JPEG, PNG, PDF, TIFF, PSD …) auf die Glyphe in der Edit-Ansicht ziehen = Bild der Ebene; SVG nur auf einer SVG-Farbebene (FT3-110/199) */
export const svgLayerActive = () => { const L = activeLayer(); return !!(L && L.attr && +L.attr.svg === 1); };
export const dropIsImage = (x) => /\.(png|jpe?g|gif|webp|bmp|tiff?|psd|pdf)$/i.test(x.name) || /^image\/(png|jpeg|gif|webp|bmp|tiff)$/.test(x.type || '') || x.type === 'application/pdf' || ((/\.svg$/i.test(x.name) || x.type === 'image/svg+xml') && svgLayerActive());
/* Daten-URL + Größe; PDF/TIFF/PSD über imgdecode.js (FT3-199). Bei Fehlern Meldung und null */
export async function imageData(file) {
  if (imgKind(file)) { toast('Reading ' + file.name + '…', 'info', 1500); try { return await decodeImage(file); } catch (e) { toast('Could not read ' + file.name + ': ' + ((e && e.message) || e), 'warn', 6000); return null; } }
  const data = await readURL(file); const [w, h] = await imgSize(data); return { data, w, h };
}
/* iColor-Ebene (sbix): Bounding Box der (oft winzigen) Pfade der zugehörigen Master-Ebene [xMin, yMin, xMax, yMax] oder null */
export function iColorBox(L) {
  if (!L || !L.attr || !(+L.attr.sbixSize > 0)) return null; const g = app.font.glyph(activeGlyphName()); if (!g) return null;
  const Lm = Object.values(g.layers).find((x) => x && (x.assoc || []).includes(L)); if (!Lm || !Lm.paths || !Lm.paths.length) return null;
  let b = null; for (const P of Lm.paths) for (const q of P.pts || []) for (const v of [q.a, q.l, q.r]) if (v) b = b ? [Math.min(b[0], v[0]), Math.min(b[1], v[1]), Math.max(b[2], v[0]), Math.max(b[3], v[1])] : [v[0], v[1], v[0], v[1]];
  return b && b[2] > b[0] && b[3] > b[1] ? b : null;
}
evHooks.activeOver.push((ctx, it, T, L) => { const b = iColorBox(L); if (!b) return; const p = T([b[0], b[3]]), q = T([b[2], b[1]]); /* grün markierte Bounding Box wie im Handbuch */
  ctx.save(); ctx.strokeStyle = 'rgba(40,170,80,0.9)'; ctx.fillStyle = 'rgba(40,170,80,0.07)'; ctx.lineWidth = 1; ctx.fillRect(p[0], p[1], q[0] - p[0], q[1] - p[1]); ctx.strokeRect(Math.round(p[0]) + 0.5, Math.round(p[1]) + 0.5, Math.round(q[0] - p[0]), Math.round(q[1] - p[1])); ctx.restore(); });
/* Pfad des Bildes: in der Windows-App verlinkt (Pfad relativ zur .glyphs-Datei), sonst Dateiname + eingebettete Daten */
export const linkFields = (file) => (file && file.__path ? { path: storedPath(file.__path), linked: true } : { path: file.name });
initImageLinks();
export async function addImageFile(file) {
  if (!activeLayer()) return toast('Open a glyph first.', 'info');
  const r = await imageData(file); if (!r) return; const { data, h } = r; const p = app.font.project;
  const H = (p.ascender - p.descender) || 1000; const s = Math.round(H / h * 1000) / 1000;
  const bb = iColorBox(activeLayer()); /* Handbuch sbix: auf iColor-Ebenen füllt das Bild die Bounding Box der Pfade der Master-Ebene */
  if (bb) { const sb = Math.round((bb[3] - bb[1]) / h * 10000) / 10000; editLayer('Add Image', (L) => { L.image = { ...linkFields(file), data, x: bb[0], y: bb[1], sx: sb, sy: sb, angle: 0, locked: false, alpha: 1 }; }); }
  else editLayer('Add Image', (L) => { L.image = { ...linkFields(file), data, x: 0, y: p.descender, sx: s, sy: s, angle: 0, locked: false, alpha: 0.5 }; });
  app.settings.showImage = true; clearSel(); sel.kind = 'img'; changed('layer');
  toast((bb ? 'Image placed in the bounding box of the master paths.' : 'Image placed, scaled to the font height.') + ' Drag it with the Select tool, double-click for settings.', 'ok', 3500);
}
export async function imageSettings() {
  const L = activeLayer(); const im = L && L.image; if (!im) return toast('This glyph has no image. Glyph › Add Image… places one.', 'info', 3000);
  const n = (id, lbl, v, step = 1) => '<label>' + lbl + '</label><input type="number" id="' + id + '" value="' + v + '" step="' + step + '">';
  const body = '<div class="ocGrid">' + n('imX', 'X', fmt(im.x)) + n('imY', 'Y', fmt(im.y)) + n('imSX', 'Scale X %', fmt(im.sx * 100), 0.5) + n('imSY', 'Scale Y %', fmt(im.sy * 100), 0.5) + n('imA', 'Angle °', fmt(im.angle || 0), 0.5) + n('imO', 'Opacity %', Math.round((im.alpha ?? 0.5) * 100), 5) + '</div>' +
    '<label class="chk"><input type="checkbox" id="imL"' + (im.locked ? ' checked' : '') + '> Locked (cannot be moved by accident)</label><div class="hint">' + esc(im.path || '') + (im.data ? '' : ' – the picture file is not embedded and cannot be shown') + '</div>';
  const r = await dialog('Image', body, [{ label: 'Remove Image', value: 'del' }, { label: 'Relink…', value: 'relink' }, { label: 'Fit to Metrics', value: 'fit' }, { label: 'Cancel' }, { label: 'Apply', primary: true, value: 'ok' }]);
  if (r === 'relink') { const f = await pickImage(); if (!f) return; const rd = await imageData(f); if (!rd) return; const data = rd.data; editLayer('Relink Image', (L2) => { if (L2.image) Object.assign(L2.image, { ...linkFields(f), data }); if (!f.__path) delete L2.image.linked; }); toast('Image linked: ' + (f.__path || f.name) + (f.__path ? '' : ' (in the web version Ductus also keeps the picture inside the file)') + '.', 'ok', 3500); return; }
  if (r === 'del') { editLayer('Remove Image', (L2) => { delete L2.image; }); clearSel(); return; }
  if (r === 'fit') { const el = imageEl(im); const p = app.font.project; const h = el ? el.naturalHeight : 100; const s = (p.ascender - p.descender) / h; editLayer('Fit Image', (L2) => Object.assign(L2.image, { x: 0, y: p.descender, sx: s, sy: s, angle: 0 })); return; }
  if (r !== 'ok') return; const v = (id) => +document.getElementById(id).value;
  const o = { x: v('imX'), y: v('imY'), sx: v('imSX') / 100 || 1, sy: v('imSY') / 100 || 1, angle: v('imA') || 0, alpha: Math.max(0.05, Math.min(1, v('imO') / 100)), locked: document.getElementById('imL').checked };
  editLayer('Image Settings', (L2) => Object.assign(L2.image, o));
}

// ---------- annotations ----------
const ANNO = [['select', 'Selection', '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M3 1 L3 12 L6 9 L8.5 13 L10 12.2 L7.6 8.3 L11.5 8.3 Z" fill="currentColor"/></svg>'], ['text', 'Text', 'T'], ['arrow', 'Arrow', '↗'], ['circle', 'Circle', '◯'], ['plus', 'Plus', '+'], ['minus', 'Minus', '−']];
/* Griffe der einzeln gewählten Anmerkung: Textbreite rechts, Pfeil-Drehung am Schaft, Kreis-Durchmesser unten */
function annoHandleHit(L, p, s) { const ks = annoSel(); if (ks.length !== 1) return null; const k = ks[0]; const a = (L.annotations || [])[k]; if (!a) return null; const tol = 7 / s;
  if (a.type === 'text') { const ctx = evApi.canvas().getContext('2d'); const B = textBox(ctx, a, s); const hx = a.x + B.w / s, hy = a.y + B.h / 2 / s; if (Math.hypot(p[0] - hx, p[1] - hy) < tol) return { k, kind: 'annoW' }; }
  if (a.type === 'arrow') { const an = (a.angle || 0) * Math.PI / 180; const hx = a.x - Math.cos(an) * 30 / s, hy = a.y - Math.sin(an) * 30 / s; if (Math.hypot(p[0] - hx, p[1] - hy) < tol) return { k, kind: 'annoRot' }; }
  if (a.type === 'circle') { const hy = a.y - (a.width || 50) / 2; if (Math.hypot(p[0] - a.x, p[1] - hy) < tol) return { k, kind: 'annoDia' }; }
  return null; }
function annoHit(L, p, s) { const tol = 8 / s; const as = L.annotations || [];
  for (let k = as.length - 1; k >= 0; k--) { const a = as[k]; const d = Math.hypot(p[0] - a.x, p[1] - a.y);
    if (a.type === 'circle') { const r = (a.width || 50) / 2; if (Math.abs(d - r) < tol || d < tol) return k; }
    else if (a.type === 'text') { const B = textBox(evApi.canvas().getContext('2d'), a, s); const w = B.w / s; if (p[0] >= a.x - tol && p[0] <= a.x + w && p[1] <= a.y + B.h / s + tol && p[1] >= a.y - tol) return k; }
    else if (d < 12 / s) return k; }
  return -1; }
evHooks.activeOver.push((ctx, it, T, L) => {
  // global guides (per master), red like Glyphs
  if (app.settings.showGuides !== false) (((app.font.project.masterGuides || {})[app.master]) || []).forEach((gd, k) => {
    if (!guideShown(gd)) return; /* Bereich der globalen Hilfslinie (Info for Selection) */
    const a = (+gd.angle || 0) * Math.PI / 180, dir = [Math.cos(a), Math.sin(a)]; const A = T([gd.x - dir[0] * 30000, gd.y - dir[1] * 30000]), B = T([gd.x + dir[0] * 30000, gd.y + dir[1] * 30000]), Pc = T([gd.x, gd.y]);
    const on = sel.kind === 'mg' && sel.k === k, hot = (evApi.uiState().drag || {}).gSnap === 'm' + k; ctx.strokeStyle = COL.guideG; ctx.lineWidth = hot ? 2 : on ? 1.4 : 1; /* Handbuch: globale Hilfslinien rot, gewählt = gefüllter Knauf */ ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
    if (gd.locked) drawGuideLock(ctx, Pc[0], Pc[1], COL.guideG); else { ctx.beginPath(); ctx.arc(Pc[0], Pc[1], 3.2, 0, Math.PI * 2); ctx.fillStyle = on ? COL.guideG : '#fff'; ctx.fill(); ctx.stroke(); }
    if (gd.name) { ctx.fillStyle = ctx.strokeStyle; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(gd.name, Pc[0] + 6, Pc[1] - 3); }
  });
  // annotations
  if (app.settings.showAnnotations === false) return;
  (L.annotations || []).forEach((an, k) => {
    const S = T([an.x, an.y]); const on = annoOn(k); const col = on ? '#2f6fdf' : COL.anno; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.5; const sc = curTab().view.s;
    const knob = (x, y) => { ctx.save(); ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 1.4; ctx.stroke(); ctx.restore(); };
    if (an.type === 'text') { const B = textBox(ctx, an, sc); ctx.fillStyle = COL.annoBg; ctx.fillRect(S[0], S[1] - B.h, B.w, B.h); ctx.strokeRect(S[0] + 0.5, S[1] - B.h + 0.5, B.w - 1, B.h - 1); ctx.fillStyle = on ? '#1f4fae' : '#9b1c1c'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; B.ls.forEach((l, i) => ctx.fillText(l || (i === 0 && !an.text ? '…' : ''), S[0] + 6, S[1] - B.h + 3 + TXT_LH * (i + 0.5))); if (on && annoSel().length === 1) knob(S[0] + B.w, S[1] - B.h / 2); }
    else if (an.type === 'arrow') { const a = -(an.angle || 0) * Math.PI / 180; const L1 = 46; const tail = [S[0] - Math.cos(a) * L1, S[1] - Math.sin(a) * L1]; ctx.beginPath(); ctx.moveTo(tail[0], tail[1]); ctx.lineTo(S[0], S[1]); ctx.stroke(); ctx.beginPath(); ctx.moveTo(S[0], S[1]); ctx.lineTo(S[0] - Math.cos(a - 0.45) * 12, S[1] - Math.sin(a - 0.45) * 12); ctx.lineTo(S[0] - Math.cos(a + 0.45) * 12, S[1] - Math.sin(a + 0.45) * 12); ctx.closePath(); ctx.fill(); if (on && annoSel().length === 1) knob(S[0] - Math.cos(a) * 30, S[1] - Math.sin(a) * 30); }
    else if (an.type === 'circle') { const R = T([an.x + (an.width || 50) / 2, an.y]); const rr = Math.abs(R[0] - S[0]); ctx.beginPath(); ctx.arc(S[0], S[1], rr, 0, Math.PI * 2); ctx.stroke(); if (on && annoSel().length === 1) knob(S[0], S[1] + rr); }
    else { ctx.beginPath(); ctx.arc(S[0], S[1], 9, 0, Math.PI * 2); ctx.fillStyle = COL.annoBg; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(S[0] - 5, S[1]); ctx.lineTo(S[0] + 5, S[1]); if (an.type === 'plus') { ctx.moveTo(S[0], S[1] - 5); ctx.lineTo(S[0], S[1] + 5); } ctx.stroke(); }
  });
});
async function editAnnoText(k) {
  const L = activeLayer(); const an = L && (L.annotations || [])[k]; if (!an) return;
  { /* Glyphs 4: Text direkt auf der Fläche, mehrzeilig (Enter = neue Zeile, Strg+Enter/Klick daneben = fertig) */
    const r0 = evApi.canvas().getBoundingClientRect(); const v = curTab().view; const it = evApi.activeItem(); const sx = r0.left + v.ox + (an.x + (it ? it.x : 0)) * v.s, sy = r0.top + v.oy - (an.y + (it ? it.y : 0)) * v.s;
    const ta = document.createElement('textarea'); ta.className = 'annoEd'; ta.value = an.text || ''; ta.style.left = Math.round(sx) + 'px'; ta.style.top = Math.round(sy) + 'px'; if (an.width) ta.style.width = Math.round(an.width * v.s) + 'px'; document.body.appendChild(ta); ta.focus(); ta.select();
    let done = false; const fin = (ok) => { if (done) return; done = true; const val = ta.value; ta.remove(); if (ok && val !== (an.text || '')) editLayer('Edit Annotation', (L2) => { if (L2.annotations[k]) L2.annotations[k].text = val; }); };
    ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); fin(false); } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); fin(true); } });
    ta.addEventListener('blur', () => fin(true)); return; }
  const r = await dialog('Annotation', '<input type="text" id="anTxt" value="' + esc(an.text || '') + '" spellcheck="true" placeholder="Note">', [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; const v = document.getElementById('anTxt').value; editLayer('Edit Annotation', (L2) => { L2.annotations[k].text = v; });
}
/* Bedien-Abgleich P-K01: die Anmerkungs-Palette sitzt dort, wo sonst das Info-Feld steht (unter der aktiven Glyphe) */
function syncAnnoBar(bar) { const ib = document.getElementById('infoBox'); if (!bar || bar.hidden || !ib || !ib.style.top || ib.parentElement !== bar.parentElement) return; bar.style.left = ib.style.left; bar.style.top = ib.style.top; bar.classList.add('atInfo'); }
evHooks.top.push(() => { const bar = document.getElementById('annoBar'); if (bar && !bar.hidden) requestAnimationFrame(() => syncAnnoBar(bar)); });
function annoBar() {
  let bar = document.getElementById('annoBar'); const show = isEdit() && app.tool === 'annotate';
  if (!bar) { const wrap = evApi.canvas() && evApi.canvas().parentElement; if (!wrap || !show) return; bar = document.createElement('div'); bar.id = 'annoBar'; bar.className = 'annoBar'; wrap.appendChild(bar);
    bar.onclick = (e) => { const b = e.target.closest('[data-anno]'); if (!b) return; app.settings.annoType = b.dataset.anno; annoBar(); }; }
  bar.hidden = !show; { const ib = document.getElementById('infoBox'); if (ib) ib.classList.toggle('annoHide', show); } if (!show) return; const cur = app.settings.annoType || 'text';
  /* Handbuch: mit dem Annotation-Werkzeug wird das Info-Feld zur kleinen Anmerkungs-Palette; erstes Symbol = Auswahl */
  syncAnnoBar(bar);
  bar.innerHTML = ANNO.map(([id, lbl, sym]) => '<button data-anno="' + id + '" class="' + (id === cur ? 'on' : '') + '" title="' + lbl + (id === 'select' ? ' (click, Shift-click; Ctrl+A selects all)' : ' annotation') + '">' + sym + '</button>').join('');
}

// ---------- kerning marks, placeholders, group members, measurement line ----------
evHooks.over.push((ctx, S) => {
  const { t, v, items, act, preview } = S; if (preview) return;
  const T = (it, q) => [v.ox + (q[0] + it.x) * v.s, v.oy - (q[1] + it.y) * v.s]; const p = app.font.project;
  if (app.settings.showKerning !== false && t.kern !== false) for (const it of items) { if (it.nl || !it.kern) continue;
    const a = T(it, [0, p.descender]), b = T(it, [-it.kern, p.ascender]); const c = it.kern < 0 ? COL.neg : COL.pos;
    ctx.fillStyle = c + '0.13)'; ctx.fillRect(Math.min(a[0], b[0]), b[1], Math.abs(b[0] - a[0]), a[1] - b[1]);
    ctx.fillStyle = c + '0.9)'; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(fmt(it.kern), (a[0] + b[0]) / 2, a[1] + 3); }
  for (const it of items) { if (!it.ph) continue; const a = T(it, [0, p.descender]), b = T(it, [it.w, p.descender]); ctx.strokeStyle = 'rgba(47,111,223,0.7)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a[0], a[1] + 14); ctx.lineTo(b[0], b[1] + 14); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = 'rgba(47,111,223,0.85)'; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText('Placeholder', (a[0] + b[0]) / 2, a[1] + 17); }
  measureLine(ctx, S);
});
function membersOf(side, grp) { return app.font.glyphs.filter((g) => (side === 'L' ? g.leftGroup : g.rightGroup) === grp).map((g) => g.name); }
/* Handbuch „Show Group Members“: im Hintergrund, nur für die aktuelle Glyphe und die davor – bei der aktuellen die Mitglieder ihrer LINKEN
   Gruppe (am linken Rand), bei der vorigen die ihrer RECHTEN Gruppe (an deren rechtem Rand) */
evHooks.activeUnder.push((ctx, it, T, L) => {
  if (!app.settings.showGroups || !it || !L) return; const t = curTab(); const p = app.font.project;
  const prevName = t && t.text && t.active > 0 ? t.text[t.active - 1] : null; const prev = prevName && prevName !== '\n' && app.font.glyph(prevName) ? prevName : null;
  ctx.save(); ctx.lineWidth = 1;
  const show = (name, side, x0, w0, col) => { const g = app.font.glyph(name); if (!g) return; const grp = side === 'L' ? g.leftGroup : g.rightGroup; if (!grp) return; const ms = membersOf(side, grp).filter((n) => n !== name);
    for (const n of ms) { const fp = app.font.flatPaths(n, app.master); const w = (app.font.layer(n, app.master) || { width: 0 }).width; const dx = side === 'L' ? x0 : x0 + w0 - w;
      ctx.beginPath(); for (const P of fp) tracePath(ctx, P, (q) => T([q[0] + dx, q[1]])); ctx.fillStyle = col.replace(/[\d.]+\)$/, '0.06)'); ctx.fill('nonzero'); ctx.strokeStyle = col; ctx.stroke(); }
    const S0 = T([side === 'L' ? x0 : x0 + w0, p.ascender]); ctx.fillStyle = col.replace(/[\d.]+\)$/, '0.95)'); ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = side === 'L' ? 'left' : 'right'; ctx.textBaseline = 'bottom';
    ctx.fillText((side === 'L' ? 'Left group' : 'Right group') + ' @' + grp + ' (' + (ms.length + 1) + ')', S0[0], S0[1] - (side === 'L' ? 14 : 27)); };
  show(it.name, 'L', 0, L.width, 'rgba(47,111,223,0.45)');
  if (prev) { const PL = app.font.layer(prev, app.master); if (PL) { const kern = it.kern || 0; show(prev, 'R', -kern - PL.width, PL.width, 'rgba(26,158,117,0.5)'); } }
  ctx.restore();
});
// horizontal line × outline: x positions where the line at height y crosses the paths
function crossings(paths, y) {
  const xs = [];
  for (const P of paths) { const n = P.pts.length; if (!n) continue; const segs = P.closed ? n : n - 1;
    for (let i = 0; i < segs; i++) { const A = P.pts[i], B = P.pts[(i + 1) % n]; const c = [A.a, A.r, B.l, B.a];
      const Y = (t) => { const u = 1 - t; return u * u * u * c[0][1] + 3 * u * u * t * c[1][1] + 3 * u * t * t * c[2][1] + t * t * t * c[3][1] - y; };
      const X = (t) => { const u = 1 - t; return u * u * u * c[0][0] + 3 * u * u * t * c[1][0] + 3 * u * t * t * c[2][0] + t * t * t * c[3][0]; };
      const N = 24; let t0 = 0, y0 = Y(0);
      for (let k = 1; k <= N; k++) { const t1 = k / N, y1 = Y(t1);
        if (y0 === 0 && k === 1) xs.push(X(0));
        if ((y0 < 0 && y1 >= 0) || (y0 > 0 && y1 <= 0)) { let lo = t0, hi = t1; for (let m = 0; m < 30; m++) { const mid = (lo + hi) / 2; if ((Y(lo) < 0) === (Y(mid) < 0)) lo = mid; else hi = mid; } xs.push(X((lo + hi) / 2)); }
        t0 = t1; y0 = y1; } } }
  xs.sort((a, b) => a - b); return xs.filter((x, i) => i === 0 || x - xs[i - 1] > 0.05);
}
/* Glyphs: Kanten, die in einer anderen Form liegen (Überlappungen), zählen beim Messen nicht und erscheinen hellgrau.
   Eine Kreuzung liegt innen, wenn links und rechts davon Fläche ist (Nonzero-Regel wie beim Füllen). */
const ovCtx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
function splitOverlap(paths, y, xs) {
  if (!ovCtx || xs.length < 3) return { xs, gray: [] };
  const P2 = new Path2D(); for (const P of paths) { if (!P.closed || P.pts.length < 2) continue; const n = P.pts.length; P2.moveTo(P.pts[0].a[0], P.pts[0].a[1]); for (let i = 1; i <= n; i++) { const A = P.pts[i - 1], B = P.pts[i % n]; P2.bezierCurveTo(A.r[0], A.r[1], B.l[0], B.l[1], B.a[0], B.a[1]); } P2.closePath(); }
  const inside = (x) => ovCtx.isPointInPath(P2, x, y, 'nonzero'); const e = 0.6; const keep = [], gray = [];
  for (const x of xs) (inside(x - e) && inside(x + e) ? gray : keep).push(x);
  return { xs: keep, gray };
}
function pill(ctx, txt, x, y, bg, fg) { ctx.font = UI; const w = ctx.measureText(txt).width + 8; ctx.fillStyle = bg; ctx.fillRect(x - w / 2, y - 8, w, 16); ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x, y); }
function measureLine(ctx, S) {
  const { v, items, act } = S; if (!act) return;
  const live = app.tool === 'measure' && mouse && !(evApi.uiState().toolActive);
  if (live) app.settings.measureY = Math.round(mouse[1]);
  /* Handbuch: Messlinie im Textmodus (View › Show Measurement Line); Höhe per Strg+Alt-Klick/-Ziehen oder mit dem Messwerkzeug */
  if (!live && !(app.settings.showMeasure === true && app.tool === 'text')) return; /* HS3-054 Handbuch: Messmodus wird über View › Show Measurement Line eingeschaltet (Standard aus) */
  if (app.settings.measureY == null) { const pj = app.font.project; const m = (pj.masters || []).find((x) => x.name === app.master) || {}; app.settings.measureY = Math.round(+(m.xHeight ?? pj.xHeight ?? 500) / 2); }
  const y = app.settings.measureY; const sy = v.oy - (y + act.y) * v.s;
  ctx.strokeStyle = 'rgba(26,158,117,0.75)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, Math.round(sy) + 0.5); ctx.lineTo(S.W, Math.round(sy) + 0.5); ctx.stroke();
  const line = items.filter((it) => !it.nl && !it.missing && it.y === act.y);
  line.forEach((it, idx) => {
    const fp = app.font.flatPaths(it.name, app.master); const so = splitOverlap(fp, y, crossings(fp, y)); const xs = so.xs; const X = (x) => v.ox + (x + it.x) * v.s;
    for (const x of so.gray) { ctx.beginPath(); ctx.arc(X(x), sy, 2.6, 0, Math.PI * 2); ctx.fillStyle = 'rgba(160,168,180,0.7)'; ctx.fill(); }
    if (xs.length) {
      pill(ctx, fmt(xs[0]), (X(0) + X(xs[0])) / 2, sy - 11, 'rgba(255,255,255,0.9)', '#5e646d');
      pill(ctx, fmt(it.w - xs[xs.length - 1]), (X(it.w) + X(xs[xs.length - 1])) / 2, sy - 11, 'rgba(255,255,255,0.9)', '#5e646d');
      for (let i = 0; i < xs.length - 1; i++) { const d = xs[i + 1] - xs[i]; if (d * v.s < 18) continue; const ink = i % 2 === 0; pill(ctx, fmt(d), (X(xs[i]) + X(xs[i + 1])) / 2, sy + 11, ink ? '#1a9e75' : 'rgba(221,245,236,0.95)', ink ? '#fff' : '#12634b'); }
      for (const x of xs) { ctx.beginPath(); ctx.arc(X(x), sy, 2.6, 0, Math.PI * 2); ctx.fillStyle = '#1a9e75'; ctx.fill(); } }
    const nx = line[idx + 1]; if (nx && nx.kern) pill(ctx, (nx.kern > 0 ? '+' : '') + fmt(nx.kern), v.ox + (nx.x - nx.kern / 2) * v.s, sy + 28, nx.kern < 0 ? COL.neg + '0.9)' : COL.pos + '0.9)', '#fff');
  });
}

// ---------- rulers ----------
const RW = 16;
evHooks.top.push((ctx, S) => {
  if (!app.settings.showRulers || S.preview) return; const { v, act, W, H } = S; const ox = act ? v.ox + act.x * v.s : v.ox, oy = act ? v.oy - act.y * v.s : v.oy;
  ctx.fillStyle = '#eef3fb'; ctx.fillRect(0, 0, W, RW); ctx.fillRect(0, 0, RW, H); ctx.strokeStyle = '#c9d6ec'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, RW + 0.5); ctx.lineTo(W, RW + 0.5); ctx.moveTo(RW + 0.5, 0); ctx.lineTo(RW + 0.5, H); ctx.stroke();
  const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000]; const step = steps.find((s) => s * v.s >= 50) || 5000; const minor = step / (String(step)[0] === '2' ? 4 : 5);
  ctx.font = '9px system-ui, sans-serif'; ctx.fillStyle = '#6b7a93'; ctx.strokeStyle = '#9fb0cc'; ctx.beginPath();
  for (let u = Math.floor((RW - ox) / v.s / minor) * minor; ox + u * v.s < W; u += minor) { const x = Math.round(ox + u * v.s) + 0.5; if (x < RW) continue; const big = Math.abs(u / step - Math.round(u / step)) < 1e-6; ctx.moveTo(x, big ? 4 : 11); ctx.lineTo(x, RW); if (big) { ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(String(Math.round(u)), x + 2, 1); } }
  for (let u = Math.floor((oy - H) / v.s / minor) * minor; oy - u * v.s > RW; u += minor) { const y = Math.round(oy - u * v.s) + 0.5; if (y > H) continue; const big = Math.abs(u / step - Math.round(u / step)) < 1e-6; ctx.moveTo(big ? 4 : 11, y); ctx.lineTo(RW, y); if (big) { ctx.save(); ctx.translate(2, y - 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(String(Math.round(u)), 0, 0); ctx.restore(); } }
  ctx.stroke(); ctx.fillStyle = '#eef3fb'; ctx.fillRect(0, 0, RW, RW);
  if (drag && drag.kind === 'ruler' && drag.cur) { ctx.strokeStyle = drag.alt ? COL.guideG : 'rgba(26,150,140,0.85)'; ctx.setLineDash([4, 3]); ctx.beginPath(); if (drag.h) { ctx.moveTo(0, drag.curS[1]); ctx.lineTo(W, drag.curS[1]); } else { ctx.moveTo(drag.curS[0], 0); ctx.lineTo(drag.curS[0], H); } ctx.stroke(); ctx.setLineDash([]); }
});

// ---------- pointer handling (runs before the edit view's own handlers) ----------
function screenPt(e) { const r = evApi.canvas().getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
function guideDist(g, p) { const a = (+g.angle || 0) * Math.PI / 180; return Math.abs(-(p[0] - g.x) * Math.sin(a) + (p[1] - g.y) * Math.cos(a)); }
function onDown(e) {
  if (!isEdit() || e.button !== 0 || evApi.uiState().space) return;
  const sp = screenPt(e); const act = evApi.activeItem();
  if (app.settings.showRulers && (sp[0] < RW || sp[1] < RW) && act) { stop(e); drag = { kind: 'ruler', h: sp[1] < RW && sp[0] >= RW, cur: null }; return; }
  if (!act) return; const p = evApi.local(e); const L = activeLayer(); if (!L) return; const s = curTab().view.s;
  if (app.tool === 'annotate') { stop(e); const hh = annoHandleHit(L, p, s);
    if (hh) { drag = { kind: hh.kind, k: hh.k, start: p, before: snapshotLayer(activeGlyphName(), app.master), orig: { ...L.annotations[hh.k] }, name: activeGlyphName(), master: app.master }; return; }
    const k = annoHit(L, p, s);
    if (k >= 0) { if (e.shiftKey) { const ks = new Set(annoSel()); if (ks.has(k)) ks.delete(k); else ks.add(k); sel.kind = ks.size ? 'anno' : null; sel.ks = ks; sel.k = ks.size ? [...ks][0] : null; changed('view'); return; }
      if (!annoOn(k)) { sel.kind = 'anno'; sel.k = k; sel.ks = new Set([k]); } const ks = annoSel(); drag = { kind: 'anno', k, ks, start: p, before: snapshotLayer(activeGlyphName(), app.master), origs: ks.map((j) => ({ ...L.annotations[j] })), orig: { ...L.annotations[k] }, name: activeGlyphName(), master: app.master }; changed('view'); return; }
    const type = app.settings.annoType || 'text'; if (type === 'select') { if (sel.kind) { clearSel(); changed('view'); } return; } const before = snapshotLayer(activeGlyphName(), app.master);
    (L.annotations = L.annotations || []).push({ type, x: Math.round(p[0]), y: Math.round(p[1]), ...(type === 'text' ? { text: '' } : {}), ...(type === 'circle' ? { width: 60 } : {}), ...(type === 'arrow' ? { angle: 45 } : {}) });
    sel.kind = 'anno'; sel.k = L.annotations.length - 1; sel.ks = new Set([sel.k]); drag = { kind: 'annoNew', k: sel.k, start: p, before, name: activeGlyphName(), master: app.master }; changed('layer'); return; }
  if (app.tool !== 'select') { clearSel(); return; }
  const h = evApi.hitAt(e); if (h) { if (sel.kind) { clearSel(); changed('view'); } return; }
  const tol = 6 / s; const mg = (app.font.project.masterGuides || {})[app.master] || [];
  const gk = app.settings.showGuides !== false ? mg.findIndex((g) => guideShown(g) && !g.locked && guideDist(g, p) < tol) /* Handbuch: gesperrte Hilfslinien sind nicht wählbar */ : -1;
  if (gk >= 0) { stop(e); app.sel.clear(); sel.kind = 'mg'; sel.k = gk; const g0 = mg[gk]; const far = Math.hypot(p[0] - (+g0.x || 0), p[1] - (+g0.y || 0)) * s > 14 && !g0.lockAngle && !e.altKey; /* außerhalb des Knopfs: drehen (Handbuch) */
    if (!g0.locked) drag = { kind: 'mg', k: gk, start: p, orig: { ...g0 }, before: snapshotFont(), rot: far, a0: +g0.angle || 0, m0: Math.atan2(p[1] - (+g0.y || 0), p[0] - (+g0.x || 0)) }; changed('sel'); return; }
  const im = L.image; const el = im && imageEl(im);
  if (im && imgShown(L) && inPoly(p, imageCorners(im, el))) {
    if (im.locked) { if (sel.kind) { clearSel(); changed('view'); } return; }
    stop(e); app.sel.clear(); sel.kind = 'img'; drag = { kind: 'img', start: p, orig: { x: im.x, y: im.y }, before: snapshotLayer(activeGlyphName(), app.master), name: activeGlyphName(), master: app.master }; changed('sel'); return; }
  if (sel.kind) { clearSel(); changed('view'); }
}
function stop(e) { e.stopImmediatePropagation(); e.preventDefault(); try { evApi.canvas().setPointerCapture(e.pointerId); } catch (_) {} }
function onMove(e) {
  if (!isEdit()) return; const act = evApi.activeItem(); if (act) mouse = evApi.local(e);
  if (!drag) { if (app.tool === 'measure') changed('view'); return; }
  e.stopImmediatePropagation(); const p = mouse; const L = activeLayer();
  if (drag.kind === 'ruler') { drag.cur = p; drag.curS = screenPt(e); drag.alt = e.altKey; changed('view'); return; }
  if (!L || !p) return; const dx = p[0] - drag.start[0], dy = p[1] - drag.start[1];
  if (drag.kind === 'anno') { (drag.ks || [drag.k]).forEach((j, i) => { const a = L.annotations[j], o = (drag.origs || [drag.orig])[i]; if (a && o) { a.x = Math.round(o.x + dx); a.y = Math.round(o.y + dy); } }); drag.moved = true; }
  if (drag.kind === 'annoW') { const a = L.annotations[drag.k]; a.width = Math.max(30, Math.round(p[0] - a.x)); drag.moved = true; }
  if (drag.kind === 'annoRot') { const a = L.annotations[drag.k]; a.angle = Math.round(Math.atan2(a.y - p[1], a.x - p[0]) * 1800 / Math.PI) / 10; drag.moved = true; }
  if (drag.kind === 'annoDia') { const a = L.annotations[drag.k]; a.width = Math.max(10, Math.round(2 * Math.hypot(p[0] - a.x, p[1] - a.y))); drag.moved = true; }
  if (drag.kind === 'annoNew') { const a = L.annotations[drag.k]; if (a.type === 'arrow') { if (Math.hypot(dx, dy) > 3 / curTab().view.s) { a.x = Math.round(p[0]); a.y = Math.round(p[1]); a.angle = Math.round(Math.atan2(dy, dx) * 1800 / Math.PI) / 10; } } else if (a.type === 'circle') a.width = Math.max(10, Math.round(2 * Math.hypot(dx, dy))); }
  if (drag.kind === 'mg' && drag.rot) { const g = app.font.project.masterGuides[app.master][drag.k]; let a = drag.a0 + (Math.atan2(p[1] - (+g.y || 0), p[0] - (+g.x || 0)) - drag.m0) * 180 / Math.PI; if (e.shiftKey) a = Math.round(a / 90) * 90; g.angle = Math.round((((a % 180) + 180) % 180) * 100) / 100; drag.moved = true; }
  else if (drag.kind === 'mg') { const g = app.font.project.masterGuides[app.master][drag.k]; let nx = drag.orig.x + dx, ny = drag.orig.y + dy; drag.ptSnap = null;
    if (app.settings.guidePointSnap !== false && !e.ctrlKey) { /* juju 22.12.: auch globale Hilfslinien rasten an Punkten ein */ const ang = ((+g.angle || 0) * Math.PI) / 180; const n = [-Math.sin(ang), Math.cos(ang)]; const tol = 14 / curTab().view.s; let best = null;
      for (const P of L.paths || []) for (const q of P.pts) { const dist = (q.a[0] - nx) * n[0] + (q.a[1] - ny) * n[1]; if (Math.abs(dist) <= tol && (!best || Math.abs(dist) < Math.abs(best.dist))) best = { dist, p: q.a }; }
      if (best) { nx += n[0] * best.dist; ny += n[1] * best.dist; drag.ptSnap = best.p; } }
    g.x = best0(nx, drag.ptSnap, rg); g.y = best0(ny, drag.ptSnap, rg); drag.moved = true; }
  if (drag.kind === 'img') { L.image.x = rg(drag.orig.x + dx); L.image.y = rg(drag.orig.y + dy); drag.moved = true; }
  changed('view');
}
const best0 = (v, snapped, rg) => (snapped ? Math.round(v * 100) / 100 : rg(v)); /* eingerastet: nicht wieder aufs Raster runden */
function onUp(e) {
  if (!drag) return; e.stopImmediatePropagation(); const d = drag; drag = null; const L = activeLayer();
  if (d.kind === 'ruler') { const sp = screenPt(e); if (!d.cur || sp[0] < RW || sp[1] < RW || !L) { changed('view'); return; }
    const g = d.h ? { x: 0, y: rg(d.cur[1]), angle: 0 } : { x: rg(d.cur[0]), y: 0, angle: 90 };
    if (e.altKey) editFont('Add Global Guide', () => { const p = app.font.project; p.masterGuides = p.masterGuides || {}; (p.masterGuides[app.master] = p.masterGuides[app.master] || []).push(g); });
    else editLayer('Add Guide', (L2) => { (L2.guides = L2.guides || []).push(g); });
    toast((e.altKey ? 'Global guide' : 'Guide') + (d.h ? ' at y = ' + g.y : ' at x = ' + g.x) + (e.altKey ? ' (all glyphs of this master)' : ' · hold Alt when dropping for a global guide'), 'ok', 2500); return; }
  if (d.kind === 'annoNew') { recordLayer('Add Annotation', d.name, d.master, d.before); changed('layer'); if (L.annotations[d.k] && L.annotations[d.k].type === 'text') editAnnoText(d.k); return; }
  if (d.kind === 'anno' || d.kind === 'img' || d.kind === 'annoW' || d.kind === 'annoRot' || d.kind === 'annoDia') { if (d.moved) recordLayer(d.kind === 'img' ? 'Move Image' : d.kind === 'anno' ? 'Move Annotation' : 'Edit Annotation', d.name, d.master, d.before); changed('layer'); return; }
  if (d.kind === 'mg') { if (d.moved) recordFont(d.rot ? 'Rotate Global Guide' : 'Move Global Guide', d.before); changed('font'); }
}
function onDbl(e) {
  if (!isEdit() || !evApi.activeItem()) return; const L = activeLayer(); if (!L) return; const p = evApi.local(e); const s = curTab().view.s;
  if (app.tool === 'annotate' || app.tool === 'select') { const k = annoHit(L, p, s); if (k >= 0 && L.annotations[k].type === 'text') { e.stopImmediatePropagation(); editAnnoText(k); return; } }
  if (app.tool !== 'select' || evApi.hitAt(e)) return;
  if (sel.kind === 'mg') { e.stopImmediatePropagation(); if (e.altKey) { editGlobalGuide(sel.k); return; } /* Handbuch: Doppelklick dreht um 90°, Alt+Doppelklick = Werte-Dialog (wie lokale Linien) */ const k = sel.k; editFont('Rotate Global Guide', () => { const g = app.font.project.masterGuides[app.master][k]; if (g && !g.lockAngle) g.angle = (((+g.angle || 0) + 90) % 180 + 180) % 180; }); return; }
  const im = L.image; if (im && imgShown(L) && inPoly(p, imageCorners(im, imageEl(im)))) { e.stopImmediatePropagation(); imageSettings(); }
}
async function editGlobalGuide(k) {
  const g = ((app.font.project.masterGuides || {})[app.master] || [])[k]; if (!g) return;
  const n = (id, lbl, v) => '<label>' + lbl + '</label><input type="number" id="' + id + '" value="' + fmt(v) + '">';
  const r = await dialog('Global Guide', '<div class="ocGrid">' + n('ggX', 'X', g.x) + n('ggY', 'Y', g.y) + n('ggA', 'Angle °', g.angle || 0) + '<label>Name</label><input type="text" id="ggN" value="' + esc(g.name || '') + '"><label>Glyphs</label><input type="text" id="ggF" spellcheck="false" placeholder="all glyphs" title="Show this guide only in glyphs that match, like a Smart Filter, e.g. case == &quot;upper&quot; or name BEGINSWITH &quot;a&quot;" value="' + esc(g.filter || '') + '"></div><label class="chk"><input type="checkbox" id="ggL"' + (g.locked ? ' checked' : '') + '> Locked</label><div class="hint">Global guides show in every glyph of this master, or only in the glyphs that match the rule.</div>',
    [{ label: 'Make Local', value: 'local' }, { label: 'Delete', value: 'del' }, { label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]);
  if (r === 'del') { editFont('Delete Global Guide', () => app.font.project.masterGuides[app.master].splice(k, 1)); clearSel(); return; }
  if (r === 'local') { toLocal(k); return; }
  if (r !== 'ok') return; const v = (id) => document.getElementById(id).value;
  editFont('Edit Global Guide', () => { const g2 = app.font.project.masterGuides[app.master][k]; const num = (id, old) => { const t = v(id).trim(); const x = parseFloat(t); return t === '' || isNaN(x) ? +old || 0 : x; }; /* Text statt Zahl: alter Wert bleibt */ g2.x = num('ggX', g2.x); g2.y = num('ggY', g2.y); g2.angle = ((num('ggA', g2.angle) % 180) + 180) % 180; const nm = v('ggN').trim(); if (nm) g2.name = nm; else delete g2.name; if (document.getElementById('ggL').checked) g2.locked = true; else delete g2.locked; const fl = v('ggF').trim(); if (fl && !predicateError(fl)) g2.filter = fl; else delete g2.filter; });
  { const fl = v('ggF').trim(); if (fl && predicateError(fl)) toast('Glyph rule not understood: ' + predicateError(fl), 'warn'); }
}
function toLocal(k) {
  const name = activeGlyphName(); const g = ((app.font.project.masterGuides || {})[app.master] || [])[k]; if (!g || !name) return;
  editFont('Make Guide Local', (f) => { f.project.masterGuides[app.master].splice(k, 1); const L = f.layer(name, app.master); (L.guides = L.guides || []).push({ ...g }); }); clearSel();
}
// Path › Make Guide Global / Local: selected local guides → global; a selected global guide → local guide of this glyph
function toggleGlobal() {
  if (sel.kind === 'mg') return toLocal(sel.k);
  const L = activeLayer(); const ks = [...app.sel].filter((k) => k[0] === 'g').map((k) => +k.split(':')[1]).sort((a, b) => b - a);
  if (!L || !ks.length) return toast('Select a guide first (click on it with the Select tool).', 'info', 2500);
  const name = activeGlyphName();
  editFont('Make Guide Global', (f) => { const L2 = f.layer(name, app.master); const p = f.project; p.masterGuides = p.masterGuides || {}; const arr = p.masterGuides[app.master] = p.masterGuides[app.master] || [];
    for (const k of ks) { const g = L2.guides[k]; if (!g) continue; arr.push({ ...g }); L2.guides.splice(k, 1); } });
  app.sel.clear(); toast(ks.length + ' guide' + (ks.length > 1 ? 's are' : ' is') + ' now global (red): visible in every glyph of this master.', 'ok', 3000);
}
/* Rechtsklick auf eine gewählte globale Hilfslinie: Make Guide Local (Handbuch) */
hooks.ctx.push((d, ids) => (d.where !== 'font' && isEdit() && sel.kind === 'mg' ? ['guideGlobal'] : ids));
/* HS3-220: im Kontextmenü zwei Einträge wie Glyphs – „Make Global Guide“ bzw. „Make Local Guide“ statt eines Umschalters (nach den übrigen Haken eingehängt) */
setTimeout(() => { cmd('guideMakeGlobal', 'Path', 'Make Global Guide', '', () => toggleGlobal(), { hidden: true, syn: 'guide global master' }); cmd('guideMakeLocal', 'Path', 'Make Local Guide', '', () => toggleGlobal(), { hidden: true, syn: 'guide local' });
  hooks.ctx.push((d, ids) => (Array.isArray(ids) && ids.includes('guideGlobal') ? ids.map((x) => (x === 'guideGlobal' ? (sel.kind === 'mg' ? 'guideMakeLocal' : 'guideMakeGlobal') : x)) : ids)); }, 0);
function onKey(e) {
  { const ae = document.activeElement; const typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA');
    if (!typing && isEdit() && app.tool === 'annotate') { const L = activeLayer();
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'a' || e.key === 'A')) { e.stopImmediatePropagation(); e.preventDefault(); const n = (L && L.annotations || []).length; sel.kind = n ? 'anno' : null; sel.ks = new Set([...Array(n).keys()]); sel.k = n ? 0 : null; app.sel.clear(); changed('view'); return; } /* Handbuch: Select All = alle Anmerkungen */
      if (/^Arrow/.test(e.key) && annoSel().length && L) { e.stopImmediatePropagation(); e.preventDefault(); const st = (e.ctrlKey || e.metaKey) ? 100 : e.shiftKey ? 10 : 1; const dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0, dy = e.key === 'ArrowUp' ? st : e.key === 'ArrowDown' ? -st : 0; const ks = annoSel(); editLayer('Move Annotation', (L2) => { for (const j of ks) { const a = L2.annotations[j]; if (a) { a.x += dx; a.y += dy; } } }); return; } } }
  if (!sel.kind || !isEdit() || !(e.key === 'Delete' || e.key === 'Backspace') || app.tool === 'text') return;
  const ae = document.activeElement; if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) return;
  e.stopImmediatePropagation(); e.preventDefault(); const k = sel.k, kind = sel.kind; const ks = annoSel().sort((a, b) => b - a); clearSel();
  if (kind === 'anno') editLayer('Delete Annotation', (L) => { for (const j of ks) L.annotations.splice(j, 1); if (!L.annotations.length) delete L.annotations; });
  else if (kind === 'mg') editFont('Delete Global Guide', () => app.font.project.masterGuides[app.master].splice(k, 1));
  else if (kind === 'img') editLayer('Remove Image', (L) => { delete L.image; });
}

// ---------- placeholder ----------
export function addPlaceholder() {
  const t = curTab(); if (!t || t.type !== 'edit') return toast('Open an edit tab first.', 'info');
  if (!t.ph) t.ph = app.phGlyph || activeGlyphName() || 'n';
  if (app.tool === 'text') insertText([PH]); else { t.text.splice(t.active + 1, 0, PH); t.active += 1; t.cursor = t.active + 1; changed('text'); }
  toast('Placeholder added. It shows the glyph you pick with Show Next/Previous Glyph (End/Home) or select in the font view.', 'ok', 4000);
}
let lastFontSel = '';
onChange(() => { // a single glyph selected in the font view → placeholders show it
  if (sel.kind === 'anno' || sel.kind === 'img') { const L = activeLayer(); if (!L || (sel.kind === 'anno' && !(L.annotations || [])[sel.k]) || (sel.kind === 'img' && !L.image)) clearSel(); }
  if (app.fontSel && app.fontSel.size === 1) { const n = [...app.fontSel][0]; if (n !== lastFontSel) { lastFontSel = n; app.phGlyph = n; for (const t of app.tabs || []) if (t.type === 'edit' && t.text.includes(PH)) t.ph = n; } }
  annoBar();
});

// ---------- info box: lock = kerning exception for this glyph ----------
/* side 'l'/'r' = Ausnahme für die eigene Glyphe; 'lo' = Ausnahme für die linke Nachbar-Glyphe (Glyphs: Schloss links vom linken Kern-Wert) */
function lockInfo(side0) {
  const other0 = side0 === 'lo'; const side = other0 ? 'l' : side0;
  const t = curTab(); const name = activeGlyphName(); if (!t || !name) return null; const o = nameAt(t, t.active + (side === 'l' ? -1 : 1)); const g = app.font.glyph(name), og = o && app.font.glyph(o); if (!g || !og || o === '\n') return null;
  if (other0) { const L = o, R = g.leftGroup ? '@' + g.leftGroup : name; const e = (app.font.project.kerning || []).find((k) => k.left === L && k.right === R); return { possible: !!og.rightGroup, locked: !!(og.rightGroup && e), L, R, left: o, right: name }; }
  const mine = side === 'l' ? g.leftGroup : g.rightGroup; const other = side === 'l' ? (og.rightGroup ? '@' + og.rightGroup : o) : (og.leftGroup ? '@' + og.leftGroup : o);
  const [L, R] = side === 'l' ? [other, name] : [name, other];
  const e = (app.font.project.kerning || []).find((k) => k.left === L && k.right === R);
  return { possible: !!mine, locked: !!(mine && e), L, R, left: side === 'l' ? o : name, right: side === 'l' ? name : o };
}
function toggleLock(side) {
  const li = lockInfo(side); if (!li) return; if (!li.possible) return toast('This glyph has no kerning group on that side, so its kerning is always its own.', 'info', 3000);
  const ms = app.font.masters;
  editFont(li.locked ? 'Remove Kerning Exception' : 'Kerning Exception', (f) => { const p = f.project; p.kerning = p.kerning || [];
    const i = p.kerning.findIndex((k) => k.left === li.L && k.right === li.R);
    if (li.locked) { if (i >= 0) p.kerning.splice(i, 1); return; }
    const mv = {}; for (const m of ms) mv[m] = kernValue(f, li.left, li.right, m); p.kerning.push({ left: li.L, right: li.R, value: mv[ms[0]] || 0, mv }); });
}
const LOCK = (on) => '<svg viewBox="0 0 12 12" width="11" height="11"><rect x="2" y="5.2" width="8" height="5.6" rx="1" fill="' + (on ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.1"/><path d="M4 5.2V3.8a2 2 0 0 1 4 0' + (on ? 'V5.2' : 'V3.4') + '" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>';
function decorateInfo() {
  const box = document.getElementById('infoBox'); if (!box || box.hidden) return;
  for (const side of ['lo', 'l', 'r']) { const inp = box.querySelector('#ib_k' + side[0]); if (!inp) continue; let b = box.querySelector('[data-klock="' + side + '"]'); const li = lockInfo(side);
    if (!b) { b = document.createElement('button'); b.className = 'ib-lock'; b.dataset.klock = side; inp.after(b); inp.classList.add(side === 'l' ? 'hasLock' : 'hasLockL'); inp.parentElement.classList.add('ib-rel'); }
    b.style.left = (side === 'lo' ? inp.offsetLeft + 1 : side === 'r' ? inp.offsetLeft + 1 : inp.offsetLeft + inp.offsetWidth - 15) + 'px'; b.style.top = (inp.offsetTop + Math.max(0, (inp.offsetHeight - 14) / 2)) + 'px';
    const st = (li && li.locked ? 1 : 0) + ':' + (li && li.possible ? 1 : 0); if (b.dataset.st === st) continue; b.dataset.st = st;
    b.innerHTML = LOCK(li && li.locked); b.classList.toggle('on', !!(li && li.locked)); b.disabled = !li; b.classList.toggle('na', !!(li && !li.possible));
    b.title = !li ? 'No neighbour on this side' : !li.possible ? 'No kerning group on this side: the kerning is always just for this glyph' : li.locked ? 'Exception: this pair keeps its own kerning (click to use the group kerning again)' : side === 'lo' ? 'Uses group kerning – click to make an exception for the glyph on the left' : 'Uses group kerning – click to make an exception for this glyph'; }
}
function initInfoLocks() {
  const box = document.getElementById('infoBox'); if (!box) return;
  new MutationObserver(() => decorateInfo()).observe(box, { childList: true, subtree: false });
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-klock]'); if (b) { e.stopPropagation(); toggleLock(b.dataset.klock); } }, true);
}

export function initEditExtras() {
  /* Handbuch: gesperrte Hilfslinie – Rechtsklick auf das Schloss › Unlock Guide (lokal und global) */
  hooks.ctx.push((d, ids) => { if (d.where === 'font' || curTab().type !== 'edit') return ids; const p = ctxPoint(); const L = activeLayer(); if (!p || !L) return ids; const s = (curTab().view || {}).s || 1; const tol = 8 / s;
    const lk = (L.guides || []).findIndex((g) => g.locked && Math.hypot(g.x - p[0], g.y - p[1]) < tol); const mg = (app.font.project.masterGuides || {})[app.master] || []; const gk = mg.findIndex((g) => g.locked && Math.hypot(g.x - p[0], g.y - p[1]) < tol);
    if (ids.some((x) => x && x.label === 'Unlock Guide')) return ids; /* HS3-219: nur ein Eintrag */
    if (lk >= 0) return [{ label: 'Unlock Guide', run: () => editLayer('Unlock Guide', (L2) => { if (L2.guides[lk]) delete L2.guides[lk].locked; }) }, '-'].concat(ids);
    if (gk >= 0) return [{ label: 'Unlock Guide', run: () => editFont('Unlock Guide', (F) => { const g = F.project.masterGuides[app.master][gk]; if (g) delete g.locked; }) }, '-'].concat(ids);
    return ids; });
  setTimeout(() => hooks.ctx.push(imageCtx), 20); /* nach der Glyphs-Reihenfolge (ctxmenu.js) */
  const cv = evApi.canvas(); if (!cv) return setTimeout(initEditExtras, 100);
  cv.addEventListener('pointerdown', onDown, true); cv.addEventListener('pointermove', onMove, true); cv.addEventListener('pointerup', onUp, true); cv.addEventListener('dblclick', onDbl, true);
  cv.addEventListener('pointerleave', () => { if (app.tool === 'measure') { mouse = null; changed('view'); } });
  { let mdrag = false; const setY = (e) => { const q = evApi.local(e); if (q) { app.settings.measureY = Math.round(q[1]); changed('view'); } };
    cv.addEventListener('pointerdown', (e) => { if (!isEdit() || app.tool !== 'text' || !e.ctrlKey || !e.altKey || e.button !== 0 || !evApi.activeItem()) return; e.preventDefault(); e.stopImmediatePropagation(); mdrag = true; setY(e); }, true);
    cv.addEventListener('pointermove', (e) => { if (mdrag) { e.stopImmediatePropagation(); setY(e); } }, true);
    window.addEventListener('pointerup', () => { if (mdrag) { mdrag = false; saveSettings(); } }, true); }
  window.addEventListener('keydown', onKey, true);
  /* FT3-199: auch PDF, TIFF und PSD (Dateityp ist beim Ziehen oft leer – dann zählt die Endung) */
  const isImg = dropIsImage;
  cv.addEventListener('dragover', (e) => { if ([...(e.dataTransfer.items || [])].some((i) => i.kind === 'file' && ((i.type || '').startsWith('image/') || i.type === 'application/pdf' || !i.type))) { e.preventDefault(); e.stopPropagation(); } }, true);
  cv.addEventListener('drop', (e) => { const f = [...(e.dataTransfer.files || [])].find(isImg); if (!f || !isEdit()) return; e.preventDefault(); e.stopImmediatePropagation(); addImageFile(f); }, true);
  initInfoLocks(); annoBar();
}
export { readURL, imgSize };
if (typeof window !== 'undefined') window.__ffImgShown = imgShown;
export { toggleGlobal, pickImage, editGlobalGuide, crossings, toggleLock, lockInfo, imageEl, imageCorners };

// ---------- Messhilfslinien (wie Glyphs „Measurement Guide“): Abstände zwischen allen Schnittpunkten entlang der Hilfslinie ----------
function guideCrossings(paths, gd) {
  const a = (+gd.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const R = (q) => { const dx = q[0] - gd.x, dy = q[1] - gd.y; return [dx * c + dy * s, -dx * s + dy * c]; };
  const rp = paths.map((P) => ({ closed: P.closed, pts: P.pts.map((q) => ({ a: R(q.a), l: R(q.l), r: R(q.r) })) }));
  return crossings(rp, 0).map((t) => [gd.x + t * c, gd.y + t * s, t]);
}
export function drawMeasureGuide(ctx, gd, paths, T) {
  const xs = guideCrossings(paths, gd); if (xs.length < 2) return;
  for (let i = 0; i < xs.length - 1; i++) { const A = T(xs[i]), B = T(xs[i + 1]); if (Math.hypot(B[0] - A[0], B[1] - A[1]) < 18) continue; const ink = i % 2 === 0;
    pill(ctx, fmt(xs[i + 1][2] - xs[i][2]), (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, ink ? '#1a9e75' : 'rgba(221,245,236,0.95)', ink ? '#fff' : '#12634b'); }
  for (const q of xs) { const P = T(q); ctx.beginPath(); ctx.arc(P[0], P[1], 2.6, 0, Math.PI * 2); ctx.fillStyle = '#1a9e75'; ctx.fill(); }
}
evHooks.activeOver.push((ctx, it, T, L) => {
  if (app.settings.showGuides === false || !L) return; const paths = app.font.flatPaths(it.name, app.master);
  for (const gd of (L.guides || [])) if (gd.measure) drawMeasureGuide(ctx, gd, paths, T);
  for (const gd of (((app.font.project.masterGuides || {})[app.master]) || [])) if (gd.measure && guideShown(gd)) drawMeasureGuide(ctx, gd, paths, T);
});
if (typeof window !== 'undefined') window.__ffMeasure = { crossings, splitOverlap };

/* Handbuch: auch eine gewählte globale Hilfslinie zeigt im Info-Feld X, Y, Winkel und Namen */
{ const prevI = hooks.infoSel, prevC = hooks.infoSelChange;
  const ggOf = () => (sel.kind === 'mg' && app.font ? ((app.font.project.masterGuides || {})[app.master] || [])[sel.k] : null);
  const fld = (id, lbl, v, tip) => '<label class="ib-f" title="' + tip + '"><span>' + lbl + '</span><input id="' + id + '" value="' + esc(v) + '" spellcheck="false"></label>';
  hooks.infoSel = () => { const pre = prevI ? prevI() : ''; const g = ggOf(); if (!g) return pre;
    return pre + '<div class="ib-head"><span>Global Guide</span></div><div class="ib-row c2">' + fld('ib_ggx', 'X', fmt(+g.x || 0), 'Position of the guide knob (all glyphs of this master)') + fld('ib_ggy', 'Y', fmt(+g.y || 0), 'Position of the guide knob (all glyphs of this master)') + fld('ib_ggang', '∠', fmt(+g.angle || 0) + '°', 'Angle in degrees') + '<label class="ib-f wide" title="Name of the guide"><span>Name</span><input id="ib_ggname" value="' + esc(g.name || '') + '" spellcheck="false"></label></div>'; };
  hooks.infoSelChange = (id, v) => { if (prevC && prevC(id, v)) return true; if (!/^ib_gg(x|y|ang|name)$/.test(id) || !ggOf()) return false; const k = sel.k;
    editFont('Edit Global Guide', () => { const g = app.font.project.masterGuides[app.master][k]; if (!g) return; const n = parseFloat(String(v).replace(',', '.').replace('°', ''));
      if (id === 'ib_ggname') { if (v) g.name = v; else delete g.name; } else if (!isNaN(n)) { if (id === 'ib_ggx') g.x = n; else if (id === 'ib_ggy') g.y = n; else g.angle = ((n % 180) + 180) % 180; } });
    changed('sel'); return true; }; }
