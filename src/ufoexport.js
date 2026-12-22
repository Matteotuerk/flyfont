// Ductus – Export als UFO 3 (ein UFO je Master) + .designspace bei mehreren Mastern, wie Glyphs’ UFO-Export.
// Ausgabe als Dateiliste { name: 'Ordner/…', data: Uint8Array }; im Browser als .zip (bzw. .ufoz bei einem Master).
import { compMatrix } from './model.js';
import * as GW from '../engine/fontbuilder.js';
import { feaVariants } from '../engine/feapre.js';
import { outputNames } from '../engine/prodnames.js';

const enc = new TextEncoder();
const x = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (v) => { const r = Math.round(v * 1000) / 1000; return Number.isInteger(r) ? String(r) : String(r); };

// ---- Property-List (XML) ----
function plistVal(v, ind) {
  const p = '\t'.repeat(ind);
  if (Array.isArray(v)) return v.length ? p + '<array>\n' + v.map((e) => plistVal(e, ind + 1)).join('') + p + '</array>\n' : p + '<array/>\n';
  if (v && typeof v === 'object') { const ks = Object.keys(v); return ks.length ? p + '<dict>\n' + ks.map((k) => p + '\t<key>' + x(k) + '</key>\n' + plistVal(v[k], ind + 1)).join('') + p + '</dict>\n' : p + '<dict/>\n'; }
  if (typeof v === 'boolean') return p + (v ? '<true/>' : '<false/>') + '\n';
  if (typeof v === 'number') return p + (Number.isInteger(v) ? '<integer>' + v + '</integer>' : '<real>' + num(v) + '</real>') + '\n';
  return p + '<string>' + x(v) + '</string>\n';
}
export function plist(obj) { return '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n' + plistVal(obj, 0).replace(/^/, '') + '</plist>\n'; }

// ---- Dateinamen für Glyphen (UFO-3-Regel: Großbuchstaben mit _, verbotene Zeichen ersetzen) ----
const ILLEGAL = new Set('"*+/:<>?[\\]|'.split('')); const RESERVED = new Set('CON PRN AUX CLOCK$ NUL COM1 COM2 COM3 COM4 COM5 COM6 COM7 COM8 COM9 LPT1 LPT2 LPT3 LPT4 LPT5 LPT6 LPT7 LPT8 LPT9 A:-Z:'.split(' '));
export function glifFileName(name, used) {
  let s = ''; for (const ch of name) { const c = ch.codePointAt(0); s += c < 32 || c === 0x7f || ILLEGAL.has(ch) ? '_' : ch !== ch.toLowerCase() ? ch + '_' : ch; }
  if (s.startsWith('.')) s = '_' + s.slice(1);
  s = s.split('.').map((part) => (RESERVED.has(part.toUpperCase()) ? '_' + part : part)).join('.');
  s = s.slice(0, 255 - 5); let out = s + '.glif', k = 1;
  while (used.has(out.toLowerCase())) out = s.slice(0, 240) + String(k++).padStart(15, '0') + '.glif';
  used.add(out.toLowerCase()); return out;
}

