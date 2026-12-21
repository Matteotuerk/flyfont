// Glyphs: globale Hilfslinie nur für eine Glyphen-Auswahl (Edit › Info for Selection an der gewählten globalen Hilfslinie).
// Regel wie bei Smart Filters als Ausdruck (z. B. category == "Letter" AND case == "lower"); .glyphs-Schlüssel filter der Hilfslinie.
import { activeGlyphName } from './app.js';
import { predicateMatches } from '../engine/predicate.js';
import { glyphProps } from './extrametrics.js';
export function guideShown(g, name) { if (!g || !g.filter) return true; const n = name || activeGlyphName(); if (!n) return false; try { return !!predicateMatches(g.filter, glyphProps(n)); } catch (e) { return true; } }
