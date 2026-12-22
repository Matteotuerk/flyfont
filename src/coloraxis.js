// Ductus – Farb-Achse für geschichtete Farbschriften (Handbuch „Layered Color Font“): eine Achse „Color“
// (oder Kürzel COLR); jeder Master ist eine Farbebene in seiner Master Color. Die Master müssen nicht
// kompatibel sein; die Vorschau zeigt alle Master übereinander in ihren Farben.
import { app } from './app.js';

export function colorAxisFont(font = app.font) {
  const ax = (font && font.project && font.project.axes) || [];
  return ax.some((a) => /^colou?rs?$/i.test(String(a.name || '').trim()) || String(a.tag || '').toUpperCase() === 'COLR');
}
const css = (c) => (Array.isArray(c) ? 'rgba(' + (+c[0] || 0) + ',' + (+c[1] || 0) + ',' + (+c[2] || 0) + ',' + ((c[3] != null ? +c[3] : 255) / 255) + ')' : null);
const FALLBACK = ['#d23c3c', '#2f6fdf', '#e0a422', '#1a9e75', '#8a3fd1'];
export const masterFill = (m, i) => css(m && m.masterColor) || FALLBACK[i % FALLBACK.length];
// alle Master übereinander, je in seiner Master Color – Handbuch: der erste Master liegt oben, der zweite eine Ebene darunter …
export function drawLayeredMasters(ctx, items, T, tracePath, font = app.font) {
  if (!colorAxisFont(font)) return false;
  const ms = font.project.masters; for (let i = ms.length - 1; i >= 0; i--) { const m = ms[i]; ctx.beginPath(); for (const it of items) for (const P of font.flatPaths(it.name, m.name)) tracePath(ctx, P, (q) => T(q, it));
    ctx.fillStyle = masterFill(m, i); ctx.fill('nonzero'); }
  return true;
}
// Edit-Ansicht: sichtbare Master-Ebenen (Auge) einer Farb-Achsen-Schrift als gefüllter Stapel in Master-Reihenfolge
// (erster Master oben); die aktive Master-Ebene gehört mit in den Stapel, ihre Punkte zeichnet die Edit-Ansicht darüber.
export function drawLayeredStack(ctx, name, L, T, tracePath, font = app.font) {
  if (!name || !colorAxisFont(font)) return false; const g = font.glyph(name); if (!g) return false;
  const ms = font.project.masters; const vis = ms.map((m) => { const Lm = g.layers[m.name]; return !!Lm && (Lm === L || Lm.visible); });
  if (!vis.some((v, i) => v && g.layers[ms[i].name] !== L)) return false;
  ctx.save(); for (let i = ms.length - 1; i >= 0; i--) { if (!vis[i]) continue; ctx.beginPath(); for (const P of font.flatPaths(name, ms[i].name)) tracePath(ctx, P, T);
    ctx.fillStyle = masterFill(ms[i], i); ctx.globalAlpha = g.layers[ms[i].name] === L ? 0.55 : 1; ctx.fill('nonzero'); }
  ctx.restore(); return true;
}
if (typeof window !== 'undefined') window.__ffColorAxis = { colorAxisFont, drawLayeredStack };
