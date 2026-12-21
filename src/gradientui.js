// Ductus – Farbverläufe in Ebenen mit voller Farbe bearbeiten (Handbuch F134): Art (einfarbig, linear, radial), Farbstopps,
// Start-/Endpunkt als Knöpfe in der Edit-Ansicht ziehen. Format wie Glyphs: attr.gradient = { colors: [[(r,g,b,a), pos]…], start: [x,y], end: [x,y], type: 'circle' (radial) }
// Start/Ende relativ zum Rahmen aller Pfade der Ebene (0…1), so liest es auch der Export (colorfont.js fullContours).
import { app, activeLayer, editLayer } from './app.js';
import { evHooks, evApi, draw as drawEdit } from './editview.js';
import { extraKind, glyphsRGBA } from './colorfont.js';

const hexOf = (c) => (glyphsRGBA(c) || { hex: '#000000' }).hex;
const rgbaOf = (hex, a = 255) => { const h = hex.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), a]; };
export function fullLayer() { const L = activeLayer(); return L && app.subLayer && extraKind(L) === 'full' && L.editable !== false ? L : null; }
function selIdx(L) { const out = new Set(); for (const k of app.sel) { const x = k.split(':'); if (x[0] === 'n' && L.paths[+x[1]]) out.add(+x[1]); } return out.size ? [...out] : L.paths.map((_, i) => i); }
function frame(L) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const P of L.paths || []) for (const q of P.pts) { x0 = Math.min(x0, q.a[0]); y0 = Math.min(y0, q.a[1]); x1 = Math.max(x1, q.a[0]); y1 = Math.max(y1, q.a[1]); } return isFinite(x0) ? { x0, y0, w: (x1 - x0) || 1, h: (y1 - y0) || 1 } : null; }
const gradOf = (L) => { const P = L.paths[selIdx(L)[0]]; return P && P.attr && P.attr.gradient ? P.attr.gradient : null; };
function setGrad(label, fn) { const L = fullLayer(); if (!L) return; const idx = selIdx(L); editLayer(label, (L2) => { for (const i of idx) { const P = L2.paths[i]; if (!P) continue; P.attr = { ...(P.attr || {}) }; fn(P.attr, P); } }); }

