// Ductus – Super-Smooth-Punkte (G2, „Stern-Punkt“) und G2-Rasten beim Alt-Ziehen grüner Punkte
// Ein Stern-Punkt ist ein glatter Punkt zwischen zwei Kurven, der immer selbst an die Stelle auf der Griff-Geraden rutscht,
// an der die Krümmung auf beiden Seiten gleich ist. Die Griffe bleiben, wo sie sind; der Punkt folgt jeder Änderung.
// Umschalt+Enter oder Umschalt-Doppelklick schaltet ihn ein/aus. Gespeichert als Knoten-userData (com.ductus.superSmooth).
import { app, cmd, hooks, onChange, activeLayer, activeGlyphName, editLayer, curTab, toast } from './app.js';
import { harmonizePath } from '../engine/glyphfilters.js';

const same = (a, b, e = 0.001) => Math.abs(a[0] - b[0]) < e && Math.abs(a[1] - b[1]) < e;
const isEdit = () => curTab() && curTab().type === 'edit';
const selNodes = () => [...app.sel].filter((k) => k[0] === 'n').map((k) => k.split(':').slice(1).map(Number));

// G2-Stelle für Punkt i (oder null, wenn dort keine zwei Kurven anliegen)
export function g2Spot(P, i) {
  const n = P.pts.length; if (!P.closed && (i === 0 || i === n - 1)) return null;
  const q = P.pts[i], p = P.pts[(i - 1 + n) % n], r = P.pts[(i + 1) % n]; if (!q || same(q.l, q.a) || same(q.r, q.a) || same(p.r, p.a) || same(r.l, r.a)) return null;
  const d = [q.r[0] - q.l[0], q.r[1] - q.l[1]]; const cr = (u) => Math.abs(d[0] * (u[1] - q.l[1]) - d[1] * (u[0] - q.l[0]));
  const h1 = cr(p.r), h2 = cr(r.l); if (h1 < 1e-6 || h2 < 1e-6) return null; // Formel wie Path › Harmonize (engine/glyphfilters.js)
  const k = Math.sqrt(h1 / h2), t = k / (1 + k); return [Math.round((q.l[0] + d[0] * t) * 100) / 100, Math.round((q.l[1] + d[1] * t) * 100) / 100];
}
// Alle Stern-Punkte eines Layers an ihre G2-Stelle setzen; Rückgabe: Anzahl verschobener Punkte
export function enforceG2(L) {
  let n = 0; if (!L || !L.paths) return 0;
  for (const P of L.paths) {
    const only = new Set(); P.pts.forEach((q, i) => { if (q.g2 && q.smooth) only.add(i); }); if (!only.size) continue;
    const r = harmonizePath(P, only); if (!r.done) continue;
    for (const i of only) { const q = P.pts[i], a = r.path.pts[i].a; if (!same(q.a, a, 0.01)) { q.a = a; n++; } }
  }
  return n;
}
function enforceGlyph(name) { const g = name && app.font && app.font.glyph(name); if (!g) return 0; let n = 0; for (const L of Object.values(g.layers)) n += enforceG2(L); return n; }

// Alt-Ziehen eines grünen Punkts: in der Nähe der G2-Stelle rastet er dort ein (tol in Einheiten)
export function g2Snap(L, tol) {
  for (const [ci, i] of selNodes()) {
    const P = L.paths[ci]; const q = P && P.pts[i]; if (!q || !q.smooth) continue;
    const a = g2Spot(P, i); if (a && Math.hypot(a[0] - q.a[0], a[1] - q.a[1]) <= tol) { q.a = a.slice(); ui.snapped = [ci, i]; return true; }
  }
  ui.snapped = null; return false;
}
const ui = { snapped: null };

// Stern zeichnen (Mittelpunkt c, Außenradius r)
export function starPath(ctx, c, r) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) { const ang = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.5 : r; const x = c[0] + Math.cos(ang) * rr, y = c[1] + Math.sin(ang) * rr; if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
  ctx.closePath();
}
// Beim Alt-Ziehen: blasser Stern an der G2-Stelle der gewählten grünen Punkte als Ziel
export function drawG2Target(ctx, L, T, dragging) {
  if (!dragging) { ui.snapped = null; return; }
  ctx.save(); ctx.lineWidth = 1.2;
  for (const [ci, i] of selNodes()) {
    const P = L.paths[ci]; const q = P && P.pts[i]; if (!q || !q.smooth || q.g2) continue;
    const a = g2Spot(P, i); if (!a) continue; const A = T(a); const hit = ui.snapped && ui.snapped[0] === ci && ui.snapped[1] === i;
    starPath(ctx, A, hit ? 7 : 6); ctx.strokeStyle = hit ? '#1a9e75' : 'rgba(26,158,117,0.55)'; ctx.stroke();
    if (hit) { ctx.fillStyle = '#1a9e75'; ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('G2', A[0] + 9, A[1] - 9); }
  }
  ctx.restore();
}

function toggleSuperSmooth() {
  const L = activeLayer(); if (!L) return; const ns = selNodes().filter(([ci, i]) => L.paths[ci] && L.paths[ci].pts[i]);
  const allOn = ns.length && ns.every(([ci, i]) => L.paths[ci].pts[i].g2);
  let bad = 0;
  editLayer(allOn ? 'Remove Super Smooth' : 'Make Super Smooth', (L2) => {
    for (const [ci, i] of ns) {
      const P = L2.paths[ci], q = P.pts[i];
      if (allOn) { delete q.g2; continue; }
      if (same(q.l, q.a) || same(q.r, q.a)) { bad++; continue; }
      if (!q.smooth) { q.smooth = true; const d = [q.r[0] - q.l[0], q.r[1] - q.l[1]]; const l = Math.hypot(d[0], d[1]) || 1; const u = [d[0] / l, d[1] / l]; const lr = Math.hypot(q.r[0] - q.a[0], q.r[1] - q.a[1]), ll = Math.hypot(q.l[0] - q.a[0], q.l[1] - q.a[1]); q.r = [q.a[0] + u[0] * lr, q.a[1] + u[1] * lr]; q.l = [q.a[0] - u[0] * ll, q.a[1] - u[1] * ll]; }
      q.g2 = true;
    }
    enforceG2(L2);
  });
  if (bad) toast('Super Smooth needs a point with curves on both sides.', 'info', 2500);
}

export function initG2() {
  const S = () => isEdit() && selNodes().length > 0;
  cmd('superSmooth', 'Path', 'Toggle Super Smooth (G2)', 'Shift+Enter,Alt+Shift+Enter', toggleSuperSmooth, { enabled: S, when: 'edit', syn: 'g2 star node curvature continuity super smooth' });
  hooks.ctx.push((d, ids) => (d.where !== 'font' && isEdit() && ids.includes('toggleSmooth') ? ids.flatMap((x) => (x === 'toggleSmooth' ? [x, 'superSmooth'] : [x])) : ids));
  // Vor allen anderen Zuhörern (auch vor dem Zeichnen): Stern-Punkte der aktiven Glyphe nachführen
  const f = (what) => { if (what === 'layer' || what === 'all' || what === 'undo') enforceGlyph(activeGlyphName()); };
  const rest = [...app.listeners]; app.listeners.clear(); onChange(f); rest.forEach((x) => app.listeners.add(x));
  window.__ffG2 = { enforceG2, g2Spot };
}