// ---- .glif ----
function contourXML(P) {
  const n = P.pts.length; if (!n) return '';
  const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
  const pt = (q, type, smooth) => '\t\t\t<point x="' + num(q[0]) + '" y="' + num(q[1]) + '"' + (type ? ' type="' + type + '"' : '') + (smooth ? ' smooth="yes"' : '') + '/>\n';
  let s = '';
  if (!P.closed) {
    s += pt(P.pts[0].a, 'move', P.pts[0].smooth);
    for (let i = 1; i < n; i++) { const a = P.pts[i - 1], b = P.pts[i]; const curve = !same(a.r, a.a) || !same(b.l, b.a); if (curve) s += pt(a.r) + pt(b.l); s += pt(b.a, curve ? 'curve' : 'line', b.smooth); }
  } else {
    for (let i = 0; i < n; i++) { const a = P.pts[(i - 1 + n) % n], b = P.pts[i]; const curve = !same(a.r, a.a) || !same(b.l, b.a); if (curve) s += pt(a.r) + pt(b.l); s += pt(b.a, curve ? 'curve' : 'line', b.smooth); }
  }
  return '\t\t<contour>\n' + s + '\t\t</contour>\n';
}
// zu welchem Master gehört eine Sonderebene?
function specialMaster(k, L, first) {
  if (L.meta && L.meta.master) return L.meta.master;
  const b = GW.bracketInfo(k); if (b && b.master) return b.master; const sp = GW.smartPoleInfo(k); if (sp && sp.master) return sp.master;
  return first;
}
export function glifXML(g, L, sub, v2) {
  let s = '<?xml version="1.0" encoding="UTF-8"?>\n<glyph name="' + x(g.name) + '" format="' + (v2 ? 1 : 2) + '">\n';
  s += '\t<advance width="' + num(L ? L.width : 0) + '"/>\n';
  if (g.unicode != null && !sub) s += '\t<unicode hex="' + g.unicode.toString(16).toUpperCase().padStart(4, '0') + '"/>\n';
  if (!v2) for (const a of (L && L.anchors) || []) s += '\t<anchor x="' + num(a.x) + '" y="' + num(a.y) + '" name="' + x(a.name) + '"/>\n';
  const paths = (L && L.paths) || [], comps = (L && L.components) || []; const anc = v2 ? (L && L.anchors) || [] : [];
  if (paths.length || comps.length || anc.length) {
    s += '\t<outline>\n';
    for (const a of anc) s += '\t\t<contour>\n\t\t\t<point x="' + num(a.x) + '" y="' + num(a.y) + '" type="move" name="' + x(a.name) + '"/>\n\t\t</contour>\n'; /* UFO 2 (GLIF 1): Anker = Kontur mit einem benannten move-Punkt */
    for (const c of comps) { const [a, b, cc, d, e, f] = compMatrix(c); s += '\t\t<component base="' + x(c.ref) + '"' + (a !== 1 ? ' xScale="' + num(a) + '"' : '') + (b ? ' xyScale="' + num(b) + '"' : '') + (cc ? ' yxScale="' + num(cc) + '"' : '') + (d !== 1 ? ' yScale="' + num(d) + '"' : '') + (e ? ' xOffset="' + num(e) + '"' : '') + (f ? ' yOffset="' + num(f) + '"' : '') + '/>\n'; }
    for (const P of paths) s += contourXML(P);
    s += '\t</outline>\n';
  }
  const lib = {}; if (g.extra && g.extra.color) lib['com.ductus.colorLabel'] = String(g.extra.color); if (g.export === false) lib['com.ductus.export'] = false;
  if (Object.keys(lib).length) s += '\t<lib>\n' + plistVal(lib, 2) + '\t</lib>\n';
  return s + '</glyph>\n';
}

