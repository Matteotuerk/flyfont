// Ductus – .glyphs genau lesen und schreiben
// Die Engine liefert die Schrift-Ebene (Master, Achsen, Exporte, Features, Kerning …). Die Glyphen-Ebenen
// (Umrisse, Komponenten, Anker, Breite, Hintergrund) schreibt Ductus direkt aus seinem Modell – so geht nichts verloren.
import { onlyStrokeAttr } from './monoline.js';
import { readAssocLayers, writeAssocLayers } from './colorfont.js';
import { readTTExtra, writeTTExtra, writeTTZones } from './ttformat.js';
const TTPROG = 'com.ductus.ttProgram'; // { pts: Punktzahl, asm: Anweisungen } einer importierten TrueType-Glyphe
import { readLayerExtras, writeLayerExtras } from './layerextras.js';
import * as GW from '../engine/fontbuilder.js';
import { exportV4 } from '../engine/glyphsv4.js';
import { exportV2 } from '../engine/glyphsv2.js';
import { plistTuple as T, plistTuple as T0 } from '../engine/glyphsfile.js';
import { quadOfSeg } from './quadratic.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const same = (a, b) => Math.abs(a[0] - b[0]) < 0.001 && Math.abs(a[1] - b[1]) < 0.001;

// ---- Knoten → Pfad ----
function nodeList(sh) {
  return (sh.nodes || []).map((nd) => {
    if (typeof nd === 'string') { const q = nd.trim().split(/\s+/); const V2 = { LINE: 'l', CURVE: 'c', OFFCURVE: 'o', QCURVE: 'q' }; return { x: +q[0], y: +q[1], t: (V2[q[2]] || 'l') + (q[3] === 'SMOOTH' ? 's' : '') }; }
    return { x: +nd[0], y: +nd[1], t: String(nd[2] || 'l'), d: nd[3] && typeof nd[3] === 'object' ? nd[3] : null };
  });
}
export function shapeToPath(sh) {
  const closed = !(sh.closed === 0 || sh.closed === false || sh.closed === '0');
  const nodes = nodeList(sh); const pts = []; let off = [], lead = null;
  for (const n of nodes) {
    if (n.t[0] === 'o') { off.push([n.x, n.y]); continue; }
    const p = { a: [n.x, n.y], l: [n.x, n.y], r: [n.x, n.y], smooth: n.t.endsWith('s') }; if (n.d) nodeDataIn(p, n.d);
    if (off.length >= 2 && n.t[0] === 'q' && pts.length) { const el = (a, q) => [a[0] + (q[0] - a[0]) * 2 / 3, a[1] + (q[1] - a[1]) * 2 / 3]; let prev = pts[pts.length - 1]; /* TrueType: gedachte Mittelpunkte zwischen Off-Curves */
      for (let j = 0; j < off.length - 1; j++) { const m = [(off[j][0] + off[j + 1][0]) / 2, (off[j][1] + off[j + 1][1]) / 2]; const mp = { a: m, l: el(m, off[j]), r: el(m, off[j + 1]), smooth: true }; prev.r = el(prev.a, off[j]); pts.push(mp); prev = mp; }
      p.l = el(p.a, off[off.length - 1]); }
    else if (off.length >= 2) { if (pts.length) { pts[pts.length - 1].r = off[0]; p.l = off[off.length - 1]; } else { lead = off; p.l = off[off.length - 1]; } }
    else if (off.length === 1) { const prev = pts[pts.length - 1]; if (prev) { prev.r = [prev.a[0] + (off[0][0] - prev.a[0]) * 2 / 3, prev.a[1] + (off[0][1] - prev.a[1]) * 2 / 3]; p.l = [p.a[0] + (off[0][0] - p.a[0]) * 2 / 3, p.a[1] + (off[0][1] - p.a[1]) * 2 / 3]; } }
    pts.push(p); off = [];
  }
  if (closed && pts.length) {
    if (lead) pts[pts.length - 1].r = lead[0];
    if (off.length >= 2) { pts[pts.length - 1].r = off[0]; pts[0].l = off[off.length - 1]; }
    else if (off.length === 1) { const a = pts[pts.length - 1], b = pts[0], q = off[0]; a.r = [a.a[0] + (q[0] - a.a[0]) * 2 / 3, a.a[1] + (q[1] - a.a[1]) * 2 / 3]; b.l = [b.a[0] + (q[0] - b.a[0]) * 2 / 3, b.a[1] + (q[1] - b.a[1]) * 2 / 3]; } /* quadratisch über den Start */
    pts.unshift(pts.pop()); // Glyphs: letzter Knoten = Startpunkt
  }
  const P = { closed, pts }; if (nodes.some((x) => x.t[0] === 'q')) P.quad = true; if (+sh.locked) P.locked = true; if (sh.attr && Object.keys(sh.attr).length && onlyStrokeAttr(sh.attr)) P.attr = { ...sh.attr }; return P;
}
// Knoten-Daten (name, userData) bleiben erhalten; Super-Smooth (G2, Stern-Punkt) als userData-Merker
const G2KEY = 'com.ductus.superSmooth';
function nodeDataIn(p, d) { const c = JSON.parse(JSON.stringify(d)); if (c.userData && c.userData[G2KEY]) { p.g2 = true; delete c.userData[G2KEY]; if (!Object.keys(c.userData).length) delete c.userData; } if (Object.keys(c).length) p.nd = c; }
function nodeDataOut(p) { if (!p.nd && !p.g2) return null; const d = p.nd ? JSON.parse(JSON.stringify(p.nd)) : {}; if (p.g2 && p.smooth) d.userData = { ...(d.userData || {}), [G2KEY]: 1 }; return Object.keys(d).length ? d : null; }
// ---- Pfad → Knoten ----
export function pathToShape(P) {
  const pts = P.pts, n = pts.length, nodes = [];
  const kind = (p, curve) => (curve ? (curve === 'q' ? 'q' : 'c') : 'l') + (p.smooth ? 's' : '');
  const qOf = (prev, p) => P.quad && quadOfSeg(prev.a, prev.r, p.l, p.a); /* TrueType-Kurve: ein Off-Curve-Punkt (quadratic.js) */
  const T = (x, y, k, p) => { const d = p && nodeDataOut(p); return d ? T0(x, y, k, d) : T0(x, y, k); };
  if (P.closed) {
    for (let k = 1; k <= n; k++) { const prev = pts[k - 1], p = pts[k % n]; let curve = !same(prev.r, prev.a) || !same(p.l, p.a); const q = curve && qOf(prev, p); if (q) { curve = 'q'; nodes.push(T(r3(q[0]), r3(q[1]), 'o')); } else if (curve) { nodes.push(T(r3(prev.r[0]), r3(prev.r[1]), 'o'), T(r3(p.l[0]), r3(p.l[1]), 'o')); } nodes.push(T(r3(p.a[0]), r3(p.a[1]), kind(p, curve), p)); }
    return withAttr(P, { closed: 1, nodes });
  }
  if (!n) return withAttr(P, { closed: 0, nodes });
  nodes.push(T(r3(pts[0].a[0]), r3(pts[0].a[1]), 'l', pts[0]));
  for (let k = 1; k < n; k++) { const prev = pts[k - 1], p = pts[k]; let curve = !same(prev.r, prev.a) || !same(p.l, p.a); const q = curve && qOf(prev, p); if (q) { curve = 'q'; nodes.push(T(r3(q[0]), r3(q[1]), 'o')); } else if (curve) nodes.push(T(r3(prev.r[0]), r3(prev.r[1]), 'o'), T(r3(p.l[0]), r3(p.l[1]), 'o')); nodes.push(T(r3(p.a[0]), r3(p.a[1]), kind(p, curve), p)); }
  return withAttr(P, { closed: 0, nodes });
}
// Strich-Attribute (Kontur) wie Glyphs 3 vor closed/nodes
const withAttr = (P, sh0) => { const sh = P.locked ? { closed: sh0.closed, locked: 1, nodes: sh0.nodes } : sh0; return P.attr && Object.keys(P.attr).length ? { attr: { ...P.attr }, ...sh } : sh; }; /* locked = Pfad gesperrt (Glyphs: Lock) */
export function compToShape(c) {
  const sh = { ref: c.ref };
  if (c.angle) sh.angle = +c.angle;
  if ((+c.x || 0) || (+c.y || 0)) sh.pos = T(r3(+c.x || 0), r3(+c.y || 0));
  const sx = c.sx != null ? +c.sx : c.scale ? +c.scale[0] : 1, sy = c.sy != null ? +c.sy : c.scale ? +c.scale[1] : 1;
  if (sx !== 1 || sy !== 1) sh.scale = T(sx, sy);
  if (c.slant && (+c.slant[0] || +c.slant[1])) sh.slant = T(+c.slant[0] || 0, +c.slant[1] || 0);
  if (c.piece && Object.keys(c.piece).length) sh.piece = { ...c.piece };
  if (c.alignment != null) sh.alignment = c.alignment;
  if (c.anchor) sh.anchor = c.anchor;
  if (c.locked) sh.locked = 1;
  if (c.attr && Object.keys(c.attr).length) sh.attr = { ...c.attr };
  return sh;
}
export function shapesOf(L) { return mixShapes(L.shOrder, L.paths.map(pathToShape), L.components.map(compToShape)); }
/* Formen-Reihenfolge Pfade/Komponenten gemischt (Glyphs: eine Liste „shapes“); L.shOrder = 'pkp…', fehlt = erst Pfade, dann Komponenten */
export function mixShapes(ord, p, c) { if (!ord) return p.concat(c); const o = []; let i = 0, j = 0; for (const ch of ord) { if (ch === 'p' && i < p.length) o.push(p[i++]); else if (ch === 'k' && j < c.length) o.push(c[j++]); } return o.concat(p.slice(i), c.slice(j)); }
export function orderOf(shapes) { const s = shapes.map((sh) => (sh.nodes ? 'p' : 'k')).join(''); return /k.*p/.test(s) ? s : undefined; }
function shIdx(FL, kind, i) { if (!FL.shOrder) return kind === 'p' ? i : FL.paths.length + i; return mixShapes(FL.shOrder, FL.paths.map((_, x) => 'p' + x), (FL.components || []).map((_, x) => 'k' + x)).indexOf(kind + i); }
export function anchorsOf(L) { return L.anchors.map((a) => { const o = { name: a.name }; if (a.orientation) o.orientation = a.orientation; o.pos = T(r3(a.x), r3(a.y)); const ud = { ...(a.ud || {}) }; if (a.context) ud.GPOS_Context = a.context; else delete ud.GPOS_Context; if (Object.keys(ud).length) o.userData = ud; return o; }); } /* Anchor Context (userData GPOS_Context), Ausrichtung */

