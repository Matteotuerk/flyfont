// Glyphs 4: Window › Preview Panel – die Vorschau als eigenes Fenster (verschiebbar, Größe ziehbar; leer ohne Edit-Reiter).
// „Pop out“ öffnet sie in einem echten Browser-/Systemfenster, z. B. für einen zweiten Bildschirm.
import { app, changed, saveSettings, cmd, onChange } from './app.js';
let win = null, home = null, prevSetting = false, pop = null;
const strip = () => document.getElementById('previewStrip');
export const previewPanelOpen = () => !!(win && !win.hidden);
function build() {
  win = document.createElement('div'); win.id = 'pvWin'; win.className = 'kfWin pvWin'; win.hidden = true; document.body.appendChild(win);
  const P = app.settings.pvWinPos; if (P) { win.style.left = Math.max(0, Math.min(P.x, innerWidth - 160)) + 'px'; win.style.top = Math.max(0, Math.min(P.y, innerHeight - 80)) + 'px'; win.style.right = 'auto'; if (P.w) win.style.width = P.w + 'px'; if (P.h) win.style.height = P.h + 'px'; }
  win.innerHTML = '<div class="kfHead"><b>Preview</b><span class="spacer"></span><button class="kfX pvPop" title="Open in a separate window (for example on a second screen)">⧉</button><button class="kfX pvClose" title="Close">×</button></div><div class="pvBody"><div class="pvEmpty muted">Open an Edit tab to see the preview.</div></div><div class="tpGrip" title="Drag to resize"></div>';
  win.querySelector('.pvClose').onclick = () => toggle(false);
  win.querySelector('.pvPop').onclick = popOut;
  win.addEventListener('mousedown', (e) => { const h = e.target.closest('.kfHead'), g = e.target.closest('.tpGrip'); if ((!h && !g) || e.target.closest('button')) return; e.preventDefault();
    const r = win.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
    const mv = (ev) => { if (g) { win.style.width = Math.max(260, r.width + ev.clientX - x0) + 'px'; win.style.height = Math.max(120, r.height + ev.clientY - y0) + 'px'; changed('view'); return; } win.style.left = Math.max(0, Math.min(innerWidth - 80, r.left + ev.clientX - x0)) + 'px'; win.style.top = Math.max(0, Math.min(innerHeight - 40, r.top + ev.clientY - y0)) + 'px'; win.style.right = 'auto'; };
    const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); const b = win.getBoundingClientRect(); app.settings.pvWinPos = { x: b.left, y: b.top, w: b.width, h: b.height }; saveSettings(); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up); });
}
export function toggle(force) {
  if (!win) build(); const open = force != null ? force : win.hidden; const s = strip(); if (!s) return;
  if (open && win.hidden) { home = { parent: s.parentNode, next: s.nextSibling }; prevSetting = !!app.settings.preview; app.settings.preview = true; win.querySelector('.pvBody').appendChild(s); s.classList.add('inPvWin'); win.hidden = false; }
  else if (!open && !win.hidden) { if (pop && !pop.closed) pop.close(); pop = null; s.classList.remove('inPvWin'); s.style.height = app.settings.previewH ? app.settings.previewH + 'px' : ''; if (home) home.parent.insertBefore(s, home.next); app.settings.preview = prevSetting; win.hidden = true; }
  saveSettings(); changed('view');
}
/* eigenes Systemfenster: zeigt das Vorschaubild 1:1, Ziehen verschiebt den Text wie in der Vorschau */
function popOut() {
  try { pop = window.open('', 'ductusPreview', 'width=980,height=260'); } catch (e) { pop = null; }
  if (!pop) return; pop.document.title = 'Preview – Ductus';
  pop.document.body.style.cssText = 'margin:0;background:#fff;overflow:hidden'; pop.document.body.innerHTML = '<canvas id="c" style="display:block;width:100vw;height:100vh"></canvas>';
  const size = () => { const s = strip(); if (s) { s.style.height = pop.innerHeight + 'px'; s.style.width = pop.innerWidth + 'px'; } changed('view'); };
  pop.addEventListener('resize', size); pop.addEventListener('beforeunload', () => { const s = strip(); if (s) s.style.width = ''; pop = null; changed('view'); }); win.classList.add('pvOut'); size(); mirror();
}
function mirror() {
  if (!pop || pop.closed) { if (win) win.classList.remove('pvOut'); return; }
  const src = document.getElementById('previewCanvas'), dst = pop.document.getElementById('c'); if (src && dst && src.width) { dst.width = src.width; dst.height = src.height; dst.getContext('2d').drawImage(src, 0, 0); }
  requestAnimationFrame(mirror);
}
export function initPreviewPanel() {
  cmd('previewPanel', 'Window', 'Preview Panel', '', () => toggle(), { checked: previewPanelOpen });
  const upd = () => { if (!win || win.hidden) return; const s = strip(); const empty = win.querySelector('.pvEmpty'); const t = app.tabs && app.tabs[app.tab]; empty.hidden = !!(t && t.type === 'edit') || !!(s && !s.hidden); };
  onChange(() => { upd(); requestAnimationFrame(upd); }); /* L115: nach dem Öffnen ist die Vorschau erst einen Takt später sichtbar – nicht „Open an Edit tab…“ zeigen, wenn einer offen ist */
}
