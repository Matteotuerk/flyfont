// Ductus – Komponenten wie im Glyphs-Handbuch: Farben (automatisch ausgerichtet = grün, einzelne Ziffern-Komponente = blau,
// sonst grau), Platzhalter (fehlende Glyphe, leere Basis, Zirkelbezug), Anker einer Komponente durch ihre Transformation
// (vertikal gespiegelt: top ↔ bottom), Verbindung von Basis-Teilen über #exit/#entry
import { app } from './app.js';
import { compMatrix } from './model.js';
import { flatAnchors } from './decomp.js';
import * as GW from '../engine/fontbuilder.js';

const ap = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
// automatisch ausgerichtet: Ebene nur aus Komponenten, Ausrichtung nicht abgeschaltet (einzeln oder für die Schrift)
export function isAutoAligned(L, c) { return !!L && !(L.paths && L.paths.length) && c.alignment !== -1 && app.font.project.autoAlign !== false; }
// Handbuch D79: Glyphe aus genau einer automatisch ausgerichteten Komponente (z. B. hochgestellte Ziffer aus einer Ziffer) – waagrecht fest, senkrecht verschiebbar, blau
export function isVertOnly(L) { return !!L && (L.components || []).length === 1 && isAutoAligned(L, L.components[0]); }
function isNumberComp(L, c) { if (L.components.length !== 1) return false; const i = GW.glyphInfo(c.ref) || {}; return i.category === 'Number'; }
export function compColor(L, c, selected) {
  if (isNumberComp(L, c)) return selected ? 'rgba(47,111,223,0.45)' : 'rgba(47,111,223,0.24)';
  if (isVertOnly(L) && L.components[0] === c) return selected ? 'rgba(47,111,223,0.50)' : 'rgba(47,111,223,0.30)';
  if (isAutoAligned(L, c)) return selected ? 'rgba(46,140,60,0.50)' : 'rgba(70,160,70,0.34)';
  return selected ? 'rgba(47,111,223,0.30)' : 'rgba(110,112,125,0.38)';
}
// führt die Komponente (über weitere Komponenten) zurück zur Glyphe selbst?
export function isCircular(name, ref, depth = 0) {
  if (ref === name) return true; if (depth > 12) return true;
  const g = app.font.glyph(ref); if (!g) return false;
  for (const L of Object.values(g.layers)) for (const c of L.components || []) if (isCircular(name, c.ref, depth + 1)) return true;
  return false;
}
// Platzhalter: gestrichelter Rahmen in Glyphenbreite mit kurzer Erklärung
export function placeholderRect(c) { const p = app.font.project; const g = app.font.glyph(c.ref); const L = g && app.font.layer(c.ref, app.master); const w = L && L.width ? L.width : 500, x = +c.x || 0, y = +c.y || 0; return [x, y, x + w, y + (+p.capHeight || 700)]; }
export function drawCompPlaceholder(ctx, c, T, kind, n = 0) {
  const R = placeholderRect(c); const a = T([R[0], R[3]]), b = T([R[2], R[1]]);
  ctx.save(); ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2; ctx.strokeStyle = kind === 'empty' ? 'rgba(110,112,125,0.8)' : 'rgba(214,72,72,0.85)';
  ctx.fillStyle = kind === 'empty' ? 'rgba(110,112,125,0.06)' : 'rgba(214,72,72,0.06)';
  ctx.beginPath(); ctx.rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = ctx.strokeStyle; ctx.font = '11px system-ui, "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const msg = kind === 'missing' ? 'No glyph “' + c.ref + '”' : kind === 'circular' ? 'Bad reference: “' + c.ref + '” contains this glyph' : 'Empty base glyph “' + c.ref + '”';
  /* mehrere Platzhalter an derselben Stelle: Beschriftungen untereinander statt übereinander */
  ctx.fillText(msg, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + n * 15); ctx.restore();
}
// Anker der Komponente in Koordinaten der Ebene; vertikal gespiegelt → top/bottom getauscht (wie Glyphs)
const SWAP = (n) => n.replace(/^(_?)(top|bottom)(?=$|_|\.)/, (m, u, w) => u + (w === 'top' ? 'bottom' : 'top'));
export function compAnchors(c, master, list) { /* list: andere Ankerliste der Komponente (z. B. weitergegebene Anker), sonst ihre eigenen */
  const C = app.font.layer(c.ref, master); if (!C) return [];
  const m = compMatrix(c); const flipV = m[0] * m[3] - m[1] * m[2] < 0 && m[3] < 0;
  /* Handbuch „Anchor Propagation“: ein Komposit ohne eigene Anker erbt die seiner Komponenten (auch über mehrere Stufen), außer „Propagate Anchors“ = aus */
  const prop = !list && C.components && C.components.length && !(app.font.project.customParams || []).some((x) => x && x.name === 'Propagate Anchors' && !x.disabled && (x.value === false || x.value === 0 || x.value === '0'));
  return (list || (prop ? flatAnchors(app.font, c.ref, master) : C.anchors)).map((a) => { const q = ap(m, [a.x, a.y]); return { name: flipV ? SWAP(a.name) : a.name, x: q[0], y: q[1] }; });
}
// Lage einer Komponente, damit ihr Anker „want“ (bzw. _want) auf host liegt; berücksichtigt die eigene Transformation
export function placeOn(c, ownAnchor, host) { c.x = Math.round((+c.x || 0) + host.x - ownAnchor.x); c.y = Math.round((+c.y || 0) + host.y - ownAnchor.y); }
// Punkte der Komponenten einer Ebene (auf der Kurve), in Ebenen-Koordinaten
export function compNodes(L, master) {
  const out = []; if (!L) return out; const f = app.font;
  for (const c of L.components || []) { const sub = f.smartPaths(c, f.masterOfKey(c.ref, master)) || f.flatPaths(c.ref, master); const m = compMatrix(c); for (const P of sub) for (const q of P.pts) out.push(ap(m, q.a)); }
  return out;
}
// Einrasten gezogener Punkte an Komponenten-Punkten (Handbuch: Knoten in Komponenten, Einrasten daran)
let snapView = null; // { pts, hit } für die Anzeige während des Ziehens
export function compSnap(L, orig, sel, dv, tol) {
  const pts = compNodes(L, app.master); snapView = pts.length ? { pts, hit: null, near: [] } : null; if (!pts.length) return dv;
  let best = null;
  for (const k of sel) { const s = k.split(':'); if (s[0] !== 'n') continue; const q = orig.paths[+s[1]] && orig.paths[+s[1]].pts[+s[2]]; if (!q) continue;
    const nx = q.a[0] + dv[0], ny = q.a[1] + dv[1]; snapView.near.push([nx, ny]); for (const t of pts) { const d = Math.hypot(t[0] - nx, t[1] - ny); if (d <= tol && (!best || d < best.d)) best = { d, ddx: t[0] - nx, ddy: t[1] - ny, t }; } }
  if (!best) return dv; snapView.hit = best.t; return [dv[0] + best.ddx, dv[1] + best.ddy];
}
export function compSnapOff() { snapView = null; }
export function drawCompSnap(ctx, T) {
  if (!snapView) return; ctx.save();
  /* wie Glyphs: die kleinen Komponenten-Knoten erscheinen erst, wenn der gezogene Punkt in ihre Nähe kommt (60 px) */
  const nearS = (snapView.near || []).map(T); ctx.fillStyle = 'rgba(47,111,223,0.45)'; for (const p of snapView.pts) { const s = T(p); if (nearS.length && !nearS.some((q) => Math.hypot(q[0] - s[0], q[1] - s[1]) < 60)) continue; ctx.beginPath(); ctx.arc(s[0], s[1], 2.2, 0, Math.PI * 2); ctx.fill(); }
  if (snapView.hit) { const s = T(snapView.hit); ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(s[0], s[1], 7, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
}
if (typeof window !== 'undefined') window.addEventListener('pointerup', () => { snapView = null; }, true);
