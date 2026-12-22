import { app } from './app.js';
import { readTables, writeTables } from '../engine/fontbuilder.js';
// Ductus – TrueType-Assembler für die Glyphs-Parameter „fpgm Table Assembly“, „prep Table Assembly“ und „cvt Table“.
// Schreibweise wie die üblichen TrueType-Listings: Befehl mit Flags in Klammern (SVTCA[0], MIRP[01101], PUSHB[ ]),
// Zahlen danach sind Push-Werte (PUSHB/PUSHW/NPUSHB/NPUSHW) – lose Zahlen werden automatisch gepusht. Kommentare /* … */, // oder #.
const OPS = { SVTCA: 0x00, SPVTCA: 0x02, SFVTCA: 0x04, SPVTL: 0x06, SFVTL: 0x08, SPVFS: 0x0a, SFVFS: 0x0b, GPV: 0x0c, GFV: 0x0d, SFVTPV: 0x0e, ISECT: 0x0f,
  SRP0: 0x10, SRP1: 0x11, SRP2: 0x12, SZP0: 0x13, SZP1: 0x14, SZP2: 0x15, SZPS: 0x16, SLOOP: 0x17, RTG: 0x18, RTHG: 0x19, SMD: 0x1a, ELSE: 0x1b, JMPR: 0x1c, SCVTCI: 0x1d, SSWCI: 0x1e, SSW: 0x1f,
  DUP: 0x20, POP: 0x21, CLEAR: 0x22, SWAP: 0x23, DEPTH: 0x24, CINDEX: 0x25, MINDEX: 0x26, ALIGNPTS: 0x27, UTP: 0x29, LOOPCALL: 0x2a, CALL: 0x2b, FDEF: 0x2c, ENDF: 0x2d, MDAP: 0x2e,
  IUP: 0x30, SHP: 0x32, SHC: 0x34, SHZ: 0x36, SHPIX: 0x38, IP: 0x39, MSIRP: 0x3a, ALIGNRP: 0x3c, RTDG: 0x3d, MIAP: 0x3e,
  NPUSHB: 0x40, NPUSHW: 0x41, WS: 0x42, RS: 0x43, WCVTP: 0x44, RCVT: 0x45, GC: 0x46, SCFS: 0x48, MD: 0x49, MPPEM: 0x4b, MPS: 0x4c, FLIPON: 0x4d, FLIPOFF: 0x4e, DEBUG: 0x4f,
  LT: 0x50, LTEQ: 0x51, GT: 0x52, GTEQ: 0x53, EQ: 0x54, NEQ: 0x55, ODD: 0x56, EVEN: 0x57, IF: 0x58, EIF: 0x59, AND: 0x5a, OR: 0x5b, NOT: 0x5c, DELTAP1: 0x5d, SDB: 0x5e, SDS: 0x5f,
  ADD: 0x60, SUB: 0x61, DIV: 0x62, MUL: 0x63, ABS: 0x64, NEG: 0x65, FLOOR: 0x66, CEILING: 0x67, ROUND: 0x68, NROUND: 0x6c, WCVTF: 0x70, DELTAP2: 0x71, DELTAP3: 0x72,
  DELTAC1: 0x73, DELTAC2: 0x74, DELTAC3: 0x75, SROUND: 0x76, S45ROUND: 0x77, JROT: 0x78, JROF: 0x79, ROFF: 0x7a, RUTG: 0x7c, RDTG: 0x7d, SANGW: 0x7e, AA: 0x7f,
  FLIPPT: 0x80, FLIPRGON: 0x81, FLIPRGOFF: 0x82, SCANCTRL: 0x85, SDPVTL: 0x86, GETINFO: 0x88, IDEF: 0x89, ROLL: 0x8a, MAX: 0x8b, MIN: 0x8c, SCANTYPE: 0x8d, INSTCTRL: 0x8e,
  GETVARIATION: 0x91, PUSHB: 0xb0, PUSHW: 0xb8, MDRP: 0xc0, MIRP: 0xe0 };
