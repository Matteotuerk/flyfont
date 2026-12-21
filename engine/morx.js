// Ductus – AAT-„morx“-Tabelle aus einem Präfix namens „morx“ (MIF-Schreibweise, wie in Glyphs „Export morx Table“).
// Glyphs ruft dafür Apples ftxenhancer auf (nur macOS); Ductus übersetzt selbst und kann unter Windows exportieren.
// Unterstützt: Noncontextual-Untertabellen (Glyphe → Glyphe, Typ 4). Andere MIF-Typen werden gemeldet und übersprungen.
import { hasPrefix } from './exportparams.js';

const prefixRe = /(^|\n)# Prefix: morx[ \t]*\n([\s\S]*?)(?=\n# Prefix: |\n[ \t]*@[\w.\-]+\s*=|\n[ \t]*feature\s|$)/;
/* Präfix „morx“ aus dem Feature-Code lösen (er ist kein OpenType-Code) */
export function extractMorx(project) {
  const code = String(project.features || ''); if (!hasPrefix(code, 'morx')) return null;
  const m = prefixRe.exec(code); project.features = code.replace(prefixRe, '$1');
  return m ? m[2] : '';
}
const yes = (v) => /^(yes|y|true|1)$/i.test(String(v || '').trim());
/* MIF lesen: Blöcke aus Kopfzeilen „Schlüssel Wert“ und Zuordnungszeilen „a a.sc“ */
export function parseMIF(text) {
  const subs = []; let cur = null; const flush = () => { if (cur) subs.push(cur); cur = null; };
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/\/\/.*$|;.*$/, '').trim(); if (!line) continue;
    const [k, ...rest] = line.split(/\s+/); const v = rest.join(' '); const key = k.toLowerCase();
    if (key === 'type') { flush(); cur = { type: v.toLowerCase(), name: '', nameCode: 0, setting: '', settingCode: 0, def: true, orient: 'HV', forward: true, exclusive: false, map: [] }; continue; }
    if (!cur) continue;
    if (key === 'name') cur.name = v; else if (key === 'namecode') cur.nameCode = +v || 0; else if (key === 'setting') cur.setting = v; else if (key === 'settingcode') cur.settingCode = +v || 0;
    else if (key === 'default') cur.def = yes(v); else if (key === 'orientation') cur.orient = v.toUpperCase(); else if (key === 'forward') cur.forward = yes(v); else if (key === 'exclusive') cur.exclusive = yes(v);
    else if (rest.length === 1) cur.map.push([k, rest[0]]);
  }
  flush(); return subs;
}
const u16 = (a, v) => a.push((v >> 8) & 255, v & 255); const u32 = (a, v) => a.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
/* AAT-Lookup Format 6 (einzelne Einträge, binäre Suche) */
function lookup6(pairs) {
  const ents = pairs.slice().sort((a, b) => a[0] - b[0]); const n = ents.length + 1; /* mit Endmarke 0xFFFF */
  let es = 0; while (1 << (es + 1) <= n) es++; const sr = (1 << es) * 4;
  const a = []; u16(a, 6); u16(a, 4); u16(a, n); u16(a, sr); u16(a, es); u16(a, n * 4 - sr);
  for (const [g, v] of ents) { u16(a, g); u16(a, v); } u16(a, 0xffff); u16(a, 0xffff); return a;
}
/* gid: Name → Glyphen-Nummer (−1 = fehlt) */
export function buildMorx(mif, gid, warnings = []) {
  const subs = parseMIF(mif).filter((s) => { if (s.type === 'noncontextual') return true; warnings.push('morx: subtable type “' + s.type + '” is not supported yet (only Noncontextual).'); return false; });
  if (!subs.length) return null;
  const feats = []; let defFlags = 0; const bodies = [];
  subs.forEach((s, i) => {
    const bit = 2 ** i; if (s.def) defFlags |= bit; const pairs = [];
    for (const [a, b] of s.map) { const x = gid(a), y = gid(b); if (x < 0 || y < 0) { warnings.push('morx: glyph “' + (x < 0 ? a : b) + '” does not exist.'); continue; } pairs.push([x, y]); }
    const body = lookup6(pairs); const cov = (s.orient === 'V' ? 0x80000000 : s.orient === 'HV' ? 0x20000000 : 0) | (s.forward ? 0 : 0x40000000) | 4;
    const h = []; u32(h, 12 + body.length); u32(h, cov >>> 0); u32(h, bit); bodies.push(h.concat(body));
    feats.push([s.nameCode, s.settingCode, bit, ~bit >>> 0]); if (!s.exclusive && s.settingCode % 2 === 0) feats.push([s.nameCode, s.settingCode + 1, 0, ~bit >>> 0]); /* nicht-exklusiv: gerade = an, ungerade = aus */
  });
  feats.push([0, 1, 0, 0]); /* All Typographic Features */
  feats.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const uniq = feats.filter((f, i) => !i || f[0] !== feats[i - 1][0] || f[1] !== feats[i - 1][1]);
  const sublen = bodies.reduce((t, b) => t + b.length, 0); const chainLen = 16 + uniq.length * 12 + sublen;
  const out = []; u16(out, 2); u16(out, 0); u32(out, 1);
  u32(out, defFlags >>> 0); u32(out, chainLen); u32(out, uniq.length); u32(out, bodies.length);
  for (const f of uniq) { u16(out, f[0]); u16(out, f[1]); u32(out, f[2] >>> 0); u32(out, f[3] >>> 0); }
  for (const b of bodies) out.push(...b);
  return new Uint8Array(out);
}
