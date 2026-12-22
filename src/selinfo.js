// Glyphs 4: Edit › Info for Selection (Strg+Alt+I). In der Übersicht ein eigenes Fenster „Selection Info“ mit allen Eigenschaften
// der gewählten Glyphen (verschiedene Werte = „Multiple Values“, eine Eingabe gilt für alle). In der Edit-Ansicht wie bisher das Info-Feld.
import { app, curTab, cmdById, onChange, saveSettings, runCmd, activeGlyphName } from './app.js';
import { sel as exSel, editGlobalGuide } from './editextras.js';
import { smartAxesOf } from './smart.js';
import { renderInfo, infoTargets } from './fontview.js';
let win = null, body = null;
const isFontTab = () => { const t = curTab(); return !!(t && t.type !== 'edit'); };
function build() {
  win = document.createElement('div'); win.id = 'selInfoWin'; win.className = 'kfWin siWin'; win.hidden = true; document.body.appendChild(win);
  const P = app.settings.siPos; if (P) { win.style.left = Math.max(0, Math.min(P.x, innerWidth - 160)) + 'px'; win.style.top = Math.max(0, Math.min(P.y, innerHeight - 80)) + 'px'; win.style.right = 'auto'; }
  win.innerHTML = '<div class="kfHead"><b>Selection Info</b><span class="spacer"></span><button class="kfX" title="Close">×</button></div><div class="siBody fontInfoBox"></div>';
  body = win.querySelector('.siBody'); infoTargets.add(body);
  win.querySelector('.kfX').onclick = () => { win.hidden = true; };
  win.addEventListener('mousedown', (e) => { const h = e.target.closest('.kfHead'); if (!h || e.target.closest('button')) return; e.preventDefault(); const r = win.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
    const mv = (ev) => { win.style.left = Math.max(0, Math.min(innerWidth - 80, r.left + ev.clientX - x0)) + 'px'; win.style.top = Math.max(0, Math.min(innerHeight - 40, r.top + ev.clientY - y0)) + 'px'; win.style.right = 'auto'; };
    const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); const b = win.getBoundingClientRect(); app.settings.siPos = { x: b.left, y: b.top }; saveSettings(); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up); });
  win.addEventListener('keydown', (e) => { if (e.key === 'Escape' && e.target === win) win.hidden = true; });
}
export function openSelectionInfo() { if (!win) build(); win.hidden = false; delete win.dataset.edit; /* in Edit geöffnet: Aufrufer setzt dataset.edit */ renderInfo(true, body); const f = body.querySelector('input'); if (f) f.focus(); }
export function initSelectionInfo() {
  const c = cmdById.get('infoSel'); if (!c) return; const run0 = c.run, en0 = c.enabled;
  c.run = (...a) => { if (isFontTab()) return openSelectionInfo();
    /* Edit-Ansicht wie Glyphs: gewählte globale Hilfslinie → ihr Bereich; Smart-Komponente → ihre Regler; Teil-Glyphe ohne Auswahl → Smart Glyph Settings */
    if (exSel.kind === 'mg' && exSel.k != null) return editGlobalGuide(exSel.k);
    const sc = cmdById.get('smartSettings'); if (sc && sc.enabled && sc.enabled()) return runCmd('smartSettings');
    const g = activeGlyphName() && app.font.glyph(activeGlyphName()); if (g && !app.sel.size && (smartAxesOf(g).length || /^_(part|smart)\./.test(g.name))) return runCmd('smartGlyphSettings');
    /* HS3-264 Handbuch (Unicode, Production/Sort Name „über Edit › Info for Selection“): ohne Punktauswahl öffnet sich auch in der Edit-Ansicht das Fenster Selection Info für die aktive Glyphe */
    if (!app.sel.size && activeGlyphName()) { app.fontSel = new Set([activeGlyphName()]); openSelectionInfo(); win.dataset.edit = '1'; return; }
    return run0(...a); };
  c.enabled = () => isFontTab() ? !!(app.font && app.font.glyphs.length) : (en0 ? en0() : true);
  onChange(() => { if (!win || win.hidden) return; if (!isFontTab()) { const n = activeGlyphName(); if (!n || !win.dataset.edit) { win.hidden = true; return; } if (app.fontSel.size !== 1 || !app.fontSel.has(n)) app.fontSel = new Set([n]); } renderInfo(false, body); }); /* HS3-264: in Edit bleibt das Fenster offen und folgt der aktiven Glyphe */
}