// Anzahl der Flag-Bits je Befehl (Flags werden zum Grundwert addiert)
const BITS = { SVTCA: 1, SPVTCA: 1, SFVTCA: 1, SPVTL: 1, SFVTL: 1, SDPVTL: 1, MDAP: 1, IUP: 1, SHP: 1, SHC: 1, SHZ: 1, MSIRP: 1, MIAP: 1, GC: 1, MD: 1, ROUND: 2, NROUND: 2, MDRP: 5, MIRP: 5 };
export function assemble(text) {
  const src = String(Array.isArray(text) ? text.join('\n') : text || '').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(\/\/|#)[^\n]*/g, ' ');
  const tok = src.match(/[A-Za-z][A-Za-z0-9]*(\[[^\]]*\])?|-?\d+/g) || []; const out = []; let pend = [];
  const flush = (kind) => { if (!pend.length) return; const w = kind === 'w' || pend.some((v) => v < 0 || v > 255);
    for (let i = 0; i < pend.length; i += 255) { const ch = pend.slice(i, i + 255); if (ch.length <= 8) out.push((w ? 0xb8 : 0xb0) + ch.length - 1); else out.push(w ? 0x41 : 0x40, ch.length); for (const v of ch) if (w) out.push((v >> 8) & 255, v & 255); else out.push(v); } pend = []; };
  let pushKind = null;
  for (const t of tok) {
    if (/^-?\d+$/.test(t)) { const v = +t; if (v < -32768 || v > 65535) throw new Error('value out of range: ' + t); pend.push(v < 0 ? v + 65536 : v); continue; }
    const m = /^([A-Za-z0-9]+)(?:\[([^\]]*)\])?$/.exec(t); const name = m[1].toUpperCase(); const fl = (m[2] || '').replace(/\s/g, '');
    if (/^N?PUSH[BW]$/.test(name)) { flush(pushKind); pushKind = name.endsWith('W') ? 'w' : 'b'; continue; }
    flush(pushKind); pushKind = null;
    if (!(name in OPS)) throw new Error('unknown instruction: ' + name);
    let op = OPS[name]; const nb = BITS[name] || 0;
    if (nb && fl) { const v = nb === 1 && fl.length === 1 ? +fl : parseInt(fl, 2); if (isNaN(v) || v >= 1 << nb) throw new Error('bad flags in ' + t); op += v; }
    out.push(op);
  }
  flush(pushKind); return Uint8Array.from(out);
}
export const cvtValues = (v) => (Array.isArray(v) ? v : String(v || '').split(/[\s,()]+/)).map((x) => String(x).trim()).filter((x) => x !== '').map(Number).filter((x) => !isNaN(x)).map(Math.round);
export function cpRaw(name) { const x = (app.font.project.customParams || []).find((c) => c && c.name === name && !c.disabled); return x ? x.value : undefined; }
// Nach dem Export: fpgm (und cvt/prep, falls keine eigenen Anweisungen sie geschrieben haben) aus den Parametern in die TrueType-Datei
export function applyTTTables(bytes, instructed) {
  const fp = cpRaw('fpgm Table Assembly'), pp = cpRaw('prep Table Assembly'), cv = cpRaw('cvt Table'); if (fp == null && pp == null && cv == null) return bytes;
  const { flavor, tables } = readTables(bytes); if (!tables.glyf) return bytes;
  if (fp != null) tables.fpgm = assemble(fp);
  if (!instructed) { const c = cvtValues(cv); if (c.length) { const b = new Uint8Array(2 * c.length); const dv = new DataView(b.buffer); c.forEach((v, i) => dv.setInt16(2 * i, v)); tables['cvt '] = b; } if (pp != null) tables.prep = assemble(pp); }
  if (tables.maxp && tables.maxp.length >= 32) { tables.maxp = tables.maxp.slice(); const m = new DataView(tables.maxp.buffer); const up = (o, v) => m.setUint16(o, Math.max(m.getUint16(o), v));
    const f = tables.fpgm || new Uint8Array(0); let defs = 0; for (const b of f) if (b === 0x2c) defs++;
    up(14, 2); up(16, 64); up(18, 256); up(20, defs); up(24, 512); /* grosszügig: importierte Programme (z. B. ttfautohint) brauchen mehr Speicher */ up(26, Math.max(f.length, (tables.prep || []).length)); }
  return writeTables(flavor, tables);
}
// Disassembler (Gegenstück zu assemble): Bytes → Listing in derselben Schreibweise, damit importierte TrueType-Tabellen als Parameter erhalten bleiben
const NAME = {}; for (const k in OPS) { const nb = BITS[k] || 0; for (let v = 0; v < (1 << nb); v++) NAME[OPS[k] + v] = nb ? k + '[' + (nb === 1 ? String(v) : v.toString(2).padStart(nb, '0')) + ']' : k; }
for (let n = 1; n <= 8; n++) { NAME[0xb0 + n - 1] = 'PUSHB[' + (n - 1) + ']'; NAME[0xb8 + n - 1] = 'PUSHW[' + (n - 1) + ']'; }
for (let v = 0; v < 32; v++) { NAME[0xc0 + v] = 'MDRP[' + v.toString(2).padStart(5, '0') + ']'; NAME[0xe0 + v] = 'MIRP[' + v.toString(2).padStart(5, '0') + ']'; }
export function disassemble(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes || []); const out = []; let i = 0, ind = 0;
  const line = (s) => out.push('  '.repeat(Math.max(0, ind)) + s);
  while (i < b.length) {
    const op = b[i++];
    if (op === 0x40 || op === 0x41 || (op >= 0xb0 && op <= 0xbf)) { const w = op === 0x41 || op >= 0xb8; const n = op === 0x40 || op === 0x41 ? b[i++] : (op & 7) + 1; const vals = [];
      for (let k = 0; k < n && i < b.length; k++) { if (w) { let v = (b[i] << 8) | b[i + 1]; if (v > 32767) v -= 65536; vals.push(v); i += 2; } else vals.push(b[i++]); }
      line((w ? 'PUSHW[ ] ' : 'PUSHB[ ] ') + vals.join(' ')); continue; }
    const nm = NAME[op]; if (!nm) { line('/* unknown 0x' + op.toString(16) + ' */'); continue; }
    if (nm === 'EIF' || nm === 'ENDF' || nm === 'ELSE') ind--;
    line(nm);
    if (nm === 'IF' || nm === 'FDEF' || nm === 'IDEF' || nm === 'ELSE') ind++;
  }
  return out.join('\n');
}
// Beim Öffnen einer TrueType-Schrift: fpgm, prep und cvt als Parameter übernehmen (Handbuch F88)
export function ttTablesToParams(tables) {
  const cps = []; const u8 = (t) => (t instanceof Uint8Array ? t : t && t.buffer ? new Uint8Array(t.buffer, t.byteOffset, t.byteLength) : null);
  const fp = u8(tables.fpgm), pp = u8(tables.prep), cv = u8(tables['cvt ']);
  if (fp && fp.length) cps.push({ name: 'fpgm Table Assembly', value: disassemble(fp) });
  if (pp && pp.length) cps.push({ name: 'prep Table Assembly', value: disassemble(pp) });
  if (cv && cv.length >= 2) { const vals = []; for (let i = 0; i + 1 < cv.length; i += 2) { let v = (cv[i] << 8) | cv[i + 1]; if (v > 32767) v -= 65536; vals.push(v); } cps.push({ name: 'cvt Table', value: '(' + vals.join(', ') + ')' }); }
  return cps;
}
if (typeof window !== 'undefined') window.__ffx = Object.assign(window.__ffx || {}, { TTASM: { assemble, disassemble } });
