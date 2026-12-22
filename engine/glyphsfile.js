// .glyphs-Dateien (Glyphs 3, Dateiformat-Version 3) lesen und schreiben.
// Grundlage: öffentliche Spezifikationen "GlyphsFileFormatv3.md" und "GlyphsFileFormatv4.md" aus dem GlyphsSDK (schriftgestalt/GlyphsSDK); Kopien in docs/.
import { buildFont, bounds, DEFAULT_PROJECT, isSpecialLayer, BRACE_RE, bracketInfo, smartLayerName, smartPoleInfo } from './fontbuilder.js';
import { charFromName, normalizeName } from './names.js';
import { applyCornerComponents, applyCapComponents, glyphsNodesToUfo, ufoToGlyphsNodes } from './corners.js';
import { eraseOpenCornersUfo } from './opencorners.js';
import { applySegmentComponents, applyBrushes } from './segments.js';
import { strokeContour } from './stroke.js';
import { upgradeV4 } from './glyphsv4.js';
import { normalizeNodes } from './curvetypes.js';
import { removeOverlap, subtractContours } from './overlap.js';

// ---------- OpenStep-Property-List: Schreiben ----------
class Tuple { constructor(items) { this.items = items; } } // einzeilige Arrays (Punkte, pos, scale ...)
const T = (...items) => new Tuple(items);
class Esc012 { constructor(s) { this.s = String(s); } } /* „Use Line Breaks“ aus: Zeilenumbrüche im Feature-Code als \012 */
const BARE = /^[A-Za-z_$+./:][A-Za-z0-9_$+./:-]*$/;
function num(v) { const r = Math.round(v * 1000) / 1000; return String(Object.is(r, -0) ? 0 : r); }
function str(s) {
  s = String(s);
  if (BARE.test(s) && !/^[+-]?\.?\d/.test(s)) return s;
  return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}
