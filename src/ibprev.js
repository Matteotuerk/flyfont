// Ductus – kleines Info-Feld für die vorige Glyphe im Text-Werkzeug (Handbuch „Kerning › Info Box“):
// Name der vorigen Glyphe, ihr Schloss (Ausnahme statt Gruppe) und ihre rechte Kerning-Gruppe.
import { app, editFont, toast } from './app.js';
import { evHooks } from './editview.js';
import { lockInfo, toggleLock } from './editextras.js';
import { groupNameError } from './unicodes.js';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LOCK = (on) => '<svg viewBox="0 0 12 12" width="11" height="11"><rect x="2" y="5.2" width="8" height="5.6" rx="1" fill="' + (on ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.1"/><path d="M4 5.2V3.8a2 2 0 0 1 4 0' + (on ? 'V5.2' : 'V3.2') + '" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>';
let box = null, cur = '';
function ensure() {
  if (box) return box; const host = document.getElementById('infoBox'); if (!host || !host.parentElement) return null;
  box = document.createElement('div'); box.id = 'ibPrev'; box.className = 'ibPrev'; box.hidden = true; host.parentElement.appendChild(box);
  box.addEventListener('click', (e) => { if (e.target.closest('[data-pvlock]')) { e.stopPropagation(); toggleLock('lo'); cur = ''; } });
  box.addEventListener('change', (e) => { const t = e.target; if (t.id !== 'ibp_rg') return; const v = t.value.trim(); const n = box.dataset.name; const er = groupNameError(v); if (er) { toast(er, 'err'); cur = ''; return; }
    editFont('Kerning Group', (f) => { const g = f.glyph(n); if (g) g.rightGroup = v; }); cur = ''; });
  box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });
  box.addEventListener('mousedown', (e) => e.stopPropagation());
  return box;
}
export function initPrevInfo() {
  evHooks.top.push((ctx, S) => {
    const b = ensure(); if (!b) return; const { t, v, items, act, preview } = S || {};
    const on = !preview && act && app.tool === 'text' && app.settings.infoBox && t && !t.vertical && items; const i0 = on ? items.indexOf(act) : -1; const prev = i0 > 0 ? items[i0 - 1] : null;
    if (!prev || prev.nl || prev.missing || !app.font.glyph(prev.name)) { b.hidden = true; cur = ''; return; }
    const g = app.font.glyph(prev.name); const li = lockInfo('lo'); const sig = prev.name + '|' + (g.rightGroup || '') + '|' + (li ? li.locked + ':' + li.possible : '-');
    if (sig !== cur && document.activeElement && document.activeElement.id !== 'ibp_rg') { cur = sig; b.dataset.name = prev.name;
      b.innerHTML = '<span class="ibpName" title="Preceding glyph">' + esc(prev.name) + '</span>' +
        '<button class="ib-lock ibpLock' + (li && li.locked ? ' on' : '') + (li && !li.possible ? ' na' : '') + '" data-pvlock ' + (li ? '' : 'disabled ') + 'title="' + (!li ? '' : !li.possible ? 'No right kerning group: the kerning is always just for this glyph' : li.locked ? 'Exception: the pair keeps its own kerning (click to use the group kerning again)' : 'Make an exception for this glyph instead of its right kerning group') + '">' + LOCK(li && li.locked) + '</button>' +
        '<label class="ibpGrp"><span>Group</span><input id="ibp_rg" value="' + esc(g.rightGroup || '') + '" placeholder="–" spellcheck="false" title="Right kerning group of the preceding glyph"></label>'; }
    b.hidden = false; const p = app.font.project; const PL = app.font.layer(prev.name, app.master); const w = PL ? PL.width : prev.w || 0;
    const cx = v.ox + (prev.x + w / 2) * v.s, y = v.oy - (prev.y + p.descender) * v.s + 12; const bw = b.offsetWidth || 150; const ib = document.getElementById('infoBox'); const ir = ib && !ib.hidden ? ib.getBoundingClientRect() : null; const pr = b.parentElement.getBoundingClientRect();
    let left = cx - bw / 2; if (ir) left = Math.min(left, ir.left - pr.left - bw - 8); b.style.left = Math.round(Math.max(6, left)) + 'px'; b.style.top = Math.round(ir ? ir.top - pr.top : y) + 'px';
  });
}