// ---- ganze Schrift ----
// „Decompose Smart Stuff“ (Glyphs-UFO-Option): Smart-Komponenten, Ecken/Kappen/Pinsel/Segmente und Konturen (Strich) werden zu Umrissen;
// gewöhnliche Komponenten bleiben Komponenten.
export function decomposeSmart(font, g, key, L) {
  if (!L) return L; const isSmart = (c) => { const r = font.glyph(c.ref); return !!(r && r.extra && r.extra.smartAxes && r.extra.smartAxes.length); };
  const comps = L.components || []; const smart = comps.filter(isSmart);
  const stroked = (L.paths || []).some((P) => P.attr && +P.attr.strokeWidth > 0);
  if (!smart.length && !(L.parts && L.parts.length) && !stroked) return L;
  const keep = g.layers[key]; g.layers[key] = { ...L, components: smart }; let paths;
  try { paths = font.flatPaths(g.name, key); } finally { g.layers[key] = keep; }
  const out = { ...L, paths: paths.map((P) => ({ closed: P.closed !== false, pts: P.pts })), components: comps.filter((c) => !isSmart(c)) }; delete out.parts; return out;
}
// opts.masters: nur diese Master (Namen); opts.productionNames: Glyphen unter ihren Produktionsnamen (wie Glyphs’ UFO-Export-Option)
export function buildUFOFiles(font, opts = {}) {
  if (opts.productionNames) font = renamedFont(font);
  const p = font.project; const fam = p.familyName || 'Untitled'; const base = fam.replace(/[^\w\-]+/g, '');
  const masters = opts.masters && opts.masters.length ? p.masters.filter((m) => opts.masters.includes(m.name)) : p.masters; const files = []; const add = (name, text) => files.push({ name, data: typeof text === 'string' ? enc.encode(text) : text });
  const names = font.glyphs.map((g) => g.name);
  const groups = {}; for (const g of font.glyphs) { if (g.rightGroup) (groups['public.kern1.' + g.rightGroup] = groups['public.kern1.' + g.rightGroup] || []).push(g.name); if (g.leftGroup) (groups['public.kern2.' + g.leftGroup] = groups['public.kern2.' + g.leftGroup] || []).push(g.name); }
  const v2 = +opts.formatVersion === 2; /* Speichern zurück in eine UFO-2-Quelle bleibt UFO 2 */
  if (v2) for (const k of Object.keys(groups)) { const nk = k.replace(/^public\.kern1\./, '@MMK_L_').replace(/^public\.kern2\./, '@MMK_R_'); if (nk !== k) { groups[nk] = groups[k]; delete groups[k]; } }
  const side = (s, k) => (s[0] === '@' ? (v2 ? (k === 1 ? '@MMK_L_' : '@MMK_R_') : (k === 1 ? 'public.kern1.' : 'public.kern2.')) + s.slice(1) : s);
  let fea = feaVariants(p.features || '')[0];
  if (p.autoFeatures !== false) { try { const auto = GW.autoFeaCode(names, fea); if (auto && auto.code) fea = auto.code + '\n' + fea; } catch (e) { /* */ } }
  const [vMaj, vMin] = String(p.version || '1.000').split('.');
  const ufoName = (m) => base + '-' + String(m.name).replace(/[^\w\-]+/g, '') + '.ufo';
  for (const m of masters) {
    const dir = (opts.prefix || '') + ufoName(m) + '/';
    const z = (k, d) => { const v = (m.zones && m.zones[k] != null ? m.zones[k] : null); return m[k] ?? p[k] ?? v ?? d; };
    const info = { familyName: fam, styleName: m.name, unitsPerEm: +p.unitsPerEm || 1000, ascender: +z('ascender', 800), descender: +z('descender', -200), xHeight: +z('xHeight', 500), capHeight: +z('capHeight', 700), italicAngle: +(m.italicAngle ?? p.italicAngle ?? 0),
      versionMajor: parseInt(vMaj, 10) || 1, versionMinor: parseInt(vMin || '0', 10) || 0 };
    for (const [k, u] of [['copyright', 'copyright'], ['designer', 'openTypeNameDesigner'], ['designerURL', 'openTypeNameDesignerURL'], ['manufacturer', 'openTypeNameManufacturer'], ['manufacturerURL', 'openTypeNameManufacturerURL'], ['license', 'openTypeNameLicense'], ['vendorID', 'openTypeOS2VendorID']]) if (p[k]) info[u] = String(p[k]);
    add(dir + 'metainfo.plist', plist({ creator: 'app.ductus', formatVersion: v2 ? 2 : 3 }));
    add(dir + 'fontinfo.plist', plist(info));
    if (Object.keys(groups).length) add(dir + 'groups.plist', plist(groups));
    const kern = {}; for (const k of p.kerning || []) { const v = k.mv && k.mv[m.name] != null ? +k.mv[m.name] : +k.value || 0; if (!v) continue; const l = side(k.left, 1), r = side(k.right, 2); (kern[l] = kern[l] || {})[r] = v; }
    if (Object.keys(kern).length) add(dir + 'kerning.plist', plist(kern));
    if (fea.trim()) add(dir + 'features.fea', fea);
    add(dir + 'lib.plist', plist({ 'public.glyphOrder': names }));
    // Standard-Ebene + Sonderebenen dieses Masters (Klammer, Zwischen, Smart, Sicherungen) + Hintergrund wie in UFO üblich
    const layers = [{ name: 'public.default', dir: 'glyphs', items: font.glyphs.map((g) => [g, opts.decomposeSmart ? decomposeSmart(font, g, m.name, g.layers[m.name]) : g.layers[m.name]]) }];
    const extra = new Map(); const dirs = new Set(['glyphs']);
    const layerDir = (nm) => { let d = 'glyphs.' + nm.replace(/[^\w\-.]+/g, '_'); let i = 1; while (dirs.has(d)) d = 'glyphs.' + nm.replace(/[^\w\-.]+/g, '_') + '_' + (i++); dirs.add(d); return d; };
    const pushL = (nm, g, L) => { if (!extra.has(nm)) extra.set(nm, []); extra.get(nm).push([g, L]); };
    for (const g of font.glyphs) {
      const bg = g.layers[m.name] && g.layers[m.name].background; if (bg && ((bg.paths || []).length || (bg.components || []).length)) pushL('public.background', g, { width: g.layers[m.name].width, paths: bg.paths, components: bg.components, anchors: bg.anchors });
      for (const [k, L] of Object.entries(g.layers)) {
        if (masters.some((mm) => mm.name === k) || !L) continue;
        const owner = specialMaster(k, L, p.masters[0].name); if (owner !== m.name) continue;
        pushL(String((L.meta && L.meta.kind !== 'backup' ? k : (L.meta && L.meta.name) || k)).trim() || k, g, L);
      }
    }
    if (!v2) for (const [nm, items] of extra) layers.push({ name: nm, dir: nm === 'public.background' ? layerDir('public.background') : layerDir(nm), items });
    if (!v2) add(dir + 'layercontents.plist', plist(layers.map((l) => [l.name, l.dir])));
    for (const l of layers) {
      const used = new Set(); const contents = {};
      for (const [g, L] of l.items) { const fn = glifFileName(g.name, used); contents[g.name] = fn; add(dir + l.dir + '/' + fn, glifXML(g, L, l.dir !== 'glyphs', v2)); }
      add(dir + l.dir + '/contents.plist', plist(contents));
    }
  }
  if (masters.length > 1) add((opts.prefix || '') + base + '.designspace', designspaceXML({ ...p, masters }, ufoName));
  return files;
}
function designspaceXML(p, ufoName) {
  const axes = (p.axes && p.axes.length ? p.axes : [{ name: 'Weight', tag: 'wght' }]); const locs = (m) => m.locs || [m.loc];
  const ms = p.masters; let s = '<?xml version="1.0" encoding="UTF-8"?>\n<designspace format="5.0">\n\t<axes>\n';
  axes.forEach((a, i) => { const v = ms.map((m) => +locs(m)[i] || 0); const def = +locs(ms.find((m) => m.name === p.variableOrigin) || ms[0])[i] || 0; s += '\t\t<axis tag="' + x(a.tag || 'wght') + '" name="' + x(a.name || 'Weight') + '" minimum="' + num(Math.min(...v)) + '" maximum="' + num(Math.max(...v)) + '" default="' + num(def) + '"' + (a.hidden ? ' hidden="1"' : '') + '/>\n'; });
  s += '\t</axes>\n\t<sources>\n';
  const loc = (l) => '\t\t\t<location>\n' + axes.map((a, i) => '\t\t\t\t<dimension name="' + x(a.name || 'Weight') + '" xvalue="' + num(+l[i] || 0) + '"/>\n').join('') + '\t\t\t</location>\n';
  for (const m of ms) s += '\t\t<source filename="' + x(ufoName(m)) + '" name="' + x(m.name) + '" familyname="' + x(p.familyName || '') + '" stylename="' + x(m.name) + '">\n' + loc(locs(m)) + '\t\t</source>\n';
  s += '\t</sources>\n';
  const inst = (p.instances || []).filter((i) => i.exports !== false);
  if (inst.length) { s += '\t<instances>\n'; for (const i of inst) s += '\t\t<instance name="' + x((i.familyName || p.familyName || '') + ' ' + i.name) + '" familyname="' + x(i.familyName || p.familyName || '') + '" stylename="' + x(i.name) + '">\n' + loc(i.locs || [i.loc]) + '\t\t</instance>\n'; s += '\t</instances>\n'; }
  return s + '</designspace>\n';
}