function ser(v, out) {
  if (v instanceof Tuple) { out.push('(' + v.items.map((x) => (typeof x === 'number' ? num(x) : typeof x === 'boolean' ? (x ? '1' : '0') : x && typeof x === 'object' ? (() => { const o = []; ser(x, o); return o.join(''); })() : str(x))).join(',') + ')'); return; } // Knoten-Daten: (x,y,l,{name = …;})
  if (typeof v === 'number') { out.push(num(v)); return; }
  if (typeof v === 'boolean') { out.push(v ? '1' : '0'); return; }
  if (v instanceof Esc012) { out.push('"' + v.s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\012') + '"'); return; }
  if (typeof v === 'string') { out.push(str(v)); return; }
  if (Array.isArray(v)) {
    out.push('(\n');
    v.forEach((x, i) => { ser(x, out); out.push(i < v.length - 1 ? ',\n' : '\n'); });
    out.push(')'); return;
  }
  if (v && typeof v === 'object') {
    out.push('{\n');
    for (const k of Object.keys(v).sort()) { if (v[k] === undefined) continue; out.push(str(k) + ' = '); ser(v[k], out); out.push(';\n'); }
    out.push('}'); return;
  }
  out.push('""');
}
export function stringifyPlist(v) { const out = []; ser(escFea(v), out); return out.join('') + '\n'; }
/* Handbuch „Use Line Breaks“: ausgeschaltet → Zeilenumbrüche in Feature-Code, Klassen und Präfixen als \012 schreiben */
function escFea(d) { if (!d || typeof d !== 'object' || Array.isArray(d)) return d; const ul = (d.customParameters || []).find((c) => c && c.name === 'Use Line Breaks' && !(c.disabled === 1 || c.disabled === true));
  if (!ul || !(ul.value === 0 || ul.value === '0' || ul.value === false)) return d; const o = { ...d };
  for (const k of ['features', 'classes', 'featurePrefixes']) if (Array.isArray(o[k])) o[k] = o[k].map((f) => (f && typeof f.code === 'string' && f.code.includes('\n') ? { ...f, code: new Esc012(f.code) } : f));
  return o; }

// ---------- OpenStep-Property-List: Lesen ----------
export function parsePlist(text) {
  let i = 0; const n = text.length;
  const ws = () => {
    for (;;) {
      while (i < n && /\s/.test(text[i])) i++;
      if (text[i] === '/' && text[i + 1] === '/') { while (i < n && text[i] !== '\n') i++; continue; }
      if (text[i] === '/' && text[i + 1] === '*') { i = text.indexOf('*/', i + 2); i = i < 0 ? n : i + 2; continue; }
      break;
    }
  };
  const err = (m) => { throw new Error('.glyphs-Datei: ' + m + ' (Zeichen ' + i + ')'); };
  let curKey = null;
  const value = () => {
    ws();
    const c = text[i];
    if (c === '{') {
      i++; const o = {};
      for (;;) { ws(); if (text[i] === '}') { i++; return o; } const k = scalar(true); ws(); if (text[i] !== '=') err('„=“ erwartet'); i++; const pk = curKey; curKey = k; o[k] = value(); curKey = pk; ws(); if (text[i] === ';') i++; }
    }
    if (c === '(') {
      i++; const a = [];
      for (;;) { ws(); if (text[i] === ')') { i++; return a; } a.push(value()); ws(); if (text[i] === ',') i++; }
    }
    if (c === '<') { const j = text.indexOf('>', i); const hex = text.slice(i + 1, j).replace(/\s/g, ''); i = j + 1; return { data: hex }; }
    return scalar(false);
  };
  const scalar = (isKey) => {
    if (text[i] === '"') {
      i++; let s = '';
      while (i < n && text[i] !== '"') {
        if (text[i] === '\\') {
          const e = text[++i];
          if (e === 'n') s += '\n'; else if (e === 't') s += '\t'; else if (e === 'r') s += '\r';
          else if (e === 'U' || e === 'u') { s += String.fromCharCode(parseInt(text.substr(i + 1, 4), 16)); i += 4; }
          else if (/[0-7]/.test(e)) { let o = e; while (o.length < 3 && /[0-7]/.test(text[i + 1])) o += text[++i]; s += String.fromCharCode(parseInt(o, 8)); }
          else s += e;
          i++;
        } else s += text[i++];
      }
      i++; return s;
    }
    const st = i;
    while (i < n && /[A-Za-z0-9_$+./:\-]/.test(text[i])) i++;
    const raw = text.slice(st, i);
    if (!raw) err('Wert erwartet');
    // Unicode-Werte als Text lassen: Glyphs 2 schreibt sie hexadezimal ohne Anführungszeichen („1E64“ ist keine Zahl 1·10⁶⁴)
    if (!isKey && curKey === 'unicode') return raw;
    if (!isKey && /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(raw)) return Number(raw);
    return raw;
  };
  const v = value();
  return v;
}

// ---------- Hilfen ----------
const COLOR_KEYS = ['rot', 'orange', 'braun', 'gelb', 'hellgrün', 'grün', 'hellblau', 'blau', 'lila', 'pink', 'grau', 'dunkelgrau'];
const masterId = (i) => 'GW-MASTER-' + String(i + 1).padStart(4, '0');
const isNameKey = (k) => /^=?[A-Za-z_][\w.\-]*$/.test(k) && !/^=?\d/.test(k);
function keyToGlyphs(v) {
  if (v === undefined || v === null || v === '') return undefined;
  const s = String(v).trim();
  if (!s.startsWith('=')) return undefined; // feste Zahl: steckt in der Geometrie
  if (/^=[A-Za-z_][\w.\-]*$/.test(s)) return s.slice(1); // "=H" -> "H" (so speichert Glyphs 3)
  return s;
}
function keyFromGlyphs(v) {
  if (v === undefined || v === null || v === '') return undefined;
  const s = String(v);
  return s.startsWith('=') ? s : '=' + s;
}
function localized(value) { return value ? [{ language: 'dflt', value: String(value) }] : undefined; }
function prop(key, value) { return value ? { key, values: localized(value) } : null; }
// Eigenschaften (Glyphs 3 „properties“): weitere Schlüssel und Sprachen bleiben erhalten; die festen Felder setzen den Standardwert
export const SINGLE_PROPS = new Set(['designerURL', 'manufacturerURL', 'licenseURL', 'postscriptFontName', 'postscriptFullName', 'vendorID', 'versionString', 'uniqueID', 'WWSFamilyName', 'WWSSubfamilyName', 'variationsPostScriptNamePrefix']);
function mergeProps(base, fixed) {
  const out = (base || []).filter((x) => x && x.key).map((x) => JSON.parse(JSON.stringify(x)));
  for (const [key, value] of fixed) {
    let i = out.findIndex((x) => x.key === key); const single = SINGLE_PROPS.has(key);
    if (!value) { if (i >= 0) { const x = out[i]; if (single || !x.values || x.values.every((v) => v.language === 'dflt')) out.splice(i, 1); else x.values = x.values.filter((v) => v.language !== 'dflt'); } continue; }
    if (i < 0) { out.push(single ? { key, value: String(value) } : { key, values: [{ language: 'dflt', value: String(value) }] }); continue; }
    const x = out[i]; if (single || x.value !== undefined) { x.value = String(value); delete x.values; continue; }
    const v = (x.values = x.values || []).find((q) => q.language === 'dflt'); if (v) v.value = String(value); else x.values.unshift({ language: 'dflt', value: String(value) });
  }
  return out;
}

// Kontur {pts:[{a,l,r}]} -> Glyphs-Knoten. Glyphs beginnt die Liste mit dem Segment nach dem Startpunkt
// und schreibt den Startpunkt zuletzt.
function contourToNodes(c) {
  const pts = c.pts, n = pts.length, nodes = [];
  const same = (p, q) => Math.abs(p[0] - q[0]) < 0.001 && Math.abs(p[1] - q[1]) < 0.001;
  const smooth = (p) => {
    if (same(p.l, p.a) || same(p.r, p.a)) return false;
    const ax = p.a[0] - p.l[0], ay = p.a[1] - p.l[1], bx = p.r[0] - p.a[0], by = p.r[1] - p.a[1];
    const cr = ax * by - ay * bx, la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    return Math.abs(cr) / (la * lb) < 0.02 && ax * bx + ay * by > 0;
  };
  for (let k = 1; k <= n; k++) {
    const prev = pts[k - 1], p = pts[k % n];
    const curve = !same(prev.r, prev.a) || !same(p.l, p.a);
    if (curve) { nodes.push(T(prev.r[0], prev.r[1], 'o')); nodes.push(T(p.l[0], p.l[1], 'o')); }
    nodes.push(T(p.a[0], p.a[1], (curve ? 'c' : 'l') + (smooth(p) ? 's' : '')));
  }
  return { closed: true, nodes };
}
// Glyphs-Knoten -> Kontur. Liefert null für offene Pfade.
export function nodesToContour(path, tf, allowOpen) {
  const V2 = { LINE: 'l', CURVE: 'c', OFFCURVE: 'o', QCURVE: 'q' };
  const raw = normalizeNodes(path.nodes || [], !(path.closed === 0 || path.closed === false)).map((nd) => {
    if (typeof nd === 'string') { const p = nd.trim().split(/\s+/); return { x: +p[0], y: +p[1], t: V2[p[2]] || 'l' }; }
    return { x: +nd[0], y: +nd[1], t: String(nd[2] || 'l') };
  });
  if (!raw.length) return null;
  const isOpen = path.closed === 0 || path.closed === false;
  if (isOpen && !allowOpen) return null;
  const P = (x, y) => (tf ? tf(x, y) : [x, y]);
  const onIdx = raw.map((nd, i) => (nd.t[0] !== 'o' ? i : -1)).filter((i) => i >= 0);
  if (!onIdx.length) return null;
  const pts = onIdx.map((i) => { const a = P(raw[i].x, raw[i].y); return { a, l: a.slice(), r: a.slice() }; });
  // Segmente: von jedem Punkt zum nächsten (zyklisch), dazwischen Offcurves
  for (let k = 0; k < (isOpen ? onIdx.length - 1 : onIdx.length); k++) {
    const i = onIdx[k], j = onIdx[(k + 1) % onIdx.length];
    const offs = []; let m = (i + 1) % raw.length;
    while (m !== j) { offs.push(raw[m]); m = (m + 1) % raw.length; }
    const cur = pts[k], nxt = pts[(k + 1) % pts.length];
    const typ = raw[j].t[0];
    if (typ === 'l' && offs.length) { /* Offcurves vor einem Linienpunkt ignoriert Glyphs */ }
    else if (offs.length === 2) { cur.r = P(offs[0].x, offs[0].y); nxt.l = P(offs[1].x, offs[1].y); }
    else if (offs.length === 1 || (typ === 'q' && offs.length)) {
      // quadratisch -> kubisch (bei mehreren Offcurves implizite Punkte einfügen: hier vereinfachend erster/letzter)
      const q = offs.length === 1 ? offs[0] : { x: (offs[0].x + offs[offs.length - 1].x) / 2, y: (offs[0].y + offs[offs.length - 1].y) / 2 };
      const p0 = [raw[i].x, raw[i].y], p1 = [raw[j].x, raw[j].y];
      cur.r = P(p0[0] + (2 / 3) * (q.x - p0[0]), p0[1] + (2 / 3) * (q.y - p0[1]));
      nxt.l = P(p1[0] + (2 / 3) * (q.x - p1[0]), p1[1] + (2 / 3) * (q.y - p1[1]));
    }
  }
  return isOpen ? { pts, color: '#000000', open: true } : { pts, color: '#000000' };
}

// Glyphs-3/4-Kontur (Stroke-Attribute am Pfad) in Flächen umwandeln
let STROKE_FMT = 3;
export function strokedShapeContours(sh, tf) {
  const at = sh.attr || {}; const w = +at.strokeWidth; if (!(w > 0)) return null;
  const c = nodesToContour(sh, tf, true); if (!c || c.pts.length < 2) return [];
  const closed = !c.open;
  // Lage: Glyphs 3 speichert 0 (außen) … 0,5 (Mitte) … 1 (innen), Glyphs 4 −1 (innen) … 0 … 1 (außen); hier +1 = links vom Pfad (= innen)
  const sp = at.strokePos; const pos = sp === undefined || sp === '' ? 0 : STROKE_FMT >= 4 ? -(+sp) : (+sp - 0.5) * 2;
  const out = strokeContour(c.pts, closed, { width: w, height: +at.strokeHeight || w, pos, capStart: +at.lineCapStart || 0, capEnd: +at.lineCapEnd || 0, join: +at.lineJoin || 0, fill: closed && +at.fill === 1 });
  // Selbstüberschneidungen der Kontur (Innenecken, enge Kurven) gleich entfernen, wie beim Export aus Glyphs
  let res = out; try { res = removeOverlap(out); } catch (e) { /* Rohumriss behalten */ }
  return res.map((x) => ({ pts: x.pts, color: '#000000' }));
}

// ---------- Export: Projekt -> .glyphs ----------
export function buildGlyphsFile(projectIn, rawGlyphs, opts = {}) {
  const project = Object.assign({}, DEFAULT_PROJECT, projectIn);
  const masters = project.masters && project.masters.length ? project.masters : [{ name: (rawGlyphs.find((g) => g.layers) && Object.keys(rawGlyphs.find((g) => g.layers).layers)[0]) || 'Regular', loc: 400 }];
  const warnings = [];
  const multi = (project.axes || []).length > 1;
  // Ductus: für die Datei reicht die Geometrie, Features/Hinting/Kerning werden hier nicht gebaut (schneller)
  const lite = { ...project, ignoreBrackets: true, psHinting: false, psStemHints: false, autoFeatures: false, features: '', kerning: [], removeOverlap: false };
  const builds = masters.map((m) => buildFont(lite, rawGlyphs, { instance: { name: m.name, loc: m.loc, locs: m.locs } }));
  // Brace-/Bracket-Ebenen: je Ebene ein eigener Bau an ihrer Stelle
  const fmt = (v) => String(Math.round(v * 1000) / 1000);
  const spKeys = [...new Set(rawGlyphs.flatMap((r) => Object.keys(r.layers || {}).filter((k) => isSpecialLayer(k))))];
  const spBuilds = {};
  spKeys.forEach((key, ki) => {
    const br = BRACE_RE.exec(key);
    if (br) {
      const bl = br[1].split(',').map((x) => +x.trim()); const loc = bl[0];
      if (multi) { const m0 = masters[0].locs || [masters[0].loc]; while (bl.length < project.axes.length) bl.push(m0[bl.length] || 0); }
      const dist = (m) => (multi ? (m.locs || [m.loc]).reduce((s, v, i) => s + Math.abs(v - bl[i]), 0) : Math.abs(m.loc - loc));
      let mi = 0; masters.forEach((m, i) => { if (dist(m) < dist(masters[mi])) mi = i; });
      spBuilds[key] = { b: buildFont(lite, rawGlyphs, { instance: { name: key, loc, locs: multi ? bl : undefined } }), mi, name: '{' + (multi ? bl.map(fmt).join(', ') : fmt(loc)) + '}', attr: { coordinates: multi ? bl : [loc] } };
    } else if (smartPoleInfo(key)) { // Pol-Ebene einer Smart-Komponente: Umriss der Pol-Ebene am Ort ihres Masters
      const si = smartPoleInfo(key); const mi = masters.findIndex((m) => m.name === si.master); if (mi < 0) { warnings.push('Ebene „' + key + '“: Master „' + si.master + '“ fehlt, nicht gespeichert.'); return; }
      const raws2 = rawGlyphs.map((r) => (r.layers && r.layers[key] ? { ...r, layers: { ...r.layers, [si.master]: r.layers[key] } } : r));
      const partSelection = {}; for (const a in si.poles) partSelection[a] = si.poles[a] === 'top' ? 2 : 1;
      // Pol-Ebenen behalten ihre gezeichnete Lage (eigene Seitenabstände aus Umriss und Breite)
      const gs2 = { ...(project.glyphSettings || {}) };
      for (const r of rawGlyphs) { const PL = r.layers && r.layers[key]; if (!PL) continue; const bb = bounds(PL.contours || []); const w = PL.width != null ? +PL.width : r.artboardWidth || 0; const st = { ...(gs2[r.name] || {}) }; delete st.masterMetrics; delete st.width; if (bb) { st.lsb = String(Math.round(bb.xMin * 100) / 100); st.rsb = String(Math.round((w - bb.xMax) * 100) / 100); } else { st.lsb = '0'; st.rsb = String(w); } gs2[r.name] = st; }
      spBuilds[key] = { b: buildFont({ ...lite, glyphSettings: gs2 }, raws2, { instance: { name: key, loc: masters[mi].loc, locs: masters[mi].locs } }), mi, name: Object.keys(si.poles).map((a) => a + ' ' + (si.poles[a] === 'top' ? 'oben' : 'unten')).join(', '), partSelection };
    } else {
      const bi = bracketInfo(key); const mi = masters.findIndex((m) => m.name === bi.master); if (mi < 0) { warnings.push('Ebene „' + key + '“: Master „' + bi.master + '“ fehlt, nicht gespeichert.'); return; }
      const raws2 = rawGlyphs.map((r) => (r.layers && r.layers[key] ? { ...r, layers: { ...r.layers, [bi.master]: r.layers[key] } } : r));
      const gs2 = { ...(project.glyphSettings || {}) };
      for (const r of rawGlyphs) { const st = gs2[r.name]; if (r.layers && r.layers[key] && st && st.masterMetrics && st.masterMetrics[key]) gs2[r.name] = { ...st, masterMetrics: { ...st.masterMetrics, [bi.master]: st.masterMetrics[key] } }; }
      const rule = {}; if (bi.min !== -Infinity) rule.min = bi.min; if (bi.max !== Infinity) rule.max = bi.max;
      const axisRules = bi.rules && multi ? project.axes.map((ax) => { const r = bi.rules.find((x) => x.tag.trim() === (ax.tag || 'wght').trim()); const o = {}; if (r && r.min !== -Infinity) o.min = r.min; if (r && r.max !== Infinity) o.max = r.max; return o; }) : [rule];
      spBuilds[key] = { b: buildFont({ ...lite, glyphSettings: gs2 }, raws2, { instance: { name: key, loc: masters[mi].loc, locs: masters[mi].locs } }), mi, name: '[' + (rule.min !== undefined ? fmt(rule.min) : '') + (rule.max !== undefined ? '‹' + fmt(rule.max) : '') + ']', attr: { axisRules } };
      if (bi.brace) { const bl = bi.brace.slice(); if (multi) { const m0 = masters[mi].locs || [masters[mi].loc]; while (bl.length < project.axes.length) bl.push(m0[bl.length] || 0); } spBuilds[key].attr.coordinates = multi ? bl : [bl[0]]; spBuilds[key].name += ' {' + (multi ? bl : [bl[0]]).map(fmt).join(', ') + '}'; }
    }
  });
  const order = builds[0].glyphs.map((g) => g.name);
  const settingsOf = (n) => (builds[0].glyphs.find((g) => g.name === n) || {}).settings || {};
  const ov = +project.overshoot || 0;
  const metricTypes = [
    { type: 'ascender', key: 'ascender', over: ov }, { type: 'cap height', key: 'capHeight', over: ov },
    { type: 'x-height', key: 'xHeight', over: ov }, { type: 'baseline', key: null, over: -ov },
    { type: 'descender', key: 'descender', over: -ov },
  ];
  if (+project.italicAngle) metricTypes.push({ type: 'italic angle', key: 'italicAngle', over: 0 });
  /* Handbuch: Standardmetriken lassen sich wie jede Metrik benennen und auf Glyphen beschränken (Name/Filter an der Zeile selbst); ausgeblendete Zeilen bleiben nur intern */
  { const SM = project.stdMetricMeta || {}; for (let i = metricTypes.length - 1; i >= 0; i--) { const t = metricTypes[i]; const mk = t.key || 'baseline'; const me = SM[mk]; if (!me) continue; if (me.hidden) { metricTypes.splice(i, 1); continue; } if (me.name) t.name = me.name; if (me.filter) t.filter = me.filter; } }
  const EXM = (project.extraMetrics || []).filter((x) => x && (x.type || x.name || x.filter)); const exStart = metricTypes.length;
  for (const x of EXM) metricTypes.push({ type: x.type, name: x.name, filter: x.filter, extra: true });

  const doc = {
    '.appVersion': '3260', '.formatVersion': 3,
    familyName: project.familyName || 'Unbenannt',
    unitsPerEm: +project.unitsPerEm || 1000,
    versionMajor: parseInt(String(project.version || '1.000').split('.')[0], 10) || 1,
    versionMinor: parseInt(String(project.version || '1.000').split('.')[1] || '0', 10) || 0,
    date: new Date().toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' +0000'),
    metrics: metricTypes.map((m) => Object.assign({}, m.type ? { type: m.type } : {}, m.filter ? { filter: m.filter } : {}, m.name ? { name: m.name } : {})),
    axes: masters.length > 1 || project.masters.length ? (project.axes || []).map((a, i) => Object.assign({ name: (i === 0 && project.axisName) || a.name || 'Weight', tag: a.tag || 'wght' }, a.hidden ? { hidden: 1 } : {})) : undefined,
  };
  const props = mergeProps(project.props, [['designers', project.designer], ['designerURL', project.designerURL], ['manufacturers', project.manufacturer],
    ['copyrights', project.copyright], ['licenses', project.license]]);
  if (props.length) doc.properties = props;
  const cps = [];
  if (project.glyphOrder && project.glyphOrder.length) cps.push({ name: 'glyphOrder', value: project.glyphOrder.slice() });
  if (project.fsType !== undefined && project.fsType !== '') { const bits = []; for (let i = 0; i < 16; i++) if (+project.fsType & (1 << i)) bits.push(i); cps.push({ name: 'fsType', value: bits }); }
  if (project.useTypoMetrics === false) cps.push({ name: 'Use Typo Metrics', value: 0 });
  if (project.variableOrigin) { const oi = masters.findIndex((m) => m.name === project.variableOrigin); if (oi > 0) cps.push({ name: project.variableOriginKey || 'Variable Font Origin', value: masterId(oi) }); }
  if (cps.length) doc.customParameters = cps;
  if (project.vendorID && !(doc.properties || []).some((x) => x.key === 'vendorID')) (doc.properties = doc.properties || []).push({ key: 'vendorID', value: String(project.vendorID) });
  else if (doc.properties && project.vendorID) doc.properties.find((x) => x.key === 'vendorID').value = String(project.vendorID);
  else if (doc.properties && !project.vendorID) doc.properties = doc.properties.filter((x) => x.key !== 'vendorID');
  if (doc.properties && !doc.properties.length) delete doc.properties;
  if (project.customParams && project.customParams.length) { doc.customParameters = (doc.customParameters || []).concat(project.customParams.filter((x) => x && x.name).map((x) => { const o = { name: x.name, value: x.value }; if (x.disabled) o.disabled = 1; return o; })); }
  if (project.note) doc.note = String(project.note);
  if (project.date) doc.date = String(project.date);
  doc.settings = {};
  if (project.autoAlign === false) doc.settings.disablesAutomaticAlignment = true;
  if (project.keepAlternatesNext) doc.settings.keepAlternatesTogether = true;
  if (project.gridSpacing !== undefined && +project.gridSpacing !== 1) doc.settings.gridLength = Math.max(0, Math.round(+project.gridSpacing));
  if (project.gridSubdivision !== undefined && +project.gridSubdivision !== 1) doc.settings.gridSubDivision = Math.max(1, Math.round(+project.gridSubdivision));
  if (project.nudgeStep !== undefined && +project.nudgeStep !== 1) doc.settings.keyboardIncrement = +project.nudgeStep;
  if (project.shiftStep !== undefined && +project.shiftStep !== 10) doc.settings.keyboardIncrementBig = +project.shiftStep;
  if (project.bigStep !== undefined && +project.bigStep !== 100) doc.settings.keyboardIncrementHuge = +project.bigStep;
  if (project.productionNames) doc.settings.disablesNiceNames = true;
  if (project.fontType && project.fontType !== 'default') doc.settings.fontType = project.fontType;
  if (project.previewRemoveOverlap) doc.settings.previewRemoveOverlap = true;
  if (!Object.keys(doc.settings).length) delete doc.settings;

  doc.fontMaster = masters.map((m, i) => {
    const fm = { id: masterId(i), name: m.name,
      metricValues: metricTypes.map((t, ti) => { if (t.extra) { const ev = (m.extraMetricValues || (project.masterExtraMetricValues || {})[m.name] || [])[ti - exStart] || {}; const o = {}; if (+ev.pos) o.pos = +ev.pos; if (+ev.over) o.over = +ev.over; return o; } const pos = t.key ? +(m[t.key] !== undefined ? m[t.key] : project[t.key]) : 0; const o = {}; if (pos) o.pos = pos; if (t.over) o.over = t.over; return o; }) };
    if (doc.axes) fm.axesValues = multi && m.locs ? m.locs.map(Number) : [+m.loc];
    const mcp = []; for (const k of VMETRIC_KEYS) { const v = m[k] !== undefined && m[k] !== '' ? m[k] : project[k]; if (v !== undefined && v !== '' && !isNaN(+v)) mcp.push({ name: k, value: Math.round(+v) }); }
    { const own = m.customParams || (project.masterParams || {})[m.name] || []; for (const x of own) { if (!x || !x.name || VMETRIC_KEYS.includes(x.name) || (x.name === 'Axis Location' && m.ext)) continue; const c = { name: x.name, value: x.value }; if (x.disabled) c.disabled = 1; mcp.push(c); } }
    { const al = extParam(m.ext, project.axes); if (al) mcp.unshift(al); }
    if (mcp.length) fm.customParameters = mcp;
    return fm;
  });

  // Stämme (Schriftinfo → Masters → Stems)
  const hasStem = (k) => project[k] || masters.some((m) => m[k]);
  if ((project.numbers || []).length) {
    doc.numbers = project.numbers.map((n) => ({ name: typeof n === 'string' ? n : n.name }));
    doc.fontMaster.forEach((fm, i) => { const nv = (masters[i] && masters[i].numberValues) || (masters[i] && (project.masterNumberValues || {})[masters[i].name]) || {}; fm.numberValues = doc.numbers.map((n) => +(nv[n.name] || 0)); });
  }
  const stemDefs = [['stemH', true, 'Horizontal'], ['stemV', false, 'Vertical']].filter(([k]) => hasStem(k));
  if ((project.stemDefs || []).length) { // vollständige Stammliste; der erste waagrechte/senkrechte Wert folgt stemH/stemV
    const SD = project.stemDefs; doc.stems = SD.map((st) => Object.assign(st.filter != null ? { filter: st.filter } : {}, st.horizontal ? { horizontal: true } : {}, { name: st.name }));
    const iH = SD.findIndex((x) => x.horizontal), iV = SD.findIndex((x) => !x.horizontal);
    doc.fontMaster.forEach((fm, i) => { const m = masters[i] || {}; const vals = SD.map((_, k) => +(((m.stemValues || project.stemValues || [])[k]) || 0));
      if (iH >= 0 && (m.stemH ?? project.stemH) != null && (m.stemH ?? project.stemH) !== '') vals[iH] = +(m.stemH ?? project.stemH); if (iV >= 0 && (m.stemV ?? project.stemV) != null && (m.stemV ?? project.stemV) !== '') vals[iV] = +(m.stemV ?? project.stemV);
      fm.stemValues = vals; });
  } else if (stemDefs.length) {
    doc.stems = stemDefs.map(([, h, n]) => (h ? { horizontal: true, name: n } : { name: n }));
    doc.fontMaster.forEach((fm, i) => { fm.stemValues = stemDefs.map(([k]) => +(masters[i][k] || project[k] || 0)); });
  }
  // Glyphen
  doc.glyphs = order.map((name) => {
    const s = settingsOf(name);
    const g0 = builds[0].glyphs.find((g) => g.name === name);
    const out = { glyphname: name };
    const ch = charFromName(name);
    const us = [];
    if (ch && !name.includes('.')) us.push(ch.codePointAt(0));
    if (s.unicode) for (const u of String(s.unicode).split(/[ ,]+/)) { const v = parseInt(u.replace(/^U\+/i, ''), 16); if (!isNaN(v) && !us.includes(v)) us.push(v); }
    if (us.length === 1) out.unicode = us[0]; else if (us.length > 1) out.unicode = us.sort((a, b) => a - b);
    if (s.leftGroup) out.kernLeft = s.leftGroup;
    if (s.rightGroup) out.kernRight = s.rightGroup;
    if (s.topGroup) out.kernTop = s.topGroup; if (s.bottomGroup) out.kernBottom = s.bottomGroup; /* senkrechte Kerning-Gruppen (Glyphs 3/4) */
    const ml = keyToGlyphs(s.lsb) || keyToGlyphs(s.lsbKey), mr = keyToGlyphs(s.rsb) || keyToGlyphs(s.rsbKey), mw = keyToGlyphs(s.width) || keyToGlyphs(s.widthKey);
    if (ml) out.metricLeft = ml; if (mr) out.metricRight = mr; if (mw) out.metricWidth = mw;
    if (s.color && COLOR_KEYS.includes(s.color)) out.color = COLOR_KEYS.indexOf(s.color);
    if (s.export === false || (name.startsWith('_') && s.export !== true)) out.export = false; else if (s.export === true && name.startsWith('_')) out.export = 1;
    if (s.note) out.note = String(s.note);
    if (+s.locked || +(((project.glyphSettings || {})[name] || {}).locked)) out.locked = 1;
    if (s.tags) out.tags = String(s.tags).split(/[ ,]+/).filter(Boolean).sort();
    if (s.productionName) out.production = s.productionName;
    if (s.category) out.category = s.category;
    if (s.subCategory) out.subCategory = s.subCategory;
    if (s.case) out.case = s.case;
    if (s.direction) out.direction = s.direction; if (s.lastChange) out.lastChange = s.lastChange; if (s.sortName) out.sortName = s.sortName; if (s.sortNameKeep) out.sortNameKeep = s.sortNameKeep;
    const mkLayer = (b, mi, sp) => {
      const g = b.glyphs.find((x) => x.name === name);
      const m = b.metrics[name];
      if (!g || !m) return null;
      const L = sp ? { associatedMasterId: masterId(mi), attr: sp.attr, layerId: sp.id, name: sp.name, width: Math.round(m.advance) } : { layerId: masterId(mi), width: Math.round(m.advance) };
      const dx = m.dx || 0;
      // Komponenten, wenn der Glyph automatisch zusammengesetzt wurde
      if (g.compPos && g.compPos.length && !(project.decomposeOnGlyphsExport)) {
        L.shapes = g.compPos.map((c) => {
          const cm = b.metrics[c.ref] || { dx: 0 };
          const px = dx + c.dx - (cm.dx || 0), py = c.dy;
          const sh = { ref: c.ref }; if (c.piece && Object.keys(c.piece).length) sh.piece = { ...c.piece };
          if (+c.angle) sh.angle = +c.angle;
          if (Math.abs(px) > 0.001 || Math.abs(py) > 0.001) sh.pos = T(Math.round(px * 1000) / 1000, Math.round(py * 1000) / 1000);
          if (c.sx != null && (+c.sx !== 1 || +c.sy !== 1)) sh.scale = T(+c.sx, +c.sy);
          if (c.slant) sh.slant = T(+c.slant[0], +c.slant[1]);
          return sh;
        });
      } else if (g.contours.length) {
        L.shapes = g.contours.map((c) => contourToNodes({ pts: c.pts.map((p) => ({ a: [p.a[0] + dx, p.a[1]], l: [p.l[0] + dx, p.l[1]], r: [p.r[0] + dx, p.r[1]] })) }));
      }
      if (g.anchors && g.anchors.length && !g.compPos) L.anchors = g.anchors.map((a) => ({ name: a.name, pos: T(Math.round(a.x + dx), Math.round(a.y)) }));
      const mm = !sp && s.masterMetrics && s.masterMetrics[masters[mi].name];
      if (mm) { const l2 = keyToGlyphs(mm.lsb), r2 = keyToGlyphs(mm.rsb); if (l2) L.metricLeft = l2; if (r2) L.metricRight = r2; }
      return L;
    };
    out.layers = builds.map((b, mi) => mkLayer(b, mi, null)).filter(Boolean);
    // Farbige Umrisse (Füllfarbe, Deckkraft, Verlauf) zusätzlich als Glyphs-3-Farbebene („Color“) je Master
    builds.forEach((b, mi) => {
      const g = b.glyphs.find((x) => x.name === name), m = b.metrics[name]; if (!g || !m || !g.contours.length) return;
      if (!g.contours.some((c) => (c.color && c.color.toLowerCase() !== '#000000') || c.gradient || (c.alpha != null && c.alpha < 1))) return;
      const dx = m.dx || 0;
      const sh = g.contours.map((c) => ({ pts: c.pts.map((p) => ({ a: [p.a[0] + dx, p.a[1]], l: [p.l[0] + dx, p.l[1]], r: [p.r[0] + dx, p.r[1]] })), src: c }));
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const c of sh) for (const q of c.pts) for (const pt of [q.a, q.l, q.r]) { x0 = Math.min(x0, pt[0]); y0 = Math.min(y0, pt[1]); x1 = Math.max(x1, pt[0]); y1 = Math.max(y1, pt[1]); }
      const W = x1 - x0 || 1, H = y1 - y0 || 1; const fr = (p) => [Math.round(((p[0] + dx - x0) / W) * 10000) / 10000, Math.round(((p[1] - y0) / H) * 10000) / 10000];
      const rgba = (hex, a) => { const h = (hex || '#000000').replace('#', ''); return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0, Math.round(255 * (a == null ? 1 : a))]; };
      const shapes = sh.map((c) => { const n = contourToNodes({ pts: c.pts }); const G = c.src.gradient;
        if (G) { const gg = { colors: (G.stops || []).map((st) => [rgba(st.color, st.alpha), st.o]), start: fr(G.start) }; if (G.type === 'radial') gg.type = 'circle'; else gg.end = fr(G.end); n.attr = { gradient: gg }; }
        else n.attr = { fillColor: rgba(c.src.color, c.src.alpha) };
        return n; });
      out.layers.push({ associatedMasterId: masterId(mi), attr: { color: 1 }, layerId: 'GW-COLOR-' + (mi + 1) + '-' + name, name: 'Color', width: Math.round(m.advance), shapes });
    });
    const raw = rawGlyphs.find((r) => normalizeName(r.name) === name);
    if (raw) spKeys.forEach((key, ki) => { const sb = spBuilds[key]; if (!sb || !raw.layers[key]) return; const L = mkLayer(sb.b, sb.mi, { id: 'GW-LAYER-' + String(ki + 1).padStart(4, '0') + '-' + name, name: sb.name, attr: sb.attr }); if (L) { if (sb.partSelection) { delete L.attr; L.partSelection = sb.partSelection; } out.layers.push(L); } });
    // Teil-Glyphe einer Smart Component: Achsen und Pol der Master-Ebenen
    const sAx = ((project.glyphSettings || {})[raw ? raw.name : name] || {}).smartAxes;
    if (sAx && sAx.length) {
      out.partsSettings = sAx.map((a) => ({ name: a.name, bottomValue: +a.bottom || 0, topValue: +a.top || 0 }));
      const mp = {}; for (const a of sAx) { let pole = a.masterPole; if (!pole && raw) for (const k in raw.layers) { const i = smartPoleInfo(k); if (i && i.poles[a.name]) pole = i.poles[a.name] === 'top' ? 'bottom' : 'top'; } mp[a.name] = (pole || 'bottom') === 'top' ? 2 : 1; }
      for (const L of out.layers) if (!L.associatedMasterId) L.partSelection = { ...mp };
    }
    if (g0 && g0.settings && g0.settings.locked) out.locked = true;
    return out;
  });

  // Kerning (je Master), Gruppen als @MMK_L_/@MMK_R_
  const kern = {};
  masters.forEach((m, mi) => {
    const tab = {};
    for (const k of project.kerning || []) {
      if (k.rtl) continue; /* Rechts-nach-links-Paare: eigene Tabelle kerningRTL (unten) */
      const L = String(k.left).trim(), R = String(k.right).trim();
      if (!L || !R) continue;
      let v = k.mv && k.mv[m.name] !== undefined && k.mv[m.name] !== '' ? +k.mv[m.name] : +k.value;
      if (isNaN(v)) continue;
      const lk = L[0] === '@' ? '@MMK_L_' + L.slice(1) : L, rk = R[0] === '@' ? '@MMK_R_' + R.slice(1) : R;
      (tab[lk] = tab[lk] || {})[rk] = v;
    }
    if (Object.keys(tab).length) kern[masterId(mi)] = tab;
  });
  if (Object.keys(kern).length) doc.kerningLTR = kern;
  /* Rechts-nach-links-Kerning wie Glyphs 3: erste (logische) Glyphe mit @MMK_R_ (ihre linke Gruppe), zweite mit @MMK_L_ (ihre rechte Gruppe) */
  { const kr = {}; masters.forEach((m, mi) => { const tab = {};
      for (const k of project.kerning || []) { if (!k.rtl) continue; const L = String(k.left).trim(), R = String(k.right).trim(); if (!L || !R) continue;
        const v = k.mv && k.mv[m.name] !== undefined && k.mv[m.name] !== '' ? +k.mv[m.name] : +k.value; if (isNaN(v)) continue;
        const lk = L[0] === '@' ? '@MMK_R_' + L.slice(1) : L, rk = R[0] === '@' ? '@MMK_L_' + R.slice(1) : R; (tab[lk] = tab[lk] || {})[rk] = v; }
      if (Object.keys(tab).length) kr[masterId(mi)] = tab; });
    if (Object.keys(kr).length) doc.kerningRTL = kr; }
  /* senkrechtes Kerning (kerningVertical): obere Glyphe @MMK_T_ (ihre untere Gruppe), untere @MMK_B_ (ihre obere Gruppe) */
  { const kv = {}; masters.forEach((m, mi) => { const tab = {};
      for (const k of project.vertKerning || []) { const T = String(k.left).trim(), B = String(k.right).trim(); if (!T || !B) continue;
        const v = k.mv && k.mv[m.name] !== undefined && k.mv[m.name] !== '' ? +k.mv[m.name] : +k.value; if (isNaN(v)) continue;
        const tk = T[0] === '@' ? '@MMK_T_' + T.slice(1) : T, bk = B[0] === '@' ? '@MMK_B_' + B.slice(1) : B; (tab[tk] = tab[tk] || {})[bk] = v; }
      if (Object.keys(tab).length) kv[masterId(mi)] = tab; });
    if (Object.keys(kv).length) doc.kerningVertical = kv; }

  // Feature-Code aufteilen: Klassen, Präfix, Features
  const fea = splitFea(project.features || '');
  if (fea.classes.length) doc.classes = fea.classes;
  if (fea.prefix.trim()) doc.featurePrefixes = splitPrefixes(fea.prefix);
  const ssn = project.ssNames || {};
  for (const t of Object.keys(ssn)) if (ssn[t] && !fea.features.some((f) => f.tag === t)) fea.features.push({ tag: t, code: '# Automatic Code', automatic: true });
  for (const f of fea.features) if (ssn[f.tag]) f.labels = localized(ssn[f.tag]).concat(((project.ssNameLangs || {})[f.tag] || []).filter((x) => x && x.language && x.value).map((x) => ({ language: x.language, value: String(x.value) })));
  { const fn = project.featureNotes || {}; for (const f of fea.features) if (fn[f.tag]) f.notes = fn[f.tag]; for (const t of Object.keys(fn)) if (fn[t] && !fea.features.some((f) => f.tag === t)) fea.features.push({ tag: t, code: '# Automatic Code', automatic: true, notes: fn[t] }); }
  if (fea.features.length) doc.features = fea.features;

  // Instanzen
  const insts = (project.instances || []).length ? project.instances : [];
  if (insts.length) doc.instances = insts.map((it) => {
    const o = { name: it.name || 'Regular' };
    if (doc.axes) o.axesValues = multi && it.locs ? it.locs.map(Number) : [+it.loc];
    if (it.weightClass && +it.weightClass !== 400) o.weightClass = +it.weightClass;
    if (it.exports === false) o.exports = false;
    const cp = [];
    if (it.removeGlyphs) cp.push({ name: 'Remove Glyphs', value: String(it.removeGlyphs).split(/[ ,]+/).filter(Boolean) });
    if (it.renameGlyphs) cp.push({ name: 'Rename Glyphs', value: String(it.renameGlyphs).split(/[ ,]+/).filter((x) => x.includes('=')) });
    for (const x of it.filters || []) { const c = { name: x.name, value: x.value }; if (x.disabled) c.disabled = 1; cp.push(c); }
    for (const x of it.customParams || []) { if (!x || !x.name || (x.name === 'Axis Location' && it.ext) || (x.name === 'Style Name as STAT entry' && it.statEntry) || (x.name === 'Elidable STAT Axis Value Name' && it.statElidable)) continue; const c = { name: x.name, value: x.value }; if (x.disabled) c.disabled = 1; cp.push(c); }
    { const al = extParam(it.ext, project.axes); if (al) cp.unshift(al); }
    if (it.statEntry) cp.push({ name: 'Style Name as STAT entry', value: it.statEntry }); if (it.statElidable) cp.push({ name: 'Elidable STAT Axis Value Name', value: it.statElidable });
    if (cp.length) o.customParameters = cp;
    if (it.widthClass && +it.widthClass !== 5) o.widthClass = +it.widthClass;
    if (it.isBold) o.isBold = true;
    if (it.isItalic) o.isItalic = true;
    if (it.linkStyle) o.linkStyle = it.linkStyle;
    const ip = [];
    { const own = (it.props || []).filter((q) => q && q.key && q.key !== 'postscriptFontName'); const famL = own.find((q) => q.key === 'familyNames');
      if (famL) { const v = (famL.values || []).map((x) => ({ ...x })); const d = v.find((x) => x.language === 'dflt'); if (d && it.familyName) d.value = it.familyName; ip.push({ ...famL, values: v }); } else if (it.familyName) ip.push({ key: 'familyNames', values: localized(it.familyName) });
      if (it.postscriptFontName) ip.push({ key: 'postscriptFontName', value: it.postscriptFontName });
      for (const q of own) if (q !== famL) ip.push(q); }
    if (ip.length) o.properties = ip;
    return o;
  });

  // Was Glyphs nicht kennt (Standard-Vor-/Nachbreite usw.), bleibt in userData erhalten
  const stdHidden = {}; { const SM = project.stdMetricMeta || {}; for (const k of Object.keys(SM)) if (SM[k] && SM[k].hidden && k !== 'baseline') stdHidden[k] = [project[k], ...(project.masters || []).map((m) => (m[k] !== undefined ? m[k] : null))]; }
  doc.userData = { 'de.glyphswerkstatt': { ...(project.stdMetricMeta && Object.keys(project.stdMetricMeta).length ? { stdMetricMeta: project.stdMetricMeta } : {}), ...(Object.keys(stdHidden).length ? { stdHidden } : {}), defaultLSB: project.defaultLSB, defaultRSB: project.defaultRSB, metricsMode: project.metricsMode, autoComposites: project.autoComposites, autoFeatures: project.autoFeatures, styleName: project.styleName, overshoot: project.overshoot, removeOverlap: project.removeOverlap } };
  // Farbschrift-/Hinting-Schalter: auf Schrift-Ebene schreiben, wenn keine Instanz sie schon trägt (wie Glyphs-Parameter)
  { const inI = (n) => (doc.instances || []).some((it) => (it.customParameters || []).some((x) => x.name === n)); const add = (n, v) => { if (!inI(n) && !(doc.customParameters || []).some((x) => x.name === n)) (doc.customParameters = doc.customParameters || []).push({ name: n, value: v }); };
    if (project.svgTable) add('Export SVG Table', 1);
    if (project.ttfAutohint && !inI('Autohint')) add('TTFAutohint options', project.ttfAutohintOptions || ''); }
  for (const w of builds[0].warnings) if (!warnings.includes(w)) warnings.push(w);
  return { text: stringifyPlist(doc), warnings, glyphCount: doc.glyphs.length, masterCount: masters.length };
}

