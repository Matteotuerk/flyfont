// Ductus – Smart Handles: hat die Teil-Glyphe einer Smart-Komponente einen Anker mit dem Namen einer Eigenschaft
// (z. B. „Width“), erscheint an der eingesetzten Komponente ein Griff. Ziehen ändert den Eigenschaftswert
// (Lage des Ankers wird zwischen Master-Ebene und Pol-Ebene interpoliert, auch über die Grenzen hinaus).
import { app, changed, activeGlyphName, activeLayer, snapshotLayer, recordLayer } from './app.js';
import { compMatrix, applyM } from './model.js';
import * as GW from '../engine/fontbuilder.js';
import { screenOf } from './editview.js';

const axesOf = (g) => (g && g.extra && g.extra.smartAxes) || [];
const masterPole = (g, ax) => { for (const k in g.layers) { const i = GW.smartPoleInfo(k); if (i && i.poles[ax.name]) return i.poles[ax.name] === 'top' ? 'bottom' : 'top'; } return ax.masterPole === 'top' ? 'top' : 'bottom'; };
// Griffe aller Smart-Komponenten der Ebene: { ci, axis, p0, p1, vm, vp, v, at }
export function smartHandles(L, master) {
  const out = []; if (!L) return out;
  L.components.forEach((c, ci) => {
    const g = app.font.glyph(c.ref); const axes = axesOf(g); if (!axes.length) return; const mk = app.font.masterOfKey(c.ref, master); const ML = g.layers[mk]; if (!ML) return;
    const m = compMatrix(c);
    for (const ax of axes) {
      const a0 = ML.anchors.find((a) => a.name === ax.name); if (!a0) continue;
      const pk = Object.keys(g.layers).find((k) => { const i = GW.smartPoleInfo(k); return i && i.master === mk && Object.keys(i.poles).length === 1 && i.poles[ax.name]; });
      const a1 = pk && g.layers[pk].anchors.find((a) => a.name === ax.name); if (!a1) continue;
      const mp = masterPole(g, ax); const vm = mp === 'bottom' ? +ax.bottom : +ax.top, vp = mp === 'bottom' ? +ax.top : +ax.bottom; if (vm === vp) continue;
      const v = c.piece && c.piece[ax.name] != null && c.piece[ax.name] !== '' ? +c.piece[ax.name] : vm; const t = (v - vm) / (vp - vm);
      const p0 = applyM(m, [a0.x, a0.y]), p1 = applyM(m, [a1.x, a1.y]);
      out.push({ ci, axis: ax.name, p0, p1, vm, vp, v, at: [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t] });
    }
  });
  return out;
}
export function drawSmartHandles(ctx, L, T) {
  const hs = smartHandles(L, app.master); if (!hs.length) return;
  ctx.save(); ctx.font = '10px system-ui, sans-serif'; ctx.textBaseline = 'middle';
  for (const h of hs) {
    const a = T(h.p0), b = T(h.p1), p = T(h.at);
    /* Handbuch: graue Griffe; Wert nur beim Ziehen */
    const on = drag && drag.h && drag.h.axis === h.axis && drag.h.ci === h.ci;
    ctx.strokeStyle = 'rgba(120,128,145,0.45)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = on ? '#6f7890' : '#9aa1b0'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p[0], p[1], 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (on) { const txt = h.axis + ' ' + Math.round(h.v * 10) / 10; ctx.fillStyle = '#5a6378'; ctx.fillText(txt, p[0] + 9, p[1] - 8); }
  }
  ctx.restore();
}
let drag = null;
export function initSmartHandles() {
  window.__ffSH = { smartHandles };
  const cv = document.getElementById('editCanvas'); if (!cv) return;
  cv.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || app.tool !== 'select') return; const L = activeLayer(); if (!L) return;
    const hs = smartHandles(L, app.master); const hit = hs.find((h) => { const s = screenOf(h.at); return Math.hypot(s[0] - e.clientX, s[1] - e.clientY) <= 7; }); if (!hit) return;
    e.preventDefault(); e.stopImmediatePropagation();
    drag = { h: hit, name: activeGlyphName(), before: snapshotLayer(activeGlyphName(), app.master), s0: screenOf(hit.p0), s1: screenOf(hit.p1) };
    app.sel = new Set(['k:' + hit.ci]);
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (!drag) return; const { s0, s1, h } = drag; const dx = s1[0] - s0[0], dy = s1[1] - s0[1]; const l2 = dx * dx + dy * dy; if (l2 < 1) return;
    const t = ((e.clientX - s0[0]) * dx + (e.clientY - s0[1]) * dy) / l2; let v = h.vm + t * (h.vp - h.vm); v = Math.round(v * 10) / 10;
    if (e.shiftKey) v = Math.round(v); // Umschalt: ganze Werte
    const c = activeLayer().components[h.ci]; c.piece = { ...(c.piece || {}), [h.axis]: v }; app.font.touch(); changed('layer');
  }, true);
  window.addEventListener('pointerup', () => { if (!drag) return; const d = drag; drag = null; recordLayer('Smart Component', d.name, app.master, d.before); }, true);
}
