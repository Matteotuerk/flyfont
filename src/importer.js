// Ductus – Import: OTF/TTF/WOFF und UFO öffnen, Pfade aus Illustrator (SVG-Code in der Zwischenablage), SVG- oder PDF-Dateien einfügen
import { ttTablesToParams, disassemble } from './ttasm.js';
import { glyphPoints, pathSig, toB64 } from './ttinstruct.js';
import { app, toast, editLayer, activeLayer, changed, editFont, curTab } from './app.js';
import { dropIsImage } from './editextras.js';
import { Font, clone, pathsBounds } from './model.js';
import { setFont, openText } from './io.js';
import * as GW from '../engine/fontbuilder.js';
import { applyUFODetails, ufoSources } from './ufoimport.js';
import { rememberUFO } from './ufosave.js';
import { rememberIncludes } from './feaincludes.js';
import { importFeaDlg } from './feaimport.js';
import { openPackageFiles } from './glyphspackage.js';
import { inflate } from 'pako';

const lower = (n) => String(n || '').toLowerCase();
export const FONT_EXT = /\.(otf|ttf|woff)$/i;
import { isTTC, chooseFromTTC } from './ttc.js';
import { parseType1 } from './type1.js';

// ================= OTF / TTF / WOFF =================
const P2 = (p) => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100];
// opentype.js-Pfad -> Ductus-Pfade (Quadratisch wird kubisch)
export function commandsToPaths(cmds) {
  const out = []; let cur = null, last = null;
  const close = () => { if (!cur) return; const pts = cur.pts; if (pts.length > 1) { const a = pts[0], z = pts[pts.length - 1]; if (Math.abs(a.a[0] - z.a[0]) < 0.01 && Math.abs(a.a[1] - z.a[1]) < 0.01) { a.l = z.l; pts.pop(); } } if (pts.length) out.push(cur); cur = null; };
  for (const c of cmds) {
    if (c.type === 'M') { if (cur) { cur.closed = false; out.push(cur); } cur = { closed: false, pts: [{ a: P2([c.x, c.y]), l: P2([c.x, c.y]), r: P2([c.x, c.y]), smooth: false }] }; last = [c.x, c.y]; }
    else if (c.type === 'L') { cur.pts.push({ a: P2([c.x, c.y]), l: P2([c.x, c.y]), r: P2([c.x, c.y]), smooth: false }); last = [c.x, c.y]; }
    else if (c.type === 'C' || c.type === 'Q') {
      let c1, c2; if (c.type === 'C') { c1 = [c.x1, c.y1]; c2 = [c.x2, c.y2]; } else { c1 = [last[0] + 2 / 3 * (c.x1 - last[0]), last[1] + 2 / 3 * (c.y1 - last[1])]; c2 = [c.x + 2 / 3 * (c.x1 - c.x), c.y + 2 / 3 * (c.y1 - c.y)]; }
      if (c.type === 'Q') cur.quad = true; /* Handbuch: TrueType-Schrift öffnen behält quadratische Kurven (ein Off-Curve-Punkt je Segment) */
      cur.pts[cur.pts.length - 1].r = P2(c1); cur.pts.push({ a: P2([c.x, c.y]), l: P2(c2), r: P2([c.x, c.y]), smooth: false }); last = [c.x, c.y];
    } else if (c.type === 'Z') { cur.closed = true; close(); }
  }
  if (cur) { cur.closed = false; out.push(cur); }
  for (const P of out) for (const q of P.pts) q.smooth = isSmooth(q);
  return out;
}
function isSmooth(q) { const d1 = [q.a[0] - q.l[0], q.a[1] - q.l[1]], d2 = [q.r[0] - q.a[0], q.r[1] - q.a[1]]; const l1 = Math.hypot(...d1), l2 = Math.hypot(...d2); if (l1 < 0.01 || l2 < 0.01) return false; return Math.abs(d1[0] * d2[1] - d1[1] * d2[0]) / (l1 * l2) < 0.02 && d1[0] * d2[0] + d1[1] * d2[1] > 0; }

