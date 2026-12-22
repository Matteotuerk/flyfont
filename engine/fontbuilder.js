// Glyphs-Werkstatt – Schrift-Engine
// Baut aus den Glyphen-Daten, die das Panel aus Illustrator liest, eine fertige Schrift.
import { devaRules, DEVA_ORDER, indicRules } from './autodeva.js';
import { preprocessFea, applyConditions } from './feapre.js';
import * as opentype from 'opentype.js';
import { parseROS, toCIDKeyed, post3 } from './cidcff.js';
import { buildMorx } from './morx.js';
import { Font as FEFont } from 'fonteditor-core';
import { glyphNameFor, charFromName, normalizeName, glyphInfo } from './names.js';
import { GLYPH_DB, CHAR_SETS, MARK_NAMES } from './glyphdb.js';
import { deflate } from './deflate.js';
import { eraseOpenCorners } from './opencorners.js';
import { weightYOf } from './moreparams.js';
// y-Koordinaten aus einer zweiten Interpolation übernehmen (gleicher Aufbau vorausgesetzt)
function withY(g, gy) {
  const ok = gy && (g.contours || []).length === (gy.contours || []).length && g.contours.every((c, i) => c.pts.length === gy.contours[i].pts.length);
  if (!ok) return g;
  const Y = (p, q) => ({ ...p, a: [p.a[0], q.a[1]], l: p.l ? [p.l[0], q.l ? q.l[1] : p.l[1]] : p.l, r: p.r ? [p.r[0], q.r ? q.r[1] : p.r[1]] : p.r });
  return { ...g, contours: g.contours.map((c, i) => ({ ...c, pts: c.pts.map((p, k) => Y(p, gy.contours[i].pts[k])) })), anchors: (g.anchors || []).map((a) => { const b = (gy.anchors || []).find((x) => x.name === a.name); return b ? { ...a, y: b.y } : a; }) };
}
import { locsOf, sourceWeights, isMultiAxis, setInterpolationMode } from './varmodel.js';
import { removeOverlap } from './overlap.js';
import { applyExportFilters, filtersOf } from './exportfilters.js';
import { compositePlan as ttCompositePlan, applyComposites as applyCompositesRaw } from './ttcomposite.js';
import { compileFeatures, buildLayout, gposCursive, kernGroupClasses } from './otlayout.js';
import { makePrivateDict, setPrivateDict, checkZones, fitBlueScale, findStems, stemOps, hintMasks } from './pshint.js';
export { removeOverlap };
export { buildGlyphsFile, parseGlyphsFile, parsePlist, stringifyPlist, splitFea, strokedShapeContours, assembleGlyphsPackage } from './glyphsfile.js';
export { parseUFO, parseDesignspace, parseXMLPlist, readUFO } from './ufo.js';
export { buildVariableFont, retessellateTTF, setCurveError } from './variable.js';
export { applyCornerToAiPath, applyCapToAiPath } from './corners.js';
export { applySegmentToAiPath, applyBrushToAiPath, bendSegment, bendBrush } from './segments.js';
export { measureAt, autoMeasures, edgesOf } from './stems.js';
export { balanceHandles, fitCurve, makeG2, smoothNodes, curvatureJumps, segmentTension } from './curvetools.js';
export { roundContours, scaleFont, scaleMetricKey, roundTo, UPM_PRESETS } from './gridtools.js';
export { slantContours, slantPoint, mergeSegments } from './slanter.js';
export { liveCompute, liveHash } from './live.js';
export { findStems } from './pshint.js';
export { checkFont, CHECKS } from './check.js';
export { fontSnapshot, compareSnapshots } from './compare.js';
export { qualityCheck, QCHECKS } from './quality.js';
export { autoSpace, sideDepths } from './autospace.js';
export { kernSuggest, kernCollisions, pairGap as _pairGap, makeCache as _kernCache } from './kernsuggest.js';
export { showcaseHTML, SHOWCASE_THEMES } from './showcase.js';
export { proofPDF } from './proof.js';
export { pathCommand, reverseContour, correctDirection, makeFirstNode, duplicateNode, addExtremesPath, tidyUp, openCorner, reconnectNodes, makeCorner, roundCorners, offsetPaths, roughen, hatchOutline, extrude, roundedFont, shapeOrder } from './pathops.js';
import { expandTokens } from './tokens.js';
import { loclCode } from './autolocl.js';
import { applyFeaTables } from './featables.js';
import { outputNames } from './prodnames.js';
import { LANGS as PROP_LANGS } from './propnames.js';
export { expandTokens, evalNumberExpression } from './tokens.js';

export const DEFAULT_PROJECT = {
  familyName: 'Meine Schrift', styleName: 'Regular', designer: '', designerURL: '', manufacturer: '',
  copyright: '', license: '', version: '1.000', unitsPerEm: 1000,
  ascender: 800, descender: -200, capHeight: 700, xHeight: 500, italicAngle: 0,
  defaultLSB: 50, defaultRSB: 50, metricsMode: 'sidebearings',
  autoComposites: true, autoFeatures: true, features: '', addExtremes: false, removeOverlap: true, autoAlign: true, keepAlternatesNext: false, gridSpacing: 1, psHinting: true, psStemHints: true, useTypoMetrics: true,
  masters: [], axes: [{ tag: 'wght', name: 'Weight' }], instances: [],
  colorFont: false, glyphSettings: {}, kerning: [], glyphOrder: [],
};

// ---------- Geometrie ----------
const cubicPoint = (p0, p1, p2, p3, t) => {
  const u = 1 - t;
  return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
};
export function flatten(pts, steps = 8) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    for (let s = 0; s < steps; s++) out.push(cubicPoint(p.a, p.r, q.l, q.a, s / steps));
  }
  return out;
}
const signedArea = (poly) => { let a = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
function pointInPoly(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const reversePts = (c) => c.slice().reverse().map((p) => ({ a: p.a, l: p.r, r: p.l }));
const mapPts = (c, f) => c.map((p) => ({ a: f(p.a), l: f(p.l), r: f(p.r) }));
const shiftContour = (c, dx, dy) => ({ ...c, pts: mapPts(c.pts, (v) => [v[0] + dx, v[1] + dy]) });

// Pfadrichtung korrigieren (wie "Pfadrichtung korrigieren" in Glyphs):
// Außenkonturen gegen den Uhrzeigersinn, Innenkonturen (Löcher) im Uhrzeigersinn.
export function correctPathDirection(contours, flagsOut, flagsIn) {
  const flat = contours.map((c) => flatten(c.pts));
  const areas = flat.map(signedArea);
  if (flagsIn && flagsIn.length === contours.length) { if (flagsOut) flagsOut.push(...flagsIn); return contours.map((c, i) => (flagsIn[i] ? { ...c, pts: reversePts(c.pts) } : c)); }
  return contours.map((c, i) => {
    let depth = 0;
    for (let j = 0; j < contours.length; j++) {
      if (i === j || Math.abs(areas[j]) <= Math.abs(areas[i])) continue;
      let inside = 0;
      for (const pt of flat[i]) if (pointInPoly(pt, flat[j])) inside++;
      if (inside / flat[i].length > 0.9) depth++;
    }
    const wantCCW = depth % 2 === 0;
    const rev = wantCCW !== areas[i] > 0;
    if (flagsOut) flagsOut.push(rev);
    return rev ? { ...c, pts: reversePts(c.pts) } : c;
  });
}

// Hints mit Punkt-Bezug (Pfad, Knoten) auf die Umrisse der Instanz übertragen (wie Glyphs: Hints aus einem Master gelten für alle Instanzen)
function instHints(mh, contours) {
  const at = (ci, i, c) => { const P = contours && contours[ci]; const q = P && P.pts && P.pts[i]; return q ? (q.a || q)[c] : undefined; };
  const out = { ...mh }; for (const [k, c] of [['h', 1], ['v', 0]]) out[k] = (mh[k] || []).map((pr, n) => { const r = (mh.ref[k] || [])[n]; if (!r) return pr; const a = at(r[0], r[1], c), b = at(r[2], r[3], c); return a !== undefined && b !== undefined ? [a, b] : pr; });
  return out;
}
// Liegt ein Napf über dem Konturstart (letzte und erste Kurve), Kontur um einen Punkt drehen, damit beide Kurven hintereinander stehen
export function flexRotate(cmds, depthMax = 7) {
  if (!cmds) return cmds; const out = []; let i = 0; let changed = false;
  while (i < cmds.length) { if (cmds[i].type !== 'M') { out.push(cmds[i]); i++; continue; }
    let j = i + 1; while (j < cmds.length && cmds[j].type !== 'M') j++; const C = cmds.slice(i, j); const z = C[C.length - 1] && C[C.length - 1].type === 'Z';
    const segs = C.slice(1, z ? -1 : undefined); const m = C[0]; const last = segs[segs.length - 1];
    if (segs.length >= 3 && segs[0].type === 'C' && last.type === 'C' && Math.round(last.x) === Math.round(m.x) && Math.round(last.y) === Math.round(m.y)) {
      const prev = segs[segs.length - 2]; const rot = [{ type: 'M', x: prev.x, y: prev.y }, last, ...segs.slice(0, -1)]; if (z) rot.push({ type: 'Z' });
      if (findFlex(rot, depthMax).has(1) && !findFlex(C, depthMax).size) { out.push(...rot); changed = true; i = j; continue; } }
    out.push(...C); i = j; }
  return changed ? out : cmds;
}
// Stellen i (Befehl i und i+1 sind Kurven) für flex: Anfang und Ende auf gleicher Höhe (bzw. gleicher x-Lage), Mittelpunkt mit waagrechter
// (senkrechter) Tangente, Tiefe 0 < d ≤ depthMax, alle Kontrollpunkte zwischen Anfangshöhe und Mittelpunkt
export function findFlex(cmds, depthMax = 7, masks = null) {
  const out = new Set(); if (!cmds) return out; let cx = 0, cy = 0; const R = Math.round;
  for (let i = 0; i < cmds.length; i++) { const c = cmds[i], d = cmds[i + 1];
    if (c.type === 'C' && d && d.type === 'C' && !(masks && masks[i + 1])) {
      for (const k of [1, 0]) { const v0 = R(k ? cy : cx), vj = R(k ? c.y : c.x), v2 = R(k ? d.y : d.x);
        const ctl = k ? [c.y1, c.y2, d.y1, d.y2] : [c.x1, c.x2, d.x1, d.x2]; const dep = Math.abs(vj - v0);
        if (v0 !== v2 || dep === 0 || dep > depthMax) continue; if (R(k ? c.y2 : c.x2) !== vj || R(k ? d.y1 : d.x1) !== vj) continue;
        const lo = Math.min(v0, vj), hi = Math.max(v0, vj); if (!ctl.every((v) => R(v) >= lo && R(v) <= hi)) continue;
        const sp = Math.abs(R(k ? d.x : d.y) - R(k ? cx : cy)); if (sp < 2 * dep) continue; out.add(i); i++; break; } }
    if (c.type === 'M' || c.type === 'L' || c.type === 'C' || c.type === 'Q') { const e = cmds[i]; cx = e.x; cy = e.y; }
  }
  return out;
}
export function bounds(contours) {
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
  for (const c of contours) for (const pt of flatten(c.pts, 16)) {
    if (pt[0] < xMin) xMin = pt[0]; if (pt[0] > xMax) xMax = pt[0];
    if (pt[1] < yMin) yMin = pt[1]; if (pt[1] > yMax) yMax = pt[1];
  }
  return isFinite(xMin) ? { xMin, xMax, yMin, yMax } : null;
}

// Extrempunkte hinzufügen: teilt Kurven an horizontalen/vertikalen Extremen.
function splitCubic(p0, p1, p2, p3, t) {
  const L = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const a = L(p0, p1), b = L(p1, p2), c = L(p2, p3), d = L(a, b), e = L(b, c), f = L(d, e);
  return [[p0, a, d, f], [f, e, c, p3]];
}
function extremaT(p0, p1, p2, p3, force) { const lo = force ? 1e-4 : 0.02, hi = 1 - lo;
  const ts = [];
  for (let k = 0; k < 2; k++) {
    const a = -p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k], b = 2 * (p0[k] - 2 * p1[k] + p2[k]), c = p1[k] - p0[k];
    const roots = [];
    if (Math.abs(a) < 1e-9) { if (Math.abs(b) > 1e-9) roots.push(-c / b); }
    else { const D = b * b - 4 * a * c; if (D >= 0) { const s = Math.sqrt(D); roots.push((-b + s) / (2 * a), (-b - s) / (2 * a)); } }
    for (const t of roots) if (t > lo && t < hi) ts.push(t);
  }
  return ts.sort((x, y) => x - y).filter((t, i, arr) => i === 0 || t - arr[i - 1] > (force ? 1e-4 : 0.02));
}
export function addExtremes(pts, force) {
  // Segmente einzeln teilen; Ergebnis als neue Punktliste
  const n = pts.length, out = pts.map((p) => ({ a: p.a, l: p.l, r: p.r }));
  const result = [];
  for (let i = 0; i < n; i++) {
    const p = out[i], q = out[(i + 1) % n];
    const ts = extremaT(p.a, p.r, q.l, q.a, force);
    result.push(p);
    if (!ts.length) continue;
    let seg = [p.a, p.r, q.l, q.a], consumed = 0, last = p;
    for (const t of ts) {
      const [s1, s2] = splitCubic(seg[0], seg[1], seg[2], seg[3], (t - consumed) / (1 - consumed));
      last.r = s1[1];
      const np = { a: s1[3], l: s1[2], r: s2[1] };
      result.push(np); last = np; seg = s2; consumed = t;
    }
    q.l = seg[2];
  }
  return result;
}

// ---------- Interpolation (Multiple Master) ----------
function compatible(a, b) {
  if (a.contours.length !== b.contours.length) return false;
  return a.contours.every((c, i) => c.pts.length === b.contours[i].pts.length);
}
function lerpGeom(a, b, t) {
  const L = (u, v) => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t];
  return {
    contours: a.contours.map((c, i) => ({ ...c, pts: c.pts.map((p, k) => { const q = b.contours[i].pts[k]; return { a: L(p.a, q.a), l: L(p.l, q.l), r: L(p.r, q.r) }; }) })),
    anchors: (a.anchors || []).map((an) => { const bn = (b.anchors || []).find((x) => x.name === an.name) || an; return { name: an.name, x: an.x + (bn.x - an.x) * t, y: an.y + (bn.y - an.y) * t }; }),
    width: a.width != null && b.width != null ? a.width + (b.width - a.width) * t : a.width,
    t,
  };
}
// Masterliste: [{name, loc}] – Interpolation entlang einer Achse
// Zwischenebenen wie in Glyphs: "{450}" = Brace-Ebene (Zwischen-Master nur für diese Glyphe),
// "Bold [600]" / "Bold [600-800]" = Bracket-Ebene (anderer Umriss ab Achsenwert 600, „Alternierende Ebene“).
export const BRACE_RE = /^(?:[^{}\[\]]*?\s)?\{\s*(-?\d+(?:\.\d+)?(?:\s*,\s*-?\d+(?:\.\d+)?)*)\s*\}$/;
export function braceLocs(name) { const b = BRACE_RE.exec(name); return b ? b[1].split(',').map((x) => +x.trim()) : null; }
export const BRACKET_RE = /^(.*?)\s*\[\s*(-?\d+(?:\.\d+)?)?\s*(?:[-‹<,]\s*(-?\d+(?:\.\d+)?))?\s*\]$/;
// Mehrere Achsen: "Bold [wght 600‹; wdth ‹90]" (Achsen-Tag, Bereich; mehrere mit Semikolon)
const BRACKET_AX_RE = /^(.*?)\s*\[((?:\s*[A-Za-z][A-Za-z0-9]{0,3}\s+-?\d*(?:\.\d+)?\s*(?:[-‹<]\s*-?\d*(?:\.\d+)?)?\s*;?)+)\]$/;
let AXIS_TAGS = ['wght'];
export function setAxisTags(tags) { AXIS_TAGS = tags && tags.length ? tags.slice() : ['wght']; }
// "Regular #Breite=oben" = Pol-Ebene einer Smart-Komponente (Teil-Glyphe) für den Master „Regular“ (wie die
// „Smart-Ebenen“ in Glyphs: gleicher Umriss, anderer Extremwert einer Teil-Achse; mehrere Achsen mit Komma)
export const SMART_RE = /^(.+?)\s+#\s*([^#]+)$/;
export function isSpecialLayer(name) { return BRACE_RE.test(name) || BRACKET_RE.test(name) || BRACKET_AX_RE.test(name) || SMART_RE.test(name); }
const POLE = (v) => (/^(oben|top|2|hoch|max)$/i.test(String(v).trim()) ? 'top' : /^(unten|bottom|1|tief|min)$/i.test(String(v).trim()) ? 'bottom' : null);
export function smartPoleInfo(name) {
  const m = SMART_RE.exec(name); if (!m) return null; const poles = {};
  for (const part of m[2].split(',')) { const q = /^\s*(.+?)\s*=\s*(\S+)\s*$/.exec(part); if (q && POLE(q[2])) poles[q[1]] = POLE(q[2]); }
  return Object.keys(poles).length ? { master: m[1].trim(), poles } : null;
}
export function smartLayerName(master, poles) { return master + ' #' + Object.keys(poles).map((a) => a + '=' + (poles[a] === 'top' ? 'oben' : 'unten')).join(', '); }
// Pol der Master-Ebene je Achse: angegeben oder das Gegenteil der Pol-Ebenen (Standard: unten)
function masterPoleOf(raw, ax) {
  if (ax.masterPole) return POLE(ax.masterPole) || 'bottom';
  for (const k in raw.layers || {}) { const i = smartPoleInfo(k); if (i && i.poles[ax.name]) return i.poles[ax.name] === 'top' ? 'bottom' : 'top'; }
  return 'bottom';
}
// Geometrie einer Smart-Komponente: Teil-Glyphe raw mit Achsen axes [{name, bottom, top, masterPole?}],
// Werte piece {Achse: Wert}, am Ort value (Master/Instanz) – Interpolation wie Glyphs (Pole als kleiner Designspace)
export function smartGeomAt(raw, axes, piece, masters, value, warnings = []) {
  const base = interpolateRaw(raw, masters, value, warnings);
  if (!axes || !axes.length) return base;
  const sigs = {}; for (const k in raw.layers || {}) { const i = smartPoleInfo(k); if (!i) continue; const sg = Object.keys(i.poles).sort().map((a) => a + '=' + i.poles[a]).join(','); (sigs[sg] = sigs[sg] || { poles: i.poles, layers: {} }).layers[i.master] = raw.layers[k]; }
  const mp = {}; for (const ax of axes) mp[ax.name] = masterPoleOf(raw, ax);
  const poleGeoms = [];
  for (const sg in sigs) {
    const P = sigs[sg]; const g = interpolateRaw({ name: raw.name, layers: P.layers }, masters, value, warnings);
    const loc = {}; for (const ax of axes) loc[ax.name] = P.poles[ax.name] && P.poles[ax.name] !== mp[ax.name] ? 1 : 0;
    if (Object.values(loc).some((v) => v)) poleGeoms.push({ loc, g });
  }
  if (!poleGeoms.length) return base;
  const sig = (g) => (g.contours || []).map((c) => c.pts.length).join(',') + '|' + (g.anchors || []).map((a) => a.name).join(',');
  if (poleGeoms.some((x) => sig(x.g) !== sig(base))) { warnings.push('Smart component “' + raw.name + '”: pole layers do not match the master layer (different points or anchors).'); return base; }
  const x = {};
  for (const ax of axes) {
    const vm = mp[ax.name] === 'bottom' ? +ax.bottom : +ax.top, vp = mp[ax.name] === 'bottom' ? +ax.top : +ax.bottom;
    const v = piece && piece[ax.name] !== undefined && piece[ax.name] !== '' ? +piece[ax.name] : vm;
    x[ax.name] = vp === vm ? 0 : (v - vm) / (vp - vm); // wie Glyphs: Werte außerhalb von min/max extrapolieren
  }
  const flat = (g) => (g.contours || []).flatMap((c) => c.pts.flatMap((q) => [q.a[0], q.a[1], q.l[0], q.l[1], q.r[0], q.r[1]])).concat((g.anchors || []).flatMap((a) => [a.x, a.y]), [g.width != null ? g.width : base.width != null ? base.width : 0]);
  const names = axes.map((a) => a.name); const nz = (l) => names.filter((n) => l[n]);
  const B = flat(base); const deltas = [];
  for (const p of poleGeoms.slice().sort((a, b) => nz(a.loc).length - nz(b.loc).length)) {
    const v = flat(p.g).map((t, i) => t - B[i]);
    for (const d of deltas) { const w = nz(d.loc).every((n) => p.loc[n]) ? 1 : 0; if (w) for (let i = 0; i < v.length; i++) v[i] -= d.v[i]; }
    deltas.push({ loc: p.loc, v });
  }
  const out = B.slice(); for (const d of deltas) { const w = nz(d.loc).reduce((acc, n) => acc * x[n], 1); if (w) for (let i = 0; i < out.length; i++) out[i] += w * d.v[i]; }
  let k = 0; const nx = () => out[k++];
  const contours = (base.contours || []).map((c) => ({ ...c, pts: c.pts.map(() => ({ a: [nx(), nx()], l: [nx(), nx()], r: [nx(), nx()] })) }));
  const anchors = (base.anchors || []).map((a) => ({ name: a.name, x: nx(), y: nx() }));
  return { ...base, contours, anchors, width: base.width != null ? nx() : base.width };
}
// Wechsel-Ebene, die zugleich Zwischen-Ebene ist (Handbuch E49): „Master {150} [600‹]“ → brace [150]
const braceOfMaster = (o) => { const b = /^(.*?)\s*\{\s*(-?\d+(?:\.\d+)?(?:\s*,\s*-?\d+(?:\.\d+)?)*)\s*\}\s*$/.exec(o.master); if (b) { o.master = b[1].trim(); o.brace = b[2].split(',').map((x) => +x.trim()); } return o; };
export function bracketInfo(name) { const r = bracketInfo0(name); return r ? braceOfMaster(r) : r; }
function bracketInfo0(name) {
  let m = BRACKET_RE.exec(name);
  if (m) return { master: m[1].trim(), min: m[2] != null ? +m[2] : -Infinity, max: m[3] != null ? +m[3] : Infinity };
  m = BRACKET_AX_RE.exec(name); if (!m) return null;
  const rules = m[2].split(';').map((x) => x.trim()).filter(Boolean).map((x) => { const r = /^([A-Za-z][A-Za-z0-9]{0,3})\s+(-?\d+(?:\.\d+)?)?\s*(?:[-‹<]\s*(-?\d+(?:\.\d+)?))?$/.exec(x); return r ? { tag: r[1].padEnd(4, ' ').slice(0, 4), min: r[2] != null ? +r[2] : -Infinity, max: r[3] != null ? +r[3] : Infinity } : null; }).filter(Boolean);
  const r0 = rules.find((r) => r.tag.trim() === AXIS_TAGS[0].trim());
  return { master: m[1].trim(), rules, min: r0 ? r0.min : -Infinity, max: r0 ? r0.max : Infinity };
}
// Ist die Bracket-Ebene am Ort aktiv? (Zahl = erste Achse, Liste = alle Achsen)
export function bracketActive(b, value) {
  if (value == null) return false;
  if (b.rules && Array.isArray(value)) return b.rules.every((r) => { const i = AXIS_TAGS.findIndex((t) => t.trim() === r.tag.trim()); const v = i >= 0 ? value[i] : undefined; return v === undefined || (v >= r.min && v <= r.max); });
  const v = Array.isArray(value) ? value[0] : value;
  return v >= b.min && v <= b.max;
}
export function specialLayersOf(raw) {
  const out = { braces: [], brackets: [], braceAlts: [] };
  for (const k in raw.layers || {}) {
    const L = raw.layers[k]; if (!L || !(L.contours || []).length && !(L.anchors || []).length) continue;
    const b = braceLocs(k); if (b) { out.braces.push({ name: k, loc: b[0], locs: b }); continue; }
    const r = bracketInfo(k); if (r) { if (r.brace) out.braceAlts.push({ name: k, ...r, loc: r.brace[0], locs: r.brace }); else out.brackets.push({ name: k, ...r }); }
  }
  return out;
}
export function interpolateRaw(raw, masters, value, warnings, noBrackets) {
  let layers = raw.layers || {};
  const sp = specialLayersOf(raw);
  if (sp.brackets.length && value != null && !noBrackets) {
    // aktive Bracket-Ebenen ersetzen die Master-Ebene gleichen Namens
    const active = sp.brackets.filter((b) => bracketActive(b, value));
    if (active.length) { layers = Object.assign({}, layers); for (const b of active) if (layers[b.master] || masters.some((m) => m.name === b.master)) layers[b.master] = raw.layers[b.name]; }
  }
  /* Wechsel-Form aktiv: statt der normalen Zwischen-Ebenen gelten die Zwischen-Ebenen der Wechsel-Form (gleicher Bereich) */
  if (sp.braceAlts.length && value != null && !noBrackets && sp.brackets.some((b) => bracketActive(b, value))) {
    const alts = sp.braceAlts.filter((b) => bracketActive(b, value)); return interpolateRaw({ ...raw, layers: Object.assign(Object.fromEntries(Object.entries(layers).filter(([k]) => !braceLocs(k) && !bracketInfo(k))), Object.fromEntries(alts.map((b) => ['{' + b.locs.join(', ') + '}', raw.layers[b.name]]))) }, masters, value, warnings, true);
  }
  if (Array.isArray(value)) return interpolateND(raw, layers, masters, sp, value, warnings);
  let avail = masters.filter((m) => layers[m.name]);
  if (sp.braces.length) { const known = new Set(avail.map((m) => +m.loc)); avail = avail.concat(sp.braces.filter((b) => !known.has(b.loc)).map((b) => ({ name: b.name, loc: b.loc }))); }
  if (!avail.length) { const ks = Object.keys(layers); const k = ks.find((x) => !isSpecialLayer(x)) || ks[0]; return layers[k] || { contours: [], anchors: [] }; }
  if (avail.length === 1 || value == null) return layers[avail[0].name];
  const sorted = avail.slice().sort((a, b) => a.loc - b.loc);
  if (value <= sorted[0].loc) return layers[sorted[0].name];
  if (value >= sorted[sorted.length - 1].loc) return layers[sorted[sorted.length - 1].name];
  for (let i = 0; i < sorted.length - 1; i++) {
    const m1 = sorted[i], m2 = sorted[i + 1];
    if (value >= m1.loc && value <= m2.loc) {
      const g1 = layers[m1.name], g2 = layers[m2.name];
      if (value === m1.loc) return g1;
      if (value === m2.loc) return g2;
      if (!compatible(g1, g2)) {
        warnings.push('“' + raw.name + '” is not compatible between ' + m1.name + ' and ' + m2.name + ' (different paths or points). The nearest master is used.');
        return value - m1.loc < m2.loc - value ? g1 : g2;
      }
      const t = (value - m1.loc) / (m2.loc - m1.loc);
      const g = lerpGeom(g1, g2, t);
      g.masterPair = [m1.name, m2.name];
      return g;
    }
  }
  return layers[sorted[0].name];
}
// Mehrere Achsen: gewichtete Summe aller Master (+ Brace-Ebenen) nach dem Variationsmodell
function blendGeoms(gs, w) {
  const a = gs[0]; const S = (f) => gs.reduce((acc, g, i) => acc + (w[i] ? f(g) * w[i] : 0), 0);
  return {
    contours: a.contours.map((c, ci) => ({ ...c, pts: c.pts.map((p, k) => { const P = (g) => g.contours[ci].pts[k]; return { a: [S((g) => P(g).a[0]), S((g) => P(g).a[1])], l: [S((g) => P(g).l[0]), S((g) => P(g).l[1])], r: [S((g) => P(g).r[0]), S((g) => P(g).r[1])] }; }) })),
    anchors: (a.anchors || []).map((an) => { const F = (g) => (g.anchors || []).find((x) => x.name === an.name) || an; return { name: an.name, x: S((g) => F(g).x), y: S((g) => F(g).y) }; }),
    width: gs.every((g) => g.width != null) ? S((g) => g.width) : a.width,
  };
}
function interpolateND(raw, layers, masters, sp, value, warnings) {
  let avail = masters.filter((m) => layers[m.name]).map((m) => ({ name: m.name, locs: locsOf(m) }));
  const key = (l) => l.join(',');
  const known = new Set(avail.map((m) => key(m.locs)));
  for (const b of sp.braces) { const l = b.locs.slice(); while (l.length < value.length) l.push(avail[0] ? avail[0].locs[l.length] : 0); if (!known.has(key(l))) { known.add(key(l)); avail.push({ name: b.name, locs: l }); } }
  if (!avail.length) { const ks = Object.keys(layers); const k = ks.find((x) => !isSpecialLayer(x)) || ks[0]; return layers[k] || { contours: [], anchors: [] }; }
  if (avail.length === 1) return layers[avail[0].name];
  const exact = avail.find((m) => key(m.locs) === key(value)); if (exact) return layers[exact.name];
  const w = sourceWeights(avail.map((m) => m.locs), value, 0);
  const use = avail.map((m, i) => ({ m, w: w[i] })).filter((x) => Math.abs(x.w) > 1e-9);
  if (use.length === 1 && Math.abs(use[0].w - 1) < 1e-9) return layers[use[0].m.name];
  const gs = use.map((x) => layers[x.m.name]);
  const bad = gs.find((g) => !compatible(gs[0], g));
  if (bad) {
    warnings.push('“' + raw.name + '” is not compatible between the masters (different paths or points). The nearest master is used.');
    let best = use[0]; for (const x of use) if (x.w > best.w) best = x; return layers[best.m.name];
  }
  const g = blendGeoms(gs, use.map((x) => x.w));
  g.masterPair = use.map((x) => x.m.name);
  return g;
}
// Allgemein: Wert je Quelle [{locs, v}] an Ort target (Zahlen gemischt, sonst nächster Wert)
export function blendValues(srcs, target) {
  if (!srcs.length) return undefined;
  const w = sourceWeights(srcs.map((s) => s.locs), target, 0);
  if (srcs.every((s) => typeof s.v === 'number' && !isNaN(s.v))) return srcs.reduce((a, s, i) => a + s.v * w[i], 0);
  let bi = 0; w.forEach((x, i) => { if (x > w[bi]) bi = i; }); return srcs[bi].v;
}
export function checkCompatibility(raws, masters) {
  const problems = [];
  if (masters.length < 2) return problems;
  for (const raw of raws) {
    const ls = masters.map((m) => (raw.layers || {})[m.name]).filter(Boolean);
    const sp = specialLayersOf(raw);
    if (ls.length) for (const b of sp.braces.concat(sp.brackets)) if (!compatible(ls[0], raw.layers[b.name])) {
      const d = (g) => g.contours.length + ' Konturen (' + g.contours.map((c) => c.pts.length).join('/') + ' Punkte)';
      problems.push({ glyph: raw.name, detail: masters[0].name + ': ' + d(ls[0]) + ' ≠ Ebene ' + b.name + ': ' + d(raw.layers[b.name]) });
    }
    for (let i = 1; i < ls.length; i++) if (!compatible(ls[0], ls[i])) {
      const d = (g) => g.contours.length + ' Konturen (' + g.contours.map((c) => c.pts.length).join('/') + ' Punkte)';
      problems.push({ glyph: raw.name, detail: masters[0].name + ': ' + d(ls[0]) + ' ≠ ' + masters[i].name + ': ' + d(ls[i]) });
      break;
    }
  }
  return problems;
}

