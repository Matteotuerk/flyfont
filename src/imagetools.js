// Ductus – Bilder in der Edit-Ansicht wie im Handbuch (Manipulating Images): Rahmengriffe zum Skalieren, Strg+Alt-Ziehen eines Griffs schneidet zu,
// Rotate-/Scale-Werkzeug wirken auf das gewählte Bild, Pfeiltasten verschieben (1/10/100), Info-Feld mit X, Y, B, H, Drehung, Schloss.
import { app, changed, curTab, activeGlyphName, activeLayer, snapshotLayer, recordLayer, editLayer, hooks } from './app.js';
import { evHooks, evApi, draw as drawEdit } from './editview.js';
import { sel, cropOf, imageEl, imageCorners, toImagePx, imageSettings } from './editextras.js';
import { toolOrigin, tempMeasureFrom } from './tools.js';
import { tauri } from './winapp.js';
const toolNow = () => tempMeasureFrom() || app.tool; /* Strg+Alt schaltet vorübergehend auf Messen: Bild-Griffe gelten trotzdem */

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isEdit = () => { const t = curTab(); return t && t.type === 'edit'; };
const r2 = (v) => Math.round(v * 100) / 100;
const curImage = () => { if (!isEdit() || sel.kind !== 'img') return null; const L = activeLayer(); return L && L.image ? L.image : null; };
/* sichtbarer Bereich des Bilds in Bildpixeln (Zuschnitt beachtet) */
function pxBox(im) { const el = imageEl(im); const w = el ? el.naturalWidth : 100, h = el ? el.naturalHeight : 100; const cr = el && cropOf(im); if (!cr) return [0, 0, w, h]; return [Math.max(0, cr[0]), Math.max(0, cr[1]), Math.min(w, cr[0] + cr[2]), Math.min(h, cr[1] + cr[3])]; }
const g2 = (im, u, v) => { const a = (im.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [im.x + c * u * im.sx - s * v * im.sy, im.y + s * u * im.sx + c * v * im.sy]; };
/* 8 Griffe: Ecken und Kantenmitten in Bildpixeln; fx/fy = welche Richtung der Griff verändert */
function knobs(im) { const [x0, y0, x1, y1] = pxBox(im); const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
  return [[x0, y0, -1, -1], [xm, y0, 0, -1], [x1, y0, 1, -1], [x1, ym, 1, 0], [x1, y1, 1, 1], [xm, y1, 0, 1], [x0, y1, -1, 1], [x0, ym, -1, 0]].map(([u, v, fx, fy]) => ({ u, v, fx, fy })); }
function drawKnobs(ctx) {
  const im = curImage(); if (!im || im.locked || toolNow() !== 'select') return; const it = evApi.activeItem(); if (!it) return;
  ctx.save(); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 1.2;
  for (const k of knobs(im)) { const S = evApi.toScreen(g2(im, k.u, k.v), it); ctx.fillRect(S[0] - 3.5, S[1] - 3.5, 7, 7); ctx.strokeRect(S[0] - 3.5, S[1] - 3.5, 7, 7); }
  ctx.restore();
}
let drag = null;
function knobAt(im, e) { const it = evApi.activeItem(); if (!it) return -1; const r = evApi.canvas().getBoundingClientRect(); const m = [e.clientX - r.left, e.clientY - r.top];
  return knobs(im).findIndex((k) => { const S = evApi.toScreen(g2(im, k.u, k.v), it); return Math.abs(S[0] - m[0]) <= 6 && Math.abs(S[1] - m[1]) <= 6; }); }
function begin(kind, e, extra) { drag = { kind, start: evApi.local(e), orig: JSON.parse(JSON.stringify(activeLayer().image)), before: snapshotLayer(activeGlyphName(), app.master), name: activeGlyphName(), moved: false, ...extra }; e.preventDefault(); e.stopImmediatePropagation(); try { evApi.canvas().setPointerCapture(e.pointerId); } catch (x) { /* */ } }
function onDown(e) {
  if (e.button !== 0 || e.target !== evApi.canvas()) return; const im = curImage(); if (!im || im.locked) return;
  if (toolNow() === 'select') { const k = knobAt(im, e); if (k < 0) return; begin(e.ctrlKey && e.altKey ? 'crop' : 'scale', e, { k }); return; }
  if (app.tool === 'rotate' || app.tool === 'scale') { if (app.sel.size) return; const [x0, y0, x1, y1] = pxBox(im); const o = toolOrigin() || g2(im, (x0 + x1) / 2, (y0 + y1) / 2); begin(app.tool === 'rotate' ? 'rot' : 'scl', e, { o }); }
}
function apply(e) {
  const L = activeLayer(); const im = L && L.image; if (!im || !drag) return; const p = evApi.local(e); const o = drag.orig;
  if (drag.kind === 'scale' || drag.kind === 'crop') {
    const K = knobs(o)[drag.k]; const q = toImagePx(o, p);
    if (drag.kind === 'crop') { const el = imageEl(o); const W = el ? el.naturalWidth : 100, H = el ? el.naturalHeight : 100; let [x0, y0, x1, y1] = pxBox(o);
      if (K.fx < 0) x0 = Math.max(0, Math.min(q[0], x1 - 1)); if (K.fx > 0) x1 = Math.min(W, Math.max(q[0], x0 + 1)); if (K.fy < 0) y0 = Math.max(0, Math.min(q[1], y1 - 1)); if (K.fy > 0) y1 = Math.min(H, Math.max(q[1], y0 + 1));
      im.crop = '{{' + Math.round(x0) + ', ' + Math.round(y0) + '}, {' + Math.round(x1 - x0) + ', ' + Math.round(y1 - y0) + '}}'; drag.moved = true; changed('view'); return; }
    const [x0, y0, x1, y1] = pxBox(o); const A = e.altKey ? { u: (x0 + x1) / 2, v: (y0 + y1) / 2 } : { u: K.fx < 0 ? x1 : K.fx > 0 ? x0 : (x0 + x1) / 2, v: K.fy < 0 ? y1 : K.fy > 0 ? y0 : (y0 + y1) / 2 };
    let kx = K.fx ? (q[0] - A.u) / ((K.u - A.u) || 1) : 1, ky = K.fy ? (q[1] - A.v) / ((K.v - A.v) || 1) : 1;
    if (e.shiftKey) { const k = K.fx && K.fy ? Math.max(Math.abs(kx), Math.abs(ky)) : K.fx ? Math.abs(kx) : Math.abs(ky); kx = Math.sign(kx || 1) * k; ky = Math.sign(ky || 1) * k; }
    if (Math.abs(kx) < 0.01 || Math.abs(ky) < 0.01) return; const GA = g2(o, A.u, A.v); im.sx = o.sx * kx; im.sy = o.sy * ky;
    const a = (o.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); im.x = r2(GA[0] - (c * A.u * im.sx - s * A.v * im.sy)); im.y = r2(GA[1] - (s * A.u * im.sx + c * A.v * im.sy)); im.sx = Math.round(im.sx * 10000) / 10000; im.sy = Math.round(im.sy * 10000) / 10000;
    drag.moved = true; changed('view'); return;
  }
  const O = drag.o; const d0 = [drag.start[0] - O[0], drag.start[1] - O[1]], d1 = [p[0] - O[0], p[1] - O[1]];
  if (!drag.moved && Math.hypot(p[0] - drag.start[0], p[1] - drag.start[1]) * curTab().view.s < 4) return; drag.moved = true;
  if (drag.kind === 'rot') { let da = Math.atan2(d1[1], d1[0]) - Math.atan2(d0[1], d0[0]); if (e.shiftKey) da = Math.round(da / (Math.PI / 2)) * (Math.PI / 2); const c = Math.cos(da), s = Math.sin(da);
    im.angle = r2((o.angle || 0) + da * 180 / Math.PI); im.x = r2(O[0] + (o.x - O[0]) * c - (o.y - O[1]) * s); im.y = r2(O[1] + (o.x - O[0]) * s + (o.y - O[1]) * c); changed('view'); return; }
  let kx = Math.abs(d0[0]) > 2 ? d1[0] / d0[0] : 1, ky = Math.abs(d0[1]) > 2 ? d1[1] / d0[1] : 1; if (e.shiftKey || (o.angle || 0) % 360) { const k = Math.hypot(...d1) / (Math.hypot(...d0) || 1); kx = ky = k; }
  im.sx = Math.round(o.sx * kx * 10000) / 10000; im.sy = Math.round(o.sy * ky * 10000) / 10000; im.x = r2(O[0] + (o.x - O[0]) * kx); im.y = r2(O[1] + (o.y - O[1]) * ky); changed('view');
}
function onMove(e) { if (!drag) return; e.stopImmediatePropagation(); apply(e); }
function onUp(e) { if (!drag) return; e.stopImmediatePropagation(); const d = drag; drag = null; if (d.moved) recordLayer({ scale: 'Scale Image', crop: 'Crop Image', rot: 'Rotate Image', scl: 'Scale Image' }[d.kind], d.name, app.master, d.before); changed('layer'); }
function onKey(e) {
  if (!/^Arrow/.test(e.key) || e.altKey) return; const im = curImage(); if (!im || im.locked || app.sel.size) return; const ae = document.activeElement; if (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) return;
  e.preventDefault(); e.stopImmediatePropagation(); const st = e.ctrlKey || e.metaKey ? 100 : e.shiftKey ? 10 : 1;
  const dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0, dy = e.key === 'ArrowUp' ? st : e.key === 'ArrowDown' ? -st : 0;
  editLayer('Move Image', (L) => { if (L.image) { L.image.x = r2(L.image.x + dx); L.image.y = r2(L.image.y + dy); } });
}
/* Info-Feld: X, Y, Breite, Höhe (Einheiten), Drehung, Pfeil (Bild-Einstellungen), Schloss */
function imgInfo() {
  const im = curImage(); if (!im) return ''; const [x0, y0, x1, y1] = pxBox(im); const W = (x1 - x0) * Math.abs(im.sx), H = (y1 - y0) * Math.abs(im.sy); const P = g2(im, x0, y0);
  const f = (id, l, v, t) => '<label class="ib-f" title="' + esc(t) + '"><span>' + l + '</span><input id="' + id + '" value="' + esc(String(r2(v))) + '"' + (im.locked ? ' disabled' : '') + '></label>';
  return '<div class="ib-head"><span>Image</span><span class="ib-sc"><button class="ib-imgOpen" title="Show the image file in Explorer (in the browser: image settings) – ' + esc(im.path || '') + '">→</button><button class="ib-imgLock' + (im.locked ? ' on' : '') + '" title="' + (im.locked ? 'Unlock the image' : 'Lock the image (cannot be selected or moved)') + '">' + (im.locked ? '🔒︎' : '🔓︎') + '</button></span></div>' +
    '<div class="ib-row c3">' + f('ibimg_x', 'X', P[0], 'X position') + f('ibimg_y', 'Y', P[1], 'Y position') + f('ibimg_a', '↻', im.angle || 0, 'Rotation in degrees (counterclockwise)') + f('ibimg_w', 'W', W, 'Width in units') + f('ibimg_h', 'H', H, 'Height in units') + '</div>';
}
function imgInfoChange(id, v) {
  const m = /^ibimg_(\w)$/.exec(id); if (!m) return false; const n = parseFloat(String(v).replace(',', '.')); if (isNaN(n)) return true;
  editLayer('Image', (L) => { const im = L.image; if (!im) return; const [x0, y0, x1, y1] = pxBox(im); const P = g2(im, x0, y0);
    if (m[1] === 'x') im.x = r2(im.x + n - P[0]); else if (m[1] === 'y') im.y = r2(im.y + n - P[1]); else if (m[1] === 'a') im.angle = n;
    else if (m[1] === 'w' && n > 0) { const k = n / ((x1 - x0) * Math.abs(im.sx) || 1); im.sx *= k; if (app.settings.ibLock !== false) im.sy *= k; const Q = g2(im, x0, y0); im.x = r2(im.x + P[0] - Q[0]); im.y = r2(im.y + P[1] - Q[1]); }
    else if (m[1] === 'h' && n > 0) { const k = n / ((y1 - y0) * Math.abs(im.sy) || 1); im.sy *= k; if (app.settings.ibLock !== false) im.sx *= k; const Q = g2(im, x0, y0); im.x = r2(im.x + P[0] - Q[0]); im.y = r2(im.y + P[1] - Q[1]); } });
  return true;
}
export function registerImageTools() {
  evHooks.top.push((ctx) => drawKnobs(ctx));
  window.addEventListener('pointerdown', onDown, true); window.addEventListener('pointermove', onMove, true); window.addEventListener('pointerup', onUp, true);
  window.addEventListener('keydown', onKey, true);
  const prevI = hooks.infoSel, prevC = hooks.infoSelChange;
  hooks.infoSel = () => (prevI ? prevI() : '') + imgInfo(); hooks.infoSelChange = (id, v) => (prevC && prevC(id, v)) || imgInfoChange(id, v);
  document.addEventListener('click', (e) => { if (e.target.closest('.ib-imgOpen')) { const im = curImage(); const T = tauri(); if (T && im && /^([A-Za-z]:[\\/]|\/)/.test(im.path || '')) { T('reveal_path', { path: im.path }).catch(() => imageSettings()); return; } imageSettings(); return; } /* Handbuch: Pfeil zeigt die Bilddatei im Explorer (Windows-App) */ if (e.target.closest('.ib-imgLock')) { editLayer('Lock Image', (L) => { if (L.image) { if (L.image.locked) delete L.image.locked; else L.image.locked = true; } }); } }, true);
  window.__ffImg = { knobs: () => { const im = curImage(); return im ? knobs(im).map((k) => g2(im, k.u, k.v)) : null; }, redraw: drawEdit };
}
