// Ductus – AFDKO-Tabellenblöcke im Feature-Code (table OS/2 { … } OS/2; usw.) wie beim Kompilieren mit makeotf/fontmake.
// GDEF wirkt schon beim Bauen (fontbuilder); hier: OS/2, hhea, vhea, head, name in die fertigen Bytes schreiben.
import { readTables, writeTables } from './fontbuilder.js';
import { readName, writeName, setNameRec, CODEPAGE_BITS } from './exportparams.js';

const n = (v) => { const x = String(v); return /^-?0x[0-9a-f]+$/i.test(x) ? parseInt(x, 16) : +x; };
const bits = (vals, max) => { const w = new Array(max / 32).fill(0); for (const b of vals) if (b >= 0 && b < max) w[b >> 5] = (w[b >> 5] | (1 << (b & 31))) >>> 0; return w; };

// Feldname → [Offset, Typ] (i16/u16)
const OS2 = { FSType: [8, 'u'], WeightClass: [4, 'u'], WidthClass: [6, 'u'], FamilyClass: [30, 'i'], TypoAscender: [68, 'i'], TypoDescender: [70, 'i'], TypoLineGap: [72, 'i'], winAscent: [74, 'u'], winDescent: [76, 'u'], XHeight: [86, 'i'], CapHeight: [88, 'i'], LowerOpSize: [98, 'u'], UpperOpSize: [100, 'u'] };
const HHEA = { Ascender: [4, 'i'], Descender: [6, 'i'], LineGap: [8, 'i'], CaretSlopeRise: [18, 'i'], CaretSlopeRun: [20, 'i'], CaretOffset: [22, 'i'] };
const VHEA = { VertTypoAscender: [4, 'i'], VertTypoDescender: [6, 'i'], VertTypoLineGap: [8, 'i'] };
export const KNOWN_FIELDS = { 'OS/2': [...Object.keys(OS2), 'Panose', 'UnicodeRange', 'CodePageRange', 'Vendor'], hhea: Object.keys(HHEA), vhea: Object.keys(VHEA), head: ['FontRevision'] };

export function applyFeaTables(bytes, T, warnings = []) {
  if (!T || !Object.keys(T).some((k) => ['OS/2', 'hhea', 'vhea', 'head', 'name'].includes(k))) return bytes;
  const { flavor, tables } = readTables(bytes);
  const put = (tag, map, fields) => {
    if (!fields || !tables[tag]) return; const t = tables[tag].slice(); const dv = new DataView(t.buffer, t.byteOffset, t.byteLength);
    for (const [k, vals] of Object.entries(fields)) {
      if (map[k]) { const [o, ty] = map[k]; if (o + 2 > t.length) continue; ty === 'u' ? dv.setUint16(o, n(vals[0]) & 0xffff) : dv.setInt16(o, Math.round(n(vals[0]))); continue; }
      if (tag === 'OS/2' && k === 'Panose') { vals.slice(0, 10).forEach((v, i) => dv.setUint8(32 + i, n(v) & 255)); continue; }
      if (tag === 'OS/2' && k === 'UnicodeRange') { bits(vals.map(n), 128).forEach((w, i) => dv.setUint32(42 + i * 4, w)); continue; }
      if (tag === 'OS/2' && k === 'CodePageRange') { if (t.length >= 86) bits(vals.map((v) => CODEPAGE_BITS[String(v)] ?? n(v)), 64).forEach((w, i) => dv.setUint32(78 + i * 4, w)); continue; }
      if (tag === 'OS/2' && k === 'Vendor') { const v = (String(vals[0] || '') + '    ').slice(0, 4); for (let i = 0; i < 4; i++) dv.setUint8(58 + i, v.charCodeAt(i) & 127); continue; }
      if (tag === 'head' && k === 'FontRevision') { dv.setInt32(4, Math.round(n(vals[0]) * 65536)); continue; }
      warnings.push('Feature code: table ' + tag + ' field “' + k + '” is not supported.');
    }
    tables[tag] = t;
  };
  put('OS/2', OS2, T['OS/2'] && T['OS/2'].fields); put('hhea', HHEA, T.hhea && T.hhea.fields); put('vhea', VHEA, T.vhea && T.vhea.fields); put('head', {}, T.head && T.head.fields);
  if (T.name && T.name.names && tables.name) { const recs = readName(tables.name); for (const r of T.name.names) setNameRec(recs, r.nid, r.text, r.pid, r.eid, r.lid); tables.name = writeName(recs); }
  return writeTables(flavor, tables);
}