// ---------- Metriken & Metrik-Schlüssel ----------
const num = (v, d) => (v === undefined || v === null || v === '' || isNaN(+v) ? +d : +v);

// Metrik-Schlüssel wie in Glyphs: "=H", "=o+10", "=|n" (gespiegelt), "=40" (konstant), "=H*0.5"
// Seitenabstand eines Glyphs auf einer bestimmten Höhe (für "=A@200")
function sidebearingAt(g, m, y, side) {
  let xMin = Infinity, xMax = -Infinity;
  for (const c of g.contours) {
    const poly = flatten(c.pts, 16);
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) continue;
      const x = a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
      if (x < xMin) xMin = x; if (x > xMax) xMax = x;
    }
  }
  if (!isFinite(xMin)) return side === 'lsb' ? m.lsb : m.rsb;
  return side === 'lsb' ? xMin + m.dx : m.advance - (xMax + m.dx);
}
// Metrik-Schlüssel wie in Glyphs: "=H", "H", "==H" (nur dieser Master), "=o+10", "=|n" (gespiegelt),
// "=|" (zentriert), "=40" (konstant), "=H*0.5", "=A@200" (gemessen auf Höhe 200)
function evalKey(key, side, ctx, depth) {
  key = String(key).trim().replace(/^==?/, '');
  if (!key) return null;
  if (/^-?\d+(\.\d+)?$/.test(key)) return +key;
  const m = key.match(/^(\|)?([^+\-*/@\s]+)\s*(?:@\s*(-?\d+))?\s*(?:([+\-*/])\s*(-?\d+(?:\.\d+)?))?$/);
  if (!m) { ctx.warnings.push('Metrics key “' + key + '” not understood.'); return null; }
  const mirrored = !!m[1];
  const ref = normalizeName(m[2]);
  const refM = ctx.resolve(ref, depth + 1);
  if (!refM) { ctx.warnings.push('Metrics key refers to an unknown glyph “' + m[2] + '”.'); return null; }
  const realSide = (side === 'lsb') !== mirrored ? 'lsb' : 'rsb';
  let v = side === 'width' ? refM.advance : m[3] !== undefined ? sidebearingAt(ctx.byName[ref], refM, +m[3], realSide) : refM[realSide];
  if (m[4]) { const n = +m[5]; v = m[4] === '+' ? v + n : m[4] === '-' ? v - n : m[4] === '*' ? v * n : v / n; }
  // nicht auf ganze Einheiten runden: sonst verschiebt sich der Umriss um Bruchteile und die Breite um 1 (Glyphs rechnet genau)
  return Math.round(v * 100) / 100;
}

export function computeAllMetrics(project, glyphs, warnings) {
  const byName = {}; glyphs.forEach((g) => (byName[g.name] = g));
  const done = {}, busy = {};
  const ctx = { warnings, resolve: null, byName };
  const resolve = (name, depth = 0) => {
    if (done[name]) return done[name];
    const g = byName[name];
    if (!g || busy[name] || depth > 20) return null;
    busy[name] = true;
    const s = g.settings || {};
    const b = bounds(g.contours);
    let m;
    const isOff = (k) => /^=[+\-]\d/.test(String(s[k] || '').trim());
    const overridden = (s.lsb !== undefined && s.lsb !== '') || (s.rsb !== undefined && s.rsb !== '') || (s.lsbKey && !isOff('lsbKey')) || (s.rsbKey && !isOff('rsbKey'));
    if (s.mode === 'components' && g.compPos && g.compPos.length) {
      // Komponenten an gespeicherter Stelle, eigene Breite (Komponente ohne automatische Ausrichtung, wie in Glyphs)
      const bm = resolve(g.compPos[0].ref, depth + 1);
      // die Komponenten-Umrisse enthalten bereits die Verschiebung der Basisglyphe (ox = x + dx)
      if (bm) { const w = num(s.width, bm.advance); m = { advance: Math.round(w), dx: 0, lsb: b ? Math.round(b.xMin) : 0, rsb: b ? Math.round(w - b.xMax) : 0, bounds: b }; }
    }
    if (!m && g.compositeOf && !overridden && project.autoAlign !== false) {
      const bm = resolve(g.compositeOf, depth + 1);
      if (bm) {
        // automatische Ausrichtung; "=+25"/"=-10" verschiebt die automatischen Abstände
        const offL = isOff('lsbKey') ? +String(s.lsbKey).trim().slice(1) : 0, offR = isOff('rsbKey') ? +String(s.rsbKey).trim().slice(1) : 0;
        m = { advance: bm.advance + offL + offR, dx: bm.dx + offL, lsb: b ? Math.round(b.xMin + bm.dx + offL) : 0, rsb: b ? Math.round(bm.advance + offL + offR - (b.xMax + bm.dx + offL)) : 0, bounds: b, auto: true };
      }
    }
    if (!m) {
      if (!b) {
        // Breiten-Schlüssel kann auch direkt in „width“ stehen („=space“, z. B. aus Glyphs-2-Dateien)
        const wk = s.widthKey || (typeof s.width === 'string' && /^\s*=/.test(s.width) && isNaN(+s.width.replace('=', '')) ? s.width : null);
        let w = wk ? evalKey(wk, 'width', ctx, depth) : null;
        if (w == null) w = s.width != null && s.width !== '' && !isNaN(+s.width) ? +s.width : g.artboardWidth;
        if (w == null || isNaN(w)) w = 0;
        m = { advance: Math.round(w), dx: 0, lsb: 0, rsb: 0, bounds: null };
      } else if (project.metricsMode === 'artboard' || s.mode === 'artboard') {
        const adv = Math.round(g.artboardWidth);
        m = { advance: adv, dx: 0, lsb: Math.round(b.xMin), rsb: Math.round(adv - b.xMax), bounds: b };
      } else {
        const selfL = /^=?\|$/.test(String(s.lsbKey || '').trim()), selfR = /^=?\|$/.test(String(s.rsbKey || '').trim());
        let lsb = s.lsbKey && !selfL ? evalKey(s.lsbKey, 'lsb', ctx, depth) : null;
        let rsb = s.rsbKey && !selfR ? evalKey(s.rsbKey, 'rsb', ctx, depth) : null;
        if (lsb == null) lsb = num(s.lsb, project.defaultLSB);
        if (rsb == null) rsb = num(s.rsb, project.defaultRSB);
        if (selfR) rsb = lsb; else if (selfL) lsb = rsb; // "=|" spiegelt die eigene andere Seite
        m = { advance: Math.round(lsb + (b.xMax - b.xMin) + rsb), dx: lsb - b.xMin, lsb, rsb, bounds: b };
        if (s.widthKey || (s.width !== undefined && s.width !== '' && s.mode === 'width')) {
          const w = s.widthKey ? evalKey(s.widthKey, 'width', ctx, depth) : +s.width;
          if (w != null) { const ink = b.xMax - b.xMin; m.lsb = Math.round((w - ink) / 2); m.dx = m.lsb - b.xMin; m.advance = w; m.rsb = Math.round(w - ink - m.lsb); }
        }
      }
    }
    busy[name] = false;
    done[name] = m;
    return m;
  };
  ctx.resolve = resolve;
  glyphs.forEach((g) => resolve(g.name));
  return done;
}

// ---------- Komponenten / Akzentbuchstaben ----------
function placeMark(base, mark, project, markName) {
  // 1. Anker: Basis "top" + Akzent "_top" (wie in Glyphs)
  for (const ma of mark.anchors || []) {
    if (!ma.name.startsWith('_')) continue;
    const ba = (base.anchors || []).find((a) => a.name === ma.name.slice(1));
    if (ba) return { dx: ba.x - ma.x, dy: ba.y - ma.y, anchor: ma.name.slice(1) };
  }
  // 2. Ohne Anker: horizontal zentrieren, bei Großbuchstaben nach oben verschieben
  const bb = bounds(base.contours), mb = bounds(mark.contours);
  if (!bb || !mb) return { dx: 0, dy: 0 };
  const above = mb.yMin >= project.xHeight * 0.6, below = mb.yMax <= 50;
  let dy = 0;
  if (above && !markName.endsWith('.case') && bb.yMax > project.xHeight + 0.25 * (project.capHeight - project.xHeight)) dy = bb.yMax - project.xHeight;
  let dx = (bb.xMin + bb.xMax) / 2 - (mb.xMin + mb.xMax) / 2;
  if (markName.startsWith('commaaccent') || markName.startsWith('cedilla') || markName.startsWith('ogonek')) {
    if (markName.startsWith('ogonek')) dx = bb.xMax - mb.xMax;
  }
  return { dx, dy, anchor: above ? 'top' : below ? 'bottom' : null };
}

function recipeFor(name, settings, have) {
  if (settings && settings.recipe) {
    const r = String(settings.recipe).split('+').map((s) => normalizeName(s.trim())).filter(Boolean);
    return r.every((p) => have(p)) ? r : null;
  }
  const info = glyphInfo(name);
  if (!info.recipe) return null;
  let r = info.recipe.slice();
  if (info.subCategory === 'Ligature') return null; // Ligaturen werden nur auf Wunsch (Rezept) zusammengesetzt
  if (info.case === 'upper') r = r.map((p, i) => (i > 0 && have(p + '.case') ? p + '.case' : p));
  const ALT = { dotlessi: 'idotless', dotlessj: 'jdotless' }; // Glyphs-3-Namen
  r = r.map((p) => (!have(p) && ALT[p] && have(ALT[p]) ? ALT[p] : p));
  return r.every((p) => have(p)) ? r : null;
}

// Werkzeug „Akzentbuchstaben erzeugen“ (wie „Create Composite“/„Add missing glyphs“ in Glyphs): welche
// Akzentbuchstaben aus vorhandenen Grundbuchstaben und Akzenten entstehen können und welche Teile noch fehlen.
// have(n): Glyph n ist gezeichnet. exists(n): Glyph gibt es schon (gezeichnet oder als Rezept). set: 'de'|'west'|'mittel'|'latein'|'alle'
const SET_RANGES = { de: (u) => [0xc4, 0xd6, 0xdc, 0xe4, 0xf6, 0xfc].includes(u), west: (u) => u >= 0xc0 && u <= 0xff || [0x178].includes(u), mittel: (u) => u >= 0xc0 && u <= 0x17f, latein: (u) => (u >= 0xc0 && u <= 0x24f) || (u >= 0x1e00 && u <= 0x1eff), alle: () => true };
export function compositePlan(have, exists, set = 'latein') {
  const inSet = SET_RANGES[set] || SET_RANGES.latein;
  const ready = [], missing = [], parts = {};
  const ALT = { dotlessi: 'idotless', dotlessj: 'jdotless' };
  for (const name in GLYPH_DB) {
    const e = GLYPH_DB[name]; if (!e.r || exists(name) || !inSet(e.u)) continue;
    const info = glyphInfo(name); if (info.subCategory === 'Ligature') continue;
    let r = e.r.slice();
    if (e.case === 'upper') r = r.map((q, i) => (i > 0 && have(q + '.case') ? q + '.case' : q));
    r = r.map((q) => (!have(q) && ALT[q] && have(ALT[q]) ? ALT[q] : q));
    const miss = r.filter((q) => !have(q));
    const item = { name, ch: String.fromCodePoint(e.u), recipe: r };
    if (!miss.length) ready.push(item); else { item.miss = miss; missing.push(item); for (const q of miss) parts[q] = (parts[q] || 0) + 1; }
  }
  return { ready, missing, parts: Object.entries(parts).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count, ch: charFromName(name) || '' })) };
}

// ---------- Kerning ----------
export function expandKerning(project, glyphNames, settingsOf, dir) {
  const res = new Map(); const rtl = dir === 'rtl';
  /* Rechts-nach-links-Paare (pair.rtl) nur mit dir 'rtl': erste Glyphe über ihre linke Gruppe, zweite über ihre rechte (wie Glyphs) */
  const resolve = (token, side0) => { const side = rtl ? (side0 === 'left' ? 'right' : 'left') : side0;
    token = String(token || '').trim();
    if (!token) return [];
    if (token[0] === '@') {
      const g = token.slice(1);
      return glyphNames.filter((n) => { const s = settingsOf(n); return side === 'left' ? s.rightGroup === g : s.leftGroup === g; });
    }
    if (glyphNames.includes(token)) return [token];
    const norm = normalizeName(token);
    return glyphNames.includes(norm) ? [norm] : [];
  };
  for (const pair of project.kerning || []) {
    if (!!pair.rtl !== rtl) continue;
    const v = Math.round(+pair.value);
    if (isNaN(v)) continue;
    const prio = (String(pair.left).trim()[0] === '@' ? 0 : 1) + (String(pair.right).trim()[0] === '@' ? 0 : 1);
    for (const l of resolve(pair.left, 'left')) for (const r of resolve(pair.right, 'right')) {
      const k = l + '|' + r, cur = res.get(k);
      if (!cur || prio >= cur.prio) res.set(k, { value: v, prio });
    }
  }
  for (const [k, v] of res) if (!v.value) res.delete(k); // Ausnahme mit 0 hebt Gruppenkerning auf
  return res;
}

// Kerning-Wert pro Master (k.mv = {Master: Wert}) für eine Achsenposition interpolieren
export function kernValueAt(k, masters, loc) {
  if (!k.mv || !masters || masters.length < 2 || loc == null) return +k.value;
  if (Array.isArray(loc)) return Math.round(blendValues(masters.map((m) => ({ locs: locsOf(m), v: k.mv[m.name] !== undefined && k.mv[m.name] !== '' ? +k.mv[m.name] : +k.value })), loc));
  const pts = masters.map((m) => [m.loc, k.mv[m.name] !== undefined && k.mv[m.name] !== '' ? +k.mv[m.name] : +k.value]).sort((a, b) => a[0] - b[0]);
  if (loc <= pts[0][0]) return pts[0][1];
  if (loc >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  for (let i = 0; i < pts.length - 1; i++) if (loc >= pts[i][0] && loc <= pts[i + 1][0]) { const t = (loc - pts[i][0]) / (pts[i + 1][0] - pts[i][0]); return Math.round(pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t); }
  return +k.value;
}

// ---------- Binär-Helfer ----------
class W {
  constructor() { this.a = []; }
  u16(v) { this.a.push((v >> 8) & 255, v & 255); }
  i16(v) { v = Math.round(v); this.u16(v < 0 ? v + 65536 : v); }
  u32(v) { this.a.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); }
  f2dot14(v) { this.i16(Math.max(-32768, Math.min(32767, Math.round(v * 16384)))); }
  tag(t) { for (let i = 0; i < 4; i++) this.a.push(t.charCodeAt(i)); }
  raw(b) { for (let i = 0; i < b.length; i++) this.a.push(b[i]); }
  get length() { return this.a.length; }
  bytes() { return Uint8Array.from(this.a); }
}
// COLR Version 1 (Farbebenen mit freien Farben, Transparenz und Verläufen wie in Glyphs 3)
// bases: [{gid, layers:[{gid, paint}]}], paint: {solid:idx, alpha} | {linear:{p0,p1,stops}} | {radial:{c,r,stops}}; stops: [{o, idx, alpha}]
function makeCOLRv1(bases) {
  const u8 = (w, v) => w.a.push(v & 255);
  const u24 = (w, v) => w.a.push((v >> 16) & 255, (v >> 8) & 255, v & 255);
  const colorLine = (stops) => { const w = new W(); u8(w, 0); w.u16(stops.length); for (const st of stops) { w.f2dot14(st.o); w.u16(st.idx); w.f2dot14(st.alpha == null ? 1 : st.alpha); } return w.bytes(); };
  const paintBytes = (pt) => {
    const w = new W();
    if (pt.linear) { const { p0, p1 } = pt.linear; const p2 = [p0[0] + (p1[1] - p0[1]), p0[1] - (p1[0] - p0[0])]; u8(w, 4); u24(w, 16); [p0[0], p0[1], p1[0], p1[1], p2[0], p2[1]].forEach((v) => w.i16(v)); w.raw(colorLine(pt.linear.stops)); return w.bytes(); }
    if (pt.radial) { const { c, r } = pt.radial; u8(w, 6); u24(w, 16); w.i16(c[0]); w.i16(c[1]); w.u16(0); w.i16(c[0]); w.i16(c[1]); w.u16(Math.max(0, Math.min(65535, Math.round(r)))); w.raw(colorLine(pt.radial.stops)); return w.bytes(); }
    u8(w, 2); w.u16(pt.solid); w.f2dot14(pt.alpha == null ? 1 : pt.alpha); return w.bytes();
  };
  // LayerList: je Ebene PaintGlyph (Format 10) -> Füllung
  const layerPaints = []; const baseRecs = [];
  for (const b of bases.slice().sort((x, y) => x.gid - y.gid)) {
    baseRecs.push({ gid: b.gid, first: layerPaints.length, n: b.layers.length });
    for (const L of b.layers) { const child = paintBytes(L.paint); const w = new W(); u8(w, 10); u24(w, 6); w.u16(L.gid); w.raw(child); layerPaints.push(w.bytes()); }
  }
  const ll = new W(); ll.u32(layerPaints.length); let off = 4 + 4 * layerPaints.length; layerPaints.forEach((x) => { ll.u32(off); off += x.length; }); layerPaints.forEach((x) => ll.raw(x));
  const bl = new W(); bl.u32(baseRecs.length); const colrLayers = baseRecs.map((r) => { const w = new W(); u8(w, 1); u8(w, r.n); w.u32(r.first); return w.bytes(); });
  off = 4 + 6 * baseRecs.length; baseRecs.forEach((r, i) => { bl.u16(r.gid); bl.u32(off); off += colrLayers[i].length; }); colrLayers.forEach((x) => bl.raw(x));
  const H = 34; const w = new W();
  w.u16(1); w.u16(0); w.u32(0); w.u32(0); w.u16(0); w.u32(H); w.u32(H + bl.length); w.u32(0); w.u32(0); w.u32(0);
  w.raw(bl.bytes()); w.raw(ll.bytes()); return w.bytes();
}
function makeCPAL(colors /* [[r,g,b,a] 0..255] */) {
  const w = new W(); const n = Math.max(1, colors.length);
  w.u16(0); w.u16(n); w.u16(1); w.u16(n); w.u32(14); w.u16(0);
  for (let i = 0; i < n; i++) { const [r, g, b, a] = colors[i] || [0, 0, 0, 255]; w.a.push(b & 255, g & 255, r & 255, a & 255); }
  return w.bytes();
}
const coverage = (gids) => { const w = new W(); w.u16(1); w.u16(gids.length); gids.forEach((g) => w.u16(g)); return w.bytes(); };