// Präfix-Text an „# Prefix: Name“ in benannte Präfixe teilen (Text davor = „Präfix“)
export function splitPrefixes(text) {
  const out = []; const re = /(^|\n)# Prefix: ([^\n]+)\n/g; let last = 0, name = 'Präfix', m;
  const push = (code) => { code = code.replace(/^\s+|\s+$/g, ''); if (code || name !== 'Präfix') out.push({ name, code }); };
  while ((m = re.exec(text))) { push(text.slice(last, m.index)); name = m[2].trim(); last = re.lastIndex; }
  push(text.slice(last)); return out;
}
// Feature-Code in Klassen, Präfix und einzelne Features zerlegen (wie die Felder in Glyphs' Schriftinfo)
export function splitFea(code) {
  const classes = [], features = [];
  let rest = String(code || '');
  rest = rest.replace(/(^|\n)\s*@([\w.\-]+)\s*=\s*\[([^\]]*)\]\s*;/g, (m, pre, name, list) => { classes.push({ name, code: list.trim().replace(/\s+/g, ' ') }); return pre; });
  rest = rest.replace(/feature\s+(\w{4})\s*\{([\s\S]*?)\}\s*\1\s*;/g, (m, tag, body) => { features.push({ tag, code: body.replace(/^\n+|\s+$/g, '') }); return ''; });
  return { classes, features, prefix: rest.replace(/\n{3,}/g, '\n\n') };
}

