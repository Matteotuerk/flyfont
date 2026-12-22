// Ductus – Schriftübersicht: Listenansicht (Tabelle, sortierbar, bearbeitbar, Reihenfolge ziehen), eigene Seitenleisten-Filter, Glyphen sortieren
import { isHangulKey } from './hangulgroups.js';
import { uniText, parseUniText, setUnicodes, groupNameError } from './unicodes.js';
import { app, editFont, toast, saveSettings, changed, curTab } from './app.js';
import { dialog } from './main.js';
import { CATS, COLORS, catOf, customMatchers, afterRefresh, refresh as refreshFont, visibleNames, isIncompat, customItems, setItems, showMissing, renderInfo, catExpected } from './fontview.js';
import { applyMetricValue, applyMetricInput, shownKey } from './editview.js';
import * as GW from '../engine/fontbuilder.js';
import { isAutoAligned } from './compview.js';
import { glyphProps } from './extrametrics.js';
import { predicateMatches, predicateError } from '../engine/predicate.js';
import { isExported, setExported } from './model.js';
import { staleSides } from './metrics.js';
// Glyph names sort like a plain ASCII list (A–Z before a–z), numbers by value (ss2 before ss10)
export function nameCmp(a, b) {
  const ra = a.match(/\d+|\D+/g) || [], rb = b.match(/\d+|\D+/g) || [];
  for (let i = 0; i < Math.min(ra.length, rb.length); i++) {
    const x = ra[i], y = rb[i];
    if (/^\d/.test(x) && /^\d/.test(y)) { if (+x !== +y) return +x - +y; continue; }
    if (x !== y) return x < y ? -1 : 1;
  }
  return ra.length - rb.length;
}

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r1 = (v) => (v == null ? '' : Math.round(v * 10) / 10);

