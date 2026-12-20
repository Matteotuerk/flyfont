// Flyfont – Konturen an Pfaden (Monoline / Strokes wie in Glyphs 3)
// Ein Pfad (offen oder geschlossen) bekommt Strich-Attribute: P.attr = { strokeWidth, strokeHeight, strokePos, lineCapStart, lineCapEnd, fill }
// (Werte im Glyphs-3-Format: strokePos 0 = rechts/außen, 0,5 = Mitte, 1 = links/innen). Die Fläche wird live berechnet:
// Anzeige, Maße und Export nutzen die ausgedehnte Kontur, bearbeitet wird weiter der Mittelpfad.
import { strokeContour } from '../engine/stroke.js';
import { removeOverlap, subtractContours } from '../engine/overlap.js';

export const STROKE_KEYS = ['strokeWidth', 'strokeHeight', 'strokePos', 'lineCapStart', 'lineCapEnd', 'lineJoin', 'fill'];
export const hasStroke = (P) => !!(P && P.attr && +P.attr.strokeWidth > 0);
// nur Strich-Attribute? (andere Attribute wie Farben/Masken behandelt Flyfont noch nicht selbst)
export const onlyStrokeAttr = (attr) => !attr || Object.keys(attr).every((k) => STROKE_KEYS.includes(k) || k === 'mask');
export const isMask = (P) => !!(P && P.attr && +P.attr.mask === 1);

const cache = new Map();
export function strokeOutline(P) {
  const at = P.attr || {}; const w = +at.strokeWidth; if (!(w > 0) || P.pts.length < 2) return [];
  const key = JSON.stringify([P.closed, at, P.pts.map((q) => [q.a, q.l, q.r])]);
  const hit = cache.get(key); if (hit) return hit;
  const sp = at.strokePos; const pos = sp === undefined || sp === '' ? 0 : (+sp - 0.5) * 2;
  let out = strokeContour(P.pts.map((q) => ({ a: q.a, l: q.l || q.a, r: q.r || q.a })), !!P.closed, { width: w, height: +at.strokeHeight || w, pos, capStart: +at.lineCapStart || 0, capEnd: +at.lineCapEnd || 0, join: +at.lineJoin || 0, fill: P.closed && +at.fill === 1 });
  try { out = removeOverlap(out); } catch (e) { /* roh */ }
  const res = out.map((c) => ({ closed: true, pts: c.pts.map((q) => ({ a: q.a, l: q.l, r: q.r, smooth: false })), stroked: true }));
  if (cache.size > 600) cache.clear(); cache.set(key, res); return res;
}
// Pfade für Anzeige/Maße/Export: Pfade mit Kontur werden durch ihre Fläche ersetzt
// Masken-Pfade (attr mask = 1, Glyphs 3) schneiden die übrigen Formen der Ebene aus
export function withStrokes(paths) {
  if (!paths.some((P) => hasStroke(P) || isMask(P))) return paths;
  const out = [], masks = []; for (const P of paths) { if (isMask(P)) masks.push(P); else if (hasStroke(P)) out.push(...strokeOutline(P)); else out.push(P); }
  if (!masks.length) return out;
  const closed = out.filter((P) => P.closed !== false); let cut = closed;
  try { cut = subtractContours(closed.map((P) => ({ pts: P.pts })), masks.filter((P) => P.closed).map((P) => ({ pts: P.pts }))).map((c) => ({ closed: true, pts: c.pts.map((q) => ({ a: q.a, l: q.l, r: q.r, smooth: false })), stroked: true })); } catch (e) { /* ungeschnitten */ }
  return cut.concat(out.filter((P) => P.closed === false));
}
