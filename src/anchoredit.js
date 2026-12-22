// Anker wie im Glyphs-4-Handbuch: „Add Anchor“ im Kontextmenü legt „new anchor“ an der Klickstelle an, Name gleich zum Umbenennen markiert;
// Umbenennen per Doppelklick, Return oder Namensfeld (Info-Feld), direkt auf der Fläche statt im Dialog
import { app, editLayer, cmdById, curTab, toast, activeLayer, changed, hooks } from './app.js';
import { screenOf, ctxPoint } from './editview.js';
let fromCtx = false;
let ed = null;
export function renameAnchorInline(k) {
  const L = activeLayer(); const a = L && L.anchors[k]; if (!a) return;
  closeEd(true);
  const s = screenOf([a.x, a.y]); const inp = document.createElement('input'); inp.className = 'anchorEd'; inp.value = a.name; inp.spellcheck = false;
  inp.style.left = Math.round(s[0] + 8) + 'px'; inp.style.top = Math.round(s[1] - 11) + 'px'; document.body.appendChild(inp); inp.focus(); inp.select();
  ed = { inp, k, name: a.name };
  inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); closeEd(true); } else if (e.key === 'Escape') { e.preventDefault(); closeEd(false); } });
  inp.addEventListener('blur', () => closeEd(true));
}
function closeEd(commit) {
  if (!ed) return; const { inp, k, name } = ed; ed = null; const nm = inp.value.trim(); inp.remove();
  if (!commit || !nm || nm === name) return; const L = activeLayer(); if (!L || !L.anchors[k]) return;
  if (L.anchors.some((x, i) => i !== k && x.name === nm)) { toast('There is already an anchor “' + nm + '”.', 'warn'); return; }
  editLayer('Rename Anchor', (L2) => { L2.anchors[k].name = nm; });
}
export const anchorEditing = () => !!ed;
export function initAnchorEdit() {
  const pop = document.querySelector('#ctxMenu'); if (pop) pop.addEventListener('click', () => { fromCtx = true; setTimeout(() => { fromCtx = false; }, 60); }, true);
  const c = cmdById.get('addAnchor');
  if (c) c.label = 'Add Anchor'; /* kein Dialog mehr: Name direkt auf der Fläche */
  if (c) c.run = () => {
    const L = activeLayer(); if (!L) return; const name = curTab().text ? curTab().text[curTab().active] : null;
    let p = fromCtx && ctxPoint(); fromCtx = false;
    if (!p) { const b = app.font.bounds(name, app.master); const xh = +app.font.project.xHeight || 500; p = [b ? Math.round((b.xMin + b.xMax) / 2) : Math.round(L.width / 2), b ? Math.round(Math.max(b.yMax, xh)) : xh]; }
    let nm = 'new anchor', i = 1; while (L.anchors.some((a) => a.name === nm)) nm = 'new anchor ' + ++i;
    editLayer('Add Anchor', (L2) => { L2.anchors.push({ name: nm, x: Math.round(p[0]), y: Math.round(p[1]) }); });
    const k = activeLayer().anchors.length - 1; app.sel.clear(); app.sel.add('a:' + k); changed('sel');
    requestAnimationFrame(() => renameAnchorInline(k));
  };
  /* Bedien-Abgleich K176: Klick auf die Zeichenfläche nimmt den Fokus aus Eingabefeldern (Info-Feld, Zoom …),
     sonst landen Return/Tasten dort statt bei Anker und Werkzeug */
  window.addEventListener('mousedown', (e) => { if (!e.target || e.target.id !== 'editCanvas') return; const a = document.activeElement; if (a && a !== document.body && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable) && !a.classList.contains('anchorEd')) a.blur(); }, true);
  /* Return mit genau einem gewählten Anker = umbenennen */
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.ctrlKey || e.altKey || e.shiftKey || ed) return; const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (curTab().type !== 'edit' || app.tool !== 'select' || app.sel.size !== 1) return; const s = [...app.sel][0]; if (!s.startsWith('a:')) return;
    e.preventDefault(); e.stopImmediatePropagation(); renameAnchorInline(+s.split(':')[1]);
  }, true);
}

/* Glyphs: Kontext-Anker „*name“ – Feld „Anchor Context“ unten in der Palette (sichtbar mit View › Show Info).
   Feature-Code, * = diese Glyphe, & = das Zeichen (optional), lookupflag …; davor erlaubt. .glyphs: userData GPOS_Context */
const escA = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function selAnchorIdx() { const ks = [...app.sel]; if (ks.length !== 1 || ks[0][0] !== 'a') return -1; return +ks[0].split(':')[1]; }
function contextPalette(pal) {
  const t = curTab(); if (!t || t.type !== 'edit' || !app.settings.infoBox) return ''; const L = activeLayer(); const k = selAnchorIdx(); const a = L && k >= 0 ? L.anchors[k] : null;
  if (!a || !String(a.name).startsWith('*')) return '';
  return pal('anchorctx', 'Anchor Context', '<textarea class="ancCtx" data-ancctx="' + k + '" rows="3" spellcheck="false" placeholder="e.g. reh-ar *" title="Feature code for the context: * = this glyph, & = the mark (optional); lookupflag … ; may come first">' + escA(a.context || '') + '</textarea>');
}
export function initAnchorContext() {
  hooks.palettes.push(contextPalette);
  const sb = document.getElementById('sidebar'); if (!sb) return;
  sb.addEventListener('change', (e) => { const ta = e.target.closest && e.target.closest('[data-ancctx]'); if (!ta) return; const k = +ta.dataset.ancctx; const v = ta.value.trim();
    editLayer('Anchor Context', (L) => { const a = L.anchors[k]; if (!a) return; if (v) a.context = v; else delete a.context; }); });
  sb.addEventListener('keydown', (e) => { if (e.target.closest && e.target.closest('[data-ancctx]')) e.stopPropagation(); });
}
/* Rechtsklick auf gewählte Anker: nur Anker-Befehle (keine Pfad-Befehle wie Reverse Contours) */
hooks.ctx.push((d, ids) => {
  if (d.where === 'font' || d.items || !app.sel.size || ![...app.sel].every((k) => k[0] === 'a')) return ids; const k = [...app.sel][0].split(':')[1];
  const keep = ['cut', 'copy', 'paste', 'duplicate', 'delete'];
  const base = ids.filter((x) => typeof x === 'string' && keep.includes(x));
  return base.concat(['-', ...(app.sel.size === 1 ? [{ label: 'Rename Anchor', run: () => renameAnchorInline(+k) }] : []), 'addAnchor', '-', 'flipH', 'flipV'].filter((x) => typeof x !== 'string' || x === '-' || cmdById.has(x)));
});
