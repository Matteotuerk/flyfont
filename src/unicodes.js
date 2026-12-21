// Ductus – mehrere Unicode-Werte je Glyphe (wie Glyphs: „0041 E000“). g.unicode = erster Wert, g.moreUnicodes = weitere.
const hex = (u) => u.toString(16).toUpperCase().padStart(4, '0');
export const uniList = (g) => (g && g.unicode != null ? [g.unicode, ...(g.moreUnicodes || [])] : []);
export const uniText = (g) => uniList(g).map(hex).join(' ');
/* Eingabe lesen (Leerzeichen oder Komma getrennt, U+/uni/0x erlaubt); liefert { list } oder { err } */
export function parseUniText(v, font, g) {
  const parts = String(v || '').split(/[\s,;]+/).filter(Boolean); const list = [];
  for (const p of parts) { const u = parseInt(p.replace(/^(U\+|uni|0x)/i, ''), 16); if (isNaN(u) || u < 0 || u > 0x10ffff || !/^[0-9a-f]+$/i.test(p.replace(/^(U\+|uni|0x)/i, ''))) return { err: 'Unicode must be a hex number, e.g. 00E4 (several values separated by spaces).' }; if (!list.includes(u)) list.push(u); }
  for (const u of list) { const o = font.glyphs.find((x) => x !== g && uniList(x).includes(u)); if (o) return { err: 'U+' + hex(u) + ' is already used by “' + o.name + '”.' }; }
  return { list };
}
export function setUnicodes(g, list) { g.unicode = list.length ? list[0] : null; if (list.length > 1) g.moreUnicodes = list.slice(1); else delete g.moreUnicodes; }

/* Kerning-Gruppennamen wie Glyphs: nur A–Z, a–z, 0–9, _ . - (leer = keine Gruppe) */
export const groupNameError = (v) => (v && !/^[A-Za-z0-9_.\-]+$/.test(v) ? 'Group names may only use A–Z, a–z, 0–9, _ . and -.' : '');