const covGlyphs = (cov) => (!cov ? [] : cov.format === 1 ? cov.glyphs : (cov.ranges || []).flatMap((r) => Array.from({ length: r.end - r.start + 1 }, (_, i) => r.start + i)));
function classOf(cd, gid) { if (!cd) return 0; if (cd.format === 1) { const i = gid - cd.startGlyph; return i >= 0 && i < cd.classes.length ? cd.classes[i] : 0; } for (const r of cd.ranges || []) if (gid >= r.start && gid <= r.end) return r.classId; return 0; }
const subtablesOf = (lk) => (lk.subtables || []).map((s) => (s && s.extension ? s.extension : s));
// Kerning aus GPOS (Paare und Klassen → Gruppen wie Glyphs) und aus der alten kern-Tabelle
function readKerning(ot, nameOf, glyphs) {
  const pairs = new Map(); const groupL = new Map(), groupR = new Map();
  const put = (l, r, v) => { if (!v) return; const k = l + '|' + r; if (!pairs.has(k)) pairs.set(k, v); };
  const gpos = ot.tables.gpos; if (gpos && gpos.lookups) {
    const kernIdx = new Set(); for (const f of gpos.features || []) if (f.tag === 'kern') for (const i of f.feature.lookupListIndexes) kernIdx.add(i);
    for (const i of kernIdx) { const lk = gpos.lookups[i]; if (!lk || (lk.lookupType !== 2 && lk.lookupType !== 9)) continue;
      for (const st of subtablesOf(lk)) {
        if (!st || st.error) continue; const cov = covGlyphs(st.coverage);
        if (st.posFormat === 1) cov.forEach((g, ci) => { for (const pr of st.pairSets[ci] || []) put(nameOf(g), nameOf(pr.secondGlyph), pr.value1 && pr.value1.xAdvance); });
        else if (st.posFormat === 2) {
          const c1 = new Map(), c2 = new Map();
          for (const g of cov) { const c = classOf(st.classDef1, g); if (!c1.has(c)) c1.set(c, []); c1.get(c).push(g); }
          for (let g = 0; g < ot.glyphs.length; g++) { const c = classOf(st.classDef2, g); if (c === 0) continue; if (!c2.has(c)) c2.set(c, []); c2.get(c).push(g); }
          const gname = (list) => nameOf(list.slice().sort((a, b) => a - b)[0]);
          const L = new Map(), R = new Map();
          for (const [c, list] of c1) { const n = gname(list); L.set(c, list.length > 1 ? '@' + n : n); if (list.length > 1) for (const g of list) if (!groupL.has(nameOf(g))) groupL.set(nameOf(g), n); }
          for (const [c, list] of c2) { const n = gname(list); R.set(c, list.length > 1 ? '@' + n : n); if (list.length > 1) for (const g of list) if (!groupR.has(nameOf(g))) groupR.set(nameOf(g), n); }
          for (const [ca, ln] of L) for (const [cb, rn] of R) { const rec = st.classRecords[ca] && st.classRecords[ca][cb]; put(ln, rn, rec && rec.value1 && rec.value1.xAdvance); }
        }
      } }
  }
  if (!pairs.size && ot.kerningPairs) for (const k in ot.kerningPairs) { const [a, b] = k.split(',').map(Number); put(nameOf(a), nameOf(b), ot.kerningPairs[k]); }
  // Gruppen an die Glyphen schreiben: linke Seite eines Paares = rightGroup der Glyphe (wie Glyphs)
  for (const g of glyphs) { if (groupL.has(g.name)) g.rightGroup = groupL.get(g.name); if (groupR.has(g.name)) g.leftGroup = groupR.get(g.name); }
  return [...pairs].map(([k, v]) => { const [left, right] = k.split('|'); return { left, right, value: v }; });
}
// GSUB als Feature-Code: einzeln, mehrfach, Alternativen, Ligaturen und verkettete Kontext-Regeln (alle drei Formate);
// Lookups, auf die eine Kontext-Regel verweist, stehen als eigene „lookup IMP_n“-Blöcke im Präfix
const classGlyphs = (cd, cls) => { if (!cd) return []; if (cd.format === 1) return (cd.classes || []).map((c, i) => (c === cls ? cd.startGlyph + i : -1)).filter((x) => x >= 0); return (cd.ranges || []).filter((r) => r.value === cls || r.classId === cls).flatMap((r) => Array.from({ length: r.end - r.start + 1 }, (_, i) => r.start + i)); };
function readFeatures(ot, nameOf) {
  const gsub = ot.tables.gsub; if (!gsub || !gsub.lookups) return { code: '', skipped: 0 };
  let skipped = 0; const byTag = new Map(); const standalone = new Map();
  for (const f of gsub.features || []) { if (!byTag.has(f.tag)) byTag.set(f.tag, new Set()); for (const i of f.feature.lookupListIndexes) byTag.get(f.tag).add(i); }
  const grp = (ids) => (ids.length === 1 ? nameOf(ids[0]) : '[' + ids.map(nameOf).join(' ') + ']');
  const typeOf = (lk) => (lk.lookupType === 7 ? ((lk.subtables[0] || {}).extension || {}).lookupType || 7 : lk.lookupType);
  const simple = (i) => { const lk = gsub.lookups[i]; const out = []; if (!lk) return out; const t = typeOf(lk);
    for (const st of subtablesOf(lk)) { if (!st) continue; const cov = covGlyphs(st.coverage);
      if (t === 1) cov.forEach((g, ci) => { const to = st.substFormat === 1 ? (g + st.deltaGlyphId) & 0xffff : st.substitute[ci]; if (to != null) out.push('sub ' + nameOf(g) + ' by ' + nameOf(to) + ';'); });
      else if (t === 2) cov.forEach((g, ci) => { const sq = st.sequences && st.sequences[ci]; if (sq) out.push('sub ' + nameOf(g) + ' by ' + (sq.length ? sq.map(nameOf).join(' ') : 'NULL') + ';'); });
      else if (t === 3) cov.forEach((g, ci) => { const alts = st.alternateSets && st.alternateSets[ci]; if (alts && alts.length) out.push('sub ' + nameOf(g) + ' from [' + alts.map(nameOf).join(' ') + '];'); });
      else if (t === 4) cov.forEach((g, ci) => { for (const lg of (st.ligatureSets && st.ligatureSets[ci]) || []) out.push('sub ' + [g, ...lg.components].map(nameOf).join(' ') + ' by ' + nameOf(lg.ligGlyph) + ';'); });
      else return null; }
    return out; };
  const ref = (li) => { if (!standalone.has(li)) { const body = simple(li); standalone.set(li, body && body.length ? body : null); } return standalone.get(li) ? 'IMP_' + li : null; };
  /* eine Kontext-Regel: back/input/ahead = Listen von Glyphenlisten (back schon in Lesereihenfolge) */
  const ctxLine = (back, input, ahead, recs) => { if ([...back, ...input, ...ahead].some((x) => !x.length)) return null;
    const at = new Map(); for (const r of recs || []) { const n = ref(r.lookupListIndex); if (!n) return null; at.set(r.sequenceIndex, (at.get(r.sequenceIndex) || []).concat(n)); }
    if (!at.size) return 'ignore sub ' + [...back.map(grp), ...input.map((x) => grp(x) + "'"), ...ahead.map(grp)].join(' ') + ';';
    return 'sub ' + [...back.map(grp), ...input.map((x, k) => grp(x) + "'" + (at.has(k) ? at.get(k).map((n) => ' lookup ' + n).join('') : '')), ...ahead.map(grp)].join(' ') + ';'; };
  const context = (i) => { const lk = gsub.lookups[i]; const out = []; let bad = 0;
    for (const st of subtablesOf(lk)) { if (!st) continue; let lines = [];
      if (st.substFormat === 3) lines.push(ctxLine((st.backtrackCoverage || []).map(covGlyphs).reverse(), (st.inputCoverage || []).map(covGlyphs), (st.lookaheadCoverage || []).map(covGlyphs), st.lookupRecords));
      else if (st.substFormat === 1) covGlyphs(st.coverage).forEach((g, ci) => { for (const r of (st.chainRuleSets || [])[ci] || []) lines.push(ctxLine(r.backtrack.slice().reverse().map((x) => [x]), [[g], ...r.input.map((x) => [x])], r.lookahead.map((x) => [x]), r.lookupRecords)); });
      else if (st.substFormat === 2) { const cov = new Set(covGlyphs(st.coverage)); (st.chainClassSet || []).forEach((set, cls) => { if (!set || !set.length) return; const first = classGlyphs(st.inputClassDef, cls).filter((g) => cov.has(g)); if (!first.length) return;
        for (const r of set) { const C = (cd, list) => list.map((c) => (c === 0 ? [] : classGlyphs(cd, c))); lines.push(ctxLine(C(st.backtrackClassDef, r.backtrack.slice().reverse()), [first, ...C(st.inputClassDef, r.input)], C(st.lookaheadClassDef, r.lookahead), r.lookupRecords)); } }); }
      for (const l of lines) if (l) out.push(l); else bad++; }
    return { out, bad }; };
  let code = '';
  for (const [tag, idx] of byTag) {
    const lines = [];
    for (const i of [...idx].sort((a, b) => a - b)) { const lk = gsub.lookups[i]; if (!lk) continue; const t = typeOf(lk);
      if (t === 6) { const c = context(i); skipped += c.bad ? 1 : 0; if (c.out.length) { lines.push('lookup ' + tag + '_ctx' + i + ' {'); lines.push(...c.out.map((l) => '    ' + l)); lines.push('} ' + tag + '_ctx' + i + ';'); } continue; }
      const b = simple(i); if (b === null) { skipped++; continue; } lines.push(...b); }
    if (lines.length) code += 'feature ' + tag + ' {\n' + [...new Set(lines)].map((l) => '    ' + l).join('\n') + '\n} ' + tag + ';\n\n';
  }
  const pre = [...standalone].filter(([, b]) => b).map(([li, b]) => 'lookup IMP_' + li + ' {\n' + b.map((l) => '    ' + l).join('\n') + '\n} IMP_' + li + ';').join('\n\n');
  return { code: ((pre ? pre + '\n\n' : '') + code).trim(), skipped };
}
const nm = (ot, id) => { const n = ot.names; const e = (n.windows && n.windows[id]) || (n.macintosh && n.macintosh[id]) || n[id]; return e ? e.en || Object.values(e)[0] : ''; };
// PostScript-Hinting-Werte aus dem CFF Private DICT: Ausrichtungszonen → Overshoots je Metrik, StdHW/StdVW + StemSnap → Stämme, BlueScale/Shift/Fuzz → Master-Parameter
// CFF-DICT lesen (Zahlen, Kommazahlen, Operatoren); Delta-Arrays werden aufsummiert
export function readCFFPrivate(cff, off, size) {
  const u = cff; const out = {}; let ops = []; let i = off; const end = off + size;
  const NAMES = { 6: 'blueValues', 7: 'otherBlues', 10: 'stdHW', 11: 'stdVW', 1209: 'blueScale', 1210: 'blueShift', 1211: 'blueFuzz', 1212: 'stemSnapH', 1213: 'stemSnapV' }; const DELTA = new Set([6, 7, 1212, 1213]);
  while (i < end) { const b = u[i];
    if (b <= 21) { let op = b; i++; if (b === 12) { op = 1200 + u[i]; i++; } const nm = NAMES[op]; if (nm) { if (DELTA.has(op)) { let acc = 0; out[nm] = ops.map((v) => (acc += v)); } else out[nm] = ops[0]; } ops = []; }
    else if (b === 28) { ops.push(((u[i + 1] << 24) >> 16) | u[i + 2]); i += 3; }
    else if (b === 29) { ops.push((u[i + 1] << 24) | (u[i + 2] << 16) | (u[i + 3] << 8) | u[i + 4]); i += 5; }
    else if (b === 30) { let str = ''; i++; let done = false; while (!done && i < end) { const x = u[i++]; for (const n of [x >> 4, x & 15]) { if (n === 15) { done = true; break; } str += n < 10 ? String(n) : n === 10 ? '.' : n === 11 ? 'E' : n === 12 ? 'E-' : n === 14 ? '-' : ''; } } ops.push(parseFloat(str)); }
    else if (b >= 32 && b <= 246) { ops.push(b - 139); i++; }
    else if (b >= 247 && b <= 250) { ops.push((b - 247) * 256 + u[i + 1] + 108); i += 2; }
    else if (b >= 251 && b <= 254) { ops.push(-(b - 251) * 256 - u[i + 1] - 108); i += 2; }
    else i++; }
  return out;
}
export function psPrivate(ot, project, bytes) {
  const top = ot.tables.cff && ot.tables.cff.topDict; if (!top || !top.private || !bytes) return false;
  const cff = GW.readTables(bytes).tables['CFF ']; if (!cff) return false; const pd = readCFFPrivate(cff, +top.private[1], +top.private[0]);
  return applyPSPrivate(project, pd);
}
/* Private-DICT-Werte (CFF oder Type 1) → Overshoots, Stämme, Blue-Parameter */
export function applyPSPrivate(project, pd) {
  const m = project.masters[0]; const arr = (v) => (Array.isArray(v) ? v.map(Number) : v != null ? [+v] : []);
  const pairs = (v) => { const a = arr(v); const out = []; for (let i = 0; i + 1 < a.length; i += 2) out.push([a[i], a[i + 1]]); return out; };
  const zones = pairs(pd.blueValues).concat(pairs(pd.otherBlues)); let any = false;
  if (zones.length) { const z = {}; const pos = { baseline: 0, xHeight: +project.xHeight, capHeight: +project.capHeight, ascender: +project.ascender, descender: +project.descender };
    for (const [a, b] of zones) for (const k in pos) { if (z[k] != null) continue; if (k === 'baseline' || k === 'descender' ? b === pos[k] : a === pos[k]) { z[k] = k === 'baseline' || k === 'descender' ? a - b : b - a; break; } }
    if (Object.keys(z).length) { for (const k in pos) if (z[k] == null) z[k] = 0; m.zones = z; any = true; } }
  const H = [...new Set(arr(pd.stdHW).concat(arr(pd.stemSnapH)).filter((x) => x > 0).map(Math.round))], V = [...new Set(arr(pd.stdVW).concat(arr(pd.stemSnapV)).filter((x) => x > 0).map(Math.round))];
  if (H.length || V.length) { project.stemDefs = H.map((_, i) => ({ name: 'H' + (i + 1), horizontal: true })).concat(V.map((_, i) => ({ name: 'V' + (i + 1) }))); m.stemValues = H.concat(V); if (H[0]) m.stemH = H[0]; if (V[0]) m.stemV = V[0]; any = true; }
  const cps = []; for (const [k, n, def] of [['blueScale', 'blueScale', 0.039625], ['blueShift', 'blueShift', 7], ['blueFuzz', 'blueFuzz', 1]]) if (pd[k] != null && +pd[k] !== def) cps.push({ name: n, value: +pd[k] });
  if (cps.length) { m.customParams = (m.customParams || []).concat(cps); any = true; }
  return any;
}
export function fontFromOpenType(bytes, fileName) {
  const ot = GW.parseFont(bytes); const warnings = [];
  const fam = nm(ot, 'preferredFamily') || nm(ot, 'fontFamily') || ot.names.fontFamily && ot.names.fontFamily.en || fileName.replace(/\.[^.]+$/, '');
  const style = nm(ot, 'preferredSubfamily') || nm(ot, 'fontSubfamily') || 'Regular';
  const os2 = ot.tables.os2 || {}; const upm = ot.unitsPerEm || 1000;
  const project = clone(GW.DEFAULT_PROJECT);
  Object.assign(project, { familyName: fam, styleName: style, unitsPerEm: upm, ascender: ot.ascender, descender: ot.descender, capHeight: os2.sCapHeight || Math.round(upm * 0.7), xHeight: os2.sxHeight || Math.round(upm * 0.5), italicAngle: (ot.tables.post || {}).italicAngle || 0,
    designer: nm(ot, 'designer'), designerURL: nm(ot, 'designerURL'), manufacturer: nm(ot, 'manufacturer'), copyright: nm(ot, 'copyright'), license: nm(ot, 'license'), version: (String(nm(ot, 'version')).match(/\d+\.\d+/) || ['1.000'])[0], autoComposites: false });
  const wc = os2.usWeightClass || 400; project.masters = [{ name: style, loc: wc }]; project.instances = [{ name: style, loc: wc, weightClass: wc }];
  if (os2.sTypoAscender != null) Object.assign(project.masters[0], { typoAscender: os2.sTypoAscender, typoDescender: os2.sTypoDescender, typoLineGap: os2.sTypoLineGap, winAscent: os2.usWinAscent, winDescent: os2.usWinDescent });
  if (ot.tables.hhea) Object.assign(project.masters[0], { hheaAscender: ot.tables.hhea.ascender, hheaDescender: ot.tables.hhea.descender, hheaLineGap: ot.tables.hhea.lineGap });
  if (os2.achVendID && /^[\x20-\x7e]{4}$/.test(os2.achVendID) && os2.achVendID.trim() !== 'UKWN') project.vendorID = os2.achVendID;
  if (ot.tables.fvar) warnings.push('Variable font: only the default instance is imported.');
  try { psPrivate(ot, project, bytes); } catch (e) { /* ohne Hinting-Werte weiter */ }
  try { const u8b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); const sig = (u8b[0] << 24 | u8b[1] << 16 | u8b[2] << 8 | u8b[3]) >>> 0; if (sig === 0x00010000 || sig === 0x74727565) { const cps = ttTablesToParams(GW.readTables(u8b).tables); if (cps.length) { project.customParams = (project.customParams || []).concat(cps); warnings.push('TrueType hinting: fpgm, prep and cvt were kept as Custom Parameters; glyph instructions are not imported.'); } } } catch (e) { /* ohne TT-Tabellen weiter */ }
  // Anweisungen der einzelnen Glyphen (glyf) behalten: beim Export wieder eingesetzt, solange die Punktzahl gleich bleibt
  const progOf = (() => { try { const u8b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); const T = GW.readTables(u8b).tables; if (!T.glyf || !T.loca || !T.head) return () => null;
    const long = new DataView(T.head.buffer, T.head.byteOffset).getInt16(50) === 1; const lv = new DataView(T.loca.buffer, T.loca.byteOffset, T.loca.byteLength); const N = T.loca.length / (long ? 4 : 2) - 1; const off = (i) => (long ? lv.getUint32(4 * i) : 2 * lv.getUint16(2 * i));
    const entry = (i) => (i >= 0 && i < N ? T.glyf.slice(off(i), off(i + 1)) : null);
    return (gi) => { const d = entry(gi); if (!d || d.length < 12) return null; const gp = glyphPoints(entry, gi); if (!gp) return null; let code = null;
      if (gp.simple) { const il = gp.simple.il; if (il) code = d.slice(gp.simple.instrStart, gp.simple.instrStart + il); }
      else if (gp.composite.hasInstr) { const dv = new DataView(d.buffer, d.byteOffset, d.byteLength); const il = dv.getUint16(gp.composite.end); if (il) code = d.slice(gp.composite.end + 2, gp.composite.end + 2 + il); }
      return code && code.length ? { pts: gp.pts.length, asm: disassemble(code), ...(gp.simple ? { glyf: toB64(d.slice(0, gp.simple.end)) } : {}) } : null; }; } catch (e) { return () => null; } })();
  let nProg = 0, nComp = 0;
  const used = new Set(); const names = [];
  for (let i = 0; i < ot.glyphs.length; i++) { const g = ot.glyphs.get(i); let n = g.name && /^[A-Za-z_.][\w.\-]*$/.test(g.name) ? g.name : g.unicode != null ? GW.glyphNameFor(String.fromCodePoint(g.unicode)) : 'glyph' + i; if (i === 0) n = '.notdef'; else if (!(app.settings && app.settings.keepImportNames)) { const pm = /^(?:uni([0-9A-F]{4})|u([0-9A-F]{5,6}))(\..+)?$/.exec(n); const cp = pm ? parseInt(pm[1] || pm[2], 16) : null; if (cp != null) { const nn = GW.glyphNameFor(String.fromCodePoint(cp)); if (nn && !/^uni|^u[0-9A-F]{5}/.test(nn)) n = nn + (pm[3] || ''); } } /* wie Glyphs: Produktionsnamen → lesbare Namen (Settings › User Settings) */ let k = n, j = 1; while (used.has(k)) k = n + '.' + String(j++).padStart(3, '0'); used.add(k); names.push(k); }
  const nameOf = (i) => names[i] || 'glyph' + i;
  const m = style; const glyphs = [];
  for (let i = 0; i < ot.glyphs.length; i++) {
    const g = ot.glyphs.get(i); const name = nameOf(i); if (name === '.notdef' || name === '.null') continue;
    let paths = []; try { paths = commandsToPaths((g.path && g.path.commands) || []); } catch (e) { warnings.push('Could not read outlines of ' + name); }
    const uni = g.unicode != null ? g.unicode : null;
    const tp = progOf(i); if (tp) { nProg++; if (tp.glyf) tp.sig = pathSig(paths); }
    // TrueType-Komponenten bleiben Komponenten (wie Glyphs), solange sie nur verschoben/skaliert sind
    let comps = []; if (g.isComposite && (g.components || []).length && g.components.every((c) => !c.matchedPoints && !c.scale01 && !c.scale10 && c.glyphIndex > 0 && c.glyphIndex < ot.glyphs.length && c.glyphIndex !== i)) {
      comps = g.components.map((c) => ({ ref: nameOf(c.glyphIndex), x: c.dx, y: c.dy, ...(c.xScale !== 1 || c.yScale !== 1 ? { sx: c.xScale, sy: c.yScale } : {}) })); paths = []; nComp++; }
    const more = (g.unicodes || []).filter((u) => u !== uni); /* mehrere Unicodes je Glyphe behalten */
    glyphs.push({ name, unicode: uni, ...(more.length ? { moreUnicodes: more } : {}), layers: { [m]: { width: g.advanceWidth || 0, paths, components: comps, anchors: [], ...(tp ? { ttProgram: tp } : {}) } }, keys: {}, leftGroup: '', rightGroup: '' });
  }
  if (ot.outlinesFormat === 'truetype' && glyphs.some((g) => /\.\d{3}$/.test(g.name))) warnings.push('Some glyph names were duplicated and got a number.');
  const f = new Font(project, glyphs);
  try { project.kerning = readKerning(ot, nameOf, glyphs); } catch (e) { warnings.push('Kerning could not be read: ' + e.message); }
  try { const fe = readFeatures(ot, nameOf); project.features = fe.code; if (fe.skipped) warnings.push(fe.skipped + ' feature rule group(s) (contextual, marks) are not imported – the automatic features rebuild most of them.'); } catch (e) { warnings.push('Features could not be read: ' + e.message); }
  if (ot.outlinesFormat === 'truetype') warnings.push('TrueType curves were converted to cubic curves' + (nComp ? '; ' + nComp + ' composite glyph(s) kept their components.' : '.'));
  if (nProg) warnings.push('TrueType instructions of ' + nProg + ' glyph(s) were kept; they are written again on export as long as the outline keeps its point count.');
  f.reindex(); f.warnings = warnings; f.rev = 0;
  return f;
}

