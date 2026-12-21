// Ductus – Bauteile rechnen (ohne Oberfläche): Corner/Cap/Segment-Komponenten und Pinsel auf die Pfade einer Ebene anwenden
import { pathToShape, shapeToPath, hintOut } from './glyphsio.js';
import { applyCornerComponents, applyCapComponents, glyphsNodesToUfo, ufoToGlyphsNodes } from '../engine/corners.js';
import { eraseOpenCornersUfo } from '../engine/opencorners.js';
import { applySegmentComponents, applyBrushes } from '../engine/segments.js';
import { sourceWeights } from '../engine/varmodel.js';

const nodesOf = (P) => pathToShape(P).nodes.map((n) => { const it = n.items || n; return { x: +it[0], y: +it[1], t: String(it[2]) }; });
const toUfo = (P) => { const u = glyphsNodesToUfo(nodesOf(P), P.closed); if (!P.closed) u.closed = false; return u; };
const fromUfo = (u, closedDefault) => { const cl = u.closed === true ? true : u.closed === false ? false : closedDefault; return shapeToPath({ closed: cl ? 1 : 0, nodes: ufoToGlyphsNodes(u, cl).map((q) => [q.x, q.y, q.t]) }); };
const gIdx = (L, r) => { const o = r && hintOut(L, r); return o ? o[1] : null; };
// Teil-Glyphe im passenden Master: Pfade (UFO) + Anker
function partGeom(font, name, master) {
  const g = font.glyph(name); if (!g) return null; const L = g.layers[master] || g.layers[font.masters[0]]; if (!L) return null;
  const anchors = {}; for (const a of L.anchors) anchors[a.name] = [a.x, a.y];
  return { paths: L.paths.map(toUfo), anchors };
}
// Handbuch D122: Zwischen-Ebenen der Bauteil-Glyphe („Width 150% Height 100%“) – Skalieren interpoliert statt dehnt
export const scaleOfName = (nm) => { const m = /width\s*(-?[\d.]+)\s*%?[^\d-]*height\s*(-?[\d.]+)/i.exec(nm || ''); return m ? [+m[1], +m[2]] : null; };
export function scaleLayersOf(g, master) { const out = []; for (const k in g.layers) { const L = g.layers[k]; const s = L.meta && L.meta.master === master && scaleOfName(L.meta.name); if (s) out.push({ key: k, s, L }); } return out; }
function partGeomScaled(font, name, master, sc) {
  const base = partGeom(font, name, master); if (!base || !sc) return { geom: base, rest: sc };
  const g = font.glyph(name); const m = g.layers[master] ? master : font.masters[0]; const SL = scaleLayersOf(g, m); if (!SL.length) return { geom: base, rest: sc };
  const srcs = [{ s: [100, 100], geom: base }].concat(SL.map((x) => ({ s: x.s, geom: { paths: x.L.paths.map(toUfo), anchors: Object.fromEntries(x.L.anchors.map((a) => [a.name, [a.x, a.y]])) } })));
  const sig = (G) => G.paths.map((p) => p.length).join(',');
  if (srcs.some((x) => sig(x.geom) !== sig(base))) return { geom: base, rest: sc };
  const rest = sc.slice(), tgt = [100, 100];
  [0, 1].forEach((ax, i) => { const vals = srcs.map((x) => x.s[i]); if (vals.every((v) => v === 100)) return; const want = Math.abs(sc[i]) * 100; const c = Math.min(Math.max(want, Math.min(...vals)), Math.max(...vals)); tgt[ax] = c; rest[i] = Math.sign(sc[i] || 1) * (c ? want / c : 1); });
  const w = sourceWeights(srcs.map((x) => x.s), tgt, 0);
  const mix = (get) => { let v = get(srcs[0]); srcs.forEach((x, j) => { if (j && w[j]) v += w[j] * (get(x) - get(srcs[0])); }); return v; }; /* Gewichte als Deltas zur Basis */
  const paths = base.paths.map((P, pi) => { const Q = P.map((n, ni) => ({ ...n, x: mix((x) => x.geom.paths[pi][ni].x), y: mix((x) => x.geom.paths[pi][ni].y) })); if (P.closed === false) Q.closed = false; return Q; });
  const anchors = {}; for (const a in base.anchors) anchors[a] = [0, 1].map((i) => mix((x) => (x.geom.anchors[a] || base.anchors[a])[i]));
  return { geom: { paths, anchors }, rest };
}
const cache = new WeakMap();
// Pfade einer Ebene mit angewendeten Bauteilen (für Zeichnen, Maße, Export)
export function applyParts(font, name, key, L, warn) {
  if (!L.parts || !L.parts.length) return L.paths.slice();
  const master = font.masterOfKey(name, key);
  const sig = font.rev + '|' + master + '|' + JSON.stringify(L.paths) + JSON.stringify(L.parts);
  const c = cache.get(L); if (c && c.sig === sig && !warn) return c.out;
  const ufo = L.paths.map(toUfo); const W = warn || (() => {});
  const geoms = new Map(); const get = (n) => geoms.get(n) || partGeom(font, n, master);
  const scaled = (P, sc) => { if (!sc) return [P.name, sc]; const r = partGeomScaled(font, P.name, master, sc); if (!r.geom || r.rest === sc) return [P.name, sc]; const id = P.name + '\u0001' + geoms.size; geoms.set(id, r.geom); return [id, r.rest]; };
  const nodeAt = (r) => { if (!r) return null; const pi = r[0], ni = gIdx(L, r); const path = ufo[pi]; if (!path || ni == null) return null; return path.closed === false ? path[ni] : path[(ni + 1) % path.length]; };
  const corners = [], caps = [], segs = [], brushes = [];
  for (const P of L.parts) {
    const raw = P.raw || {}; const sc = raw.scale ? (Array.isArray(raw.scale) ? raw.scale.map(Number) : String(raw.scale).replace(/[{}()]/g, '').split(',').map(Number)) : null;
    const pi = P.at ? P.at[0] : -1; const ni = P.at ? gIdx(L, P.at) : null;
    if (P.type === 'corner') { if (ni == null) continue; const [nm, sc2] = scaled(P, sc); corners.push({ name: nm, pathIndex: pi, nodeIndex: ni, alignment: +raw.options || 0, scale: sc2 }); }
    else if (P.type === 'cap') { if (ni == null) continue; const [nm, sc2] = scaled(P, sc); const cp = { name: nm, pathIndex: pi, nodeIndex: ni, scale: sc2, fit: (+raw.options & 3) !== 0 }; const path = ufo[pi]; if (path) { cp.n1 = path[(ni + 1) % path.length]; if (P.to && P.to[0] === pi) { const t = gIdx(L, P.to); if (t != null) cp.n2 = path[(t + 1) % path.length]; } } caps.push(cp); }
    else if (P.type === 'segment') { segs.push({ name: P.name, pathIndex: pi, n1: nodeAt(P.at), n2: P.to && P.to[0] === pi ? nodeAt(P.to) : null, scaleY: sc ? sc[1] || 1 : 1 }); }
    else if (P.type === 'brush') { const b = { name: P.name, pathIndex: pi >= 0 ? pi : 0, scaleY: sc ? sc[1] || 1 : 1 }; if (P.at && P.to && P.to[0] === P.at[0] && P.to[1] !== P.at[1]) { const a = nodeAt(P.at), z = nodeAt(P.to); const ia = ufo[pi].indexOf(a), iz = ufo[pi].indexOf(z); b.from = ia < iz ? a : z; b.to = ia < iz ? z : a; } brushes.push(b); }
  }
  try {
    if (corners.length) applyCornerComponents(ufo, corners, get, W, eraseOpenCornersUfo);
    if (caps.length) applyCapComponents(ufo, caps, get, W);
    if (segs.length) applySegmentComponents(ufo, segs, get, W, false);
    if (brushes.length) applyBrushes(ufo, brushes, get, W, false);
  } catch (e) { W(e.message); }
  const out = ufo.map((u, i) => fromUfo(u, L.paths[i] ? L.paths[i].closed : true));
  cache.set(L, { sig, out }); return out;
}