// ---- ZIP (ohne Kompression), für den Download ----
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (d) => { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zipStore(files) {
  const parts = [], central = []; let off = 0;
  for (const f of files) { const nm = enc.encode(f.name); const d = f.data; const crc = crc32(d);
    const h = new Uint8Array(30 + nm.length); const v = new DataView(h.buffer); v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, 0, true); v.setUint32(14, crc, true); v.setUint32(18, d.length, true); v.setUint32(22, d.length, true); v.setUint16(26, nm.length, true); h.set(nm, 30);
    const c = new Uint8Array(46 + nm.length); const w = new DataView(c.buffer); w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); w.setUint16(6, 20, true); w.setUint16(8, 0x0800, true); w.setUint32(16, crc, true); w.setUint32(20, d.length, true); w.setUint32(24, d.length, true); w.setUint16(28, nm.length, true); w.setUint32(42, off, true); c.set(nm, 46);
    parts.push(h, d); central.push(c); off += h.length + d.length; }
  const cs = central.reduce((a, c) => a + c.length, 0); const e = new Uint8Array(22); const ev = new DataView(e.buffer); ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, cs, true); ev.setUint32(16, off, true);
  const out = new Uint8Array(off + cs + 22); let o = 0; for (const p2 of parts.concat(central, [e])) { out.set(p2, o); o += p2.length; } return out;
}