export const VMETRIC_KEYS = ['typoAscender', 'typoDescender', 'typoLineGap', 'hheaAscender', 'hheaDescender', 'hheaLineGap', 'winAscent', 'winDescent', 'underlinePosition', 'underlineThickness'];
// ---------- Import: .glyphs -> Projekt + Glyphen ----------
// .glyphspackage (Ordner) zu einem Dokument zusammensetzen. read(rel) -> Text oder null, list(rel) -> Dateinamen
export function assembleGlyphsPackage(read, list) {
  const info = read('fontinfo.plist'); if (!info) throw new Error('fontinfo.plist fehlt im Paket.');
  const d = parsePlist(info);
  const order = read('order.plist') ? parsePlist(read('order.plist')) : [];
  const files = (list('glyphs') || []).filter((n) => /\.glyph$/i.test(n));
  const glyphs = files.map((f) => parsePlist(read('glyphs/' + f))).filter((g) => g && g.glyphname);
  const pos = new Map((order || []).map((n, i) => [n, i]));
  glyphs.sort((a, b) => (pos.has(a.glyphname) ? pos.get(a.glyphname) : 1e9) - (pos.has(b.glyphname) ? pos.get(b.glyphname) : 1e9));
  d.glyphs = glyphs;
  // Version 4: Kerning, Notiz und Features in eigenen Dateien
  const kern = read('kerning.plist'); if (kern) { const k = parsePlist(kern); for (const key of ['kerningLTR', 'kerningRTL', 'kerningVertical', 'kerningContext', 'kerning', 'vertKerning']) if (k[key] && !d[key]) d[key] = k[key]; }
  const note = read('note.md'); if (note && !d.note) d.note = note;
  /* UIState.plist: Texte der offenen Edit-Reiter (displayStrings) → beim Öffnen wieder als Reiter */
  try { const ui = read('UIState.plist'); const u = ui ? parsePlist(ui) : null; if (u && Array.isArray(u.displayStrings) && !d.DisplayStrings) d.DisplayStrings = u.displayStrings; } catch (e) { /* */ }
  const fea = (list('features') || []).filter((n) => /\.fea$/i.test(n));
  if (fea.length && !(d.features || d.classes || d.featurePrefixes)) {
    d.classes = []; d.featurePrefixes = []; d.features = [];
    for (const f of fea) {
      const code = read('features/' + f) || ''; const stem = f.replace(/\.fea$/i, '').replace(/\.\d+$/, '');
      if (stem[0] === '@') d.classes.push({ name: stem.slice(1), code });
      else if (stem[0] === '_') d.featurePrefixes.push({ name: stem.slice(1), code });
      else d.features.push({ tag: stem, code });
    }
  }
  return d;
}
export function parseGlyphsFile(text, opts = {}) {
  const d = typeof text === 'string' ? parsePlist(text) : text;
  const warnings = [];
  STROKE_FMT = +d['.formatVersion'] || 2; const srcFormat = Math.min(4, +d['.formatVersion'] || 2); /* Handbuch: ältere Dateien bleiben in ihrem Format (kompatibler Modus) */
  if (+d['.formatVersion'] >= 4) { upgradeV4(d, warnings); warnings.push('Datei im Glyphs-4-Format gelesen.'); }
  const v3 = +d['.formatVersion'] === 3;
  if (!v3) for (const g of d.glyphs || []) for (const L of g.layers || []) { if (L.attr || L.name == null) continue; const nm = String(L.name).trim(); let m; /* Glyphs 2: Sonderebenen nur am Namen erkennbar */
    if (nm === 'svg') L.attr = { svg: 1 }; else if ((m = /^iColor\s+(\d+)$/.exec(nm))) L.attr = { sbixSize: +m[1] }; else if (nm === 'Color') L.attr = { color: 1 }; }
  if (!v3) warnings.push('Datei im Glyphs-2-Format: wird so gut wie möglich gelesen. Am besten in Glyphs 3 einmal neu speichern.');
  const v2name = (m) => [m.weight, m.width, m.custom].filter((x) => x && x !== 'Regular' && x !== 'Medium (normal)').join(' ') || (m.weight || 'Regular');
  const masters = (d.fontMaster || []).map((m, i) => ({ id: m.id, name: m.name || v2name(m), raw: m }));
  { const seen = {}; for (const m of masters) { if (seen[m.name]) m.name += ' ' + (++seen[m.name]); else seen[m.name] = 1; } }
  const metricDefs = d.metrics || [];
  const mv = (m, type) => {
    if (v3) { let idx = metricDefs.findIndex((x) => (x.type || x.name) === type && !x.filter); if (idx < 0) idx = metricDefs.findIndex((x) => (x.type || x.name) === type); if (idx < 0) return undefined; if (!m.raw.metricValues) return undefined; const st = m.raw.metricValues[idx] || {}; return { pos: +st.pos || 0, over: +st.over || 0 }; }
    const map = { ascender: 'ascender', 'cap height': 'capHeight', 'x-height': 'xHeight', descender: 'descender' };
    return m.raw[map[type]] !== undefined ? { pos: +m.raw[map[type]], over: 0 } : undefined;
  };
  const first = masters[0] || { raw: {} };
  const val = (t, def) => { const r = mv(first, t); return r ? r.pos : def; };
  const prop1 = (key) => { const p = (d.properties || []).find((x) => x.key === key); if (!p) return ''; if (p.value !== undefined) return String(p.value); const vs = p.values || []; const dv = vs.find((x) => x.language === 'dflt') || vs[0]; return dv ? String(dv.value) : ''; };
  const ud = (d.userData || {})['de.glyphswerkstatt'] || {};
  const project = Object.assign({}, DEFAULT_PROJECT, {
    fileFormat: srcFormat,
    familyName: d.familyName || 'Unbenannt', unitsPerEm: +d.unitsPerEm || 1000,
    version: (d.versionMajor || 1) + '.' + String(d.versionMinor || 0).padStart(3, '0'),
    ascender: val('ascender', 800) || 800, descender: val('descender', -200), capHeight: val('cap height', 700), xHeight: val('x-height', 500),
    italicAngle: val('italic angle', 0),
    designer: prop1('designers') || d.designer || '', designerURL: prop1('designerURL') || d.designerURL || '',
    manufacturer: prop1('manufacturers') || d.manufacturer || '', copyright: prop1('copyrights') || d.copyright || '', license: prop1('licenses') || '',
    props: JSON.parse(JSON.stringify(d.properties || [])),
    metricsMode: 'sidebearings', glyphSettings: {}, kerning: [], instances: [], masters: [],
    autoComposites: false, // Glyphs legt beim Export keine fehlenden Akzentbuchstaben an
  }, ud);
  const asc = mv(first, 'ascender'); if (asc && asc.over) project.overshoot = Math.abs(asc.over);
  if (!v3 && first.raw.alignmentZones && first.raw.alignmentZones.length) { const z = String(first.raw.alignmentZones[0]).replace(/[{}]/g, '').split(','); if (+z[1]) project.overshoot = Math.abs(+z[1]); }
  // Achsen (Glyphs 3: axes; Glyphs 2: Parameter „Axes“ bzw. Gewicht/Breite/Eigene)
  const cpF = (name) => ((d.customParameters || []).find((x) => x.name === name && !x.disabled) || {}).value;
  const V2M = ['weightValue', 'widthValue', 'customValue', 'customValue1', 'customValue2', 'customValue3'], V2D = [100, 100, 0, 0, 0, 0];
  let axes = (d.axes || []).map((a) => (a.hidden ? { name: a.name || 'Weight', tag: a.tag || 'wght', hidden: true } : { name: a.name || 'Weight', tag: a.tag || 'wght' }));
  if (!v3 && !axes.length) {
    const ap = cpF('Axes');
    if (ap && ap.length) axes = ap.map((a) => ({ name: a.Name || a.name || 'Weight', tag: a.Tag || a.tag || 'wght' }));
    else { axes = [{ name: 'Weight', tag: 'wght' }]; const wv = new Set(masters.map((m) => +(m.raw.widthValue ?? 100))); if (wv.size > 1) axes.push({ name: 'Width', tag: 'wdth' }); const cv = new Set(masters.map((m) => +(m.raw.customValue ?? 0))); if (cv.size > 1) axes.push({ name: cpF('Custom') || 'Custom', tag: 'XXXX' }); }
  }
  const masterLocs = (m) => axes.map((a, ai) => { const av = (m.raw.axesValues || [])[ai]; if (av !== undefined) return +av; if (!v3) { const k = axes.length === (d.axes || []).length || cpF('Axes') ? V2M[ai] : ['weightValue', 'widthValue', 'customValue'][['wght', 'wdth', 'XXXX'].indexOf(a.tag)] || V2M[ai]; return m.raw[k] !== undefined ? +m.raw[k] : V2D[V2M.indexOf(k)]; } return 0; });
  if (axes.length) project.axes = axes, project.axisName = axes[0].name;
  { const alias = !cpF('Variable Font Origin') && cpF('Variation Font Origin') ? 'Variation Font Origin' : null; /* ältere Schreibweise */ const vo = cpF(alias || 'Variable Font Origin'); const mo = vo && masters.find((m) => m.id === vo || m.name === vo); if (mo && mo !== masters[0]) { project.variableOrigin = mo.name; if (alias) project.variableOriginKey = alias; } }
  if (axes.length > 1) warnings.push('Mehrere Achsen (' + axes.map((a) => a.tag).join(', ') + '): Interpolation und variabler Font über alle Achsen.');
  if (masters.length > 1) project.masters = masters.map((m) => {
    const ml = masterLocs(m);
    const o = { name: m.name, loc: ml.length ? ml[0] : +((m.raw.axesValues || [])[0] !== undefined ? m.raw.axesValues[0] : m.raw.weightValue !== undefined ? m.raw.weightValue : 100) };
    if (axes.length > 1) o.locs = ml;
    { const al = (m.raw.customParameters || []).find((x) => x && x.name === 'Axis Location' && !x.disabled); const e = extOf(al); if (e) o.ext = e; } /* externe Koordinate je Achse (Glyphs 3 „Axis Location“) */
    for (const [t, k] of [['ascender', 'ascender'], ['cap height', 'capHeight'], ['x-height', 'xHeight'], ['descender', 'descender']]) { const r = mv(m, t); if (r && r.pos !== project[k]) o[k] = r.pos; }
    return o;
  });
  const masterById = Object.fromEntries(masters.map((m) => [m.id, m]));
  // Zahlwerte (Schriftinfo -> Zahlen) für Text-Tokens
  if (Array.isArray(d.numbers) && d.numbers.length) {
    project.numbers = d.numbers.map((x) => x.name).filter(Boolean);
    project.masters.forEach((pm, mi) => { const vals = (masters[mi] && masters[mi].raw.numberValues) || []; pm.numberValues = {}; project.numbers.forEach((nm, ni) => { if (vals[ni] !== undefined) pm.numberValues[nm] = +vals[ni]; }); });
    if (!project.masters.length && masters[0]) { const vals = masters[0].raw.numberValues || []; const nv = {}; project.numbers.forEach((nm, ni) => { if (vals[ni] !== undefined) nv[nm] = +vals[ni]; }); project.masterNumberValues = { [masters[0].name]: nv }; }
  }
  if (project.stdHidden) { for (const [k, vals] of Object.entries(project.stdHidden)) { if (!Array.isArray(vals)) continue; const has = (v) => v != null && v !== '' && !isNaN(+v); if (has(vals[0])) project[k] = +vals[0]; (project.masters || []).forEach((pm, i) => { if (has(vals[i + 1])) pm[k] = +vals[i + 1]; }); } delete project.stdHidden; } /* ausgeblendete Standardmetrik: Werte nur intern */
  // weitere Metriken (mit Namen, Filter oder eigenem Typ wie „topHeight“): Definition + Werte je Master bleiben erhalten
  if (v3 && metricDefs.length) {
    const STD = ['ascender', 'cap height', 'x-height', 'baseline', 'descender', 'italic angle'];
    const stdRow = new Set(); for (const t of STD) { if (metricDefs.some((x) => x && x.type === t && !x.filter && !x.name)) continue; const k = metricDefs.findIndex((x) => x && x.type === t); if (k >= 0) stdRow.add(k); } /* benannte/gefilterte Standardzeile ohne einfache Zeile gleichen Typs = die Standardmetrik selbst */
    { const KEY = { ascender: 'ascender', 'cap height': 'capHeight', 'x-height': 'xHeight', baseline: 'baseline', descender: 'descender', 'italic angle': 'italicAngle' }; const SM = Object.assign({}, project.stdMetricMeta || {}); for (const k of stdRow) { const x = metricDefs[k]; const me = Object.assign({}, SM[KEY[x.type]] || {}); delete me.name; delete me.filter; if (x.name) me.name = x.name; if (x.filter) me.filter = x.filter; if (Object.keys(me).length) SM[KEY[x.type]] = me; } if (Object.keys(SM).length) project.stdMetricMeta = SM; }
    const ex = metricDefs.map((x, k) => [x, k]).filter(([x, k]) => x && !stdRow.has(k) && (x.filter || x.name || !STD.includes(x.type)));
    if (ex.length) {
      project.extraMetrics = ex.map(([x]) => Object.assign({}, x.type ? { type: x.type } : {}, x.name ? { name: x.name } : {}, x.filter ? { filter: x.filter } : {}));
      const valsOf = (m) => ex.map(([, k]) => { const st = (m.raw.metricValues || [])[k] || {}; const o = {}; if (st.pos) o.pos = +st.pos; if (st.over) o.over = +st.over; return o; });
      project.masters.forEach((pm, mi) => { if (masters[mi]) pm.extraMetricValues = valsOf(masters[mi]); });
      if (!project.masters.length && masters[0]) project.masterExtraMetricValues = { [masters[0].name]: valsOf(masters[0]) };
    }
  }
  if (!v3 && !(d.stems || []).length && masters.some((m) => (m.raw.horizontalStems || []).length || (m.raw.verticalStems || []).length)) { /* Glyphs 2: horizontalStems/verticalStems je Master → Stammliste */
    const nh = Math.max(0, ...masters.map((m) => (m.raw.horizontalStems || []).length)), nv = Math.max(0, ...masters.map((m) => (m.raw.verticalStems || []).length));
    d.stems = [...Array.from({ length: nh }, (_, i) => ({ name: 'Horizontal' + (nh > 1 ? ' ' + (i + 1) : ''), horizontal: 1 })), ...Array.from({ length: nv }, (_, i) => ({ name: 'Vertical' + (nv > 1 ? ' ' + (i + 1) : '') }))];
    for (const m of masters) m.raw.stemValues = [...Array.from({ length: nh }, (_, i) => +((m.raw.horizontalStems || [])[i] || 0)), ...Array.from({ length: nv }, (_, i) => +((m.raw.verticalStems || [])[i] || 0))]; }
  if ((d.stems || []).length) { // alle Stämme (Schriftinfo › Masters › Stems) mit Werten je Master; stemH/stemV = jeweils der erste
    project.stemDefs = d.stems.map((st) => Object.assign({ name: st.name || 'Stem', horizontal: !!+st.horizontal }, st.filter != null ? { filter: st.filter } : {}));
    if (masters.length > 1) project.masters.forEach((pm, mi) => { pm.stemValues = ((masters[mi].raw.stemValues) || []).map((v) => +v); });
    else project.stemValues = ((first.raw.stemValues) || []).map((v) => +v);
  }
  (d.stems || []).forEach((st, si) => {
    const k = st.horizontal ? 'stemH' : 'stemV';
    if (masters.length > 1) project.masters.forEach((pm, mi) => { const v = ((masters[mi].raw.stemValues) || [])[si]; if (v !== undefined && pm[k] === undefined) pm[k] = +v; });
    const v0 = ((first.raw.stemValues) || [])[si]; if (v0 !== undefined && project[k] === undefined) project[k] = +v0;
  });
  const cp = (list, name) => ((list || []).find((x) => x.name === name && !x.disabled) || {}).value;
  const go = cp(d.customParameters, 'glyphOrder'); if (go) project.glyphOrder = go.slice();
  if (d.settings && d.settings.disablesAutomaticAlignment) project.autoAlign = false;
  // Ductus Schriftinfo: Notiz, Datum, weitere Einstellungen, übrige Custom Parameters
  if (d.note) project.note = String(d.note);
  if (d.date) project.date = String(d.date);
  { const st = d.settings || {}; if (st.gridSubDivision !== undefined) project.gridSubdivision = +st.gridSubDivision; if (st.keyboardIncrement !== undefined) project.nudgeStep = +st.keyboardIncrement; if (st.keyboardIncrementBig !== undefined) project.shiftStep = +st.keyboardIncrementBig; if (st.keyboardIncrementHuge !== undefined) project.bigStep = +st.keyboardIncrementHuge; if (st.disablesNiceNames) project.productionNames = true; if (st.fontType) project.fontType = String(st.fontType); if (st.previewRemoveOverlap) project.previewRemoveOverlap = true; }
  { const known = new Set(['glyphOrder', 'fsType', 'Use Typo Metrics', 'Variable Font Origin', ...(project.variableOriginKey ? ['Variation Font Origin'] : []), 'Grid Spacing', 'vendorID', 'TTFAutohint options', 'Export SVG Table']); const rest = (d.customParameters || []).filter((x) => x && x.name && !known.has(x.name)); if (rest.length) project.customParams = rest.map((x) => { const o = { name: x.name, value: x.value }; if (x.disabled) o.disabled = true; return o; }); }
  if (d.settings && d.settings.keepAlternatesTogether) project.keepAlternatesNext = true;
  if (d.settings && d.settings.gridLength !== undefined) project.gridSpacing = +d.settings.gridLength;
  else if (cp(d.customParameters, 'Grid Spacing') !== undefined) project.gridSpacing = +cp(d.customParameters, 'Grid Spacing');
  // Vertikale Metriken & Co. (Master-Parameter), Hersteller-ID, Einbettung, Use Typo Metrics
  for (const k of VMETRIC_KEYS) {
    const vals = masters.map((m) => cp(m.raw.customParameters, k));
    if (vals.every((v) => v === undefined)) continue;
    if (masters.length > 1 && project.masters) project.masters.forEach((pm, i) => { if (vals[i] !== undefined) pm[k] = +vals[i]; });
    if (vals[0] !== undefined) project[k] = +vals[0];
  }
  const vend = prop1('vendorID') || cp(d.customParameters, 'vendorID'); if (vend) project.vendorID = String(vend);
  const fst = cp(d.customParameters, 'fsType'); if (fst !== undefined) project.fsType = [].concat(fst).reduce((a, b) => a | (1 << +b), 0);
  const utm = cp(d.customParameters, 'Use Typo Metrics'); if (utm !== undefined) project.useTypoMetrics = !!+utm;

  // Glyphen: erst Rohdaten je Master sammeln, dann Komponenten auflösen
  const gmap = {};
  for (const g of d.glyphs || []) gmap[g.glyphname] = g;
  // Glyphs 2: reine Verschiebungen ("transform = {1, 0, 0, 1, x, y}") wie Glyphs 3 als pos behandeln
  for (const g of d.glyphs || []) for (const L of g.layers || []) for (const c of L.components || []) {
    if (!c.transform) continue;
    const t = String(c.transform).replace(/[{}]/g, '').split(',').map(Number);
    if (t[0] === 1 && t[1] === 0 && t[2] === 0 && t[3] === 1) { c.pos = [t[4], t[5]]; delete c.transform; }
  }
  const layerOf = (g, mid) => (g.layers || []).find((l) => (l.layerId === mid) && !l.associatedMasterId) || null;
  const otherLayers = { brace: 0, bracket: 0, other: 0 };
  // Brace-/Bracket-Ebenen (Glyphs 2 und 3) erkennen
  const specialOf = (L) => {
    if (!L.associatedMasterId) return null;
    const nm = String(L.name || ''); const at = L.attr || {};
    if (at.coordinates && at.axisRules) { const r = specialOf({ ...L, name: nm.replace(/\{[^}]*\}/g, ''), attr: { ...at, coordinates: undefined } }); if (r && r.kind === 'bracket') { r.brace = [].concat(at.coordinates).map(Number); return r; } } /* Wechsel- und zugleich Zwischen-Ebene */
    if (at.coordinates || /\{/.test(nm)) { const cs = at.coordinates ? [].concat(at.coordinates).map(Number) : ((/\{([^}]*)\}/.exec(nm) || [])[1] || '').split(',').map((x) => parseFloat(x)); const c = cs[0]; return isNaN(c) ? null : { kind: 'brace', loc: c, locs: cs.filter((x) => !isNaN(x)) }; }
    if (at.axisRules || /[\[\]]\s*-?\d/.test(nm)) {
      let min = null, max = null;
      if (at.axisRules) {
        const rs = [].concat(at.axisRules); const r = rs[0] || {}; if (r.min !== undefined) min = +r.min; if (r.max !== undefined) max = +r.max;
        if (axes.length > 1 && rs.slice(1).some((x) => x && (x.min !== undefined || x.max !== undefined))) return { kind: 'bracket', min, max, rules: rs.map((x, i) => ({ tag: (axes[i] || {}).tag || 'wght', min: x && x.min !== undefined ? +x.min : null, max: x && x.max !== undefined ? +x.max : null })).filter((x) => x.min != null || x.max != null) };
      }
      else { let mm = /\[\s*(-?[\d.]+)\s*\]/.exec(nm); if (mm) min = +mm[1]; mm = /\]\s*(-?[\d.]+)\s*\]/.exec(nm); if (mm) max = +mm[1]; }
      return { kind: 'bracket', min, max };
    }
    return null;
  };
  const fmtNum = (v) => String(Math.round(v * 1000) / 1000);
  const braceFull = (sp, masterName) => { const l = (sp.locs || [sp.loc]).slice(); if (axes.length > 1) { const mm = masters.find((x) => x.name === masterName); const ml = mm ? masterLocs(mm) : []; while (l.length < axes.length) l.push(ml[l.length] !== undefined ? ml[l.length] : 0); } return l; };
  const specialKey = (sp, masterName) => sp.kind === 'brace' ? '{' + (axes.length > 1 ? braceFull(sp, masterName).map(fmtNum).join(', ') : fmtNum(sp.loc)) + '}' : masterName + (sp.brace ? ' {' + braceFull({ locs: sp.brace }, masterName).map(fmtNum).join(', ') + '}' : '') + ' [' + (sp.rules ? sp.rules.map((r) => r.tag.trim() + ' ' + (r.min != null ? fmtNum(r.min) : '') + (r.max != null ? '‹' + fmtNum(r.max) : '')).join('; ') : (sp.min != null ? fmtNum(sp.min) : '') + (sp.max != null ? '‹' + fmtNum(sp.max) : '')) + ']';
  const sameSpecial = (a, b) => a && b && a.kind === b.kind && (a.kind === 'brace' ? (a.locs || [a.loc]).join() === (b.locs || [b.loc]).join() : a.min === b.min && a.max === b.max && JSON.stringify(a.rules || null) === JSON.stringify(b.rules || null) && JSON.stringify(a.brace || null) === JSON.stringify(b.brace || null));
  // sel: Glyphe -> Ebene (Master-Ebene oder passende Brace-/Bracket-Ebene)
  const selFor = (mid, sp) => (gg) => {
    if (sp) { const L = (gg.layers || []).find((l) => l.associatedMasterId === mid && sameSpecial(specialOf(l), sp)) || (sp.kind === 'brace' && (gg.layers || []).find((l) => l.associatedMasterId && sameSpecial(specialOf(l), sp))); if (L) return L; }
    return layerOf(gg, mid);
  };
  // Smart Components: Pol-Ebenen der Teil-Glyphe (partSelection 1 = unten, 2 = oben) je Master,
  // Interpolation wie ein kleiner Designspace (Glyphs-Handbuch „Smart Components“)
  const poleOf = (L) => L.partSelection || (L.userData && L.userData.PartSelection) || null;
  const smartContours = (ref, sel, piece, depth) => {
    const axes = ref.partsSettings || ref.partSettings || [];
    if (!axes.length) return null;
    const base = sel(ref); if (!base) return null;
    const mid = base.associatedMasterId || base.layerId;
    const poles = (ref.layers || []).filter((l) => l !== base && (l.associatedMasterId || l.layerId) === mid && poleOf(l) && Object.keys(poleOf(l)).length);
    if (!poles.length) return null;
    const bp = poleOf(base) || {};
    const loc = (l) => { const o = {}; const pm = poleOf(l) || {}; for (const ax of axes) { const bv = +(bp[ax.name] || 2), cv = +(pm[ax.name] || bv); o[ax.name] = cv === bv ? 0 : bv === 1 ? 1 : -1; } return o; };
    const msel = selFor(mid, null); const geo = (L) => resolveShapes(ref, (gg) => (gg === ref ? L : msel(gg)), depth + 1, null).contours;
    const layers = [base].concat(poles).map((L) => ({ loc: loc(L), c: geo(L) }));
    const sig = (cs) => cs.map((c) => c.pts.length).join(',');
    if (layers.some((x) => sig(x.c) !== sig(layers[0].c))) { warnings.push('Smart Component „' + ref.glyphname + '“: Pol-Ebenen nicht kompatibel, ohne Anpassung gelesen.'); return null; }
    // Normierte Lage der Komponente
    const x = {};
    for (const ax of axes) {
      const bot = +ax.bottomValue || 0, top = +ax.topValue || 0, def = +(bp[ax.name] || 2) === 1 ? bot : top;
      const v = piece[ax.name] !== undefined ? +piece[ax.name] : def;
      x[ax.name] = v === def ? 0 : v < def ? (v - def) / ((def - bot) || (top - def) || 1) : (v - def) / ((top - def) || (def - bot) || 1);
    }
    // Stützstellen: Basis + Deltas, Reihenfolge nach Anzahl beteiligter Achsen (wie fontTools VariationModel)
    const names = axes.map((a) => a.name);
    const nz = (l) => names.filter((n) => l.loc[n] !== 0);
    const others = layers.slice(1).sort((a, b) => nz(a).length - nz(b).length);
    const sideHas = (n, sign) => layers.some((l) => Math.sign(l.loc[n]) === sign);
    const scalar = (sup, at, extrap) => { let w = 1; for (const n of nz(sup)) { const v = sup.loc[n], u = at[n]; if (u === 0) return 0; if (Math.sign(u) !== Math.sign(v)) { if (extrap && !sideHas(n, Math.sign(u))) w *= u / v; else return 0; } else if (Math.abs(u) > Math.abs(v)) w *= extrap ? u / v : 1; else w *= u / v; } return w; };
    const flat = (cs) => cs.flatMap((c) => c.pts.flatMap((q) => [q.a[0], q.a[1], q.l[0], q.l[1], q.r[0], q.r[1]]));
    const B = flat(layers[0].c); const deltas = [];
    for (const l of others) { const v = flat(l.c).map((t, i) => t - B[i]); for (const d of deltas) { const w = scalar(d.l, l.loc, false); if (w) for (let i = 0; i < v.length; i++) v[i] -= w * d.v[i]; } deltas.push({ l, v }); }
    const out = B.slice(); for (const d of deltas) { const w = scalar(d.l, x, true); if (w) for (let i = 0; i < out.length; i++) out[i] += w * d.v[i]; }
    let k = 0; return layers[0].c.map((c) => ({ ...c, pts: c.pts.map(() => { const q = { a: [out[k], out[k + 1]], l: [out[k + 2], out[k + 3]], r: [out[k + 4], out[k + 5]] }; k += 6; return q; }) }));
  };
  const pairOf = (v) => (Array.isArray(v) ? v.map(Number) : String(v || '').replace(/[{}()]/g, '').split(',').map((x) => +x.trim()));
  const nodesOf = (sh) => (sh.nodes || []).map((nd) => { if (typeof nd === 'string') { const q = nd.trim().split(/\s+/); const V2 = { LINE: 'l', CURVE: 'c', OFFCURVE: 'o', QCURVE: 'q' }; return { x: +q[0], y: +q[1], t: (V2[q[2]] || 'l') + (q[3] === 'SMOOTH' ? 's' : '') }; } return { x: +nd[0], y: +nd[1], t: String(nd[2] || 'l') }; });
  const isClosed = (sh) => !(sh.closed === 0 || sh.closed === false);
  const openNodesToPts = (ns) => { const pts = []; let pend = []; for (const q of ns) { if (q.t[0] === 'o') { pend.push([q.x, q.y]); continue; } const a = [q.x, q.y], p = { a, l: a.slice(), r: a.slice() }; if (pend.length && pts.length) { pts[pts.length - 1].r = pend[0]; p.l = pend[pend.length - 1]; } pts.push(p); pend = []; } return pts; };
  let cornerCount = 0; const cornerGlyphs = new Set();
  let capCount = 0;
  let segCount = 0, brushCount = 0;
  const applyCornersToShapes = (g, L, shapes, hints, sel, capHints = [], segHints = [], brushHints = []) => {
    const pathIdxOfShape = {}; let k = 0; shapes.forEach((sh, i) => { if (sh.nodes) pathIdxOfShape[i] = k++; });
    const pathShapes = shapes.filter((sh) => sh.nodes);
    const ufo = pathShapes.map((sh) => { const u = glyphsNodesToUfo(nodesOf(sh), isClosed(sh)); if (!isClosed(sh)) u.closed = false; return u; });
    const corners = hints.map((h) => { const o = pairOf(h.origin || [0, 0]); const pi = L.shapes ? pathIdxOfShape[o[0]] : o[0]; return { name: h.name, pathIndex: pi === undefined ? -1 : pi, nodeIndex: o[1] || 0, alignment: +h.options || 0, scale: h.scale ? pairOf(h.scale) : null }; });
    // Kappen: Zielknoten vor dem Ansetzen der Ecken festhalten (Indizes beziehen sich auf den Originalpfad)
    const caps = capHints.map((h) => { const o = pairOf(h.origin || [0, 0]); const pi = L.shapes ? pathIdxOfShape[o[0]] : o[0]; const path = ufo[pi]; const tg = h.target != null && h.target !== '' ? pairOf(h.target) : null;
      const c = { name: h.name, pathIndex: pi === undefined ? -1 : pi, nodeIndex: o[1] || 0, scale: h.scale ? pairOf(h.scale) : null, fit: (+h.options & 2) !== 0 || (+h.options & 1) !== 0, align: h.alignment != null ? +h.alignment : 4 };
      if (path) { c.n1 = path[(c.nodeIndex + 1) % path.length]; if (tg && tg[0] === o[0]) c.n2 = path[(tg[1] + 1) % path.length]; }
      return c; });
    const getCorner = (name) => {
      const cg = gmap[name]; if (!cg) return null; const CL = sel(cg); if (!CL) return null;
      const cs = (CL.shapes || CL.paths || []).filter((x) => x.nodes);
      const anchors = {}; for (const a of CL.anchors || []) { const p = a.pos || pairOf(a.position || '{0,0}'); anchors[a.name] = [+p[0], +p[1]]; }
      return { paths: cs.map((x) => { const u = glyphsNodesToUfo(nodesOf(x), isClosed(x)); if (!isClosed(x)) u.closed = false; return u; }), anchors };
    };
    // Segment-Komponenten und Pinsel: Knoten vor allen Änderungen festhalten (Indizes beziehen sich auf den Originalpfad)
    const tgOf = (h) => { const t = h.target; if (Array.isArray(t)) return t.map(Number); if (typeof t === 'string' && /^\s*[({]?\s*-?\d/.test(t)) return pairOf(t); return null; };
    const nodeAt = (pi, ni) => { const path = ufo[pi]; if (!path) return null; return path.closed === false ? path[ni] : path[(ni + 1) % path.length]; };
    const segs = segHints.map((h) => { const o = pairOf(h.origin || [0, 0]); const pi = L.shapes ? pathIdxOfShape[o[0]] : o[0]; const tg = tgOf(h);
      return { name: h.name, pathIndex: pi === undefined ? -1 : pi, n1: nodeAt(pi, o[1] || 0), n2: tg && tg[0] === o[0] ? nodeAt(pi, tg[1]) : null, scaleY: h.scale ? pairOf(h.scale)[1] || 1 : 1 }; });
    const brushes = brushHints.map((h) => { const o = pairOf(h.origin || [0, 0]); const pi = L.shapes ? pathIdxOfShape[o[0]] : o[0]; const tg = tgOf(h);
      const b = { name: h.name, pathIndex: pi === undefined ? -1 : pi, scaleY: h.scale ? pairOf(h.scale)[1] || 1 : 1 };
      if (tg && tg[0] === o[0] && tg[1] !== o[1]) { b.from = nodeAt(pi, Math.min(o[1], tg[1])); b.to = nodeAt(pi, Math.max(o[1], tg[1])); }
      return b; });
    const n = corners.length ? applyCornerComponents(ufo, corners, getCorner, (w) => warnings.push('„' + g.glyphname + '“: ' + w), eraseOpenCornersUfo) : 0;
    const nc = caps.length ? applyCapComponents(ufo, caps, getCorner, (w) => warnings.push('„' + g.glyphname + '“: ' + w)) : 0;
    capCount += nc;
    const warnG = (w) => warnings.push('„' + g.glyphname + '“: ' + w);
    const ns = segs.length ? applySegmentComponents(ufo, segs, getCorner, warnG) : 0;
    const nb = brushes.length ? applyBrushes(ufo, brushes, getCorner, warnG) : 0;
    segCount += ns; brushCount += nb;
    if (n || nc || ns || nb) cornerGlyphs.add(g.glyphname);
    cornerCount += n;
    let pi = 0; const out = shapes.map((sh) => { if (!sh.nodes) return sh; const u = ufo[pi++]; const cl = u.closed === true ? true : isClosed(sh); return { ...sh, closed: cl ? 1 : 0, nodes: ufoToGlyphsNodes(u, cl).map((q) => [q.x, q.y, q.t]) }; });
    for (; pi < ufo.length; pi++) out.push({ closed: 1, nodes: ufoToGlyphsNodes(ufo[pi], true).map((q) => [q.x, q.y, q.t]) });
    return out;
  };
  // Farbpaletten (Custom Parameter „Color Palettes“): erste Palette als #rrggbb
  let usesColor = false;
  const palette0 = (() => {
    const pal = cp(d.customParameters, 'Color Palettes'); if (!pal || !pal.length) return [];
    const hex = (n) => ('0' + Math.max(0, Math.min(255, Math.round(+n))).toString(16)).slice(-2);
    return [].concat(pal[0]).map((c) => { const v = Array.isArray(c) ? c.map(Number) : String(c).replace(/[()]/g, '').split(',').map((x) => +x.trim()); const [r, g, b] = v.length <= 2 ? [v[0], v[0], v[0]] : v; return '#' + hex(r) + hex(g) + hex(b); });
  })();
  // Farbe aus Glyphs ((r,g,b,a) 0–255 oder (grau,a)) -> {hex, alpha}
  const glyphsColor = (c) => { if (c == null) return null; const v = (Array.isArray(c) ? c : String(c).replace(/[()]/g, '').split(',')).map(Number); const [r, g2, b, a] = v.length <= 2 ? [v[0], v[0], v[0], v.length > 1 ? v[1] : 255] : [v[0], v[1], v[2], v.length > 3 ? v[3] : 255]; const hx = (n) => ('0' + Math.max(0, Math.min(255, Math.round(n))).toString(16)).slice(-2); return { hex: '#' + hx(r) + hx(g2) + hx(b), alpha: Math.round((a / 255) * 1000) / 1000 }; };
  const boundsOf = (cs) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const c of cs) for (const q of c.pts) for (const p of [q.a, q.l, q.r]) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); } return isFinite(x0) ? { x0, y0, x1, y1 } : { x0: 0, y0: 0, x1: 0, y1: 0 }; };
  // Konturen einer Glyphs-3-Farbebene mit Füllungen; Komponenten nutzen die Farbebene der Komponenten-Glyphe (sonst Vordergrundfarbe)
  const colorLayerContours = (CLy, mid, tf, depth) => {
    if (depth > 8) return [];
    const shapes = CLy.shapes || [].concat(CLy.paths || [], CLy.components || []);
    const P = (x, y) => (tf ? tf(x, y) : [x, y]);
    // Verlaufs-Bezug: Begrenzung aller Pfade der Ebene (wie glyphsLib: layer.bounds)
    const own = shapes.filter((x) => x.nodes).map((x) => nodesToContour(x, tf, true)).filter(Boolean);
    const B = boundsOf(own); const out = [];
    for (const sh of shapes) {
      if (sh.nodes) {
        const at = sh.attr || {};
        let cs;
        if (+at.strokeWidth > 0 && !at.fillColor && !at.gradient) { const c = nodesToContour(sh, tf, true); cs = c ? strokeContour(c.pts, !c.open, { width: +at.strokeWidth, height: +at.strokeHeight || +at.strokeWidth, pos: 0, capStart: 0, capEnd: 0 }) : []; try { cs = removeOverlap(cs); } catch (e) { /* roh */ } }
        else { const c = nodesToContour(sh, tf); cs = c ? [c] : []; }
        const col = glyphsColor(at.fillColor || at.strokeColor) || { hex: '#000000', alpha: 1 };
        let gradient = null;
        if (at.gradient) {
          const G = at.gradient; const st = (G.start || [0, 0]).map(Number), en = (G.end || [1, 1]).map(Number);
          const W = B.x1 - B.x0, H = B.y1 - B.y0; const pt = (q) => [B.x0 + W * q[0], B.y0 + H * q[1]];
          const stops = (G.colors || []).map((x) => { const cc = glyphsColor(x[0]) || { hex: '#000000', alpha: 1 }; return { o: +x[1] || 0, color: cc.hex, alpha: cc.alpha }; });
          if (G.type === 'circle') { const cx = W * st[0], cy = H * st[1]; const r = Math.max(...[[0, 0], [W, 0], [0, H], [W, H]].map((q) => Math.hypot(q[0] - cx, q[1] - cy))); gradient = { type: 'radial', start: pt(st), r, stops }; }
          else gradient = { type: 'linear', start: pt(st), end: pt(en), stops };
        }
        for (const c of cs) out.push({ pts: c.pts, color: gradient ? (gradient.stops[0] || {}).color || '#000000' : col.hex, alpha: gradient ? undefined : col.alpha < 1 ? col.alpha : undefined, gradient: gradient || undefined });
      } else if (sh.ref || sh.name) {
        const ref = gmap[sh.ref || sh.name]; if (!ref) continue;
        const pos = sh.pos || [0, 0], sc = sh.scale || [1, 1], ang = (+sh.angle || 0) * Math.PI / 180;
        const ctf = (x, y) => { const sx = x * sc[0], sy = y * sc[1]; const p = [sx * Math.cos(ang) - sy * Math.sin(ang) + +pos[0], sx * Math.sin(ang) + sy * Math.cos(ang) + +pos[1]]; return tf ? tf(p[0], p[1]) : p; };
        const RC = (ref.layers || []).find((l) => (l.associatedMasterId || l.layerId) === mid && l.attr && +l.attr.color === 1);
        if (RC) out.push(...colorLayerContours(RC, mid, ctf, depth + 1));
        else { const rr = resolveShapes(ref, mid, depth + 1, ctf); for (const c of rr.contours) out.push({ ...c, color: '#000000' }); }
      }
    }
    void P; return out;
  };
  const smartOk = new Set(); const smartLiveParts = new Set();
  const resolveShapes = (g, sel, depth, tf) => {
    if (typeof sel === 'string') sel = selFor(sel, null);
    const L = sel(g); const res = { contours: [], open: 0 };
    if (!L || depth > 8) return res;
    let shapes = L.shapes || [].concat(L.paths || [], L.components || []);
    // Eck-Komponenten (Hints vom Typ „Corner“) zuerst auf die Pfade anwenden, wie beim Export aus Glyphs
    const cornerHints = (L.hints || []).filter((h) => String(h.type || '').toUpperCase() === 'CORNER' && h.name);
    const capHints = (L.hints || []).filter((h) => String(h.type || '').toUpperCase() === 'CAP' && h.name);
    const segHints = (L.hints || []).filter((h) => String(h.type || '').toUpperCase() === 'SEGMENT' && h.name);
    const brushHints = (L.hints || []).filter((h) => String(h.type || '').toUpperCase() === 'BRUSH' && h.name);
    if (cornerHints.length || capHints.length || segHints.length || brushHints.length) shapes = applyCornersToShapes(g, L, shapes, cornerHints, sel, capHints, segHints, brushHints);
    for (const sh of shapes) {
      if (sh.ref || sh.name && !sh.nodes) {
        const ref = gmap[sh.ref || sh.name]; if (!ref) { warnings.push('„' + g.glyphname + '“: Komponente „' + (sh.ref || sh.name) + '“ fehlt.'); continue; }
        const isSmart = (sh.piece && Object.keys(sh.piece).length) || (ref.partsSettings && ref.partsSettings.length);
        const pos = sh.pos || [0, 0], sc = sh.scale || [1, 1], ang = (+sh.angle || 0) * Math.PI / 180;
        // Reihenfolge wie Glyphs 3: skalieren, drehen (gegen den Uhrzeigersinn), schrägstellen, verschieben
        const sl = sh.slant || [0, 0], kx = Math.tan((+sl[0] || 0) * Math.PI / 180), ky = Math.tan((+sl[1] || 0) * Math.PI / 180);
        let ctf = (x, y) => { const sx = x * sc[0], sy = y * sc[1]; const rx = sx * Math.cos(ang) - sy * Math.sin(ang), ry = sx * Math.sin(ang) + sy * Math.cos(ang); return [rx + kx * ry + +pos[0], ky * rx + ry + +pos[1]]; };
        if (sh.transform) { const t = String(sh.transform).replace(/[{}]/g, '').split(',').map(Number); ctf = (x, y) => [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]]; }
        const fullTf = (x, y) => { const p = ctf(x, y); return tf ? tf(p[0], p[1]) : p; };
        if (isSmart) {
          const sm = smartContours(ref, sel, sh.piece || {}, depth);
          if (sm) { res.contours.push(...sm.map((c) => ({ ...c, pts: c.pts.map((q) => ({ a: fullTf(q.a[0], q.a[1]), l: fullTf(q.l[0], q.l[1]), r: fullTf(q.r[0], q.r[1]) })) }))); smartOk.add(g.glyphname); continue; }
          smart.add(g.glyphname);
        }
        const inner = resolveShapes(ref, sel, depth + 1, fullTf);
        res.contours.push(...inner.contours); res.open += inner.open;
      } else if (sh.attr && +sh.attr.mask === 1) {
        const c = nodesToContour(sh, tf); if (c) (res.masks = res.masks || []).push(c);
      } else if (sh.attr && +sh.attr.strokeWidth > 0) {
        const sc = strokedShapeContours(sh, tf); res.contours.push(...sc); res.stroked = (res.stroked || 0) + 1;
      } else {
        const c = nodesToContour(sh, tf);
        if (c) res.contours.push(c); else res.open++;
      }
    }
    // Masken (Glyphs 3) schneiden die übrigen Formen dieser Ebene aus
    if (res.masks && res.masks.length) { res.contours = subtractContours(res.contours, res.masks); res.masked = true; delete res.masks; }
    return res;
  };
  const raws = [], compOnly = [], stored = {}, smart = new Set();
  const LW = (L) => (L && L.width !== undefined ? +L.width || 0 : 600); // fehlende Breite = 600 (Glyphs-Standard)
  const linkOf = {};
  for (const m of masters) {
    const cps = m.raw.customParameters || [];
    const lw = cps.find((c) => c.name === 'Link Metrics With Master'), lf = cps.find((c) => c.name === 'Link Metrics With First Master' && +c.value);
    if (lf && m !== masters[0]) linkOf[m.name] = masters[0].name;
    else if (lw) { const t = masters.find((x) => x.id === lw.value || x.name === lw.value || x.raw.custom === lw.value); if (t && t !== m) linkOf[m.name] = t.name; }
  }
  const COLORS_BY_INDEX = COLOR_KEYS;
  for (const g of d.glyphs || []) {
    const name = g.glyphname;
    const s = {};
    if (g.kernLeft || g.leftKerningGroup) s.leftGroup = g.kernLeft || g.leftKerningGroup;
    if (g.kernRight || g.rightKerningGroup) s.rightGroup = g.kernRight || g.rightKerningGroup;
    if (g.kernTop || g.topKerningGroup) s.topGroup = g.kernTop || g.topKerningGroup; if (g.kernBottom || g.bottomKerningGroup) s.bottomGroup = g.kernBottom || g.bottomKerningGroup;
    const ml = keyFromGlyphs(g.metricLeft || g.leftMetricsKey), mr = keyFromGlyphs(g.metricRight || g.rightMetricsKey), mw = keyFromGlyphs(g.metricWidth || g.widthMetricsKey);
    if (g.color !== undefined && typeof g.color === 'number' && COLORS_BY_INDEX[g.color]) s.color = COLORS_BY_INDEX[g.color];
    if (g.export === 0 || g.export === false) s.export = false; else if ((g.export === 1 || g.export === true || g.export === '1') && String(g.glyphname || '').startsWith('_')) s.export = true;
    if (g.note) s.note = g.note;
    if (+g.locked) s.locked = 1;
    if (g.tags) s.tags = g.tags.join(' ');
    if (g.production) s.productionName = g.production;
    if (g.category) s.category = g.category;
    if (g.subCategory) s.subCategory = g.subCategory;
    if (g.case) s.case = g.case;
    if (g.sortName) s.sortName = String(g.sortName); if (g.sortNameKeep) s.sortNameKeep = String(g.sortNameKeep); if (g.direction) s.direction = String(g.direction); if (g.lastChange) s.lastChange = String(g.lastChange); /* Sortiername, Schreibrichtung, Änderungsdatum */
    const uni = g.unicode;
    const us = (Array.isArray(uni) ? uni : uni !== undefined ? [uni] : []).flatMap((u) => (typeof u === 'string' ? u.split(/\s*,\s*/).filter(Boolean) : [u]));
    // Glyphs 3: Dezimalzahlen; Glyphs 2: hexadezimal
    const hex = us.map((u) => (typeof u === 'number' ? (v3 ? u : parseInt(String(u), 16)) : parseInt(String(u), v3 && /^\d+$/.test(String(u)) ? 10 : 16))).filter((u) => !isNaN(u));
    const auto = charFromName(name);
    const extra = hex.filter((u) => !(auto && !name.includes('.') && auto.codePointAt(0) === u));
    if (extra.length) s.unicode = extra.map((u) => u.toString(16).toUpperCase().padStart(4, '0')).join(' ');
    const layers = {}; let width0 = null;
    s.masterMetrics = {};
    // Nur Komponenten (ohne Drehung/Skalierung) -> als Komponenten behalten, nicht zeichnen (wie in Glyphs)
    const hasSpecial = (g.layers || []).some((l) => l.associatedMasterId && specialOf(l));
    const usesSmart = (g.layers || []).some((l) => (l.shapes || l.components || []).some((x) => { const rn = x.ref || (!x.nodes && x.name); return rn && gmap[rn] && (gmap[rn].partsSettings || []).length; }));
    // Farbebenen mit eigener Komponenten-Lage: als Umrisse übernehmen, damit jede Farbe ihre gespeicherte Position behält
    const hasColorLayers = (g.layers || []).some((l) => l.attr && +l.attr.color === 1) || (palette0.length && (g.layers || []).some((l) => (l.attr && l.attr.colorPalette !== undefined) || /^Color\s+(\d+|\*)$/.test(String(l.name || ''))));
    // Smart Components bleiben live (verstellbar), wenn die Teil-Glyphen selbst nur aus Pfaden bestehen
    const pureSmartPart = (gg) => masters.every((m) => { const L = layerOf(gg, m.id); return !L || (L.shapes || [].concat(L.paths || [], L.components || [])).every((x) => x.nodes); });
    const smartLive = usesSmart && opts.liveSmart !== false && (g.layers || []).every((l) => (l.shapes || l.components || []).every((x) => { const rn = x.ref || (!x.nodes && x.name); return !rn || !gmap[rn] || !(gmap[rn].partsSettings || []).length || pureSmartPart(gmap[rn]); }));
    const onlyComps = !hasSpecial && (!usesSmart || smartLive) && !hasColorLayers && masters.every((m) => { const L = layerOf(g, m.id); const sh = L ? (L.shapes || [].concat(L.paths || [], L.components || [])) : [];
      return L && sh.length && sh.every((x) => (x.ref || (x.name && !x.nodes)) && !x.transform && !(x.slant && (+x.slant[0] || +x.slant[1])) && gmap[x.ref || x.name]); });
    if (onlyComps) {
      s.components = {};
      for (const m of masters) { const L = layerOf(g, m.id); s.components[m.name] = (L.shapes || [].concat(L.paths || [], L.components || [])).map((x) => { const c = { ref: x.ref || x.name, x: +((x.pos || [])[0] || 0), y: +((x.pos || [])[1] || 0) }; if (x.piece && Object.keys(x.piece).length) c.piece = Object.fromEntries(Object.entries(x.piece).map(([k, v]) => [k, +v])); if (+x.angle) c.angle = +x.angle; if (x.scale && (+x.scale[0] !== 1 || +x.scale[1] !== 1)) { c.sx = +x.scale[0]; c.sy = +x.scale[1]; } return c; }); }
      // Nicht automatisch ausgerichtet (Breite weicht von der Basisglyphe ab oder Basis verschoben): Lage und Breite wie gespeichert
      let manual = false;
      for (const m of masters) { const L = layerOf(g, m.id); const c0 = s.components[m.name][0]; const BL = layerOf(gmap[c0.ref], m.id);
        const al = (L.shapes || L.components || [])[0] || {};
        if (al.alignment === -1 || c0.x || c0.y || (BL && Math.round(LW(BL)) !== Math.round(LW(L)))) manual = true; }
      if (manual) { s.mode = 'components'; s.compWidth = {}; for (const m of masters) s.compWidth[m.name] = LW(layerOf(g, m.id)); for (const m in linkOf) if (s.compWidth[linkOf[m]] !== undefined) s.compWidth[m] = s.compWidth[linkOf[m]]; }
    }
    masters.forEach((m, mi) => {
      const L = layerOf(g, m.id); if (!L) return;
      const r = resolveShapes(g, m.id, 0, null);
      // Farbebenen (Glyphs: „Color Palette“-Ebenen, attr.colorPalette bzw. Glyphs 2 „Color N“): Konturen in Palettenfarben
      const colLayers = (g.layers || []).filter((l) => l.associatedMasterId === m.id && ((l.attr && l.attr.colorPalette !== undefined) || /^Color\s+\d+$/.test(String(l.name || '')) || /^Color\s+\*$/.test(String(l.name || ''))));
      if (colLayers.length && palette0.length) {
        const cc = [];
        for (const CLy of colLayers) {
          let idx = CLy.attr && CLy.attr.colorPalette !== undefined ? CLy.attr.colorPalette : (/^Color\s+(\d+)$/.exec(String(CLy.name)) || [])[1];
          idx = idx === '*' || idx === undefined ? 0xFFFF : +idx;
          const col = idx === 0xFFFF ? '#000000' : palette0[idx] || '#000000';
          // Komponenten in Farbebenen nutzen die Farbebene mit derselben Palettenfarbe der Komponenten-Glyphe (wie Glyphs)
          const colOf = (gg) => (gg.layers || []).find((l) => l.associatedMasterId === m.id && ((l.attr && l.attr.colorPalette !== undefined && (l.attr.colorPalette === '*' ? 0xFFFF : +l.attr.colorPalette) === idx) || String(l.name || '') === 'Color ' + (idx === 0xFFFF ? '*' : idx)));
          const rr = resolveShapes(g, (gg) => (gg === g ? CLy : colOf(gg) || layerOf(gg, m.id)), 0, null);
          for (const c of rr.contours) cc.push({ ...c, color: col });
        }
        if (cc.length) { r.contours = cc; usesColor = true; }
      }
      // Glyphs-3-Farbebenen („Color“, attr.color): freie RGBA-Farben, Verläufe, Konturen -> COLRv1
      const fullCol = (g.layers || []).filter((l) => (l.associatedMasterId || l.layerId) === m.id && l.attr && +l.attr.color === 1);
      if (fullCol.length) {
        const cc = []; for (const CLy of fullCol) cc.push(...colorLayerContours(CLy, m.id, null, 0));
        if (cc.length) { r.contours = cc; usesColor = true; }
      }
      const partGlyph = /^_(corner|cap|segment|brush)\./.test(name);
      if (r.open && !partGlyph) warnings.push('„' + name + '“ (' + m.name + '): ' + r.open + ' offene(r) Pfad(e) übersprungen.');
      const anchors = (L.anchors || []).map((a) => { const p = a.pos || String(a.position || '{0,0}').replace(/[{}]/g, '').split(','); return { name: a.name, x: +p[0], y: +p[1] }; });
      layers[m.name] = { contours: r.contours, anchors };
      // Eck-/Endstück-Glyphen: offene Pfade mitnehmen (in Illustrator als offene Pfade gezeichnet)
      if (partGlyph) { const op = (L.shapes || L.paths || []).filter((x) => x.nodes && !isClosed(x)).map((x) => openNodesToPts(nodesOf(x))); if (op.length) layers[m.name].open = op; }
      const w = LW(L); const bb0 = bounds(r.contours); width0 = Math.max(width0 || 0, w, bb0 ? Math.ceil(bb0.xMax) : 0);
      const b = bounds(r.contours);
      // genau (2 Nachkommastellen): Glyphs lässt den Umriss an seiner Stelle, die Anzeige rundet nur
      const r2 = (v) => Math.round(v * 100) / 100;
      const lsb = b ? r2(b.xMin) : 0, rsb = b ? r2(w - b.xMax) : w;
      const lk = keyFromGlyphs(L.metricLeft) || ml, rk = keyFromGlyphs(L.metricRight) || mr;
      const entry = { lsb: lk || String(lsb), rsb: rk || String(rsb) }; if (b && (lk || rk)) { entry.lsbNum = lsb; entry.rsbNum = rsb; } // gespeicherte Werte, falls der Schlüssel nicht auswertbar ist
      (stored[name] = stored[name] || {})[m.name] = { lsb, rsb, has: !!b, w, ink: b ? b.xMax - b.xMin : 0 };
      if (!b) entry.width = String(w);
      if (mi === 0) { s.lsb = entry.lsb; s.rsb = entry.rsb; if (!b) s.width = mw || w; else if (mw) s.width = mw; }
      if (masters.length > 1) s.masterMetrics[m.name] = entry;
    });
    // Teil-Glyphe einer Smart Component: Achsen und Pol-Ebenen übernehmen (live verstellbar)
    const pAxes = g.partsSettings || g.partSettings || [];
    if (pAxes.length) {
      const L0 = layerOf(g, (masters[0] || {}).id) || {}; const bp = poleOf(L0) || {};
      s.smartAxes = pAxes.map((ax) => ({ name: ax.name, bottom: +ax.bottomValue || 0, top: +ax.topValue || 0, masterPole: +(bp[ax.name] || 2) === 1 ? 'bottom' : 'top' }));
      for (const L of g.layers || []) {
        const mid = L.associatedMasterId; if (!mid || !poleOf(L) || !Object.keys(poleOf(L)).length) continue;
        const m = masters.find((x) => x.id === mid); if (!m) continue;
        const pm = poleOf(L), poles = {}; for (const ax of pAxes) if (pm[ax.name] !== undefined) poles[ax.name] = +pm[ax.name] === 1 ? 'bottom' : 'top';
        if (!Object.keys(poles).length) continue;
        const r = resolveShapes(g, (gg) => (gg === g ? L : layerOf(gg, mid)), 0, null);
        const anchors = (L.anchors || []).map((a) => { const p = a.pos || String(a.position || '{0,0}').replace(/[{}]/g, '').split(','); return { name: a.name, x: +p[0], y: +p[1] }; });
        layers[smartLayerName(m.name, poles)] = { contours: r.contours, anchors, width: LW(L) };
        smartLiveParts.add(name);
      }
    }
    for (const L of g.layers || []) {
      if (!L.associatedMasterId) continue;
      const sp = specialOf(L); const m = masters.find((x) => x.id === L.associatedMasterId);
      if (!sp || !m) { if (!poleOf(L) && !(L.attr && (L.attr.colorPalette !== undefined || +L.attr.color === 1)) && !/^Color\s+(\d+|\*)$/.test(String(L.name || ""))) otherLayers.other++; continue; }
      otherLayers[sp.kind]++;
      const r = resolveShapes(g, selFor(L.associatedMasterId, sp), 0, null);
      const anchors = (L.anchors || []).map((a) => { const p = a.pos || String(a.position || '{0,0}').replace(/[{}]/g, '').split(','); return { name: a.name, x: +p[0], y: +p[1] }; });
      const key = specialKey(sp, m.name);
      layers[key] = { contours: r.contours, anchors };
      const w = LW(L), bb = bounds(r.contours);
      s.masterMetrics[key] = bb ? { lsb: String(Math.round(bb.xMin * 100) / 100), rsb: String(Math.round((w - bb.xMax) * 100) / 100) } : { lsb: '0', rsb: String(w), width: String(w) };
      width0 = Math.max(width0 || 0, w, bb ? Math.ceil(bb.xMax) : 0);
      // Stützstellen mischen keine Schlüssel: Master-Werte als Zahlen
      for (const mm of masters) { const st = (stored[name] || {})[mm.name], e = s.masterMetrics[mm.name]; if (st && e && st.has) { e.lsb = String(st.lsb); e.rsb = String(st.rsb); } else if (st && !e) s.masterMetrics[mm.name] = { lsb: String(st.lsb), rsb: String(st.rsb) }; }
    }
    // „Link Metrics With Master“ / „… With First Master“: Breite und LSB vom verknüpften Master
    for (const m of masters) {
      const t = linkOf[m.name]; const st = (stored[name] || {})[m.name], tt = (stored[name] || {})[t];
      if (!t || !st || !tt || onlyComps) continue;
      s.masterMetrics[m.name] = st.has ? { lsb: String(tt.lsb), rsb: String(Math.round(tt.w - st.ink - tt.lsb)) } : { lsb: '0', rsb: String(tt.w), width: String(tt.w) };
      if (m === masters[0]) { s.lsb = s.masterMetrics[m.name].lsb; s.rsb = s.masterMetrics[m.name].rsb; }
    }
    if (onlyComps && s.mode !== 'components') { delete s.lsb; delete s.rsb; delete s.width; s.masterMetrics = {}; } // automatisch ausgerichtet wie in Glyphs
    if (s.mode === 'components') {
      const ks = Object.keys(s.compWidth); s.width = String(s.compWidth[ks[0]]); delete s.lsb; delete s.rsb;
      if (masters.length > 1) for (const k of ks) s.masterMetrics[k] = { width: String(s.compWidth[k]) };
      delete s.compWidth;
    }
    if (!Object.keys(s.masterMetrics).length) delete s.masterMetrics;
    project.glyphSettings[name] = s;
    if (onlyComps) { compOnly.push(name); smartOk.delete(g.glyphname); continue; }
    raws.push({ name, artboardWidth: width0 || 0, layers, keepOpenCorners: cornerGlyphs.has(g.glyphname) || undefined });
  }
  if (smartLiveParts.size) warnings.push('Smart Components live übernommen (Teil-Glyphen mit Pol-Ebenen, Werte je Komponente verstellbar): ' + [...smartLiveParts].join(', '));
  if (smartOk.size) warnings.push('Smart Components interpoliert und als Umrisse übernommen: ' + [...smartOk].join(', '));
  if (smart.size) warnings.push('Smart Components ohne Pol-Ebenen wie normale Komponenten gelesen: ' + [...smart].join(', '));
  if (otherLayers.brace || otherLayers.bracket) warnings.push('Zwischen-/Alternativ-Ebenen übernommen: ' + otherLayers.brace + ' Brace, ' + otherLayers.bracket + ' Bracket (als Ebenen „Master: {…}“ bzw. „Master: … […]“).');
  if (otherLayers.other) warnings.push(otherLayers.other + ' Zusatz-Ebene(n) (z. B. Sicherungskopien) wurden ignoriert.');

  // Kerning
  const kl = d.kerningLTR || d.kerning || {};
  const pairs = {};
  masters.forEach((m) => {
    const tab = kl[m.id] || {};
    for (const L in tab) for (const R in tab[L]) {
      const l = L.replace(/^@MMK_L_/, '@'), r = R.replace(/^@MMK_R_/, '@');
      const key = l + '|' + r;
      (pairs[key] = pairs[key] || { left: l, right: r, mv: {} }).mv[m.name] = +tab[L][R];
    }
  });
  for (const k in pairs) for (const m in linkOf) { const p = pairs[k]; if (p.mv[linkOf[m]] !== undefined) p.mv[m] = p.mv[linkOf[m]]; else delete p.mv[m]; }
  for (const k in pairs) {
    const p = pairs[k]; const vals = masters.map((m) => p.mv[m.name]);
    p.value = vals.find((v) => v !== undefined) || 0;
    if (masters.length < 2) delete p.mv; else for (const m of masters) if (p.mv[m.name] === undefined) p.mv[m.name] = 0;
    project.kerning.push(p);
  }
  { const kr = d.kerningRTL || {}; const rp = {}; /* Rechts-nach-links-Kerning: logische Reihenfolge, Gruppen @MMK_R_ (erste) / @MMK_L_ (zweite) */
    masters.forEach((m) => { const tab = kr[m.id] || {}; for (const L in tab) for (const R in tab[L]) { const l = L.replace(/^@MMK_[LR]_/, '@'), r = R.replace(/^@MMK_[LR]_/, '@'); const key = l + '|' + r;
      (rp[key] = rp[key] || { left: l, right: r, rtl: true, mv: {} }).mv[m.name] = +tab[L][R]; } });
    for (const k in rp) for (const m in linkOf) { const p = rp[k]; if (p.mv[linkOf[m]] !== undefined) p.mv[m] = p.mv[linkOf[m]]; else delete p.mv[m]; }
    for (const k in rp) { const p = rp[k]; const vals = masters.map((m) => p.mv[m.name]); p.value = vals.find((v) => v !== undefined) || 0;
      if (masters.length < 2) delete p.mv; else for (const m of masters) if (p.mv[m.name] === undefined) p.mv[m.name] = 0; project.kerning.push(p); } }
  { const kv = d.kerningVertical || d.vertKerning || {}; const vp = {}; /* senkrechtes Kerning: eigene Liste project.vertKerning (left = obere, right = untere Glyphe) */
    masters.forEach((m) => { const tab = kv[m.id] || {}; for (const T in tab) for (const B in tab[T]) { const t = T.replace(/^@MMK_[TB]_/, '@'), b = B.replace(/^@MMK_[TB]_/, '@'); const key = t + '|' + b;
      (vp[key] = vp[key] || { left: t, right: b, mv: {} }).mv[m.name] = +tab[T][B]; } });
    for (const k in vp) for (const m in linkOf) { const p = vp[k]; if (p.mv[linkOf[m]] !== undefined) p.mv[m] = p.mv[linkOf[m]]; else delete p.mv[m]; }
    const list = Object.values(vp); for (const p of list) { const vals = masters.map((m) => p.mv[m.name]); p.value = vals.find((v) => v !== undefined) || 0; for (const m of masters) if (p.mv[m.name] === undefined) p.mv[m.name] = 0; }
    if (list.length) project.vertKerning = list; }

  // Feature-Code
  const parts = [];
  { const pf = (d.featurePrefixes || []).filter((p) => !p.disabled && !p.automatic); /* Namen als Kommentar „# Prefix: Name“ behalten (wie Glyphs' .fea), damit Remove/Replace Prefix und das Speichern sie wiederfinden */
    for (const p of pf) parts.push(p.name && !(pf.length === 1 && /^(Präfix|Prefix)$/.test(p.name)) ? '# Prefix: ' + p.name + '\n' + (p.code || '') : (p.code || '')); }
  for (const c of d.classes || []) if (!c.disabled) parts.push('@' + c.name + ' = [' + (c.code || '') + '];');
  // Automatische Features: den in der Datei gespeicherten Code übernehmen (wie fontmake); fehlende Tags erzeugt die Automatik
  const updFea = (() => { const v = cp(d.customParameters, 'Update Features'); return v !== undefined && v !== 0 && v !== '0' && v !== false; })(); /* „Update Features“: automatische Features immer neu erzeugen statt den gespeicherten Code zu nehmen */
  for (const f of d.features || []) if (!f.disabled && !(updFea && f.automatic) && (!f.automatic || (f.code && f.code.trim() && !/^#\s*Automatic Code\s*$/i.test(f.code.trim())))) parts.push('feature ' + (f.tag || f.name) + ' {\n' + (f.code || '') + '\n} ' + (f.tag || f.name) + ';');
  for (const f of d.features || []) if (f.notes && String(f.notes).trim()) { project.featureNotes = project.featureNotes || {}; project.featureNotes[f.tag || f.name] = String(f.notes); }
  for (const f of d.features || []) { const lb = (f.labels || []).find((x) => x.language === 'dflt') || (f.labels || [])[0]; if (lb && /^ss\d\d$/.test(f.tag || '')) { project.ssNames = project.ssNames || {}; project.ssNames[f.tag] = String(lb.value); const more = (f.labels || []).filter((x) => x !== lb && x.language && x.language !== 'dflt'); if (more.length) { project.ssNameLangs = project.ssNameLangs || {}; project.ssNameLangs[f.tag] = more.map((x) => ({ language: x.language, value: String(x.value) })); } } }
  project.features = parts.join('\n\n');
  if (!updFea && (d.features || []).some((f) => f.automatic)) warnings.push('Automatische Features aus Glyphs: gespeicherter Code übernommen. Wenn du Glyphen ergänzt, lösche das Feature im Features-Tab, dann erzeugt die Automatik es neu.');

  // Instanzen
  project.instances = (d.instances || []).filter((it) => it.type !== 'variable').map((it) => {
    const o = { name: it.name || 'Regular', loc: +((it.axesValues || [])[0] !== undefined ? it.axesValues[0] : it.interpolationWeight !== undefined ? it.interpolationWeight : v3 ? (project.masters[0] || { loc: 100 }).loc : 100), weightClass: +it.weightClass || guessWC(it) };
    if (axes.length > 1) {
      const I2 = { wght: 'interpolationWeight', wdth: 'interpolationWidth', XXXX: 'interpolationCustom' }, I2L = ['interpolationWeight', 'interpolationWidth', 'interpolationCustom', 'interpolationCustom1', 'interpolationCustom2', 'interpolationCustom3'];
      o.locs = axes.map((a, ai) => { const av = (it.axesValues || [])[ai]; if (av !== undefined) return +av; if (v3) return (project.masters[0] && project.masters[0].locs ? project.masters[0].locs[ai] : 0); const k = cpF('Axes') ? I2L[ai] : I2[a.tag] || I2L[ai]; return it[k] !== undefined ? +it[k] : V2D[ai]; });
      o.loc = o.locs[0];
    }
    { const al = (it.customParameters || []).find((x) => x && x.name === 'Axis Location' && !x.disabled); const e = extOf(al); if (e) o.ext = e; }
    const rg = cp(it.customParameters, 'Remove Glyphs'); if (rg) o.removeGlyphs = rg.join(' ');
    const rn = cp(it.customParameters, 'Rename Glyphs'); if (rn) o.renameGlyphs = rn.join(' ');
    { const se = cp(it.customParameters, 'Style Name as STAT entry'); if (se) o.statEntry = String(se); const el = cp(it.customParameters, 'Elidable STAT Axis Value Name'); if (el) o.statElidable = String(el); }
    { const fl = (it.customParameters || []).filter((x) => x && (x.name === 'Filter' || x.name === 'PreFilter')).map((x) => (x.disabled ? { name: x.name, value: x.value, disabled: true } : { name: x.name, value: x.value })); if (fl.length) o.filters = fl; }
    if (it.exports === 0) o.exports = false;
    if (+it.widthClass && +it.widthClass !== 5) o.widthClass = +it.widthClass;
    else if (it.widthClass && typeof it.widthClass === 'string') { const W = { 'Ultra Condensed': 1, 'Extra Condensed': 2, Condensed: 3, 'Semi Condensed': 4, 'Semi Expanded': 6, Expanded: 7, 'Extra Expanded': 8, 'Ultra Expanded': 9 }; if (W[it.widthClass]) o.widthClass = W[it.widthClass]; }
    if (it.isBold) o.isBold = true;
    if (it.isItalic) o.isItalic = true;
    if (it.linkStyle) o.linkStyle = it.linkStyle;
    const ipr = (key) => { const q = (it.properties || []).find((x) => x.key === key); if (!q) return ''; if (q.value !== undefined) return String(q.value); const v = (q.values || []).find((x) => x.language === 'dflt') || (q.values || [])[0]; return v ? String(v.value) : ''; };
    const fam = ipr('familyNames') || cp(it.customParameters, 'familyName'); if (fam) o.familyName = fam;
    const psn = ipr('postscriptFontName') || cp(it.customParameters, 'postscriptFontName'); if (psn) o.postscriptFontName = psn;
    { const rest = (it.properties || []).filter((q) => q && q.key && q.key !== 'postscriptFontName' && !(q.key === 'familyNames' && (q.values || []).every((v) => v.language === 'dflt'))); if (rest.length) o.props = JSON.parse(JSON.stringify(rest)); } /* übrige Instanz-Eigenschaften (styleNames, lokalisierte Namen …) behalten */
    // alle übrigen Instanz-Parameter unverändert mitnehmen (werden beim Speichern zurückgeschrieben und in der Schriftinfo angezeigt)
    { const used = new Set(['Remove Glyphs', 'Rename Glyphs', 'Filter', 'PreFilter', 'familyName', 'postscriptFontName', 'Axis Location', 'Style Name as STAT entry', 'Elidable STAT Axis Value Name']); const rest = (it.customParameters || []).filter((x) => x && x.name && (!used.has(x.name) || (x.disabled && x.name !== 'Filter' && x.name !== 'PreFilter'))).map((x) => (x.disabled ? { name: x.name, value: x.value, disabled: true } : { name: x.name, value: x.value })); if (rest.length) o.customParams = rest; }
    return o;
  });
  // Metrikschlüssel prüfen: Glyphs exportiert die gespeicherten Werte. Passt ein Schlüssel nicht (in Glyphs rot markiert),
  // werden die gespeicherten Zahlen übernommen, damit die Schrift genauso wird wie aus Glyphs.
  try {
    const stale = new Set();
    const ms = masters.length > 1 ? project.masters : [{ name: masters[0] ? masters[0].name : 'Regular', loc: null }];
    for (let pass = 0; pass < 3; pass++) {
      let changed = false;
      for (const m of ms) {
        const b = buildFont(project, raws, m.loc == null ? {} : { instance: { name: m.name, loc: m.loc } });
        for (const name in stored) {
          const st = stored[name][m.name]; const met = b.metrics[name]; if (!st || !st.has || !met) continue;
          const s = project.glyphSettings[name]; const tgt = s.masterMetrics ? s.masterMetrics[m.name] : s;
          for (const k of ['lsb', 'rsb']) {
            const cur = tgt && tgt[k];
            if (typeof cur === 'string' && cur.startsWith('=') && Math.abs(met[k] - st[k]) > 1) {
              tgt[k] = String(st[k]); if (s.masterMetrics && m === ms[0]) s[k] = String(st[k]);
              stale.add(name + ' (' + (k === 'lsb' ? 'links' : 'rechts') + ' ' + cur + ')'); changed = true;
            }
          }
        }
      }
      if (!changed) break;
    }
    if (stale.size) warnings.push('Metrikschlüssel waren in der Datei nicht aktuell (in Glyphs rot), gespeicherte Werte übernommen: ' + [...stale].slice(0, 12).join(', ') + (stale.size > 12 ? ' …' : ''));
  } catch (e) { warnings.push('Metrikschlüssel-Prüfung übersprungen: ' + e.message); }
  // Achsen-Zuordnung Nutzer- ↔ Design-Werte (avar) wie glyphsLib: „Axis Mappings“, sonst „Axis Location“ der Master, sonst Instanzen (Strichstärken-/Breitenklasse)
  try { const am = axisMappingsOf(d, project, axes, cp, cpF, masters); if (am) project.axisMappings = am; } catch (e) { warnings.push('Achsen-Zuordnung übersprungen: ' + e.message); }
  const mNames = masters.map((m) => m.name);
  const specialLayers = [...new Set(raws.flatMap((r) => Object.keys(r.layers).filter((k) => !mNames.includes(k))))].sort();
  { const ta = (d.instances || []).map((it) => cp(it.customParameters, 'TTFAutohint options')).find((x) => x !== undefined) ?? cp(d.customParameters, 'TTFAutohint options'); if (ta !== undefined && ta !== null) { project.ttfAutohintOptions = String(ta); project.ttfAutohint = true; } }
  if ((d.instances || []).some((it) => cp(it.customParameters, 'Autohint'))) project.ttfAutohint = true;
  if (cp(d.customParameters, 'Export SVG Table') || (d.instances || []).some((it) => cp(it.customParameters, 'Export SVG Table'))) project.svgTable = true;
  if (usesColor) { project.colorFont = true; warnings.push('Farbebenen übernommen: Export als COLR/CPAL-Farbschrift (mit Transparenz oder Verläufen als COLR Version 1).'); }
  // übrige Master-Parameter unverändert mitnehmen (vertikale Metriken stehen schon in eigenen Feldern)
  { const mp = {}; for (const m of masters) { const rest = (m.raw.customParameters || []).filter((x) => x && x.name && !VMETRIC_KEYS.includes(x.name) && !(x.name === 'Axis Location' && !x.disabled && masters.length > 1)).map((x) => (x.disabled ? { name: x.name, value: x.value, disabled: true } : { name: x.name, value: x.value })); if (rest.length) mp[m.name] = rest; }
    if (Object.keys(mp).length) { if (project.masters && project.masters.length) for (const pm of project.masters) { if (mp[pm.name]) pm.customParams = mp[pm.name]; } else project.masterParams = mp; } }
  return { project, raws, warnings, masters: mNames, specialLayers, componentGlyphs: compOnly };
}
const WIDTH_PCT = { 1: 50, 2: 62.5, 3: 75, 4: 87.5, 5: 100, 6: 112.5, 7: 125, 8: 150, 9: 200 };
// „Axis Location“ ⇄ { Achsenname: externer Wert }
function extOf(al) { if (!al || !Array.isArray(al.value)) return null; const o = {}; for (const e of al.value) { if (!e) continue; const n = e.Axis ?? e.axis, v = e.Location ?? e.location; if (n != null && v != null && !isNaN(+v)) o[n] = +v; } return Object.keys(o).length ? o : null; }
function extParam(ext, axes) { if (!ext || !axes) return null; const v = axes.filter((a) => ext[a.name] != null && ext[a.name] !== '' && !isNaN(+ext[a.name])).map((a) => ({ Axis: a.name, Location: +ext[a.name] })); return v.length ? { name: 'Axis Location', value: v } : null; }
function axisMappingsOf(d, project, axes, cp, cpF, rawMasters) {
  if (!axes || !axes.length || (project.masters || []).length < 2) return null;
  const multi = axes.length > 1;
  const dLoc = (o, a) => +(multi ? (o.locs || [])[a] : o.loc);
  const ms = project.masters, regular = ms.find((m) => m.name === project.variableOrigin) || ms[0];
  const custom = cpF('Axis Mappings');
  const mcps = (i) => (rawMasters && rawMasters[i] && rawMasters[i].raw && rawMasters[i].raw.customParameters) || [];
  const locCP = (cps, name) => { const v = cp(cps, 'Axis Location'); if (!Array.isArray(v)) return undefined; const e = v.find((x) => x && (x.Axis === name || x.axis === name)); return e ? +(e.Location ?? e.location) : undefined; };
  const insts = (d.instances || []).filter((it) => it.type !== 'variable' && it.exports !== 0 && it.exports !== '0');
  const instObjs = (project.instances || []).filter((o) => o.exports !== false);
  const masterLocs = (a) => ms.map((m) => dLoc(m, a));
  const interpUser = (pairs, dl) => { const q = pairs.slice().sort((x, y) => x[1] - y[1]); for (let i = 0; i < q.length - 1; i++) if (dl >= q[i][1] && dl <= q[i + 1][1]) { const t = (dl - q[i][1]) / ((q[i + 1][1] - q[i][1]) || 1); return Math.round((q[i][0] + t * (q[i + 1][0] - q[i][0])) * 65536) / 65536; } return dl; };
  const trim = (pairs, a) => { const ml = masterLocs(a), lo = Math.min(...ml), hi = Math.max(...ml); const t = pairs.filter((p) => p[1] >= lo && p[1] <= hi); if (t.length === pairs.length) return pairs; for (const dl of [lo, hi]) if (!t.some((p) => p[1] === dl)) t.push([interpUser(pairs, dl), dl]); return t; };
  const out = []; let any = false;
  axes.forEach((ax, a) => {
    let pairs = null;
    if (custom && typeof custom === 'object') {
      const m = custom[ax.tag]; if (m && typeof m === 'object') pairs = Object.keys(m).map((u) => [+u, +m[u]]);
    } else if (ms.every((m, i) => locCP(mcps(i), ax.name) !== undefined)) {
      const mp = new Map(); ms.forEach((m, i) => mp.set(locCP(mcps(i), ax.name), dLoc(m, a)));
      insts.forEach((it, k) => { const u = locCP(it.customParameters, ax.name); if (u !== undefined && instObjs[k]) mp.set(u, dLoc(instObjs[k], a)); });
      pairs = trim([...mp.entries()], a);
    } else {
      const mp = new Map();
      instObjs.forEach((o, k) => {
        let u = ax.tag === 'wght' ? +o.weightClass || 400 : ax.tag === 'wdth' ? WIDTH_PCT[+o.widthClass || 5] : dLoc(o, a);
        const it = insts[k]; const lc = it && locCP(it.customParameters, ax.name); if (lc !== undefined) u = lc;
        mp.set(u, dLoc(o, a));
      });
      let ps = [...mp.entries()];
      const ml = masterLocs(a), lo = Math.min(...ml), hi = Math.max(...ml);
      const ident = ps.every((p) => p[0] === p[1]);
      const covers = ps.length && Math.min(...ps.map((p) => p[1])) <= lo && Math.max(...ps.map((p) => p[1])) >= hi;
      if (ps.length && !ident && covers) {
        ps = trim(ps, a);
        const rd = dLoc(regular, a); if (!ps.some((p) => p[1] === rd)) ps.push([Math.round(interpUser(ps, rd)), rd]);
        pairs = ps;
      }
    }
    if (pairs && pairs.length && !pairs.every((p) => p[0] === p[1])) { pairs.sort((x, y) => x[0] - y[0]); out.push(pairs); any = true; } else out.push(null);
  });
  return any ? out : null;
}
function guessWC(it) { const w = { Thin: 100, ExtraLight: 200, Light: 300, Regular: 400, Medium: 500, SemiBold: 600, Bold: 700, ExtraBold: 800, Black: 900 }; return w[String(it.weightClass || it.name || '').replace(/[\s-]/g, '')] || 400; }
export { T as plistTuple };
