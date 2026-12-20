// Flyfont – Custom Parameters, die beim Export wirken (Schriftinfo › Font › Custom Parameters)
// Vor dem Bauen: Glyphen weglassen/behalten/tauschen. Nach dem Bauen: name- und OS/2-Einträge setzen.
import { readTables, writeTables } from './fontbuilder.js';

// Wert eines (aktiven) Custom Parameters der Schrift
export function cpValue(project, name) {
  const x = (project.customParams || []).find((c) => c && c.name === name && !c.disabled);
  return x ? x.value : undefined;
}
const listOf = (v) => (v == null ? [] : Array.isArray(v) ? v.map(String) : String(v).split(/[\s,]+/)).map((s) => s.trim()).filter(Boolean);
const wild = (t) => (t.includes('*') ? new RegExp('^' + t.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$') : null);
export function matchAny(name, pats) { return pats.some((t) => { const re = wild(t); return re ? re.test(name) : t === name; }); }

// Instanz für den Export: Schrift-Parameter „Remove Glyphs“, „Keep Glyphs“ und „Rename Glyphs“ zur Instanz dazunehmen
export function effectiveInstance(project, inst, glyphNames) {
  const remove = listOf(cpValue(project, 'Remove Glyphs'));
  const keep = listOf(cpValue(project, 'Keep Glyphs'));
  const rename = listOf(cpValue(project, 'Rename Glyphs')).filter((x) => x.includes('='));
  if (!remove.length && !keep.length && !rename.length) return inst;
  const out = Object.assign({}, inst || { name: project.styleName || 'Regular', loc: project.masters && project.masters[0] ? project.masters[0].loc : 400, weightClass: 400 });
  let rm = listOf(out.removeGlyphs).concat(remove);
  // Keep Glyphs: alles andere fällt weg (.notdef und space bleiben immer)
  if (keep.length) for (const n of glyphNames) if (!matchAny(n, keep) && n !== '.notdef' && n !== 'space' && !rm.includes(n)) rm.push(n);
  if (rm.length) out.removeGlyphs = [...new Set(rm)].join(' ');
  if (rename.length) out.renameGlyphs = listOf(out.renameGlyphs).concat(rename).join(' ');
  return out;
}

// ---- name-Tabelle lesen und schreiben ----
function readName(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); const count = dv.getUint16(2), strOff = dv.getUint16(4); const recs = [];
  for (let i = 0; i < count; i++) { const o = 6 + i * 12; const len = dv.getUint16(o + 8), off = dv.getUint16(o + 10); recs.push({ pid: dv.getUint16(o), eid: dv.getUint16(o + 2), lid: dv.getUint16(o + 4), nid: dv.getUint16(o + 6), bytes: u8.slice(strOff + off, strOff + off + len) }); }
  return recs;
}
function utf16(s) { const b = []; for (const ch of String(s)) { const c = ch.codePointAt(0); if (c > 0xffff) { const v = c - 0x10000; const hi = 0xd800 + (v >> 10), lo = 0xdc00 + (v & 1023); b.push(hi >> 8, hi & 255, lo >> 8, lo & 255); } else b.push(c >> 8, c & 255); } return new Uint8Array(b); }
function macRoman(s) { return new Uint8Array([...String(s)].map((c) => { const x = c.charCodeAt(0); return x < 128 ? x : 63; })); }
export function decodeName(r) { if (r.pid === 3 || r.pid === 0) { let s = ''; for (let i = 0; i + 1 < r.bytes.length; i += 2) s += String.fromCharCode((r.bytes[i] << 8) | r.bytes[i + 1]); return s; } return String.fromCharCode(...r.bytes); }
function writeName(recs) {
  recs.sort((a, b) => a.pid - b.pid || a.eid - b.eid || a.lid - b.lid || a.nid - b.nid);
  const total = recs.reduce((s, r) => s + r.bytes.length, 0); const strOff = 6 + recs.length * 12;
  const out = new Uint8Array(strOff + total); const dv = new DataView(out.buffer);
  dv.setUint16(0, 0); dv.setUint16(2, recs.length); dv.setUint16(4, strOff);
  let off = 0; recs.forEach((r, i) => { const o = 6 + i * 12; dv.setUint16(o, r.pid); dv.setUint16(o + 2, r.eid); dv.setUint16(o + 4, r.lid); dv.setUint16(o + 6, r.nid); dv.setUint16(o + 8, r.bytes.length); dv.setUint16(o + 10, off); out.set(r.bytes, strOff + off); off += r.bytes.length; });
  return out;
}
// Eintrag setzen (Windows Englisch; vorhandene Mac-Einträge derselben ID werden mitgeändert)
function setNameRec(recs, nid, text, pid = 3, eid = 1, lid = 0x409) {
  const put = (p, e, l, bytes) => { const r = recs.find((x) => x.pid === p && x.eid === e && x.lid === l && x.nid === nid); if (r) r.bytes = bytes; else recs.push({ pid: p, eid: e, lid: l, nid, bytes }); };
  put(pid, eid, lid, pid === 1 ? macRoman(text) : utf16(text));
  if (pid === 3) for (const r of recs) if (r.pid === 1 && r.nid === nid) r.bytes = macRoman(text);
}
// „Name Table Entry“: "10; Text", "10 3 1 1033; Text" oder "10 1 0 0; Text"
export function parseNameEntry(v) {
  const m = /^\s*(\d+)(?:\s+(\d+)\s+(\d+)\s+(\d+))?\s*;\s*([\s\S]*)$/.exec(String(v)); if (!m) return null;
  return { nid: +m[1], pid: m[2] != null ? +m[2] : 3, eid: m[3] != null ? +m[3] : 1, lid: m[4] != null ? +m[4] : 0x409, text: m[5] };
}

// Nach dem Bauen: Parameter in die fertigen Bytes schreiben (OTF oder TTF, nicht WOFF)
export function applyExportParams(bytes, project, opts = {}) {
  const P = (n) => cpValue(project, n);
  const { flavor, tables } = readTables(bytes); let touched = false;
  // name-Tabelle
  if (tables.name) {
    const recs = readName(tables.name); let ch = false;
    const desc = P('openTypeNameDescription'); if (desc != null && desc !== '') { setNameRec(recs, 10, desc); ch = true; }
    const smp = P('openTypeNameSampleText'); if (smp != null && smp !== '') { setNameRec(recs, 19, smp); ch = true; }
    for (const c of (project.customParams || []).filter((x) => x && x.name === 'Name Table Entry' && !x.disabled)) for (const v of [].concat(c.value)) { const e = parseNameEntry(v); if (e) { setNameRec(recs, e.nid, e.text, e.pid, e.eid, e.lid); ch = true; } }
    if (opts.variable) { const fam = P('Variable Font Family Name'); if (fam) { const old = (recs.find((r) => r.pid === 3 && r.nid === 1) || {}); const oldFam = old.bytes ? decodeName(old) : ''; for (const nid of [1, 16]) if (recs.some((r) => r.nid === nid)) setNameRec(recs, nid, fam); for (const nid of [4, 6]) { const r = recs.find((x) => x.pid === 3 && x.nid === nid); if (r && oldFam) { const s = decodeName(r); setNameRec(recs, nid, nid === 6 ? s.replace(oldFam.replace(/\s+/g, ''), fam.replace(/\s+/g, '')) : s.replace(oldFam, fam)); } } ch = true; } }
    if (ch) { tables.name = writeName(recs); touched = true; }
  }
  // OS/2: PANOSE, Unicode- und Codepage-Bereiche
  if (tables['OS/2']) {
    const os2 = tables['OS/2'].slice(); const dv = new DataView(os2.buffer); let ch = false;
    const pan = P('panose'); if (pan != null) { const a = listOf(pan).map((x) => +x || 0); for (let i = 0; i < 10; i++) dv.setUint8(32 + i, a[i] || 0); ch = true; }
    const ur = P('unicodeRanges'); if (ur != null) { const w = [0, 0, 0, 0]; for (const b of listOf(ur).map(Number)) if (b >= 0 && b < 128) w[b >> 5] = (w[b >> 5] | (1 << (b & 31))) >>> 0; for (let i = 0; i < 4; i++) dv.setUint32(42 + i * 4, w[i]); ch = true; }
    const cr = P('codePageRanges'); if (cr != null && os2.length >= 86) { const w = [0, 0]; for (const b of listOf(cr).map((x) => CODEPAGE_BITS[x] ?? +x)) if (b >= 0 && b < 64) w[b >> 5] = (w[b >> 5] | (1 << (b & 31))) >>> 0; dv.setUint32(78, w[0]); dv.setUint32(82, w[1]); ch = true; }
    if (ch) { tables['OS/2'] = os2; touched = true; }
  }
  return touched ? writeTables(flavor, tables) : bytes;
}
// Glyphs schreibt Codepages als Nummer (1252) oder als Bit; beides wird verstanden
const CODEPAGE_BITS = { 1252: 0, 1250: 1, 1251: 2, 1253: 3, 1254: 4, 1255: 5, 1256: 6, 1257: 7, 1258: 8, 874: 16, 932: 17, 936: 18, 949: 19, 950: 20, 1361: 21, 869: 48, 866: 49, 865: 50, 864: 51, 863: 52, 862: 53, 861: 54, 860: 55, 857: 56, 855: 57, 852: 58, 775: 59, 737: 60, 708: 61, 850: 62, 437: 63 };
// Parameter, die Flyfont beim Export umsetzt (für die Anzeige „saved only“ in der Schriftinfo)
export const EXPORT_PARAMS = ['openTypeNameDescription', 'openTypeNameSampleText', 'Name Table Entry', 'panose', 'unicodeRanges', 'codePageRanges', 'Remove Glyphs', 'Keep Glyphs', 'Rename Glyphs', 'Variable Font Family Name', 'Variable Font File Name', 'Default Layer Width', 'Disable Subroutines', 'Decompose Glyphs'];