// PairPos Format 1 (Kerning)
// Variationsspeicher (ItemVariationStore) für GPOS-Werte im variablen Font: eine Achse, Regionen wie in gvar
function makeVarStore(regions /* [{start, peak, end}] */) {
  const rows = [], index = new Map();
  return {
    idx(deltas) { const d = deltas.map((x) => Math.round(x)); if (d.every((x) => x === 0)) return null; const k = d.join(','); if (!index.has(k)) { index.set(k, rows.length); rows.push(d); } return index.get(k); },
    get size() { return rows.length; },
    bytes() {
      const nAx = Array.isArray(regions[0]) ? regions[0].length : 1; const rl = new W(); rl.u16(nAx); rl.u16(regions.length); for (const r0 of regions) for (const r of [].concat(r0)) { rl.f2dot14(r.start); rl.f2dot14(r.peak); rl.f2dot14(r.end); }
      const id = new W(); id.u16(rows.length); id.u16(regions.length); id.u16(regions.length); regions.forEach((_, i) => id.u16(i)); for (const r of rows) r.forEach((x) => id.i16(Math.max(-32768, Math.min(32767, x))));
      const w = new W(); w.u16(1); w.u32(12); w.u16(1); w.u32(12 + rl.length); w.raw(rl.bytes()); w.raw(id.bytes());
      return w.bytes();
    },
  };
}
const varDevice = (inner) => { const w = new W(); w.u16(0); w.u16(inner); w.u16(0x8000); return w.bytes(); };
function kernSubtables(pairs, devOf /* (l, r, v) -> varIdx|null */, rtl) { const vert = rtl === 'vert'; if (vert) { rtl = false; devOf = null; } /* vert: senkrechtes Kerning (vkrn), Wert als YAdvance */ /* rtl: Wert als <v 0 v 0> (XPlacement + XAdvance, wie ufo2ft) */
  const byLeft = new Map();
  for (const [l, r, v] of pairs) { if (!byLeft.has(l)) byLeft.set(l, []); byLeft.get(l).push([r, v]); }
  const lefts = [...byLeft.keys()].sort((a, b) => a - b);
  for (const l of lefts) byLeft.get(l).sort((a, b) => a[0] - b[0]);
  const recSz = vert ? 4 : rtl ? (devOf ? 10 : 6) : (devOf ? 6 : 4);
  const chunks = []; let cur = [], size = 0;
  for (const l of lefts) { const sz = 6 + byLeft.get(l).length * (recSz + (devOf ? 6 : 0)); if (size + sz > 40000 && cur.length) { chunks.push(cur); cur = []; size = 0; } cur.push(l); size += sz; }
  if (cur.length) chunks.push(cur);
  return chunks.map((ls) => {
    const cov = coverage(ls);
    let off = 10 + 2 * ls.length;
    const psOffs = ls.map((l) => { const o = off; off += 2 + byLeft.get(l).length * recSz; return o; });
    const covOff = off; off += cov.length;
    const devs = [], devAt = new Map();
    const devOff = (l, r, v) => { const ix = devOf(l, r, v); if (ix == null) return 0; if (!devAt.has(ix)) { devAt.set(ix, off); devs.push(varDevice(ix)); off += 6; } return devAt.get(ix); };
    // Geräte-Offsets zählen ab Beginn des PairSets (OpenType-Spezifikation, ValueRecord in PairPosFormat1)
    const pairSets = ls.map((l, k) => { const b = new W(); const list = byLeft.get(l); b.u16(list.length); for (const [r, v] of list) { b.u16(r); if (rtl) b.i16(v); b.i16(v); if (devOf) { const o = devOff(l, r, v); if (rtl) b.u16(o ? o - psOffs[k] : 0); b.u16(o ? o - psOffs[k] : 0); } } return b.bytes(); });
    if (off > 65535) throw new Error('Kerning table too large');
    const w = new W();
    w.u16(1); w.u16(covOff); w.u16(vert ? 0x0008 : rtl ? (devOf ? 0x0055 : 0x0005) : (devOf ? 0x0044 : 0x0004)); w.u16(0); w.u16(ls.length);
    psOffs.forEach((o) => w.u16(o)); pairSets.forEach((p) => w.raw(p)); w.raw(cov); devs.forEach((d) => w.raw(d));
    return w.bytes();
  });
}
// MarkBasePos Format 1 (Akzente an Ankern)
function markBaseSubtable(marks, bases) {
  marks.sort((a, b) => a[0] - b[0]); bases.sort((a, b) => a[0] - b[0]);
  // Format 3 mit Variations-Geräten, wenn sich der Anker zwischen den Mastern bewegt
  const anchorT = (x, y, v) => { const w = new W(); if (v && (v[0] != null || v[1] != null)) { w.u16(3); w.i16(Math.round(x)); w.i16(Math.round(y)); let o = 10; w.u16(v[0] != null ? o : 0); if (v[0] != null) o += 6; w.u16(v[1] != null ? o : 0); if (v[0] != null) w.raw(varDevice(v[0])); if (v[1] != null) w.raw(varDevice(v[1])); return w.bytes(); } w.u16(1); w.i16(Math.round(x)); w.i16(Math.round(y)); return w.bytes(); };
  const ma = new W(); ma.u16(marks.length);
  let off = 2 + marks.length * 4; const mAnch = marks.map((m) => anchorT(m[1], m[2], m[3]));
  mAnch.forEach((a) => { ma.u16(0); ma.u16(off); off += a.length; }); mAnch.forEach((a) => ma.raw(a));
  const ba = new W(); ba.u16(bases.length);
  off = 2 + bases.length * 2; const bAnch = bases.map((b) => anchorT(b[1], b[2], b[3]));
  bAnch.forEach((a) => { ba.u16(off); off += a.length; }); bAnch.forEach((a) => ba.raw(a));
  const mc = coverage(marks.map((m) => m[0])), bc = coverage(bases.map((b) => b[0]));
  const mab = ma.bytes(), bab = ba.bytes();
  const w = new W(); const h = 12;
  w.u16(1); w.u16(h); w.u16(h + mc.length); w.u16(1); w.u16(h + mc.length + bc.length); w.u16(h + mc.length + bc.length + mab.length);
  w.raw(mc); w.raw(bc); w.raw(mab); w.raw(bab);
  return w.bytes();
}
// GDEF mit Glyphenklassen (1 Basis, 2 Ligatur, 3 Mark)
function makeGDEF(classes /* [[gid, cls]] */, markSets = [], varStore = null, markAttach = [] /* [[gids] je Klasse 1..n] */, ligCarets = [] /* [[gid, [x…]]] aus caret_1…-Ankern */) {
  const classDef = (pairs) => {
    pairs = pairs.slice().sort((a, b) => a[0] - b[0]);
    const ranges = [];
    for (const [g, c] of pairs) { const r = ranges[ranges.length - 1]; if (r && r[1] === g - 1 && r[2] === c) r[1] = g; else ranges.push([g, g, c]); }
    const cd = new W(); cd.u16(2); cd.u16(ranges.length); ranges.forEach((r) => { cd.u16(r[0]); cd.u16(r[1]); cd.u16(r[2]); }); return cd.bytes();
  };
  const cdb = classDef(classes);
  const seen = new Set(); const maPairs = [];
  markAttach.forEach((gs, i) => { for (const g of gs) if (g >= 0 && !seen.has(g)) { seen.add(g); maPairs.push([g, i + 1]); } });
  const mab = maPairs.length ? classDef(maPairs) : null;
  /* Handbuch: Ligatur-Carets (caret_1, caret_2 …) → GDEF LigCaretList (CaretValue Format 1) */
  let lcb = null; const lcs = ligCarets.filter((x) => x[0] >= 0 && x[1].length).sort((a, b) => a[0] - b[0]).filter((x, i, A) => !i || A[i - 1][0] !== x[0]);
  if (lcs.length) { const cov = new W(); cov.u16(1); cov.u16(lcs.length); lcs.forEach((x) => cov.u16(x[0])); const covB = cov.bytes();
    const ligs = lcs.map(([, xs]) => { const w2 = new W(); w2.u16(xs.length); xs.forEach((_, k) => w2.u16(2 + xs.length * 2 + k * 4)); xs.forEach((x) => { w2.u16(1); w2.u16(Math.round(x) & 0xffff); }); return w2.bytes(); });
    const head = 4 + lcs.length * 2; const w = new W(); w.u16(head); w.u16(lcs.length); let off = head + covB.length; for (const lb of ligs) { w.u16(off); off += lb.length; } w.raw(covB); ligs.forEach((lb) => w.raw(lb)); lcb = w.bytes(); }
  let msb = null;
  if (markSets.length) { const covs = markSets.map((gs) => { const g = [...new Set(gs)].sort((a, b) => a - b); const w = new W(); w.u16(1); w.u16(g.length); g.forEach((x) => w.u16(x)); return w.bytes(); }); const ms = new W(); ms.u16(1); ms.u16(covs.length); let o = 4 + 4 * covs.length; covs.forEach((c) => { ms.u16(0); ms.u16(o); o += c.length; }); covs.forEach((c) => ms.raw(c)); msb = ms.bytes(); }
  // Version 1.0 (12 Byte Kopf), 1.2 (+ Mark-Filter-Sets, 14), 1.3 (+ ItemVariationStore, 18)
  const minor = varStore ? 3 : msb ? 2 : 0; const h = minor === 3 ? 18 : minor === 2 ? 14 : 12;
  let o = h; const oCd = o; o += cdb.length; const oLc = lcb ? o : 0; if (lcb) o += lcb.length; const oMa = mab ? o : 0; if (mab) o += mab.length; const oMs = msb ? o : 0; if (msb) o += msb.length; const oVs = varStore ? o : 0;
  const w = new W(); w.u16(1); w.u16(minor); w.u16(oCd); w.u16(0); w.u16(oLc); w.u16(oMa);
  if (minor >= 2) w.u16(oMs); if (minor === 3) w.u32(oVs);
  w.raw(cdb); if (lcb) w.raw(lcb); if (mab) w.raw(mab); if (msb) w.raw(msb); if (varStore) w.raw(varStore);
  return w.bytes();
}
// Namen ab ID 256 (z. B. für benannte Stilsets) an die name-Tabelle anhängen
function appendNames(nameTable, records /* [{id, text}] */) {
  const dv = new DataView(nameTable.buffer, nameTable.byteOffset, nameTable.byteLength);
  const count = dv.getUint16(2), strOff = dv.getUint16(4);
  const recs = [];
  for (let i = 0; i < count; i++) { const o = 6 + i * 12; const len = dv.getUint16(o + 8), off = dv.getUint16(o + 10); recs.push({ pid: dv.getUint16(o), eid: dv.getUint16(o + 2), lid: dv.getUint16(o + 4), nid: dv.getUint16(o + 6), bytes: nameTable.slice(strOff + off, strOff + off + len) }); }
  for (const r of records) { const b = []; for (const ch of String(r.text)) { const c = ch.codePointAt(0); if (c > 0xffff) { const v = c - 0x10000; const hi = 0xd800 + (v >> 10), lo = 0xdc00 + (v & 1023); b.push(hi >> 8, hi & 255, lo >> 8, lo & 255); } else b.push(c >> 8, c & 255); } recs.push({ pid: 3, eid: 1, lid: r.lid || 0x409, nid: r.id, bytes: Uint8Array.from(b) }); }
  recs.sort((a, b) => a.pid - b.pid || a.eid - b.eid || a.lid - b.lid || a.nid - b.nid);
  const w = new W(); w.u16(0); w.u16(recs.length); w.u16(6 + recs.length * 12);
  let off = 0; for (const r of recs) { w.u16(r.pid); w.u16(r.eid); w.u16(r.lid); w.u16(r.nid); w.u16(r.bytes.length); w.u16(off); off += r.bytes.length; }
  for (const r of recs) w.raw(r.bytes);
  return w.bytes();
}
// Vollständige GPOS-Tabelle aus Lookups [{feature, type, subtables}]
function makeGPOS(lookups) {
  const lookupBytes = lookups.map((lk) => {
    const w = new W(); w.u16(lk.type); w.u16(0); w.u16(lk.subtables.length);
    let off = 6 + 2 * lk.subtables.length;
    lk.subtables.forEach((s) => { w.u16(off); off += s.length; }); lk.subtables.forEach((s) => w.raw(s));
    if (w.length > 65000) throw new Error('Too many kerning pairs (table too large).');
    return w.bytes();
  });
  const ll = new W(); ll.u16(lookupBytes.length);
  let off = 2 + 2 * lookupBytes.length; lookupBytes.forEach((b) => { ll.u16(off); off += b.length; }); lookupBytes.forEach((b) => ll.raw(b));
  const feats = [...new Set(lookups.map((l) => l.feature))].sort();
  const fl = new W(); fl.u16(feats.length);
  const fTables = feats.map((f) => { const w = new W(); const idx = lookups.map((l, i) => (l.feature === f ? i : -1)).filter((i) => i >= 0); w.u16(0); w.u16(idx.length); idx.forEach((i) => w.u16(i)); return w.bytes(); });
  off = 2 + 6 * feats.length; feats.forEach((f, i) => { fl.tag(f); fl.u16(off); off += fTables[i].length; }); fTables.forEach((t) => fl.raw(t));
  const langSys = () => { const b = new W(); b.u16(0); b.u16(0xffff); b.u16(feats.length); feats.forEach((_, i) => b.u16(i)); return b.bytes(); };
  const script = () => { const b = new W(); b.u16(4); b.u16(0); b.raw(langSys()); return b.bytes(); };
  const sc = script(); const sl = new W(); sl.u16(2);
  sl.tag('DFLT'); sl.u16(14); sl.tag('latn'); sl.u16(14 + sc.length); sl.raw(sc); sl.raw(script());
  const slb = sl.bytes(), flb = fl.bytes(), llb = ll.bytes();
  const g = new W(); g.u16(1); g.u16(0); g.u16(10); g.u16(10 + slb.length); g.u16(10 + slb.length + flb.length);
  g.raw(slb); g.raw(flb); g.raw(llb);
  return g.bytes();
}

// ---------- sfnt-Tabellen lesen/schreiben ----------
export function readTables(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const n = dv.getUint16(4), tables = {};
  for (let i = 0; i < n; i++) {
    const o = 12 + i * 16, tag = String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]);
    tables[tag] = u8.slice(dv.getUint32(o + 8), dv.getUint32(o + 8) + dv.getUint32(o + 12));
  }
  return { flavor: dv.getUint32(0), tables };
}
function checksum(b) {
  const p = new Uint8Array(Math.ceil(b.length / 4) * 4); p.set(b);
  const dv = new DataView(p.buffer); let s = 0;
  for (let i = 0; i < p.length; i += 4) s = (s + dv.getUint32(i)) >>> 0;
  return s;
}
export function writeTables(flavor, tables) {
  const tags = Object.keys(tables).sort(), n = tags.length;
  let es = 0; while ((1 << (es + 1)) <= n) es++;
  const sr = (1 << es) * 16; let off = 12 + n * 16;
  const offs = tags.map((t) => { const o = off; off += Math.ceil(tables[t].length / 4) * 4; return o; });
  const out = new Uint8Array(off), dv = new DataView(out.buffer);
  dv.setUint32(0, flavor); dv.setUint16(4, n); dv.setUint16(6, sr); dv.setUint16(8, es); dv.setUint16(10, n * 16 - sr);
  if (tables.head) { tables.head = tables.head.slice(); new DataView(tables.head.buffer).setUint32(8, 0); }
  tags.forEach((t, i) => {
    const o = 12 + i * 16; for (let k = 0; k < 4; k++) out[o + k] = t.charCodeAt(k);
    dv.setUint32(o + 4, checksum(tables[t])); dv.setUint32(o + 8, offs[i]); dv.setUint32(o + 12, tables[t].length);
    out.set(tables[t], offs[i]);
  });
  if (tables.head) dv.setUint32(offs[tags.indexOf('head')] + 8, (0xb1b0afba - checksum(out)) >>> 0);
  return out;
}
export function applyComposites(ttf, plan) { return applyCompositesRaw(ttf, plan, readTables, writeTables); }
export function setTables(buf, extra, drop = []) {
  const { flavor, tables } = readTables(buf);
  drop.forEach((t) => delete tables[t]); Object.assign(tables, extra);
  return writeTables(flavor, tables);
}
// post-Tabelle Version 2 mit Glyphennamen (für TTF)
function makePostV2(names, italicAngle) {
  const w = new W();
  w.u16(2); w.u16(0); // Version 2.0
  const ia = Math.round((+italicAngle || 0) * 65536); w.u16((ia >>> 16) & 0xffff); w.u16(ia & 0xffff);
  w.i16(-100); w.i16(50); // underlinePosition, underlineThickness
  for (let i = 0; i < 5; i++) { w.u16(0); w.u16(0); } // isFixedPitch + 4x Speicherangaben (je 32 Bit)
  w.u16(names.length);
  const extra = [];
  names.forEach((n, i) => { if (i === 0) w.u16(0); else { w.u16(258 + extra.length); extra.push(n); } });
  for (const n of extra) { const b = [...n].map((c) => c.charCodeAt(0) & 127).slice(0, 63); w.raw([b.length]); w.raw(b); }
  return w.bytes();
}
// WOFF 1.0
export function makeWOFF(sfnt) {
  const { flavor, tables } = readTables(sfnt);
  const tags = Object.keys(tables).sort();
  const entries = tags.map((t) => { const orig = tables[t]; const comp = deflate(orig); return { t, orig, data: comp.length < orig.length ? comp : orig }; });
  let off = 44 + 20 * tags.length;
  const offs = entries.map((e) => { const o = off; off += Math.ceil(e.data.length / 4) * 4; return o; });
  const total = 12 + 16 * tags.length + entries.reduce((s, e) => s + Math.ceil(e.orig.length / 4) * 4, 0);
  const out = new Uint8Array(off), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x774f4646); dv.setUint32(4, flavor); dv.setUint32(8, off); dv.setUint16(12, tags.length);
  dv.setUint32(16, total); dv.setUint16(20, 1); dv.setUint16(22, 0);
  entries.forEach((e, i) => {
    const o = 44 + i * 20; for (let k = 0; k < 4; k++) out[o + k] = e.t.charCodeAt(k);
    dv.setUint32(o + 4, offs[i]); dv.setUint32(o + 8, e.data.length); dv.setUint32(o + 12, e.orig.length); dv.setUint32(o + 16, checksum(e.orig));
    out.set(e.data, offs[i]);
  });
  return out;
}

// Nicht-Abstand-Akzente (z. B. dieresiscomb) bekommen beim Export die Breite 0 – wie in Glyphs
// Unicode-Stelle eines Glyphen (auch für .case/.ss01-Varianten über den Grundnamen); in buildFont gefüllt
let UNI_OF = {};
const uniOf = (name) => { if (UNI_OF[name] != null) return UNI_OF[name]; const ch = charFromName(name); return ch ? ch.codePointAt(0) : null; };
// nicht-spacing Marke laut Unicode (Mn/Me), wenn die Glyphen-Datenbank den Namen nicht kennt
const isNonspacingCode = (cp) => cp != null && cp > 0 && /^[\p{Mn}\p{Me}]$/u.test(String.fromCodePoint(cp));
const zeroWidthMark = (g) => { if (!(g.settings && (g.settings.category || g.settings.keepWidth)) && glyphInfo(g.name).category !== 'Mark' && isNonspacingCode(uniOf(g.name.split('.')[0]))) return true;
  const info = glyphInfo(g.name); const base = g.name.split('.')[0]; const markLig = base.includes('_') && base.split('_').every((x) => x && glyphInfo(x).category === 'Mark'); const cat = (g.settings && g.settings.category) || (markLig ? 'Mark' : info.category); const sub = (g.settings && g.settings.subCategory) || info.subCategory; return cat === 'Mark' && (sub === 'Nonspacing' || markLig || (!sub && /comb(\.|$)/.test(g.name))) && !(g.settings && g.settings.keepWidth); };
let GRID = 1; // Rasterweite (Schriftinfo → Other Settings)
const gridRound = (v) => (GRID > 0 ? Math.round(v / GRID) * GRID : Math.round(v * 100) / 100);
export function contoursToPath(contours, dx, dy = 0) {
  const path = new opentype.Path(), R = gridRound;
  for (const c of contours) {
    const pts = c.pts; if (pts.length < 2) continue;
    path.moveTo(R(pts[0].a[0] + dx), R(pts[0].a[1] + dy));
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      const straight = R(p.r[0]) === R(p.a[0]) && R(p.r[1]) === R(p.a[1]) && R(q.l[0]) === R(q.a[0]) && R(q.l[1]) === R(q.a[1]);
      if (straight) path.lineTo(R(q.a[0] + dx), R(q.a[1] + dy));
      else path.curveTo(R(p.r[0] + dx), R(p.r[1] + dy), R(q.l[0] + dx), R(q.l[1] + dy), R(q.a[0] + dx), R(q.a[1] + dy));
    }
    path.close();
  }
  return path;
}