// ================= Type 1 (.pfb/.pfa; Handbuch „Opening Font Files“) =================
export function fontFromType1(bytes, fileName) {
  const T = parseType1(bytes); const I = T.info; const warnings = [];
  const upm = Math.round(1 / (Math.abs(I.fontMatrix[0]) || 0.001)) || 1000; const sc = upm * (I.fontMatrix[0] || 0.001); /* Einheiten auf upm */
  const fam = I.familyName || (I.fontName || fileName.replace(/\.[^.]+$/, '')).split('-')[0];
  let style = (I.fullName && fam && I.fullName.startsWith(fam) ? I.fullName.slice(fam.length).trim() : '') || I.weight || 'Regular'; if (/^(Book|Roman|Normal|Medium)$/i.test(style) && !/Medium/i.test(I.weight || '')) style = 'Regular';
  const byName = new Map(T.glyphs.map((g) => [g.name, g]));
  const S = (v) => Math.round(v * sc * 100) / 100;
  const cmdsOf = (g) => g.cmds.map((c) => { const o = { type: c.type }; for (const k of ['x', 'y', 'x1', 'y1', 'x2', 'y2']) if (c[k] != null) o[k] = S(c[k]); return o; });
  const bbox = (n, top) => { const g = byName.get(n); if (!g || !g.cmds.length) return null; let v = top ? -1e9 : 1e9; for (const c of g.cmds) if (c.y != null) v = top ? Math.max(v, S(c.y)) : Math.min(v, S(c.y)); return v; };
  const project = clone(GW.DEFAULT_PROJECT);
  const capH = bbox('H', true) ?? Math.round(upm * 0.7), xH = bbox('x', true) ?? Math.round(upm * 0.5), asc = bbox('d', true) ?? bbox('h', true) ?? Math.round(upm * 0.75), desc = bbox('p', false) ?? Math.round(-upm * 0.25);
  const wc = { thin: 100, hairline: 100, extralight: 200, ultralight: 200, light: 300, regular: 400, book: 400, roman: 400, normal: 400, medium: 500, semibold: 600, demibold: 600, bold: 700, extrabold: 800, ultrabold: 800, black: 900, heavy: 900 }[String(I.weight || '').toLowerCase().replace(/[\s-]/g, '')] || 400;
  Object.assign(project, { familyName: fam, styleName: style, unitsPerEm: upm, ascender: Math.round(asc), descender: Math.round(desc), capHeight: Math.round(capH), xHeight: Math.round(xH), italicAngle: I.italicAngle || 0,
    copyright: I.copyright || I.notice || '', version: (String(I.version || '').match(/\d+\.\d+/) || ['1.000'])[0] });
  project.masters = [{ name: style, loc: wc }]; project.instances = [{ name: style, loc: wc, weightClass: wc }];
  try { applyPSPrivate(project, { blueValues: I.blueValues.map((v) => v * sc), otherBlues: I.otherBlues.map((v) => v * sc), stdHW: I.stdHW, stdVW: I.stdVW, stemSnapH: I.stemSnapH, stemSnapV: I.stemSnapV }); } catch (e) { /* ohne Zonen weiter */ }
  const uniOf = (n) => { try { const gi = GW.glyphInfo(n); return gi && gi.unicode != null ? gi.unicode : null; } catch (e) { return null; } };
  const enc = new Map(); for (const [code, n] of T.encoding) if (!enc.has(n)) enc.set(n, code);
  const glyphs = []; let nSeac = 0, nErr = 0;
  for (const g of T.glyphs) { if (g.name === '.notdef') continue; if (g.error) nErr++;
    let paths = []; try { paths = commandsToPaths(cmdsOf(g)); } catch (e) { nErr++; }
    const comps = []; if (g.seac && g.seac.base && g.seac.accent) { comps.push({ ref: g.seac.base, x: 0, y: 0 }, { ref: g.seac.accent, x: S(g.seac.dx), y: S(g.seac.dy) }); nSeac++; }
    let uni = uniOf(g.name); if (uni == null && enc.has(g.name) && enc.get(g.name) >= 32) uni = /^(uni|u)[0-9A-F]{4,6}$/.test(g.name) ? parseInt(g.name.replace(/^uni|^u/, ''), 16) : null;
    glyphs.push({ name: g.name, unicode: uni, layers: { [style]: { width: S(g.width), paths, components: comps, anchors: [] } }, keys: {}, leftGroup: '', rightGroup: '' }); }
  if (nSeac) warnings.push(nSeac + ' accented glyph(s) (seac) became components.');
  if (nErr) warnings.push(nErr + ' glyph(s) could not be read completely.');
  warnings.push('Type 1 fonts carry no kerning or OpenType features; hints were not imported.');
  const f = new Font(project, glyphs); f.reindex(); f.warnings = warnings; f.rev = 0; return f;
}

