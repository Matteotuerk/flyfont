// Ductus – Edit › Info for Selection in der Übersicht (Handbuch „Glyph Properties“: Selection-Info-Fenster).
// Zeigt die Eigenschaften der gewählten Glyphen; unterschiedliche Werte erscheinen grau als „Multiple Values“,
// eine Eingabe gilt für alle gewählten Glyphen. Sort Name erst nach Häkchen bearbeitbar.
import { app, editFont, toast, curTab, cmdById } from './app.js';
import { refresh as refreshFont } from './fontview.js';
import { isExported, setExported } from './model.js';
import { uniText, parseUniText, setUnicodes, groupNameError } from './unicodes.js';
import * as GW from '../engine/fontbuilder.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isFont = () => { const t = curTab(); return !!t && t.type === 'font'; };
const sel = () => (app.font ? [...(app.fontSel || [])].map((n) => app.font.glyph(n)).filter(Boolean) : []);
const EXTRA = ['productionName', 'script', 'category', 'subCategory', 'case', 'direction', 'sortName'];
const LABEL = { name: 'Name', unicode: 'Unicode', productionName: 'Production Name', script: 'Script', category: 'Category', subCategory: 'Subcategory', case: 'Case', direction: 'Writing Direction', sortName: 'Sort Name', leftGroup: 'Left Kerning Group', rightGroup: 'Right Kerning Group', tags: 'Tags' };
const info = (g) => { try { return GW.glyphInfo(g.name) || {}; } catch (e) { return {}; } };
const DEF = { productionName: (g, I) => I.production || g.name, script: (g, I) => I.script, category: (g, I) => I.category, subCategory: (g, I) => I.subCategory, case: (g, I) => I.case, direction: () => 'LTR', sortName: (g) => g.name };
const TAGS = (g) => { const t = g.extra && g.extra.tags; return (Array.isArray(t) ? t : t ? String(t).split(/[\s,]+/) : []).filter(Boolean).join(', '); };
function val(g, k) {
  if (k === 'name') return g.name; if (k === 'unicode') return uniText(g); if (k === 'leftGroup' || k === 'rightGroup') return g[k] || ''; if (k === 'tags') return TAGS(g);
  return (g.extra && g.extra[k]) || '';
}
function setExtra(g, k, v) { if (v) g.extra = { ...(g.extra || {}), [k]: v }; else if (g.extra) { delete g.extra[k]; if (!Object.keys(g.extra).length) delete g.extra; } }