// ---------- Automatische Features (wie Glyphs aus den Glyphennamen) ----------
const SUFFIX_FEATURES = {
  sc: 'smcp', smcp: 'smcp', c2sc: 'c2sc', case: 'case', osf: 'onum', onum: 'onum', lf: 'lnum', lnum: 'lnum',
  tf: 'tnum', tnum: 'tnum', pf: 'pnum', pnum: 'pnum', sups: 'sups', superior: 'sups', subs: 'subs', inferior: 'subs', sinf: 'sinf',
  zero: 'zero', pc: 'pcap', pcap: 'pcap', c2pc: 'c2pc', tosf: 'tosf', swsh: 'swsh', titl: 'titl', salt: 'salt', alt: 'salt', ordn: 'ordn', numr: 'numr', dnom: 'dnom', hist: 'hist', init: 'init', fina: 'fina', medi: 'medi', isol: 'isol',
  med2: 'med2', fin2: 'fin2', fin3: 'fin3', unic: 'unic', /* Syrisch (Alaph-Formen), Unicase */
  /* Breiten (CJK/Kana), Japanisch, Kursiv, Ruby, vertikal: wie Glyphs aus den Endungen */
  full: 'fwid', fullwidth: 'fwid', half: 'hwid', halfwidth: 'hwid', proportional: 'pwid', qartwidth: 'qwid', quarterwidth: 'qwid', thirdwidth: 'twid',
  hojo: 'hojo', italic: 'ital', ruby: 'ruby', vert: 'vrt2', hori: 'hkna', ornm: 'ornm',
};
const KANA = (n) => /^[a-z]+-(hira|kata)$/.test(n) || /(hiragana|katakana)/i.test(n);
const DIGW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const LIGA_STD = new Set(['f_f_i', 'f_f_l', 'f_f', 'f_i', 'f_l', 'fi', 'fl', 'lu_lakkhangyao-thai', 'ru_lakkhangyao-thai']);
export function autoFeatures(names) {
  const has = new Set(names);
  const singles = {}; const ligs = { liga: [], dlig: [], rlig: [], hlig: [], afrc: [] }; const alts = {};
  const addS = (f, a, b) => { (singles[f] = singles[f] || []).push([a, b]); };
  for (const n of names) {
    const dot = n.indexOf('.', 1);
    const base = dot > 0 ? n.slice(0, dot) : n, suf = dot > 0 ? n.slice(dot + 1) : '';
    if (base.includes('_') && !base.startsWith('_')) {
      // Schrift-Endung (lam_alef-ar): gilt für alle Teile; Devanagari-Konjunkte macht autodeva.js
      const sm = base.match(/^(.+?)(-[a-z]{2,4})$/); if (sm && sm[2] === '-deva') continue;
      const parts = sm ? sm[1].split('_').map((p) => p + sm[2]) : base.split('_');
      /* Handbuch (liga): nur die Standardliste f_f_i, f_f_l, f_f, fi, fl, lu/ru_lakkhangyao-thai kommt ohne Endung in liga, alle anderen in dlig.
         Ductus-Zusatz: Icon-Ligaturen mit Unicode im Privatbereich (h_e_a_r_t = U+E000) bleiben in liga, sonst gingen Icon-Schriften nicht. */
      const uu = uniOf(n); const pua = uu != null && uu >= 0xe000 && uu <= 0xf8ff;
      const latinDlig = !suf && !(sm && sm[2] === '-ar') && !LIGA_STD.has(base) && !pua;
      if (parts.every((p) => has.has(p))) ligs[suf === 'hlig' || suf === 'hist' || parts.includes('longs') ? 'hlig' : suf === 'dlig' || latinDlig ? 'dlig' : suf === 'rlig' || (sm && sm[2] === '-ar') ? 'rlig' : 'liga'].push([parts, n]);
      continue;
    }
    // Ligaturen mit eigenem Unicode ohne Unterstrich (fi, fl, ffi …): Bestandteile aus der Unicode-Zerlegung, wie Glyphs
    if (!suf || suf === 'dlig') {
      const ch = charFromName(base); const cp = ch ? ch.codePointAt(0) : 0;
      if (cp >= 0xfb00 && cp <= 0xfb06) {
        const parts = [...ch.normalize('NFKD')].map((c) => glyphNameFor(c));
        if (parts.length > 1 && parts.every((p) => has.has(p)) && !has.has(parts.join('_') + (suf ? '.' + suf : ''))) { ligs[suf === 'dlig' || cp >= 0xfb05 ? 'dlig' : 'liga'].push([parts, n]); continue; }
      }
    }
    /* Nut-Brüche wie oneovertwo: afrc aus Ziffer, Schrägstrich, Ziffer */
    if (!suf) { const fm = new RegExp('^((?:' + DIGW.join('|') + ')+)over((?:' + DIGW.join('|') + ')+)$').exec(base); if (fm) { const dg = (x) => x.match(new RegExp(DIGW.join('|'), 'g')); const sl = has.has('slash') ? 'slash' : has.has('fraction') ? 'fraction' : null; const parts = sl ? dg(fm[1]).concat([sl], dg(fm[2])) : null; if (parts && parts.every((q) => has.has(q))) { ligs.afrc.push([parts, n]); continue; } } }
    if (!suf || !has.has(base)) continue;
    let m;
    if ((m = suf.match(/^(ss\d\d|cv\d\d)$/))) addS(m[1], base, n);
    else if (SUFFIX_FEATURES[suf]) {
      const f = SUFFIX_FEATURES[suf];
      if (f === 'pcap') {
        if (glyphInfo(base).case === 'upper') addS('c2pc', base, n);
        else { addS('pcap', base, n); const ch = charFromName(base); if (ch && ch.toUpperCase() !== ch) { const up = glyphNameFor(ch.toUpperCase()); if (has.has(up) && !has.has(up + '.pc')) addS('c2pc', up, n); } }
      } else if (f === 'tosf') {
        // tabular oldstyle: onum from tabular lining (.tf), tnum from proportional oldstyle (.osf), wie Glyphs
        if (has.has(base + '.tf')) addS('onum', base + '.tf', n); if (has.has(base + '.osf')) addS('tnum', base + '.osf', n);
      } else if (f === 'smcp') {
        if (glyphInfo(base).case === 'upper') addS('c2sc', base, n);
        else {
          addS('smcp', base, n);
          const ch = charFromName(base);
          if (ch && ch.toUpperCase() !== ch) { const up = glyphNameFor(ch.toUpperCase()); if (has.has(up) && !has.has(up + '.sc')) addS('c2sc', up, n); }
        }
      } else if (KANA(base) && (f === 'pwid' || f === 'vrt2')) { addS(f === 'pwid' ? 'pkna' : 'vkna', base, n); if (f === 'vrt2') addS('vrt2', base, n); }
      else if (f === 'ornm') { if (/^[A-Za-z]$/.test(base) && has.has('bullet')) { addS('ornm', base, n); (alts.__ornm = alts.__ornm || []).push(n); } }
      else { addS(f, base, n);
        /* Handbuch-Tabelle: pnum aus .osf/.lf, lnum aus .lf/.tf, case aus .lf bei Ziffern (eigene .pnum/.lnum/.case haben Vorrang) */
        const hs = (x) => has.has(base + '.' + x);
        if (suf === 'lf') { if (!hs('pf') && !hs('pnum')) addS('pnum', base, n); if (!hs('case') && (glyphInfo(base).category === 'Number')) addS('case', base, n); }
        else if (suf === 'osf') { if (!hs('pf') && !hs('pnum') && !hs('lf')) addS('pnum', base, n); }
        else if (suf === 'tf') { if (!hs('lnum') && !hs('lf')) addS('lnum', base, n); } }
    } else if ((m = suf.match(/^(alt|salt)\d+$/))) (alts[base] = alts[base] || []).push(n);
  }
  for (const b in alts) alts[b].sort();
  return { singles, ligs, alts };
}

// Automatischer Feature-Code wie in Glyphs (aus Glyphennamen). Features, die im eigenen Code stehen, ersetzen den
// automatischen Code – außer sie enthalten „# Automatic Code“, dann wird er dort eingefügt.
const AUTO_ORDER = ['aalt', 'ccmp', 'locl', 'subs', 'sinf', 'sups', 'numr', 'dnom', 'afrc', 'frac', 'ordn', 'case', 'tnum', 'pnum', 'onum', 'lnum', 'zero', 'smcp', 'c2sc', 'pcap', 'c2pc', 'liga', 'dlig', 'hlig', 'hist', 'titl', 'ornm', 'fwid', 'hwid', 'pwid', 'qwid', 'twid', 'hkna', 'vkna', 'pkna', 'hojo', 'ital', 'ruby', 'vrt2', 'salt', 'swsh', 'isol', 'init', 'medi', 'med2', 'fina', 'fin2', 'fin3', 'unic', 'rlig', ...DEVA_ORDER];
const TOP_MARKS = ['gravecomb', 'acutecomb', 'circumflexcomb', 'tildecomb', 'macroncomb', 'brevecomb', 'dotaccentcomb', 'dieresiscomb', 'hookabovecomb', 'ringcomb', 'hungarumlautcomb', 'caroncomb', 'commaturnedabovecomb', 'horncomb'];
/* Custom Parameter für die automatische Feature-Erzeugung. „Keep UI-Font Bounding Box“ (Handbuch): Konjunkte stapeln nicht
   nach unten – der automatische cjct-Code für Oriya entfällt, die Folge bleibt Konsonant + Halant + Konsonant (bzw. blwf-Form). */
export function autoFeaOpts(project) {
  const c = ((project && project.customParams) || []).find((x) => x && x.name === 'Keep UI-Font Bounding Box' && !x.disabled);
  const keep = !!c && !(c.value === false || c.value === 0 || c.value === '0');
  return keep ? { indic: { keepUIBox: true, rule: (t, l, suf) => (t === 'cjct' && suf === '-oriya' ? null : l) } } : {};
}
export function autoFeaCode(names, userCode, skipTags, opts = {}) { if (typeof opts === 'function' || opts == null) opts = { geo: opts || null }; /* opts: indic (Custom Parameter), geo (Breite/Anker für iMatra) */
  const has = new Set(names);
  const userTags = new Set([...String(userCode || '').matchAll(/feature\s+(\w{4})\s*\{/g)].map((m) => m[1]));
  for (const t of skipTags || []) userTags.add(t); /* Instanz-Parameter „Remove Features“: auch keine Automatik */
  const af = autoFeatures(names);
  const rules = {}; // tag -> fea-Zeilen
  const add = (t, line) => { (rules[t] = rules[t] || []).push(line); };
  for (const f in af.singles) for (const [a, b] of af.singles[f]) add(f, 'sub ' + a + ' by ' + b + ';');
  for (const f of ['liga', 'dlig', 'rlig', 'hlig', 'afrc']) for (const [parts, n] of af.ligs[f].slice().sort((x, y) => y[0].length - x[0].length)) add(f, 'sub ' + parts.join(' ') + ' by ' + n + ';');
  if (af.alts.__ornm) { add('ornm', 'sub bullet from [' + af.alts.__ornm.join(' ') + '];'); delete af.alts.__ornm; } /* Ornamente: auch über den Aufzählungspunkt erreichbar */
  if (rules.fwid && has.has('space') && has.has('emspace')) add('fwid', 'sub space by emspace;');
  if (rules.hwid && has.has('space') && has.has('enspace')) add('hwid', 'sub space by enspace;');
  /* Handbuch (salt): Glyphs dupliziert ss01 standardmäßig in salt */
  if (rules.ss01 && !userTags.has('ss01') && !userTags.has('salt')) for (const r of rules.ss01) add('salt', r);
  for (const b in af.alts) add('salt', af.alts[b].length === 1 ? 'sub ' + b + ' by ' + af.alts[b][0] + ';' : 'sub ' + b + ' from [' + af.alts[b].join(' ') + '];');
  // ccmp: i/j werden vor Akzenten oben zu dotlessi/dotlessj (wie Glyphs)
  const tops = TOP_MARKS.filter((m) => has.has(m));
  const soft = [['i', has.has('dotlessi') ? 'dotlessi' : 'idotless'], ['j', has.has('dotlessj') ? 'dotlessj' : 'jdotless']].filter(([a, b]) => has.has(a) && has.has(b)); // Glyphs 3 nennt sie idotless/jdotless
  if (tops.length && soft.length) add('ccmp', 'lookup ccmp_softdotted {\n  @CombiningTopAccents = [' + tops.join(' ') + '];\n  sub [' + soft.map((x) => x[0]).join(' ') + "]' @CombiningTopAccents by [" + soft.map((x) => x[1]).join(' ') + '];\n} ccmp_softdotted;');
  /* Handbuch: „eine Vielzahl von Konstellationen in verschiedenen Schriften“ löst ccmp aus – weitere Fälle neben i/j: */
  { const dl = soft.filter((x) => has.has(x[0])).map((x) => x[1]); /* schmale Akzente (.i/.narrow) über dotlessi/dotlessj */
    const nar = names.filter((m) => !m.includes('.') && glyphInfo(m).category === 'Mark').map((m) => [m, has.has(m + '.i') ? m + '.i' : has.has(m + '.narrow') ? m + '.narrow' : null]).filter((x) => x[1]);
    if (dl.length && nar.length) add('ccmp', 'lookup ccmp_narrow {\n  sub [' + dl.join(' ') + "] [" + nar.map((x) => x[0]).join(' ') + "]' by [" + nar.map((x) => x[1]).join(' ') + '];\n} ccmp_narrow;');
    /* .case-Akzente nach Großbuchstaben (auch gestapelt) */
    const cm = names.filter((m) => !m.includes('.') && has.has(m + '.case') && glyphInfo(m).category === 'Mark');
    const up = names.filter((n) => { const i = glyphInfo(n); return i.case === 'upper' && i.category === 'Letter'; });
    if (cm.length && up.length) { const A = cm.join(' '), B = cm.map((m) => m + '.case').join(' ');
      add('ccmp', 'lookup ccmp_case {\n  @Uppercase = [' + up.join(' ') + '];\n  sub @Uppercase [' + A + "]' by [" + B + '];\n  sub [' + B + '] [' + A + "]' by [" + B + '];\n} ccmp_case;'); }
    /* Thai: Sara Am zerlegen; Yo Ying/Tho Than ohne Unterlänge vor Zeichen unten (.less) */
    if (has.has('saraAm-thai') && has.has('nikhahit-thai') && has.has('saraAa-thai')) add('ccmp', 'sub saraAm-thai by nikhahit-thai saraAa-thai;');
    const below = ['saraU-thai', 'saraUu-thai', 'phinthu-thai'].filter((m) => has.has(m));
    const less = ['yoYing-thai', 'thoThan-thai'].filter((b) => has.has(b) && has.has(b + '.less'));
    if (below.length && less.length) add('ccmp', 'lookup ccmp_thai_less {\n  sub [' + less.join(' ') + "]' [" + below.join(' ') + '] by [' + less.map((b) => b + '.less').join(' ') + '];\n} ccmp_thai_less;');
    /* Hebräisch: Buchstabe + Dagesch/Punkte → vorkomponierte Glyphe (betdagesh-hb, shinshindot-hb, kafdageshFinal-hb …) */
    const HM = ['dagesh', 'shindot', 'sindot', 'rafe', 'patah', 'qamats', 'holam', 'varika'];
    const heb = [];
    for (const n of names) { const m = /^([a-z]+?)((?:dagesh|shindot|sindot|rafe|patah|qamats|holam|varika)+)(Final)?-hb$/.exec(n); if (!m) continue;
      const marks = m[2].match(new RegExp(HM.join('|'), 'g')); const b = m[1] + (m[3] || '') + '-hb';
      if (!has.has(b) || !marks.every((k) => has.has(k + '-hb'))) continue; heb.push([marks.length, 'sub ' + b + ' ' + marks.map((k) => k + '-hb').join(' ') + ' by ' + n + ';']); }
    if (heb.length) add('ccmp', heb.sort((a, b) => b[0] - a[0]).map((x) => x[1]).join('\n')); }
  // frac: Ziffern mit .numr/.dnom
  const DIG = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'].filter((d) => has.has(d) && has.has(d + '.numr') && has.has(d + '.dnom'));
  if (DIG.length && has.has('fraction')) {
    const num = DIG.map((d) => d + '.numr').join(' '), den = DIG.map((d) => d + '.dnom').join(' ');
    let code = '';
    if (has.has('slash')) code += 'lookup FRAC_bar {\n  sub slash by fraction;\n} FRAC_bar;\n';
    code += 'lookup FRAC_num {\n  sub [' + DIG.join(' ') + '] by [' + num + '];\n} FRAC_num;\n';
    code += "lookup FRAC_den {\n  sub [fraction " + den + '] [' + num + "]' by [" + den + '];\n} FRAC_den;';
    add('frac', code);
  }
  /* frac ohne .numr/.dnom: fertige Bruchglyphen (onehalf, threequarters …) aus Ziffer, Schräg-/Bruchstrich, Ziffer */
  if (!DIG.length) { const DW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
    const DEN = { half: 'two', third: 'three', thirds: 'three', quarter: 'four', quarters: 'four', fifth: 'five', fifths: 'five', sixth: 'six', sixths: 'six', seventh: 'seven', sevenths: 'seven', eighth: 'eight', eighths: 'eight', ninth: 'nine', ninths: 'nine' };
    const bars = ['fraction', 'slash'].filter((b) => has.has(b)); const fr = [];
    for (const n of names) { const m = /^(one|two|three|four|five|six|seven|eight|nine)(half|thirds?|quarters?|fifths?|sixths?|sevenths?|eighths?|ninths?)$/.exec(n); if (m && has.has(m[1]) && has.has(DEN[m[2]])) for (const b of bars) fr.push('sub ' + m[1] + ' ' + b + ' ' + DEN[m[2]] + ' by ' + n + ';'); }
    if (fr.length) add('frac', fr.join('\n')); }
  /* subs und sinf teilen sich ihre Glyphen, wenn nur eine der beiden Endungen da ist (wie Glyphs) */
  for (const n of names) { const m = /^(.+)\.(subs|sinf)$/.exec(n); if (!m || !has.has(m[1])) continue; const other = m[2] === 'subs' ? 'sinf' : 'subs'; if (!has.has(m[1] + '.' + other)) add(other, 'sub ' + m[1] + ' by ' + n + ';'); }
  // sups/subs/sinf mit den Unicode-Hoch-/Tiefziffern (onesuperior, zeroinferior …), wenn keine .sups/.subs-Variante da ist
  const DN = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  for (const d of DN) { if (!has.has(d)) continue;
    if (has.has(d + 'superior') && !has.has(d + '.sups')) add('sups', 'sub ' + d + ' by ' + d + 'superior;');
    if (has.has(d + 'inferior')) { if (!has.has(d + '.subs')) add('subs', 'sub ' + d + ' by ' + d + 'inferior;'); if (!has.has(d + '.sinf')) add('sinf', 'sub ' + d + ' by ' + d + 'inferior;'); } }
  // ordn: Zahl + a/o → ª/º (1a → 1ª), wie Glyphs
  { const digs = DN.filter((d) => has.has(d)); const ord = [['ordfeminine', ['a', 'A']], ['ordmasculine', ['o', 'O']]].filter(([g]) => has.has(g));
    if (digs.length && ord.length && !(rules.ordn || []).length) add('ordn', ord.map(([g, l]) => "sub [" + digs.join(' ') + "] [" + l.filter((x) => has.has(x)).join(' ') + "]' by " + g + ';').join('\n') + (has.has('numero') && has.has('N') && has.has('o') ? '\nsub N o by numero;' : '')); }
  // locl: Endungen .loclXXX (Sprache), wie Glyphs
  const lc = loclCode(names); if (lc.code) add('locl', lc.code);
  // Devanagari (Halbformen, Reph, Rakar, Konjunkte) und Sprachsysteme für Devanagari/Arabisch
  const ir = indicRules(names, { ...(opts.indic || {}), geo: opts.geo }); const dv = ir.rules; for (const t in dv) for (const l of dv[t]) add(t, l);
  if (Object.keys(dv).length) lc.langsys.push(...ir.langsys); /* Handbuch: alle südasiatischen Schriften, nicht nur Devanagari */
  if (names.some((n) => /-ar(\.|$)/.test(n)) && ['isol', 'init', 'medi', 'fina', 'rlig'].some((t) => rules[t])) lc.langsys.push(['arab', 'dflt']);
  if (names.some((n) => /-syriac(\.|$)|-syr(\.|$)/.test(n)) && ['isol', 'init', 'medi', 'med2', 'fina', 'fin2', 'fin3'].some((t) => rules[t])) lc.langsys.push(['syrc', 'dflt']);
  // aalt: alle Alternativen eines Glyphs
  const altsOf = {};
  for (const f in af.singles) for (const [a, b] of af.singles[f]) { const k = a.includes('.') && has.has(a.split('.')[0]) ? a.split('.')[0] : a; (altsOf[k] = altsOf[k] || new Set()).add(b); }
  for (const b in af.alts) for (const x of af.alts[b]) (altsOf[b] = altsOf[b] || new Set()).add(x);
  for (const a of Object.keys(altsOf).sort()) { const l = [...altsOf[a]].sort(); add('aalt', l.length === 1 ? 'sub ' + a + ' by ' + l[0] + ';' : 'sub ' + a + ' from [' + l.join(' ') + '];'); }
  const order = [...AUTO_ORDER, ...Object.keys(rules).filter((t) => !AUTO_ORDER.includes(t)).sort()];
  let code = ''; const inserts = {};
  for (const t of order) {
    if (!rules[t]) continue;
    const body = rules[t].join('\n');
    inserts[t] = body;
    if (userTags.has(t)) continue;
    code += 'feature ' + t + ' {\n' + body + '\n} ' + t + ';\n';
  }
  return { code, inserts, tags: Object.keys(rules), rules, langsys: lc.langsys };
}

function hexToRGBA(h) { h = (h || '#000000').replace('#', ''); const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16); return ((b << 24) | (g << 16) | (r << 8) | 255) >>> 0; }

export function guessWeight(style) {
  const s = String(style).toLowerCase().replace(/[\s-]/g, '');
  const table = [['thin', 100], ['hairline', 100], ['extralight', 200], ['ultralight', 200], ['semibold', 600], ['demibold', 600], ['extrabold', 800], ['ultrabold', 800], ['light', 300], ['medium', 500], ['black', 900], ['heavy', 900], ['bold', 700], ['fett', 700]];
  for (const [k, v] of table) if (s.includes(k)) return v;
  return 400;
}

// ============ Hauptfunktion ============
// Namensgebung wie Glyphs (Exports → Style Linking): RIBBI-Schnitte teilen sich ID 1, andere bekommen eigene ID 1 und ID 16/17
// head.macStyle direkt setzen (opentype.js überschreibt den Wert beim Schreiben); head-Prüfsumme bleibt gültig, da checkSumAdjustment neu berechnet wird
// Tabellen im fertigen Font ändern (DataView je Tabelle), Prüfsummen und head.checkSumAdjustment neu
function patchFont(buf, edits /* {tag: (dv, off, len) => void} */) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const n = dv.getUint16(4); let headRec = -1;
  for (let i = 0; i < n; i++) {
    const r = 12 + i * 16; const tag = String.fromCharCode(buf[r], buf[r + 1], buf[r + 2], buf[r + 3]);
    if (tag === 'head') headRec = r;
    if (!edits[tag]) continue;
    const off = dv.getUint32(r + 8), len = dv.getUint32(r + 12);
    edits[tag](dv, off, len);
    if (tag === 'head') dv.setUint32(off + 8, 0);
    let sum = 0; for (let j = 0; j < len; j += 4) { let w = 0; for (let k = 0; k < 4; k++) w = (w * 256 + (j + k < len ? dv.getUint8(off + j + k) : 0)) >>> 0; sum = (sum + w) >>> 0; }
    dv.setUint32(r + 4, sum);
  }
  if (headRec >= 0) {
    const off = dv.getUint32(headRec + 8); dv.setUint32(off + 8, 0);
    let total = 0; for (let j = 0; j + 4 <= buf.byteLength; j += 4) total = (total + dv.getUint32(j)) >>> 0;
    dv.setUint32(off + 8, (0xB1B0AFBA - total) >>> 0);
  }
}
// Vertikale Metriken, Unterstreichung, Hersteller-ID, Einbettung (wie Glyphs: Werte aus den Mastern, eigene Werte überschreiben)
function patchVerticalMetrics(buf, v) {
  patchFont(buf, {
    'OS/2': (dv, o) => {
      dv.setUint16(o + 8, v.fsType);
      for (let i = 0; i < 4; i++) dv.setUint8(o + 58 + i, (v.vendor + '    ').charCodeAt(i) & 255);
      let fsSel = dv.getUint16(o + 62); fsSel = v.useTypo ? fsSel | 128 : fsSel & ~128; dv.setUint16(o + 62, fsSel);
      dv.setInt16(o + 68, v.typoAsc); dv.setInt16(o + 70, v.typoDesc); dv.setInt16(o + 72, v.typoGap);
      dv.setUint16(o + 74, v.winAsc); dv.setUint16(o + 76, v.winDesc);
    },
    hhea: (dv, o) => { dv.setInt16(o + 4, v.hheaAsc); dv.setInt16(o + 6, v.hheaDesc); dv.setInt16(o + 8, v.hheaGap); },
    post: (dv, o) => { dv.setInt16(o + 8, v.ulPos); dv.setInt16(o + 10, v.ulThick); },
  });
}
function fontBBox(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength); const n = dv.getUint16(4);
  for (let i = 0; i < n; i++) { const r = 12 + i * 16; if (String.fromCharCode(buf[r], buf[r + 1], buf[r + 2], buf[r + 3]) === 'head') { const o = dv.getUint32(r + 8); return { yMin: dv.getInt16(o + 38), yMax: dv.getInt16(o + 42) }; } }
  return { yMin: 0, yMax: 0 };
}
function patchMacStyle(buf, style) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const n = dv.getUint16(4);
  for (let i = 0; i < n; i++) {
    const r = 12 + i * 16;
    if (String.fromCharCode(buf[r], buf[r + 1], buf[r + 2], buf[r + 3]) !== 'head') continue;
    const off = dv.getUint32(r + 8), len = dv.getUint32(r + 12);
    dv.setUint16(off + 44, style);
    dv.setUint32(off + 8, 0);
    let sum = 0; for (let j = 0; j < len; j += 4) sum = (sum + (j + 4 <= len ? dv.getUint32(off + j) : 0)) >>> 0;
    dv.setUint32(r + 4, sum);
    let total = 0; for (let j = 0; j + 4 <= buf.byteLength; j += 4) total = (total + dv.getUint32(j)) >>> 0;
    dv.setUint32(off + 8, (0xB1B0AFBA - total) >>> 0);
  }
}
export function styleNaming(project, inst, styleName) {
  const family = (inst && inst.familyName) || project.familyName || 'Meine Schrift';
  const st = String(styleName || 'Regular').trim();
  const auto = /^(regular|bold|italic|bold italic)$/i.test(st);
  const linked = inst && (inst.isBold !== undefined || inst.isItalic !== undefined || inst.linkStyle);
  const bold = linked ? !!inst.isBold : /^bold( italic)?$/i.test(st);
  const italic = linked ? !!inst.isItalic : /italic|kursiv|oblique/i.test(st);
  const id2 = bold && italic ? 'Bold Italic' : bold ? 'Bold' : italic ? 'Italic' : 'Regular';
  let id1, id16, id17;
  if (linked) {
    const base = inst.linkStyle && !/^regular$/i.test(inst.linkStyle) ? inst.linkStyle : '';
    id1 = base ? family + ' ' + base : family;
    if (!base && (bold || italic) && /^(bold|italic|bold italic)$/i.test(st)) { id16 = undefined; id17 = undefined; } else if (st !== id2) { id16 = family; id17 = st; }
  } else if (auto) { id1 = family; }
  else { id1 = family + ' ' + st.replace(/\s*italic$/i, '').trim(); id16 = family; id17 = st; }
  if (id1 === family && st === id2) { id16 = undefined; id17 = undefined; }
  const full = (inst && inst.fullName) || family + (/^regular$/i.test(st) ? '' : ' ' + st);
  const ps = (inst && inst.postscriptFontName) || (family.replace(/[^A-Za-z0-9]/g, '') + '-' + st.replace(/[^A-Za-z0-9]/g, '')).slice(0, 63);
  return { family, id1, id2, id16, id17, full, ps, bold, italic };
}

