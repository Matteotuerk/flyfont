// Variable Fonts (TrueType mit gvar/fvar/STAT) aus mehreren Mastern entlang einer Achse
import { preprocessFea, applyConditions } from './feapre.js';
import { buildFont, readTables, writeTables, specialLayersOf } from './fontbuilder.js';
import { normalizeName } from './names.js';
import { VariationModel, locsOf, virtualMasters } from './varmodel.js';
import { buildCFF2 } from './cff2.js';
import { glyphComps, compositeBytes, compositeStats } from './ttcomposite.js';
import { iupKeep, packPoints } from './iupopt.js';

class W {
  constructor() { this.a = []; }
  u8(v) { this.a.push(v & 255); }
  u16(v) { this.a.push((v >> 8) & 255, v & 255); }
  i16(v) { this.u16(v < 0 ? v + 65536 : v); }
  u32(v) { this.a.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); }
  fixed(v) { this.u32(Math.round(v * 65536) >>> 0); }
  f2dot14(v) { this.i16(Math.round(v * 16384)); }
  tag(t) { for (let i = 0; i < 4; i++) this.a.push(t.charCodeAt(i)); }
  raw(b) { for (let i = 0; i < b.length; i++) this.a.push(b[i]); }
  get length() { return this.a.length; }
  bytes() { return Uint8Array.from(this.a); }
}

// opentype.js-Pfad -> Konturen aus Segmenten [{type:'L'|'C', pts}]
function pathToSegs(path) {
  const contours = []; let cur = null, start = null, last = null;
  for (const c of path.commands) {
    if (c.type === 'M') { cur = { start: [c.x, c.y], segs: [] }; contours.push(cur); last = [c.x, c.y]; }
    else if (c.type === 'L') { cur.segs.push({ t: 'L', p: [[c.x, c.y]] }); last = [c.x, c.y]; }
    else if (c.type === 'C') { cur.segs.push({ t: 'C', p: [[c.x1, c.y1], [c.x2, c.y2], [c.x, c.y]] }); last = [c.x, c.y]; }
    else if (c.type === 'Q') { cur.segs.push({ t: 'Q', p: [[c.x1, c.y1], [c.x, c.y]] }); last = [c.x, c.y]; }
  }
  // Schließende Linie zum Start ist implizit; letzte Strecke, die genau am Start endet, entfernen
  for (const k of contours) {
    const l = k.segs[k.segs.length - 1];
    if (l && l.t === 'L' && l.p[0][0] === k.start[0] && l.p[0][1] === k.start[1]) k.segs.pop();
  }
  return contours;
}
function signature(cs) { return cs.map((c) => c.segs.map((s) => s.t).join('')).join('|'); }

// Kubische Kurve in n quadratische Stücke (gleiche Struktur in allen Mastern)
function cubicToQuads(p0, c1, c2, p3, n) {
  const pt = (t) => { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p3[1]]; };
  const d = (t) => { const u = 1 - t; return [3 * u * u * (c1[0] - p0[0]) + 6 * u * t * (c2[0] - c1[0]) + 3 * t * t * (p3[0] - c2[0]), 3 * u * u * (c1[1] - p0[1]) + 6 * u * t * (c2[1] - c1[1]) + 3 * t * t * (p3[1] - c2[1])]; };
  const out = [];
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, a = pt(t0), b = pt(t1), da = d(t0), db = d(t1);
    // Kontrollpunkt: Schnitt der Tangenten, sonst Mittelwert-Näherung
    const h = (t1 - t0);
    const ctrl = [(a[0] + da[0] * h / 2 + b[0] - db[0] * h / 2) / 2, (a[1] + da[1] * h / 2 + b[1] - db[1] * h / 2) / 2];
    out.push([ctrl, b]);
  }
  return out;
}
function cubicError(p0, c1, c2, p3, n) {
  // Abweichung in der Mitte jedes Stücks grob schätzen
  const q = cubicToQuads(p0, c1, c2, p3, n); let err = 0; let prev = p0;
  const pt = (t) => { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p3[1]]; };
  for (let i = 0; i < n; i++) {
    // bei 1/4 und 3/4 jedes Stücks vergleichen (in der Mitte stimmen Quadrat- und kubische Kurve hier immer überein)
    const [c, b] = q[i]; for (const s of [0.25, 0.75]) { const u = 1 - s; const m = [u * u * prev[0] + 2 * u * s * c[0] + s * s * b[0], u * u * prev[1] + 2 * u * s * c[1] + s * s * b[1]];
      const r = pt((i + s) / n); err = Math.max(err, Math.hypot(m[0] - r[0], m[1] - r[1])); } prev = b;
  }
  return err;
}

// Glyphs-Parameter „TrueType Curve Error“: höchste Abweichung (Einheiten) beim Umwandeln in Quadratkurven
let CURVE_ERR = 0.5;
export function setCurveError(v) { const x = +v; CURVE_ERR = x > 0 ? x : 0.5; }
// Konturen (alle Master) -> TrueType-Punktlisten mit gleicher Struktur
function toTTPoints(mastersContours) {
  const base = mastersContours[0];
  const result = mastersContours.map(() => []);
  base.forEach((c, ci) => {
    const pts = mastersContours.map(() => []);
    mastersContours.forEach((mc, mi) => pts[mi].push({ x: mc[ci].start[0], y: mc[ci].start[1], on: true }));
    let prev = mastersContours.map((mc) => mc[ci].start);
    c.segs.forEach((s, si) => {
      if (s.t === 'L') mastersContours.forEach((mc, mi) => { const p = mc[ci].segs[si].p[0]; pts[mi].push({ x: p[0], y: p[1], on: true }); prev[mi] = p; });
      else if (s.t === 'Q') mastersContours.forEach((mc, mi) => { const [cc, p] = mc[ci].segs[si].p; pts[mi].push({ x: cc[0], y: cc[1], on: false }, { x: p[0], y: p[1], on: true }); prev[mi] = p; });
      else {
        let n = 1;
        mastersContours.forEach((mc, mi) => { const [c1, c2, p3] = mc[ci].segs[si].p; while (n < 24 && cubicError(prev[mi], c1, c2, p3, n) > CURVE_ERR) n++; });
        mastersContours.forEach((mc, mi) => { const [c1, c2, p3] = mc[ci].segs[si].p; for (const [cc, b] of cubicToQuads(prev[mi], c1, c2, p3, n)) pts[mi].push({ x: cc[0], y: cc[1], on: false }, { x: b[0], y: b[1], on: true }); prev[mi] = p3; });
      }
    });
    // letzter Punkt = Startpunkt? dann entfernen (geschlossen)
    pts.forEach((p, mi) => { const a = p[0], z = p[p.length - 1]; if (p.length > 1 && z.on && Math.round(a.x) === Math.round(z.x) && Math.round(a.y) === Math.round(z.y)) p.pop(); result[mi].push(p); });
  });
  // TrueType: Außenkonturen im Uhrzeigersinn -> umdrehen (CFF hat gegen den Uhrzeigersinn)
  return result.map((cs) => cs.map((p) => { const first = p[0]; const rest = p.slice(1).reverse(); return [first, ...rest].map((q) => ({ x: Math.round(q.x), y: Math.round(q.y), on: q.on })); }));
}

