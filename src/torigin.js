// Ductus – Transformations-Palette: Ursprung wie im Glyphs-4-Handbuch
// Rahmen (3×3), Bezugspunkt aus dem Dreh-/Skalier-Werkzeug (Fadenkreuz), Metrikpunkt; bei CJK-Glyphen statt Metrikpunkt „Mitte der Ebene“.
import { app } from './app.js';
import { evHooks, evApi } from './editview.js';
import * as GW from '../engine/fontbuilder.js';

const CJK_SCRIPTS = new Set(['han', 'hangul', 'kana', 'bopomofo', 'yi']);
const CJK_RANGES = [[0x1100, 0x11ff], [0x2e80, 0x2fdf], [0x3000, 0x303f], [0x3040, 0x30ff], [0x3100, 0x312f], [0x3130, 0x318f], [0x31a0, 0x31ff], [0x3200, 0x33ff], [0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xa000, 0xa4cf], [0xac00, 0xd7af], [0xf900, 0xfaff], [0xff00, 0xffef], [0x20000, 0x3134f]];
export function isCJKGlyph(name) {
  if (!name || !app.font) return false; const g = app.font.glyph(name); const X = (g && g.extra) || {};
  const s = X.script || (GW.glyphInfo(name) || {}).script || ''; if (CJK_SCRIPTS.has(s)) return true;
  let u = g && g.unicode != null ? +g.unicode : null; if (u == null) { const m = /^(?:uni|u)([0-9A-F]{4,6})$/i.exec(name); if (m) u = parseInt(m[1], 16); }
  return u != null && CJK_RANGES.some(([a, b]) => u >= a && u <= b);
}
/* Bezugspunkt: zuletzt mit „Rotate around Point“ (bzw. Drehen/Skalieren) gesetzter Punkt; bleibt auch bei neuer Auswahl */
export function refPoint() { const u = evApi.uiState(); return u && u.refPoint ? u.refPoint : null; }
/* Mitte der Ebene: halbe Breite, mittig zwischen Oberlänge und Unterlänge */
export function layerCenter(name) {
  const p = app.font.project; const m = (p.masters || []).find((x) => x.name === app.master) || {}; const v = (k) => (m[k] != null ? +m[k] : +p[k] || 0);
  const L = app.font.layer(name, app.master); return [(L ? L.width : 0) / 2, (v('ascender') + v('descender')) / 2];
}
export function initTransformOrigin() {
  /* Handbuch: außerhalb der Werkzeuge nur ein Fadenkreuz am Bezugspunkt */
  evHooks.activeOver.push((ctx, it, T) => {
    if (app.settings.tOriginMode !== 'ref' || app.tool === 'pivot') return; const r = refPoint(); if (!r) return; const s = T(r);
    ctx.save(); ctx.strokeStyle = '#d9534f'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(s[0] - 7, s[1]); ctx.lineTo(s[0] + 7, s[1]); ctx.moveTo(s[0], s[1] - 7); ctx.lineTo(s[0], s[1] + 7); ctx.stroke(); ctx.restore();
  });
}

// ---- Handbuch: die Palette transformiert auch Hilfslinien und Bilder ----
import { sel as exSel, imageEl, imageCorners } from './editextras.js';
const selGuides = (L) => (L.guides || []).map((g, k) => (app.sel.has('g:' + k) ? k : -1)).filter((k) => k >= 0);
export const imageSelected = (L) => !!(L && L.image && exSel.kind === 'img' && !L.image.locked);
/* Rahmen, wenn nur Hilfslinien und/oder das Bild gewählt sind */
export function extrasBounds(L) {
  const pts = selGuides(L).map((k) => [L.guides[k].x, L.guides[k].y]); if (imageSelected(L)) pts.push(...imageCorners(L.image, imageEl(L.image)));
  if (!pts.length) return null; const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return { xMin: Math.min(...xs), xMax: Math.max(...xs), yMin: Math.min(...ys), yMax: Math.max(...ys) };
}
export function transformExtras(L, tp) {
  for (const k of selGuides(L)) { const g = L.guides[k]; if (g.locked) continue; const a = (+g.angle || 0) * Math.PI / 180; const P = tp([g.x, g.y]), Q = tp([g.x + Math.cos(a) * 100, g.y + Math.sin(a) * 100]);
    g.x = Math.round(P[0] * 100) / 100; g.y = Math.round(P[1] * 100) / 100; let ang = Math.atan2(Q[1] - P[1], Q[0] - P[0]) * 180 / Math.PI; ang = ((ang % 180) + 180) % 180; g.angle = Math.round(ang * 1000) / 1000; if (!g.angle) delete g.angle; }
  if (imageSelected(L)) { const im = L.image; const a = (im.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const O = tp([im.x, im.y]), U = tp([im.x + c * im.sx, im.y + s * im.sx]), V = tp([im.x - s * im.sy, im.y + c * im.sy]);
    const ex = [U[0] - O[0], U[1] - O[1]], ey = [V[0] - O[0], V[1] - O[1]]; const lx = Math.hypot(ex[0], ex[1]) || 1e-9;
    im.x = Math.round(O[0] * 100) / 100; im.y = Math.round(O[1] * 100) / 100; im.angle = Math.round(Math.atan2(ex[1], ex[0]) * 180 / Math.PI * 1000) / 1000; im.sx = lx; im.sy = (ex[0] * ey[1] - ex[1] * ey[0]) / lx; }
}