// ================= Listenansicht =================
const ALL_COLS = [
  { k: 'order', l: '#', w: 46, get: (g, i) => i + 1, num: 1 },
  { k: 'color', l: '', w: 22 },
  { k: 'char', l: 'Char', w: 44, get: (g) => (g.unicode != null ? String.fromCodePoint(g.unicode) : '') },
  { k: 'name', l: 'Name', w: 170, get: (g) => g.name, edit: 1 },
  { k: 'unicode', l: 'Unicode', w: 72, get: (g) => uniText(g), edit: 1 },
  { k: 'cat', l: 'Category', w: 96, get: (g) => (g.extra && g.extra.category) || catOf(g).split('/')[0], edit: 1 },
  { k: 'script', l: 'Script', w: 76, get: (g) => (g.extra && g.extra.script) || GWI(g.name).script || '', edit: 1 },
  { k: 'subcat', l: 'Subcategory', w: 100, get: (g) => (g.extra && g.extra.subCategory) || GWI(g.name).subCategory || '', edit: 1 },
  { k: 'case', l: 'Case', w: 64, get: (g) => ((g.extra && g.extra.case) || GWI(g.name).case || '').replace(/^noCase$/, ''), edit: 1 }, /* Handbuch: eigene Glyph-Eigenschaften zeigen und hier ändern */
  { k: 'lsb', l: 'LSB', w: 78, get: (g) => { const v = r1(app.font.lsb(g.name, app.master)); const key = shownKey(app.font, g.name, app.master, 'lsb'); return key ? key + ' (' + v + ')' : v; }, sortv: (g) => app.font.lsb(g.name, app.master), num: 1, edit: 1 },
  { k: 'rsb', l: 'RSB', w: 78, get: (g) => { const v = r1(app.font.rsb(g.name, app.master)); const key = shownKey(app.font, g.name, app.master, 'rsb'); return key ? key + ' (' + v + ')' : v; }, sortv: (g) => app.font.rsb(g.name, app.master), num: 1, edit: 1 },
  { k: 'width', l: 'Width', w: 64, get: (g) => r1((g.layers[app.master] || {}).width), num: 1, edit: 1 },
  { k: 'leftGroup', l: 'Left Group', w: 100, get: (g) => g.leftGroup || '', edit: 1 },
  { k: 'rightGroup', l: 'Right Group', w: 100, get: (g) => g.rightGroup || '', edit: 1 },
  { k: 'keys', l: 'Metrics Keys', w: 110, get: (g) => ['lsb', 'width', 'rsb'].map((x) => (g.keys || {})[x] || '').filter(Boolean).join(' ') },
  { k: 'export', l: 'Export', w: 54, get: (g) => isExported(g) },
  { k: 'note', l: 'Note', w: 160, get: (g) => (g.extra && g.extra.note) || '', edit: 1 },
  { k: 'prod', l: 'Production Name', w: 130, get: (g) => (g.extra && g.extra.productionName) || GWI(g.name).production || g.name, edit: 1 },
  { k: 'sortName', l: 'Sort Name', w: 110, get: (g) => (g.extra && g.extra.sortName) || '', edit: 1 },
  { k: 'dir', l: 'Direction', w: 72, get: (g) => (g.extra && g.extra.direction) || (/^(arabic|hebrew|syriac|thaana|nko|adlam)$/.test(GWI(g.name).script || '') ? 'RTL' : 'LTR'), edit: 1 },
  { k: 'tags', l: 'Tags', w: 120, get: (g) => tagsOf(g).join(', '), edit: 1 },
  { k: 'comps', l: 'Components', w: 140, get: (g) => (((g.layers[app.master] || {}).components) || []).map((c) => c.ref).join(', '), edit: 1 },
  { k: 'lastChange', l: 'Last Changed', w: 140, get: (g) => (g.extra && g.extra.lastChange) || '' },
];
// visible columns like the list in Glyphs (ID, Export, Name, Unicode, Script, Category, Subcategory, Case, Width, LSB, RSB …); right-click the header to change
const DEF_COLS = ['order', 'export', 'color', 'char', 'name', 'unicode', 'script', 'cat', 'subcat', 'case', 'width', 'lsb', 'rsb', 'leftGroup', 'rightGroup'];
const GWI = (n) => GW.glyphInfo(n) || {};
let COLS = ALL_COLS;
function colsNow() { const on = app.settings.listCols || DEF_COLS; COLS = on.map((k) => ALL_COLS.find((c) => c.k === k)).filter(Boolean); if (!COLS.length) COLS = ALL_COLS; return COLS; }
const RH = 26; let rows = [], sortK = 'order', sortDir = 1, anchorRow = null, dragFrom = null;
const isList = () => app.settings.fontListView === true;
function ensureDom() {
  if ($('#fontList')) return;
  const main = $('.fontMain'); const el = document.createElement('div'); el.id = 'fontList'; el.hidden = true; el.tabIndex = 0;
  el.innerHTML = '<div class="flHead"></div><div class="flBody"><div class="flSpacer"></div><div class="flRows"></div></div>'; main.insertBefore(el, main.querySelector('.bottombar'));
  const seg = document.createElement('div'); seg.className = 'seg flSeg'; seg.innerHTML = '<button data-fl="grid" title="Grid view"><svg viewBox="0 0 16 16" width="13" height="13"><path d="M2 2h5v5H2zM9 2h5v5H9zM2 9h5v5H2zM9 9h5v5H9z" fill="currentColor"/></svg></button><button data-fl="list" title="List view: sidebearings, groups, keys – sortable"><svg viewBox="0 0 16 16" width="13" height="13"><path d="M2 3h12M2 8h12M2 13h12" stroke="currentColor" stroke-width="1.8"/></svg></button>';
  const cs = $('#cellSize'); cs.parentNode.insertBefore(seg, cs);
  seg.onclick = (e) => { const b = e.target.closest('[data-fl]'); if (!b) return; app.settings.fontListView = b.dataset.fl === 'list'; saveSettings(); show(); };
  const body = el.querySelector('.flBody'); body.addEventListener('scroll', () => { el.querySelector('.flHead').scrollLeft = body.scrollLeft; paint(); });
  /* N5: Spaltenrand ziehen ändert die Breite */
  el.querySelector('.flHead').addEventListener('pointerdown', (e) => { const z = e.target.closest('[data-rz]'); if (!z) return; e.preventDefault(); e.stopPropagation(); const k = z.dataset.rz; const sp = z.parentNode; const w0 = sp.getBoundingClientRect().width, x0 = e.clientX;
    const mv = (ev) => { const W = (app.settings.flColW = { ...(app.settings.flColW || {}) }); W[k] = Math.max(24, Math.round(w0 + ev.clientX - x0)); build(); };
    const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); saveSettings(); }; document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); }, true);
  el.querySelector('.flHead').addEventListener('click', (e) => { if (e.target.closest('[data-rz]')) e.stopImmediatePropagation(); }, true);
  new ResizeObserver(() => paint()).observe(body);
  el.querySelector('.flHead').oncontextmenu = (e) => { e.preventDefault(); colMenu(e.clientX, e.clientY); };
  /* Spalten per Ziehen der Kopfzeile umordnen */
  { const hd = el.querySelector('.flHead'); let from = null;
    hd.addEventListener('dragstart', (e) => { const h = e.target.closest('[data-sort]'); if (!h) return; from = h.dataset.sort; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', from); });
    hd.addEventListener('dragover', (e) => { if (from) { e.preventDefault(); } });
    hd.addEventListener('drop', (e) => { const h = e.target.closest('[data-sort]'); if (!from || !h) return; e.preventDefault(); moveColumn(from, h.dataset.sort, e.clientX > h.getBoundingClientRect().left + h.offsetWidth / 2); from = null; });
    hd.addEventListener('dragend', () => { from = null; }); }
  el.querySelector('.flHead').onclick = (e) => { const h = e.target.closest('[data-sort]'); if (!h) return; const k = h.dataset.sort; if (sortK === k) sortDir = -sortDir; else { sortK = k; sortDir = 1; } build(); };
  const rowsEl = el.querySelector('.flRows');
  rowsEl.addEventListener('mousedown', onDown); /* Doppelklick öffnet in onDown (e.detail 2) */
  rowsEl.addEventListener('change', onEdit); rowsEl.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); if (e.key === 'Escape') { e.target.blur(); paint(true); } });
  rowsEl.addEventListener('contextmenu', (e) => { const r = e.target.closest('[data-row]'); if (!r) return; e.preventDefault(); if (!app.fontSel.has(r.dataset.row)) { app.fontSel = new Set([r.dataset.row]); paint(true); } window.dispatchEvent(new CustomEvent('ff-context', { detail: { x: e.clientX, y: e.clientY, where: 'font', alt: e.altKey, glyph: r.dataset.row } })); });
  rowsEl.addEventListener('dragstart', (e) => { const r = e.target.closest('[data-row]'); if (!r || sortK !== 'order') { e.preventDefault(); return; } dragFrom = r.dataset.row; if (!app.fontSel.has(dragFrom)) app.fontSel = new Set([dragFrom]); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragFrom); });
  rowsEl.addEventListener('dragover', (e) => { if (!dragFrom) return; e.preventDefault(); const r = e.target.closest('[data-row]'); rowsEl.querySelectorAll('.dropB').forEach((x) => x.classList.remove('dropB')); if (r) r.classList.add('dropB'); });
  rowsEl.addEventListener('drop', (e) => { if (!dragFrom) return; e.preventDefault(); const r = e.target.closest('[data-row]'); const to = r ? r.dataset.row : null; dragFrom = null; if (to) moveGlyphs([...app.fontSel], to); });
  rowsEl.addEventListener('dragend', () => { dragFrom = null; rowsEl.querySelectorAll('.dropB').forEach((x) => x.classList.remove('dropB')); });
}
function show() {
  ensureDom(); const on = isList() && curTab().type === 'font';
  $('#fontList').hidden = !on; $('#fontGrid').hidden = on; $('#cellSize').hidden = on;
  document.querySelectorAll('[data-fl]').forEach((b) => b.classList.toggle('on', (b.dataset.fl === 'list') === isList()));
  if (on) build(); else if (!isList()) refreshFont();
}
function build() {
  if (!isList()) return; const order = new Map(app.font.glyphs.map((g, i) => [g.name, i]));
  rows = visibleNames().map((n) => app.font.glyph(n)).filter(Boolean);
  colsNow(); const col = COLS.find((c) => c.k === sortK) || COLS[0];
  const val = (g) => (col.k === 'order' ? order.get(g.name) : col.k === 'color' ? ((g.extra && g.extra.color) ? COLORS.findIndex((c) => c[0] === g.extra.color) : 99) : col.sortv ? col.sortv(g) : col.get(g, order.get(g.name)));
  rows.sort((a, b) => { const x = val(a), y = val(b); const nx = x === '' || x == null, ny = y === '' || y == null; if (nx !== ny) return nx ? 1 : -1; return (typeof x === 'number' && typeof y === 'number' ? x - y : nameCmp(String(x), String(y))) * sortDir; });
  const cw = (c) => +((app.settings.flColW || {})[c.k]) || c.w; /* N5: eigene Spaltenbreite */
  const tpl = COLS.map((c) => cw(c) + 'px').join(' ');
  $('#fontList').style.setProperty('--flCols', tpl); $('#fontList').style.setProperty('--flW', COLS.reduce((t, c) => t + cw(c), 0) + 'px'); /* N1: Tabelle so breit wie ihre Spalten, waagrecht rollbar */
  $('#fontList .flHead').innerHTML = COLS.map((c) => '<span data-sort="' + c.k + '" draggable="true" class="' + (c.num ? 'num' : '') + (sortK === c.k ? ' on' : '') + '" title="Sort by ' + (c.l || 'color') + (c.k === 'order' ? ' (glyph order – drag rows to reorder)' : '') + '">' + esc(c.l) + (sortK === c.k ? (sortDir > 0 ? ' ▲' : ' ▼') : '') + '<i class="flRz" data-rz="' + c.k + '" title="Drag to change the column width"></i></span>').join('');
  $('#fontList .flSpacer').style.height = rows.length * RH + 'px';
  paint(true);
}
let lastKey = '';
function paint(force) {
  const el = $('#fontList'); if (!el || el.hidden) return; const body = el.querySelector('.flBody'); const top = body.scrollTop, h = body.clientHeight || 600;
  const a = Math.max(0, Math.floor(top / RH) - 5), b = Math.min(rows.length, Math.ceil((top + h) / RH) + 5); const key = a + ':' + b + ':' + rows.length;
  if (!force && key === lastKey) return; lastKey = key;
  const order = new Map(app.font.glyphs.map((g, i) => [g.name, i]));
  let html = ''; for (let i = a; i < b; i++) { const g = rows[i]; const sel = app.fontSel.has(g.name); const col = g.extra && g.extra.color ? COLORS.find((c) => c[0] === g.extra.color) : null;
    html += '<div class="flRow' + (sel ? ' sel' : '') + (!isExported(g) ? ' noex' : '') + '" data-row="' + esc(g.name) + '" style="top:' + i * RH + 'px" draggable="' + (sortK === 'order') + '">' + COLS.map((c) => {
      if (c.k === 'color') return '<span class="flC"><i style="background:' + (col ? col[2] : 'transparent') + '"></i></span>';
      if (c.k === 'export') return '<span class="flX"><input type="checkbox" data-fe="export"' + (isExported(g) ? ' checked' : '') + '></span>';
      const v = c.get(g, order.get(g.name));
      if (c.edit && sel) return '<span class="' + (c.num ? 'num' : '') + '"><input data-fe="' + c.k + '" value="' + esc(v) + '" spellcheck="false"></span>';
      return '<span class="' + (c.num ? 'num' : '') + (c.k === 'char' ? ' flCh' : '') + '">' + esc(v) + '</span>'; }).join('') + '</div>'; }
  el.querySelector('.flRows').innerHTML = html;
  const cnt = $('#fontCount'); if (cnt && app.fontSel.size) cnt.textContent = (rows.length === app.font.glyphs.length ? rows.length + ' glyphs' : rows.length + ' of ' + app.font.glyphs.length + ' glyphs') + ' · ' + app.fontSel.size + ' selected';
}
function onDown(e) {
  const r = e.target.closest('[data-row]'); if (!r || e.target.closest('input')) return; const n = r.dataset.row; const idx = rows.findIndex((g) => g.name === n);
  if (e.detail >= 2 && e.button === 0) { e.preventDefault(); const names = rows.filter((g) => app.fontSel.has(g.name)).map((g) => g.name); window.dispatchEvent(new CustomEvent('ff-open', { detail: { names: names.length && app.fontSel.has(n) ? names : [n], newTab: e.ctrlKey } })); return; } /* Doppelklick: Zeilen neu gezeichnet → hier öffnen */
  if (e.shiftKey && anchorRow != null) { const a = Math.min(anchorRow, idx), b = Math.max(anchorRow, idx); app.fontSel = new Set(rows.slice(a, b + 1).map((g) => g.name)); }
  else if (e.ctrlKey || e.metaKey) { if (app.fontSel.has(n)) app.fontSel.delete(n); else app.fontSel.add(n); anchorRow = idx; }
  else { if (!(app.fontSel.has(n) && app.fontSel.size > 1)) app.fontSel = new Set([n]); anchorRow = idx; }
  paint(true); window.__ff && window.__ff.changed && window.__ff.changed('fontsel'); renderInfo(true); /* Glyph-Info folgt sofort der Auswahl */
  /* N12: ein einfacher Klick in eine bearbeitbare Zelle (z. B. Name) setzt gleich den Cursor ins Feld */
  if (e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey && e.detail === 1) { const sp = e.target.closest('.flRow > span'); const ci = sp ? [...sp.parentNode.children].indexOf(sp) : -1; const c = COLS[ci];
    if (c && c.edit) { e.preventDefault(); setTimeout(() => { const row = [...document.querySelectorAll('#fontList .flRow')].find((x) => x.dataset.row === n); const inp = row && row.children[ci] && row.children[ci].querySelector('input'); if (inp) { inp.focus(); inp.select(); } }, 80); } }
}
function onEdit(e) {
  const t = e.target; const k = t.dataset.fe; const r = t.closest('[data-row]'); if (!k || !r) return; const g = app.font.glyph(r.dataset.row); if (!g) return; const v = t.value != null ? t.value.trim() : '';
  if (k === 'export') { const ns = app.fontSel.has(g.name) ? [...app.fontSel] : [g.name]; editFont('Export', (f) => { for (const n of ns) { const x = f.glyph(n); if (!x) continue; setExported(x, t.checked); } }); build(); return; }
  if (k === 'name') { if (v && v !== g.name) window.__ff.renameGlyph(g.name, v); build(); return; }
  if (k === 'unicode') { const r = parseUniText(v, app.font, g); if (r.err) { toast(r.err, 'err'); build(); return; } editFont('Unicode', () => { setUnicodes(g, r.list); }); app.font.reindex(); build(); return; }
  if ((k === 'leftGroup' || k === 'rightGroup') && groupNameError(v)) { toast(groupNameError(v), 'err'); build(); return; }
  if (k === 'leftGroup' || k === 'rightGroup') { const ns = app.fontSel.has(g.name) ? [...app.fontSel] : [g.name]; editFont('Kerning Group', (f) => { for (const n of ns) { const x = f.glyph(n); if (x) x[k] = v; } }); build(); return; }
  /* weitere Spalten: Produktionsname, Sortiername, Richtung, Tags (Komma), Komponenten (Namen mit Komma) */
  if (k === 'prod' || k === 'sortName' || k === 'dir' || k === 'tags' || k === 'cat' || k === 'script' || k === 'subcat' || k === 'case') { const key = { prod: 'productionName', sortName: 'sortName', dir: 'direction', tags: 'tags', cat: 'category', script: 'script', subcat: 'subCategory', case: 'case' }[k]; let val = v;
    if (k === 'cat' || k === 'script' || k === 'subcat' || k === 'case') { const db = { cat: (GWI(g.name).category || ''), script: GWI(g.name).script || '', subcat: GWI(g.name).subCategory || '', case: (GWI(g.name).case || '').replace(/^noCase$/, '') }[k]; if (val === db) val = ''; }
    if (k === 'dir') { val = v.toUpperCase(); if (val && !['LTR', 'RTL', 'BIDI'].includes(val)) { toast('Direction is LTR, RTL or BIDI.', 'err'); build(); return; } }
    if (k === 'prod' && val === (GWI(g.name).production || g.name)) val = '';
    const ns = k === 'tags' || k === 'dir' || k === 'cat' || k === 'script' || k === 'subcat' || k === 'case' ? (app.fontSel.has(g.name) ? [...app.fontSel] : [g.name]) : [g.name];
    editFont(t.closest('.flRows') ? ({ prod: 'Production Name', sortName: 'Sort Name', dir: 'Direction', tags: 'Tags', cat: 'Category', script: 'Script', subcat: 'Subcategory', case: 'Case' })[k] : k, (f) => { for (const n of ns) { const x = f.glyph(n); if (!x) continue; const tv = k === 'tags' ? val.split(/[\s,]+/).filter(Boolean) : val;
      if (k === 'tags' ? tv.length : tv) x.extra = { ...(x.extra || {}), [key]: tv }; else if (x.extra) { delete x.extra[key]; if (!Object.keys(x.extra).length) delete x.extra; } } }); build(); return; }
  if (k === 'comps') { const want = v.split(/[\s,]+/).filter(Boolean); const miss = want.filter((n) => !app.font.glyph(n)); if (miss.length) { toast('No glyph named ' + miss.join(', ') + '.', 'err'); build(); return; }
    editFont('Components', (f) => { const L = f.glyph(g.name).layers[app.master]; if (!L) return; const old = L.components || []; const out = []; const pool = old.slice();
      for (const n of want) { const i = pool.findIndex((c) => c.ref === n); if (i >= 0) out.push(pool.splice(i, 1)[0]); else { const prev = out[out.length - 1]; const x = prev ? (prev.x || 0) + ((f.glyph(prev.ref).layers[app.master] || {}).width || 0) : 0; out.push({ ref: n, x, y: 0 }); } }
      L.components = out; }); build(); return; }
  if (k === 'note') { editFont('Note', () => { if (v) g.extra = { ...(g.extra || {}), note: t.value }; else if (g.extra) { delete g.extra.note; if (!Object.keys(g.extra).length) delete g.extra; } }); return; }
  if (k === 'lsb' || k === 'rsb' || k === 'width') { if (v === '') { build(); return; } editFont(k === 'width' ? 'Width' : k === 'lsb' ? 'Left Sidebearing' : 'Right Sidebearing', (f) => applyMetricInput(f, g.name, app.master, k, v)); build(); } // Zahl oder Schlüssel (=o, =o+10, n) wie im Info-Feld
}
// Glyphen in der Reihenfolge vor „to“ verschieben (Glyphenreihenfolge der Schrift)
export function moveGlyphs(names, to) {
  if (!names.length || names.includes(to)) return; const set = new Set(names);
  editFont('Glyph Order', (f) => { const moving = f.glyphs.filter((g) => set.has(g.name)); const rest = f.glyphs.filter((g) => !set.has(g.name)); const at = rest.findIndex((g) => g.name === to); rest.splice(at < 0 ? rest.length : at, 0, ...moving); f.glyphs = rest; f.reindex(); });
  syncOrderParam(); build(); toast(names.length + ' glyph(s) moved before “' + to + '”.', 'ok', 2000);
}
// Custom Parameter glyphOrder mitführen, wenn er schon gesetzt ist
function syncOrderParam() { const p = app.font.project; if (p.glyphOrder && p.glyphOrder.length) p.glyphOrder = app.font.glyphs.map((g) => g.name); }

