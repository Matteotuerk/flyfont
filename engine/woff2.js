// Ductus – WOFF2 schreiben (W3C WOFF 2.0). Alle Tabellen ohne Transformation (glyf/loca: „null transform“),
// der Datenblock ist ein Brotli-Strom. Ohne Brotli-Kompressor entsteht ein gültiger Strom aus
// unkomprimierten Blöcken; mit Kompressor (z. B. brotli-wasm, wird bei Bedarf geladen) wird er klein.
import { readTables } from './fontbuilder.js';

const KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

function base128(n) { const out = []; do { out.unshift(n & 0x7f); n = Math.floor(n / 128); } while (n > 0); for (let i = 0; i < out.length - 1; i++) out[i] |= 0x80; return out; }

// Brotli-Strom nur aus unkomprimierten Blöcken (RFC 7932, ISUNCOMPRESSED)
export function brotliStored(data) {
  const out = []; let cur = 0, nb = 0;
  const bits = (v, n) => { for (let i = 0; i < n; i++) { cur |= ((v >> i) & 1) << nb; nb++; if (nb === 8) { out.push(cur); cur = 0; nb = 0; } } };
  const flush = () => { if (nb) { out.push(cur); cur = 0; nb = 0; } };
  bits(0, 1); // WBITS = 16
  for (let off = 0; off < data.length; off += 65536) {
    const len = Math.min(65536, data.length - off);
    bits(0, 1); bits(0, 2); bits(len - 1, 16); bits(1, 1); flush(); // ISLAST=0, MNIBBLES=4, MLEN-1, ISUNCOMPRESSED=1
    for (let i = 0; i < len; i++) out.push(data[off + i]);
  }
  bits(1, 1); bits(1, 1); flush(); // ISLAST, ISLASTEMPTY
  return new Uint8Array(out);
}

// compress: optionale Funktion Uint8Array → Brotli-Uint8Array
export function makeWOFF2(sfnt, compress) {
  const { flavor, tables } = readTables(sfnt);
  let tags = Object.keys(tables).sort();
  if (tags.includes('glyf') && tags.includes('loca')) { tags = tags.filter((t) => t !== 'loca'); tags.splice(tags.indexOf('glyf') + 1, 0, 'loca'); }
  const dir = []; let total = 0;
  for (const t of tags) {
    const k = KNOWN.indexOf(t); const nullT = t === 'glyf' || t === 'loca' ? 3 : 0;
    dir.push((k < 0 ? 63 : k) | (nullT << 6)); if (k < 0) for (let i = 0; i < 4; i++) dir.push(t.charCodeAt(i));
    dir.push(...base128(tables[t].length)); total += tables[t].length;
  }
  const raw = new Uint8Array(total); let o = 0; for (const t of tags) { raw.set(tables[t], o); o += tables[t].length; }
  let comp = null; if (compress) { try { comp = compress(raw); } catch (e) { comp = null; } }
  if (!comp) comp = brotliStored(raw);
  const sfntSize = 12 + 16 * tags.length + tags.reduce((s, t) => s + Math.ceil(tables[t].length / 4) * 4, 0);
  const len = 48 + dir.length + comp.length; const padded = Math.ceil(len / 4) * 4;
  const out = new Uint8Array(padded); const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x774f4632); dv.setUint32(4, flavor); dv.setUint32(8, padded); dv.setUint16(12, tags.length); dv.setUint16(14, 0);
  dv.setUint32(16, sfntSize); dv.setUint32(20, comp.length); dv.setUint16(24, 1); dv.setUint16(26, 0);
  out.set(dir, 48); out.set(comp, 48 + dir.length);
  return out;
}