// ================= UFO =================
// files: Map pfad -> Datei (File) aus einem Ordner; liest .ufo oder .designspace
export async function fontFromFolder(files) {
  const texts = new Map(); for (const [p, file] of files) if (/\.(plist|glif|fea|designspace|txt)$/i.test(p)) texts.set(p.replace(/\\/g, '/'), await file.text());
  const readText = (p) => texts.get(p.replace(/\\/g, '/').replace(/\/\.\//g, '/')) ?? null;
  const ds = [...texts.keys()].find((p) => /\.designspace$/i.test(p));
  let res, ufoPath = null;
  if (ds) res = GW.parseDesignspace(ds, readText);
  else { const meta = [...texts.keys()].find((p) => /(^|\/)[^/]+\.ufo\/metainfo\.plist$/i.test(p)) || [...texts.keys()].find((p) => /metainfo\.plist$/i.test(p)); if (!meta) throw new Error('No UFO found in this folder (metainfo.plist is missing).'); ufoPath = meta.replace(/\/?metainfo\.plist$/i, ''); res = GW.parseUFO(ufoPath, readText); }
  const f = Font.fromEngine(res); f.warnings = res.warnings || [];
  try { applyUFODetails(f, ufoSources(f, readText, ds, ufoPath), readText); } catch (e) { console.warn(e); }
  return f;
}
// .ufoz (ZIP) entpacken
export function unzip(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); const out = new Map(); let e = u8.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('Not a ZIP file');
  const n = dv.getUint16(e + 10, true); let o = dv.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) { const meth = dv.getUint16(o + 10, true), csize = dv.getUint32(o + 20, true), nl = dv.getUint16(o + 28, true), xl = dv.getUint16(o + 30, true), cl = dv.getUint16(o + 32, true), lo = dv.getUint32(o + 42, true); const name = new TextDecoder().decode(u8.subarray(o + 46, o + 46 + nl));
    const lnl = dv.getUint16(lo + 26, true), lxl = dv.getUint16(lo + 28, true); const data = u8.subarray(lo + 30 + lnl + lxl, lo + 30 + lnl + lxl + csize);
    if (!name.endsWith('/')) out.set(name, meth === 8 ? inflate(data, { raw: true }) : data.slice()); o += 46 + nl + xl + cl; }
  return out;
}
const fileLike = (u8) => ({ text: async () => new TextDecoder().decode(u8) });

