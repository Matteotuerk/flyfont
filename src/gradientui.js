// Ductus – Farbverläufe in Ebenen mit voller Farbe bearbeiten (Handbuch F134): Art (einfarbig, linear, radial), Farbstopps,
// Start-/Endpunkt als Knöpfe in der Edit-Ansicht ziehen. Format wie Glyphs: attr.gradient = { colors: [[(r,g,b,a), pos]…], start: [x,y], end: [x,y], type: 'circle' (radial) }
// Start/Ende relativ zum Rahmen aller Pfade der Ebene (0…1), so liest es auch der Export (colorfont.js fullContours).
import { app, activeLayer, editLayer, changed } from './app.js';
import { evHooks, evApi, draw as drawEdit } from './editview.js';
import { extraKind, glyphsRGBA } from './colorfont.js';

const hexOf = (c) => (glyphsRGBA(c) || { hex: '#000000' }).hex;
const rgbaOf = (hex, a = 255) => { const h = hex.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), a]; };
export function fullLayer() { const L = activeLayer(); return L && app.subLayer && extraKind(L) === 'full' && L.editable !== false ? L : null; }
function selIdx(L) { const out = new Set(); for (const k of app.sel) { const x = k.split(':'); if (x[0] === 'n' && L.paths[+x[1]]) out.add(+x[1]); } return out.size ? [...out] : L.paths.map((_, i) => i); }
function frame(L) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const P of L.paths || []) for (const q of P.pts) { x0 = Math.min(x0, q.a[0]); y0 = Math.min(y0, q.a[1]); x1 = Math.max(x1, q.a[0]); y1 = Math.max(y1, q.a[1]); } return isFinite(x0) ? { x0, y0, w: (x1 - x0) || 1, h: (y1 - y0) || 1 } : null; }
const gradOf = (L) => { const P = L.paths[selIdx(L)[0]]; return P && P.attr && P.attr.gradient ? P.attr.gradient : null; };
function setGrad(label, fn) { const L = fullLayer(); if (!L) return; const idx = selIdx(L); editLayer(label, (L2) => { for (const i of idx) { const P = L2.paths[i]; if (!P) continue; P.attr = { ...(P.attr || {}) }; fn(P.attr, P); } }); }

// Zeilen für den Abschnitt „Gradient“ (Handbuch): zwei Symbole linear/radial, Verlaufsbalken mit Knöpfen unten;
// Klick auf den Balken = neuer Stopp an dieser Stelle, Knopf anklicken = Farbe, Knopf vom Balken wegziehen = Stopp entfernen (FT3-113–115)
let curStop = 0;
const css = (c) => { const k = glyphsRGBA(c) || { hex: '#000000', a: 1 }; const h = k.hex.replace('#', ''); return 'rgba(' + [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',') + ',' + k.a + ')'; };
const GI = { linear: '<svg width="22" height="14" viewBox="0 0 22 14"><defs><linearGradient id="giL"><stop offset="0" stop-color="#22314f"/><stop offset="1" stop-color="#fff"/></linearGradient></defs><rect x=".5" y=".5" width="21" height="13" rx="2" fill="url(#giL)" stroke="#9fb3d6"/></svg>',
  radial: '<svg width="22" height="14" viewBox="0 0 22 14"><defs><radialGradient id="giR"><stop offset="0" stop-color="#22314f"/><stop offset="1" stop-color="#fff"/></radialGradient></defs><rect x=".5" y=".5" width="21" height="13" rx="2" fill="url(#giR)" stroke="#9fb3d6"/></svg>' };
