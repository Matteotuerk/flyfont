// Production Names: beim Export werden lesbare Glyphennamen wie in Glyphs durch Produktionsnamen ersetzt
// (eigener Name aus der Glyph-Info › Production, sonst GlyphData, sonst uniXXXX). Ausschalten mit
// dem Parameter „Don't use Production Names“.
import { glyphData } from './names.js';

const AGL_SAFE = /^[A-Za-z_][A-Za-z0-9_.]*$/;
export function productionName(name, explicit, unicode) {
  if (explicit) return explicit;
  if (name === '.notdef' || name === 'space') return name;
  const d = glyphData(name); if (d) return d.production || name;
  const dot = name.indexOf('.', 1);
  if (dot > 0) { const base = name.slice(0, dot); const pb = productionName(base, null, null); return pb + name.slice(dot); }
  if (name.includes('_')) {
    const parts = name.split('_').map((p) => productionName(p, null, null));
    if (parts.length > 1 && parts.every((p) => /^uni[0-9A-F]{4}$/.test(p))) return 'uni' + parts.map((p) => p.slice(3)).join('');
    return parts.join('_');
  }
  if (unicode != null && !isNaN(unicode)) return unicode > 0xffff ? 'u' + unicode.toString(16).toUpperCase() : 'uni' + unicode.toString(16).toUpperCase().padStart(4, '0');
  return name;
}
const off = (project) => (project.customParams || []).some((c) => c && !c.disabled && c.name === "Don't use Production Names" && c.value !== false && c.value !== 0 && c.value !== '0');
// Namen für die Ausgabe; doppelte oder ungültige Ergebnisse behalten den lesbaren Namen
export function outputNames(project, names, explicitOf, unicodeOf) {
  if (off(project)) return names.slice();
  const used = new Set(); const out = names.map((n) => { let p = productionName(n, explicitOf(n), unicodeOf(n)); if (!AGL_SAFE.test(p) && p !== '.notdef') p = n; return p; });
  return out.map((p, i) => { if (used.has(p)) p = names[i]; used.add(p); return p; });
}
// Rückweg: Name in der exportierten Datei → lesbarer Name (für Werkzeuge, die die fertige Datei lesen)
export function niceNameResolver(glyphs /* [{name, unicode, extra}] */) {
  const m = new Map(); for (const g of glyphs) { const p = productionName(g.name, g.extra && g.extra.productionName, g.unicode); if (!m.has(p)) m.set(p, g.name); }
  const own = new Set(glyphs.map((g) => g.name));
  return (n) => (own.has(n) ? n : m.get(n) || n);
}
