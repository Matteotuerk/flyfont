// Ductus – Alt-Klick auf ein Token im Feature-Code zeigt seinen Wert (wie Option-Klick in Glyphs):
// Zahl-Token ($name, ${…}, ${glyph:prop}) → Zahl im aktuellen Master, Prädikat $[…] → passende Glyphen.
import { app } from './app.js';
import * as GW from '../engine/fontbuilder.js';

const tagsOf = (g) => { const t = g.extra && g.extra.tags; return Array.isArray(t) ? t.map(String) : t ? String(t).split(/[\s,]+/).filter(Boolean) : []; };
export function tokenContext() {
  const f = app.font, p = f.project, m = p.masters.find((x) => x.name === app.master) || p.masters[0] || {};
  const numbers = {}; for (const n of p.numbers || []) { const k = typeof n === 'string' ? n : n.name; const v = (m.numberValues || {})[k] ?? (p.masterNumberValues || {})[k]; if (v !== undefined) numbers[k] = +v; }
  const glyphs = f.glyphs.map((g) => { const info = GW.glyphInfo(g.name) || {}; const x = g.extra || {}; const uni = g.unicode != null ? g.unicode.toString(16).toUpperCase().padStart(4, '0') : null; const L = g.layers[app.master] || {};
    return { name: g.name, export: g.export !== false, category: x.category || info.category, subCategory: x.subCategory || info.subCategory, case: x.case || info.case || 'noCase', script: x.script || info.script || '', unicode: uni, unicodeChar: uni ? String.fromCodePoint(g.unicode) : '', string: uni ? String.fromCodePoint(g.unicode) : '', production: x.productionName || info.production || g.name, productionName: x.productionName || info.production || g.name,
      leftKerningGroup: g.leftGroup || '', rightKerningGroup: g.rightGroup || '', note: x.note || '', tags: tagsOf(g), countOfTags: tagsOf(g).length, countOfUnicodes: uni ? 1 : 0, countOfLayers: Object.keys(g.layers).length, hasComponents: !!(L.components && L.components.length), direction: x.direction || 'LTR', colorIndex: x.color != null ? x.color : null }; });
  const layerValue = (n, prop) => { const g = f.glyph(n); if (!g) throw new Error('No glyph named ' + n); const L = g.layers[app.master] || {};
    if (prop === 'width') return Math.round(L.width || 0); if (prop === 'LSB') return Math.round(f.lsb(n, app.master)); if (prop === 'RSB') return Math.round(f.rsb(n, app.master));
    const am = /^anchors\.([^.]+)\.(x|y)$/.exec(prop); if (am) { const a = (L.anchors || []).find((q) => q.name === am[1]); if (!a) throw new Error('No anchor ' + am[1] + ' in ' + n); return Math.round(a[am[2]]); } return null; };
  return { glyphs, numbers, layerValue, allCode: p.features || '' };
}
// Token an Stelle pos im Text
export function tokenAt(code, pos) {
  for (let i = Math.min(pos, code.length - 1); i >= 0 && pos - i < 400; i--) {
    if (code[i] !== '$') continue; const s = code.slice(i); let m = null;
    if (s[1] === '[') { let d = 0, e = -1; for (let k = 1; k < s.length; k++) { if (s[k] === '[') d++; else if (s[k] === ']') { d--; if (!d) { e = k; break; } } } if (e > 0) m = s.slice(0, e + 1); }
    else if (s[1] === '{') { const e = s.indexOf('}'); if (e > 0) m = s.slice(0, e + 1); }
    else { const r = /^\$\w+/.exec(s); if (r) m = r[0]; }
    if (m && i + m.length >= pos) return { start: i, text: m };
    if (m) return null;
  }
  return null;
}
export function tokenValue(text) {
  const v = GW.expandTokens(text, tokenContext());
  return text.startsWith('$[') ? { kind: 'glyphs', list: v.split(/\s+/).filter(Boolean) } : { kind: 'number', value: v };
}