export function gradientRows(L) {
  const G = gradOf(L); if (!G) return ''; const type = G.type === 'circle' ? 'radial' : 'linear'; const cs = G.colors || []; if (curStop >= cs.length) curStop = 0;
  const bg = 'linear-gradient(90deg,' + cs.map((c) => css(c[0]) + ' ' + Math.round((+c[1] || 0) * 1000) / 10 + '%').join(',') + ')';
  let h = '<div class="prow grTypes">' + ['linear', 'radial'].map((t) => '<button class="stkSeg' + (t === type ? ' on' : '') + '" data-gr="type" data-v="' + t + '" title="' + (t === 'linear' ? 'Linear gradient' : 'Radial gradient') + '">' + GI[t] + '</button>').join('') + '</div>';
  h += '<div class="grWrap"><div class="grBar" data-gr="bar" title="Click to add a color stop" style="background:' + bg + ', repeating-conic-gradient(#dfe6f2 0 25%, #fff 0 50%) 0 0 / 8px 8px"></div><div class="grKnobs">' +
    cs.map((c, i) => '<span class="grKnob' + (i === curStop ? ' on' : '') + '" data-gr="knob" data-i="' + i + '" style="left:' + ((+c[1] || 0) * 100) + '%" title="Stop ' + (i + 1) + ' – click to edit, drag sideways to move, drag away to remove"><i style="background:' + css(c[0]) + '"></i></span>').join('') + '</div></div>';
  const c0 = cs[curStop]; if (c0) { const k = glyphsRGBA(c0[0]) || { hex: '#000000', a: 1 };
    h += '<div class="prow grStop"><span class="atSw"><input type="color" data-gr="col" data-i="' + curStop + '" value="' + k.hex + '"></span><input class="atA" type="number" min="0" max="100" data-gr="alpha" data-i="' + curStop + '" value="' + Math.round(k.a * 100) + '" title="Opacity %"><span class="muted">at</span><input class="atA" type="number" min="0" max="100" data-gr="pos" data-i="' + curStop + '" value="' + Math.round((+c0[1] || 0) * 100) + '" title="Position %"><span class="muted">%</span></div>'; }
  return h;
}
function onEvent(e) {
  const el = e.target.closest('[data-gr]'); if (!el) return; const k = el.dataset.gr, i = +el.dataset.i; const L = fullLayer(); if (!L) return;
  if (e.type === 'click' && k === 'type') { const v = el.dataset.v; setGrad('Gradient Type', (a) => { if (!a.gradient) return; const g = JSON.parse(JSON.stringify(a.gradient)); if (v === 'radial') { g.type = 'circle'; if (!g.start) g.start = [0.5, 0.5]; } else { delete g.type; g.start = g.start || [0, 0.5]; g.end = g.end || [1, 0.5]; } a.gradient = g; }); return; }
  if (e.type === 'change' && (k === 'col' || k === 'alpha' || k === 'pos')) { const val = el.value; setGrad('Gradient Stop', (a) => { const g = a.gradient; if (!g || !g.colors[i]) return; const cur = glyphsRGBA(g.colors[i][0]) || { hex: '#000000', a: 1 };
      if (k === 'col') g.colors[i][0] = rgbaOf(val, Math.round(cur.a * 255)); else if (k === 'alpha') g.colors[i][0] = rgbaOf(cur.hex, Math.round(Math.max(0, Math.min(100, +val || 0)) * 2.55)); else { g.colors[i][1] = Math.max(0, Math.min(100, +val || 0)) / 100; const st = g.colors[i]; g.colors.sort((x, y) => x[1] - y[1]); curStop = g.colors.indexOf(st); } }); }
}
/* Farbe an einer Stelle des Verlaufs (für neue Stopps) */
function colorAt(cs, t) { const s = cs.slice().sort((x, y) => x[1] - y[1]); if (t <= s[0][1]) return s[0][0]; const last = s[s.length - 1]; if (t >= last[1]) return last[0];
  for (let j = 0; j < s.length - 1; j++) if (t >= s[j][1] && t <= s[j + 1][1]) { const u = (t - s[j][1]) / ((s[j + 1][1] - s[j][1]) || 1); const A = glyphsRGBA(s[j][0]) || { hex: '#000000', a: 1 }, B = glyphsRGBA(s[j + 1][0]) || { hex: '#000000', a: 1 };
    const a = rgbaOf(A.hex, A.a * 255), b = rgbaOf(B.hex, B.a * 255); return a.map((v, q) => Math.round(v + (b[q] - v) * u)); } return last[0]; }