// ================= Glyphen sortieren (Glyph › Sort Glyphs…) =================
const CAT_RANK = ['Letter/upper', 'Letter/lower', 'Letter/other', 'Number', 'Punctuation', 'Symbol', 'Mark/combining', 'Mark/modifier', 'Mark/legacy', 'Mark', 'Separator', 'Other'];
export function sortedNames(mode, names) {
  const gs = names.map((n) => app.font.glyph(n)); const base = (n) => n.split('.')[0]; const uni = (g) => (g.unicode != null ? g.unicode : (GW.glyphInfo(base(g.name)) || {}).unicode ?? 0x110000);
  const cmp = {
    category: (a, b) => CAT_RANK.indexOf(catOf(a)) - CAT_RANK.indexOf(catOf(b)) || uni(a) - uni(b) || nameCmp(a.name, b.name),
    alpha: (a, b) => nameCmp(a.name, b.name),
    unicode: (a, b) => uni(a) - uni(b) || nameCmp(a.name, b.name),
    suffix: (a, b) => (a.name.split('.').slice(1).join('.')).localeCompare(b.name.split('.').slice(1).join('.')) || uni(a) - uni(b),
  }[mode];
  return gs.sort(cmp).map((g) => g.name);
}
export function applyOrder(names) {
  const pos = new Map(names.map((n, i) => [n, i])); editFont('Sort Glyphs', (f) => { const keep = f.glyphs.filter((g) => !pos.has(g.name)); const sorted = f.glyphs.filter((g) => pos.has(g.name)).sort((a, b) => pos.get(a.name) - pos.get(b.name)); f.glyphs = sorted.concat(keep); f.reindex(); });
  syncOrderParam();
}
export async function sortGlyphsDlg() {
  const body = '<p>New glyph order for the whole font (the order of the exported font and of the list view).</p>' + [['category', 'By category and Unicode (letters, figures, punctuation …)'], ['unicode', 'By Unicode'], ['alpha', 'Alphabetically by name'], ['suffix', 'By suffix (.sc, .ss01 … grouped)'], ['custom', 'Custom: paste a list of glyph names']].map(([v, l], i) => '<label class="chk"><input type="radio" name="sgM" value="' + v + '"' + (i === 0 ? ' checked' : '') + '> ' + l + '</label>').join('') +
    '<textarea id="sgList" rows="4" placeholder="A B C a b c …" spellcheck="false" hidden></textarea><label class="chk" title="Write the order into the font as the custom parameter glyphOrder"><input type="checkbox" id="sgParam"' + ((app.font.project.glyphOrder || []).length ? ' checked' : '') + '> Store as custom parameter “glyphOrder”</label><div class="hint">In the list view you can also drag rows (sorted by #) to move glyphs.</div>';
  const pr = dialog('Sort Glyphs', body, [{ label: 'Cancel' }, { label: 'Sort', primary: true, value: 'ok' }], { onInput: () => { $('#sgList').hidden = (document.querySelector('[name="sgM"]:checked') || {}).value !== 'custom'; } });
  if ((await pr) !== 'ok') return; const mode = document.querySelector('[name="sgM"]:checked').value; const all = app.font.glyphs.map((g) => g.name);
  let order; if (mode === 'custom') { const want = $('#sgList').value.split(/[\s,]+/).filter((n) => app.font.glyph(n)); const seen = new Set(want); order = [...new Set(want)].concat(all.filter((n) => !seen.has(n))); } else order = sortedNames(mode, all);
  applyOrder(order); const p = app.font.project; if ($('#sgParam').checked) p.glyphOrder = app.font.glyphs.map((g) => g.name); else delete p.glyphOrder;
  changed('font'); toast('Glyphs sorted.', 'ok');
}