// opts: { instance: {name, loc, weightClass}, ttf: bool, woff: bool }
/* Parameter „Propagate Anchors“ = aus: zusammengesetzte Glyphen übernehmen keine Anker ihrer Komponenten */
const noPropagate = (project) => (project.customParams || []).some((c) => c && c.name === 'Propagate Anchors' && !c.disabled && (c.value === false || c.value === 0 || c.value === '0'));
/* Handbuch „Propagate Anchors“: eigene Anker der zusammengesetzten Glyphe überschreiben weitergegebene gleichen Namens; mit
   Parameter aus bleiben nur die eigenen (vorher gingen eigene Anker verloren bzw. alles fiel weg) */
const compAnchorsOut = (g, prop, project) => { if (g.ownAnchors === undefined) g.ownAnchors = (g.anchors || []).slice(); const own = g.ownAnchors; if (noPropagate(project)) return own.slice(); return prop.filter((a) => !own.some((b) => b.name === a.name)).concat(own); };
export function buildFont(projectIn, rawGlyphs, opts = {}) {
  setAxisTags(((projectIn && projectIn.axes) || []).map((a) => a.tag || 'wght'));
  setInterpolationMode(projectIn && projectIn.fontType); /* Font Type: Default (MM) oder Variable */
  GRID = projectIn && projectIn.gridSpacing !== undefined && projectIn.gridSpacing !== '' ? +projectIn.gridSpacing : 1;
  const project = { ...DEFAULT_PROJECT, ...projectIn };
  const warnings = [];
  const S = (n) => project.glyphSettings[n] || {};
  // Metriken pro Master (Glyphs speichert LSB/RSB/Breite je Master) für die Instanz-Position interpolieren
  const settingsAt = (settings, raw, geom) => {
    const mmAll = settings.masterMetrics; if (!mmAll || instLoc == null) return settings;
    if (instLocs) {
      const sub = {}; const srcs = [];
      for (const k in mmAll) { const bi = bracketInfo(k); if (bi && !project.ignoreBrackets && bracketActive(bi, instLocs)) sub[bi.master] = k; }
      for (const m of masters) if (mmAll[m.name]) srcs.push({ name: sub[m.name] || m.name, locs: locsOf(m) });
      const seenL = new Set(srcs.map((x) => x.locs.join()));
      for (const k in mmAll) { const bl = braceLocs(k); if (!bl || !srcs.length) continue; while (bl.length < instLocs.length) bl.push(srcs[0].locs[bl.length]); if (!seenL.has(bl.join())) { seenL.add(bl.join()); srcs.push({ name: k, locs: bl }); } }
      if (!srcs.length) return settings;
      const out = { ...settings };
      // Wie Glyphs: Umriss und Breite werden interpoliert, die Seitenabstände ergeben sich daraus
      const has0 = (v) => v !== undefined && v !== '' && !isNaN(+v);
      const gb = geom && geom.contours && geom.contours.length ? bounds(geom.contours) : null;
      const lbs = raw && gb ? srcs.map((x) => (raw.layers[x.name] && raw.layers[x.name].contours.length ? bounds(raw.layers[x.name].contours) : null)) : null;
      const numOf = (mm, k) => (!mm ? NaN : has0(mm[k]) ? +mm[k] : has0(mm[k + 'Num']) ? +mm[k + 'Num'] : NaN);
      if (lbs && lbs.every(Boolean) && srcs.every((x) => !isNaN(numOf(mmAll[x.name], 'lsb')) && !isNaN(numOf(mmAll[x.name], 'rsb')))) {
        const L = blendValues(srcs.map((x, i) => ({ locs: x.locs, v: numOf(mmAll[x.name], 'lsb') - lbs[i].xMin })), instLocs);
        const R = blendValues(srcs.map((x, i) => ({ locs: x.locs, v: numOf(mmAll[x.name], 'rsb') + lbs[i].xMax })), instLocs);
        out.lsb = gb.xMin + L; out.rsb = R - gb.xMax; delete out.width;
        return out;
      }
      for (const k of ['lsb', 'rsb', 'width']) {
        const has = (v) => v !== undefined && v !== '';
        const vals = srcs.map((x) => (mmAll[x.name] || {})[k]);
        if (!vals.some(has)) continue;
        if (vals.every((v) => has(v) && !isNaN(+v))) out[k] = blendValues(srcs.map((x, i) => ({ locs: x.locs, v: +vals[i] })), instLocs);
        else out[k] = blendValues(srcs.map((x, i) => ({ locs: x.locs, v: has(vals[i]) ? vals[i] : '' })), instLocs);
      }
      return out;
    }
    let ms = masters.filter((m) => mmAll[m.name]);
    // Brace-Ebenen sind zusätzliche Stützstellen, aktive Bracket-Ebenen ersetzen ihren Master
    const sub = {};
    for (const k in mmAll) {
      const br = braceLocs(k); if (br && !ms.some((m) => +m.loc === br[0])) { ms.push({ name: k, loc: br[0] }); continue; }
      const bi = bracketInfo(k); if (bi && !project.ignoreBrackets && bracketActive(bi, instLoc)) sub[bi.master] = k;
    }
    ms = ms.map((m) => sub[m.name] ? { name: sub[m.name], loc: m.loc } : m).sort((a, b) => a.loc - b.loc);
    if (!ms.length) return settings;
    let a = ms[0], b = ms[0], t = 0;
    if (instLoc >= ms[ms.length - 1].loc) a = b = ms[ms.length - 1];
    else if (instLoc > ms[0].loc) for (let i = 0; i < ms.length - 1; i++) if (instLoc >= ms[i].loc && instLoc <= ms[i + 1].loc) { a = ms[i]; b = ms[i + 1]; t = (instLoc - a.loc) / (b.loc - a.loc); break; }
    const A = mmAll[a.name] || {}, B = mmAll[b.name] || {};
    const out = { ...settings };
    { // wie oben: Umriss und Breite interpolieren, Seitenabstände ergeben sich daraus (genau wie Glyphs)
      const h0 = (v) => v !== undefined && v !== '' && !isNaN(+v);
      const nv = (mm, k) => (h0(mm[k]) ? +mm[k] : h0(mm[k + 'Num']) ? +mm[k + 'Num'] : NaN);
      const gb = geom && geom.contours && geom.contours.length ? bounds(geom.contours) : null;
      const la = raw && raw.layers[a.name] && raw.layers[a.name].contours.length ? bounds(raw.layers[a.name].contours) : null;
      const lb = raw && raw.layers[b.name] && raw.layers[b.name].contours.length ? bounds(raw.layers[b.name].contours) : null;
      const vals = [nv(A, 'lsb'), nv(A, 'rsb'), nv(B, 'lsb'), nv(B, 'rsb')];
      if (gb && la && lb && vals.every((v) => !isNaN(v))) {
        const L = (1 - t) * (vals[0] - la.xMin) + t * (vals[2] - lb.xMin), R = (1 - t) * (vals[1] + la.xMax) + t * (vals[3] + lb.xMax);
        out.lsb = gb.xMin + L; out.rsb = R - gb.xMax; delete out.width;
        return out;
      }
    }
    for (const k of ['lsb', 'rsb', 'width']) {
      const va = A[k], vb = B[k];
      const has = (v) => v !== undefined && v !== '';
      if (!has(va) && !has(vb)) continue;
      const na = has(va) && !isNaN(+va), nb = has(vb) && !isNaN(+vb);
      if (na && nb) out[k] = +va + (+vb - +va) * t;
      else if (t < 0.5 ? has(va) : !has(vb)) out[k] = va; else out[k] = vb;
    }
    return out;
  };
  const dirFlags = {};
  const fixDir = (name, cs) => { const out = []; const r = correctPathDirection(cs, out, opts.dirFlags && opts.dirFlags[name]); dirFlags[name] = out; return r; };
  const layerNames = [...new Set(rawGlyphs.flatMap((r) => Object.keys(r.layers || {})))];
  let masters = (project.masters && project.masters.length ? project.masters : layerNames.filter((n) => !isSpecialLayer(n)).map((n, i) => ({ name: n, loc: i })))
    .filter((m) => layerNames.includes(m.name)).map((m) => ({ ...m, loc: +m.loc }));
  if (!masters.length && layerNames.length) masters = [{ name: layerNames[0], loc: 0 }];
  const inst = opts.instance || null;
  const instLoc = inst ? +inst.loc : masters.length ? masters[0].loc : null;
  // mehrere Achsen: Ort als Liste (Gewicht, Breite, …)
  let instLocs = null;
  if (isMultiAxis(project) && masters.length) {
    const m0 = locsOf(masters[0]); const nA = project.axes.length;
    const pad = (l) => { l = (l || []).slice(0, nA); while (l.length < nA) l.push(m0[l.length] !== undefined ? m0[l.length] : 0); return l; };
    const byName = inst && masters.find((m) => m.name === inst.name);
    instLocs = pad(!inst ? m0 : inst.locs ? locsOf(inst) : byName ? locsOf(byName) : [+inst.loc]);
  }

  /* Handbuch: „Color Layers to COLR“ / „Color Layers to SVG“ bei geschichteten Farbschriften – alle Master mit „Master Color“ werden als Farbebenen
     einer Glyphe gestapelt (erster Master oben), Farbe und Deckkraft aus Master Color */
  const cpOnLC = (n) => { const x = (project.customParams || []).find((c) => c && c.name === n && !c.disabled); return !!x && x.value !== false && x.value !== '0' && +x.value !== 0; };
  const colorMs = masters.filter((m) => Array.isArray(m.masterColor) && m.masterColor.length >= 3);
  const layeredColor = colorMs.length >= 2 && (cpOnLC('Color Layers to COLR') || cpOnLC('Color Layers to SVG'));
  if (layeredColor) { project.colorFont = true; if (cpOnLC('Color Layers to SVG')) project.svgTable = true; project.__layeredNoCOLR = !cpOnLC('Color Layers to COLR'); }
  const mcHex = (mc) => '#' + mc.slice(0, 3).map((v) => Math.max(0, Math.min(255, Math.round(+v || 0))).toString(16).padStart(2, '0')).join('');
  const wY = inst ? weightYOf(project, inst) : null;
  // 1. Geometrie je Glyph (ggf. interpoliert)
  const glyphs = []; const rawByName = Object.fromEntries(rawGlyphs.map((r) => [r.name, r]));
  const seen = new Set();
  for (const raw of rawGlyphs) {
    const name = normalizeName(raw.name);
    if (!name) continue;
    if (seen.has(name)) { warnings.push('Doppelter Glyph „' + raw.name + '“ – nur der erste wird verwendet.'); continue; }
    seen.add(name);
    let geom = interpolateRaw(raw, masters, instLocs || instLoc, warnings, project.ignoreBrackets);
    if (wY != null) geom = withY(geom, interpolateRaw(raw, masters, instLocs ? [wY].concat(instLocs.slice(1)) : wY, [], project.ignoreBrackets)); /* InterpolationWeightY */
    let contours = (geom.contours || []).filter((c) => c.pts && c.pts.length >= 2);
    if (project.addExtremes) contours = contours.map((c) => ({ ...c, pts: addExtremes(c.pts) }));
    contours = fixDir(name + '#src', contours);
    if (layeredColor) { const parts = []; for (const m of colorMs.slice().reverse()) { const Lm = raw.layers && raw.layers[m.name]; if (!Lm) continue; const al = m.masterColor[3] != null ? +m.masterColor[3] / 255 : 1;
        for (const c of correctPathDirection((Lm.contours || []).filter((c) => c.pts && c.pts.length >= 2))) parts.push({ ...c, color: mcHex(m.masterColor), ...(al < 1 ? { alpha: Math.round(al * 1000) / 1000 } : {}) }); }
      if (parts.length) contours = parts; }
    // Seitenabstände pro Master interpolieren (Glyphs speichert Metriken pro Master)
    let settings = settingsAt(S(raw.name), raw, geom);
    /* eigene Hints der aktiven Alternate-Ebene bzw. der Intermediate-Ebene genau an dieser Stelle (Handbuch F31) */
    if (settings && settings.hintsAlt) { const sp = specialLayersOf(raw); const v = instLocs || instLoc; let hk = null;
      if (v != null && !project.ignoreBrackets) { const act = sp.brackets.filter((b) => bracketActive(b, v)).find((b) => settings.hintsAlt[b.name]); if (act) hk = act.name; }
      if (!hk && v != null) { const at = sp.braces.find((b) => settings.hintsAlt[b.name] && (Array.isArray(v) ? b.locs.every((x, i) => Math.abs(x - v[i]) < 1e-6) : Math.abs(b.loc - v) < 1e-6)); if (at) hk = at.name; }
      if (hk) settings = { ...settings, hints: settings.hintsAlt[hk] }; }
    glyphs.push({ name, src: raw.name, keepOpenCorners: !!raw.keepOpenCorners, flatGeom: !!geom.flat, settings, contours, hintSrc: geom.contours, anchors: geom.anchors || [], artboardWidth: geom.width != null ? geom.width : raw.artboardWidth });
  }
  const byName = () => Object.fromEntries(glyphs.map((g) => [g.name, g]));

  // 2. Komponenten: leere Glyphen mit Rezept zusammensetzen, fehlende Akzentbuchstaben automatisch erzeugen
  let map = byName();
  const have = (n) => !!(map[n] && map[n].contours.length > 0);
  const buildComposite = (g, recipe) => {
    const base = map[recipe[0]];
    let contours = base.contours.map((c) => ({ ...c })), anchors = base.anchors.map((a) => ({ ...a }));
    const compPos = [{ ref: recipe[0], dx: 0, dy: 0 }]; g.compPos = compPos;
    const markLike = (r) => MARK_NAMES.includes(r.split('.')[0]) || glyphInfo(r).category === 'Mark' || (map[r] && map[r].anchors.some((a) => a.name.startsWith('_')));
    if (!recipe.slice(1).every(markLike)) {
      // Nebeneinander setzen (z. B. Ligatur f+i oder Ŀ = L + periodcentered)
      const tmp = computeAllMetrics(project, recipe.map((r) => map[r]), warnings);
      let x = tmp[recipe[0]].advance - tmp[recipe[0]].dx;
      for (let i = 1; i < recipe.length; i++) {
        const c = map[recipe[i]], cm = tmp[recipe[i]];
        contours.push(...c.contours.map((k) => shiftContour(k, x + cm.dx, 0))); compPos.push({ ref: recipe[i], dx: x + cm.dx, dy: 0, side: true });
        x += cm.advance;
      }
      g.contours = fixDir(g.name, contours); g.anchors = compAnchorsOut(g, anchors, project); g.isComposite = true; g.components = recipe;
      return;
    }
    for (let i = 1; i < recipe.length; i++) {
      const mk = map[recipe[i]];
      const pos = placeMark({ contours, anchors }, mk, project, recipe[i]);
      contours.push(...mk.contours.map((c) => shiftContour(c, pos.dx, pos.dy))); compPos.push({ ref: recipe[i], dx: pos.dx, dy: pos.dy });
      if (pos.anchor) {
        // gestapelte Akzente: Anker des Akzents übernimmt die Basis-Position
        const idx = anchors.findIndex((a) => a.name === pos.anchor);
        const next = (mk.anchors || []).find((a) => a.name === pos.anchor);
        if (next) { const na = { name: pos.anchor, x: next.x + pos.dx, y: next.y + pos.dy }; if (idx >= 0) anchors[idx] = na; else anchors.push(na); }
        else if (idx >= 0 && pos.anchor === 'top') { const mb = bounds(mk.contours); if (mb) anchors[idx] = { name: 'top', x: anchors[idx].x, y: mb.yMax + pos.dy + 40 }; }
      }
    }
    g.contours = fixDir(g.name, contours); g.anchors = compAnchorsOut(g, anchors, project); g.isComposite = true; g.components = recipe; g.compositeOf = recipe[0];
  };
  // Komponenten mit festen Positionen (aus .glyphs-Dateien): je Master gespeichert, für Instanzen interpoliert
  /* Skalierung/Drehung/Schräge der Komponenten mitinterpolieren (gingen hier vorher verloren) */
  const tfMix = (cs, w) => { const o = {}; for (const k of ['sx', 'sy', 'angle']) if (cs.some((c) => c[k] != null)) o[k] = cs.reduce((s, c, j) => s + (c[k] != null ? +c[k] : k === 'angle' ? 0 : 1) * w[j], 0); if (cs.some((c) => c.slant)) o.slant = [0, 1].map((a) => cs.reduce((s, c, j) => s + ((c.slant && +c.slant[a]) || 0) * w[j], 0)); return o; };
  const compAt = (comps) => {
    const ms = masters.filter((m) => comps[m.name]);
    if (!ms.length) return comps[Object.keys(comps)[0]];
    if (ms.length === 1 || instLoc == null) return comps[(ms.find((m) => m.loc === instLoc) || ms[0]).name];
    if (instLocs) {
      const A = comps[ms[0].name]; if (!ms.every((m) => comps[m.name].length === A.length)) return A;
      const w = sourceWeights(ms.map(locsOf), instLocs, 0);
      return A.map((c, i) => ({ ...c, ...tfMix(ms.map((m) => comps[m.name][i]), w), ref: c.ref, piece: c.piece, x: ms.reduce((s, m, k) => s + comps[m.name][i].x * w[k], 0), y: ms.reduce((s, m, k) => s + comps[m.name][i].y * w[k], 0) }));
    }
    const sorted = ms.slice().sort((a, b) => a.loc - b.loc);
    let a = sorted[0], b = sorted[sorted.length - 1];
    for (let i = 0; i < sorted.length - 1; i++) if (instLoc >= sorted[i].loc && instLoc <= sorted[i + 1].loc) { a = sorted[i]; b = sorted[i + 1]; break; }
    const t = b.loc === a.loc ? 0 : Math.max(0, Math.min(1, (instLoc - a.loc) / (b.loc - a.loc)));
    const A = comps[a.name], B = comps[b.name];
    if (!B || B.length !== A.length) return A;
    return A.map((c, i) => ({ ...c, ...tfMix([c, B[i]], [1 - t, t]), ref: c.ref, piece: c.piece, x: c.x + (B[i].x - c.x) * t, y: c.y + (B[i].y - c.y) * t }));
  };
  let passMetrics = null; const dirty = new Set();
  for (let pass = 0; pass < 4; pass++) {
    passMetrics = null;
    for (const key in project.glyphSettings) {
      const st = project.glyphSettings[key]; if (!st || !st.components) continue;
      const n = normalizeName(key);
      if (map[n] && (map[n].compPos || map[n].flatGeom)) continue; /* flatGeom: Sonder-Ebene mit schon aufgelösten Komponenten. */ /* eigene Pfade + Komponenten (z. B. i = Punkt + idotless): Komponenten kommen zu den eigenen Konturen dazu */
      const list = compAt(st.components); if (!list || !list.length) continue;
      // auch leere Glyphen sind gültige Komponenten (nur noch nicht gebaute Komponenten-Glyphen nicht)
      const haveC = (r) => have(r) || !!(map[r] && (map[r].compPos || !((project.glyphSettings[r] || project.glyphSettings[map[r].src] || {}).components)));
      if (!list.every((c) => haveC(c.ref))) { if (pass === 3) warnings.push('“' + n + '”: missing component(s): ' + list.filter((c) => !haveC(c.ref)).map((c) => c.ref).join(', ')); continue; }
      let g = map[n];
      if (!g) { g = { name: n, src: key, settings: settingsAt(S(key)), contours: [], anchors: [], artboardWidth: 0, auto: true }; glyphs.push(g); map[n] = g; }
      // Lage der Komponenten-Glyphen mit allen Glyphen berechnen (Metrikschlüssel/verschachtelte Komponenten)
      if (!passMetrics || list.some((c) => dirty.has(c.ref))) { passMetrics = computeAllMetrics(project, glyphs, []); dirty.clear(); }
      const tmp = {}; for (const c of list) tmp[c.ref] = passMetrics[c.ref] || computeAllMetrics(project, list.map((x) => map[x.ref]), warnings)[c.ref];
      const contours = [], anchors = [], compPos = [];
      list.forEach((c, i) => {
        let ref = map[c.ref]; const ox = c.x + tmp[c.ref].dx, oy = c.y;
        // Smart-Komponente: Umriss der Teil-Glyphe mit den Werten dieser Komponente interpolieren
        const sAx = (S(ref.src) || {}).smartAxes;
        if (sAx && sAx.length && rawByName[ref.src]) {
          const sg = smartGeomAt(rawByName[ref.src], sAx, c.piece || {}, masters, instLocs || instLoc, warnings);
          ref = { ...ref, contours: fixDir(c.ref + '#smart', (sg.contours || []).filter((q) => q.pts && q.pts.length >= 2)), anchors: sg.anchors || ref.anchors };
        }
        // Skalierung/Drehung der Komponente wie Glyphs (scale, angle), danach Verschiebung
        const csx = c.sx != null ? +c.sx : 1, csy = c.sy != null ? +c.sy : 1, cang = (+c.angle || 0) * Math.PI / 180;
        const ckx = c.slant ? Math.tan((+c.slant[0] || 0) * Math.PI / 180) : 0, cky = c.slant ? Math.tan((+c.slant[1] || 0) * Math.PI / 180) : 0;
        const ctr = csx !== 1 || csy !== 1 || cang || ckx || cky ? (v) => { const rx = Math.cos(cang) * csx * v[0] - Math.sin(cang) * csy * v[1], ry = Math.sin(cang) * csx * v[0] + Math.cos(cang) * csy * v[1]; return [rx + ckx * ry + ox, cky * rx + ry + oy]; } : null;
        contours.push(...ref.contours.map((k) => (ctr ? { ...k, pts: mapPts(k.pts, ctr) } : shiftContour(k, ox, oy))));
        if (i === 0) anchors.push(...ref.anchors.map((a) => { if (!ctr) return { name: a.name, x: a.x + ox, y: a.y + oy }; const q = ctr([a.x, a.y]); return { name: a.name, x: q[0], y: q[1] }; }));
        else if (ref.anchors.some((a) => a.name.startsWith('_'))) {
          // Anker weitergeben wie Glyphs: ein angesetzter Akzent mit eigenem „top“ verschiebt das „top“ der Komponenten-Glyphe nach oben
          for (const a of ref.anchors) { if (a.name.startsWith('_') || /^(entry|exit|caret)/.test(a.name)) continue; const na = { name: a.name, x: a.x + ox, y: a.y + oy }; const k = anchors.findIndex((b) => b.name === a.name); if (k >= 0) anchors[k] = na; else if (ref.anchors.some((b) => b.name === '_' + a.name)) anchors.push(na); }
        }
        compPos.push({ ref: c.ref, dx: ox, dy: oy, piece: c.piece, ...(ctr ? { sx: csx, sy: csy, angle: +c.angle || 0, ...(ckx || cky ? { slant: [+c.slant[0] || 0, +c.slant[1] || 0] } : {}) } : {}) });
      });
      if (g.ownContours === undefined) g.ownContours = g.contours || []; const own = g.ownContours;
      if (own.length) { g.contours = fixDir(g.name, own.concat(contours)); g.anchors = (g.anchors && g.anchors.length ? g.anchors : anchors); g.isComposite = false; g.mixed = true; }
      else { g.contours = fixDir(g.name, contours); g.anchors = compAnchorsOut(g, anchors, project); g.isComposite = true; }
      g.components = list.map((c) => c.ref); g.compPos = compPos; g.compositeOf = list[0].ref;
      dirty.add(n);
    }
  }
  for (const g of glyphs) {
    if (g.contours.length) continue;
    const r = recipeFor(g.name, g.settings, have);
    if (r) buildComposite(g, r);
  }
  // Rezepte aus „Glyphen hinzufügen“ (Glyphs-Syntax: base+mark=name, comp=name)
  for (const name in project.composites || {}) {
    const n = normalizeName(name);
    if (map[n] && map[n].contours.length) continue;
    const r = String(project.composites[name]).split('+').map((x) => normalizeName(x.trim())).filter(Boolean);
    const missing = r.filter((x) => !have(x));
    if (missing.length) { warnings.push('“' + n + '”: missing component(s): ' + missing.join(', ')); continue; }
    let g = map[n];
    if (!g) { g = { name: n, src: name, settings: S(name), contours: [], anchors: [], artboardWidth: 0, auto: true }; glyphs.push(g); map[n] = g; }
    buildComposite(g, r);
  }
  // Rezept aus den Glyph-Einstellungen, bei dem Teile fehlen -> Warnung (wie Platzhalter in Glyphs)
  for (const g of glyphs) if (!g.contours.length && g.settings.recipe) { const miss = String(g.settings.recipe).split('+').map((x) => normalizeName(x.trim())).filter((x) => !have(x)); if (miss.length) warnings.push('“' + g.name + '”: missing component(s): ' + miss.join(', ')); }
  if (project.autoComposites) {
    // Varianten: zu jedem gezeichneten "a.sc" entsteht "adieresis.sc" usw. (bevorzugt Akzente mit gleicher Endung)
    const suffixes = [...new Set(glyphs.filter((g) => g.contours.length && /^[A-Za-z]+\.[\w.]+$/.test(g.name) && GLYPH_DB[g.name.split('.')[0]]).map((g) => g.name.slice(g.name.indexOf('.'))))];
    for (const suf of suffixes) for (const name in GLYPH_DB) {
      const e = GLYPH_DB[name]; if (!e.r) continue;
      const target = name + suf; if (map[target] || !have(e.r[0] + suf)) continue;
      let r = [e.r[0] + suf, ...e.r.slice(1).map((mk) => (have(mk + suf) ? mk + suf : e.case === 'upper' && have(mk + '.case') ? mk + '.case' : mk))];
      if (!r.every(have)) continue;
      const g = { name: target, src: target, settings: S(target), contours: [], anchors: [], artboardWidth: 0, auto: true };
      buildComposite(g, r); glyphs.push(g); map[target] = g;
    }
    for (const name in GLYPH_DB) {
      if (map[name] || !GLYPH_DB[name].r) continue;
      const r = recipeFor(name, null, have);
      if (!r) continue;
      const g = { name, src: name, settings: S(name), contours: [], anchors: [], artboardWidth: 0, auto: true };
      buildComposite(g, r);
      glyphs.push(g); map[name] = g;
    }
  }
  // Custom Parameter „Rename Glyphs“ der Instanz: a.ss01=a tauscht die beiden Glyphen
  for (const pair of String((inst && inst.renameGlyphs) || '').split(/[\s,]+/).filter((x) => x.includes('='))) {
    const [x, y] = pair.split('=').map((t) => normalizeName(t.trim()));
    const gx = glyphs.find((g) => g.name === x), gy = glyphs.find((g) => g.name === y);
    if (!gx || !gy) { warnings.push('Rename Glyphs: “' + pair + '” – glyph missing.'); continue; }
    gx.name = y; gy.name = x;
  }
  map = byName();

  // 3. Metriken
  const metrics = computeAllMetrics(project, glyphs, warnings);

  // 4. Glyphen für die Schrift
  // Custom Parameter „Remove Glyphs“ (mit * als Platzhalter wie in Glyphs)
  const removePats = ((inst && inst.removeGlyphs) || '').split(/[\s,]+/).filter(Boolean).map((t) => (t.includes('*') ? new RegExp('^' + t.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$') : normalizeName(t)));
  const removed = (n) => removePats.some((r) => (typeof r === 'string' ? r === n : r.test(n)));
  /* Export Glyphs (Handbuch): genannte Glyphen werden zusätzlich exportiert, auch ohne Export-Haken */ const forcePats = ((inst && inst.exportGlyphs) || '').split(/[\s,]+/).filter(Boolean).map((t) => (t.includes('*') ? new RegExp('^' + t.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$') : t)); const forced = (n) => forcePats.some((p) => (typeof p === 'string' ? p === n : p.test(n)));
  let exported = glyphs.filter((g) => ((g.settings.export !== false && !(g.name.startsWith('_') && g.settings.export !== true)) || forced(g.name)) && g.name !== '.notdef' && !removed(g.name));
  const order = project.glyphOrder && project.glyphOrder.length ? project.glyphOrder.map(normalizeName) : [];
  if (order.length) exported = exported.slice().sort((a, b) => { const ia = order.indexOf(a.name), ib = order.indexOf(b.name); return (ia < 0 ? 1e6 : ia) - (ib < 0 ? 1e6 : ib); });
  /* wie Glyphs: nach .notdef kommen NULL, CR und space nach vorn; „TrueType Keep GlyphOrder“ lässt die Reihenfolge der Datei stehen (nur space rückt nach vorn) */
  { const keepGO = (project.customParams || []).some((c) => c && c.name === 'TrueType Keep GlyphOrder' && !c.disabled && c.value !== false && +c.value !== 0 && c.value !== '0');
    const front = keepGO ? ['space'] : ['NULL', '.null', 'CR', 'space']; const lead = front.map((n) => exported.find((g) => g.name === n)).filter(Boolean);
    if (lead.length) exported = lead.concat(exported.filter((g) => !lead.includes(g))); }
  const notdefSrc = map['.notdef'];
  const nd = notdefSrc && notdefSrc.contours.length ? contoursToPath(notdefSrc.contours, metrics['.notdef'].dx) : (() => {
    const p = new opentype.Path(), w = project.unitsPerEm * 0.5, h = +project.capHeight;
    p.moveTo(50, 0); p.lineTo(w - 50, 0); p.lineTo(w - 50, h); p.lineTo(50, h); p.close();
    p.moveTo(100, 50); p.lineTo(100, h - 50); p.lineTo(w - 100, h - 50); p.lineTo(w - 100, 50); p.close(); return p; })();
  // Export-Filter (Parameter „PreFilter“ / „Filter“ in Schrift oder Instanz)
  const fCtx = (() => { const ms = project.masters || []; const m = instLoc == null || !ms.length ? ms[0] || {} : ms.slice().sort((a, b) => Math.abs(+a.loc - instLoc) - Math.abs(+b.loc - instLoc))[0]; const vs = (project.stemDefs || []).map((d, i) => (!d.horizontal ? +(m.stemValues || [])[i] : 0)).filter((x) => x > 0); return { stemV: +m.stemV || vs[0] || 0, xHeight: +(m.xHeight ?? project.xHeight ?? 500), capHeight: +(m.capHeight ?? project.capHeight ?? 700) }; })(); /* für Filter wie Cursivy */
  applyExportFilters(exported, filtersOf(project, opts.instance, 'PreFilter'), warnings, metrics, fCtx);
  // offene Ecken entfernen wie Glyphs beim Export (Metriken bleiben unverändert)
  if (project.eraseOpenCorners !== false) {
    for (const g of exported) { if (!g.keepOpenCorners && g.contours.length) g.contours = g.contours.map((c) => eraseOpenCorners(c).contour); }
  }
  // Überlappungen entfernen (Export; nicht bei Farbschriften/variablen Fonts)
  if (opts.removeOverlap && project.removeOverlap !== false && !project.colorFont) {
    for (const g of exported) { if (g.contours.length > 1 && g.settings.keepOverlap !== true) { try { g.contours = correctPathDirection(removeOverlap(g.contours)); } catch (e) { warnings.push('Could not remove overlap in “' + g.name + '”.'); } } }
  }
  applyExportFilters(exported, filtersOf(project, opts.instance, 'Filter'), warnings, metrics, fCtx);
  UNI_OF = {}; for (const n in project.glyphSettings || {}) { const u = project.glyphSettings[n].unicode; if (u) { const v = parseInt(String(u).split(/[ ,]+/)[0].replace(/^U\+/i, ''), 16); if (!isNaN(v)) UNI_OF[normalizeName(n)] = v; } }
  let warned0 = false; const usedU = new Map(), dupU = [], explicitU = new Map();
  for (const g of exported) if (g.settings.unicode) for (const u of String(g.settings.unicode).split(/[ ,]+/)) { const v = parseInt(u.replace(/^U\+/i, ''), 16); if (!isNaN(v) && !explicitU.has(v)) explicitU.set(v, g.name); }
  const otGlyphs = [new opentype.Glyph({ name: '.notdef', advanceWidth: notdefSrc ? metrics['.notdef'].advance : Math.round(project.unitsPerEm * 0.5), path: nd })];
  for (const g of exported) {
    const m = metrics[g.name];
    const unicodes = [];
    const ch = charFromName(g.name);
    // aus dem Namen abgeleitet nur, wenn kein anderer Glyph die Stelle ausdrücklich belegt (z. B. „Gcommaaccent“ neben „uni0122“)
    if (ch && !g.name.includes('.') && !(explicitU.has(ch.codePointAt(0)) && explicitU.get(ch.codePointAt(0)) !== g.name)) unicodes.push(ch.codePointAt(0));
    if (g.settings.unicode) for (const u of String(g.settings.unicode).split(/[ ,]+/)) { const v = parseInt(u.replace(/^U\+/i, ''), 16); if (!isNaN(v) && !unicodes.includes(v)) unicodes.push(v); }
    // jede Unicode-Stelle nur einmal vergeben (sonst ist die Zeichentabelle ungültig)
    for (let k = unicodes.length - 1; k >= 0; k--) { if (usedU.has(unicodes[k])) { dupU.push(unicodes[k].toString(16).toUpperCase().padStart(4, '0') + ' (' + usedU.get(unicodes[k]) + ' / ' + g.name + ')'); unicodes.splice(k, 1); } }
    for (const u of unicodes) usedU.set(u, g.name);
    // U+0000 (NULL) kann opentype.js nicht in die Zeichentabelle schreiben: weglassen und melden
    const has0 = unicodes.includes(0); const u1 = unicodes.filter((u) => u !== 0);
    const og = new opentype.Glyph({ name: g.name, unicode: u1[0], unicodes: u1, advanceWidth: zeroWidthMark(g) ? 0 : Math.max(0, GRID > 1 ? gridRound(m.advance) : Math.round(m.advance)), path: contoursToPath(g.contours, m.dx) });
    if (has0 && !warned0) { warned0 = true; warnings.push('“' + g.name + '”: Unicode U+0000 (NULL) is not written to the character map (programs do not display it anyway).'); }
    // Hints von Hand (wie in Glyphs gesetzt) gehen vor die automatische Erkennung
    const mh0 = !g.autohint && g.settings && g.settings.hints; /* Filter „Autohinting“ */ const mh = mh0 && mh0.ref ? instHints(mh0, g.hintSrc) : mh0; if (mh && ((mh.h || []).length || (mh.v || []).length || (mh.g || []).length)) og.__manHints = { h: (mh.h || []).map((q) => ({ lo: Math.round(Math.min(q[0], q[1])), hi: Math.round(Math.max(q[0], q[1])) })).concat((mh.g || []).map(([y, top]) => (top ? { lo: Math.round(y), hi: Math.round(y) - 20 } : { lo: Math.round(y) + 21, hi: Math.round(y) }))).sort((a, b) => a.lo - b.lo), v: (mh.v || []).map((q) => ({ lo: Math.round(Math.min(q[0], q[1]) + (m.dx || 0)), hi: Math.round(Math.max(q[0], q[1]) + (m.dx || 0)) })).sort((a, b) => a.lo - b.lo) };
    otGlyphs.push(og);
  }
  if (dupU.length) warnings.push('Unicode-Werte mehrfach vergeben, nur der erste Glyph bekommt sie: ' + dupU.slice(0, 8).join(', ') + (dupU.length > 8 ? ' …' : ''));
  if (!otGlyphs.some((g) => g.name === 'space')) otGlyphs.push(new opentype.Glyph({ name: 'space', unicode: 32, unicodes: [32], advanceWidth: Math.round(project.unitsPerEm / 4), path: new opentype.Path() }));

  // Farbschrift aus Illustrator-Füllfarben (COLR/CPAL): eine Ebene pro Farbe
  let colorTables = null, colorTables_svg = null;
  if (project.colorFont) {
    const palette = [], baseRecs = [], layerRecs = [], layerGlyphs = []; let needV1 = false; const v1Bases = [];
    // feste Paletten aus Ductus (Farbebenen mit Paletten-Index): Einträge 0…NP−1, frei gewählte Farben dahinter
    // Parameter wie Glyphs: „Color Palette for CPAL“ (diese Palette zuerst), „Color Palette for SVG“, „Export COLR Table“ = 0 (nur SVG/Fallback)
    const cpv = (n) => { const x = (project.customParams || []).find((c) => c && c.name === n && !c.disabled); return x ? x.value : undefined; };
    const PALS = project.cpalPalettes ? project.cpalPalettes.slice() : null; const kC = +cpv('Color Palette for CPAL'); if (PALS && kC > 0 && PALS[kC]) PALS.unshift(...PALS.splice(kC, 1));
    const kS = cpv('Color Palette for SVG'); const svgPal = project.cpalPalettes && kS !== undefined && project.cpalPalettes[+kS] ? project.cpalPalettes[+kS] : null;
    const noCOLR = (cpv('Export COLR Table') !== undefined && !+cpv('Export COLR Table')) || !!project.__layeredNoCOLR;
    const NP = PALS && PALS.length ? Math.max(...PALS.map((x) => x.length)) : 0;
    const colorIdx = (hex) => { let i = palette.indexOf(hex); if (i < 0) { palette.push(hex); i = palette.length - 1; } return i; };
    const svgDocs = [];
    exported.forEach((g, gi) => {
      const groups = [];
      // aufeinanderfolgende Umrisse mit gleicher Füllung bilden eine Ebene (Stapelreihenfolge bleibt erhalten)
      for (const c of g.contours) { const col = (c.color || '#000000').toLowerCase(); const key = (c.pal != null ? 'p' + c.pal + '|' : '') + col + '|' + (c.alpha == null ? 1 : c.alpha) + '|' + (c.gradient ? JSON.stringify(c.gradient) : ''); let grp = groups[groups.length - 1]; if (!grp || grp.key !== key) groups.push((grp = { key, col, pal: c.pal, alpha: c.alpha, gradient: c.gradient, cs: [] })); grp.cs.push(c); }
      if (!groups.length) return;
      // nur Schwarz ohne Transparenz/Verlauf: normale Glyphe in Textfarbe, kein Farbeintrag
      if (groups.every((x) => x.pal == null && x.col === '#000000' && !x.gradient && (x.alpha == null || x.alpha >= 1))) return;
      if (groups.some((x) => x.gradient || (x.alpha != null && x.alpha < 1))) needV1 = true;
      v1Bases.push({ gi, groups, dx: metrics[g.name].dx });
      const first = layerRecs.length;
      groups.forEach((grp, k) => {
        layerGlyphs.push(new opentype.Glyph({ name: g.name + '.color' + k, advanceWidth: metrics[g.name].advance, path: contoursToPath(correctPathDirection(grp.cs), metrics[g.name].dx) }));
        grp.gid = otGlyphs.length + layerGlyphs.length - 1;
        layerRecs.push({ glyphID: grp.gid, paletteIndex: grp.pal != null ? (grp.pal === '*' || grp.pal === 0xFFFF ? 0xFFFF : +grp.pal) : NP + colorIdx(grp.col) });
      });
      baseRecs.push({ glyphID: gi + 1, firstLayerIndex: first, numLayers: groups.length });
      if (project.svgTable) { /* Handbuch: SVG-Tabelle aus Farbebenen mit Pfadattributen – Verläufe (linear/radial) und Deckkraft */ const dx = metrics[g.name].dx; let defs = '';
        const body = groups.map((grp, k) => { const col = svgPal && grp.pal != null && svgPal[+grp.pal] ? svgPal[+grp.pal] : grp.col; const G = grp.gradient; let fill = col;
          if (G && G.stops && G.stops.length) { const id = 'g' + (gi + 1) + '_' + k; const P = (q) => [Math.round((q[0] || 0) + dx), Math.round(-(q[1] || 0))]; const stops = G.stops.map((st) => '<stop offset="' + (+st.o || 0) + '" stop-color="' + (st.color || '#000000') + '"' + (st.alpha != null && st.alpha < 1 ? ' stop-opacity="' + st.alpha + '"' : '') + '/>').join('');
            if (G.type === 'radial') { const c = P(G.start || [0, 0]); defs += '<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + c[0] + '" cy="' + c[1] + '" r="' + Math.round(+G.r || 0) + '">' + stops + '</radialGradient>'; }
            else { const a0 = P(G.start || [0, 0]), a1 = P(G.end || [0, 0]); defs += '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + a0[0] + '" y1="' + a0[1] + '" x2="' + a1[0] + '" y2="' + a1[1] + '">' + stops + '</linearGradient>'; }
            fill = 'url(#' + id + ')'; }
          return '<path fill="' + fill + '"' + (grp.alpha != null && grp.alpha < 1 ? ' fill-opacity="' + grp.alpha + '"' : '') + ' d="' + svgPathData(correctPathDirection(grp.cs), dx) + '"/>'; }).join('');
        svgDocs.push({ gid: gi + 1, body: (defs ? '<defs>' + defs + '</defs>' : '') + body }); }
    });
    if (baseRecs.length && noCOLR) { if (svgDocs.length) colorTables_svg = svgDocs; }
    else if (baseRecs.length) {
      otGlyphs.push(...layerGlyphs);
      if (svgDocs.length) colorTables_svg = svgDocs;
      colorTables = { colr: { version: 0, baseGlyphRecords: baseRecs, layerRecords: layerRecs }, cpal: NP ? (() => { const n = NP + palette.length; const recs = []; const idx = []; for (const P of PALS) { idx.push(recs.length); for (let k = 0; k < NP; k++) recs.push(hexToRGBA(P[k] || P[0] || '#000000')); for (const h of palette) recs.push(hexToRGBA(h)); } return { version: 0, numPaletteEntries: n, colorRecords: recs, colorRecordIndices: idx }; })() : { version: 0, numPaletteEntries: palette.length, colorRecords: palette.map(hexToRGBA), colorRecordIndices: [0] } };
      if (needV1) {
        // COLRv1: Palette mit Alpha, Verläufe in Schriftkoordinaten (um dx verschoben wie die Umrisse)
        const pal = []; const pidx = (hex, a) => { const h = (hex || '#000000').replace('#', ''); const c = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), Math.round(255 * (a == null ? 1 : a))]; let i = pal.findIndex((x) => x.join() === c.join()); if (i < 0) { pal.push(c); i = pal.length - 1; } return i; };
        const bases = v1Bases.map((b) => ({ gid: b.gi + 1, layers: b.groups.map((grp) => {
          const G = grp.gradient; const sh = (p) => [Math.round(p[0] + b.dx), Math.round(p[1])];
          const stops = G ? G.stops.map((st) => ({ o: st.o, idx: pidx(st.color, st.alpha), alpha: 1 })) : null;
          const paint = G ? (G.type === 'radial' ? { radial: { c: sh(G.start), r: G.r, stops } } : { linear: { p0: sh(G.start), p1: sh(G.end), stops } }) : { solid: pidx(grp.col, grp.alpha), alpha: 1 };
          return { gid: grp.gid, paint }; }) }));
        colorTables.v1 = { colr: makeCOLRv1(bases), cpal: makeCPAL(pal) };
      }
    }
  }

  const styleName = inst ? inst.name : project.styleName || 'Regular';
  const nm = styleNaming(project, inst, styleName);
  // Vertikale Metriken pro Master (Schriftinfo → Masters) für die Instanz interpolieren
  const vm = (k) => {
    const def = +project[k]; const ms = masters.filter((m) => m[k] !== undefined && m[k] !== '');
    if (!ms.length || instLoc == null) return def;
    if (instLocs) return Math.round(blendValues(masters.map((m) => ({ locs: locsOf(m), v: m[k] !== undefined && m[k] !== '' ? +m[k] : def })), instLocs));
    const pts = masters.map((m) => [+m.loc, m[k] !== undefined && m[k] !== '' ? +m[k] : def]).sort((a, b) => a[0] - b[0]);
    if (instLoc <= pts[0][0]) return pts[0][1];
    for (let i = 0; i < pts.length - 1; i++) if (instLoc <= pts[i + 1][0]) { const t = (instLoc - pts[i][0]) / ((pts[i + 1][0] - pts[i][0]) || 1); return Math.round(pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t); }
    return pts[pts.length - 1][1];
  };
  const font = new opentype.Font({
    familyName: nm.family, styleName,
    unitsPerEm: +project.unitsPerEm, ascender: vm('ascender'), descender: vm('descender'),
    designer: project.designer || ' ', designerURL: project.designerURL || undefined,
    manufacturer: project.manufacturer || undefined, copyright: project.copyright || undefined,
    license: project.license || undefined, version: String(project.version || '1.000'), glyphs: otGlyphs,
  });
  // Namen wie Glyphs: Style-Linking (RIBBI) und bevorzugte Namen (ID 16/17) für weitere Schnitte
  const setName = (key, val) => { for (const pl of ['unicode', 'macintosh', 'windows']) if (font.names[pl]) { if (val === undefined) delete font.names[pl][key]; else font.names[pl][key] = { en: val }; } };
  setName('fontFamily', nm.id1); setName('fontSubfamily', nm.id2); setName('fullName', nm.full); setName('postScriptName', nm.ps);
  setName('preferredFamily', nm.id16); setName('preferredSubfamily', nm.id17);
  setName('uniqueID', (project.manufacturer ? project.manufacturer.slice(0, 4) + ': ' : '') + nm.full + ': ' + String(project.version || '1.000'));
  const weight = inst && inst.weightClass ? +inst.weightClass : guessWeight(styleName);
  const italic = nm.italic;
  if (font.tables.os2) {
    font.tables.os2.sxHeight = vm('xHeight'); font.tables.os2.sCapHeight = vm('capHeight');
    font.tables.os2.usWeightClass = weight;
    font.tables.os2.usWidthClass = Math.max(1, Math.min(9, +(inst && inst.widthClass) || 5));
    font.tables.os2.version = 4;
    font.tables.os2.fsSelection = (italic ? 1 : 0) | (nm.bold ? 32 : 0) | (!italic && !nm.bold ? 64 : 0) | 128;
  }
  if (font.tables.post) font.tables.post.italicAngle = vm('italicAngle') || 0;
  if (font.tables.head) font.tables.head.macStyle = (nm.bold ? 1 : 0) | (italic ? 2 : 0);
  const names = otGlyphs.map((g) => g.name);
  const gid = (n) => names.indexOf(n);

  // 5. Features: automatischer Feature-Code (wie Glyphs) + eigener Feature-Code -> GSUB/GPOS (eigener Compiler)
  // #ifdef VARIABLE / condition (Glyphs 3): passenden Zweig wählen, Bedingungen gegen die Instanz prüfen
  const userCode = (() => { const axT = (project.axes || []).map((a) => (a.tag || 'wght').trim()); const loc = {}; if (instLocs) axT.forEach((t, i) => { loc[t] = instLocs[i]; }); else if (instLoc != null) loc[axT[0] || 'wght'] = instLoc;
    const pre = preprocessFea(project.features || '', { variable: !!opts.variable }); return /\bcondition\b/.test(pre) ? applyConditions(pre, { variable: !!opts.variable, loc }).code : pre; })();
  const auto = project.autoFeatures !== false ? autoFeaCode(names, userCode, project.removeFeatures, { ...autoFeaOpts(project), geo: (n) => { const g = glyphs.find((x) => x.name === n); const m = metrics[n]; if (!g || !m) return null; const a = {}; for (const an of g.anchors || []) a[an.name] = an.x + (m.dx || 0); return { width: m.advance, anchors: a }; } }) : { code: '', inserts: {} };
  // „# Automatic Code“ in einem eigenen Feature: der automatische Code wird an dieser Stelle eingefügt (wie in Glyphs)
  let userBody = userCode.replace(/feature\s+(\w{4})\s*\{([\s\S]*?)\}\s*\1\s*;/g, (m, tag, body) => (auto.inserts[tag] && /#\s*automatic code/i.test(body) ? 'feature ' + tag + ' {' + body.replace(/#\s*automatic code[^\n]*/i, auto.inserts[tag]) + '} ' + tag + ';' : m));
  const lsLines = []; userBody = userBody.replace(/^\s*languagesystem\s+\S+\s+\S+\s*;/gm, (m) => { lsLines.push(m.trim()); return ''; });
  // Text-Tokens ($[…], ${…}, $zahl) wie Glyphs 3/4 auflösen
  if (/\$/.test(userBody)) {
    const numVal = (nm2) => {
      const get = (m) => (m.numberValues && m.numberValues[nm2] !== undefined && m.numberValues[nm2] !== '' ? +m.numberValues[nm2] : undefined);
      const ms = masters.filter((m) => get(m) !== undefined); if (!ms.length) return undefined;
      if (instLoc == null || ms.length === 1) return get(ms[0]);
      if (instLocs) return blendValues(masters.map((m) => ({ locs: locsOf(m), v: get(m) !== undefined ? get(m) : get(ms[0]) })), instLocs);
      const pts = ms.map((m) => [+m.loc, get(m)]).sort((a, b) => a[0] - b[0]);
      if (instLoc <= pts[0][0]) return pts[0][1];
      for (let i = 0; i < pts.length - 1; i++) if (instLoc <= pts[i + 1][0]) { const tt = (instLoc - pts[i][0]) / ((pts[i + 1][0] - pts[i][0]) || 1); return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * tt; }
      return pts[pts.length - 1][1];
    };
    const numbers = {}; for (const nm2 of project.numbers || []) { const v = numVal(typeof nm2 === 'string' ? nm2 : nm2.name); if (v !== undefined) numbers[typeof nm2 === 'string' ? nm2 : nm2.name] = v; }
    const gsOf = (n) => (project.glyphSettings || {})[n] || {};
    const tokGlyphs = names.filter((n) => n !== '.notdef').map((n) => {
      const info = glyphInfo(n), st = gsOf(n), gl = map[n], uni = info.unicode ? String(info.unicode).toUpperCase() : (gl && gl.unicode != null ? Number(gl.unicode).toString(16).toUpperCase().padStart(4, '0') : null);
      return { name: n, export: st.export !== false, category: st.category || info.category, subCategory: st.subCategory || info.subCategory, case: st.case || info.case || 'noCase', script: info.script || '', unicode: uni, unicodeChar: uni ? String.fromCodePoint(parseInt(uni, 16)) : '', unicodeString: uni ? String.fromCodePoint(parseInt(uni, 16)) : '', string: uni ? String.fromCodePoint(parseInt(uni, 16)) : '',
        production: n, productionName: n, leftKerningGroup: st.leftGroup || '', rightKerningGroup: st.rightGroup || '', leftMetricsKey: st.lsbKey || '', rightMetricsKey: st.rsbKey || '', widthMetricsKey: st.widthKey || '',
        note: st.note || '', tags: st.tags || [], countOfTags: (st.tags || []).length, countOfUnicodes: uni ? 1 : 0, hasComponents: !!(gl && gl.components && gl.components.length) || !!(project.composites || {})[n], isSmartGlyph: !!(st.smartAxes && st.smartAxes.length), isCornerGlyph: /^_corner\./.test(n), colorIndex: st.color != null ? st.color : null };
    });
    const layerValue = (gname, prop) => {
      const g2 = normalizeName(gname), m = metrics[g2]; if (!m) throw new Error('Token: glyph “' + gname + '” is missing');
      if (prop === 'width') return m.advance; if (prop === 'LSB') return m.lsb; if (prop === 'RSB') return m.rsb;
      const am = /^anchors\.([^.]+)\.(x|y)$/.exec(prop); if (am) { const a = ((map[g2] && map[g2].anchors) || []).find((q) => q.name === am[1]); if (!a) throw new Error('Token: anchor “' + am[1] + '” is missing in ' + gname); return Math.round((am[2] === 'x' ? a.x + (m.dx || 0) : a.y)); }
      if (prop === 'bounds.origin.x' && m.bounds) return Math.round(m.bounds.xMin + (m.dx || 0)); if (prop === 'bounds.size.width' && m.bounds) return Math.round(m.bounds.xMax - m.bounds.xMin);
      return null;
    };
    try { userBody = expandTokens(userBody, { glyphs: tokGlyphs, numbers, layerValue }); } catch (e) { warnings.push('Feature-Token: ' + e.message); }
  }
  // Sprachsysteme für automatische locl-Regeln ergänzen (sonst gelten kern/liga … dort nicht)
  if (auto.langsys && auto.langsys.length) { if (!lsLines.length) lsLines.push('languagesystem DFLT dflt;', 'languagesystem latn dflt;'); for (const [sc, L] of auto.langsys) { if (!lsLines.some((x) => new RegExp('^languagesystem\\s+' + sc + '\\s+dflt\\b').test(x))) lsLines.push('languagesystem ' + sc + ' dflt;'); if (!lsLines.some((x) => new RegExp('^languagesystem\\s+' + sc + '\\s+' + L + '\\s*;').test(x))) lsLines.push('languagesystem ' + sc + ' ' + L + ';'); } }
  /* Ort der Instanz je Achsen-Tag für variable Werte im Feature-Code (pos A 10 (wght:700) 20;) */
  const axTags = (project.axes && project.axes.length ? project.axes : [{ tag: project.axisTag || 'wght' }]).map((a) => a.tag);
  const locObj = (arr) => { const o = {}; axTags.forEach((t, i) => { if (arr && arr[i] != null) o[t] = +arr[i]; }); return o; };
  const originM = masters.find((m) => m.name === project.variableOrigin) || masters[0];
  const featLocation = instLocs ? locObj(instLocs) : instLoc != null ? locObj([instLoc]) : null; const featDefault = originM ? locObj(locsOf(originM)) : null;
  /* Kontext-Anker wie Glyphs: „*bottom“ mit Anchor Context ersetzt „bottom“ nur in diesem Zusammenhang (* = diese Glyphe, & = das Zeichen) */
  { let code = '', n = 0; const fn = (x) => String(Math.round(x));
    for (const g of exported) { const cx = (g.settings && g.settings.anchorContexts) || {}; for (const a of g.anchors || []) { const ctx = cx[a.name]; if (!a.name.startsWith('*') || !ctx) continue;
      const an = a.name.slice(1).split('.')[0]; const marks = exported.filter((m) => (m.anchors || []).some((q) => q.name === '_' + an)); if (!marks.length) continue; n++;
      const mc = '@CTXMC' + n, cls = '@CTXM' + n, dx = metrics[g.name] ? metrics[g.name].dx : 0;
      code += marks.map((m) => { const q = m.anchors.find((z) => z.name === '_' + an); return 'markClass ' + m.name + ' <anchor ' + fn(q.x + (metrics[m.name] ? metrics[m.name].dx : 0)) + ' ' + fn(q.y) + '> ' + mc + ';'; }).join('\n') + '\n';
      code += cls + ' = [' + marks.map((m) => m.name).join(' ') + '];\nlookup CTXMB' + n + ' { pos base ' + g.name + ' <anchor ' + fn(a.x + dx) + ' ' + fn(a.y) + '> mark ' + mc + '; } CTXMB' + n + ';\n';
      const lines = String(ctx).split(/;\s*/).map((x) => x.trim()).filter(Boolean); const flags = lines.filter((x) => /^lookupflag\b/.test(x)); const pats = lines.filter((x) => !/^lookupflag\b/.test(x));
      code += 'feature mark { lookup CTXR' + n + ' { ' + flags.map((x) => x + '; ').join('') + pats.map((x) => 'pos ' + (x.includes('&') ? x.replace(/\*/g, g.name).replace(/&/g, cls + "' lookup CTXMB" + n) : x.replace(/\*/g, g.name) + ' ' + cls + "' lookup CTXMB" + n) + '; ').join('') + '} CTXR' + n + '; } mark;\n'; } }
    if (code) userBody += '\n' + code; }
  const kernGroups = kernGroupClasses(names.map((n) => { const st = (project.glyphSettings || {})[n] || {}; return { name: n, leftGroup: st.leftGroup, rightGroup: st.rightGroup }; }));
  const compiled = compileFeatures(lsLines.join('\n') + '\n' + auto.code + '\n' + userBody, { glyphNames: names, normalize: normalizeName, warnings, kernGroups, location: featLocation, defaultLocation: featDefault, variableFont: !!opts.variable });
  // benannte Stilsets (featureNames im Code oder Projekt-Einstellung „ssNames“)
  const ssNameRecords = []; compiled.ssParams = {};
  const ssAll = Object.assign({}, project.ssNames || {}, compiled.ssNames);
  Object.keys(ssAll).filter((t) => /^ss\d\d$/.test(t) && ssAll[t]).sort().forEach((t, i) => {
    const id = 256 + i; ssNameRecords.push({ id, text: ssAll[t] });
    for (const x of (project.ssNameLangs || {})[t] || []) { const L = PROP_LANGS.find((q) => q[0] === x.language); if (L && x.value && L[2] !== 0x409) ssNameRecords.push({ id, text: x.value, lid: L[2] }); } /* Namen je Sprache (Handbuch: Stylistic-Set-Namen mit Sprachen) */
    const w = new W(); w.u16(0); w.u16(id); compiled.ssParams[t] = w.bytes();
  });
  /* Character Variants: cvParameters → FeatureParams (Format 0) mit Namen für Menü, Tooltip, Beispieltext, Parameter und Zeichen */
  for (const t of Object.keys(compiled.cvParams || {}).filter((x) => /^cv\d\d$/.test(x)).sort()) {
    const C = compiled.cvParams[t]; let nextId = ssNameRecords.length ? Math.max(255, ...ssNameRecords.map((r) => r.id)) + 1 : 256;
    const addN = (list) => { if (!list || !list.length) return 0; const id = nextId++; for (const r of list) if (r.pid === 3 || r.pid == null) ssNameRecords.push({ id, text: r.text, lid: r.lid !== 0x409 ? r.lid : undefined }); return id; };
    const lab = addN(C.label), tip = addN(C.tooltip), smp = addN(C.sample); const pIds = C.params.map((pl) => addN(pl)); const first = pIds.length ? pIds[0] : 0;
    const w = new W(); w.u16(0); w.u16(lab); w.u16(tip); w.u16(smp); w.u16(pIds.length); w.u16(first); w.u16(C.chars.length); for (const c of C.chars) { w.a.push((c >> 16) & 255); w.u16(c & 0xffff); }
    compiled.ssParams[t] = w.bytes();
  }
  /* Optical Size (Glyphs-Parameter): „Designgröße; Subfamily-ID; von; bis; Menüname“ (Größen in Zehntelpunkt) → GPOS-Feature „size“ */
  { const os = (project.customParams || []).find((c) => c && c.name === 'Optical Size' && !c.disabled);
    if (os && os.value !== undefined && os.value !== '') { const parts = String(os.value).split(';').map((x) => x.trim()); const [ds, sid, lo, hi] = parts.slice(0, 4).map((x) => Math.round(+x || 0)); const menu = parts.slice(4).join(';').trim();
      if (ds > 0) { let nid = 0; if (menu && (sid || lo || hi)) { nid = 256 + ssNameRecords.length; ssNameRecords.push({ id: nid, text: menu }); }
        const w = new W(); w.u16(ds); w.u16(sid); w.u16(nid); w.u16(sid || nid ? lo : 0); w.u16(sid || nid ? hi : 0); compiled.sizeParams = w.bytes(); }
      else warnings.push('Optical Size: expected "design size; subfamily ID; range start; range end; name" (sizes in tenths of a point).'); } }

  // 6. Kerning + Mark-Positionierung + Cursive (GPOS, automatisch wie in Glyphs)
  const kernList = (project.kerning || []).map((k) => ({ ...k, value: kernValueAt(k, masters, instLocs || instLoc) }));
  const kern = expandKerning({ ...project, kerning: [...kernList, ...compiled.kernPairs] }, names, (n) => (map[n] ? map[n].settings : {}));
  const kernPairs = []; font.kerningPairs = {};
  for (const [k, { value }] of kern) { const [l, r] = k.split('|'); kernPairs.push([gid(l), gid(r), value]); font.kerningPairs[gid(l) + ',' + gid(r)] = value; }
  const kernR = expandKerning({ ...project, kerning: kernList }, names, (n) => (map[n] ? map[n].settings : {}), 'rtl'); const kernPairsR = [];
  for (const [k, { value }] of kernR) { const [l, r] = k.split('|'); kernPairsR.push([gid(l), gid(r), value]); font.kerningPairs['R' + gid(l) + ',' + gid(r)] = value; }
  const lookups = [];
  // Variabler Font: Kerning- und Ankerwerte der anderen Master als Variationen (GDEF ItemVariationStore)
  const GV = opts.gposVar && opts.gposVar.masters && opts.gposVar.masters.length ? opts.gposVar : null;
  const VS = GV ? makeVarStore(GV.regions) : null;
  if (GV) { const seen = new Set(kernPairs.map((p) => p[0] + ',' + p[1]).concat(kernPairsR.map((p) => 'R' + p[0] + ',' + p[1]))); for (const m of GV.masters) for (const k in m.kern) if (!seen.has(k)) { seen.add(k); const R = k[0] === 'R'; const [l, r] = k.replace(/^R/, '').split(',').map(Number); (R ? kernPairsR : kernPairs).push([l, r, 0]); } }
  const gvD = (v, vs) => (GV.deltasOf ? GV.deltasOf(v, vs) : vs.map((x) => x - v));
  const kernDev = GV ? (l, r, v) => VS.idx(gvD(v, GV.masters.map((m) => m.kern[l + ',' + r] || 0))) : null;
  const kernDevR = GV ? (l, r, v) => VS.idx(gvD(v, GV.masters.map((m) => m.kern['R' + l + ',' + r] || 0))) : null;
  const anchorVar = (i, name, x, y) => { if (!GV) return undefined; const ps = GV.masters.map((m) => m.anchors[i + '|' + name] || [x, y]); return [VS.idx(gvD(Math.round(x), ps.map((p) => Math.round(p[0])))), VS.idx(gvD(Math.round(y), ps.map((p) => Math.round(p[1]))))]; };
  // Wie fontmake/ufo2ft: Paare ohne Marken mit „IgnoreMarks“ (Kerning wirkt über Akzente hinweg), Paare mit Marken getrennt
  const nameOfGid = []; names.forEach((n) => { nameOfGid[gid(n)] = n; });
  const isGdefMark = (i) => { const n = nameOfGid[i]; if (!n) return false; const g = map[n]; const gi = glyphInfo(n); const cat = (g && g.settings.category) || gi.category; const sub = (g && g.settings.subCategory) || gi.subCategory;
    if (cat === 'Mark' && (sub === 'Nonspacing' || sub === 'Spacing Combining')) return true; if (compiled.markClassGlyphs && compiled.markClassGlyphs.has(n)) return true; return !cat && !!(g && (g.anchors || []).some((a) => a.name.startsWith('_'))); };
  const kpBase = kernPairs.filter((p) => !isGdefMark(p[0]) && !isGdefMark(p[1])), kpMark = kernPairs.filter((p) => isGdefMark(p[0]) || isGdefMark(p[1]));
  /* „Keep Kerning in one Lookup“: alle Paare in ein Lookup (ohne IgnoreMarks); „Use Extension Kerning“: Kerning als Extension-Lookups */
  const cpOn = (n) => { const x = (project.customParams || []).find((c) => c && c.name === n && !c.disabled); return !!x && x.value !== false && x.value !== 0 && x.value !== '0'; };
  const kExt = cpOn('Use Extension Kerning');
  if (cpOn('Keep Kerning in one Lookup')) { if (kernPairs.length) lookups.push({ feature: 'kern', type: 2, subtables: kernSubtables(kernPairs, kernDev), ext: kExt }); }
  else {
  if (kpBase.length) lookups.push({ feature: 'kern', type: 2, flag: 8, subtables: kernSubtables(kpBase, kernDev), ext: kExt });
  if (kpMark.length) lookups.push({ feature: 'kern', type: 2, subtables: kernSubtables(kpMark, kernDev), ext: kExt }); }
  /* Rechts-nach-links-Kerning: eigenes Lookup mit <v 0 v 0> (wie ufo2ft), Marken wie oben übersprungen */
  if (kernPairsR.length) lookups.push({ feature: 'kern', type: 2, flag: 8, subtables: kernSubtables(kernPairsR, kernDevR, true), ext: kExt });
  /* senkrechtes Kerning (Glyphs kerningVertical) → vkrn: obere Glyphe über ihre untere Gruppe, untere über ihre obere Gruppe */
  if ((project.vertKerning || []).length) { const vl = project.vertKerning.map((k) => ({ left: k.left, right: k.right, value: kernValueAt(k, masters, instLocs || instLoc) }));
    const vk = expandKerning({ ...project, kerning: vl }, names, (n) => { const st = (map[n] && map[n].settings) || {}; return { rightGroup: st.bottomGroup, leftGroup: st.topGroup }; });
    const vp = []; for (const [k, { value }] of vk) { const [t, b] = k.split('|'); if (gid(t) >= 0 && gid(b) >= 0 && value) vp.push([gid(t), gid(b), value]); }
    if (vp.length) lookups.push({ feature: 'vkrn', type: 2, subtables: kernSubtables(vp, null, 'vert'), ext: kExt }); }
  const anchorNames = new Set();
  for (const g of exported) for (const a of g.anchors) if (a.name.startsWith('_')) anchorNames.add(a.name.slice(1));
  const markGids = new Set();
  for (const an of [...anchorNames].sort()) {
    const marks = [], bases = [];
    for (const g of exported) {
      const dx = metrics[g.name].dx, i = gid(g.name);
      const ma = g.anchors.find((a) => a.name === '_' + an), bsa = g.anchors.find((a) => a.name === an);
      if (ma && isGdefMark(i)) { marks.push([i, ma.x + dx, ma.y, anchorVar(i, ma.name, ma.x + dx, ma.y)]); markGids.add(i); } else if (bsa) bases.push([i, bsa.x + dx, bsa.y, anchorVar(i, bsa.name, bsa.x + dx, bsa.y)]);
    }
    if (marks.length && bases.length) lookups.push({ feature: 'mark', type: 4, subtables: [markBaseSubtable(marks, bases)] });
    // mkmk: Akzent auf Akzent (Akzent hat "_top" und "top")
    const m2 = [];
    for (const g of exported) { const ma = g.anchors.find((a) => a.name === '_' + an), bsa = g.anchors.find((a) => a.name === an); if (ma && bsa && isGdefMark(gid(g.name))) m2.push([gid(g.name), bsa.x + metrics[g.name].dx, bsa.y, anchorVar(gid(g.name), bsa.name, bsa.x + metrics[g.name].dx, bsa.y)]); }
    if (marks.length && m2.length) lookups.push({ feature: 'mkmk', type: 6, subtables: [markBaseSubtable(marks.slice(), m2)] });
  }
  // curs: Anker „entry“ und „exit“ (verbundene Schreibschriften)
  const cursMap = new Map();
  for (const g of exported) {
    const en = g.anchors.find((a) => a.name === 'entry'), ex = g.anchors.find((a) => a.name === 'exit');
    if (en || ex) { const dx = metrics[g.name].dx; cursMap.set(gid(g.name), { entry: en ? [en.x + dx, en.y] : null, exit: ex ? [ex.x + dx, ex.y] : null }); }
  }
  if (cursMap.size) lookups.push({ feature: 'curs', type: 3, flag: 8, subtables: [gposCursive(cursMap)] });
  let layout = {};
  /* variable Werte aus dem Feature-Code („pos a 10 (wght:700) 20;“): Werte derselben Regel in den anderen Mastern → Variationen */
  if (GV && compiled.varVals && compiled.varVals.length) { let nv = 0; for (const v of compiled.varVals) { const dev = {}; for (const k of ['xPla', 'yPla', 'xAdv', 'yAdv']) { const others = GV.masters.map((m) => { const o = m.fea && m.fea[v.vk]; return o ? o[k] || 0 : v[k] || 0; }); const ix = VS.idx(gvD(v[k] || 0, others)); if (ix != null) { dev[k] = ix; nv++; } } if (Object.keys(dev).length) v.dev = dev; } if (nv) warnings.push('Feature code: ' + nv + ' variable positioning value(s) vary along the axes.'); }
  try { layout = buildLayout(compiled, gid, lookups, warnings, { featureVariations: opts.featureVariations }); } catch (e) { warnings.push('Features could not be written: ' + e.message); }
  const featLog = [...(layout.GSUBfeatures || []), ...(layout.GPOSfeatures || [])];

  if (colorTables && !colorTables.v1) { font.tables.colr = colorTables.colr; font.tables.cpal = colorTables.cpal; }

  // Stämme pro Glyphe (wie „Autohint“ in Glyphs) direkt in die CFF-Charstrings
  const withMasks = (og, st) => { const hm = og.path ? hintMasks(og.path.commands, st) : null; og.psHints = stemOps(st, 0, !!hm); if (hm) og.psMasks = hm.masks; };
  if (project.psHinting !== false) for (const og of otGlyphs) if (og.__manHints) withMasks(og, og.__manHints);
  if (project.psHinting !== false && project.psStemHints !== false) {
    const maxStem = (+project.unitsPerEm || 1000) * 0.3; let nh = 0;
    /* Zonen für den Autohinter (Handbuch: Stämme nach Zonen, Ghost Hints an Kanten in Zonen): Grundlinie/Unterlänge unten, x-Höhe/Versal/Oberlänge oben */
    const ahZones = (() => { try { const ov = Math.abs(+vm('overshoot') || (project.overshoot !== undefined && project.overshoot !== '' ? +project.overshoot : 12)) || 12; const z = [[-ov, 0]]; for (const k of ['xHeight', 'capHeight', 'ascender']) { const h = +vm(k); if (h > 0) z.push([h, h + ov]); } const d = +vm('descender'); if (d < 0) z.push([d - ov, d]); return z; } catch (e) { return null; } })();
    /* „Disable autohinting for glyphs“: diese Glyphen bekommen keine automatischen Stämme (Platzhalter * erlaubt) */
    const noAH = [].concat(...(project.customParams || []).filter((c) => c && !c.disabled && c.name === 'Disable autohinting for glyphs').map((c) => [].concat(c.value).flatMap((v) => String(v).split(/[\s,]+/)))).filter(Boolean).map((t) => new RegExp('^' + t.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'));
    for (const og of otGlyphs) { if (!og.path || !og.path.commands.length || og.__manHints || (noAH.length && noAH.some((re) => re.test(og.name)))) continue; const st = findStems(og.path.commands, maxStem, project.hintReplacement !== false, ahZones); if (st.h.length || st.v.length) { withMasks(og, st); nh++; } }
    if (nh) featLog.push('Stamm-Hints');
  }
  // Flex-Hints wie Glyphs: flache Näpfe aus zwei Kurven (Enden auf gleicher Höhe, Tiefe ≤ blueShift) als flex-Befehl, damit sie bei kleinen Größen flach bleiben
  if (project.psHinting !== false) { const bsv = (project.customParams || []).find((c) => c && c.name === 'blueShift' && !c.disabled); const depthMax = bsv && !isNaN(+bsv.value) ? +bsv.value : 7; let nf = 0;
    for (const og of otGlyphs) { if (og.path && !og.psMasks) { const rc = flexRotate(og.path.commands, depthMax); if (rc !== og.path.commands) og.path.commands = rc; } const f = findFlex(og.path && og.path.commands, depthMax, og.psMasks); if (f.size) { og.psFlex = f; nf += f.size; } } if (nf) featLog.push('Flex'); }
  // Produktionsnamen in die Datei (CFF-Charset bzw. post), intern bleiben die lesbaren Namen
  const ogByName = new Map(otGlyphs.map((og) => [og.name, og]));
  const outNames = outputNames(project, otGlyphs.map((og) => og.name), (n) => S(n).productionName, (n) => { const og = ogByName.get(n); return og && og.unicode != null ? og.unicode : null; });
  const niceNames = otGlyphs.map((og) => og.name); otGlyphs.forEach((og, i) => { og.name = outNames[i]; });
  let otf = new Uint8Array(font.toArrayBuffer());
  otGlyphs.forEach((og, i) => { og.name = niceNames[i]; });
  const extra = {};
  if (layout.GSUB) extra.GSUB = layout.GSUB;
  if (layout.GPOS) extra.GPOS = layout.GPOS;
  const gdefClasses = [];
  // GDEF-Glyphklassen wie Glyphs/glyphsLib: Marke = Kategorie Mark mit Nonspacing/Spacing Combining; Ligatur = Unterkategorie Ligature mit Anker; Basis = Glyphe mit Anker
  for (const g of exported) {
    const i = gid(g.name); const gi = glyphInfo(g.name); const cat = g.settings.category || gi.category; const sub = g.settings.subCategory || gi.subCategory;
    const attach = (g.anchors || []).some((a) => a.name && !a.name.startsWith('_'));
    const isMark = (cat === 'Mark' && (sub === 'Nonspacing' || sub === 'Spacing Combining')) || (!cat && markGids.has(i)) || (compiled.markClassGlyphs && compiled.markClassGlyphs.has(g.name));
    const isLig = attach && (sub === 'Ligature' || (!sub && g.name.split('.')[0].includes('_') && !g.name.startsWith('_')));
    const cls = isMark ? 3 : isLig ? 2 : attach ? 1 : 0;
    if (cls) gdefClasses.push([i, cls]);
  }
  /* table GDEF { GlyphClassDef …; LigatureCaretByPos …; } im Feature-Code ersetzt die automatischen Klassen bzw. Carets */
  const TG = compiled.tables && compiled.tables.GDEF;
  if (TG && TG.glyphClass) { gdefClasses.length = 0; TG.glyphClass.forEach((cl, k) => { for (const nme of cl || []) { const i = gid(nme); if (i >= 0) gdefClasses.push([i, k + 1]); } }); gdefClasses.sort((a, b) => a[0] - b[0]); }
  const ligCarets = exported.map((g) => [gid(g.name), (g.anchors || []).filter((a) => /^caret_\d+$/.test(a.name || '')).sort((a, b) => +a.name.slice(6) - +b.name.slice(6)).map((a) => a.x)]).filter((x) => x[1].length);
  if (TG && TG.carets) for (const [nme, xs] of Object.entries(TG.carets)) { const i = gid(nme); if (i < 0) continue; const e = ligCarets.find((x) => x[0] === i); if (e) e[1] = xs; else ligCarets.push([i, xs]); }
  if (layout.GSUB || layout.GPOS || ligCarets.length || (TG && TG.glyphClass)) extra.GDEF = makeGDEF(gdefClasses, compiled.mfsList.map((m) => m.glyphs.map(gid).filter((x) => x >= 0)), VS && VS.size && layout.GPOS ? VS.bytes() : null, (compiled.markAttachList || []).map((m) => m.glyphs.map(gid).filter((x) => x >= 0)), ligCarets);
  if (ssNameRecords.length) { const nt = readTables(otf).tables.name; if (nt) extra.name = appendNames(nt, ssNameRecords); }
  // PostScript-Hinting-Grundlagen: Ausrichtungszonen und Stämme (wie Schriftinfo → Masters in Glyphs)
  if (project.psHinting !== false) {
    try {
      const ov = Math.abs(+vm('overshoot') || (project.overshoot !== undefined && project.overshoot !== '' ? +project.overshoot : 12)) || 0;
      const zone = (h) => (h > 0 ? [h, h + ov] : [h - ov, h]);
      /* Zonen wie Glyphs: Overshoot je Metrik (m.zones), zusätzliche Zonen aus eigenen Metriken (m.extraZones), Master-Parameter „Alignment Zones“ ersetzt alles */
      const zvAt = (get) => { const tmp = '__zv'; const all = [project].concat(masters); for (const m of all) { const v = get(m); if (v != null && !isNaN(v)) m[tmp] = +v; } const r = vm(tmp); for (const m of all) delete m[tmp]; if (!isNaN(r)) return r; const f = masters.length ? get(masters[0]) : undefined; return f != null && !isNaN(f) ? +f : undefined; };
      const zOv = (k, sign) => { const r = zvAt((m) => (m.zones && m.zones[k] != null ? +m.zones[k] : (m === project ? undefined : sign * ov))); return r == null ? sign * ov : r; };
      const zoneK = (k) => { const h = vm(k); const o = Math.abs(zOv(k, 1)); return o ? [h, h + o] : null; };
      const bo = Math.abs(zOv('baseline', -1));
      let blues = [bo ? [-bo, 0] : null, zoneK('xHeight'), zoneK('capHeight'), zoneK('ascender')].filter(Boolean);
      { /* smallCapHeight (Master-Parameter): eigene Zone mit dem Overshoot der x-Höhe, wie die automatischen Zonen in Glyphs */ const sch = zvAt((m) => { const L = m.customParams || (project.masterParams || {})[m.name] || []; const c = L.find((x) => x && x.name === 'smallCapHeight' && !x.disabled); return c && isFinite(+c.value) ? +c.value : undefined; });
        if (sch != null && sch > 0 && !blues.some((z) => Math.abs(z[0] - sch) < 1)) { const o = Math.abs(zOv('xHeight', 1)) || ov; blues.push([sch, sch + o]); } }
      const exN = masters.length ? Math.min(...masters.map((m) => (m.extraZones || []).length)) : 0;
      const exOther = [];
      for (let i = 0; i < exN; i++) { const pos = zvAt((m) => (m.extraZones ? m.extraZones[i].pos : undefined)), sz = zvAt((m) => (m.extraZones ? m.extraZones[i].size : undefined)); if (pos == null || !sz) continue; const r = sz > 0 ? [pos, pos + sz] : [pos + sz, pos]; if (pos < 0) exOther.push(r); else blues.push(r); }
      const mpAZ = (() => { const own = (m) => m.customParams || (project.masterParams || {})[m.name] || []; const has = masters.filter((m) => own(m).some((c) => c && c.name === 'Alignment Zones' && !c.disabled)); if (!has.length) return null; const m = instLoc == null ? has[0] : has.slice().sort((a, b) => Math.abs(+a.loc - instLoc) - Math.abs(+b.loc - instLoc))[0]; return own(m).find((c) => c && c.name === 'Alignment Zones' && !c.disabled).value; })();
      let azOther = null;
      if (Array.isArray(mpAZ) && mpAZ.length) { blues = []; azOther = []; for (const z of mpAZ) { const nz = typeof z === 'object' && z ? [z.position ?? z.pos, z.size] : String(z).match(/-?\d+(?:\.\d+)?/g) || []; const p0 = +nz[0] || 0, sz = +nz[1] || 0; if (!sz) continue; const r = sz >= 0 ? [p0, p0 + sz] : [p0 + sz, p0]; if (r[1] <= 0 && !(p0 === 0)) azOther.push(r); else blues.push(r); } }
      blues = blues.sort((a, b) => a[0] - b[0]).filter((z, i, a) => z[1] > z[0] && a.findIndex((y) => y[0] === z[0]) === i);
      const measure = () => {
        const out = {};
        for (const n of ['l', 'I']) { const g = map[n]; if (g && g.contours.length === 1) { const b = bounds(g.contours); if (b) { out.v = Math.round(b.xMax - b.xMin); break; } } }
        const H = map.H; if (H && H.contours.length === 3) { const hs = H.contours.map((c) => { const b = bounds([c]); return b ? b.yMax - b.yMin : 1e9; }); out.h = Math.round(Math.min(...hs)); }
        return out;
      };
      const auto = measure();
      const sv = +vm('stemV') || auto.v, sh = +vm('stemH') || auto.h;
      // alle Stämme aus Schriftinfo › Masters › Stems → StemSnapH/V (wie Glyphs), Werte für die Instanz interpoliert
      const snap = { h: [], v: [] }; (project.stemDefs || []).forEach((sd, k) => { const tmp = '__stem' + k; const all = [project].concat(masters); for (const m of all) { const v = (m.stemValues || (m === project ? null : project.stemValues) || [])[k]; if (v !== undefined) m[tmp] = +v; }
        const val = vm(tmp); for (const m of all) delete m[tmp]; if (val > 0) snap[sd.horizontal ? 'h' : 'v'].push(Math.round(val)); });
      for (const [k, v] of [['h', sh], ['v', sv]]) if (v > 0 && !snap[k].includes(Math.round(v))) snap[k].unshift(Math.round(v));
      const sortSnap = (a) => [...new Set(a)].sort((x, y) => x - y).slice(0, 12);
      /* blueFuzz/blueScale/blueShift: Schrift oder Instanz, sonst Master an der Stelle der Instanz */
      const blueParams = () => { const o = {}; for (const [n, k] of [['blueFuzz', 'blueFuzz'], ['blueScale', 'blueScale'], ['blueShift', 'blueShift']]) { const f = (project.customParams || []).find((c) => c && c.name === n && !c.disabled); let v = f ? f.value : undefined;
          if (v === undefined) { const own = (m) => m.customParams || (project.masterParams || {})[m.name] || []; const has = masters.filter((m) => own(m).some((c) => c && c.name === n && !c.disabled)); if (has.length) { const m = instLoc == null ? has[0] : has.slice().sort((a, b) => Math.abs(+a.loc - instLoc) - Math.abs(+b.loc - instLoc))[0]; v = own(m).find((c) => c && c.name === n && !c.disabled).value; } else { for (const x of Object.values(project.masterParams || {})) { const c = (x || []).find((y) => y && y.name === n && !y.disabled); if (c) { v = c.value; break; } } } }
          if (v !== undefined && v !== '' && !isNaN(+v)) o[k] = +v; } return o; };
      // Parameter wie Glyphs: blueScale, blueShift, blueFuzz, Family Alignment Zones ([{position, size}], wie Master-Zonen)
      const pv = (n) => { const x = (project.customParams || []).find((c) => c && c.name === n && !c.disabled); return x ? x.value : undefined; }; const bpv = blueParams();
      const dOv = Math.abs(zOv('descender', -1));
      const otherBlues = azOther ? azOther : (vm('descender') < 0 && dOv > 0 ? [[vm('descender') - dOv, vm('descender')]] : []).concat(exOther).sort((a, b) => a[0] - b[0]);
      const fz = pv('Family Alignment Zones'); const famB = [], famO = [];
      if (Array.isArray(fz)) for (const z of fz) { const nz = typeof z === 'object' && z ? [z.position ?? z.pos, z.size] : String(z).match(/-?\d+(?:\.\d+)?/g) || []; const p0 = +nz[0] || 0, sz = +nz[1] || 0; const r = sz >= 0 ? [p0, p0 + sz] : [p0 + sz, p0]; if (p0 < 0) famO.push(r); else famB.push(r); }
      const fuzz = bpv.blueFuzz; for (const w of checkZones(blues, otherBlues, fuzz != null ? +fuzz : 1)) warnings.push(w);
      const bsc = fitBlueScale(blues.concat(otherBlues, famB, famO), bpv.blueScale); if (bsc.warn) warnings.push(bsc.warn);
      const priv = makePrivateDict({ blues, otherBlues, familyBlues: famB, familyOtherBlues: famO, blueScale: bsc.value, blueShift: bpv.blueShift, blueFuzz: fuzz, stdHW: sh || snap.h[0], stdVW: sv || snap.v[0], snapH: snap.h.length > 1 ? sortSnap(snap.h) : [], snapV: snap.v.length > 1 ? sortSnap(snap.v) : [] });
      const t = readTables(otf).tables;
      if (t['CFF ']) { const nc = setPrivateDict(t['CFF '], priv); if (nc) extra['CFF '] = nc; }
    } catch (e) { warnings.push('Hinting-Zonen: ' + e.message); }
  }
  /* Custom Parameter „ROS“: CID-keyed CFF für CJK (engine/cidcff.js) */
  { const rp = (project.customParams || []).find((c) => c && c.name === 'ROS' && !c.disabled); const ros = rp && parseROS(rp.value); if (ros) { const t = readTables(otf).tables; const c0 = extra['CFF '] || t['CFF ']; if (c0) { try { extra['CFF '] = toCIDKeyed(c0, ros, outNames); if (t.post) extra.post = post3(t.post); } catch (e) { warnings.push('ROS: ' + e.message); } } } }
  /* AAT: Präfix „morx“ → morx-Tabelle („Export AAT“ / „Export morx Table“ = 0 schaltet ab) */
  if (project.__morx) { const cpv = (n) => { const c = (project.customParams || []).find((x) => x && x.name === n && !x.disabled); return c ? c.value : undefined; }; const off = (v) => v === 0 || v === false || v === '0'; if (!off(cpv('Export AAT')) && !off(cpv('Export morx Table'))) { const mt = buildMorx(project.__morx, gid, warnings); if (mt) extra.morx = mt; } }
  // SVG-Farbschrift (wie Glyphs-Parameter „Export SVG Table“): dieselben Farbebenen als SVG-Dokumente
  /* Export kern Table (Handbuch): zusätzlich alte kern-Tabelle (Version 0, Format 0) mit den aufgelösten Paaren für ältere Programme */
  if (cpOn('Export kern Table') && kernPairs.length) { const P = kernPairs.filter((x) => x[0] > 0 && x[1] > 0 && x[2]).sort((x, y) => x[0] - y[0] || x[1] - y[1]); const sub = []; for (let i = 0; i < P.length; i += 10900) sub.push(P.slice(i, i + 10900));
    const w = new W(); w.u16(0); w.u16(sub.length);
    for (const S of sub) { const n = S.length; let es = 0; while ((1 << (es + 1)) <= n) es++; const sr = (1 << es) * 6; w.u16(0); w.u16(14 + 6 * n); w.u16(1); w.u16(n); w.u16(sr); w.u16(es); w.u16(n * 6 - sr); for (const [l, r, v] of S) { w.u16(l); w.u16(r); w.u16(Math.round(v) & 0xffff); } }
    extra.kern = w.bytes(); }
  if (colorTables_svg) extra['SVG '] = makeSVGTable(colorTables_svg);
  if (colorTables && colorTables.v1) { extra.COLR = colorTables.v1.colr; extra.CPAL = colorTables.v1.cpal; }
  otf = setTables(otf, extra, ['ltag']);
  patchMacStyle(otf, (nm.bold ? 1 : 0) | (nm.italic ? 2 : 0));
  // vertikale Metriken (Standardwerte wie Glyphs/fontmake; eigene Werte je Master oder Schrift überschreiben)
  const V = (k, def) => { const has = (project[k] !== undefined && project[k] !== '') || masters.some((m) => m[k] !== undefined && m[k] !== ''); if (!has) return def; const x = vm(k); return isNaN(x) ? def : Math.round(x); };
  const asc0 = Math.round(vm('ascender')), desc0 = Math.round(vm('descender')), upm0 = +project.unitsPerEm || 1000;
  const bb = fontBBox(otf);
  const typoGap = V('typoLineGap', Math.max(0, Math.floor(upm0 * 1.2) - asc0 + desc0));
  const vmet = { typoAsc: V('typoAscender', asc0), typoDesc: V('typoDescender', desc0), typoGap,
    hheaAsc: V('hheaAscender', asc0 + typoGap), hheaDesc: V('hheaDescender', desc0), hheaGap: V('hheaLineGap', 0),
    winAsc: Math.max(0, V('winAscent', Math.max(asc0 + typoGap, bb.yMax))), winDesc: Math.max(0, V('winDescent', Math.max(Math.abs(desc0), -bb.yMin))),
    ulPos: V('underlinePosition', Math.round(upm0 * -0.1)), ulThick: V('underlineThickness', Math.round(upm0 * 0.05)),
    vendor: String(project.vendorID || 'UKWN').slice(0, 4), fsType: +project.fsType || 0, useTypo: project.useTypoMetrics !== false };
  patchVerticalMetrics(otf, vmet);
  if (compiled.tables) otf = applyFeaTables(otf, compiled.tables, warnings); /* table OS/2/hhea/vhea/head/name im Feature-Code */

  const anchorPos = {}; for (const g of exported) for (const a of g.anchors) anchorPos[gid(g.name) + '|' + a.name] = [a.x + metrics[g.name].dx, a.y];
  const result = { otf, warnings, metrics, glyphs, otGlyphs, dirFlags, names, glyphCount: names.length, kernCount: kernPairs.length + kernPairsR.length, kernByGid: font.kerningPairs, feaVarVals: compiled.varVals, anchorPos, vmetrics: Object.assign({}, vmet, { xh: vm('xHeight'), cap: vm('capHeight') }), gposVarRows: VS ? VS.size : 0,
    features: [...new Set(featLog)].sort(), styleName, familyName: project.familyName,
    compatibility: checkCompatibility(rawGlyphs, masters) };
  if (opts.ttf || opts.woff) {
    const fe = FEFont.create(otf.buffer.slice(otf.byteOffset, otf.byteOffset + otf.byteLength), { type: 'otf' });
    let ttf = new Uint8Array(fe.write({ type: 'ttf' }));
    const ot = readTables(otf).tables, keep = {};
    for (const t of ['GSUB', 'GPOS', 'GDEF', 'COLR', 'CPAL', 'SVG ', 'morx']) if (ot[t]) keep[t] = ot[t];
    keep.post = makePostV2(outNames, project.italicAngle);
    ttf = setTables(ttf, keep);
    patchMacStyle(ttf, (nm.bold ? 1 : 0) | (nm.italic ? 2 : 0));
    patchVerticalMetrics(ttf, vmet);
    if (compiled.tables) ttf = applyFeaTables(ttf, compiled.tables, []);
    /* Komponenten erhalten wie Glyphs (statt aufzulösen) */
    try { result.ttComposites = ttCompositePlan(project, exported, metrics, gid, { variable: !!opts.variable, braceGlyphs: new Set(rawGlyphs.filter((r) => Object.keys(r.layers || {}).some((k) => braceLocs(k))).map((r) => normalizeName(r.name))) }); ttf = applyComposites(ttf, result.ttComposites); } catch (e) { warnings.push('TrueType components: ' + e.message + ' – glyphs were decomposed.'); }
    result.ttf = ttf;
    if (opts.woff) result.woff = makeWOFF(ttf);
  }
  return result;
}

// SVG-Tabelle: ein Dokument je Farbglyphe, y nach unten (SVG), Grundlinie bei y = 0
function svgPathData(contours, dx) {
  const f = (v) => String(Math.round(v * 100) / 100);
  return contours.map((c) => { const p = c.pts; if (!p.length) return ''; let d = 'M' + f(p[0].a[0] + dx) + ' ' + f(-p[0].a[1]);
    for (let i = 1; i <= p.length; i++) { const a = p[i - 1], b = p[i % p.length]; const curve = a.r[0] !== a.a[0] || a.r[1] !== a.a[1] || b.l[0] !== b.a[0] || b.l[1] !== b.a[1];
      if (i === p.length && !curve) break;
      d += curve ? 'C' + [a.r[0] + dx, -a.r[1], b.l[0] + dx, -b.l[1], b.a[0] + dx, -b.a[1]].map(f).join(' ') : 'L' + f(b.a[0] + dx) + ' ' + f(-b.a[1]); }
    return d + 'Z'; }).join('');
}
function makeSVGTable(docs) {
  const enc = (str) => { const out = []; for (const ch of unescape(encodeURIComponent(str))) out.push(ch.charCodeAt(0)); return out; };
  const bodies = docs.map((x) => enc('<svg xmlns="http://www.w3.org/2000/svg" version="1.1"><g id="glyph' + x.gid + '">' + x.body + '</g></svg>'));
  const n = docs.length, listLen = 2 + 12 * n; const w = new W();
  w.u16(0); w.u32(10); w.u32(0);
  w.u16(n); let off = listLen;
  docs.forEach((x, i) => { w.u16(x.gid); w.u16(x.gid); w.u32(off); w.u32(bodies[i].length); off += bodies[i].length; });
  for (const b of bodies) w.raw(b);
  return w.bytes();
}

// Vorschau: aus Bytes eine opentype.js-Schrift machen
export function parseFont(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return opentype.parse(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength));
}

// ---------- UFO-Export ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function plist(obj) {
  const v = (x, ind) => {
    if (Array.isArray(x)) return ind + '<array>\n' + x.map((y) => v(y, ind + '  ')).join('') + ind + '</array>\n';
    if (typeof x === 'object' && x) return ind + '<dict>\n' + Object.keys(x).map((k) => ind + '  <key>' + esc(k) + '</key>\n' + v(x[k], ind + '  ')).join('') + ind + '</dict>\n';
    if (typeof x === 'number') return ind + (Number.isInteger(x) ? '<integer>' + x + '</integer>' : '<real>' + x + '</real>') + '\n';
    if (typeof x === 'boolean') return ind + (x ? '<true/>' : '<false/>') + '\n';
    return ind + '<string>' + esc(x) + '</string>\n';
  };
  return '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n' + v(obj, '') + '</plist>\n';
}
function glifFileName(name) {
  let s = ''; for (const ch of name) s += /[A-Z]/.test(ch) ? ch + '_' : /["*+/:<>?[\\\]|]/.test(ch) ? '_' : ch;
  if (s.startsWith('.')) s = '_' + s.slice(1);
  return s + '.glif';
}
export function buildUFO(projectIn, result) {
  const project = { ...DEFAULT_PROJECT, ...projectIn };
  const files = {}, R = Math.round;
  files['metainfo.plist'] = plist({ creator: 'de.glyphs-werkstatt', formatVersion: 3 });
  const ver = String(project.version || '1.000').split('.');
  files['fontinfo.plist'] = plist({
    familyName: project.familyName, styleName: result.styleName, unitsPerEm: +project.unitsPerEm, ascender: +project.ascender,
    descender: +project.descender, xHeight: +project.xHeight, capHeight: +project.capHeight, italicAngle: +project.italicAngle || 0,
    versionMajor: parseInt(ver[0]) || 1, versionMinor: parseInt(ver[1] || '0') || 0,
    copyright: project.copyright || '', openTypeNameDesigner: project.designer || '', openTypeNameLicense: project.license || '',
  });
  const groups = {};
  for (const g of result.glyphs) {
    if (g.settings.leftGroup) (groups['public.kern2.' + g.settings.leftGroup] = groups['public.kern2.' + g.settings.leftGroup] || []).push(g.name);
    if (g.settings.rightGroup) (groups['public.kern1.' + g.settings.rightGroup] = groups['public.kern1.' + g.settings.rightGroup] || []).push(g.name);
  }
  files['groups.plist'] = plist(groups);
  const kerning = {};
  for (const p of project.kerning || []) {
    const l = String(p.left).trim(), r = String(p.right).trim();
    const L = l[0] === '@' ? 'public.kern1.' + l.slice(1) : normalizeName(l), Rr = r[0] === '@' ? 'public.kern2.' + r.slice(1) : normalizeName(r);
    (kerning[L] = kerning[L] || {})[Rr] = +p.value;
  }
  files['kerning.plist'] = plist(kerning);
  files['features.fea'] = project.features || '';
  files['lib.plist'] = plist({ 'public.glyphOrder': result.glyphs.map((g) => g.name) });
  files['layercontents.plist'] = plist([['public.default', 'glyphs']]);
  const contents = {};
  for (const g of result.glyphs) {
    const m = result.metrics[g.name], fn = glifFileName(g.name); contents[g.name] = fn;
    const ch = charFromName(g.name);
    let x = '<?xml version="1.0" encoding="UTF-8"?>\n<glyph name="' + esc(g.name) + '" format="2">\n  <advance width="' + m.advance + '"/>\n';
    if (ch && !g.name.includes('.')) x += '  <unicode hex="' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + '"/>\n';
    for (const a of g.anchors) x += '  <anchor x="' + R(a.x + m.dx) + '" y="' + R(a.y) + '" name="' + esc(a.name) + '"/>\n';
    x += '  <outline>\n';
    for (const c of g.contours) {
      x += '    <contour>\n';
      const pts = c.pts;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], prev = pts[(i - 1 + pts.length) % pts.length];
        const curve = !(R(prev.r[0]) === R(prev.a[0]) && R(prev.r[1]) === R(prev.a[1]) && R(p.l[0]) === R(p.a[0]) && R(p.l[1]) === R(p.a[1]));
        if (curve) x += '      <point x="' + R(prev.r[0] + m.dx) + '" y="' + R(prev.r[1]) + '"/>\n      <point x="' + R(p.l[0] + m.dx) + '" y="' + R(p.l[1]) + '"/>\n';
        x += '      <point x="' + R(p.a[0] + m.dx) + '" y="' + R(p.a[1]) + '" type="' + (curve ? 'curve' : 'line') + '"/>\n';
      }
      x += '    </contour>\n';
    }
    x += '  </outline>\n</glyph>\n';
    files['glyphs/' + fn] = x;
  }
  files['glyphs/contents.plist'] = plist(contents);
  return files;
}

export { glyphNameFor, charFromName, normalizeName, glyphInfo, GLYPH_DB, CHAR_SETS, MARK_NAMES };
export { particleInstances, particleMasters, mergeParticleInstances, defaultElidable } from './particles.js';
export { pixelCells, pixelShape, flattenContour } from './pixel.js';

export { peMove, peSet, peInfo, peGridHandle, peGridPair, peAngle } from './pointedit.js';