function glyfEntry(contours) {
  if (!contours.length) return { bytes: new Uint8Array(0), bbox: null, nPts: 0 };
  const all = contours.flat();
  const xs = all.map((p) => p.x), ys = all.map((p) => p.y);
  const bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const w = new W();
  w.i16(contours.length); bbox.forEach((v) => w.i16(v));
  let end = -1; for (const c of contours) { end += c.length; w.u16(end); }
  w.u16(0); // keine Instruktionen
  for (const p of all) w.u8(p.on ? 1 : 0);
  let px = 0; for (const p of all) { w.i16(p.x - px); px = p.x; }
  let py = 0; for (const p of all) { w.i16(p.y - py); py = p.y; }
  while (w.length % 4) w.u8(0);
  return { bytes: w.bytes(), bbox, nPts: all.length };
}

function packDeltas(ds) {
  const w = new W();
  for (let i = 0; i < ds.length; ) {
    const n = Math.min(64, ds.length - i);
    const run = ds.slice(i, i + n);
    if (run.every((d) => d === 0)) { w.u8(0x80 | (n - 1)); }
    else if (run.every((d) => d >= -128 && d <= 127)) { w.u8(n - 1); run.forEach((d) => w.u8(d < 0 ? d + 256 : d)); }
    else { w.u8(0x40 | (n - 1)); run.forEach((d) => w.i16(d)); }
    i += n;
  }
  return w.bytes();
}

// ---- name-Tabelle erweitern ----
// STAT-Achsenwerte wie Glyphs: je Achse und Wert ein Name aus den Instanznamen (das Wort, das alle Instanzen mit diesem
// Wert gemeinsam haben); Instanz-Parameter „Style Name as STAT entry“ (Achsen-Tag) nimmt den ganzen Stilnamen,
// „Elidable STAT Axis Value Name“ (Achsen-Tag) macht den Eintrag weglassbar. Standard-Wert namens Regular/Normal ist weglassbar.
export function statAxisValues(insts, iLocs, tags, defL, multi) {
  const out = []; const T = tags.map((t) => t.trim());
  const words = (n) => String(n || '').split(/\s+/).filter(Boolean);
  for (let a = 0; a < T.length; a++) {
    const byVal = new Map(); insts.forEach((it, k) => { const v = iLocs[k][a]; if (!byVal.has(v)) byVal.set(v, []); byVal.get(v).push(it); });
    if (!multi) { insts.forEach((it, k) => out.push({ axis: 0, value: iLocs[k][0], name: it.name, elidable: (iLocs[k][0] === defL[0] && /regular|normal/i.test(it.name)) || (it.statElidable && it.statElidable.trim() === T[0]) })); continue; }
    for (const [v, its] of byVal) {
      const forced = its.find((it) => it.statEntry && it.statEntry.trim() === T[a]); let name = forced ? forced.name : null;
      if (!name) { const common = words(its[0].name).filter((w) => its.every((it) => words(it.name).includes(w))); const others = insts.filter((it) => !its.includes(it)); const own = common.filter((w) => !others.every((it) => words(it.name).includes(w))); name = own.join(' ') || (v === defL[a] ? 'Regular' : null); }
      if (!name) continue;
      const el = (v === defL[a] && /^(regular|normal)$/i.test(name)) || its.some((it) => it.statElidable && it.statElidable.trim() === T[a]);
      out.push({ axis: a, value: v, name, elidable: el });
    }
  }
  return out;
}
// feste Namens-ID setzen (ersetzt vorhandene Einträge dieser ID)
function setNameId(nameTable, nid, str) {
  const dv = new DataView(nameTable.buffer, nameTable.byteOffset, nameTable.byteLength); const count = dv.getUint16(2), strOff = dv.getUint16(4); const recs = [];
  for (let i = 0; i < count; i++) { const o = 6 + i * 12; const r = { pid: dv.getUint16(o), eid: dv.getUint16(o + 2), lid: dv.getUint16(o + 4), nid: dv.getUint16(o + 6), len: dv.getUint16(o + 8), off: dv.getUint16(o + 10) }; if (r.nid === nid) continue; r.data = nameTable.slice(strOff + r.off, strOff + r.off + r.len); recs.push(r); }
  const u = new W(); for (const ch of str) u.u16(ch.charCodeAt(0)); recs.push({ pid: 3, eid: 1, lid: 0x409, nid, data: u.bytes() });
  if (recs.some((r) => r.pid === 1)) { const m = new W(); for (const ch of str) m.u8(ch.charCodeAt(0) < 128 ? ch.charCodeAt(0) : 63); recs.push({ pid: 1, eid: 0, lid: 0, nid, data: m.bytes() }); }
  recs.sort((a, b) => a.pid - b.pid || a.eid - b.eid || a.lid - b.lid || a.nid - b.nid);
  const w = new W(); w.u16(0); w.u16(recs.length); w.u16(6 + recs.length * 12);
  let off = 0; for (const r of recs) { w.u16(r.pid); w.u16(r.eid); w.u16(r.lid); w.u16(r.nid); w.u16(r.data.length); w.u16(off); off += r.data.length; }
  for (const r of recs) w.raw(r.data); return w.bytes();
}
function addNames(nameTable, strings) {
  const dv = new DataView(nameTable.buffer, nameTable.byteOffset, nameTable.byteLength);
  const count = dv.getUint16(2), strOff = dv.getUint16(4);
  const recs = [];
  for (let i = 0; i < count; i++) {
    const o = 6 + i * 12;
    const r = { pid: dv.getUint16(o), eid: dv.getUint16(o + 2), lid: dv.getUint16(o + 4), nid: dv.getUint16(o + 6), len: dv.getUint16(o + 8), off: dv.getUint16(o + 10) };
    r.data = nameTable.slice(strOff + r.off, strOff + r.off + r.len); recs.push(r);
  }
  let nextId = Math.max(255, ...recs.map((r) => r.nid)) + 1;
  const ids = {};
  for (const s of strings) {
    if (ids[s] !== undefined) continue;
    const id = nextId++; ids[s] = id;
    const u = new W(); for (const ch of s) { const c = ch.charCodeAt(0); u.u16(c); }
    recs.push({ pid: 3, eid: 1, lid: 0x409, nid: id, data: u.bytes() });
    const m = new W(); for (const ch of s) m.u8(ch.charCodeAt(0) < 128 ? ch.charCodeAt(0) : 63);
    recs.push({ pid: 1, eid: 0, lid: 0, nid: id, data: m.bytes() });
  }
  recs.sort((a, b) => a.pid - b.pid || a.eid - b.eid || a.lid - b.lid || a.nid - b.nid);
  const w = new W(); w.u16(0); w.u16(recs.length); w.u16(6 + recs.length * 12);
  let off = 0; for (const r of recs) { w.u16(r.pid); w.u16(r.eid); w.u16(r.lid); w.u16(r.nid); w.u16(r.data.length); w.u16(off); off += r.data.length; }
  for (const r of recs) w.raw(r.data);
  return { table: w.bytes(), ids };
}

