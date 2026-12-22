// Ductus – Konturen an Pfaden (Monoline / Strokes wie in Glyphs 3)
// Ein Pfad (offen oder geschlossen) bekommt Strich-Attribute: P.attr = { strokeWidth, strokeHeight, strokePos, lineCapStart, lineCapEnd, fill }
// (Werte im Glyphs-3-Format: strokePos 0 = rechts/außen, 0,5 = Mitte, 1 = links/innen). Die Fläche wird live berechnet:
// Anzeige, Maße und Export nutzen die ausgedehnte Kontur, bearbeitet wird weiter der Mittelpfad.
import { strokeContour } from '../engine/stroke.js';
import { removeOverlap, subtractContours } from '../engine/overlap.js';

export const STROKE_KEYS = ['strokeWidth', 'strokeHeight', 'strokePos', 'lineCapStart', 'lineCapEnd', 'lineJoin', 'fill'];
export const hasStroke = (P) => !!(P && P.attr && +P.attr.strokeWidth > 0);
// nur Strich-Attribute? (andere Attribute wie Farben/Masken behandelt Ductus noch nicht selbst)
export const onlyStrokeAttr = (attr) => !attr || Object.keys(attr).every((k) => STROKE_KEYS.includes(k) || k === 'mask');
export const isMask = (P) => !!(P && P.attr && +P.attr.mask === 1);

// Pen Points (wie Glyphs): einzelne Knoten mit eigener Breite/Höhe/Winkel/Lage, dazwischen übergeblendet. Gespeichert als Knoten-userData.
export const PEN_KEY = 'com.ductus.pen';
export const penOf = (q) => (q && q.nd && q.nd.userData && q.nd.userData[PEN_KEY]) || null;
export function setPen(q, v) { if (v) { q.nd = { ...(q.nd || {}), userData: { ...((q.nd && q.nd.userData) || {}), [PEN_KEY]: v } }; return; } if (!q.nd || !q.nd.userData) return; const u = { ...q.nd.userData }; delete u[PEN_KEY]; const nd = { ...q.nd }; if (Object.keys(u).length) nd.userData = u; else delete nd.userData; if (Object.keys(nd).length) q.nd = nd; else delete q.nd; }
const cache = new Map();
export function strokeOutline(P) {
  const at = P.attr || {}; const w = +at.strokeWidth; if (!(w > 0) || P.pts.length < 2) return [];
  const pens = P.pts.map(penOf); const anyPen = pens.some(Boolean);
  const key = JSON.stringify([P.closed, at, P.pts.map((q) => [q.a, q.l, q.r]), anyPen ? pens : 0]);
  const hit = cache.get(key); if (hit) return hit;
  const sp = at.strokePos; const pos = sp === undefined || sp === '' ? 0 : (+sp - 0.5) * 2;
  let out = strokeContour(P.pts.map((q) => ({ a: q.a, l: q.l || q.a, r: q.r || q.a })), !!P.closed, { width: w, height: +at.strokeHeight || w, pos, capStart: +at.lineCapStart || 0, capEnd: +at.lineCapEnd || 0, join: +at.lineJoin || 0, pens: anyPen ? pens : null, fill: P.closed && +at.fill === 1 });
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