// ================= Eigene Seitenleisten-Filter =================
const FIELDS = [['name', 'Name'], ['category', 'Category'], ['case', 'Case'], ['script', 'Script'], ['unicode', 'Unicode'], ['unicodeVal', 'Unicode value'], ['production', 'Production name'], ['export', 'Exports'], ['color', 'Color label'], ['layerColor', 'Layer color label'], ['tags', 'Tags'], ['note', 'Note'],
  ['components', 'Has components'], ['containsComp', 'Contains component'], ['compCount', 'Count of components'], ['pathCount', 'Count of paths'], ['nodeCount', 'Count of nodes'], ['anchors', 'Has anchors'], ['anchorName', 'Has anchor named'], ['corners', 'Has corner components'],
  ['hints', 'Has hints'], ['psHints', 'Has PostScript hints'], ['ttHints', 'Has TrueType hints'], ['keys', 'Has metrics keys'], ['keysSync', 'Metrics keys out of sync'], ['customInfo', 'Has custom glyph info'], ['hangulKey', 'Is Hangul key glyph'], ['group', 'Kerning group'], ['hasGroups', 'Has kerning groups'], ['width', 'Width'], ['specialLayers', 'Has special layers'], ['annotations', 'Has annotations'], ['compatible', 'Master compatible'], ['empty', 'Is empty'], ['autoAligned', 'Is auto-aligned'], ['custom', 'Custom (expression)'], ['rules', 'Group of rules']];
const CNT = ['is', 'is not', 'is greater than', 'is less than'];
const OPS = { name: ['contains', 'begins with', 'ends with', 'is', 'matches regex'], category: ['is', 'is not'], case: ['is', 'is not'], script: ['is', 'is not'], unicode: ['has one', 'has none'], unicodeVal: ['is', 'begins with', 'in range'], production: ['contains', 'is'], export: ['yes', 'no'], color: ['is', 'none'], layerColor: ['is', 'none'], psHints: ['yes', 'no'], ttHints: ['yes', 'no'], keysSync: ['yes', 'no'], customInfo: ['yes', 'no'], hangulKey: ['yes', 'no'], tags: ['contains', 'is empty'], note: ['contains', 'is empty'],
  components: ['yes', 'no'], containsComp: ['is'], compCount: CNT, pathCount: CNT, nodeCount: CNT, anchors: ['yes', 'no'], anchorName: ['is'], corners: ['yes', 'no'], hints: ['yes', 'no'], keys: ['yes', 'no'], group: ['contains', 'is empty'], hasGroups: ['yes', 'no'], width: CNT, specialLayers: ['yes', 'no'], annotations: ['yes', 'no'], compatible: ['yes', 'no'], empty: ['yes', 'no'], autoAligned: ['yes', 'no'], custom: ['matches'], rules: ['all', 'any', 'none'] };