// ItemVariationStore aus Zeilen [{reg: [[start,peak,end] je Achse], d}] (eine Zeile je Wert)
function itemVarStore(rows, nA) {
  const regKeys = new Map(), regions = [];
  const regIdx = (reg) => { const k = JSON.stringify(reg); if (!regKeys.has(k)) { regKeys.set(k, regions.length); regions.push(reg); } return regKeys.get(k); };
  const groups = new Map(); const mapping = [];
  rows.forEach((hv, gi) => {
    const items = (hv || []).map((x) => ({ r: regIdx(x.reg), d: x.d })).sort((a, b) => a.r - b.r);
    const key = items.map((x) => x.r).join(',');
    if (!groups.has(key)) groups.set(key, { regs: items.map((x) => x.r), rows: [] });
    const g = groups.get(key); mapping[gi] = [key, g.rows.length]; g.rows.push(items.map((x) => x.d));
  });
  const gl = [...groups.values()];
  const outerOf = new Map([...groups.keys()].map((k, i) => [k, i]));
  const rl = new W(); rl.u16(nA); rl.u16(regions.length);
  for (const reg of regions) for (let a = 0; a < nA; a++) { rl.f2dot14(reg[a][0]); rl.f2dot14(reg[a][1]); rl.f2dot14(reg[a][2]); }
  const vds = gl.map((g) => { const w = new W(); const big = g.rows.some((r) => r.some((d) => d < -128 || d > 127)); const nWord = big ? g.regs.length : 0; w.u16(g.rows.length); w.u16(nWord); w.u16(g.regs.length); g.regs.forEach((r) => w.u16(r)); for (const r of g.rows) for (const d of r) { if (big) w.i16(d); else w.u8(d & 255); } return w.bytes(); });
  const store = new W(); const storeHead = 2 + 4 + 2 + 4 * vds.length;
  store.u16(1); store.u32(storeHead); store.u16(vds.length);
  const rlBytes = rl.bytes(); let o = storeHead + rlBytes.length; for (const v of vds) { store.u32(o); o += v.length; }
  store.raw(rlBytes); vds.forEach((v) => store.raw(v));
  return { bytes: store.bytes(), map: mapping.map(([k, inner]) => [outerOf.get(k), inner]) };
}
// HVAR: Breiten-Variationen (wie fontmake), damit Programme die Breiten ohne gvar-Auswertung kennen
function buildHVAR(rows, nA) {
  const st = itemVarStore(rows, nA);
  const map = new W(); map.u8(0); map.u8((3 << 4) | 15); map.u16(st.map.length); for (const [outer, inner] of st.map) map.u32(outer * 65536 + inner);
  const h = new W(); h.u16(1); h.u16(0); h.u32(20); h.u32(20 + st.bytes.length); h.u32(0); h.u32(0);
  h.raw(st.bytes); h.raw(map.bytes());
  return h.bytes();
}
// MVAR: Zeilenmaße, die sich zwischen den Mastern ändern (Tags wie fontTools)
const MVAR_TAGS = { hasc: 'typoAsc', hdsc: 'typoDesc', hlgp: 'typoGap', hcla: 'winAsc', hcld: 'winDesc', xhgt: 'xh', cpht: 'cap', undo: 'ulPos', unds: 'ulThick' };
function buildMVAR(vms, model, nA, supToReg) {
  const recs = [];
  for (const tag of Object.keys(MVAR_TAGS).sort()) {
    const vals = vms.map((v) => (v ? Math.round(+v[MVAR_TAGS[tag]]) : NaN));
    if (vals.some((v) => isNaN(v)) || vals.every((v) => v === vals[0])) continue;
    const ds = model.deltas(vals);
    const row = []; for (let i = 1; i < ds.length; i++) { const d = Math.round(ds[i]); if (d) row.push({ reg: supToReg(model.supports[i]), d }); }
    if (row.length) recs.push({ tag, row });
  }
  if (!recs.length) return null;
  const st = itemVarStore(recs.map((r) => r.row), nA);
  const w = new W(); const head = 12 + 8 * recs.length;
  w.u16(1); w.u16(0); w.u16(0); w.u16(8); w.u16(recs.length); w.u16(head);
  recs.forEach((r, i) => { w.tag(r.tag); w.u16(st.map[i][0]); w.u16(st.map[i][1]); });
  w.raw(st.bytes);
  return w.bytes();
}

