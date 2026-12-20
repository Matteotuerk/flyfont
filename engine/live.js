// Live-Bauteile (Ecken, Kappen, Segmente, Pinsel): Ergebnis aus Grundpfad + Hinweisen berechnen
import { applyCornerToAiPath, applyCapToAiPath } from './corners.js';
import { applySegmentToAiPath, applyBrushToAiPath } from './segments.js';
export function liveHash(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0; return h.toString(36); }
// Ergebnis eines Grundpfads berechnen: Hinweise von hinten nach vorn anwenden, damit die Punktnummern davor gültig bleiben
export function liveCompute(rec, liveLayer) {
  let pts = rec.pts.map((q) => ({ a: q.a.slice(), l: q.l.slice(), r: q.r.slice() })), closed = rec.closed;
  const extra = [], hints = rec.hints.map((h) => Object.assign({}, h)), n = pts.length;
  for (const h of hints) { // Punkte wiederfinden, wenn sich die Punktzahl geändert hat
    if (h.n !== n && h.at) {
      const near = (at) => { let bi = 0, bd = Infinity; pts.forEach((q, i) => { const d = Math.hypot(q.a[0] - at[0], q.a[1] - at[1]); if (d < bd) { bd = d; bi = i; } }); return bi; };
      const d2 = h.index2 != null ? h.index2 - h.index : null; h.index = near(h.at); if (d2 != null) h.index2 = (h.index + d2 + n) % n;
    }
    h.index = Math.min(h.index, n - 1); if (h.index2 != null) h.index2 = Math.min(h.index2, n - 1);
    h.at = pts[h.index] ? pts[h.index].a.slice() : h.at; h.n = n;
  }
  const order = hints.slice().sort((x, y) => Math.max(y.index, y.index2 == null ? -1 : y.index2) - Math.max(x.index, x.index2 == null ? -1 : x.index2));
  const missing = [];
  for (const h of order) {
    const L = liveLayer(h.name, rec.master); if (!L) { missing.push(h.name); continue; }
    const o = h.opts || {}, sx = o.sx || 1, sy = o.sy || 1; let res;
    try {
      if (h.kind === 'cap') res = applyCapToAiPath(pts, closed, h.index, h.index2, L, { fit: o.fit !== false, scale: [sx, sy] });
      else if (h.kind === 'segment') res = applySegmentToAiPath(pts, closed, h.index, h.index2, L, { scaleY: sy });
      else if (h.kind === 'brush') { if (!L.contours || !L.contours.length) { missing.push(h.name); continue; } res = applyBrushToAiPath(pts, closed, L, { scaleY: sy, from: h.index, to: h.index2 }); }
      else { if (!L.open || !L.open.length) { missing.push(h.name); continue; } res = applyCornerToAiPath(pts, closed, h.index, L, { alignment: o.align || 0, scale: sx === 1 && sy === 1 ? null : [sx, sy] }); }
    } catch (e) { missing.push(h.name + ' (' + e.message + ')'); continue; }
    if (h.kind === 'brush') { if (res.replaced) { pts = res.pts; closed = true; } else if (res.pts && res.pts.length) extra.push(res.pts); }
    else pts = res.pts;
    for (const x of res.extra || []) extra.push(x);
  }
  const comps = [...new Set(hints.map((h) => h.name))].map((nm) => { const L = liveLayer(nm, rec.master); return nm + ':' + (L ? JSON.stringify([L.open || [], L.contours ? L.contours.map((c) => c.pts) : []]) : '-'); }).join('|');
  const key = liveHash(JSON.stringify([rec.pts.map((q) => [q.a, q.l, q.r].map((v) => v.map((x) => Math.round(x * 10)))), rec.closed, hints.map((h) => [h.kind, h.name, h.index, h.index2, h.opts || {}]), comps]));
  return { contours: [{ pts, closed }].concat(extra.map((e) => ({ pts: e, closed: true }))), hints, key, missing };
}