export const tagsOf = (g) => { const t = g.extra && g.extra.tags; return Array.isArray(t) ? t.map(String) : t ? String(t).split(/[\s,]+/).filter(Boolean) : []; };
const cmp = (n, op, v) => { const x = +v; return op === 'is' ? n === x : op === 'is not' ? n !== x : op === 'is greater than' ? n > x : n < x; };
function test(g, r) {
  const info = GW.glyphInfo(g.name) || {}; const v = String(r.v || ''); const lc = (s) => String(s || '').toLowerCase();
  const L = g.layers[app.master] || Object.values(g.layers)[0] || { paths: [], components: [], anchors: [] }; const yes = r.op === 'yes';
  switch (r.f) {
    case 'name': return r.op === 'contains' ? g.name.includes(v) : r.op === 'begins with' ? g.name.startsWith(v) : r.op === 'ends with' ? g.name.endsWith(v) : r.op === 'is' ? g.name === v : (() => { try { return new RegExp(v).test(g.name); } catch (e) { return false; } })();
    case 'category': { const c = catOf(g).split('/')[0]; return (lc(c) === lc(v) || lc(info.subCategory) === lc(v)) === (r.op === 'is'); }
    case 'case': return (lc(info.case || 'none') === lc(v)) === (r.op === 'is');
    case 'script': return (lc(info.script || 'none') === lc(v)) === (r.op === 'is');
    case 'unicode': return (g.unicode != null) === (r.op === 'has one');
    case 'unicodeVal': { if (g.unicode == null) return false; const h = g.unicode.toString(16).toUpperCase().padStart(4, '0'); const q = v.toUpperCase().replace(/^(U\+|UNI|0X)/, ''); if (r.op === 'is') return h === q.padStart(4, '0'); if (r.op === 'begins with') return h.startsWith(q); const m = /^([0-9A-F]+)\s*[-:–]\s*([0-9A-F]+)$/.exec(q); return !!m && g.unicode >= parseInt(m[1], 16) && g.unicode <= parseInt(m[2], 16); }
    case 'production': { const pn = (g.extra && g.extra.productionName) || info.production || g.name; return r.op === 'is' ? pn === v : pn.includes(v); }
    case 'export': return isExported(g) === yes;
    case 'color': { const c = g.extra && g.extra.color; if (r.op === 'none') return !c; const col = COLORS.find((x) => lc(x[1]) === lc(v) || x[0] === v); return !!c && !!col && col[0] === c; }
    case 'layerColor': { const c = L.color; if (r.op === 'none') return c == null; const i = COLORS.findIndex((x) => lc(x[1]) === lc(v) || x[0] === v); return c != null && !Array.isArray(c) && +c === i; } /* Handbuch B174 */
    case 'psHints': return Object.values(g.layers).some((Q) => (Q.hints || []).some((h) => !h.tt)) === yes; /* B169 */
    case 'ttHints': return Object.values(g.layers).some((Q) => (Q.hints || []).some((h) => h.tt)) === yes;
    case 'keysSync': return (!!(g.keys || Object.values(g.layers).some((Q) => Q && Q.keys)) && staleSides(app.font, g.name, app.master).length > 0) === yes; /* B173 */
    case 'customInfo': { const x = g.extra || {}; return ['category', 'subCategory', 'case', 'script', 'productionName', 'direction', 'sortName'].some((k) => x[k] != null && x[k] !== '') === yes; } /* B171 */
    case 'hangulKey': { { const k = isHangulKey(app.font.project, g.name); if (k !== null) return k === yes; } /* Hangul Composition Groups: erste Glyphe einer Gruppe */ const u = g.unicode; const jamo = u != null && ((u >= 0x1100 && u <= 0x11ff) || (u >= 0x3130 && u <= 0x318f) || (u >= 0xa960 && u <= 0xa97f) || (u >= 0xd7b0 && u <= 0xd7ff)); return (jamo || /^uni(11|31[3-8]|A96|D7[B-F])[0-9A-F]{2}(\.|$)/i.test(g.name)) === yes; } /* B175: Jamo-Bausteine, aus denen Silben zusammengesetzt werden */
    case 'tags': { const t = tagsOf(g); return r.op === 'is empty' ? !t.length : t.some((x) => lc(x).includes(lc(v))); }
    case 'note': { const n = (g.extra && g.extra.note) || ''; return r.op === 'is empty' ? !n : n.includes(v); }
    case 'components': return Object.values(g.layers).some((Q) => Q.components && Q.components.length) === yes;
    case 'containsComp': return Object.values(g.layers).some((Q) => (Q.components || []).some((c) => c.ref === v));
    case 'compCount': return cmp((L.components || []).length, r.op, v);
    case 'pathCount': return cmp((L.paths || []).length, r.op, v);
    case 'nodeCount': return cmp((L.paths || []).reduce((a, P) => a + P.pts.length, 0), r.op, v);
    case 'anchors': return ((L.anchors || []).length > 0) === yes;
    case 'anchorName': return (L.anchors || []).some((a) => a.name === v);
    case 'corners': return Object.values(g.layers).some((Q) => (Q.parts || []).length > 0) === yes;
    case 'hints': return Object.values(g.layers).some((Q) => (Q.hints || []).length > 0) === yes;
    case 'keys': return (Object.keys(g.keys || {}).length > 0 || Object.values(g.layers).some((Q) => Q.keys && Object.keys(Q.keys).length)) === yes;
    case 'group': return r.op === 'is empty' ? !g.leftGroup && !g.rightGroup : (g.leftGroup || '').includes(v) || (g.rightGroup || '').includes(v);
    case 'hasGroups': return !!(g.leftGroup || g.rightGroup) === yes;
    case 'width': return cmp(Math.round(L.width || 0), r.op, v);
    case 'specialLayers': return Object.keys(g.layers).some((k) => g.layers[k].meta && g.layers[k].meta.kind !== 'backup') === yes;
    case 'annotations': return Object.values(g.layers).some((Q) => (Q.annotations || []).length > 0) === yes;
    case 'compatible': { const inc = isIncompat(g); return !inc === yes; }
    case 'empty': return Object.values(g.layers).every((Q) => !(Q.paths || []).length && !(Q.components || []).length) === yes;
    case 'autoAligned': return Object.values(g.layers).some((Q) => (Q.components || []).some((c) => isAutoAligned(Q, c))) === yes;
    case 'custom': return !!v.trim() && predicateMatches(v, glyphProps(g.name));
    case 'rules': return matchRules(g, r.rules || [], r.op);
  }
  return false;
}
// mode: all | any | none (wie Glyphs: Gruppen lassen sich verschachteln)
function matchRules(g, rules, mode) { const res = rules.map((r) => test(g, r)); if (!res.length) return true; return mode === 'any' ? res.some(Boolean) : mode === 'none' ? !res.some(Boolean) : res.every(Boolean); }
export function filterMatch(flt, g) {
  if (flt.type === 'list') return (flt.names || []).includes(g.name);
  return matchRules(g, flt.rules || [], flt.mode || (flt.any ? 'any' : 'all'));
}
const BUILTIN_PRESET = { exporting: [{ f: 'export', op: 'yes' }], noexport: [{ f: 'export', op: 'no' }], incompat: [{ f: 'compatible', op: 'no' }], empty: [{ f: 'empty', op: 'yes' }], metricsync: [{ f: 'keysSync', op: 'yes' }] };
const hiddenBuiltin = new Map(); /* eingebaute Filter, die durch eine bearbeitete Kopie ersetzt wurden */
export function installFilters() {
  for (const [id, [c, i]] of [...hiddenBuiltin]) if (!(app.settings.hiddenBuiltin || []).includes(id)) { CATS.splice(Math.min(i, CATS.length), 0, c); hiddenBuiltin.delete(id); }
  for (const id of app.settings.hiddenBuiltin || []) { const i = CATS.findIndex((c) => c.id === id && !c.custom); if (i >= 0) hiddenBuiltin.set(id, [CATS.splice(i, 1)[0], i]); }
  // alte eigene Einträge entfernen, dann nach dem letzten „Filters“-Eintrag einfügen
  for (let i = CATS.length - 1; i >= 0; i--) if (CATS[i].custom) CATS.splice(i, 1);
  for (const k of [...customMatchers.keys()]) if (k.startsWith('cf:')) customMatchers.delete(k);
  const list = app.settings.customFilters || []; let at = CATS.map((c) => c.group).lastIndexOf('Filters') + 1;
  const item = (flt, i) => { const id = 'cf:' + i; customMatchers.set(id, (g) => filterMatch(flt, g)); if (flt.type === 'list') customItems.set(id, () => (flt.names || []).map((n) => app.font.glyph(n) || { name: n, unicode: null, layers: {}, missing: true })); else customItems.delete(id); return { id, label: flt.name, group: 'Filters', custom: true, listType: flt.type === 'list' }; };
  const folders = app.settings.filterFolders || [];
  list.forEach((flt, i) => { if (!flt.folder || !folders.includes(flt.folder)) CATS.splice(at++, 0, item(flt, i)); });
  // folders (Add Folder): a sidebar entry that shows all glyphs of its filters, the filters below it; folders can sit in folders („Außen/Innen“)
  const parentOf = (fd) => (fd.includes('/') ? fd.slice(0, fd.lastIndexOf('/')) : '');
  const folderItem = (fd) => { const id = 'cfd:' + fd; const kids = list.map((flt, i) => [flt, i]).filter(([flt]) => flt.folder === fd); const deep = list.filter((flt) => flt.folder && (flt.folder === fd || flt.folder.startsWith(fd + '/')));
    customMatchers.set(id, (g) => deep.some((flt) => filterMatch(flt, g)));
    return { id, label: fd.slice(fd.lastIndexOf('/') + 1), group: 'Filters', custom: true, hideEmpty: false, sub: folders.filter((x) => parentOf(x) === fd).map(folderItem).concat(kids.map(([flt, i]) => item(flt, i))) }; };
  folders.filter((fd) => !parentOf(fd) || !folders.includes(parentOf(fd))).forEach((fd) => { CATS.splice(at++, 0, folderItem(fd)); });
}
function saveFilters(list) { app.settings.customFilters = list; saveSettings(); installFilters(); refreshFont(); }
export async function filterDlg(index, preset, opts = {}) {
  const list = app.settings.customFilters || []; const flt = index != null ? JSON.parse(JSON.stringify(list[index])) : preset || { name: 'New Filter', type: 'smart', mode: 'all', rules: [{ f: 'name', op: 'ends with', v: '.sc' }] };
  const at = (path) => { const ks = String(path).split('.').map(Number); let arr = flt.rules, r = null; for (let q = 0; q < ks.length; q++) { r = arr[ks[q]]; if (q < ks.length - 1) arr = r.rules = r.rules || []; } return { r, arr, k: ks[ks.length - 1] }; };
  const modeSel = (id, m) => '<select ' + id + '>' + ['all', 'any', 'none'].map((x) => '<option' + (m === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>';
  const ruleRow = (r, path) => '<div class="cfRule' + (r.f === 'rules' ? ' cfGroup' : '') + '" data-i="' + path + '"><select data-r="f">' + FIELDS.map(([v, l]) => '<option value="' + v + '"' + (r.f === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
    (r.f === 'rules' ? '<span class="cfGHead">match ' + modeSel('data-r="op"', r.op) + ' of:</span><button class="pbtn" data-del-rule="' + path + '" title="Remove">−</button><div class="cfSub">' + (r.rules || []).map((q, k) => ruleRow(q, path + '.' + k)).join('') + '<button class="pbtn" data-add-sub="' + path + '">+ Rule</button></div>'
      : '<select data-r="op">' + OPS[r.f].map((o) => '<option' + (r.op === o ? ' selected' : '') + '>' + o + '</option>').join('') + '</select><input data-r="v" value="' + esc(r.v || '') + '" spellcheck="false"' + (/^(has|yes|no|none|is empty)/.test(r.op) ? ' hidden' : '') + (r.f === 'unicodeVal' && r.op === 'in range' ? ' placeholder="0400-04FF"' : '') + (r.f === 'custom' ? ' placeholder=\'category == "Letter" AND name BEGINSWITH "a"\' class="cfExpr" title="' + esc(predicateError(r.v || 'name != ""') || 'Expression like in Glyphs: == != < > CONTAINS BEGINSWITH ENDSWITH IN {…} AND OR NOT') + '"' : '') + '><button class="pbtn" data-del-rule="' + path + '" title="Remove">−</button><button class="pbtn cfPlus" data-add-after="' + path + '" title="Add a rule below (Alt-click: add a group of rules – any, all or none)"><span class="pl">+</span><span class="dots">•••</span></button>') + '</div>';
  const render = () => { $('#cfBody').innerHTML = flt.type === 'list' ? '<textarea id="cfNames" rows="5" spellcheck="false" placeholder="a b c a.sc …">' + esc((flt.names || []).join(' ')) + '</textarea><div class="hint">Glyph names separated by spaces. “Use Selection” takes the glyphs selected in the font view.</div><button class="pbtn" id="cfSel">Use Selection (' + app.fontSel.size + ')</button>' : '<div class="cfAny">Show glyphs that match ' + modeSel('id="cfAny"', flt.mode || (flt.any ? 'any' : 'all')) + ' of these rules:</div>' + (flt.rules || []).map((r, k) => ruleRow(r, String(k))).join('') + '<button class="pbtn" id="cfAdd">+ Rule</button><div class="hint">“Group of rules” nests rules with their own all/any/none.</div><div class="hint" id="cfCount"></div>'; count(); };
  const count = () => { const c = $('#cfCount'); if (c) c.textContent = app.font.glyphs.filter((g) => filterMatch(flt, g)).length + ' glyph(s) match right now.'; };
  const folders = app.settings.filterFolders || [];
  const body = '<label class="fl">Name<input id="cfName" value="' + esc(flt.name) + '" spellcheck="false"></label>' + (folders.length ? '<label class="fl">Folder<select id="cfFolder"><option value="">(none)</option>' + folders.map((f) => '<option' + (flt.folder === f ? ' selected' : '') + '>' + esc(f) + '</option>').join('') + '</select></label>' : '') + '<div class="seg cfSeg"><button class="segB' + (flt.type !== 'list' ? ' on' : '') + '" data-cft="smart">Smart Filter</button><button class="segB' + (flt.type === 'list' ? ' on' : '') + '" data-cft="list">List</button></div><div id="cfBody"></div>';
  const btns = [{ label: 'Cancel' }].concat(index != null ? [{ label: 'Delete', value: 'del' }] : []).concat([{ label: index != null ? 'Save' : 'Add Filter', primary: true, value: 'ok' }]);
  const pr = dialog(index != null ? 'Edit Filter' : 'New Filter', body, btns, { onInput: (e) => { const t = e.target; if (t.id === 'cfName') flt.name = t.value; else if (t.id === 'cfFolder') { if (t.value) flt.folder = t.value; else delete flt.folder; } else if (t.id === 'cfAny') { flt.mode = t.value; delete flt.any; } else if (t.id === 'cfNames') flt.names = t.value.split(/[\s,]+/).filter(Boolean); else if (t.dataset && t.dataset.r) { const { r } = at(t.closest('.cfRule').dataset.i); r[t.dataset.r] = t.value; if (t.dataset.r === 'f') { r.op = OPS[r.f][0]; r.v = ''; if (r.f === 'rules') r.rules = r.rules || [{ f: 'name', op: 'contains', v: '' }]; else delete r.rules; render(); return; } if (t.dataset.r === 'op') { render(); return; } } count(); } });
  render();
  { const D = document.getElementById('dialog'); const altK = (e) => D.classList.toggle('altKey', e.altKey); document.addEventListener('keydown', altK, true); document.addEventListener('keyup', altK, true); pr.finally(() => { document.removeEventListener('keydown', altK, true); document.removeEventListener('keyup', altK, true); D.classList.remove('altKey'); }); }
  $('#dlgBody').onclick = (e) => { const t = e.target; if (t.dataset.cft) { flt.type = t.dataset.cft; if (flt.type === 'list' && !flt.names) flt.names = [...app.fontSel]; if (flt.type !== 'list' && !flt.rules) flt.rules = [{ f: 'name', op: 'contains', v: '' }]; document.querySelectorAll('[data-cft]').forEach((b) => b.classList.toggle('on', b === t)); render(); } if (t.id === 'cfAdd') { flt.rules.push({ f: 'name', op: 'contains', v: '' }); render(); } { const pa = t.closest('[data-add-after]'); if (pa) { const { arr, k } = at(pa.dataset.addAfter); arr.splice(k + 1, 0, e.altKey ? { f: 'rules', op: 'any', rules: [{ f: 'name', op: 'contains', v: '' }] } : { f: 'name', op: 'contains', v: '' }); render(); } } /* FI22: Alt-Klick auf ••• = Regelgruppe */ if (t.dataset.delRule != null) { const { arr, k } = at(t.dataset.delRule); arr.splice(k, 1); render(); } if (t.dataset.addSub != null) { const { r } = at(t.dataset.addSub); (r.rules = r.rules || []).push({ f: 'name', op: 'contains', v: '' }); render(); } if (t.id === 'cfSel') { flt.names = [...app.fontSel]; render(); } };
  const r = await pr; const L = (app.settings.customFilters || []).slice();
  if (r === 'del') { L.splice(index, 1); saveFilters(L); if (String(app.settings.category).startsWith('cf:')) { app.settings.category = 'all'; saveSettings(); refreshFont(); } return; }
  if (r !== 'ok') return; flt.name = (flt.name || '').trim() || 'Filter'; if (index != null) L[index] = flt; else L.push(flt); if (opts.replaces) app.settings.hiddenBuiltin = [...new Set([...(app.settings.hiddenBuiltin || []), opts.replaces])]; saveFilters(L);
  app.settings.category = 'cf:' + (index != null ? index : L.length - 1); saveSettings(); refreshFont();
}
/* Ordnerpfad umbenennen/verschieben (mit Unterordnern und Filtern) */
function movePath(from, to) { const re = (x) => (x === from ? to : x.startsWith(from + '/') ? to + x.slice(from.length) : x);
  app.settings.filterFolders = [...new Set((app.settings.filterFolders || []).map(re))]; app.settings.customFilters = (app.settings.customFilters || []).map((f) => (f.folder ? { ...f, folder: re(f.folder) } : f)); }
/* Ziehen: Filter vor einen anderen Filter (übernimmt dessen Ordner), auf einen Ordner (hinein), auf die Überschrift „Filters“ (oberste Ebene); Ordner in Ordner */
export function dropFilter(src, dst) {
  const L = (app.settings.customFilters || []).slice(); if (!src || !dst || src === dst) return false;
  if (src.startsWith('cf:')) { const i = +src.slice(3); const f = { ...L[i] }; if (!L[i]) return false;
    if (dst === 'top') { delete f.folder; L.splice(i, 1); L.push(f); }
    else if (dst.startsWith('cfd:')) { f.folder = dst.slice(4); L.splice(i, 1); L.push(f); }
    else if (dst.startsWith('cf:')) { const j = +dst.slice(3); const T = L[j]; if (T.folder) f.folder = T.folder; else delete f.folder; L.splice(i, 1); L.splice(L.indexOf(T), 0, f); }
    else return false;
    const ni = L.indexOf(f); if (String(app.settings.category) === src) app.settings.category = 'cf:' + ni; app.settings.catMulti = null; saveFilters(L); return true; }
  if (src.startsWith('cfd:')) { const fd = src.slice(4); const name = fd.slice(fd.lastIndexOf('/') + 1);
    let target = dst === 'top' ? '' : dst.startsWith('cfd:') ? dst.slice(4) : dst.startsWith('cf:') ? ((L[+dst.slice(3)] || {}).folder || '') : null; if (target == null) return false;
    if (target === fd || target.startsWith(fd + '/')) return false; const nu = (target ? target + '/' : '') + name; if (nu === fd) return false;
    movePath(fd, nu); if (dst.startsWith('cf:') && !target) { /* neben einen Filter der obersten Ebene: Ordner an dessen Stelle in der Ordnerliste */ }
    if (String(app.settings.category) === src) app.settings.category = 'cfd:' + nu; app.settings.catMulti = null; saveFilters(app.settings.customFilters || []); return true; }
  return false;
}
if (typeof window !== 'undefined') window.__ffFilters = { dropFilter };
function initFilterUI() {
  const side = $('#fontSide'); if (!side || $('#cfAddBtn')) return; const b = document.createElement('button'); b.id = 'cfAddBtn'; b.className = 'cfAddBtn cfActBtn'; b.innerHTML = '<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="2.3" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg><svg width="7" height="5" viewBox="0 0 7 5" aria-hidden="true"><path d="M0.5 0.8 L3.5 4 L6.5 0.8" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>'; b.title = 'Actions: add smart filter, list filter or folder; edit or remove the selected filter'; { const bb = document.querySelector('#fontView .bottombar'); if (bb) bb.insertBefore(b, bb.firstChild); else side.appendChild(b); } /* L124/FI7: Aktionsmenü unten links im Fenster */
  b.onclick = (e) => { e.stopPropagation(); filterMenu(b); };
  /* Rechtsklick wie Glyphs: Liste der fehlenden Glyphen (Generate); ohne fehlende Glyphen der Filter-Editor */
  const cats = $('#fontCats');
  /* Rechtsklick wie Glyphs: Liste der fehlenden Glyphen (Generate) bei Sprachen, Zeichensätzen und Listen; sonst bei eigenen Filtern der Editor */
  cats.addEventListener('contextmenu', (e) => { const c = e.target.closest('[data-cat]'); if (!c) return; const id = c.dataset.cat; const it = [customItems.has(id) ? customItems.get(id)() : null, setItems(id), catExpected(id)].find((x) => x && x.some((g) => g.missing)) || null; e.preventDefault(); e.stopPropagation(); if (it && it.some((g) => g.missing)) { showMissing(id, c); return; } if (canEdit(id)) editFilter(id); });
  /* Doppelklick (zweiter Klick, die Zeile ist dann schon neu gezeichnet): auf Symbol = Editor, auf Namen = umbenennen (eigene Filter) */
  cats.addEventListener('click', (e) => { if (e.detail < 2 || e.ctrlKey || e.shiftKey || e.metaKey) return; const c = e.target.closest('[data-cat]'); if (!c || e.target.closest('[data-tw], [data-missing]')) return; const id = c.dataset.cat; if (!canEdit(id)) return; e.stopImmediatePropagation(); clearTimeout(cats.rt);
    if (id.startsWith('cf:') && e.target.closest('.catL')) renameFilter(id); else editFilter(id); }, true);
  /* Return / F2: gewählten eigenen Filter umbenennen */
  cats.addEventListener('keydown', (e) => { const id = String(app.settings.category || ''); if ((e.key === 'Enter' || e.key === 'F2') && (id.startsWith('cf:') || id.startsWith('cfd:'))) { e.preventDefault(); e.stopPropagation(); renameFilter(id); } });
  /* eigene Filter ziehen: Reihenfolge ändern */
  let dragId = null;
  cats.addEventListener('dragstart', (e) => { const c = e.target.closest('[data-cat^="cf"]'); if (!c) { e.preventDefault(); return; } dragId = c.dataset.cat; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); });
  cats.addEventListener('dragover', (e) => { if (!dragId) return; const c = e.target.closest('[data-cat^="cf"]'); if (c) { e.preventDefault(); cats.querySelectorAll('.dropB').forEach((x) => x.classList.remove('dropB')); c.classList.add('dropB'); } });
  cats.addEventListener('drop', (e) => { const c = e.target.closest('[data-cat^="cf"]'); const hd = e.target.closest('.catHead'); cats.querySelectorAll('.dropB').forEach((x) => x.classList.remove('dropB')); if (dragId && !c && hd && /Filters/.test(hd.textContent)) { e.preventDefault(); dropFilter(dragId, 'top'); dragId = null; return; } if (!c || !dragId) return; e.preventDefault(); if (dragId.startsWith('cfd:') || c.dataset.cat.startsWith('cfd:')) { dropFilter(dragId, c.dataset.cat); dragId = null; return; } moveFilter(+dragId.slice(3), +c.dataset.cat.slice(3)); dragId = null; });
  cats.addEventListener('dragend', () => { dragId = null; cats.querySelectorAll('.dropB').forEach((x) => x.classList.remove('dropB')); });
}

const canEdit = (id) => String(id).startsWith('cf:') || String(id).startsWith('cfd:') || !!BUILTIN_PRESET[id];
function editFilter(id) {
  id = String(id); if (id.startsWith('cf:')) return filterDlg(+id.slice(3));
  if (id.startsWith('cfd:')) return renameFilter(id);
  const c = CATS.find((x) => x.id === id); if (BUILTIN_PRESET[id]) return filterDlg(null, { name: c ? c.label : id, type: 'smart', mode: 'all', rules: JSON.parse(JSON.stringify(BUILTIN_PRESET[id])) }, { replaces: id });
}
export function moveFilter(from, to) {
  const L = (app.settings.customFilters || []).slice(); if (from === to || !L[from] || !L[to]) return; const [f] = L.splice(from, 1); L.splice(to, 0, f); if (L[to].folder !== (L[to + 1] || L[to - 1] || {}).folder && L[to - 1]) { /* Ordner bleibt */ }
  const cur = String(app.settings.category || ''); if (cur === 'cf:' + from) app.settings.category = 'cf:' + to; app.settings.catMulti = []; saveFilters(L);
}
function renameFilter(id) {
  const el = document.querySelector('#fontCats [data-cat="' + id + '"]'); if (!el) return; const sp = el.querySelector('.catL') || el.querySelector('span'); if (!sp) return;
  const isFolder = id.startsWith('cfd:'); const old = isFolder ? id.slice(4) : ((app.settings.customFilters || [])[+id.slice(3)] || {}).name; if (old == null) return;
  const inp = document.createElement('input'); inp.className = 'catRename'; const shown = isFolder ? old.slice(old.lastIndexOf('/') + 1) : old; inp.value = shown; inp.spellcheck = false; sp.replaceWith(inp); inp.focus(); inp.select(); let done = false;
  const fin = (ok) => { if (done) return; done = true; const v = inp.value.trim(); if (!ok || !v || v === shown) { refreshFont(); return; }
    if (isFolder) { /* Ordner im Ordner: nur der letzte Teil des Pfads wird umbenannt, Unterordner und Filter wandern mit */ const par = old.includes('/') ? old.slice(0, old.lastIndexOf('/') + 1) : ''; const nu = par + v.replace(/\//g, '-'); movePath(old, nu); if (app.settings.category === id) app.settings.category = 'cfd:' + nu; saveFilters(app.settings.customFilters || []); }
    else { const L = (app.settings.customFilters || []).slice(); L[+id.slice(3)] = { ...L[+id.slice(3)], name: v }; saveFilters(L); } };
  inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') fin(true); if (e.key === 'Escape') fin(false); });
  inp.addEventListener('click', (e) => e.stopPropagation()); inp.addEventListener('blur', () => fin(true));
}

export function initFontList() {
  window.__ffInstallFilters = () => { installFilters(); refreshFont(); }; window.__ffVisible = visibleNames;
  installFilters(); initFilterUI(); ensureDom();
  afterRefresh.push(() => { if (isList()) { if ($('#fontList').hidden) show(); else build(); } });
  /* Auswahl von außen (Tippen eines Buchstabens, Deselect All, Invert …): Zeilen-Markierung folgt, gewählte Zeile wird sichtbar */
  let selKey = ''; const follow = (scroll) => { if (!isList() || $('#fontList').hidden) return; const k = [...app.fontSel].join('\u0001'); if (k === selKey && !scroll) return; selKey = k; { const ae = document.activeElement; if (ae && ae.tagName === 'INPUT' && ae.closest('#fontList .flRows')) return; } /* Feld in Bearbeitung nicht neu zeichnen (N12) */ paint(true);
    if (scroll && app.fontSel.size === 1) { const i = rows.findIndex((g) => app.fontSel.has(g.name)); const body = $('#fontList .flBody'); if (i >= 0 && body && (i * RH < body.scrollTop || (i + 1) * RH > body.scrollTop + body.clientHeight)) { body.scrollTop = Math.max(0, i * RH - body.clientHeight / 2); paint(true); } } };
  window.addEventListener('ff-fontsel', () => follow(true)); setInterval(() => follow(false), 200);
  window.addEventListener('ff-fontloaded', () => { if (isList()) setTimeout(show, 0); });
  show();
  /* Listenansicht: Pfeil hoch/runter = nächste/vorige Zeile (Umschalt erweitert), Enter öffnet */
  document.addEventListener('keydown', (e) => { const el = $('#fontList'); if (!el || el.hidden || e.ctrlKey || e.altKey || e.metaKey) return; if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (document.getElementById('sheet') && !document.getElementById('sheet').hidden) return; const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d || !rows.length) return;
    let cur = anchorRow != null ? anchorRow : rows.findIndex((g) => app.fontSel.has(g.name)); const i = Math.max(0, Math.min(rows.length - 1, cur < 0 ? 0 : cur + d)); e.preventDefault(); e.stopImmediatePropagation();
    if (e.shiftKey) app.fontSel.add(rows[i].name); else app.fontSel = new Set([rows[i].name]); anchorRow = i;
    const body = el.querySelector('.flBody'); if (i * RH < body.scrollTop) body.scrollTop = i * RH; else if ((i + 1) * RH > body.scrollTop + body.clientHeight) body.scrollTop = (i + 1) * RH - body.clientHeight;
    paint(true); window.__ff && window.__ff.changed && window.__ff.changed('fontsel'); renderInfo(true); }, true);
}
export { show as showFontList };

// right-click on the list header: show or hide columns
export function moveColumn(k, to, after) {
  const cur = (app.settings.listCols || DEF_COLS).slice(); const i = cur.indexOf(k); if (i < 0 || k === to) return; cur.splice(i, 1); let j = cur.indexOf(to); if (j < 0) return; if (after) j++; cur.splice(j, 0, k);
  app.settings.listCols = cur; saveSettings(); build();
}
function colMenu(x, y) {
  let m = document.getElementById('flColMenu'); if (m) m.remove(); m = document.createElement('div'); m.id = 'flColMenu'; m.className = 'feaPop'; m.style.left = x + 'px'; m.style.top = y + 'px';
  const on = new Set(app.settings.listCols || DEF_COLS);
  m.innerHTML = '<div class="feaHead">Columns</div>' + ALL_COLS.map((c) => '<label class="chk"><input type="checkbox" data-col="' + c.k + '"' + (on.has(c.k) ? ' checked' : '') + '> ' + esc(c.l || 'Color') + '</label>').join('') + '<button class="pbtn" data-col-reset>Default</button>';
  document.body.appendChild(m);
  m.onchange = (e) => { const k = e.target.dataset.col; const cur = new Set(app.settings.listCols || DEF_COLS); const prev = (app.settings.listCols || DEF_COLS).slice(); if (e.target.checked) { if (!prev.includes(k) && !DEF_COLS.includes(k)) prev.push(k); /* Zusatzspalten (Note, Components, Last Changed …) kommen ans Ende */ else if (!prev.includes(k)) { const at = ALL_COLS.findIndex((c) => c.k === k); const after = ALL_COLS.slice(0, at).map((c) => c.k).filter((q) => prev.includes(q)).pop(); prev.splice(after ? prev.indexOf(after) + 1 : 0, 0, k); } } else prev.splice(prev.indexOf(k), 1); app.settings.listCols = prev; /* eigene Reihenfolge bleibt */ saveSettings(); build(); };
  m.onclick = (e) => { if (e.target.dataset.colReset != null) { delete app.settings.listCols; saveSettings(); build(); m.remove(); } };
  setTimeout(() => document.addEventListener('pointerdown', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('pointerdown', off); } }), 0);
}

// „+ Filter“: Add Smart Filter / Add List Filter / Add Folder / Remove Filter (like the sidebar menu in Glyphs)
function filterMenu(btn) {
  let m = document.getElementById('cfMenu'); if (m) { m.remove(); return; } m = document.createElement('div'); m.id = 'cfMenu'; m.className = 'feaPop cfMenu';
  const r = btn.getBoundingClientRect(); m.style.left = r.left + 'px'; m.style.bottom = (window.innerHeight - r.top + 4) + 'px';
  const cur = String(app.settings.category || ''); const canRemove = cur.startsWith('cf:') || cur.startsWith('cfd:');
  m.innerHTML = '<button data-cfm="smart">Add Smart Filter…</button><button data-cfm="list">Add List Filter…</button><button data-cfm="folder">Add Folder…</button><button data-cfm="import" title="Read a CustomFilter.plist file as written by Glyphs (smart filters, lists and folders)">Import Filters…</button><hr><button data-cfm="edit"' + (canEdit(cur) ? '' : ' disabled') + '>Edit Filter…</button><button data-cfm="remove"' + (canRemove ? '' : ' disabled') + '>Remove Filter</button>' + ((app.settings.hiddenBuiltin || []).length ? '<button data-cfm="restore">Restore Built-in Filters</button>' : '');
  document.body.appendChild(m);
  m.onclick = async (e) => { const k = e.target.dataset.cfm; if (!k) return; m.remove();
    if (k === 'import') { importFilterFile(); return; }
    if (k === 'edit') editFilter(cur);
    else if (k === 'restore') { app.settings.hiddenBuiltin = []; saveSettings(); installFilters(); refreshFont(); }
    else if (k === 'smart') filterDlg(null);
    else if (k === 'list') filterDlg(null, { name: 'New List', type: 'list', names: [...app.fontSel] });
    else if (k === 'folder') { const rr = await dialog('Add Folder', '<input type="text" id="cfFold" value="New Folder" spellcheck="false"><div class="hint">Drag filters (or other folders) onto the folder in the sidebar to put them inside.</div>', [{ label: 'Cancel' }, { label: 'Add', primary: true, value: 'ok' }]); if (rr !== 'ok') return;
      const nm = document.getElementById('cfFold').value.trim(); if (!nm) return; const fs = (app.settings.filterFolders || []).slice(); if (!fs.includes(nm)) fs.push(nm); app.settings.filterFolders = fs; saveFilters(app.settings.customFilters || []); }
    else if (k === 'remove') { const c = String(app.settings.category || '');
      if (c.startsWith('cf:')) { const L = (app.settings.customFilters || []).slice(); L.splice(+c.slice(3), 1); app.settings.category = 'all'; saveFilters(L); }
      else if (c.startsWith('cfd:')) { const fd = c.slice(4); const inF = (x) => x === fd || String(x).startsWith(fd + '/'); app.settings.filterFolders = (app.settings.filterFolders || []).filter((x) => !inF(x)); const L = (app.settings.customFilters || []).filter((f) => !(f.folder && inF(f.folder))); app.settings.category = 'all'; saveFilters(L); }
      refreshFont(); } };
  setTimeout(() => document.addEventListener('pointerdown', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('pointerdown', off); } }), 0);
}

