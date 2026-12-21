// Ductus – quadratische (TrueType-)Kurven bearbeiten wie in Glyphs: ein Off-Curve-Punkt je Segment statt zwei Griffe.
// Ziehen verschiebt den Off-Curve-Punkt; wird ein Knoten bewegt, wandert der Off-Curve-Punkt mit ihm (die Kurve bleibt quadratisch).
import { app, changed, activeGlyphName, activeLayer, activeKey, snapshotLayer, recordLayer } from './app.js';
import { screenOf, evHooks, evApi } from './editview.js';
import { quadSegAt, setQuadCtl } from './quadratic.js';

export let qSel = null; // gewählter Off-Curve-Punkt {ci, i}
function quadPoints(L) { const out = []; L.paths.forEach((P, ci) => { if (!P.quad) return; const n = P.closed ? P.pts.length : P.pts.length - 1; for (let i = 0; i < n; i++) { const c = quadSegAt(P, i); if (c) out.push({ ci, i, c }); } }); return out; }
function drawQuad(ctx, it, T, L) {
  if (app.bgEdit || app.settings.showHandles === false || !L || !L.paths.some((P) => P.quad)) return;
  const name = activeGlyphName(); if (!name || it.name !== name) return;
  ctx.save(); ctx.lineWidth = 1; ctx.strokeStyle = '#b8bec8'; ctx.beginPath();
  const qs = quadPoints(L);
  for (const { ci, i, c } of qs) { const P = L.paths[ci], n = P.pts.length; const A = T(P.pts[i].a), C = T(c), B = T(P.pts[(i + 1) % n].a); ctx.moveTo(A[0], A[1]); ctx.lineTo(C[0], C[1]); ctx.lineTo(B[0], B[1]); }
  ctx.stroke();
  for (const { ci, i, c } of qs) { const C = T(c); const on = qSel && qSel.ci === ci && qSel.i === i; ctx.beginPath(); ctx.arc(C[0], C[1], on ? 3.6 : 3, 0, Math.PI * 2); ctx.fillStyle = on ? '#2f6fdf' : '#fff'; ctx.fill(); ctx.strokeStyle = on ? '#2f6fdf' : '#8f96a3'; ctx.lineWidth = 1.2; ctx.stroke(); }
  ctx.restore();
}
let drag = null, keep = null;
export function initQuadEdit() {
  evHooks.activeOver.push(drawQuad);
  const cv = document.getElementById('editCanvas'); if (!cv) return;
  cv.addEventListener('pointerdown', (e) => {
    keep = null; if (e.button !== 0 || app.tool !== 'select') return; const L = activeLayer(); if (!L || !L.paths.some((P) => P.quad)) { qSel = null; return; }
    const hit = quadPoints(L).find((h) => { const s = screenOf(h.c); return Math.hypot(s[0] - e.clientX, s[1] - e.clientY) <= 6; });
    if (!hit) { qSel = null; keep = new Set(quadPoints(L).map((h) => h.ci + ':' + h.i)); return; } /* Knoten-Ziehen: diese Segmente bleiben quadratisch */
    e.preventDefault(); e.stopImmediatePropagation(); qSel = { ci: hit.ci, i: hit.i }; app.sel = new Set();
    drag = { ...qSel, name: activeGlyphName(), key: activeKey(), before: snapshotLayer(activeGlyphName(), activeKey()), start: evApi.local(e), c0: hit.c, moved: false }; changed('sel');
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (drag) { const p = evApi.local(e); let d = [p[0] - drag.start[0], p[1] - drag.start[1]]; if (e.shiftKey) { if (Math.abs(d[0]) > Math.abs(d[1])) d[1] = 0; else d[0] = 0; }
      const L = activeLayer(); const P = L && L.paths[drag.ci]; if (!P) return; setQuadCtl(P, drag.i, [Math.round(drag.c0[0] + d[0]), Math.round(drag.c0[1] + d[1])]); drag.moved = true; app.font.touch && app.font.touch(); changed('layer'); return; }
    const u = evApi.uiState(); if (!keep || !u || !u.drag || u.drag.kind !== 'move') return; fixMoved();
  });
  window.addEventListener('pointerup', () => { if (drag) { const d = drag; drag = null; if (d.moved) recordLayer('Move Off-Curve Point', d.name, d.key, d.before); } }, true);
}
// nach dem Verschieben von Knoten: Off-Curve-Punkt aus dem Griff des bewegten Knotens, Griff des anderen Knotens nachführen
function fixMoved() {
  const L = activeLayer(); if (!L) return; let any = false;
  for (const k of keep) { const [ci, i] = k.split(':').map(Number); const P = L.paths[ci]; if (!P || !P.quad) continue; const n = P.pts.length, j = (i + 1) % n; if (quadSegAt(P, i)) continue;
    const a = app.sel.has('n:' + ci + ':' + i), b = app.sel.has('n:' + ci + ':' + j); if (a === b) continue;
    const src = a ? P.pts[i] : P.pts[j], h = a ? src.r : src.l; const c = [src.a[0] + (h[0] - src.a[0]) * 1.5, src.a[1] + (h[1] - src.a[1]) * 1.5]; const other = a ? P.pts[j] : P.pts[i];
    if (a) other.l = [other.a[0] + (c[0] - other.a[0]) * 2 / 3, other.a[1] + (c[1] - other.a[1]) * 2 / 3]; else other.r = [other.a[0] + (c[0] - other.a[0]) * 2 / 3, other.a[1] + (c[1] - other.a[1]) * 2 / 3]; any = true; }
  if (any) evApi.redraw ? evApi.redraw() : changed('layer');
}