// Schrift-Kopie mit Produktionsnamen (Glyphen, Komponenten, Kerning, Reihenfolge, Feature-Code)
function renamedFont(font) {
  const names = font.glyphs.map((g) => g.name);
  const out = outputNames({}, names, (n) => { const g = font.glyph(n); return g && g.extra && g.extra.productionName; }, (n) => { const g = font.glyph(n); return g ? g.unicode : null; });
  const M = new Map(names.map((n, i) => [n, out[i]])); const R = (n) => M.get(n) || n;
  const L2 = (L) => (L ? { ...L, components: (L.components || []).map((c) => ({ ...c, ref: R(c.ref) })), background: L.background ? { ...L.background, components: (L.background.components || []).map((c) => ({ ...c, ref: R(c.ref) })) } : L.background } : L);
  const glyphs = font.glyphs.map((g) => { const ls = {}; for (const k in g.layers) ls[k] = L2(g.layers[k]); return { ...g, name: R(g.name), layers: ls }; });
  const by = new Map(glyphs.map((g) => [g.name, g]));
  const fea = String(font.project.features || '').replace(/(?<![\w.@\\-])([A-Za-z_][\w.\-]*)(?![\w.\-])/g, (w) => (M.has(w) && M.get(w) !== w ? M.get(w) : w));
  const kerning = (font.project.kerning || []).map((k) => ({ ...k, left: k.left && k.left[0] === '@' ? k.left : R(k.left), right: k.right && k.right[0] === '@' ? k.right : R(k.right) }));
  return { project: { ...font.project, features: fea, kerning }, glyphs, masters: font.masters, glyph: (n) => by.get(n) };
}
