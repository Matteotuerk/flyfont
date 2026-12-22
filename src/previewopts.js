// Ductus – Vorschau unten: Größe, Weiß auf Schwarz, Spiegeln (waagrecht/senkrecht) wie die Glyphs-Vorschau
import { app, saveSettings } from './app.js';
import { pvBottom } from './vfpreview.js';

export function previewOpts() { return app.settings.previewOpts || (app.settings.previewOpts = {}); }
const ICON = {
  invert: '<svg viewBox="0 0 16 16" width="15" height="15"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M8 2a6 6 0 0 1 0 12z" fill="currentColor"/></svg>',
  flipH: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M8 1.5v13" stroke-dasharray="2 1.5"/><path d="M6 4L2 12h4z" fill="currentColor"/><path d="M10 4l4 8h-4z"/></svg>',
  flipV: '<svg viewBox="0 0 16 16" width="15" height="15"><path d="M4.5 2.5h7.5v2H6.8v2.7h4.4v2H6.8v4.3H4.5z" fill="currentColor"/></svg>',
};
// Bedienleiste rechts unten in der Vorschau; size = aktuelle Schriftgröße in px (für den Regler)
export function renderPreviewOpts(strip, redraw, size) {
  if (!strip) return; let bar = strip.querySelector('.pvOpts'); const o = previewOpts();
  if (!bar) {
    bar = document.createElement('div'); bar.className = 'pvOpts'; pvBottom(strip).appendChild(bar); /* L111/L114 Handbuch: rechts neben dem Instanz-Popup zuerst Invertieren, dann Spiegeln/Flip, daneben Blur, zuletzt Größe */
    bar.innerHTML = ['invert', 'flipH', 'flipV'].map((k) => '<button type="button" data-pv="' + k + '" title="' + { invert: 'White on black', flipH: 'Mirror horizontally', flipV: 'Flip (show the preview upside down)' }[k] + '">' + ICON[k] + '</button>').join('') + '<label title="Blur: how the letters read from far away (like Glyphs)"><span class="pvBl">Blur</span><input type="range" min="0" max="8" step="0.5" data-pv="blur" style="width:56px"></label>' + '<label title="Preview size (double-click: automatic)"><span class="pvSz"></span><input type="range" min="12" max="400" step="1" data-pv="size"></label>';
    bar.addEventListener('input', (e) => { if (e.target.dataset.pv === 'blur') { previewOpts().blur = +e.target.value; saveSettings(); redraw(); return; } if (e.target.dataset.pv !== 'size') return; previewOpts().px = +e.target.value; saveSettings(); redraw(); });
    bar.addEventListener('dblclick', (e) => { if (e.target.dataset.pv !== 'size') return; delete previewOpts().px; saveSettings(); redraw(); });
    bar.addEventListener('click', (e) => { const b = e.target.closest('button[data-pv]'); if (!b) return; const op = previewOpts(); op[b.dataset.pv] = !op[b.dataset.pv]; saveSettings(); redraw(); });
  }
  const r = bar.querySelector('[data-pv="size"]'); if (r !== document.activeElement) r.value = Math.round(size); { const bl = bar.querySelector('[data-pv="blur"]'); if (bl !== document.activeElement) bl.value = o.blur || 0; } bar.querySelector('.pvSz').textContent = Math.round(size) + ' px';
  bar.querySelectorAll('button[data-pv]').forEach((b) => b.classList.toggle('on', !!o[b.dataset.pv]));
  strip.classList.toggle('pvDark', !!o.invert);
}
// Spiegeln um die Mitte der gezeichneten Zeile (cx) und die Mitte des Geviert (cy)
export function previewMirror(ctx, cx, cy) {
  const o = previewOpts(); if (o.blur) ctx.filter = 'blur(' + o.blur + 'px)'; if (o.flipH) { ctx.translate(cx, 0); ctx.scale(-1, 1); ctx.translate(-cx, 0); } if (o.flipV) { ctx.translate(0, cy); ctx.scale(1, -1); ctx.translate(0, -cy); }
}
