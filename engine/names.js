import { GLYPH_DB } from './glyphdb.js';
import { GD_ROWS, GD_CATS, GD_SUBS, GD_CASES, GD_SCRIPTS } from './glyphdata.js';
const BY_CP = {};
for (const n in GLYPH_DB) BY_CP[GLYPH_DB[n].u] = n;
// vollständige Glyphs-Datenbank: Name -> Eintrag; Unicode -> Name (eigene Liste hat Vorrang)
const GD = new Map();
// BY_CP_FULL nur für eingegebene Einzelzeichen („Ģ“ -> Gcommaaccent); vorhandene Namen (auch uniXXXX) bleiben, wie in Glyphs
const BY_CP_FULL = {};
for (const r of GD_ROWS) { if (!GD.has(r[0])) GD.set(r[0], r); if (r[1]) { const cp = parseInt(r[1], 16); if (BY_CP_FULL[cp] === undefined) BY_CP_FULL[cp] = r[0]; } }
// Glyphs-Name aus der großen Datenbank verwenden, wenn die eigene Liste nur „uniXXXX“ kennt
const niceFull = (cp) => !!BY_CP_FULL[cp] && (!BY_CP[cp] || /^(uni[0-9A-F]{4}|u[0-9A-F]{5,6})$/.test(BY_CP[cp]));
// Eigene GlyphData (wie Glyphs: GlyphData.xml im Info-Ordner) – hat Vorrang vor der eingebauten Liste
const CUSTOM = new Map(), CUSTOM_CP = new Map();
export function setCustomGlyphData(rows) {
  CUSTOM.clear(); CUSTOM_CP.clear();
  for (const r of rows || []) { if (!r || !r.name) continue; const u = r.unicode ? parseInt(r.unicode, 16) : null; const e = { name: r.name, unicode: isNaN(u) ? null : u, category: r.category || null, subCategory: r.subCategory || null, case: r.case || '', script: r.script || null, production: r.production || null, recipe: r.decompose ? String(r.decompose).split(/[\s,]+/).filter(Boolean) : null, custom: true };
    CUSTOM.set(r.name, e); for (const a of String(r.altNames || '').split(/[\s,]+/).filter(Boolean)) if (!CUSTOM.has(a)) CUSTOM.set(a, e); if (e.unicode != null && !CUSTOM_CP.has(e.unicode)) CUSTOM_CP.set(e.unicode, r.name); }
}
export const customGlyphCount = () => new Set(CUSTOM.values()).size;
export function glyphData(name) {
  const r = GD.get(name); if (!r) return null;
  return { name: r[0], unicode: r[1] ? parseInt(r[1], 16) : null, category: GD_CATS[r[2] - 1] || null, subCategory: GD_SUBS[r[3] - 1] || null, case: GD_CASES[r[4] - 1] || '', script: GD_SCRIPTS[r[5] - 1] || null, production: r[6] === 1 ? (r[1].length > 4 ? 'u' : 'uni') + r[1] : r[6] || null };
}
// Zeichen -> Glyphenname (wie in Glyphs: A, adieresis, uni1E9E ...)
export function glyphNameFor(ch) {
  const cp = ch.codePointAt(0);
  if (CUSTOM_CP.has(cp)) return CUSTOM_CP.get(cp);
  if (BY_CP[cp]) return BY_CP[cp];
  return cp > 0xffff ? 'u' + cp.toString(16).toUpperCase() : 'uni' + cp.toString(16).toUpperCase().padStart(4, '0');
}
// Name -> Zeichen (oder null, z.B. bei a.ss01 oder f_i)
export function charFromName(name) {
  name = String(name).trim();
  if ([...name].length === 1) return name;
  { const c = CUSTOM.get(name); if (c && c.unicode != null) return String.fromCodePoint(c.unicode); }
  if (GLYPH_DB[name]) return String.fromCodePoint(GLYPH_DB[name].u);
  const gr = GD.get(name); if (gr && gr[1]) return String.fromCodePoint(parseInt(gr[1], 16));
  const m = name.match(/^(?:uni|U\+|u)([0-9A-Fa-f]{4,6})$/);
  if (m) return String.fromCodePoint(parseInt(m[1], 16));
  return null;
}
// Beliebigen Artboard-Namen in einen sauberen Glyphennamen umwandeln:
// "Ä" -> Adieresis, "a.ss01" -> a.ss01, "f_i" -> f_i, "Ä.alt" -> Adieresis.alt
export function normalizeName(name) {
  name = String(name).trim();
  // bekannte Glyphs-Namen nie umbenennen
  if (GD.has(name) && !GLYPH_DB[name]) return name;
  if ([...name].length === 1) { const cp = name.codePointAt(0); if (niceFull(cp)) return BY_CP_FULL[cp]; }
  const ch = charFromName(name);
  if (ch && !(GD.has(name) && !GLYPH_DB[name])) return glyphNameFor(ch);
  const dot = name.indexOf('.', 1);
  const base = dot > 0 ? name.slice(0, dot) : name;
  const suffix = dot > 0 ? name.slice(dot) : '';
  const parts = base.split('_').map((p) => { if (GD.has(p) && !GLYPH_DB[p]) return p; if ([...p].length === 1 && niceFull(p.codePointAt(0))) return BY_CP_FULL[p.codePointAt(0)]; const c = charFromName(p); return c ? glyphNameFor(c) : p; });
  return parts.join('_') + suffix;
}
// Glyph-Info wie in Glyphs: Kategorie, Groß/Klein, Unicode, Rezept
export function glyphInfo(name) {
  const base = name.split('.')[0];
  { const c = CUSTOM.get(name); if (c) return { name, unicode: c.name === name ? c.unicode : null, category: c.category || 'Other', subCategory: c.subCategory || undefined, case: c.case || '', recipe: c.recipe, script: c.script, custom: true }; }
  const e = GLYPH_DB[name] || null;
  const d = glyphData(name) || (name !== base ? glyphData(base) : null);
  if (e) return { name, unicode: e.u, category: e.c, subCategory: d ? d.subCategory : undefined, case: e.case || '', recipe: e.r || null, script: d ? d.script : null };
  const b = GLYPH_DB[base];
  if (d) return { name, unicode: name === d.name ? d.unicode : null, category: d.category || 'Other', subCategory: d.subCategory || undefined, case: d.case || (b ? b.case || '' : ''), recipe: null, script: d.script };
  if (base.includes('_')) {
    // wie Glyphs/glyphsLib: besteht die Ligatur nur aus Akzenten (dieresiscomb_macroncomb), ist sie selbst ein Akzent
    const sm = base.match(/^(.+?)(-[a-z]{2,4})$/); // Schrift-Endung gilt für alle Teile: k_ssa-deva = k-deva + ssa-deva
    const parts = sm ? sm[1].split('_').map((p) => p + sm[2]) : base.split('_'); const infos = parts.map((p) => glyphInfo(p));
    if (parts.length && infos.every((x) => x.category === 'Mark')) return { name, unicode: null, category: 'Mark', subCategory: infos[0].subCategory || 'Nonspacing', case: '', recipe: parts };
    return { name, unicode: null, category: 'Letter', subCategory: sm && sm[2] === '-deva' ? 'Conjunct' : 'Ligature', case: '', recipe: parts, script: infos[0].script || undefined };
  }
  return { name, unicode: null, category: b ? b.c : 'Other', case: b ? b.case || '' : '', recipe: null };
}
