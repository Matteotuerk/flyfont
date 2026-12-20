// Flyfont – small helpers shared by the edit view: grid step (Grid Spacing ÷ Subdivision) and placeholders in the text line
import { app } from './app.js';
// Nodes snap to Grid Spacing / Subdivision (like Glyphs: spacing 10, subdivision 2 → 5 units); 0 = no rounding
export function gridStep() { const p = app.font.project; const g = +p.gridSpacing || 0; const s = Math.max(1, Math.round(+p.gridSubdivision || 1)); return g / s; }
// Edit › Add Placeholder: the token stands in the text and shows the glyph chosen with the navigation commands or in the font view
export const PH = '/Placeholder';
export function phName(t) { const n = (t && t.ph) || app.phGlyph; return n && app.font.glyph(n) ? n : (app.font.glyph('n') ? 'n' : (app.font.glyphs[0] || {}).name); }
export function nameAt(t, i) { const n = t.text[i]; return n === PH ? phName(t) : n; }
