// Ductus – gewählte globale Hilfslinie wie im Handbuch (Guides, 725–760): Pfeiltasten verschieben (Umschalt 10, Strg 100),
// Rechtsklick mit Lock / Delete / Show Measurements / Make Local, und im Info-Feld ein Feld „Glyphs“ für den Geltungsbereich
// (Regel wie Smart Filters, z. B. case == "lower"); Edit › Info for Selection (Strg+Alt+I) springt bei gewählter Linie dorthin.
import { app, changed, editFont, cmd, hooks, toast } from './app.js';
import { sel } from './editextras.js';
import { predicateError } from '../engine/predicate.js';
const isEdit = () => { const t = app.tabs && app.tabs[app.tab]; return !!(t && t.type === 'edit'); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cur = () => (sel.kind === 'mg' && app.font ? (((app.font.project.masterGuides || {})[app.master]) || [])[sel.k] : null);
const on = () => isEdit() && !!cur();
export function initGlobalGuide() {
  cmd('mgLock', '', 'Lock Guide', '', () => { const k = sel.k; editFont('Lock Guide', () => { const g = app.font.project.masterGuides[app.master][k]; if (g) g.locked = true; }); sel.kind = null; sel.k = null; changed('sel'); }, { enabled: on });
  cmd('mgDelete', '', 'Delete Guide', '', () => { const k = sel.k; sel.kind = null; sel.k = null; editFont('Delete Global Guide', () => app.font.project.masterGuides[app.master].splice(k, 1)); changed('sel'); }, { enabled: on });
  cmd('mgMeasure', '', 'Show Measurements', '', () => { const k = sel.k; editFont('Guide Measurements', () => { const g = app.font.project.masterGuides[app.master][k]; if (g) g.measure = !g.measure; }); changed('view'); }, { enabled: on, checked: () => !!(cur() && cur().measure) });
  hooks.ctx.push((d, ids) => (d.where !== 'font' && on() ? ['mgLock', 'mgMeasure', '-', ...ids, '-', 'mgDelete'] : ids));
  /* Pfeiltasten: vor dem allgemeinen Verschieben (Fangphase) */
  window.addEventListener('keydown', (e) => {
    if (!on() || !/^Arrow/.test(e.key) || e.altKey) return; const ae = document.activeElement; if (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) return;
    e.preventDefault(); e.stopImmediatePropagation(); const st = (e.ctrlKey || e.metaKey) ? 100 : e.shiftKey ? 10 : 1; const k = sel.k;
    const dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0, dy = e.key === 'ArrowUp' ? st : e.key === 'ArrowDown' ? -st : 0;
    editFont('Move Global Guide', () => { const g = app.font.project.masterGuides[app.master][k]; if (g) { g.x = (+g.x || 0) + dx; g.y = (+g.y || 0) + dy; } }); changed('sel');
  }, true);
  /* Info-Feld: Geltungsbereich */
  const prevI = hooks.infoSel, prevC = hooks.infoSelChange;
  hooks.infoSel = () => { const pre = prevI ? prevI() : ''; const g = cur(); if (!g) return pre;
    return pre + '<div class="ib-row"><label class="ib-f wide" title="Show this guide only in these glyphs: a rule like in Smart Filters, e.g. case == &quot;lower&quot; or name BEGINSWITH &quot;a&quot;. Empty = all glyphs."><span>Glyphs</span><input id="ib_ggfilter" value="' + esc(g.filter || '') + '" placeholder="all glyphs" spellcheck="false"></label></div>'; };
  hooks.infoSelChange = (id, v) => { if (id !== 'ib_ggfilter') return prevC ? prevC(id, v) : false; const g = cur(); if (!g) return false; const k = sel.k; const f = String(v || '').trim();
    if (f && predicateError(f)) { toast('Glyph rule not understood: ' + predicateError(f), 'warn', 4000); changed('sel'); return true; }
    editFont('Guide Scope', () => { const g2 = app.font.project.masterGuides[app.master][k]; if (!g2) return; if (f) g2.filter = f; else delete g2.filter; }); changed('sel'); return true; };
}
export const ggSelected = on;
