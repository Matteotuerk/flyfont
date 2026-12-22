// Ductus – Konturen an Pfaden (Monoline / Strokes wie in Glyphs 3)
// Ein Pfad (offen oder geschlossen) bekommt Strich-Attribute: P.attr = { strokeWidth, strokeHeight, strokePos, lineCapStart, lineCapEnd, fill }
// (Werte im Glyphs-3-Format: strokePos 0 = rechts/außen, 0,5 = Mitte, 1 = links/innen). Die Fläche wird live berechnet:
// Anzeige, Maße und Export nutzen die ausgedehnte Kontur, bearbeitet wird weiter der Mittelpfad.
import { strokeContour } from '../engine/stroke.js';
import { removeOverlap, subtractContours } from '../engine/overlap.js';

export const STROKE_KEYS = ['strokeWidth', 'strokeHeight', 'strokePos', 'lineCapStart', 'lineCapEnd', 'lineJoin', 'fill', 'penPoints'];
export const hasStroke = (P) => !!(P && P.attr && +P.attr.strokeWidth > 0);
// nur Strich-Attribute? (andere Attribute wie Farben/Masken behandelt Ductus noch nicht selbst)
export const onlyStrokeAttr = (attr) => !attr || Object.keys(attr).every((k) => STROKE_KEYS.includes(k) || k === 'mask');
export const isMask = (P) => !!(P && P.attr && +P.attr.mask === 1);

// Pen Points (wie Glyphs): einzelne Knoten mit eigener Breite/Höhe/Winkel/Lage, dazwischen übergeblendet. Gespeichert als Knoten-userData.
export const PEN_KEY = 'com.ductus.pen';
export const penOf = (q) => (q && q.nd && q.nd.userData && q.nd.userData[PEN_KEY]) || null;
export function setPen(q, v) { if (v) { q.nd = { ...(q.nd || {}), userData: { ...((q.nd && q.nd.userData) || {}), [PEN_KEY]: v } }; return; } if (!q.nd || !q.nd.userData) return; const u = { ...q.nd.userData }; delete u[PEN_KEY]; const nd = { ...q.nd }; if (Object.keys(u).length) nd.userData = u; else delete nd.userData; if (Object.keys(nd).length) q.nd = nd; else delete q.nd; }
const cache = new Map();
/* Frei platzierte Pen Points (Handbuch: „added at an arbitrary position along a path segment“): P.attr.penPoints = [{ s: Segment, t: 0…1, width, height, angle, pos, progIn, progOut }].
   Der Pfad selbst bleibt unverändert; nur für die Kontur wird an diesen Stellen ein Knoten eingefügt. */
export const freePens = (P) => (P && P.attr && Array.isArray(P.attr.penPoints) ? P.attr.penPoints : []);
const lp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export function freePenPos(P, f) { const n = P.pts.length; const p = P.pts[f.s], q = P.pts[(f.s + 1) % n]; if (!p || !q) return null; const s = [p.a, p.r || p.a, q.l || q.a, q.a], t = Math.max(0, Math.min(1, +f.t || 0));
  const a = lp(s[0], s[1], t), b = lp(s[1], s[2], t), c = lp(s[2], s[3], t), d = lp(a, b, t), e = lp(b, c, t); return lp(d, e, t); }
function withFreePens(P) {
  const fr = freePens(P).filter((f) => f && f.s >= 0 && f.s < (P.closed ? P.pts.length : P.pts.length - 1)); const pts = P.pts.map((q) => ({ a: q.a, l: q.l || q.a, r: q.r || q.a, pen: penOf(q) }));
  if (!fr.length) return pts;
  const bySeg = new Map(); for (const f of fr) { if (!bySeg.has(f.s)) bySeg.set(f.s, []); bySeg.get(f.s).push(f); }
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    out.push({ ...pts[i] }); const list = (bySeg.get(i) || []).slice().sort((x, y) => x.t - y.t); if (!list.length) continue;
    const nxt = pts[(i + 1) % pts.length]; let A = out[out.length - 1], tPrev = 0; const end = { ...nxt };
    for (const f of list) { const tt = Math.max(0.001, Math.min(0.999, (f.t - tPrev) / (1 - tPrev))); const s = [A.a, A.r, end.l, end.a];
      const a = lp(s[0], s[1], tt), b = lp(s[1], s[2], tt), c = lp(s[2], s[3], tt), d = lp(a, b, tt), e = lp(b, c, tt), m = lp(d, e, tt);
      A.r = a; end.l = c; const { s: _s, t: _t, ...pen } = f; const N = { a: m, l: d, r: e, pen }; out.push(N); A = N; tPrev = f.t; }
    if (i + 1 < pts.length) pts[i + 1] = { ...pts[i + 1], l: end.l }; else out[0].l = end.l;
  }
  return out;
}
export function strokeOutline(P) {
  const at = P.attr || {}; const w = +at.strokeWidth; if (!(w > 0) || P.pts.length < 2) return [];
  const X = withFreePens(P); const pens = X.map((q) => q.pen || null); const anyPen = pens.some(Boolean);
  const key = JSON.stringify([P.closed, at, P.pts.map((q) => [q.a, q.l, q.r]), anyPen ? pens : 0]);
  const hit = cache.get(key); if (hit) return hit;
  const sp = at.strokePos; const pos = sp === undefined || sp === '' ? 0 : (+sp - 0.5) * 2;
  let out = strokeContour(X.map((q) => ({ a: q.a, l: q.l, r: q.r })), !!P.closed, { width: w, height: +at.strokeHeight || w, pos, capStart: +at.lineCapStart || 0, capEnd: +at.lineCapEnd || 0, join: +at.lineJoin || 0, pens: anyPen ? pens : null, fill: P.closed && +at.fill === 1 });
  try { out = removeOverlap(out); } catch (e) { /* roh */ }
  const res = out.map((c) => ({ closed: true, pts: c.pts.map((q) => ({ a: q.a, l: q.l, r: q.r, smooth: false })), stroked: true }));
  if (cache.size > 600) cache.clear(); cache.set(key, res); return res;
}
// Pfade für Anzeige/Maße/Export: Pfade mit Kontur werden durch ihre Fläche ersetzt
// Masken-Pfade (attr mask = 1, Glyphs 3) schneiden die übrigen Formen der Ebene aus
export function withStrokes(paths) {
  if (!paths.some((P) => hasStroke(P) || isMask(P))) return paths;
  if (!paths.some(isMask)) return paths.flatMap((P) => (hasStroke(P) ? strokeOutline(P) : [P]));
  /* wie Glyphs: eine Maske schneidet nur die Formen UNTER ihr aus (Reihenfolge der Formen) */
  let out = []; const open = [];
  for (const P of paths) {
    if (isMask(P)) { if (!P.closed) continue; const closed = out; if (!closed.length) continue;
      try { out = subtractContours(closed.map((Q) => ({ pts: Q.pts })), [{ pts: P.pts }]).map((c) => ({ closed: true, pts: c.pts.map((q) => ({ a: q.a, l: q.l, r: q.r, smooth: false })), stroked: true })); } catch (e) { /* ungeschnitten */ }
      continue; }
    const add = hasStroke(P) ? strokeOutline(P) : [P]; for (const Q of add) (Q.closed === false ? open : out).push(Q);
  }
  return out.concat(open);
}