function body() {
  const gs = sel(); if (!gs.length) return '<p class="dlgHint siEmpty">Select glyphs in the Font View to see their properties.</p>';
  const one = gs.length === 1;
  const field = (k, opts = {}) => { const vs = gs.map((g) => val(g, k)); const mixed = new Set(vs).size > 1; const I = info(gs[0]);
    const ph = mixed ? 'Multiple Values' : (DEF[k] ? (DEF[k](gs[0], I) || '–') : '–');
    return '<label class="siF' + (mixed ? ' mixed' : '') + '"><span>' + LABEL[k] + '</span>' + (opts.pre || '') + '<input data-si="' + k + '" value="' + esc(mixed ? '' : vs[0]) + '" placeholder="' + esc(ph) + '" spellcheck="false"' + (opts.dis ? ' disabled' : '') + (opts.list ? ' list="' + opts.list + '"' : '') + '></label>'; };
  const keepAll = gs.every((g) => g.extra && g.extra.sortNameKeep), keepSome = gs.some((g) => g.extra && g.extra.sortNameKeep);
  const exAll = gs.every(isExported), exSome = gs.some(isExported);
  return '<p class="siCount">' + (one ? '1 glyph' : gs.length + ' glyphs') + ' selected</p>' +
    field('name', { dis: !one }) + field('unicode', { dis: !one }) +
    field('productionName') + field('script', { list: 'siScripts' }) + field('category', { list: 'giCats' }) + field('subCategory', { list: 'giSubs' }) + field('case', { list: 'giCases' }) +
    '<label class="siF"><span>Writing Direction</span><select data-si="direction">' + (() => { const vs = new Set(gs.map((g) => val(g, 'direction'))); const cur = vs.size > 1 ? '*' : [...vs][0];
      return (cur === '*' ? '<option value="*" selected>Multiple Values</option>' : '') + [['', 'Default'], ['LTR', 'Left to Right'], ['RTL', 'Right to Left'], ['BIDI', 'Bidirectional']].map(([v, l]) => '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + l + '</option>').join(''); })() + '</select></label>' +
    field('sortName', { dis: !keepAll, pre: '<input type="checkbox" data-si-keep title="Edit the sort name"' + (keepAll ? ' checked' : '') + '>' }) +
    field('leftGroup') + field('rightGroup') + field('tags') +
    '<label class="chk siEx"><input type="checkbox" data-si-export' + (exAll ? ' checked' : '') + '> Exports</label>' +
    '<datalist id="siScripts">' + ['latin', 'greek', 'cyrillic', 'arabic', 'hebrew', 'devanagari', 'thai', 'han', 'hangul', 'kana', 'armenian', 'georgian'].map((x) => '<option value="' + x + '">').join('') + '</datalist>' +
    '<datalist id="giCats">' + ['Letter', 'Number', 'Punctuation', 'Symbol', 'Mark', 'Separator', 'Other'].map((x) => '<option value="' + x + '">').join('') + '</datalist><datalist id="giSubs">' + ['Uppercase', 'Lowercase', 'Smallcaps', 'Ligature', 'Nonspacing', 'Spacing', 'Modifier', 'Decimal Digit', 'Fraction', 'Currency', 'Math', 'Arrow', 'Space'].map((x) => '<option value="' + x + '">').join('') + '</datalist><datalist id="giCases">' + ['upper', 'lower', 'smallCaps', 'minor', 'none'].map((x) => '<option value="' + x + '">').join('') + '</datalist>' +
    (exSome && !exAll ? '<i data-si-exmixed></i>' : '') + (keepSome && !keepAll ? '<i data-si-keepmixed></i>' : '');
}
export function renderSelInfo() {
  const w = document.getElementById('selInfoWin'); if (!w || w.hidden) return; const b = w.querySelector('.siBody');
  if (b.contains(document.activeElement) && document.activeElement.matches('input:not([type=checkbox]),select')) return; // nicht unter dem Cursor neu bauen
  b.innerHTML = body();
  if (b.querySelector('[data-si-exmixed]')) b.querySelector('[data-si-export]').indeterminate = true;
  if (b.querySelector('[data-si-keepmixed]')) b.querySelector('[data-si-keep]').indeterminate = true;
}
function apply(k, v) {
  const gs = sel(); if (!gs.length) return;
  if (k === 'name') { const g = gs[0]; if (v && v !== g.name) { if (app.font.glyph(v)) { toast('“' + v + '” already exists.', 'err'); return; } window.__ff.renameGlyph(g.name, v); app.fontSel = new Set([v]); refreshFont(); } return; }
  if (k === 'unicode') { const g = gs[0]; const r = parseUniText(v, app.font, g); if (r.err) { toast(r.err, 'err'); return; } editFont('Unicode', () => setUnicodes(g, r.list)); refreshFont(); return; }
  if ((k === 'leftGroup' || k === 'rightGroup') && groupNameError(v)) { toast(groupNameError(v), 'err'); return; }
  if (k === 'productionName' && v && !/^[A-Za-z0-9_.\-]+$/.test(v)) { toast('Production names may only use A–Z, a–z, 0–9, _ . and -.', 'err'); return; }
  if (k === 'direction' && v === '*') return;
  editFont(LABEL[k], () => { for (const g of gs) {
    if (k === 'leftGroup' || k === 'rightGroup') { if (v) g[k] = v; else delete g[k]; }
    else if (k === 'tags') setExtra(g, 'tags', v ? v.split(/[\s,]+/).filter(Boolean) : null);
    else setExtra(g, k, v);
  } });
  refreshFont();
}
export function openSelInfo() {
  let w = document.getElementById('selInfoWin');
  if (!w) {
    w = document.createElement('div'); w.id = 'selInfoWin'; w.className = 'projWin selInfoWin'; w.tabIndex = -1; document.body.appendChild(w);
    w.innerHTML = '<div class="pjHead siHead"><b>Selection Info</b><button class="pbtn" type="button" data-si-close title="Close (Esc)">✕</button></div><div class="siBody"></div>';
    w.addEventListener('mousedown', (e) => { if (e.target.closest('.siHead') && !e.target.closest('button')) { const r = w.getBoundingClientRect(); const dx = e.clientX - r.left, dy = e.clientY - r.top;
      const mv = (ev) => { w.style.left = Math.max(0, ev.clientX - dx) + 'px'; w.style.top = Math.max(0, ev.clientY - dy) + 'px'; w.style.transform = 'none'; }; const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); }; addEventListener('mousemove', mv); addEventListener('mouseup', up); e.preventDefault(); } });
    w.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { if (e.target.matches('input,select')) { e.target.blur(); renderSelInfo(); } else w.hidden = true; } if (e.key === 'Enter' && e.target.matches('input')) e.target.blur(); });
    w.addEventListener('click', (e) => { if (e.target.closest('[data-si-close]')) w.hidden = true; });
    w.addEventListener('change', (e) => { const t = e.target;
      if (t.dataset.siExport != null) { const gs = sel(); editFont('Export', () => { for (const g of gs) setExported(g, t.checked); }); refreshFont(); renderSelInfo(); return; }
      if (t.dataset.siKeep != null) { const gs = sel(); editFont('Sort Name', () => { for (const g of gs) { if (t.checked) setExtra(g, 'sortNameKeep', '1'); else { setExtra(g, 'sortNameKeep', null); setExtra(g, 'sortName', null); } } }); renderSelInfo(); if (t.checked) { const i = w.querySelector('[data-si="sortName"]'); if (i) i.focus(); } return; }
      const k = t.dataset.si; if (!k) return; const v = t.value.trim(); t.blur(); apply(k, v); renderSelInfo(); });
    w.addEventListener('focusout', () => setTimeout(renderSelInfo));
    app.listeners.add(() => renderSelInfo());
  }
  w.hidden = false; renderSelInfo(); w.focus({ preventScroll: true });
}
export function initSelInfo() {
  const c = cmdById.get('infoSel'); if (!c) return; const run0 = c.run, en0 = c.enabled;
  c.run = () => (isFont() ? openSelInfo() : run0()); c.enabled = () => (isFont() ? !!app.font : en0 ? en0() : true);
  window.__ffSelInfo = { openSelInfo, renderSelInfo };
  // Auswahl in der Übersicht ändert sich → Fenster folgt
  let last = ''; setInterval(() => { const w = document.getElementById('selInfoWin'); if (!w || w.hidden) return; const k = [...(app.fontSel || [])].join('\u0001'); if (k !== last) { last = k; renderSelInfo(); } }, 250);
}
