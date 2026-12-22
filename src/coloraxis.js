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
// alle Master übereinander (erster Master unten), je in seiner Master Color
export function drawLayeredMasters(ctx, items, T, tracePath, font = app.font) {
  if (!colorAxisFont(font)) return false;
  font.project.masters.forEach((m, i) => { ctx.beginPath(); for (const it of items) for (const P of font.flatPaths(it.name, m.name)) tracePath(ctx, P, (q) => T(q, it));
    ctx.fillStyle = css(m.masterColor) || FALLBACK[i % FALLBACK.length]; ctx.fill('nonzero'); });
  return true;
}
if (typeof window !== 'undefined') window.__ffColorAxis = { colorAxisFont };