export function buildVariableFont(project, rawGlyphs, opts = {}) {
  const masters = (project.masters || []).slice();
  // „Variable Font Origin“ (Glyphs): Standard-Master des variablen Fonts
  if (project.variableOrigin) { const oi = masters.findIndex((m) => m.name === project.variableOrigin); if (oi > 0) masters.unshift(masters.splice(oi, 1)[0]); }
  if (masters.length < 2) throw new Error('Für einen variablen Font brauchst du mindestens zwei Master.');
  const def = masters[0];
  const warnings = [];
  // Achsen (eine oder mehrere) und normalisierte Orte der Master
  const multi = (project.axes || []).length > 1;
  const axesP = multi ? project.axes : [{ tag: project.axisTag || (project.axes && project.axes[0] && project.axes[0].tag) || 'wght', name: project.axisName || (project.axes && project.axes[0] && project.axes[0].name) || 'Weight', hidden: project.axes && project.axes[0] && project.axes[0].hidden }];
  const nA = axesP.length;
  const pad = (l) => { l = (l || []).slice(0, nA).map(Number); while (l.length < nA) l.push(defL ? defL[l.length] : 0); return l; };
  let defL = null; defL = pad(multi ? locsOf(def) : [+def.loc]);
  const mLocs = masters.map((m) => pad(multi ? locsOf(m) : [+m.loc]));
  // Achsenbereich: Master und Brace-Ebenen (wie in Glyphs dürfen Brace-Ebenen außerhalb der Master liegen)
  const allLocs = mLocs.concat(rawGlyphs.flatMap((r) => { const sp = specialLayersOf(r); return sp.braces.concat(sp.braceAlts || []).map((b) => pad(b.locs || [b.loc])); }), virtualMasters(project).map((v) => pad(multi ? v.locs : [v.locs[0]])));
  const mins = defL.map((_, a) => Math.min(...allLocs.map((l) => l[a]))), maxs = defL.map((_, a) => Math.max(...allLocs.map((l) => l[a])));
  const nrmA = (a, v) => (v === Infinity ? 1 : v === -Infinity ? -1 : (() => { v = Math.max(mins[a], Math.min(maxs[a], v)); const d = defL[a]; return v === d ? 0 : v < d ? (v - d) / ((d - mins[a]) || 1) : (v - d) / ((maxs[a] - d) || 1); })());
  const nrmL = (l) => { const o = {}; l.forEach((v, a) => { const n = nrmA(a, v); if (n) o[a] = Math.round(n * 16384) / 16384; }); return o; };
  const lkey = (l) => l.join(',');
  const amaps = defL.map((_, a) => { const m = project.axisMappings && project.axisMappings[multi ? a : 0]; if (!m || !m.length) return null; const rev = new Map(); m.slice().sort((x, y) => x[0] - y[0]).forEach(([u, d]) => rev.set(d, u)); return [...rev.entries()].map(([d, u]) => [u, d]).sort((x, y) => x[1] - y[1]); });
  const fullOf = (a) => (project.axisMappings && project.axisMappings[multi ? a : 0]) || null;
  const uLo = (a) => { const f = fullOf(a); const c = f ? f.filter((p) => p[1] === mins[a]).map((p) => p[0]) : []; return c.length ? Math.min(...c) : toUser(a, mins[a]); };
  const uHi = (a) => { const f = fullOf(a); const c = f ? f.filter((p) => p[1] === maxs[a]).map((p) => p[0]) : []; return c.length ? Math.max(...c) : toUser(a, maxs[a]); };
  const toUser = (a, d) => { const m = amaps[a]; if (!m) return d; if (d <= m[0][1]) return m[0][0] + (d - m[0][1]); if (d >= m[m.length - 1][1]) return m[m.length - 1][0] + (d - m[m.length - 1][1]); for (let i = 0; i < m.length - 1; i++) if (d >= m[i][1] && d <= m[i + 1][1]) { const t = (d - m[i][1]) / ((m[i + 1][1] - m[i][1]) || 1); return m[i][0] + t * (m[i + 1][0] - m[i][0]); } return d; };
  // Bracket-Ebenen wie in Glyphs 3: Alternativglyphe „name.BRACKET.varAltNN“ + GSUB-FeatureVariations (rvrn)
  const gsIn = project.glyphSettings || {}; const gsOut = { ...gsIn };
  const altRaws = [], fvByRange = new Map();
  for (const r of rawGlyphs) {
    const sp = specialLayersOf(r); if (!sp.brackets.length) continue;
    const byRange = new Map(); for (const b of sp.brackets) { const k = b.rules ? JSON.stringify(b.rules) : b.min + '|' + b.max; if (!byRange.has(k)) byRange.set(k, []); byRange.get(k).push(b); }
    let k = 0;
    for (const [key, list] of byRange) {
      k++; const alt = normalizeName(r.name) + '.BRACKET.varAlt' + String(k).padStart(2, '0');
      const layers = {}; for (const m of masters) { const b = list.find((x) => x.master === m.name); layers[m.name] = b ? r.layers[b.name] : r.layers[m.name]; }
      for (const ba of sp.braceAlts || []) { const kk = ba.rules ? JSON.stringify(ba.rules) : ba.min + '|' + ba.max; if (kk === key) layers['{' + ba.locs.join(', ') + '}'] = r.layers[ba.name]; } /* Zwischen-Ebenen der Wechsel-Form */
      altRaws.push({ name: alt, artboardWidth: r.artboardWidth, layers });
      const st = { ...(gsIn[r.name] || gsIn[normalizeName(r.name)] || {}) }; delete st.unicode; st.export = true;
      if (st.masterMetrics) { const mm = {}; for (const m of masters) { const b = list.find((x) => x.master === m.name); mm[m.name] = (b && st.masterMetrics[b.name]) || st.masterMetrics[m.name]; if (!mm[m.name]) delete mm[m.name]; } st.masterMetrics = mm; }
      gsOut[alt] = st;
      if (!fvByRange.has(key)) fvByRange.set(key, { b: list[0], subs: [], alts: new Map() });
      fvByRange.get(key).subs.push([normalizeName(r.name), alt]);
      fvByRange.get(key).alts.set(normalizeName(r.name), alt);
    }
  }
  // Komponenten-Glyphen (z. B. Akzentbuchstaben), deren Bestandteile eine Bracket-Ebene haben, schalten mit um
  for (let pass = 0; pass < 4; pass++) {
    let added = false;
    for (const [, rg] of fvByRange) for (const key in gsIn) {
      const st = gsIn[key]; if (!st || !st.components || typeof st.components !== 'object') continue;
      const n = normalizeName(key); if (rg.alts.has(n)) continue;
      const refs = new Set(Object.values(st.components).flat().map((c) => c && c.ref).filter(Boolean));
      if (![...refs].some((x) => rg.alts.has(x))) continue;
      let alt = n + '.BRACKET.varAlt01'; for (let k = 2; gsOut[alt]; k++) alt = n + '.BRACKET.varAlt' + String(k).padStart(2, '0');
      const comps = {}; for (const m in st.components) comps[m] = st.components[m].map((c) => (rg.alts.has(c.ref) ? { ...c, ref: rg.alts.get(c.ref) } : c));
      const st2 = { ...st, components: comps, export: true }; delete st2.unicode; gsOut[alt] = st2;
      rg.alts.set(n, alt); rg.subs.push([n, alt]); added = true;
    }
    if (!added) break;
  }
  const rawAll = altRaws.length ? rawGlyphs.concat(altRaws) : rawGlyphs;
  /* Kerning einzelner Glyphen gilt auch für ihre Bracket-Alternativen (Glyphs: Alternativen erben Kerning und Gruppen) */
  const altsOf = new Map(); for (const [, rg] of fvByRange) for (const [b, a] of rg.alts) { if (!altsOf.has(b)) altsOf.set(b, []); altsOf.get(b).push(a); }
  let kern2 = project.kerning || []; if (altsOf.size && kern2.length) { const ex = []; const nm = (x) => { const t = String(x).trim(); return t[0] === '@' ? null : normalizeName(t); };
    for (const k of kern2) { const L = [k.left].concat(altsOf.get(nm(k.left)) || []), R = [k.right].concat(altsOf.get(nm(k.right)) || []); for (const l of L) for (const r of R) if (l !== k.left || r !== k.right) ex.push({ ...k, left: l, right: r }); }
    if (ex.length) kern2 = kern2.concat(ex); }
  const p2 = { ...project, glyphSettings: gsOut, colorFont: false, addExtremes: false, kerning: kern2, customParams: (project.customParams || []).filter((c) => !(c && (c.name === 'Filter' || c.name === 'PreFilter'))) }; /* Handbuch: Filter/PreFilter nur für statische Instanzen */
  const tagIdx = (t) => axesP.findIndex((a) => (a.tag || 'wght').trim() === String(t).trim());
  const fvTag = (() => { const c = (project.customParams || []).find((x) => x && x.name === 'Feature for Feature Variations' && !x.disabled); const t = c && String(c.value || '').trim(); return t && /^[A-Za-z0-9 ]{1,4}$/.test(t) ? t.padEnd(4, ' ').slice(0, 4).trim() : 'rvrn'; })();
  const featureVariations = [...fvByRange.values()].map((r) => ({
    conds: r.b.rules && multi ? r.b.rules.map((x) => ({ axis: tagIdx(x.tag), min: nrmA(Math.max(0, tagIdx(x.tag)), x.min), max: nrmA(Math.max(0, tagIdx(x.tag)), x.max) })).filter((c) => c.axis >= 0) : [{ axis: 0, min: nrmA(0, r.b.min), max: nrmA(0, r.b.max) }],
    subs: r.subs, tag: fvTag,
  }));
  /* Grenzen einschließlich wie beim statischen Export: Rasterer runden die Achsenwerte (F2Dot14 + avar), daher 2/16384 Spielraum nach außen */
  for (const fv of featureVariations) for (const c of fv.conds) { const e = 2 / 16384; if (c.min > -1) c.min = Math.max(-1, c.min - e); if (c.max < 1) c.max = Math.min(1, c.max + e); }
  // „condition …;“ im Feature-Code (in #ifdef VARIABLE) → weitere FeatureVariations
  for (const bl of applyConditions(preprocessFea(project.features || '', { variable: true }), { variable: true }).blocks) {
    const conds = bl.conds.map((c) => { const ai = tagIdx(c.tag); return ai < 0 ? null : { axis: ai, min: nrmA(ai, c.min), max: nrmA(ai, c.max) }; }); if (conds.some((c) => !c)) continue;
    featureVariations.push({ conds, subs: bl.subs.map(([a, b]) => [normalizeName(a), normalizeName(b)]) });
  }
  // Standard-Master zuerst bauen (legt Pfadrichtungen fest), dann die anderen mit gleichen Richtungen
  const instOf = (m, i) => ({ name: m.name, loc: m.loc, locs: multi ? mLocs[i] : undefined });
  const first0 = buildFont({ ...p2, ignoreBrackets: true }, rawAll, { instance: instOf(def, 0) });
  const others = masters.slice(1).map((m, k) => buildFont({ ...p2, ignoreBrackets: true }, rawAll, { instance: instOf(m, k + 1), dirFlags: first0.dirFlags }));
  // Variationsmodell der Master (Regionen wie fontTools/Glyphs)
  const mN = mLocs.map(nrmL);
  { const seen = new Set(); mN.forEach((l, i) => { const k = JSON.stringify(l); if (seen.has(k)) throw new Error('Master ' + masters[i].name + ' liegt an derselben Stelle wie ein anderer Master.'); seen.add(k); }); }
  const mModel = new VariationModel(mN);
  const supToRegion = (sup) => defL.map((_, a) => (sup[a] ? { start: sup[a][0], peak: sup[a][1], end: sup[a][2] } : { start: 0, peak: 0, end: 0 }));
  const gposVar = { regions: mModel.supports.slice(1).map(supToRegion), masters: others.map((b) => ({ kern: b.kernByGid || {}, anchors: b.anchorPos || {}, fea: b.feaVarVals || [] })), deltasOf: (v, vs) => mModel.deltas([v, ...vs]).slice(1) };
  if (!multi) gposVar.regions = gposVar.regions.map((r) => r[0]);
  const first = buildFont({ ...p2, ignoreBrackets: true }, rawAll, { instance: instOf(def, 0), ttf: true, variable: true, featureVariations, dirFlags: first0.dirFlags, gposVar });
  const builds = [first, ...others];
  if (first.gposVarRows) warnings.push('Kerning und Akzent-Anker variieren mit der Achse (' + first.gposVarRows + ' Variationswerte).');
  // Brace-Ebenen: zusätzliche Stützstellen nur für die Glyphen, die sie haben
  const masterKeys = new Set(mLocs.map(lkey));
  const braceFull = (b) => pad(b.locs || [b.loc]);
  const braceMap = new Map();
  for (const r of rawGlyphs) for (const b of specialLayersOf(r).braces) { const l = braceFull(b); if (!masterKeys.has(lkey(l))) braceMap.set(lkey(l), l); }
  const braceOf = {}; for (const r of rawGlyphs) for (const b of specialLayersOf(r).braces) (braceOf[normalizeName(r.name)] = braceOf[normalizeName(r.name)] || new Set()).add(lkey(braceFull(b)));
  // Komponenten-Glyphen erben die Brace-Stützstellen ihrer Bestandteile
  for (let pass = 0; pass < 4; pass++) for (const g of first.glyphs || []) for (const c of g.components || []) { const ref = typeof c === 'string' ? c : c && c.ref; if (ref && braceOf[ref]) { const set = (braceOf[g.name] = braceOf[g.name] || new Set()); braceOf[ref].forEach((l) => set.add(l)); } }
  if (featureVariations.length) warnings.push('Bracket-Ebenen: ' + altRaws.length + ' Alternativglyphe(n) mit Umschaltung über „' + fvTag + '“ (FeatureVariations).');
  const braceBuilds = [...braceMap.values()].map((l) => ({ key: lkey(l), locs: l, b: buildFont({ ...p2, ignoreBrackets: true }, rawAll, { instance: { name: '{' + l.join(', ') + '}', loc: l[0], locs: multi ? l : undefined }, dirFlags: first.dirFlags }) }));
  const names = first.names;
  builds.forEach((b, i) => { if (b.names.join() !== names.join()) throw new Error('Master ' + masters[i].name + ' hat andere Glyphen als ' + def.name + '. Alle Master brauchen dieselben Glyphen.'); });
  warnings.push(...first.warnings);

  // glyf + gvar (TrueType) oder CFF2 (PostScript)
  const glyfParts = [], gvarParts = []; let maxPts = 0, maxCont = 0;
  const bbAll = [Infinity, Infinity, -Infinity, -Infinity];
  const advs = [], lsbs = [], hvarRows = [];
  const modelCache = new Map();
  const modelFor = (locs) => { const k = JSON.stringify(locs); if (!modelCache.has(k)) modelCache.set(k, new VariationModel(locs)); return modelCache.get(k); };
  const vadd = (a, b, f) => a.map((x, i) => x + b[i] * f);
  let flavor, tables;
  let nComp = 0, compPlan = new Map();
  if (opts.cff2) {
    // CFF2: kubische Umrisse aller Quellen, Deltas über das Variationsmodell
    const firstC = buildFont({ ...p2, ignoreBrackets: true }, rawAll, { instance: instOf(def, 0), featureVariations, dirFlags: first0.dirFlags, gposVar });
    const outl = [firstC, ...others];
    const cffGlyphs = [];
    names.forEach((name, gi) => {
      const segsPerMaster = outl.map((b) => pathToSegs(b.otGlyphs[gi].path).filter((c) => c.segs.length));
      const advPerMaster = builds.map((b) => b.otGlyphs[gi].advanceWidth);
      const compatible = segsPerMaster.every((x) => signature(x) === signature(segsPerMaster[0])) && segsPerMaster[0].every((c) => c.segs.every((sg) => sg.t !== 'Q'));
      if (!compatible) warnings.push('„' + name + '“ ist zwischen den Mastern nicht kompatibel und variiert nicht.');
      const use = compatible ? segsPerMaster : segsPerMaster.map(() => segsPerMaster[0]);
      const myBraces = braceBuilds.filter((x) => braceOf[name] && braceOf[name].has(x.key));
      let bs = [];
      if (compatible && myBraces.length) { bs = myBraces.map((x) => ({ locs: x.locs, segs: pathToSegs(x.b.otGlyphs[gi].path).filter((c) => c.segs.length), adv: x.b.otGlyphs[gi].advanceWidth })); if (!bs.every((x) => signature(x.segs) === signature(segsPerMaster[0]))) { warnings.push('„' + name + '“: Brace-Ebene nicht kompatibel, im variablen Font ignoriert.'); bs = []; } }
      const srcs = mLocs.map((l, mi) => ({ n: mN[mi], segs: use[mi], adv: advPerMaster[mi] })).concat(bs.map((x) => ({ n: nrmL(x.locs), segs: x.segs, adv: x.adv })));
      const uniq = []; const seenK = new Set(); for (const s0 of srcs) { const k = JSON.stringify(s0.n); if (!seenK.has(k)) { seenK.add(k); uniq.push(s0); } }
      const model = modelFor(uniq.map((x) => x.n));
      cffGlyphs.push({ masters: uniq.map((x) => x.segs), model: uniq.length > 1 ? model : null });
      // Breiten-Variation (HVAR ist bei CFF2 Pflicht)
      const dsA = model.deltas(uniq.map((x) => [x.adv]), vadd); const hv = [];
      for (let i = 1; i < dsA.length; i++) { const ad = Math.round(dsA[i][0]); if (ad) { const sup = model.supports[i]; hv.push({ reg: defL.map((_, a) => (sup[a] ? sup[a] : [0, 0, 0])), d: ad }); } }
      hvarRows[gi] = hv;
      // Begrenzung (Standard-Master) für head/hmtx
      const pts = use[0].flatMap((c) => [c.start, ...c.segs.flatMap((sg) => sg.p)]);
      let bb = null; if (pts.length) { bb = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of pts) { bb[0] = Math.min(bb[0], q[0]); bb[1] = Math.min(bb[1], q[1]); bb[2] = Math.max(bb[2], q[0]); bb[3] = Math.max(bb[3], q[1]); } bb = bb.map(Math.round); bbAll[0] = Math.min(bbAll[0], bb[0]); bbAll[1] = Math.min(bbAll[1], bb[1]); bbAll[2] = Math.max(bbAll[2], bb[2]); bbAll[3] = Math.max(bbAll[3], bb[3]); }
      advs.push(advPerMaster[0]); lsbs.push(bb ? bb[0] : 0);
    });
    const cff = buildCFF2({ glyphs: cffGlyphs, nA, upm: +project.unitsPerEm || 1000 });
    if (cff.maxStack > 513) warnings.push('CFF2: Stapel zu tief (' + cff.maxStack + '), zu viele Master/Regionen.');
    ({ flavor, tables } = readTables(firstC.otf));
    delete tables['CFF ']; delete tables.VORG;
    { const tt = readTables(first.ttf).tables; if (tt.post) tables.post = tt.post; } // Glyphennamen (post 2), CFF2 hat keine Namen
    tables.CFF2 = cff.bytes;
    // maxp 0.5 (wie bei CFF)
    { const mpw = new W(); mpw.u32(0x00005000); mpw.u16(names.length); tables.maxp = mpw.bytes(); }
    tables.HVAR = buildHVAR(hvarRows, nA);
    { const mv = buildMVAR(builds.map((b) => b.vmetrics), mModel, nA, (sup) => defL.map((_, a) => (sup[a] ? sup[a] : [0, 0, 0]))); if (mv) tables.MVAR = mv; }
    warnings.push('CFF2: ' + cff.regions + ' Variationsregion(en), ' + cff.vsData + ' Region-Gruppe(n). PostScript-Hints sind im CFF2 nicht enthalten.');
  } else {
  /* zusammengesetzte Glyphen (ttcomposite.js): Versätze der Komponenten variieren über gvar (je Komponente ein Punkt) */
  compPlan = new Map((first.ttComposites || []).map((p) => [p.gid, p]));
  const compsOf = (b, p) => { const g = (b.glyphs || []).find((x) => x.name === p.name); if (!g || !g.compPos || g.compPos.length !== p.comps.length) return null; const cs = glyphComps(g, b.metrics || {}, (n) => (n === undefined ? -1 : p.comps.find((c) => c.ref === n) ? p.comps.find((c) => c.ref === n).gid : -1));
    return cs.every((c, i) => c.ref === p.comps[i].ref && JSON.stringify(c.m && c.m.map((v) => Math.round(v * 1e4))) === JSON.stringify(p.comps[i].m && p.comps[i].m.map((v) => Math.round(v * 1e4)))) ? cs : null; };
  /* Optimize Variable Deltas / Variable Font Optimize Deltas (Standard an): per IUP ableitbare Deltas weglassen, je Tupel eigene Punktnummern */
  const optDeltas = (() => { const c = (project.customParams || []).find((x) => x && !x.disabled && (x.name === 'Optimize Variable Deltas' || x.name === 'Variable Font Optimize Deltas')); return !c || !(c.value === false || c.value === 0 || c.value === '0' || c.value === 'false'); })();
  let deltasSaved = 0;
  const gvarTuples = (ds, model, opt) => { const tuples = [];
    for (let i = 1; i < ds.length; i++) {
      const d = ds[i].map((x) => Math.round(x)); if (d.every((x) => x === 0)) continue;
      const half = d.length / 2; const dx = d.slice(0, half), dy = d.slice(half);
      const sup = model.supports[i];
      const peak = defL.map((_, a) => (sup[a] ? sup[a][1] : 0));
      const start = defL.map((_, a) => (sup[a] ? sup[a][0] : 0)), end = defL.map((_, a) => (sup[a] ? sup[a][2] : 0));
      const intermediate = peak.some((p, a) => start[a] !== Math.min(0, p) || end[a] !== Math.max(0, p));
      const full = new W(); full.raw(packDeltas(dx)); full.raw(packDeltas(dy)); let own = null;
      if (opt && optDeltas) { const n = opt.pts.length; const keep = iupKeep(dx, dy, opt.pts, opt.ends); for (let k = n; k < half; k++) if (dx[k] || dy[k]) keep.push(k); /* Phantompunkte nur, wenn sie sich bewegen */
        if (keep.length < half) { const o = new W(); o.raw(packPoints(keep)); o.raw(packDeltas(keep.map((k) => dx[k]))); o.raw(packDeltas(keep.map((k) => dy[k]))); if (o.length < full.length + 1) { own = o.bytes(); deltasSaved += half - keep.length; } } }
      tuples.push({ peak, start, end, intermediate, full: full.bytes(), own });
    }
    if (!tuples.length) return new Uint8Array(0);
    const shared = !tuples.some((t) => t.own); for (const t of tuples) t.data = t.own || (shared ? t.full : Uint8Array.from([0, ...t.full])); /* ohne eigene Liste: 0 = alle Punkte */
    const w = new W(); w.u16((shared ? 0x8000 : 0) | tuples.length);
    const headerLen = 4 + tuples.reduce((s0, t) => s0 + 4 + 2 * nA + (t.intermediate ? 4 * nA : 0), 0); w.u16(headerLen);
    for (const t of tuples) { w.u16(t.data.length); w.u16((shared ? 0 : 0x2000) | 0x8000 | (t.intermediate ? 0x4000 : 0)); t.peak.forEach((v) => w.f2dot14(v)); if (t.intermediate) { t.start.forEach((v) => w.f2dot14(v)); t.end.forEach((v) => w.f2dot14(v)); } }
    if (shared) w.u8(0); for (const t of tuples) w.raw(t.data); while (w.length % 2) w.u8(0); return w.bytes(); };
  names.forEach((name, gi) => {
    const segsPerMaster = builds.map((b) => pathToSegs(b.otGlyphs[gi].path));
    const advPerMaster = builds.map((b) => b.otGlyphs[gi].advanceWidth);
    const cp = compPlan.get(gi);
    if (cp && segsPerMaster[0].length) { const per = builds.map((b) => compsOf(b, cp)); const myB = braceBuilds.filter((x) => braceOf[name] && braceOf[name].has(x.key)); const perB = myB.map((x) => compsOf(x.b, cp));
      if (per.every(Boolean) && perB.every(Boolean)) {
        const g0 = glyfEntry(toTTPoints([segsPerMaster[0]])[0]); const bbox = g0.bbox || [0, 0, 0, 0];
        glyfParts.push(compositeBytes(cp, bbox)); nComp++;
        maxPts = Math.max(maxPts, g0.nPts); if (g0.bbox) { bbAll[0] = Math.min(bbAll[0], bbox[0]); bbAll[1] = Math.min(bbAll[1], bbox[1]); bbAll[2] = Math.max(bbAll[2], bbox[2]); bbAll[3] = Math.max(bbAll[3], bbox[3]); }
        advs.push(advPerMaster[0]); lsbs.push(bbox[0]);
        const srcs = mLocs.map((l, mi) => ({ n: mN[mi], cs: per[mi], adv: advPerMaster[mi] })).concat(myB.map((x, k) => ({ n: nrmL(x.locs), cs: perB[k], adv: x.b.otGlyphs[gi].advanceWidth })));
        const uniq = []; const seenK = new Set(); for (const s0 of srcs) { const k = JSON.stringify(s0.n); if (!seenK.has(k)) { seenK.add(k); uniq.push(s0); } }
        const vec = (src) => src.cs.map((c) => c.dx).concat([0, src.adv, 0, 0], src.cs.map((c) => c.dy), [0, 0, 0, 0]);
        const model = modelFor(uniq.map((x) => x.n)); const ds = model.deltas(uniq.map(vec), vadd);
        const advIdx = cp.comps.length + 1; const hv = []; for (let i = 1; i < ds.length; i++) { const ad = Math.round(ds[i][advIdx]); if (ad) { const sup = model.supports[i]; hv.push({ reg: defL.map((_, a) => (sup[a] ? sup[a] : [0, 0, 0])), d: ad }); } }
        hvarRows[gi] = hv; gvarParts.push(gvarTuples(ds, model)); return; } }
    let compatible = segsPerMaster.every((s) => signature(s) === signature(segsPerMaster[0]));
    if (!compatible) warnings.push('„' + name + '“ ist zwischen den Mastern nicht kompatibel und variiert nicht.');
    const use = compatible ? segsPerMaster : segsPerMaster.map(() => segsPerMaster[0]);
    const myBraces = braceBuilds.filter((x) => braceOf[name] && braceOf[name].has(x.key));
    let bs = [];
    if (compatible && myBraces.length) {
      bs = myBraces.map((x) => ({ locs: x.locs, segs: pathToSegs(x.b.otGlyphs[gi].path), adv: x.b.otGlyphs[gi].advanceWidth }));
      if (!bs.every((x) => signature(x.segs) === signature(segsPerMaster[0]))) { warnings.push('„' + name + '“: Brace-Ebene nicht kompatibel, im variablen Font ignoriert.'); bs = []; }
    }
    const tt = toTTPoints(use.concat(bs.map((x) => x.segs)));
    const g = glyfEntry(tt[0]);
    glyfParts.push(g.bytes);
    maxPts = Math.max(maxPts, g.nPts); maxCont = Math.max(maxCont, tt[0].length);
    if (g.bbox) { bbAll[0] = Math.min(bbAll[0], g.bbox[0]); bbAll[1] = Math.min(bbAll[1], g.bbox[1]); bbAll[2] = Math.max(bbAll[2], g.bbox[2]); bbAll[3] = Math.max(bbAll[3], g.bbox[3]); }
    advs.push(advPerMaster[0]); lsbs.push(g.bbox ? g.bbox[0] : 0);
    // Variationsdaten (Master + Brace-Ebenen dieser Glyphe) über das Variationsmodell
    const srcs = mLocs.map((l, mi) => ({ n: mN[mi], tt: tt[mi], adv: advPerMaster[mi] })).concat(bs.map((x, k) => ({ n: nrmL(x.locs), tt: tt[use.length + k], adv: x.adv })));
    const uniq = []; const seenK = new Set(); for (const s0 of srcs) { const k = JSON.stringify(s0.n); if (!seenK.has(k)) { seenK.add(k); uniq.push(s0); } }
    const vec = (src) => { const ps = src.tt.flat(); return ps.map((p) => p.x).concat([0, src.adv, 0, 0], ps.map((p) => p.y), [0, 0, 0, 0]); };
    const model = modelFor(uniq.map((x) => x.n));
    const ds = model.deltas(uniq.map(vec), vadd);
    const advIdx = tt[0].flat().length + 1; const hv = [];
    for (let i = 1; i < ds.length; i++) { const ad = Math.round(ds[i][advIdx]); if (ad) { const sup = model.supports[i]; hv.push({ reg: defL.map((_, a) => (sup[a] ? sup[a] : [0, 0, 0])), d: ad }); } }
    hvarRows[gi] = hv;
    { const ends = []; let c0 = 0; for (const k of tt[0]) { c0 += k.length; ends.push(c0 - 1); }
      gvarParts.push(gvarTuples(ds, model, { pts: tt[0].flat(), ends })); }
  });

  const glyf = new W(), loca = new W(); let off = 0;
  for (const g of glyfParts) { loca.u32(off); glyf.raw(g); off += g.length; }
  loca.u32(off);

  const gv = new W();
  const nG = names.length, gvDataOff = 20 + (nG + 1) * 4;
  gv.u16(1); gv.u16(0); gv.u16(nA); gv.u16(0); gv.u32(20); gv.u16(nG); gv.u16(1); gv.u32(gvDataOff);
  let goff = 0; for (const p of gvarParts) { gv.u32(goff); goff += p.length; } gv.u32(goff);
  for (const p of gvarParts) gv.raw(p);

  // Basis: TTF des Standard-Masters (cmap, name, OS/2, post, GSUB, GPOS …)
  ({ flavor, tables } = readTables(first.ttf));
  delete tables.glyf; delete tables.loca;
  tables.glyf = glyf.bytes(); tables.loca = loca.bytes(); tables.gvar = gv.bytes();
  tables.HVAR = buildHVAR(hvarRows, nA);
  { const mv = buildMVAR(builds.map((b) => b.vmetrics), mModel, nA, (sup) => defL.map((_, a) => (sup[a] ? sup[a] : [0, 0, 0]))); if (mv) tables.MVAR = mv; }
  }
  const nG = names.length;
  // head
  const head = tables.head.slice(); const hd = new DataView(head.buffer);
  hd.setInt16(36, bbAll[0]); hd.setInt16(38, bbAll[1]); hd.setInt16(40, bbAll[2]); hd.setInt16(42, bbAll[3]); hd.setInt16(50, 1);
  tables.head = head;
  // maxp
  const mp = tables.maxp.slice(); const md = new DataView(mp.buffer);
  if (md.getUint32(0) === 0x00010000) { md.setUint16(4, nG); md.setUint16(6, maxPts); md.setUint16(8, maxCont); const cs = nComp ? compositeStats(glyfParts, new Map([...compPlan].filter(([gi]) => { const d = glyfParts[gi]; return d && d.length >= 2 && new DataView(d.buffer, d.byteOffset, 2).getInt16(0) < 0; }))) : { mP: 0, mC: 0, mE: 0, mD: 0 }; md.setUint16(10, cs.mP); md.setUint16(12, cs.mC); if (mp.length >= 32) { md.setUint16(28, cs.mE); md.setUint16(30, cs.mD); } }
  tables.maxp = mp;
  // hmtx neu
  const hm = new W(); advs.forEach((a, i) => { hm.u16(a); hm.i16(lsbs[i]); }); tables.hmtx = hm.bytes();
  const hh = tables.hhea.slice(); new DataView(hh.buffer).setUint16(34, nG); tables.hhea = hh;
  // fvar / STAT / name
  const tags = axesP.map((a, i) => String((i === 0 && !multi && project.axisTag) || a.tag || 'wght').slice(0, 4).padEnd(4, ' '));
  const axNames = axesP.map((a, i) => (i === 0 && project.axisName) || a.name || tags[i].trim());
  const insts = (project.instances && project.instances.length ? project.instances : masters.map((m, i) => ({ name: m.name, loc: m.loc, locs: multi ? mLocs[i] : undefined })));
  const iLocs = insts.map((it) => pad(multi && it.locs ? it.locs : [+it.loc]));
  const { table: nameT, ids } = addNames(tables.name, [...axNames, ...insts.map((i) => i.name)]);
  tables.name = nameT;
  /* name-ID 25: Variations PostScript Name Prefix (Glyphs: Eigenschaft variationsPostScriptNamePrefix, auch als Parameter) */
  { const pr = (project.props || []).find((x) => x && x.key === 'variationsPostScriptNamePrefix'); const cp = (project.customParams || []).find((x) => x && !x.disabled && (x.name === 'variationsPostScriptNamePrefix' || x.name === 'Variations PostScript Name Prefix'));
    const v = String((cp && cp.value) || (pr && (pr.value || (pr.values && pr.values[0] && pr.values[0].value))) || '').replace(/[^\x21-\x7e]|[\[\](){}<>/%]/g, '').slice(0, 63); if (v) tables.name = setNameId(tables.name, 25, v); }
  const fv = new W();
  fv.u16(1); fv.u16(0); fv.u16(16); fv.u16(2); fv.u16(nA); fv.u16(20); fv.u16(insts.length); fv.u16(4 + 4 * nA);
  tags.forEach((t, a) => { fv.tag(t); fv.fixed(uLo(a)); fv.fixed(toUser(a, defL[a])); fv.fixed(uHi(a)); fv.u16(axesP[a] && +axesP[a].hidden ? 1 : 0); fv.u16(ids[axNames[a]]); }); /* Flag 1 = HIDDEN_AXIS (Achse in Font Info als versteckt markiert) */
  insts.forEach((it, k) => { fv.u16(ids[it.name]); fv.u16(0); iLocs[k].forEach((v, a) => fv.fixed(toUser(a, Math.max(mins[a], Math.min(maxs[a], v))))); });
  tables.fvar = fv.bytes();
  // avar: Nutzer-Werte (Schieberegler) → Design-Werte der Master
  if (amaps.some(Boolean)) {
    const av = new W(); av.u16(1); av.u16(0); av.u16(0); av.u16(nA);
    for (let a = 0; a < nA; a++) {
      const uMin = uLo(a), uDef = toUser(a, defL[a]), uMax = uHi(a);
      const nU = (u) => (u === uDef ? 0 : u < uDef ? (u - uDef) / ((uDef - uMin) || 1) : (u - uDef) / ((uMax - uDef) || 1));
      const pts = new Map([[-1, -1], [0, 0], [1, 1]]);
      const fullMap = project.axisMappings && project.axisMappings[multi ? a : 0]; if (amaps[a] && fullMap) for (const [u, d] of fullMap) { if (d < mins[a] || d > maxs[a]) continue; pts.set(Math.round(nU(u) * 16384) / 16384, Math.round(nrmA(a, d) * 16384) / 16384); }
      for (const k of [-1, 0, 1]) pts.set(k, k);
      const arr = []; for (const e of [...pts.entries()].sort((x, y) => x[0] - y[0])) { if (arr.length && e[1] < arr[arr.length - 1][1]) continue; arr.push(e); }
      av.u16(arr.length); for (const [f, t] of arr) { av.f2dot14(f); av.f2dot14(t); }
    }
    tables.avar = av.bytes();
  }
  // STAT: Achsen; bei einer Achse zusätzlich Achsenwerte mit den Instanznamen
  const st = new W();
  const axisValues = statAxisValues(insts, iLocs, tags, defL, multi);
  /* Italic Style Linking (Glyphs-Parameter): aufrechte Schrift verweist im STAT auf die Kursive (ital 0 → 1, Format 3) */
  const sAx = tags.map((t, a) => ({ tag: t, name: axNames[a] }));
  { const isl = (project.customParams || []).find((c) => c && c.name === 'Italic Style Linking' && !c.disabled);
    if (isl && isl.value !== undefined && isl.value !== false && +isl.value !== 0 && isl.value !== '0') { let ia = tags.findIndex((t) => t.trim() === 'ital');
      if (ia < 0) { ia = sAx.length; sAx.push({ tag: 'ital', name: 'Italic' }); }
      const keep = axisValues.filter((v) => !(v.axis === ia && toUser(ia, v.value) === 0)); /* vorhandener Eintrag ital = 0 wird durch die Verknüpfung ersetzt */
      axisValues.length = 0; axisValues.push(...keep, { axis: ia, user: 0, name: 'Regular', elidable: true, linked: 1 }); } }
  { const extra = axisValues.map((v) => v.name).concat(sAx.map((x) => x.name)).filter((n, i, a) => ids[n] === undefined && a.indexOf(n) === i); if (extra.length) { const r = addNames(tables.name, extra); tables.name = r.table; Object.assign(ids, r.ids); } }
  const nS = sAx.length;
  st.u16(1); st.u16(1); st.u16(8); st.u16(nS); st.u32(20); st.u16(axisValues.length); st.u32(axisValues.length ? 20 + 8 * nS : 0); st.u16(2);
  sAx.forEach((x, a) => { st.tag(x.tag); st.u16(ids[x.name]); st.u16(a); });
  { let off = 2 * axisValues.length; for (const v of axisValues) { st.u16(off); off += v.linked !== undefined ? 16 : 12; } }
  for (const v of axisValues) { const uv = v.user !== undefined ? v.user : toUser(v.axis, v.value); if (v.linked !== undefined) { st.u16(3); st.u16(v.axis); st.u16(v.elidable ? 2 : 0); st.u16(ids[v.name]); st.fixed(uv); st.fixed(v.linked); } else { st.u16(1); st.u16(v.axis); st.u16(v.elidable ? 2 : 0); st.u16(ids[v.name]); st.fixed(uv); } }
  tables.STAT = st.bytes();
  const ttf = writeTables(flavor, tables);
  return { ttf, cff2: !!opts.cff2, warnings, metrics: first.metrics, /* Standard-Master: für {{{glyph:width}}}-Tokens */ axis: { tag: tags[0], min: uLo(0), def: toUser(0, defL[0]), max: uHi(0) }, axes: tags.map((t, a) => ({ tag: t, min: uLo(a), def: toUser(a, defL[a]), max: uHi(a) })), toUser, instances: insts };
}

