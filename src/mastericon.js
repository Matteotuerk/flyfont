// Ductus – Master-Symbol wie Glyphs: Parameter „Master Icon Glyph Name“ zeigt die Glyphe dieses Masters als kleines Bild im Master-Schalter
import { app } from './app.js';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cache = new Map();
function iconName(m) {
  const pm = (app.font.project.masters || []).find((x) => x.name === m); const l = (pm && (pm.customParams || (app.font.project.masterParams || {})[m])) || [];
  const x = l.find((c) => c && c.name === 'Master Icon Glyph Name' && !c.disabled); return x && x.value ? String(x.value).trim() : '';
}
export function masterIconHTML(m) {
  const g = iconName(m); if (!g || !app.font.glyph(g)) return '';
  const key = app.font.rev + '|' + m + '|' + g; if (cache.has(key)) return cache.get(key); if (cache.size > 200) cache.clear();
  const ps = app.font.flatPaths(g, m) || []; const p = app.font.project; const asc = +p.ascender || 800, desc = +p.descender || -200; const L = app.font.layer(g, m); const w = Math.max(1, (L && L.width) || 600);
  const f = (v) => Math.round(v);
  let d = ''; for (const P of ps) { if (!P.closed || P.pts.length < 2) continue; const n = P.pts.length; d += 'M' + f(P.pts[0].a[0]) + ' ' + f(-P.pts[0].a[1]);
    for (let i = 1; i <= n; i++) { const a = P.pts[i - 1], b = P.pts[i % n]; d += 'C' + [a.r || a.a, b.l || b.a, b.a].map((q) => f(q[0]) + ' ' + f(-q[1])).join(' '); } d += 'Z'; }
  const html = d ? '<svg class="mIcon" viewBox="0 ' + f(-asc) + ' ' + f(w) + ' ' + f(asc - desc) + '" width="' + Math.max(8, Math.round(16 * w / (asc - desc))) + '" height="16" aria-label="' + esc(g) + '"><path d="' + d + '" fill="currentColor"/></svg>' : '';
  cache.set(key, html); return html;
}