// ================= Öffnen-Weiche =================
const noAlign = (f) => { if (app.settings && app.settings.importNoAutoAlign && f && f.project) f.project.autoAlign = false; return f; }; /* Settings › User Settings */
export async function openFile(file, handle) {
  const n = lower(file.name);
  try {
    if (n.endsWith('.glyphsproject')) { const PJ = await import('./glyphsproject.js'); PJ.openProjectText(await file.text(), file.name, handle); return; }
    if (n.endsWith('.glyphs')) { openText(await file.text(), file.name, handle); return; }
    if (/\.(ttc|otc)$/.test(n)) { const u8 = new Uint8Array(await file.arrayBuffer()); if (!isTTC(u8)) throw new Error('not a font collection'); const c = await chooseFromTTC(u8, file.name); if (!c) return; const f = fontFromOpenType(c.data, file.name); f.viewOnly = true; setFont(f, (c.name || file.name.replace(/\.[^.]+$/, '')).replace(/[\\/:*?"<>|]+/g, '') + '.glyphs'); toast('Imported “' + (c.name || file.name) + '” from the collection: ' + f.glyphs.length + ' glyphs.', 'ok', 5000); return; }
    if (/\.(pfb|pfa)$/.test(n)) { const f = noAlign(fontFromType1(new Uint8Array(await file.arrayBuffer()), file.name)); f.viewOnly = true; setFont(f, file.name.replace(/\.[^.]+$/, '') + '.glyphs'); toast('Opened “' + file.name + '”: ' + f.glyphs.length + ' glyphs. Save it as a source file with File › Save As…', 'ok', 5000); return; }
    if (FONT_EXT.test(n)) { const t0 = performance.now(); const f = noAlign(fontFromOpenType(new Uint8Array(await file.arrayBuffer()), file.name)); f.viewOnly = true; setFont(f, file.name.replace(/\.[^.]+$/, '') + '.glyphs'); toast('Imported “' + file.name + '”: ' + f.glyphs.length + ' glyphs, ' + (f.project.kerning || []).length + ' kerning pairs (' + Math.round(performance.now() - t0) + ' ms). View-only like in Glyphs: File › Save As… makes it an editable .glyphs source.', 'ok', 6000); return; }
    if (/\.(ufoz|zip)$/.test(n)) { const z = unzip(new Uint8Array(await file.arrayBuffer())); const m = new Map([...z].map(([p, d]) => [p, fileLike(d)])); if (await openPackageFiles(m)) return; const f = await fontFromFolder(m); setFont(f, file.name.replace(/\.[^.]+$/, '') + '.glyphs'); if (/\.ufoz$/i.test(n)) await rememberUFO(m, file.name.replace(/\.ufoz$/i, '.ufo'), null); await rememberIncludes(m); toast('Imported UFO “' + file.name + '”: ' + f.glyphs.length + ' glyphs.', 'ok', 5000); return; }
    if (/\.(svg|pdf|ai|eps)$/.test(n)) { await importOutlinesFile(file); return; }
    if (n.endsWith('.fea')) { await importFeaDlg(file); return; }
    toast('Ductus cannot open “' + file.name + '”. Supported: .glyphs, .otf, .ttf, .ttc, .pfb, .woff, .ufoz, UFO folders, .svg/.pdf outlines.', 'err', 7000);
  } catch (e) { console.error(e); toast('Could not open “' + file.name + '”: ' + e.message, 'err', 8000); }
}
export async function openFolderFiles(files, label, handle) {
  try { if (await openPackageFiles(files, handle)) return; const f = noAlign(await fontFromFolder(files)); setFont(f, (label || f.project.familyName || 'Imported').replace(/\.(ufo|designspace)$/i, '') + '.glyphs'); await rememberUFO(files, label, handle); await rememberIncludes(files); toast('Imported “' + (label || 'UFO') + '”: ' + f.glyphs.length + ' glyphs, ' + f.masters.length + ' master(s).', 'ok', 5000); }
  catch (e) { console.error(e); toast('Could not import the folder: ' + e.message, 'err', 8000); }
}
export async function walkDir(dir, base = '', out = new Map()) { for await (const [name, h] of dir.entries()) { const p = base ? base + '/' + name : name; if (h.kind === 'directory') await walkDir(h, p, out); else out.set(p, await h.getFile()); } return out; }
export async function openUFOFolder() {
  if ('showDirectoryPicker' in window) { try { const d = await window.showDirectoryPicker({ id: 'flyfont-ufo', mode: 'readwrite' }); const files = await walkDir(d, d.name); await openFolderFiles(files, d.name, d); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const inp = document.createElement('input'); inp.type = 'file'; inp.webkitdirectory = true; inp.onchange = () => { const m = new Map([...inp.files].map((f) => [f.webkitRelativePath || f.name, f])); openFolderFiles(m, (inp.files[0] && (inp.files[0].webkitRelativePath || '').split('/')[0]) || 'UFO'); }; inp.click();
}
export async function openAnyDialog() {
  if ('showOpenFilePicker' in window) {
    try { const [h] = await window.showOpenFilePicker({ types: [{ description: 'Fonts', accept: { 'application/octet-stream': ['.glyphs', '.glyphsproject', '.otf', '.ttf', '.ttc', '.otc', '.pfb', '.pfa', '.woff', '.ufoz'] } }] }); const f = await h.getFile(); await openFile(f, /\.glyphs$/i.test(f.name) ? h : null); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.glyphs,.otf,.ttf,.ttc,.otc,.pfb,.pfa,.woff,.ufoz,.zip'; inp.onchange = () => { if (inp.files[0]) openFile(inp.files[0]); }; inp.click();
}
// Ablegen: Schriften, UFO-Ordner und Umriss-Dateien (vor dem einfachen .glyphs-Ablegen)
export function initDrop() {
  window.__ffOpenFile = openFile; /* für Tests und Skripte */
  window.__ffImportOutlines = importOutlinesMany;
  window.addEventListener('drop', async (e) => {
    const items = [...(e.dataTransfer.items || [])]; const fl = e.dataTransfer.files[0];
    /* Edit-Ansicht: Bilddateien (auch PDF/TIFF/PSD, SVG auf einer SVG-Ebene) landen als Bild in der Ebene – das erledigt editextras.js an der Zeichenfläche */
    if (fl && e.target && e.target.closest && e.target.closest('#editCanvas') && activeLayer() && [...e.dataTransfer.files].every(dropIsImage)) return;
    /* Bilder (PNG/JPEG/GIF/WebP) gehören auf eine Glyphen-Kachel oder in die Edit-Ansicht (Handbuch „Images“), nicht ins Öffnen */
    if (fl && [...e.dataTransfer.files].every((x) => /\.(png|jpe?g|gif|webp)$/i.test(x.name))) { if (e.target && e.target.closest && e.target.closest('canvas')) return; e.preventDefault(); e.stopImmediatePropagation(); document.body.classList.remove('dropping'); toast('Drop images onto a glyph cell in Font View or onto a glyph in Edit View.', 'info', 3500); return; }
    const entry = items[0] && items[0].webkitGetAsEntry && items[0].webkitGetAsEntry();
    if (entry && entry.isDirectory) { e.preventDefault(); e.stopImmediatePropagation(); document.body.classList.remove('dropping'); const files = new Map(); await readEntry(entry, entry.name, files); openFolderFiles(files, entry.name); return; }
    { const many = [...(e.dataTransfer.files || [])].filter((x) => /\.(svg|pdf|ai|eps)$/i.test(x.name)); if (many.length > 1 || (many.length === 1 && !activeLayer() && app.font.glyph(baseName(many[0].name)))) { e.preventDefault(); e.stopImmediatePropagation(); document.body.classList.remove('dropping'); importOutlinesMany(many); return; } }
    { const imgs = [...(e.dataTransfer.files || [])].filter((x) => /\.(png|jpe?g|gif|webp|tiff?|bmp)$/i.test(x.name)); const t = curTab();
      if (imgs.length && t && t.type === 'font' && e.target.closest && e.target.closest('#fontGrid')) { const n = window.__ffGlyphAt ? window.__ffGlyphAt(e) : null;
        if (n) { e.preventDefault(); e.stopImmediatePropagation(); document.body.classList.remove('dropping'); await placeImageInGlyph(n, imgs[0]); return; } } } /* Bild auf eine Zelle der Übersicht (Handbuch) */
    { const py = [...(e.dataTransfer.files || [])].filter((x) => /\.py$/i.test(x.name)); if (py.length) { e.preventDefault(); e.stopImmediatePropagation(); document.body.classList.remove('dropping'); import('./winapp.js').then((m) => m.installDropped(py)); return; } } /* Skript/Plug-in installieren */
    if (fl && !/\.glyphs$/i.test(fl.name)) { e.preventDefault(); e.stopImmediatePropagation(); document.body.classList.remove('dropping'); openFile(fl); }
  }, true);
}
function readEntry(entry, p, out) { return new Promise((res) => { if (entry.isFile) { entry.file((f) => { out.set(p, f); res(); }, () => res()); return; } const rd = entry.createReader(); const all = []; const step = () => rd.readEntries(async (es) => { if (!es.length) { for (const c of all) await readEntry(c, p + '/' + c.name, out); res(); return; } all.push(...es); step(); }, () => res()); step(); }); }

// ================= Umrisse aus SVG / PDF (Illustrator) =================
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const ap = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
// Bogen (SVG A) als kubische Kurven
function arcToCubics(x1, y1, rx, ry, phi, fa, fs, x2, y2) {
  if (!rx || !ry) return [[x1, y1, x2, y2, x2, y2]]; rx = Math.abs(rx); ry = Math.abs(ry); const r = (phi * Math.PI) / 180, cs = Math.cos(r), sn = Math.sin(r);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, xp = cs * dx + sn * dy, yp = -sn * dx + cs * dy; let lam = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry); if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
  const sg = fa === fs ? -1 : 1; const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp; const co = sg * Math.sqrt(Math.max(0, num / (rx * rx * yp * yp + ry * ry * xp * xp)));
  const cxp = (co * rx * yp) / ry, cyp = (-co * ry * xp) / rx; const cx = cs * cxp - sn * cyp + (x1 + x2) / 2, cy = sn * cxp + cs * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => { const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); return a; };
  let t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry), dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-6)); const out = []; const d = dt / n; const k = (4 / 3) * Math.tan(d / 4);
  const pt = (t) => [cx + rx * Math.cos(t) * cs - ry * Math.sin(t) * sn, cy + rx * Math.cos(t) * sn + ry * Math.sin(t) * cs];
  const dv = (t) => [-rx * Math.sin(t) * cs - ry * Math.cos(t) * sn, -rx * Math.sin(t) * sn + ry * Math.cos(t) * cs];
  for (let i = 0; i < n; i++) { const a = t1 + i * d, b = a + d; const p0 = pt(a), p3 = pt(b), d0 = dv(a), d3 = dv(b); out.push([p0[0] + k * d0[0], p0[1] + k * d0[1], p3[0] - k * d3[0], p3[1] - k * d3[1], p3[0], p3[1]]); }
  return out;
}
// SVG-Pfaddaten -> Konturen [{closed, segs:[start, [c1,c2,p] | [p]]}]
export function parsePathData(d) {
  const toks = String(d).match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || []; let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, lc = null, lq = null; const out = []; let cur = null;
  const num = () => +toks[i++]; const isNum = () => i < toks.length && !/^[a-zA-Z]$/.test(toks[i]);
  const start = (px, py) => { cur = { closed: false, start: [px, py], segs: [] }; out.push(cur); };
  const line = (px, py) => { if (!cur) start(x, y); cur.segs.push([[px, py]]); lc = lq = null; x = px; y = py; };
  const curve = (a, b, c, d2, e, f) => { if (!cur) start(x, y); cur.segs.push([[a, b], [c, d2], [e, f]]); lc = [c, d2]; x = e; y = f; };
  while (i < toks.length) {
    if (/^[a-zA-Z]$/.test(toks[i])) cmd = toks[i++]; const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(); const ox = rel ? x : 0, oy = rel ? y : 0;
    if (C === 'Z') { if (cur) { cur.closed = true; x = sx; y = sy; cur = null; } lc = lq = null; continue; }
    if (!isNum()) { i++; continue; }
    if (C === 'M') { x = num() + ox; y = num() + oy; sx = x; sy = y; start(x, y); lc = lq = null; cmd = rel ? 'l' : 'L'; }
    else if (C === 'L') line(num() + ox, num() + oy);
    else if (C === 'H') line(num() + ox, y);
    else if (C === 'V') line(x, num() + oy);
    else if (C === 'C') { const a = num() + ox, b = num() + oy, c = num() + ox, d2 = num() + oy, e = num() + ox, f = num() + oy; curve(a, b, c, d2, e, f); }
    else if (C === 'S') { const r1 = lc ? [2 * x - lc[0], 2 * y - lc[1]] : [x, y]; const c = num() + ox, d2 = num() + oy, e = num() + ox, f = num() + oy; curve(r1[0], r1[1], c, d2, e, f); }
    else if (C === 'Q' || C === 'T') { let q; if (C === 'Q') { q = [num() + ox, num() + oy]; } else q = lq ? [2 * x - lq[0], 2 * y - lq[1]] : [x, y]; const e = num() + ox, f = num() + oy; const x0 = x, y0 = y; curve(x0 + 2 / 3 * (q[0] - x0), y0 + 2 / 3 * (q[1] - y0), e + 2 / 3 * (q[0] - e), f + 2 / 3 * (q[1] - f), e, f); lq = q; lc = null; continue; }
    else if (C === 'A') { const rx = num(), ry = num(), ph = num(), fa = num(), fs = num(), e = num() + ox, f = num() + oy; for (const s of arcToCubics(x, y, rx, ry, ph, fa, fs, e, f)) curve(...s); }
    else i++;
    if (C !== 'Q' && C !== 'T') lq = null;
  }
  return out;
}
// Konturen (mit Matrix) -> Ductus-Pfade
function contoursToPaths(list, m) {
  const out = [];
  for (const c of list) {
    const p0 = ap(m, c.start); const pts = [{ a: p0, l: p0.slice(), r: p0.slice() }];
    for (const s of c.segs) { const prev = pts[pts.length - 1]; if (s.length === 1) { const p = ap(m, s[0]); pts.push({ a: p, l: p.slice(), r: p.slice() }); } else { prev.r = ap(m, s[0]); const p = ap(m, s[2]); pts.push({ a: p, l: ap(m, s[1]), r: p.slice() }); } }
    if (c.closed && pts.length > 1) { const a = pts[0], z = pts[pts.length - 1]; if (Math.hypot(a.a[0] - z.a[0], a.a[1] - z.a[1]) < 0.01) { a.l = z.l; pts.pop(); } }
    if (pts.length < 2) continue;
    for (const q of pts) { for (const k of ['a', 'l', 'r']) q[k] = P2(q[k]); q.smooth = isSmooth(q); }
    out.push({ closed: !!c.closed, pts });
  }
  return out;
}
// SVG-Text -> Pfade in SVG-Koordinaten (y nach unten) + viewBox
export function svgOutlines(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml'); const svg = doc.querySelector('svg'); if (!svg || doc.querySelector('parsererror')) throw new Error('No valid SVG found.');
  const host = document.createElement('div'); host.style.cssText = 'position:absolute;left:-99999px;top:0;width:10px;height:10px;overflow:hidden'; const live = document.importNode(svg, true); host.appendChild(live); document.body.appendChild(host);
  try {
    const rootInv = (live.getCTM() || live.createSVGMatrix()).inverse(); const paths = [];
    for (const el of live.querySelectorAll('path, rect, circle, ellipse, polygon, polyline, line')) {
      if (el.closest('defs, clipPath, mask, symbol, pattern, marker')) continue;
      const g = (k) => +(el.getAttribute(k) || 0); let d = '';
      switch (el.tagName.toLowerCase()) {
        case 'path': d = el.getAttribute('d') || ''; break;
        case 'rect': { const x = g('x'), y = g('y'), w = g('width'), h = g('height'); let rx = el.hasAttribute('rx') ? g('rx') : g('ry'), ry = el.hasAttribute('ry') ? g('ry') : rx; rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
          d = rx || ry ? `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z` : `M${x} ${y}H${x + w}V${y + h}H${x}Z`; break; }
        case 'circle': case 'ellipse': { const cx = g('cx'), cy = g('cy'), rx = el.tagName === 'circle' ? g('r') : g('rx'), ry = el.tagName === 'circle' ? g('r') : g('ry'); d = `M${cx + rx} ${cy}A${rx} ${ry} 0 0 1 ${cx} ${cy + ry}A${rx} ${ry} 0 0 1 ${cx - rx} ${cy}A${rx} ${ry} 0 0 1 ${cx} ${cy - ry}A${rx} ${ry} 0 0 1 ${cx + rx} ${cy}Z`; break; }
        case 'polygon': case 'polyline': { const n = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number); if (n.length < 4) continue; d = 'M' + n[0] + ' ' + n[1] + n.slice(2).reduce((s, v, k) => s + (k % 2 ? ' ' + v : 'L' + v), '') + (el.tagName === 'polygon' ? 'Z' : ''); break; }
        case 'line': d = `M${g('x1')} ${g('y1')}L${g('x2')} ${g('y2')}`; break;
      }
      const cm = el.getCTM ? el.getCTM() : null; const M = cm ? rootInv.multiply(cm) : { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
      paths.push(...contoursToPaths(parsePathData(d), [M.a, M.b, M.c, M.d, M.e, M.f]));
    }
    const vb = live.viewBox && live.viewBox.baseVal && live.viewBox.baseVal.width ? { x: live.viewBox.baseVal.x, y: live.viewBox.baseVal.y, w: live.viewBox.baseVal.width, h: live.viewBox.baseVal.height } : null;
    return { paths, box: vb, yDown: true };
  } finally { host.remove(); }
}
// PDF (auch .ai mit PDF-Teil): Pfad-Operatoren der Seiteninhalte lesen
export function pdfOutlines(u8) {
  const bin = new TextDecoder('latin1').decode(u8); const objs = new Map();
  const re = /(\d+)\s+(\d+)\s+obj\b/g; let m; const starts = []; while ((m = re.exec(bin))) starts.push([+m[1], m.index, re.lastIndex]);
  for (let k = 0; k < starts.length; k++) { const [id, , b] = starts[k]; const e = bin.indexOf('endobj', b); objs.set(id, { s: b, e: e < 0 ? (starts[k + 1] || [0, bin.length])[1] : e }); }
  const body = (id) => { const o = objs.get(id); return o ? bin.slice(o.s, o.e) : ''; };
  const streamOf = (id) => { const o = objs.get(id); if (!o) return null; const t = bin.slice(o.s, o.e); const si = t.indexOf('stream'); if (si < 0) return null; let st = o.s + si + 6; if (bin[st] === '\r') st++; if (bin[st] === '\n') st++; const dict = t.slice(0, si); const lm = /\/Length\s+(\d+)(\s+\d+\s+R)?/.exec(dict); let len = lm && !lm[2] ? +lm[1] : bin.indexOf('endstream', st) - st; if (lm && lm[2]) { const lid = +lm[1]; len = +(body(lid).trim().match(/^\d+/) || [0])[0] || bin.indexOf('endstream', st) - st; } let data = u8.subarray(st, st + len); if (/\/FlateDecode/.test(dict)) { try { data = inflate(data); } catch (e) { return null; } } else if (/\/Filter/.test(dict)) return null; return new TextDecoder('latin1').decode(data); };
  // Seiten und ihre Inhalte
  const contents = []; let media = null;
  for (const [id] of objs) { const t = body(id); if (!/\/Type\s*\/Page\b/.test(t)) continue; const mb = /\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)/.exec(t); if (mb && !media) media = mb.slice(1).map(Number); const c = /\/Contents\s*(\[[^\]]*\]|\d+\s+\d+\s+R)/.exec(t); if (c) for (const r of c[1].matchAll(/(\d+)\s+\d+\s+R/g)) contents.push(+r[1]); break; }
  if (!contents.length) throw new Error('No page content found in this PDF.');
  const paths = []; for (const id of contents) { const s = streamOf(id); if (s) paths.push(...pdfOps(s)); }
  return { paths, box: media ? { x: media[0], y: media[1], w: media[2] - media[0], h: media[3] - media[1] } : null, yDown: false };
}
/* EPS (Illustrator und einfaches PostScript): Pfad-Befehle aus dem Hauptteil in PDF-Schreibweise übersetzen und wie PDF lesen */
export function epsOutlines(u8) {
  let bin = new TextDecoder('latin1').decode(u8); const ps = bin.indexOf('%!PS'); if (ps > 0) bin = bin.slice(ps); if (ps < 0 && !/^%!/.test(bin)) throw new Error('not a PostScript file');
  const bb = /%%(?:HiRes)?BoundingBox:\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)/.exec(bin);
  const a0 = Math.max(bin.indexOf('%%EndSetup'), bin.indexOf('%%EndProlog')); let body = a0 > 0 ? bin.slice(a0) : bin; const tr = body.indexOf('%%Trailer'); if (tr > 0) body = body.slice(0, tr);
  body = body.replace(/%%BeginData[\s\S]*?%%EndData/g, ' ').replace(/%%BeginBinary[\s\S]*?%%EndBinary/g, ' ').replace(/%[^\n\r]*/g, ' ');
  const MAP = { moveto: 'm', lineto: 'l', curveto: 'c', closepath: 'h', fill: 'f', eofill: 'f', stroke: 'S', gsave: 'q', grestore: 'Q', L: 'l', C: 'c', V: 'v', Y: 'y', H: 'h', F: 'f', N: 'n', newpath: '' };
  const toks = body.match(/\([^)]*\)|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?|[A-Za-z*]+|\S/g) || []; const out = []; let st = [], x = 0, y = 0, sx = 0, sy = 0;
  for (const t of toks) {
    if (/^[-+]?(\d|\.)/.test(t)) { st.push(+t); continue; }
    let op = Object.prototype.hasOwnProperty.call(MAP, t) ? MAP[t] : t; const a = st; st = [];
    if (op === 'rmoveto') { op = 'm'; a.splice(0, 2, x + a[a.length - 2], y + a[a.length - 1]); a.length = 2; }
    else if (op === 'rlineto') { op = 'l'; const dx = a[a.length - 2], dy = a[a.length - 1]; a.length = 0; a.push(x + dx, y + dy); }
    else if (op === 'rcurveto') { op = 'c'; const r = a.slice(-6); a.length = 0; a.push(x + r[0], y + r[1], x + r[2], y + r[3], x + r[4], y + r[5]); }
    const need = { m: 2, l: 2, c: 6, v: 4, y: 4 }[op];
    if (need) { const v = a.slice(-need); if (v.length < need) continue; out.push(v.join(' ') + ' ' + op); x = v[need - 2]; y = v[need - 1]; if (op === 'm') { sx = x; sy = y; } continue; }
    if (op === 'h') { x = sx; y = sy; }
    if (['h', 'f', 'f*', 'S', 's', 'b', 'B', 'b*', 'B*', 'n', 'q', 'Q'].includes(op)) out.push(op);
  }
  const box = bb ? { x: +bb[1], y: +bb[2], w: bb[3] - bb[1], h: bb[4] - bb[2] } : null;
  return { paths: pdfOps(out.join('\n')), box, yDown: false };
}
function pdfOps(s) {
  const toks = s.replace(/%[^\n\r]*/g, ' ').match(/\[|\]|\(.*?\)|<<|>>|\/[^\s/\[\]()<>]+|[-+]?(?:\d*\.\d+|\d+\.?)|[A-Za-z*'"]+/g) || []; const st = []; let ctm = [1, 0, 0, 1, 0, 0]; const stack = [];
  const out = []; let cur = [], c = null, x = 0, y = 0, lw = 1; const lwStack = [];
  const flush = (keep, stroke) => { if (keep) { const ps = contoursToPaths(cur, ctm); if (stroke) { const sc = Math.sqrt(Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2])) || 1; const w = Math.round(lw * sc * 100) / 100; if (w > 0) for (const P of ps) P.attr = { strokeWidth: w }; } out.push(...ps); } cur = []; c = null; }; /* Handbuch: Strichstärke aus der PDF wird Stroke-Stil */
  for (const t of toks) {
    if (/^[-+]?(\d|\.)/.test(t)) { st.push(+t); continue; }
    const a = st.splice(0);
    switch (t) {
      case 'q': stack.push(ctm.slice()); lwStack.push(lw); break; case 'Q': ctm = stack.pop() || [1, 0, 0, 1, 0, 0]; lw = lwStack.length ? lwStack.pop() : lw; break;
      case 'w': if (a.length) lw = +a[a.length - 1]; break;
      case 'cm': if (a.length >= 6) ctm = mul(ctm, a.slice(-6)); break;
      case 'm': c = { closed: false, start: [a[0], a[1]], segs: [] }; cur.push(c); x = a[0]; y = a[1]; break;
      case 'l': if (c) c.segs.push([[a[0], a[1]]]); x = a[0]; y = a[1]; break;
      case 'c': if (c) c.segs.push([[a[0], a[1]], [a[2], a[3]], [a[4], a[5]]]); x = a[4]; y = a[5]; break;
      case 'v': if (c) c.segs.push([[x, y], [a[0], a[1]], [a[2], a[3]]]); x = a[2]; y = a[3]; break;
      case 'y': if (c) c.segs.push([[a[0], a[1]], [a[2], a[3]], [a[2], a[3]]]); x = a[2]; y = a[3]; break;
      case 'h': if (c) c.closed = true; break;
      case 're': { const [rx, ry, w, h] = a; cur.push({ closed: true, start: [rx, ry], segs: [[[rx + w, ry]], [[rx + w, ry + h]], [[rx, ry + h]]] }); c = null; break; }
      case 'f': case 'F': case 'f*': case 'B': case 'B*': case 'b': case 'b*': for (const k of cur) k.closed = true; flush(true); break;
      case 'S': case 's': if (t === 's') for (const k of cur) k.closed = true; flush(true, true); break;
      case 'n': flush(false); break; // Schnittmaske
      default: break;
    }
  }
  return out;
}
// Umrisse in die aktive Glyphe einsetzen: Zeichenfläche (viewBox/Seite) unten links = Grundlinie bei x 0, wie beim Einfügen aus Illustrator
export function placeOutlines(res, L) {
  let paths = res.paths; if (!paths.length) return 0;
  const b = pathsBounds(paths); const box = res.box || { x: b.xMin, y: res.yDown ? b.yMin : b.yMin, w: b.xMax - b.xMin, h: b.yMax - b.yMin };
  const fx = (p) => (res.yDown ? [p[0] - box.x, box.y + box.h - p[1]] : [p[0] - box.x, p[1] - box.y]);
  paths = paths.map((P) => ({ closed: P.closed, pts: P.pts.map((q) => ({ a: P2(fx(q.a)), l: P2(fx(q.l)), r: P2(fx(q.r)), smooth: q.smooth })), ...(P.attr ? { attr: { ...P.attr } } : {}) }));
  if (res.yDown) for (const P of paths) { P.pts.reverse(); for (const q of P.pts) { const t = q.l; q.l = q.r; q.r = t; } if (P.closed && P.pts.length) P.pts.unshift(P.pts.pop()); }
  const start = L.paths.length; L.paths.push(...paths); app.sel.clear(); for (let ci = start; ci < L.paths.length; ci++) L.paths[ci].pts.forEach((_, i) => app.sel.add('n:' + ci + ':' + i));
  return paths.length;
}
export function insertOutlines(res, label) {
  if (!activeLayer()) { toast('Open a glyph first (double-click it in the font view), then paste or import the outlines.', 'warn', 5000); return 0; }
  let n = 0, start = 0; editLayer(label || 'Paste Outlines', (L) => { start = L.paths.length; n = placeOutlines(res, L); });
  if (!n) { toast('No outlines found.', 'warn', 5000); return 0; }
  /* Handbuch: liegt das Eingefügte weit außerhalb der Glyphenbox, bietet Glyphs an, die Lage zu korrigieren */
  const L0 = activeLayer(); const p = app.font.project; const upm = +p.unitsPerEm || 1000; const b = pathsBounds(L0.paths.slice(start)); const w = L0.width || upm;
  const far = b && (b.xMax < -upm || b.xMin > w + upm || b.yMax < (p.descender || -200) - upm || b.yMin > (p.ascender || 800) + upm);
  if (far) { import('./main.js').then(async ({ dialog }) => { const r = await dialog('Correct Bounds?', '<p>The pasted outlines lie far outside the glyph box (at x ' + Math.round(b.xMin) + ', y ' + Math.round(b.yMin) + ').</p><p>Move them onto the baseline at the left sidebearing?</p>', [{ label: 'Keep Position' }, { label: 'Correct', primary: true, value: 'ok' }]);
    if (r !== 'ok') return; editLayer('Correct Bounds', (L) => { const dx = -b.xMin, dy = -b.yMin; for (const P of L.paths.slice(start)) for (const q of P.pts) for (const k of ['a', 'l', 'r']) { q[k] = [q[k][0] + dx, q[k][1] + dy]; } }); toast(n + ' path(s) moved into the glyph box.', 'ok'); }); return n; }
  toast(n + ' path(s) inserted. They sit on the baseline at x 0 – move them with the arrow keys or the Scale tool.', 'ok', 5000); return n;
}
export async function importOutlinesFile(file) {
  const n = lower(file.name);
  try { const res = n.endsWith('.svg') ? svgOutlines(await file.text()) : n.endsWith('.eps') ? epsOutlines(new Uint8Array(await file.arrayBuffer())) : pdfOutlines(new Uint8Array(await file.arrayBuffer())); insertOutlines(res, 'Import Outlines'); }
  catch (e) { console.error(e); toast('Could not read outlines from “' + file.name + '”: ' + e.message, 'err', 7000); }
}
const baseName = (n) => String(n).split(/[\\/]/).pop().replace(/\.(svg|pdf|ai|eps)$/i, '');
/* Mehrere Dateien (oder eine in der Übersicht): je Datei in die Glyphe mit gleichem Namen (a.svg → a, A.ss01.svg → A.ss01), wie Glyphs */
// Bild aus dem Dateimanager in die Ebene einer Glyphe (aktueller Master), auf Schrifthöhe skaliert wie Add Image
export async function placeImageInGlyph(name, file) {
  const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  const [w, h] = await new Promise((res) => { const im = new Image(); im.onload = () => res([im.naturalWidth, im.naturalHeight]); im.onerror = () => res([100, 100]); im.src = data; });
  const p = app.font.project; const H = (p.ascender - p.descender) || 1000; const s = Math.round(H / (h || 1) * 1000) / 1000;
  editFont('Add Image', (F) => { const L = F.layer(name, app.master); if (L) L.image = { ...(file.__path ? { path: window.__ffImageLinks.storedPath(file.__path), linked: true } : { path: file.name }), data, x: 0, y: +p.descender || 0, sx: s, sy: s, angle: 0, locked: false, alpha: 0.5 }; });
  app.settings.showImage = true; toast('Image placed into “' + name + '”.', 'ok', 2500); return true;
}
export async function importOutlinesMany(files, opts = {}) {
  const plan = []; const missing = [], bad = [];
  const parse = async (f) => (lower(f.name).endsWith('.svg') ? svgOutlines(await f.text()) : lower(f.name).endsWith('.eps') ? epsOutlines(new Uint8Array(await f.arrayBuffer())) : pdfOutlines(new Uint8Array(await f.arrayBuffer())));
  const later = [];
  for (const f of files) { const n = baseName(f.name); const g = app.font.glyph(n);
    try { const res = await parse(f); if (!res.paths.length) { bad.push(f.name); continue; } if (g) plan.push([g.name, res]); else later.push([n, res, f.name]); } catch (e) { bad.push(f.name); } }
  // Handbuch: Datei ohne passende Glyphe → nachfragen: überspringen oder Glyphe anlegen
  let create = opts.create;
  const valid = later.filter(([n]) => /^[A-Za-z_.][\w.\-]*$/.test(n));
  if (valid.length && create == null) {
    const { dialog } = await import('./main.js');
    create = (await dialog('Import Outlines', '<p>' + valid.length + ' file' + (valid.length === 1 ? ' has' : 's have') + ' no glyph with the same name:</p><p class="dlgHint">' + valid.slice(0, 12).map(([n]) => n.replace(/[&<>]/g, '')).join(', ') + (valid.length > 12 ? ' …' : '') + '</p>',
      [{ label: 'Skip' }, { label: 'Create Glyphs', primary: true, value: 'create' }])) === 'create';
  }
  for (const [n, res, fn] of later) { if (create && valid.some((v) => v[0] === n)) plan.push([n, res, true]); else missing.push(fn); }
  if (plan.length) editFont('Import Outlines', (F) => { for (const [n, res, isNew] of plan) { if (isNew && !F.glyph(n)) { const g = F.addGlyph(n); const u = (GW.glyphInfo(n) || {}).unicode; if (u != null) g.unicode = u; for (const m of F.masters) if (!g.layers[m]) g.layers[m] = { width: F.defaultWidth ? F.defaultWidth(g) : 600, paths: [], components: [], anchors: [] }; }
    const L = F.layer(n, app.master); if (L) placeOutlines(res, L); } app.sel.clear(); });
  const made = plan.filter((x) => x[2]).length;
  const msg = plan.length + ' file' + (plan.length === 1 ? '' : 's') + ' placed into glyphs of the same name' + (made ? ' (' + made + ' new glyph' + (made === 1 ? '' : 's') + ')' : '') + (missing.length ? '; skipped ' + missing.slice(0, 5).join(', ') + (missing.length > 5 ? ' …' : '') : '') + (bad.length ? '; no outlines in ' + bad.slice(0, 5).join(', ') : '') + '.';
  toast(msg, plan.length ? (missing.length || bad.length ? 'warn' : 'ok') : 'warn', 6000); return { placed: plan.map((x) => x[0]), created: plan.filter((x) => x[2]).map((x) => x[0]), missing, bad };
}
export function importOutlinesDialog() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.svg,.pdf,.ai,.eps'; inp.multiple = true; inp.onchange = () => { const fs = [...inp.files]; if (fs.length > 1 || (fs.length === 1 && !activeLayer())) importOutlinesMany(fs); else if (fs[0]) importOutlinesFile(fs[0]); }; inp.click();
}
// Zwischenablage: SVG-Code (Illustrator legt beim Kopieren SVG als Text ab)
export async function clipboardSVG() {
  try {
    if (navigator.clipboard && navigator.clipboard.read) { const items = await navigator.clipboard.read(); for (const it of items) { if (it.types.includes('image/svg+xml')) return await (await it.getType('image/svg+xml')).text(); } }
  } catch (e) { /* kein Zugriff */ }
  try { const t = navigator.clipboard && (await navigator.clipboard.readText()); if (t && /<svg[\s>]/i.test(t)) return t; } catch (e) { /* */ }
  return null;
}
if (typeof window !== 'undefined') window.__ffOpenFile = openFile;