/* FI27: Filterdatei im Glyphs-Format lesen (CustomFilter.plist: name + predicate | list, Ordner über subGroup) */
export function filtersFromPlist(text) {
  const d = GW.parsePlist(text); const arr = Array.isArray(d) ? d : (d && (d.filters || d.categories)) || []; const out = [], folders = [];
  const walk = (list, folder) => { for (const e of list || []) { if (!e || typeof e !== 'object') continue; const name = String(e.name || 'Filter');
    if (Array.isArray(e.subGroup)) { const fp = folder ? folder + '/' + name : name; folders.push(fp); walk(e.subGroup, fp); continue; }
    const f = e.list ? { name, type: 'list', names: [].concat(e.list).map(String) } : { name, type: 'smart', mode: 'all', rules: [{ f: 'custom', op: 'matches', v: String(e.predicate || 'name != ""') }] };
    if (folder) f.folder = folder; out.push(f); } };
  walk(arr, ''); return { filters: out, folders };
}
function importFilterFile() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.plist,.txt';
  inp.onchange = async () => { const f = inp.files && inp.files[0]; if (!f) return; let r; try { r = filtersFromPlist(await f.text()); } catch (e) { toast('Could not read this filter file: ' + e.message, 'err'); return; }
    if (!r.filters.length) { toast('No filters found in “' + f.name + '”.', 'warn'); return; }
    app.settings.filterFolders = [...new Set([...(app.settings.filterFolders || []), ...r.folders])]; saveFilters([...(app.settings.customFilters || []), ...r.filters]); refreshFont(); toast(r.filters.length + ' filter(s) imported from “' + f.name + '”.', 'ok', 2500); };
  inp.click();
}
if (typeof window !== 'undefined') window.__ffFilterImport = (t) => { const r = filtersFromPlist(t); app.settings.filterFolders = [...new Set([...(app.settings.filterFolders || []), ...r.folders])]; saveFilters([...(app.settings.customFilters || []), ...r.filters]); refreshFont(); return r.filters.length; };
