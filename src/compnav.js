// Glyphs: Doppelklick auf eine Komponente (oder Pfeil im Info-Feld) setzt ihre Grundglyphe in DIESELBE Textzeile, direkt links
// neben die zusammengesetzte Glyphe, und macht sie aktiv – steht sie dort schon, wird sie nur aktiv.
import { app, curTab, changed } from './app.js';
export function openComponentInLine(ref) {
  const t = curTab(); if (!t || t.type !== 'edit' || !ref || !app.font.glyph(ref)) return false; const i = t.active ?? 0;
  if (t.text[i - 1] === ref) t.active = i - 1;
  else { t.text.splice(i, 0, ref); if (Array.isArray(t.keys)) t.keys.splice(i, 0, null); t.active = i; if (t.cursor != null && t.cursor >= i) t.cursor++; }
  app.sel.clear(); changed('text'); changed('active'); return true;
}