// Zeilen für die Palette „Color Layers“ (unter der Füllfarbe)
export function gradientRows(L) {
  const G = gradOf(L); const type = G ? (G.type === 'circle' ? 'radial' : 'linear') : 'solid';
  let h = '<div class="prow clGrad"><span>Fill type</span><select data-gr="type"><option value="solid"' + (type === 'solid' ? ' selected' : '') + '>Solid</option><option value="linear"' + (type === 'linear' ? ' selected' : '') + '>Linear Gradient</option><option value="radial"' + (type === 'radial' ? ' selected' : '') + '>Radial Gradient</option></select></div>';
  if (G) { h += (G.colors || []).map((c, i) => '<div class="prow clGrad"><span>Stop ' + (i + 1) + '</span><input type="color" data-gr="col" data-i="' + i + '" value="' + hexOf(c[0]) + '"><input type="number" min="0" max="100" data-gr="pos" data-i="' + i + '" value="' + Math.round((+c[1] || 0) * 100) + '" title="Position %"><button class="pbtn" data-gr="del" data-i="' + i + '" title="Remove stop"' + ((G.colors || []).length <= 2 ? ' disabled' : '') + '>×</button></div>').join('');
    h += '<div class="prow"><button class="pbtn" data-gr="add">+ Stop</button><span class="muted" style="font-size:11px">Drag the round (start) and square (end) knobs in the glyph.</span></div>'; }
  return h;
}
function onEvent(e) {
  const el = e.target.closest('[data-gr]'); if (!el) return; const k = el.dataset.gr, i = +el.dataset.i; const L = fullLayer(); if (!L) return;
  if (e.type === 'change' && k === 'type') { const v = el.value; setGrad('Fill Type', (a) => {
      if (v === 'solid') { const g = a.gradient; if (g && g.colors && g.colors[0]) a.fillColor = g.colors[0][0]; delete a.gradient; return; }
      const base = a.gradient || { colors: [[a.fillColor || [0, 0, 0, 255], 0], [[255, 255, 255, 255], 1]], start: [0, 0.5], end: [1, 0.5] }; const g = JSON.parse(JSON.stringify(base));
      if (v === 'radial') { g.type = 'circle'; g.start = [0.5, 0.5]; } else delete g.type; a.gradient = g; }); return; }
  if (e.type === 'change' && (k === 'col' || k === 'pos')) { const val = el.value; setGrad('Gradient Stop', (a) => { const g = a.gradient; if (!g || !g.colors[i]) return; if (k === 'col') g.colors[i][0] = rgbaOf(val, (glyphsRGBA(g.colors[i][0]) || { a: 1 }).a * 255 | 0 || 255); else g.colors[i][1] = Math.max(0, Math.min(100, +val || 0)) / 100; g.colors.sort((x, y) => x[1] - y[1]); }); return; }
  if (e.type === 'click' && k === 'add') { setGrad('Add Gradient Stop', (a) => { const g = a.gradient; if (!g) return; const c = g.colors; let best = 0; for (let j = 0; j < c.length - 1; j++) if (c[j + 1][1] - c[j][1] > c[best + 1][1] - c[best][1]) best = j; c.splice(best + 1, 0, [c[best][0].slice ? c[best][0].slice() : c[best][0], (c[best][1] + c[best + 1][1]) / 2]); }); return; }
  if (e.type === 'click' && k === 'del') { setGrad('Remove Gradient Stop', (a) => { const g = a.gradient; if (g && g.colors.length > 2) g.colors.splice(i, 1); }); }
}
// Knöpfe in der Edit-Ansicht
let drag = null;
function knobs() { const L = fullLayer(); if (!L) return null; const G = gradOf(L); const F = frame(L); if (!G || !F) return null; const at = (q) => [F.x0 + F.w * (+q[0] || 0), F.y0 + F.h * (+q[1] || 0)]; return { L, G, F, s: at(G.start || [0, 0]), e: at(G.end || [1, 1]) }; }
function drawKnobs(ctx) {
  const K = knobs(); if (!K) return; const it = evApi.activeItem(); if (!it) return; const S = (p) => evApi.toScreen(p, it); const a = S(K.s), b = S(K.e);
  ctx.save(); ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 3]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(a[0], a[1], 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillRect(b[0] - 5, b[1] - 5, 10, 10); ctx.strokeRect(b[0] - 5, b[1] - 5, 10, 10); ctx.restore();
}
function onDown(e) {
  if (e.button !== 0) return; const K = knobs(); if (!K) return; const it = evApi.activeItem(); if (!it) return; const r = evApi.canvas().getBoundingClientRect(); const m = [e.clientX - r.left, e.clientY - r.top];
  for (const [w, p] of [['start', K.s], ['end', K.e]]) { const q = evApi.toScreen(p, it); if (Math.hypot(q[0] - m[0], q[1] - m[1]) <= 8) { drag = { w, F: K.F, idx: selIdx(K.L), cur: null }; e.preventDefault(); e.stopImmediatePropagation(); evApi.canvas().setPointerCapture(e.pointerId); return; } }
}
function onMove(e) { if (!drag) return; e.stopImmediatePropagation(); const p = evApi.local(e); const F = drag.F; drag.cur = [Math.round((p[0] - F.x0) / F.w * 1000) / 1000, Math.round((p[1] - F.y0) / F.h * 1000) / 1000];
  const L = fullLayer(); if (L) for (const i of drag.idx) { const P = L.paths[i]; if (P && P.attr && P.attr.gradient) P.attr.gradient[drag.w] = drag.cur.slice(); } drawEdit(); }
function onUp(e) { if (!drag) return; e.stopImmediatePropagation(); const d = drag; drag = null; if (!d.cur) return; const L = fullLayer(); if (!L) return; setGrad('Move Gradient', (a) => { if (a.gradient) a.gradient[d.w] = d.cur.slice(); }); }
export function initGradientUI() {
  let wired = null; const wire = () => { const cv = evApi.canvas(); if (!cv || wired === cv) return; wired = cv; cv.addEventListener('pointerdown', onDown, true); cv.addEventListener('pointermove', onMove, true); cv.addEventListener('pointerup', onUp, true); };
  evHooks.top.push((ctx) => { wire(); drawKnobs(ctx); });
  const sb = document.getElementById('sidebar'); if (sb) { sb.addEventListener('click', onEvent); sb.addEventListener('change', onEvent); }
  window.__ffGrad = { knobs: () => { const K = knobs(); return K && { s: K.s, e: K.e }; } };
}
