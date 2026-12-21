// Ductus – zusammengesetzte Glyphen (Akzente) automatisch bauen, wie Glyphs beim Anlegen fehlender Zeichen
import * as GW from '../engine/fontbuilder.js';
import { pathsBounds } from './model.js';
import { charFromName } from '../engine/names.js';

const ALIAS = { dotlessi: ['idotless', 'dotlessi'], dotlessj: ['jdotless', 'dotlessj'], idotless: ['idotless', 'dotlessi'], jdotless: ['jdotless', 'dotlessj'] };
const CARON_ALT = new Set(['Lcaron', 'lcaron', 'dcaron', 'tcaron']);
// Rezept: aus der Glyphen-Datenbank, sonst aus der Unicode-Zerlegung (NFD), z. B. ấ = a + circumflex + acute
export function recipeOf(f, name) {
  const info = GW.glyphInfo(name) || {}; let rec = info.recipe && info.recipe.length ? info.recipe.slice() : null;
  if (!rec) {
    const ch = info.unicode != null ? String.fromCodePoint(info.unicode) : charFromName(name);
    if (ch) { const d = [...ch.normalize('NFD')]; if (d.length > 1 && d.slice(1).every((c) => /\p{M}/u.test(c))) { const base = d[0] === 'i' && d.length > 1 && /[\u0300-\u0306\u0308-\u030c]/.test(d[1]) ? 'idotless' : f.glyphForChar(d[0]); rec = [base].concat(d.slice(1).map((c) => f.glyphForChar(c))); } }
  }
  if (!rec) return null;
  const suffix = name.includes('.') ? name.slice(name.indexOf('.')) : '';
  const isUpper = info.case === 'upper' || (/^[A-Z]/.test(name) && !suffix);
  return rec.map((r, k) => {
    const cands = (ALIAS[r] || [r]);
    let ref = cands.find((c) => f.glyph(c)) || cands[0];
    if (k > 0) {
      if (CARON_ALT.has(name) && /^caroncomb$/.test(ref) && f.glyph('caroncomb.alt')) ref = 'caroncomb.alt';
      else if (isUpper && f.glyph(ref + '.case')) ref = ref + '.case';
      else if (/^(i|j|idotless|jdotless|dotlessi|dotlessj)$/.test(rec[0]) && (f.glyph(ref + '.i') || f.glyph(ref + '.narrow'))) ref = f.glyph(ref + '.i') ? ref + '.i' : ref + '.narrow'; // wie Glyphs: schmale Akzente über i/j
    }
    if (k === 0 && suffix && f.glyph(ref + suffix)) ref = ref + suffix; // a.sc -> aacute.sc nimmt a.sc
    return ref;
  });
}
// Baut die Glyphe in allen Mastern aus Komponenten. Gibt fehlende Teile zurück ([] = gebaut), null = kein Rezept
export function buildComposite(f, name, masters) {
  const rec0 = recipeOf(f, name); if (!rec0) return null;
  /* wie Glyphs: fehlt das Kombinationszeichen (dieresiscomb), das alte Akzentzeichen (dieresis) nehmen */
  const rec = rec0.map((r) => (f.glyph(r) ? r : /comb(\.|$)/.test(r) && f.glyph(r.replace(/comb(?=\.|$)/, '')) ? r.replace(/comb(?=\.|$)/, '') : r));
  const miss = rec.filter((r) => !f.glyph(r)); if (miss.length) return miss;
  const info = GW.glyphInfo(name) || {}; const liga = info.subCategory === 'Ligature';
  for (const m of masters || f.masters) {
    const L = f.layer(name, m); L.paths = []; L.components = []; let x0 = 0;
    rec.forEach((ref, k) => {
      let x = 0, y = 0, placed = k === 0; const C = f.layer(ref, m);
      if (k > 0 && !liga) for (const a of C.anchors) if (a.name[0] === '_') {
        let host = null; for (let j = k - 1; j >= 0 && !host; j--) { const H = f.layer(rec[j], m); const ha = H.anchors.find((q) => q.name === a.name.slice(1)); if (ha) host = { x: ha.x + L.components[j].x, y: ha.y + L.components[j].y }; }
        if (host) { x = host.x - a.x; y = host.y - a.y; placed = true; break; }
      }
      if (k > 0 && liga) { x = x0; placed = true; }
      if (!placed) { // ohne Anker: über der Grundform mittig
        const bb = f.bounds(rec[0], m), cb = pathsBounds(C.paths); if (bb && cb) x = (bb.xMin + bb.xMax) / 2 - (cb.xMin + cb.xMax) / 2;
      }
      L.components.push({ ref, x: Math.round(x), y: Math.round(y) }); if (k === 0 || liga) x0 += C.width;
    });
    L.width = liga ? x0 : f.layer(rec[0], m).width;
  }
  return [];
}