let kd = null;
function onPointer(e) {
  if (e.type === 'pointerdown') { const el = e.target.closest('[data-gr="knob"],[data-gr="bar"]'); if (!el || e.button !== 0) return; const L = fullLayer(); const G = L && gradOf(L); if (!G) return; e.preventDefault();
    const bar = el.closest('.grWrap').querySelector('.grBar').getBoundingClientRect();
    if (el.dataset.gr === 'bar') { const t = Math.max(0, Math.min(1, (e.clientX - bar.left) / bar.width)); const tt = Math.round(t * 1000) / 1000; setGrad('Add Gradient Stop', (a) => { const g = a.gradient; if (!g) return; const st = [colorAt(g.colors, tt), tt]; g.colors.push(st); g.colors.sort((x, y) => x[1] - y[1]); curStop = g.colors.indexOf(st); }); return; }
    kd = { i: +el.dataset.i, x0: e.clientX, y0: e.clientY, bar, el, moved: false }; curStop = kd.i; el.setPointerCapture && el.setPointerCapture(e.pointerId); return; }
  if (!kd) return;
  if (e.type === 'pointermove') { const dx = e.clientX - kd.x0, dy = e.clientY - kd.y0; if (Math.abs(dx) + Math.abs(dy) > 3) kd.moved = true; if (!kd.moved) return; const t = Math.max(0, Math.min(1, (e.clientX - kd.bar.left) / kd.bar.width));
    kd.el.style.left = t * 100 + '%'; kd.el.classList.toggle('away', Math.abs(e.clientY - (kd.bar.top + kd.bar.height / 2)) > 30); return; }
  if (e.type === 'pointerup' || e.type === 'pointercancel') { const d = kd; kd = null; if (!d.moved) { changed('sel'); return; }
    const away = Math.abs(e.clientY - (d.bar.top + d.bar.height / 2)) > 30; const t = Math.round(Math.max(0, Math.min(1, (e.clientX - d.bar.left) / d.bar.width)) * 1000) / 1000;
    setGrad(away ? 'Remove Gradient Stop' : 'Move Gradient Stop', (a) => { const g = a.gradient; if (!g || !g.colors[d.i]) return; if (away) { if (g.colors.length > 2) { g.colors.splice(d.i, 1); curStop = 0; } return; } const st = g.colors[d.i]; st[1] = t; g.colors.sort((x, y) => x[1] - y[1]); curStop = g.colors.indexOf(st); }); }
}
// Knöpfe in der Edit-Ansicht
let drag = null;
function knobs() { const L = fullLayer(); if (!L) return null; const G = gradOf(L); const F = frame(L); if (!G || !F) return null; const at = (q) => [F.x0 + F.w * (+q[0] || 0), F.y0 + F.h * (+q[1] || 0)]; return { L, G, F, s: at(G.start || [0, 0]), e: at(G.end || [1, 1]) }; }
function drawKnobs(ctx) {
  const K = knobs(); if (!K) return; const it = evApi.activeItem(); if (!it) return; const S = (p) => evApi.toScreen(p, it); const a = S(K.s), b = S(K.e);
  const radial = K.G.type === 'circle'; /* Handbuch: radial = ein Knopf für den Ursprung (FT3-117) */
  ctx.save(); ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 1.5; if (!radial) { ctx.setLineDash([5, 3]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]); }
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(a[0], a[1], 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); if (!radial) { ctx.fillRect(b[0] - 5, b[1] - 5, 10, 10); ctx.strokeRect(b[0] - 5, b[1] - 5, 10, 10); } ctx.restore();
}
function onDown(e) {
  if (e.button !== 0) return; const K = knobs(); if (!K) return; const it = evApi.activeItem(); if (!it) return; const r = evApi.canvas().getBoundingClientRect(); const m = [e.clientX - r.left, e.clientY - r.top];
  for (const [w, p] of K.G.type === 'circle' ? [['start', K.s]] : [['start', K.s], ['end', K.e]]) { const q = evApi.toScreen(p, it); if (Math.hypot(q[0] - m[0], q[1] - m[1]) <= 8) { drag = { w, F: K.F, idx: selIdx(K.L), cur: null }; e.preventDefault(); e.stopImmediatePropagation(); evApi.canvas().setPointerCapture(e.pointerId); return; } }
}
function onMove(e) { if (!drag) return; e.stopImmediatePropagation(); const p = evApi.local(e); const F = drag.F; drag.cur = [Math.round((p[0] - F.x0) / F.w * 1000) / 1000, Math.round((p[1] - F.y0) / F.h * 1000) / 1000];
  const L = fullLayer(); if (L) for (const i of drag.idx) { const P = L.paths[i]; if (P && P.attr && P.attr.gradient) P.attr.gradient[drag.w] = drag.cur.slice(); } drawEdit(); }
function onUp(e) { if (!drag) return; e.stopImmediatePropagation(); const d = drag; drag = null; if (!d.cur) return; const L = fullLayer(); if (!L) return; setGrad('Move Gradient', (a) => { if (a.gradient) a.gradient[d.w] = d.cur.slice(); }); }
export function initGradientUI() {
  let wired = null; const wire = () => { const cv = evApi.canvas(); if (!cv || wired === cv) return; wired = cv; cv.addEventListener('pointerdown', onDown, true); cv.addEventListener('pointermove', onMove, true); cv.addEventListener('pointerup', onUp, true); };
  evHooks.top.push((ctx) => { wire(); drawKnobs(ctx); });
  window.addEventListener('ff-pattern-ready', () => drawEdit()); /* Musterbild geladen (attrpal.js) */
  const sb = document.getElementById('sidebar'); if (sb) { sb.addEventListener('click', onEvent); sb.addEventListener('change', onEvent); for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) sb.addEventListener(t, onPointer); }
  window.__ffGrad = { knobs: () => { const K = knobs(); return K && { s: K.s, e: K.e }; } };
}
