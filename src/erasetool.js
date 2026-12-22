// Ductus – Werkzeug „Erase“ (Gruppe mit Knife, Taste E, Umschalt+E wechselt). Wie im Glyphs-Handbuch („Deleting Nodes“): ein Klick auf einen
// Punkt löscht genau diesen Punkt, der Pfad bleibt geschlossen und die Kurve wird möglichst gleich nachgebaut (wie Entf). Ziehen löscht alle
// überstrichenen Punkte. (Früher: Fläche ausstanzen – eraseFrom bleibt als Funktion für Skripte.)
import { app, changed, activeGlyphName, activeLayer, snapshotLayer, recordLayer, toast, saveSettings, curTab } from './app.js';
import { deleteNode } from './geom.js';
import { EXTRA_TOOLS, toolHooks } from './tools.js';
import { strokeContour } from '../engine/stroke.js';
import { subtractContours } from '../engine/overlap.js';

let D = null; let hover = null;
export const eraseWidth = () => Math.max(2, +app.settings.eraseWidth || 30);
function simplify(pts, eps) { // Douglas-Peucker
  if (pts.length < 3) return pts.slice(); const a = pts[0], b = pts[pts.length - 1]; let idx = 0, best = 0; const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
  for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs((pts[i][0] - a[0]) * dy - (pts[i][1] - a[1]) * dx) / L; if (d > best) { best = d; idx = i; } }
  if (best <= eps) return [a, b]; return simplify(pts.slice(0, idx + 1), eps).slice(0, -1).concat(simplify(pts.slice(idx), eps));
}
const bbox = (pts) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); } return [x0, y0, x1, y1]; };
/* Brush-Fläche aus einer Zugspur (Einheiten); ein Klick ohne Bewegung radiert einen Kreis */
export function brushShape(trail, w) {
  let pts = simplify(trail, 0.6); if (pts.length === 1 || (pts.length === 2 && Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) < 0.5)) pts = [pts[0], [pts[0][0] + 0.5, pts[0][1]]];
  return strokeContour(pts.map((p) => ({ a: p, l: p, r: p })), false, { width: w, capStart: 1, capEnd: 1, join: 1 });
}
/* Abziehen nur bei Pfaden, deren Rahmen die Spur berührt; offene Pfade bleiben */
export function eraseFrom(L, trail, w) {
  const brush = brushShape(trail, w); if (!brush.length) return 0; const [bx0, by0, bx1, by1] = bbox(trail).map((v, i) => (i < 2 ? v - w : v + w)); let n = 0;
  const out = [];
  for (const P of L.paths) {
    if (!P.closed || P.pts.length < 2) { out.push(P); continue; }
    const [x0, y0, x1, y1] = bbox(P.pts.map((q) => q.a)); if (x1 < bx0 || x0 > bx1 || y1 < by0 || y0 > by1) { out.push(P); continue; }
    let res; try { res = subtractContours([{ pts: P.pts }], brush.map((c) => ({ pts: c.pts }))); } catch (e) { out.push(P); continue; }
    const same = res.length === 1 && res[0].pts.length === P.pts.length && res[0].pts.every((q, i) => Math.hypot(q.a[0] - P.pts[i].a[0], q.a[1] - P.pts[i].a[1]) < 0.01);
    if (same || res === undefined) { out.push(P); continue; }
    n++; for (const c of res) out.push({ ...P, pts: c.pts.map((q) => ({ a: q.a.map(Math.round), l: q.l.map(Math.round), r: q.r.map(Math.round), smooth: false })) });
  }
  if (n) L.paths = out; return n;
}
function down(e, p) { D = { trail: [p], before: snapshotLayer(activeGlyphName(), app.master), name: activeGlyphName() }; hover = p; }
function move(e, p) { hover = p; if (!D) { changed('view'); return true; } D.trail.push(p); changed('view'); return true; }
const PICK = 7; /* Bildschirm-Pixel */
const segDist = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy; const t = l2 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2)) : 0; return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy); };
/* Punkte, die die Spur trifft, löschen (Kurvenerhalt wie Entf); Pfade mit weniger als 2 Punkten verschwinden */
export function eraseNodes(L, trail, tol) {
  let n = 0;
  for (let ci = L.paths.length - 1; ci >= 0; ci--) { const P = L.paths[ci]; if (P.locked) continue;
    const hit = []; P.pts.forEach((q, i) => { const d = trail.length === 1 ? Math.hypot(q.a[0] - trail[0][0], q.a[1] - trail[0][1]) : Math.min(...trail.slice(1).map((t, k) => segDist(q.a, trail[k], t))); if (d <= tol) hit.push(i); });
    if (!hit.length) continue; n += hit.length;
    if (hit.length >= P.pts.length) { L.paths.splice(ci, 1); continue; }
    hit.sort((x, y) => y - x).forEach((i) => deleteNode(P, i)); if (P.pts.length < 2) L.paths.splice(ci, 1);
  }
  return n;
}
function up(e, p) {
  if (!D) return false; const d = D; D = null; const L = activeLayer(); if (!L) return true; if (p) d.trail.push(p);
  const s = (curTab() && curTab().view && curTab().view.s) || 1; const n = eraseNodes(L, d.trail, PICK / s); if (n) { app.sel.clear(); recordLayer('Erase', d.name, app.master, d.before); } changed('layer'); return true;
}
function draw(ctx, T, scale) {
  const w = PICK * 2; ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (D && D.trail.length) { ctx.strokeStyle = 'rgba(229,72,77,0.28)'; ctx.lineWidth = w; ctx.beginPath(); D.trail.forEach((q, i) => { const s = T(q); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); }); if (D.trail.length === 1) { const s = T(D.trail[0]); ctx.lineTo(s[0] + 0.1, s[1]); } ctx.stroke(); }
  if (hover) { const s = T(hover); ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(s[0], s[1], w / 2, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
}
export function setEraseWidth(v) { app.settings.eraseWidth = Math.max(2, Math.min(1000, Math.round(v))); saveSettings(); toast('Erase width ' + app.settings.eraseWidth + ' units', 'info', 1200); changed('view'); }
export function registerErase() {
  EXTRA_TOOLS.add('erase'); toolHooks.erase = { down, move, up, draw };
  window.addEventListener('keydown', (e) => { if (app.tool !== 'erase' || e.ctrlKey || e.metaKey || e.altKey) return; const ae = document.activeElement; if (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) return;
    if (e.key === '[' || e.key === ']') { e.preventDefault(); const w = eraseWidth(); setEraseWidth(e.key === ']' ? w * 1.25 + 1 : w / 1.25); } }, true);
}