// Statische TTF: glyf/loca mit eigener Umwandlung (Toleranz = TrueType Curve Error) neu schreiben; Punktreihenfolge wie im Variable Font
export function retessellateTTF(ttf, otGlyphs, tol) {
  const old = CURVE_ERR; setCurveError(tol);
  try {
    const { flavor, tables } = readTables(ttf); if (!tables.glyf || !tables.loca || !tables.maxp || !tables.head) return ttf;
    const ents = otGlyphs.map((og) => { const cs = og.path && og.path.commands.length ? pathToSegs(og.path).filter((c) => c.segs.length) : []; return glyfEntry(cs.length ? toTTPoints([cs])[0] : []); });
    let size = 0; const offs = []; for (const e of ents) { offs.push(size); size += e.bytes.length; } offs.push(size);
    const glyf = new Uint8Array(size); ents.forEach((e, i) => glyf.set(e.bytes, offs[i]));
    const loca = new Uint8Array(4 * offs.length); const lv = new DataView(loca.buffer); offs.forEach((o, i) => lv.setUint32(4 * i, o));
    const head = tables.head.slice(); const hv = new DataView(head.buffer); hv.setInt16(50, 1);
    const bb = ents.filter((e) => e.bbox).map((e) => e.bbox); if (bb.length) { hv.setInt16(36, Math.min(...bb.map((b) => b[0]))); hv.setInt16(38, Math.min(...bb.map((b) => b[1]))); hv.setInt16(40, Math.max(...bb.map((b) => b[2]))); hv.setInt16(42, Math.max(...bb.map((b) => b[3]))); }
    const maxp = tables.maxp.slice(); const mv = new DataView(maxp.buffer); if (maxp.length >= 32) { mv.setUint16(6, Math.max(0, ...ents.map((e) => e.nPts))); mv.setUint16(8, Math.max(0, ...otGlyphs.map((og) => (og.path ? og.path.commands.filter((c) => c.type === 'M').length : 0)))); mv.setUint16(10, 0); mv.setUint16(12, 0); }
    return writeTables(flavor, { ...tables, glyf, loca, head, maxp });
  } finally { CURVE_ERR = old; }
}