// Umrisse, Anker und Breite der Master-Ebenen genau so übernehmen, wie sie in der Datei stehen
// (die Engine überspringt offene Pfade und rechnet Breiten nach; Konturen mit Strich-Attributen bleiben von der Engine)
export function readLayers(d, font) {
  const ids = (d.fontMaster || []).map((m) => m.id); const names = font.masters;
  for (const gd of d.glyphs || []) {
    const g = font.glyph(gd.glyphname); if (!g) continue;
    for (const [k, a, b] of [['lsb', 'metricLeft', 'leftMetricsKey'], ['rsb', 'metricRight', 'rightMetricsKey'], ['width', 'metricWidth', 'widthMetricsKey']]) { const v = gd[a] != null ? gd[a] : gd[b]; if (v != null && v !== '') g.keys[k] = String(v).startsWith('=') ? String(v) : '=' + v; }
    for (const L of gd.layers || []) {
      let FL;
      if (L.associatedMasterId) { FL = associatedLayer(g, L, names[ids.indexOf(L.associatedMasterId)], font); if (!FL) continue; if (FL.meta) FL.meta.ord = gd.layers.indexOf(L); } /* Reihenfolge der Datei (Palette Layers) */
      else { const m = names[ids.indexOf(L.layerId)]; FL = m && g.layers[m]; if (!FL) continue; if (L.attr && L.attr.axisRules) FL.masterAlt = JSON.parse(JSON.stringify([].concat(L.attr.axisRules))); else delete FL.masterAlt; } /* Master-Ebene als Alternate */
      if (+L.visible) FL.visible = true; else delete FL.visible; /* Ebenen-Auge */
      if (L.color != null && L.color !== '') FL.color = Array.isArray(L.color) ? L.color.map(Number) : +L.color; else delete FL.color; /* Ebenenfarbe (Set Layer Color) */
      for (const k of ['vertWidth', 'vertOrigin']) if (L[k] != null && L[k] !== '') FL[k] = +L[k]; else delete FL[k]; /* senkrechte Metrik (View › Vertical) */
      { const lk = {}; for (const [k, a] of [['lsb', 'metricLeft'], ['rsb', 'metricRight'], ['width', 'metricWidth']]) if (L[a] != null && L[a] !== '') lk[k] = String(L[a]).startsWith('=') ? String(L[a]) : '=' + L[a]; if (Object.keys(lk).length) FL.keys = lk; else delete FL.keys; } // Ebenen-Schlüssel (==n)
      const shapes = L.shapes || (L.paths || []);
      if (shapes.some((sh) => sh.attr && Object.keys(sh.attr).length && !onlyStrokeAttr(sh.attr))) continue;
      FL.paths = shapes.filter((sh) => sh.nodes).map(shapeToPath); { const so = L.shapes && orderOf(shapes); if (so) FL.shOrder = so; else delete FL.shOrder; }
      const comps = (L.shapes ? L.shapes.filter((sh) => sh.ref) : (L.components || [])).map(shapeToComp);
      if (comps.length) FL.components = comps.map((c, i) => ({ ...(FL.components[i] && FL.components[i].ref === c.ref ? FL.components[i] : {}), ...c })); else FL.components = [];
      if (L.anchors) FL.anchors = L.anchors.map((a) => { const pos = a.pos || (typeof a.position === 'string' ? a.position.replace(/[{}]/g, '').split(',') : [0, 0]); const o = { name: a.name, x: +pos[0] || 0, y: +pos[1] || 0 }; if (a.orientation) o.orientation = a.orientation; if (a.userData) { const ud = { ...a.userData }; if (ud.GPOS_Context) { o.context = String(ud.GPOS_Context); delete ud.GPOS_Context; } if (Object.keys(ud).length) o.ud = ud; } return o; });
      if (L.width != null && !isNaN(+L.width)) FL.width = +L.width;
      if (L.userData && L.userData[TTPROG]) FL.ttProgram = L.userData[TTPROG]; else delete FL.ttProgram;
      // Stamm-Hints (Add Horizontal/Vertical Hint): Glyphs zählt (Form, Knoten inkl. Off-Curve); Ductus (Pfad, Punkt)
      FL.hints = [];
      delete FL.parts;
      for (const h of L.hints || []) {
        // Bauteile (Corner/Cap/Segment/Brush): Bezug auf Ductus-Punkte umrechnen, damit sie beim Bearbeiten richtig bleiben
        const pk = String(h.type || '').toLowerCase();
        if (['corner', 'cap', 'segment', 'brush'].includes(pk) && h.name) { const o = h.origin != null ? pairOf(h.origin) : null; const t = h.target != null && h.target !== '' && /^\s*[({]?\s*-?\d/.test(String(Array.isArray(h.target) ? h.target.join(',') : h.target)) ? pairOf(h.target) : null;
          const at = o && o.length === 2 ? hintRef(shapes, !!L.shapes, o) : o && o.length === 4 && pk === 'corner' ? ((a, b) => a && b && a.concat(b))(hintRef(shapes, !!L.shapes, o.slice(0, 2)), hintRef(shapes, !!L.shapes, o.slice(2))) : null, to = at && t && t.length === 2 ? hintRef(shapes, !!L.shapes, t) : null;
          if (at || (pk === 'brush' && !o)) { const x = { type: pk, name: String(h.name) }; if (at) x.at = at; if (to) x.to = to; const rest = { ...h }; for (const k of ['type', 'name', 'origin', 'target']) delete rest[k]; if (h.target != null && !to) rest.target = h.target; if (Object.keys(rest).length) x.raw = rest; (FL.parts = FL.parts || []).push(x); continue; } }
        { const x = readTTExtra(h, (v) => { const q = pairOf(v); return q && q.length === 2 ? hintRef(shapes, !!L.shapes, q) : null; }); if (x) { FL.hints.push(x); continue; } } // TTSnap/TTStem/TTShift/TTInterpolate/TTDelta (ttformat.js)
        if (/^(Top|Bottom)Ghost$/.test(h.type) && h.origin && Object.keys(h).every((k) => ['horizontal', 'origin', 'type', 'target'].includes(k))) { const r = hintRef(shapes, !!L.shapes, pairOf(h.origin)); if (r) { FL.hints.push({ h: true, o: r, ghost: h.type === 'TopGhost' ? 'top' : 'bottom' }); continue; } }
        if (h.place != null && h.origin == null && Object.keys(h).every((k) => ['horizontal', 'place', 'type'].includes(k)) && (!h.type || /^(Stem|TopGhost|BottomGhost)$/.test(h.type))) { const pl = pairOf(h.place); if (pl.length === 2 && pl.every(isFinite)) { const gh = /Ghost$/.test(h.type || '') ? (h.type === 'TopGhost' ? 'top' : 'bottom') : null; FL.hints.push(gh ? { h: true, free: [pl[0]], ghost: gh } : { h: !!+h.horizontal, free: [pl[0], pl[1]] }); continue; } } /* freie Hints (place) */
        const plain = Object.keys(h).every((k) => ['horizontal', 'origin', 'target', 'type'].includes(k)) && (!h.type || h.type === 'Stem');
        const o = plain && h.origin && pairOf(h.origin), t = plain && h.target && pairOf(h.target);
        const r1 = o && t && o.length === 2 && t.length === 2 ? hintRef(shapes, !!L.shapes, o) : null, r2 = r1 ? hintRef(shapes, !!L.shapes, t) : null;
        if (r1 && r2) { const x = { h: !!+h.horizontal, o: r1, t: r2 }; if (h.type) x.typed = true; FL.hints.push(x); } else FL.hints.push({ raw: h }); }
      if (!FL.hints.length) delete FL.hints;
      const gl = L.guides || L.guideLines; // Hilfslinien: v3 pos/angle, v2 position "{x, y}"
      if (gl && gl.length) FL.guides = gl.map((g) => { const pos = g.pos || (typeof g.position === 'string' ? g.position.replace(/[{}]/g, '').split(',') : [0, 0]); const o = { x: +pos[0] || 0, y: +pos[1] || 0, angle: +g.angle || 0 }; if (g.name) o.name = g.name; if (g.locked) o.locked = true; if (+g.showMeasurement) o.measure = true; if (+g.lockAngle) o.lockAngle = true; const al = g.alignment || g.orientation; if (al === 'right' || al === 'center') o.align = al; return o; });
    }
  }
  readAssocLayers(d, font);
  readLayerExtras(d, font);
}
// Zugeordnete Ebene der Datei (Brace/Bracket/Smart-Pol/Sicherung) → Ebene im Modell (gleicher Schlüssel wie die Engine)
function associatedLayer(g, L, master, font) {
  if (!master) return null; const nm = String(L.name || ''); const at = L.attr || {};
  if (L.attr && (at.colorPalette !== undefined || +at.color === 1 || +at.svg === 1 || at.sbixSize !== undefined)) return null; /* Farb-/SVG-/iColor-Ebenen: colorfont.js */ if (/^Color\s+(\d+|\*)$/.test(nm)) return null;
  const pole = L.partSelection || (L.userData && L.userData.PartSelection);
  const keys = Object.keys(g.layers).filter((k) => !font.masters.includes(k));
  let key = null;
  if (at.coordinates && at.axisRules) { const cs = [].concat(at.coordinates).map(Number); key = keys.find((k) => { const i = GW.bracketInfo(k); return i && i.master === master && i.brace && cs.every((v, j) => i.brace[j] == null || Math.abs(i.brace[j] - v) < 0.01); }) || null; } /* Wechsel- und Zwischen-Ebene */
  else if (at.coordinates || /\{/.test(nm)) { const cs = at.coordinates ? [].concat(at.coordinates).map(Number) : ((/\{([^}]*)\}/.exec(nm) || [])[1] || '').split(',').map((x) => parseFloat(x)); key = keys.find((k) => { const b = GW.braceLocs(k); return b && cs.every((v, i) => b[i] == null || Math.abs(b[i] - v) < 1e-6); }); if (key) g.layers[key].meta.master = master; }
  else if (pole && Object.keys(pole).length) key = keys.find((k) => { const i = GW.smartPoleInfo(k); return i && i.master === master && Object.keys(pole).every((a) => i.poles[a] === (+pole[a] === 1 ? 'bottom' : 'top')); });
  else if (at.axisRules || /[\[\]]\s*-?\d/.test(nm)) key = keys.find((k) => { const i = GW.bracketInfo(k); if (!i || i.master !== master) return false; if (at.axisRules) { const r = [].concat(at.axisRules)[0] || {}; return (r.min === undefined ? i.min === -Infinity : +r.min === i.min) && (r.max === undefined ? i.max === Infinity : +r.max === i.max); } return true; });
  else { key = '~' + (L.layerId || nm || keys.length); g.layers[key] = { width: +L.width || 0, paths: [], components: [], anchors: [], meta: { kind: 'backup', master, name: nm || 'Backup', id: L.layerId } }; }
  if (!key) return null; const FL = g.layers[key];
  if (FL.meta && FL.meta.kind !== 'backup') { FL.meta.id = L.layerId; FL.meta.name = nm; }
  return FL;
}
const pairOf = (v) => (Array.isArray(v) ? v.map(Number) : String(v).replace(/[{}()]/g, '').split(',').map(Number));
// Glyphs-Hint-Bezug (Form/Pfad, Knotenindex mit Off-Curves) → Ductus [Pfad, Punkt]
export function hintRef(shapes, v3, o) {
  const paths = shapes.filter((sh) => sh.nodes); if (v3 && !(shapes[o[0]] && shapes[o[0]].nodes) && o[0] >= paths.length && shapes.slice(paths.length).every((sh) => !sh.nodes)) return [o[0], o[1]]; /* TT-Hint an einer Komponente (ttinstruct ttPaths) */
  const ci = v3 ? paths.indexOf(shapes[o[0]]) : o[0]; const sh = paths[ci]; if (!sh) return null;
  const nodes = nodeList(sh); if (!nodes[o[1]] || nodes[o[1]].t[0] === 'o') return null; const k = nodes.slice(0, o[1]).filter((n) => n.t[0] !== 'o').length;
  const n = nodes.filter((x) => x.t[0] !== 'o').length; const closed = !(sh.closed === 0 || sh.closed === false || sh.closed === '0');
  return [ci, closed ? (k + 1) % n : k];
}
// Ductus [Pfad, Punkt] → Glyphs (Form, Knotenindex) passend zu pathToShape
export function hintOut(FL, r) {
  if (r[0] >= FL.paths.length && (FL.components || []).length) return [shIdx(FL, 'k', r[0] - FL.paths.length), r[1]]; /* Punkt einer Komponente: Formnummer dahinter (shapesOf: erst Pfade, dann Komponenten) */
  const P = FL.paths[r[0]]; if (!P || !P.pts[r[1]]) return null; const n = P.pts.length; const k = P.closed ? (r[1] - 1 + n) % n : r[1];
  const nodes = pathToShape(P).nodes; let c = -1; for (let j = 0; j < nodes.length; j++) { const t = (nodes[j].items || nodes[j])[2]; if (String(t)[0] !== 'o' && ++c === k) return [shIdx(FL, 'p', r[0]), j]; } return null;
}
export function shapeToComp(sh) {
  const c = { ref: sh.ref || sh.name, x: 0, y: 0 };
  if (sh.pos) { c.x = +sh.pos[0] || 0; c.y = +sh.pos[1] || 0; }
  if (sh.scale) { c.sx = +sh.scale[0]; c.sy = +sh.scale[1]; }
  if (sh.angle) c.angle = +sh.angle;
  if (sh.slant && (+sh.slant[0] || +sh.slant[1])) c.slant = [+sh.slant[0] || 0, +sh.slant[1] || 0];
  if (sh.transform) { const t = String(sh.transform).replace(/[{}]/g, '').split(',').map(Number); if (t.length === 6) { c.x = t[4]; c.y = t[5]; const sx = Math.hypot(t[0], t[1]), sy = Math.hypot(t[2], t[3]); if (Math.abs(sx - 1) > 1e-6 || Math.abs(sy - 1) > 1e-6) { c.sx = sx * (t[0] * t[3] - t[1] * t[2] < 0 ? -1 : 1); c.sy = sy; } const ang = Math.atan2(t[1], t[0]) * 180 / Math.PI; if (Math.abs(ang) > 1e-6) c.angle = Math.round(ang * 1000) / 1000; } }
  if (sh.piece) c.piece = { ...sh.piece };
  if (sh.alignment != null) c.alignment = sh.alignment;
  if (sh.anchor) c.anchor = String(sh.anchor);
  if (+sh.locked) c.locked = true;
  if (sh.attr && typeof sh.attr === 'object' && Object.keys(sh.attr).length) c.attr = { ...sh.attr };
  return c;
}
// Hintergründe aus der Datei holen (die Engine liest sie nicht)
export function readBackgrounds(d, font) {
  const ids = (d.fontMaster || []).map((m) => m.id); const names = font.masters;
  for (const gd of d.glyphs || []) {
    const g = font.glyph(gd.glyphname); if (!g) continue;
    for (const L of gd.layers || []) {
      if (L.associatedMasterId || !L.background) continue; const mi = ids.indexOf(L.layerId); const m = names[mi]; if (!m || !g.layers[m]) continue;
      const bg = L.background; const shapes = bg.shapes || (bg.paths || []).concat(bg.components || []);
      const paths = shapes.filter((s) => s.nodes).map(shapeToPath);
      const comps = shapes.filter((s) => s.ref || s.name).map((s) => ({ ref: s.ref || s.name, x: s.pos ? +s.pos[0] : 0, y: s.pos ? +s.pos[1] : 0 }));
      if (paths.length || comps.length) g.layers[m].background = { paths, components: comps, anchors: [] };
    }
  }
}
// Dokument erzeugen: Schrift-Ebene von der Engine, Glyphen-Ebenen direkt

// ---- Overshoots (alignment zones) per master ----
export const ZONE_KEYS = [['ascender', 'ascender'], ['capHeight', 'cap height'], ['xHeight', 'x-height'], ['baseline', 'baseline'], ['descender', 'descender']];
export function zonesOf(project, master) {
  const m = (project.masters || []).find((x) => x.name === master) || {}; const ov = +project.overshoot || 0;
  const def = { ascender: ov, capHeight: ov, xHeight: ov, baseline: -ov, descender: -ov };
  return Object.assign(def, m.zones || {});
}
export function readZones(d, font) {
  const ms = d.fontMaster || []; const P = font.project;
  ms.forEach((fm, i) => { const m = P.masters[i]; if (!m) return; const z = {};
    if (d.metrics && fm.metricValues) { d.metrics.forEach((mt, k) => { if (mt.filter || mt.name) return; const e = ZONE_KEYS.find((x) => x[1] === (mt.type || '')); if (!e) return; const mv = fm.metricValues[k] || {}; z[e[0]] = +mv.over || 0; }); }
    else if (fm.alignmentZones) { const pos = { ascender: +fm.ascender, capHeight: +fm.capHeight, xHeight: +fm.xHeight, baseline: 0, descender: +fm.descender };
      for (const az of fm.alignmentZones) { const [a, b] = String(az).replace(/[{}"]/g, '').split(',').map(Number); for (const k in pos) if (pos[k] === a && z[k] == null) z[k] = b; }
      for (const k in pos) if (z[k] == null) z[k] = 0; }
    if (Object.keys(z).length) { m.zones = z; if (z.xHeight) m.overshoot = Math.abs(z.xHeight); }
    /* eigene Metriken mit Overshoot (z. B. small cap height) = zusätzliche PS-Zonen */
    if (d.metrics && fm.metricValues) { const ex = []; d.metrics.forEach((mt, k) => { if (mt.filter || ZONE_KEYS.some((x) => x[1] === (mt.type || '') && !mt.name)) return; const mv = fm.metricValues[k] || {}; if (+mv.over) ex.push({ name: mt.name || mt.type || '', pos: +mv.pos || 0, size: +mv.over }); }); if (ex.length) m.extraZones = ex; else delete m.extraZones; }
  });
}
// Dimensions palette (stem widths per master), stored like Glyphs: userData › GSDimensionPlugin.Dimensions › masterId › {HV, HH, …}
export const DIM_KEYS = ['HV', 'HH', 'OV', 'OH', 'nV', 'nd', 'oV', 'oH', 'tH', 'arAlef', 'arBar']; /* arAlef/arBar: arabische Felder (Glyphs-Dateien) */
export function readDims(d, font) {
  (d.fontMaster || []).forEach((fm, i) => { const m = font.project.masters[i]; if (m && fm.iconName) m.iconName = String(fm.iconName); if (m && fm.name != null && String(fm.name) !== m.name) m.label = String(fm.name); }); /* Master-Symbol (Font Info › Masters) */
  const all = (d.userData || {})['GSDimensionPlugin.Dimensions']; if (!all) return;
  (d.fontMaster || []).forEach((fm, i) => { const m = font.project.masters[i]; const v = all[fm.id]; if (!m || !v) return; m.dims = {}; for (const k of DIM_KEYS) if (v[k] != null && v[k] !== '') m.dims[k] = +v[k]; });
}
function writeDims(d, font) {
  (d.fontMaster || []).forEach((fm, i) => { const m = font.project.masters[i]; if (!m) return; if (m.label) fm.name = m.label; if (m.iconName && m.iconName !== 'Regular') fm.iconName = m.iconName; else delete fm.iconName; });
  const all = {}; (d.fontMaster || []).forEach((fm, i) => { const m = font.project.masters[i]; if (m && m.dims && Object.keys(m.dims).length) all[fm.id] = Object.fromEntries(Object.entries(m.dims).map(([k, v]) => [k, String(v)])); });
  if (Object.keys(all).length) { d.userData = d.userData || {}; d.userData['GSDimensionPlugin.Dimensions'] = all; }
}
function writeZones(d, font) {
  if (!d.metrics || !d.fontMaster) return;
  d.fontMaster.forEach((fm, i) => { const m = font.project.masters[i]; if (!m || !m.zones) return; fm.metricValues = fm.metricValues || [];
    d.metrics.forEach((mt, k) => { if (mt.filter || mt.name) return; const e = ZONE_KEYS.find((x) => x[1] === (mt.type || '')); if (!e || m.zones[e[0]] == null) return; const mv = fm.metricValues[k] || (fm.metricValues[k] = {}); if (+m.zones[e[0]]) mv.over = +m.zones[e[0]]; else delete mv.over; });
    for (let k = 0; k < fm.metricValues.length; k++) if (!fm.metricValues[k]) fm.metricValues[k] = {};
  });
}
export function buildGlyphsText(font) {
  const { project, raws } = font.toEngine({ save: true });
  const d = GW.parsePlist(GW.buildGlyphsFile(project, raws).text);
  const ids = (d.fontMaster || []).map((m) => m.id); const names = font.masters;
  const byName = new Map((d.glyphs || []).map((gd) => [gd.glyphname, gd]));
  // Sonder-Ebenen: die Engine vergibt Ebenen-Kennungen „GW-LAYER-<Nr>-<Glyphe>“ nach der Reihenfolge der Schlüssel
  const spKeys = [...new Set(raws.flatMap((r) => Object.keys(r.layers || {}).filter((k) => GW.isSpecialLayer(k))))];
  const spKeyOf = {}; for (const r of raws) for (const k of Object.keys(r.layers || {})) { const ki = spKeys.indexOf(k); if (ki >= 0) spKeyOf['GW-LAYER-' + String(ki + 1).padStart(4, '0') + '-' + r.name] = k; }
  const out = [];
  for (const g of font.glyphs) {
    let gd = byName.get(g.name); const ordOf = new Map();
    if (!gd) { // Glyphe fehlt im Engine-Dokument: selbst anlegen
      gd = { glyphname: g.name, layers: ids.map((id) => ({ layerId: id, width: 600 })) };
      if (g.unicode != null) gd.unicode = g.unicode;
      if (g.export === false) gd.export = 0; else if (g.export === true) gd.export = 1;
      if (g.leftGroup) gd.kernLeft = g.leftGroup; if (g.rightGroup) gd.kernRight = g.rightGroup;
    }
    out.push(gd);
    for (const L of gd.layers || []) {
      let FL;
      if (L.associatedMasterId) { const k = spKeyOf[L.layerId]; FL = k && g.layers[k]; if (!FL) continue; if (FL.meta && FL.meta.ord != null) ordOf.set(L, FL.meta.ord); if (FL.meta && FL.meta.id) L.layerId = FL.meta.id; if (FL.meta && FL.meta.name && (+d['.formatVersion'] >= 3 || FL.meta.kind === 'smart')) L.name = FL.meta.name; }
      else { const m = names[ids.indexOf(L.layerId)]; FL = m && g.layers[m]; if (!FL) continue;
        if (FL.masterAlt) L.attr = { ...(L.attr || {}), axisRules: FL.masterAlt.map((r) => ({ ...r })) }; else if (L.attr && L.attr.axisRules) { const at = { ...L.attr }; delete at.axisRules; if (Object.keys(at).length) L.attr = at; else delete L.attr; } } /* Master-Ebene als Alternate */
      L.width = r3(FL.width); if (FL.visible) L.visible = 1; else delete L.visible;
      if (FL.color != null) L.color = Array.isArray(FL.color) ? T(...FL.color) : FL.color; else delete L.color;
      for (const k of ['vertWidth', 'vertOrigin']) if (FL[k] != null) L[k] = FL[k]; else delete L[k];
      const sh = shapesOf(FL); if (sh.length) L.shapes = sh; else delete L.shapes;
      if (FL.anchors.length) L.anchors = anchorsOf(FL); else delete L.anchors;
      delete L.guides; delete L.guideLines;
      { const v3 = +d['.formatVersion'] >= 3; const pt = (q) => (v3 ? T(...q) : '{' + q.join(', ') + '}'); const hs = [];
        for (const P of FL.parts || []) { const x = { ...(P.raw || {}), name: P.name, type: P.type[0].toUpperCase() + P.type.slice(1) }; const o = P.at && (P.at.length === 4 ? ((a, b) => a && b && a.concat(b))(hintOut(FL, P.at.slice(0, 2)), hintOut(FL, P.at.slice(2))) : hintOut(FL, P.at)); if (P.at && !o) continue; if (o) x.origin = pt(o); if (P.to) { const t = hintOut(FL, P.to); if (t) x.target = pt(t); } hs.push(x); }
        for (const h of FL.hints || []) { if (h.raw) { hs.push(h.raw); continue; } if (h.tt) { const x = writeTTExtra(h, (r) => { const q = hintOut(FL, r); return q && pt(q); }, v3); if (x) hs.push(x); continue; } if (h.free) { const x = {}; if (h.h || h.ghost) x.horizontal = 1; x.place = h.ghost ? [+h.free[0] || 0, h.ghost === 'top' ? -20 : 21] : [+h.free[0] || 0, +h.free[1] || 0]; x.type = h.ghost ? (h.ghost === 'top' ? 'TopGhost' : 'BottomGhost') : 'Stem'; hs.push(x); continue; } /* freie Werte (place) */ if (h.ghost) { const o = hintOut(FL, h.o); if (o) hs.push({ horizontal: 1, origin: pt(o), type: h.ghost === 'top' ? 'TopGhost' : 'BottomGhost' }); continue; } const o = hintOut(FL, h.o), t = hintOut(FL, h.t); if (!o || !t) continue; const x = {}; if (h.h) x.horizontal = 1; x.origin = pt(o); x.target = pt(t); if (h.typed !== false) x.type = 'Stem'; hs.push(x); }
        if (hs.length) L.hints = hs; else delete L.hints; }
      if (FL.guides && FL.guides.length) { const v3 = +d['.formatVersion'] >= 3; const gk = v3 ? 'guides' : 'guideLines'; L[gk] = FL.guides.map((g) => { const o = {}; if (g.align) o.alignment = g.align; if (g.angle) o.angle = +g.angle; if (v3 && g.lockAngle) o.lockAngle = 1; if (g.locked) o.locked = 1; if (g.name) o.name = g.name; if (v3) o.pos = T(r3(g.x), r3(g.y)); else o.position = '{' + r3(g.x) + ', ' + r3(g.y) + '}'; if (g.measure) o.showMeasurement = 1; return o; }); }
      if (FL.background && (FL.background.paths.length || FL.background.components.length)) L.background = { shapes: shapesOf({ paths: FL.background.paths, components: FL.background.components }) }; else delete L.background;
      delete L.metricLeft; delete L.metricRight; delete L.metricWidth;
      if (FL.keys) for (const [k, a] of [['lsb', 'metricLeft'], ['rsb', 'metricRight'], ['width', 'metricWidth']]) { const v = FL.keys[k]; if (v) L[a] = /^=[A-Za-z_][\w.\-]*$/.test(v) ? v.slice(1) : v; }
      { const ud = { ...(L.userData || {}) }; if (FL.ttProgram) ud[TTPROG] = FL.ttProgram; else delete ud[TTPROG]; if (Object.keys(ud).length) L.userData = ud; else delete L.userData; } /* TrueType-Anweisungen aus einer importierten TTF */
    }
    // Sicherungs-Ebenen (Layers-Palette „+“) schreibt die Engine nicht: hier anhängen, gleich aufgebaut wie Master-Ebenen
    for (const k in g.layers) { const FL = g.layers[k]; if (!FL.meta || FL.meta.kind !== 'backup') continue; const mi = names.indexOf(FL.meta.master); if (mi < 0) continue;
      const L = { associatedMasterId: ids[mi], layerId: FL.meta.id || ('FF-' + Math.random().toString(36).slice(2, 10).toUpperCase()), name: FL.meta.name || 'Backup', width: r3(FL.width) }; FL.meta.id = L.layerId;
      const sh = shapesOf(FL); if (sh.length) L.shapes = sh; if (FL.anchors.length) L.anchors = anchorsOf(FL); gd.layers = (gd.layers || []).concat([L]); if (FL.meta.ord != null) ordOf.set(L, FL.meta.ord); }
    if (ordOf.size > 1) { const pos = [], ls = []; gd.layers.forEach((L, i) => { if (ordOf.has(L)) { pos.push(i); ls.push(L); } }); ls.sort((a, b) => ordOf.get(a) - ordOf.get(b)); pos.forEach((i, j) => { gd.layers[i] = ls[j]; }); } /* eigene Ebenen-Reihenfolge */
    // Metrik-Schlüssel wie in Glyphs auf Glyphen-Ebene
    for (const [k, gk] of [['lsb', 'metricLeft'], ['rsb', 'metricRight'], ['width', 'metricWidth']]) { const v = g.keys[k]; if (v) gd[gk] = /^=[A-Za-z_][\w.\-]*$/.test(v) ? v.slice(1) : v; else delete gd[gk]; }
  }
  writeAssocLayers(d, font, out);
  d.glyphs = out; writeLayerExtras(d, font);
  writeZones(d, font); writeDims(d, font); writeTTZones(d, font);
  /* Tab-Texte wie Glyphs als DisplayStrings (nach .formatVersion); „Write DisplayStrings“ = 0 lässt sie weg */
  if (font.displayStrings && font.displayStrings.length) { const o = {}; let put = false; for (const k in d) { o[k] = d[k]; if (k === '.formatVersion' || (!put && k === '.appVersion' && !('.formatVersion' in d))) { o.DisplayStrings = font.displayStrings; put = true; } } if (!put) o.DisplayStrings = font.displayStrings; return GW.stringifyPlist(+font.project.fileFormat === 4 ? exportV4(o) : +font.project.fileFormat === 2 ? exportV2(o) : o); }
  if (+font.project.fileFormat === 4) return GW.stringifyPlist(exportV4(d)); /* File Format Version „Version 4“ */
  if (+font.project.fileFormat === 2) return GW.stringifyPlist(exportV2(d)); /* „Version 2“: ältere Dateien bleiben in ihrem Format */
  return GW.stringifyPlist(d);
}
