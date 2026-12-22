// Ductus – Schriftübersicht: Kategorien links, Glyphen-Raster, Suche
import { uniText, parseUniText, setUnicodes, groupNameError } from './unicodes.js';
import { searchMatch, initSearchMenu } from './ovsearch.js';
import { app, changed, onChange, curTab, saveSettings, editFont, toast } from './app.js';
import { pathsBounds, isExported, setExported } from './model.js';
import { tracePath } from './geom.js';
import * as GW from '../engine/fontbuilder.js';
import { layerStruct } from './app.js';
import { applyMetricValue, applyMetricInput, shownKey } from './editview.js';
import { staleSides } from './metrics.js';
import { LANGS } from './charsets.js';
import { buildComposite } from './composite.js';

let secs = [], secOf = [];
const headH = 34;
const SEC_ORDER = ['Letter/upper', 'Letter/lower', 'Letter/other', 'Number', 'Separator', 'Punctuation', 'Symbol', 'Mark/combining', 'Mark/modifier', 'Mark/legacy', 'Mark', 'Other']; /* Reihenfolge der Seitenleiste (C3) */
const SEC_LABEL = { 'Letter/upper': 'Uppercase', 'Letter/lower': 'Lowercase', 'Letter/other': 'Other Letters', Number: 'Numbers', Punctuation: 'Punctuation', Symbol: 'Symbols', 'Mark/combining': 'Marks, Combining', 'Mark/modifier': 'Marks, Modifier', 'Mark/legacy': 'Marks, Legacy (spacing)', Mark: 'Marks', Separator: 'Separators', Other: 'Other' };
let scroller, cv, ctx, dpr = 1, W = 0, H = 0, list = [], cols = 1, cell = 84, labelH = 18, anchor = null;

export const CATS = [
  { id: 'all', label: 'All' },
  { id: 'Letter', label: 'Letter', sub: [{ id: 'Letter/upper', label: 'Uppercase' }, { id: 'Letter/lower', label: 'Lowercase' }, { id: 'Letter/other', label: 'Other' }] },
  { id: 'Number', label: 'Figures', dyn: true },
  { id: 'Separator', label: 'Separator', dyn: true },
  { id: 'Punctuation', label: 'Punctuation', dyn: true },
  { id: 'Symbol', label: 'Symbol', dyn: true },
  { id: 'Mark', label: 'Mark', sub: [{ id: 'Mark/combining', label: 'Combining' }, { id: 'Mark/modifier', label: 'Modifier' }, { id: 'Mark/legacy', label: 'Legacy' }] },
  { id: 'Other', label: 'Other', dyn: true },
  { id: 'exporting', label: 'Exporting Glyphs', group: 'Filters' },
  { id: 'incompat', label: 'Incompatible Masters', group: 'Filters', hideEmpty: true },
  { id: 'cs:macroman', label: 'Mac Roman', group: 'Filters', charset: 'macintosh' },
  { id: 'cs:win1252', label: 'Windows 1252', group: 'Filters', charset: 'windows-1252' },
  { id: 'empty', label: 'Empty', group: 'Status' },
  { id: 'noexport', label: 'Not Exported', group: 'Status' },
];
export function catOf(g) {
  const i0 = GW.glyphInfo(g.name) || {}; const X = g.extra || {}; const i = X.category || X.subCategory || X.case ? { ...i0, category: X.category || i0.category, subCategory: X.subCategory || i0.subCategory, case: X.case || i0.case } : i0; let c = i.category || 'Other'; /* eigene Werte aus dem Inspector gehen vor */
  if (!['Letter', 'Number', 'Punctuation', 'Symbol', 'Mark', 'Separator'].includes(c)) c = 'Other';
  if (c === 'Letter') return 'Letter/' + (i.case === 'upper' ? 'upper' : i.case === 'lower' ? 'lower' : 'other');
  if (c === 'Mark' || (c === 'Symbol' && i.subCategory === 'Spacing')) return 'Mark/' + (i.subCategory === 'Modifier' ? 'modifier' : i.subCategory === 'Spacing' ? 'legacy' : 'combining');
  return c;
}
// Farbmarkierungen wie Glyphs (12 Farben); gespeichert als Glyphs-Farbindex
export const COLORS = [['rot', 'Red', '#e5484d'], ['orange', 'Orange', '#f08c2e'], ['braun', 'Brown', '#9a6b3f'], ['gelb', 'Yellow', '#e8c547'], ['hellgrün', 'Light Green', '#8fd16a'], ['grün', 'Dark Green', '#2f9e44'], ['hellblau', 'Light Blue', '#6cc4f0'], ['blau', 'Dark Blue', '#2f6fdf'], ['lila', 'Purple', '#8e5cd9'], ['pink', 'Magenta', '#e05fb5'], ['grau', 'Light Gray', '#96aed7'], ['dunkelgrau', 'Charcoal', '#555555']];
const colorOf = (g) => (g && g.extra && g.extra.color ? COLORS.find((c) => c[0] === g.extra.color) : null);
// Zeichensätze: Zeichen aus der Codepage (ohne Steuerzeichen und Privatbereich)
const csCache = {};
function charsetChars(enc) {
  if (csCache[enc]) return csCache[enc]; const out = [];
  try { const dec = new TextDecoder(enc); for (let b = 0x20; b <= 0xff; b++) { if (b === 0x7f) continue; const ch = dec.decode(new Uint8Array([b])); const cp = ch.codePointAt(0); if (cp < 0x20 || (cp >= 0x7f && cp < 0xa0) || (cp >= 0xe000 && cp <= 0xf8ff) || cp === 0xfffd) continue; if (!out.includes(ch)) out.push(ch); } } catch (e) { /* */ }
  return (csCache[enc] = out);
}
function langChars(id) { const [l, sub] = id.slice(5).split('/'); const L = LANGS.find((x) => x.id === l); if (!L) return []; return sub ? [...(L.sub.find((x) => x.id === sub) || { chars: '' }).chars] : [...new Set(L.sub.flatMap((x) => [...x.chars]))]; }
// Glyphen eines Zeichensatzes/einer Sprache: vorhandene oder Platzhalter für fehlende
export const customItems = new Map(); /* eigene Listen-Filter: erwartete Glyphen (für Missing Glyphs) */
export const setItemsHooks = []; /* (cat) → Liste oder null, z. B. Sprachen aus Groups.plist */
export function setItems(cat) { for (const h of setItemsHooks) { const r = h(cat); if (r) return r; } const C = CATS.find((c) => c.id === cat && c.charset); if (C) return charsetItems(C.charset); if (cat && cat.startsWith('lang:')) return charItems(langChars(cat)); return null; }
function charItems(chars) { const f = app.font; const seen = new Set(); return chars.map((ch) => { const n = f.glyphForChar(ch); if (seen.has(n)) return null; seen.add(n); return f.glyph(n) || { name: n, unicode: ch.codePointAt(0), layers: {}, missing: true }; }).filter(Boolean); }
function charsetItems(enc) { const f = app.font; return charsetChars(enc).map((ch) => { const n = f.glyphForChar(ch); return f.glyph(n) || { name: n, unicode: ch.codePointAt(0), layers: {}, missing: true }; }); }
export const isIncompat = (g) => { const ms = app.font.masters; if (ms.length < 2) return false; const s0 = layerStruct(g.layers[ms[0]]); return ms.some((m) => layerStruct(g.layers[m]) !== s0); };
const isEmpty = (g) => Object.values(g.layers).every((L) => !L.paths.length && !L.components.length);
/* Mehrfachauswahl in der Seitenleiste: erster Eintrag = app.settings.category, weitere in catMulti */
export const selCats = () => [...new Set([app.settings.category || 'all', ...(app.settings.catMulti || [])])];
const parentOf = (id) => CATS.find((c) => (c.sub || []).some((s) => s.id === id));
export function catKind(id) { if (String(id).startsWith('lang:')) return 'lang'; const c = CATS.find((x) => x.id === id) || parentOf(id); return c && c.group ? 'filter' : 'cat'; }
const CAT_IC = { all: '\u2217', Letter: 'A', Number: '1', Punctuation: '!', Symbol: '$', Mark: '\u00b4', Separator: '\u2423', Other: '?' };
const TW = '<svg viewBox="0 0 10 10" width="9" height="9"><path d="M3 2l4 3-4 3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHECK = '<svg viewBox="0 0 12 12" width="11" height="11"><path d="M2.5 6.5l2.3 2.2L9.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const GEAR = '<svg viewBox="0 0 12 12" width="11" height="11"><circle cx="6" cy="6" r="2" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M6 1v1.6M6 9.4V11M1 6h1.6M9.4 6H11M2.5 2.5l1.1 1.1M8.4 8.4l1.1 1.1M2.5 9.5l1.1-1.1M8.4 3.6l1.1-1.1" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>';
const LISTIC = '<svg viewBox="0 0 12 12" width="11" height="11"><path d="M2 3h8M2 6h8M2 9h8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>';
const isOpen = (id, subs) => !!((app.settings.catOpen || {})[id]) || selCats().some((s) => subs.includes(s));
/* Unterkategorie (GlyphData bzw. eigener Wert) für Kategorien mit Unterkategorien aus der Schrift (C8) */
export function subOf(g) { const i0 = GW.glyphInfo(g.name) || {}; const X = g.extra || {}; return X.subCategory || i0.subCategory || 'Other'; }
const DYN = new Set(['Number', 'Separator', 'Punctuation', 'Symbol', 'Other']);
function dynSubs() { for (const c of CATS) { if (!c.dyn) continue; const m = new Map(); for (const g of app.font.glyphs) if (catOf(g) === c.id) { const sb = subOf(g); m.set(sb, (m.get(sb) || 0) + 1); } c.sub = [...m.keys()].sort((x, y) => (x === 'Other') - (y === 'Other') || x.localeCompare(y)).map((sb) => ({ id: c.id + '/' + sb, label: sb })); if (!c.sub.length) delete c.sub; } }
function matches(g, cat) {
  if (customMatchers.has(cat)) return customMatchers.get(cat)(g);
  if (cat === 'all') return true; if (cat === 'empty') return isEmpty(g); if (cat === 'noexport') return !isExported(g);
  if (cat === 'exporting') return isExported(g); if (cat === 'incompat') return isIncompat(g);
  const c = catOf(g); const sl = cat.indexOf('/'); if (sl > 0 && DYN.has(cat.slice(0, sl))) return c === cat.slice(0, sl) && subOf(g) === cat.slice(sl + 1);
  return c === cat || c.startsWith(cat + '/');
}

export function initFontView() {
  scroller = document.getElementById('fontGrid'); cv = document.getElementById('fontCanvas'); ctx = cv.getContext('2d');
  new ResizeObserver(() => resize()).observe(scroller);
  scroller.addEventListener('scroll', () => draw());
  cv.addEventListener('mousedown', onDown); cv.addEventListener('dblclick', onDbl);
  cv.addEventListener('contextmenu', (e) => { e.preventDefault(); const g = at(e); if (g && !app.fontSel.has(g.name)) { app.fontSel = new Set([g.name]); draw(); } window.dispatchEvent(new CustomEvent('ff-context', { detail: { x: e.clientX, y: e.clientY, where: 'font', alt: e.altKey, glyph: g && g.name } })); });
  const search = document.getElementById('fontSearch'); search.addEventListener('input', () => { refresh(); }); initSearchMenu(refresh);
  search.addEventListener('keydown', (e) => { if (e.key === 'Escape') { search.value = ''; refresh(); search.blur(); } if (e.key === 'Enter') { search.blur(); if (list[0]) { app.fontSel = new Set([list[0].name]); draw(); } } e.stopPropagation(); });
  const size = document.getElementById('cellSize'); size.value = app.settings.fontCellSize; size.addEventListener('input', () => { app.settings.fontCellSize = +size.value; saveSettings(); resize(); });
  onChange((w) => { if (curTab().type === 'font') refresh(); });
  renderCats();
}
// Erweiterungen: eigene Seitenleisten-Filter (id -> Prüffunktion), Aufrufe nach jedem Neuaufbau (Listenansicht)
export const customMatchers = new Map(); export const afterRefresh = []; export const tileHooks = []; export const tileUnderHooks = []; /* tileUnderHooks: (ctx, g, T, s, r) – unter der Glyphe (z. B. Bilder) */ // tileHooks: (ctx, g, rect, cell, sel) – Markierungen in den Kacheln
let lastCs = false;
/* Handbuch: Zähler unten mittig – sichtbar/gesamt und gewählt (auch „1 selected“), folgt jeder Auswahländerung */
function updateCount() { const el = document.getElementById('fontCount'); if (!el || !app.font) return; const t = curTab(); if (app.settings.fontListView === true && t && t.type === 'font' && document.querySelector('#fontList:not([hidden])')) return;
  const sel = app.fontSel.size ? ' · ' + app.fontSel.size + ' selected' : '';
  if (lastCs) { const have = list.filter((g) => !g.missing).length; el.textContent = list.length + ' glyphs · ' + have + ' in font' + sel; return; }
  el.textContent = (list.length === app.font.glyphs.length ? list.length + ' glyphs' : list.length + ' of ' + app.font.glyphs.length + ' glyphs') + sel; }
export function refresh() { renderCats(); computeList(); resize(); renderInfo(true); for (const f of afterRefresh) try { f(); } catch (e) { console.error(e); } }
function computeList() {
  const q = (document.getElementById('fontSearch').value || '').trim();
  const cat = app.settings.category;
  const ids = selCats(); const listItems = ids.length === 1 && customItems.has(cat) ? customItems.get(cat)() : null; /* Listen-Filter: Reihenfolge der Liste, fehlende Namen als leere Zellen */
  const csItems = ids.length > 1 ? null : listItems && listItems.some((g) => g.missing) ? listItems : setItems(cat); const csCat = !!csItems;
  if (ids.length > 1) { /* mehrere Einträge (Strg-Klick): Kategorien bzw. Sprachen vereinigt, Filter geschnitten, Gruppen untereinander geschnitten (wie Glyphs) */
    const by = {}; for (const id of ids) if (id !== 'all') (by[catKind(id)] ||= []).push(id); const pre = {};
    const one = (g, id) => { if (!(id in pre)) { const it = setItems(id); pre[id] = it ? new Set(it.filter((x) => !x.missing).map((x) => x.name)) : null; } return pre[id] ? pre[id].has(g.name) : matches(g, id); };
    list = app.font.glyphs.filter((g) => (!by.cat || by.cat.some((id) => one(g, id))) && (!by.lang || by.lang.some((id) => one(g, id))) && (!by.filter || by.filter.every((id) => one(g, id))) && (!q || searchMatch(g, q)));
  } else if (listItems) { list = listItems.filter((g) => (g.missing ? csCat : true) && (!q || searchMatch(g, q))); }
  else list = (csCat ? csItems : app.font.glyphs).filter((g) => (csCat || matches(g, cat)) && !(g.missing && String(cat).startsWith('lang:')) && (!q || searchMatch(g, q))); /* L5: Sprachen filtern nur (fehlende über den Badge) */
  // Abschnitte mit Überschrift (Großbuchstaben, Kleinbuchstaben, Ziffern …), Reihenfolge innerhalb bleibt
  // wie Glyphs: Buchstaben in einem Abschnitt je Schrift („Letter, Latin“), Groß- vor Kleinbuchstaben bleibt durch die Glyphenreihenfolge
  const SCR = ['latin', 'greek', 'cyrillic', 'armenian', 'georgian', 'hebrew', 'arabic', 'devanagari']; const secOf = (g) => { const c = catOf(g); if (!c.startsWith('Letter')) return c; const sc = ((g.extra && g.extra.script) || (GW.glyphInfo(g.name) || {}).script || '').toLowerCase(); return 'Letter|' + (sc || 'other'); };
  const secIdx = (k) => { if (!k.startsWith('Letter|')) return SEC_ORDER.indexOf(k); const sc = k.slice(7); const i = SCR.indexOf(sc); return (i < 0 ? SCR.length + (sc === 'other' ? 50 : 1) : i) * 0.01; };
  const ci = new Map(); list.forEach((g) => ci.set(g, secIdx(secOf(g))));
  if (listItems) { const lbl = ((CATS.find((c) => c.id === cat) || CATS.flatMap((c) => c.sub || []).find((c) => c.id === cat)) || {}).label || 'List'; secs = [{ cat: 'list', label: lbl, start: 0, end: list.length }]; if (!list.length) secs = []; layoutSecs(); }
  else list = list.map((g, i) => [g, i]).sort((a, b) => ci.get(a[0]) - ci.get(b[0]) || a[1] - b[1]).map((x) => x[0]);
  if (app.font.project.keepAlternatesNext && list.length > 1) { /* Handbuch: „Keep Alternates Next to Base Glyph“ – a.ss15, a.alt, a.loclDEU folgen direkt auf a */
    const by = new Map(list.map((g) => [g.name, g])); const kids = new Map(); const moved = new Set();
    for (const g of list) { const i = g.name.indexOf('.'); if (i <= 0) continue; const b = by.get(g.name.slice(0, i)); if (!b || b === g || (!listItems && ci.get(b) !== ci.get(g))) continue; if (!kids.has(b)) kids.set(b, []); kids.get(b).push(g); moved.add(g); }
    if (moved.size) { const out = []; for (const g of list) { if (moved.has(g)) continue; out.push(g); for (const k of kids.get(g) || []) out.push(k); } list = out; } }
  const secLabel = (k) => (k.startsWith('Letter|') ? 'Letter, ' + (k.slice(7) === 'other' ? 'Other' : k.slice(7).replace(/^./, (x) => x.toUpperCase())) : SEC_LABEL[k] || k);
  if (!listItems) { secs = []; for (let i = 0; i < list.length; i++) { const c = secOf(list[i]); if (!secs.length || secs[secs.length - 1].cat !== c) secs.push({ cat: c, label: secLabel(c), start: i, end: i + 1 }); else secs[secs.length - 1].end = i + 1; }
  layoutSecs(); }
  lastCs = csCat; updateCount();
}
function renderCats() {
  dynSubs();
  const box = document.getElementById('fontCats'); const counts = {}; const all = app.font.glyphs;
  const count = (id) => (counts[id] ??= all.filter((g) => matches(g, id)).length);
  let html = '', grp = '';
  const sel = selCats(); const on = (id) => (sel.includes(id) ? ' on' : '');
  const icon = (c, lvl) => { if (lvl && !(c.custom && c.sub)) return ''; if (c.custom) return '<i class="catIc svg">' + (c.sub ? LISTIC : c.listType ? LISTIC : GEAR) + '</i>'; if (c.group) return '<i class="catIc svg">' + GEAR + '</i>'; return '<i class="catIc">' + (CAT_IC[c.id] || '\u2022') + '</i>'; };
  const tw = (id, subs) => (subs.length ? '<i class="catTw' + (isOpen(id, subs) ? ' open' : '') + '" data-tw="' + id + '">' + TW + '</i>' : '<i class="catTw none"></i>');
  const badge = (id, have, all) => (have >= all ? '<b class="cnt ok" data-missing="' + id + '" title="Complete (' + all + ')">' + CHECK + '</b>' : '<b class="cnt miss" data-missing="' + id + '" title="' + (all - have) + ' glyphs missing. Right-click to see and generate them.">' + have + '/' + all + '</b>');
  const row = (c, lvl) => {
    const subs = lvl && !(c.custom && c.sub) ? [] : (c.sub || []).map((s) => s.id);
    if (c.charset) { const it = charsetItems(c.charset); const have = it.filter((g) => !g.missing).length; return '<button class="cat' + on(c.id) + '" data-cat="' + c.id + '" title="Glyphs of this character set that are in the font / all of the set. Missing ones are shown as empty cells; double-click to add.">' + tw(c.id, []) + icon(c, lvl) + '<span>' + c.label + '</span>' + badge(c.id, have, it.length) + '</button>'; }
    const n = count(c.id); if (!n && c.id !== 'all' && lvl === 0 && !c.sub && c.group && (c.group !== 'Filters' || c.hideEmpty)) return ''; /* Kategorien bleiben auch mit 0 stehen (Glyphs 4) */
    const li = (!lvl || c.groupsPlist) && customItems.has(c.id) ? customItems.get(c.id)() : null; const lHave = li ? li.filter((g) => !g.missing).length : 0;
    const ce = !c.custom && !c.group && c.id !== 'all' ? catExpected(c.id) : null; /* C11/C12: auch die Kategorie selbst bekommt Badge bzw. Häkchen */ const ceHave = ce ? ce.filter((g) => !g.missing).length : 0;
    return '<button class="cat' + (lvl ? ' sub' : '') + on(c.id) + '" data-cat="' + c.id + '"' + (c.custom ? ' draggable="true"' : '') + '>' + (lvl && !(c.custom && c.sub) ? '' : tw(c.id, subs)) + icon(c, lvl) + '<span class="catL">' + escH(c.label.replace(/^▸ /, '')) + '</span>' + (li && lHave < li.length ? badge(c.id, lHave, li.length) : ce && ce.length ? badge(c.id, ceHave, ce.length) : '<b>' + n + '</b>' /* FI3: eine Zahl */) + '</button>'; };
  const langRow = (id, label, sub, subs) => { const it = setItems(id); const have = it.filter((g) => !g.missing).length; const L0 = sub ? null : LANGS.find((x) => 'lang:' + x.id === id); const ic = L0 ? '<i class="catIc">' + escH(([...((L0.sub[0] || {}).chars || '')].find((ch) => /\p{Lu}/u.test(ch)) || L0.label[0])) + '</i>' : ''; return '<button class="cat' + (sub ? ' sub' : '') + on(id) + '" data-cat="' + id + '">' + (sub ? '' : tw(id, subs || [])) + ic + '<span>' + label + '</span>' + badge(id, have, it.length) + '</button>'; };
  const hidL = app.settings.hiddenLangs || [];
  for (const c of CATS) {
    if (c.group === 'Filters' && grp !== 'Filters' && grp !== 'Languages') { html += '<div class="catHead">Languages<button class="catPlus" data-langplus title="Show or hide scripts in the sidebar">+</button></div>'; for (const L of LANGS) { if (hidL.includes(L.id)) continue; if (L.other && !hidL.length && !setItems('lang:' + L.id).some((g) => !g.missing) && !(app.settings.shownLangs || []).includes(L.id)) continue; const subs = L.sub.map((sb) => 'lang:' + L.id + '/' + sb.id); html += langRow('lang:' + L.id, L.label, false, subs); if (isOpen('lang:' + L.id, subs)) for (const sb of L.sub) html += langRow('lang:' + L.id + '/' + sb.id, sb.label, true); } grp = 'Languages'; }
    if (c.group && c.group !== grp) { grp = c.group; html += '<div class="catHead">' + grp + '</div>'; }
    html += row(c, 0); if (!c.group && !grp && c.id === 'all') html += '<div class="catHead">Categories</div>'; /* C1: „All“ steht über der Überschrift */ /* Ordner in Ordnern (Handbuch „Managing Filters“): tiefer eingerückt */
    const subRows = (cc, lvl) => { if (cc.sub && isOpen(cc.id, cc.sub.map((s) => s.id))) for (const s of cc.sub) if (count(s.id) || s.custom || s.groupsPlist) { const h = row(s, lvl); html += lvl > 1 ? h.replace('<button class="cat', '<button style="padding-left:' + (lvl * 14) + 'px" class="cat') : h; if (s.custom && s.sub) subRows(s, lvl + 1); } };
    subRows(c, 1);
  }
  box.innerHTML = html;
  box.tabIndex = -1;
  box.onclick = (e) => {
    const t = e.target.closest('[data-tw]'); if (t) { e.stopPropagation(); const o = (app.settings.catOpen ||= {}); o[t.dataset.tw] = !t.classList.contains('open'); if (!o[t.dataset.tw]) { delete o[t.dataset.tw]; const kids = [...box.querySelectorAll('[data-cat]')].map((x) => x.dataset.cat).filter((x) => x.startsWith(t.dataset.tw + '/') || (parentOf(x) || {}).id === t.dataset.tw); if (kids.some((k) => selCats().includes(k))) { app.settings.category = t.dataset.tw; app.settings.catMulti = []; } } saveSettings(); refresh(); return; }
    const lp = e.target.closest('[data-langplus]'); if (lp) { e.stopPropagation(); langMenu(lp); return; }
    /* L9: der Badge hat keinen eigenen Klick (wie Glyphs); die Liste der fehlenden Glyphen kommt per Rechtsklick (C16) */
    const b = e.target.closest('[data-cat]'); if (!b) return; const id = b.dataset.cat; box.focus({ preventScroll: true });
    if (e.ctrlKey || e.metaKey) { let m = selCats().filter((x) => x !== 'all'); if (m.includes(id)) m = m.filter((x) => x !== id); else m.push(id); if (!m.length) m = ['all']; app.settings.category = m[0]; app.settings.catMulti = m.slice(1); }
    else if (e.shiftKey && catKind(id) === 'filter' && catKind(app.settings.category || 'all') === 'filter') { const rows = [...box.querySelectorAll('[data-cat]')].map((x) => x.dataset.cat).filter((x) => catKind(x) === 'filter'); const a = rows.indexOf(app.settings.category), z = rows.indexOf(id); const r = rows.slice(Math.min(a, z), Math.max(a, z) + 1); if (r.length) { app.settings.category = rows[a]; app.settings.catMulti = r.filter((x) => x !== rows[a]); } }
    else { if (e.detail > 1 && app.settings.category === id && !(app.settings.catMulti || []).length) return; app.settings.category = id; app.settings.catMulti = []; }
    saveSettings(); scroller.scrollTop = 0; refresh(); };
}

/* „+“ neben Languages: Schriften ein-/ausblenden (wie Glyphs) */
function langMenu(btn) {
  let m = document.getElementById('langMenu'); if (m) { m.remove(); return; } m = document.createElement('div'); m.id = 'langMenu'; m.className = 'feaPop cfMenu'; const r = btn.getBoundingClientRect(); m.style.left = r.left + 'px'; m.style.top = r.bottom + 4 + 'px';
  const hid = app.settings.hiddenLangs || [], shown = app.settings.shownLangs || [];
  const vis = (L) => !hid.includes(L.id) && (!L.other || shown.includes(L.id) || setItems('lang:' + L.id).some((g) => !g.missing));
  m.innerHTML = LANGS.map((L) => '<label class="chk"><input type="checkbox" data-lid="' + L.id + '"' + (vis(L) ? ' checked' : '') + '> ' + escH(L.label) + '</label>').join('');
  document.body.appendChild(m); const mr = m.getBoundingClientRect(); if (mr.bottom > innerHeight - 6) m.style.top = Math.max(6, innerHeight - 6 - mr.height) + 'px';
  m.onchange = (e) => { const id = e.target.dataset.lid; const H = new Set(app.settings.hiddenLangs || []), S = new Set(app.settings.shownLangs || []); if (e.target.checked) { H.delete(id); S.add(id); } else { H.add(id); S.delete(id); } app.settings.hiddenLangs = [...H]; app.settings.shownLangs = [...S]; saveSettings(); renderCats(); };
  setTimeout(() => document.addEventListener('mousedown', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('mousedown', off); } }), 0);
}

function layoutSecs() {
  let y = pad; secOf = new Array(list.length);
  secs.forEach((S, k) => { S.y = y; S.yi = y + headH; const rows = Math.ceil((S.end - S.start) / cols); S.y1 = S.yi + rows * (cell + labelH) + 10; y = S.y1; for (let i = S.start; i < S.end; i++) secOf[i] = k; });
  const sp = document.getElementById('fontSpacer'); if (sp) sp.style.height = (y + 24) + 'px';
}
function resize() {
  if (!scroller || !scroller.clientWidth) return;
  dpr = window.devicePixelRatio || 1; W = scroller.clientWidth; H = scroller.clientHeight;
  cell = app.settings.fontCellSize; labelH = cell <= 52 ? 0 : 18; /* Handbuch: kleinste Größe nur Umrisse, ohne Namen */ cols = Math.max(1, Math.floor((W - 16) / cell));
  if (!list.length && app.font.glyphs.length) computeList();
  layoutSecs();
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  draw();
}
const pad = 8;
function cellRect(idx) { const S = secs[secOf[idx]]; const j = idx - S.start; const r = Math.floor(j / cols), c = j % cols; const cw = (W - pad * 2) / cols; return { x: pad + c * cw, y: S.yi + r * (cell + labelH) - scroller.scrollTop, w: cw, h: cell + labelH }; }
export function draw() {
  if (!ctx || curTab().type !== 'font') return;
  queueMicrotask(() => { renderInfo(); updateCount(); }); /* Inspector folgt jeder Auswahländerung (Deselect All, Invert …) */
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  const p = app.font.project; const asc = p.ascender, desc = p.descender, upm = asc - desc;
  const m = app.master;
  const top = scroller.scrollTop, bot = top + H;
  const vis = []; for (const S of secs) { if (S.y1 < top || S.y > bot) continue; const r0 = Math.max(0, Math.floor((top - S.yi) / (cell + labelH))), r1 = Math.ceil((bot - S.yi) / (cell + labelH)) + 1; for (let k = S.start + r0 * cols; k < Math.min(S.end, S.start + r1 * cols); k++) vis.push(k); }
  for (const k of vis) {
    const g = list[k]; const r = cellRect(k); const sel = app.fontSel.has(g.name); const col = colorOf(g);
    ctx.fillStyle = sel ? '#e3ecfb' : '#fff'; ctx.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    if (col) { ctx.globalAlpha = sel ? 0.18 : 0.26; ctx.fillStyle = col[2]; ctx.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2); ctx.globalAlpha = 1; }
    { const LCc = g.layers[app.master] && g.layers[app.master].color; const lc = LCc == null ? null : Array.isArray(LCc) ? 'rgba(' + LCc.slice(0, 3).join(',') + ',1)' : (COLORS[+LCc] || [])[2]; /* Handbuch B67: Ebenenfarbe in der rechten Zellhälfte */
      if (lc) { ctx.globalAlpha = sel ? 0.18 : 0.26; ctx.fillStyle = lc; ctx.fillRect(r.x + r.w / 2, r.y + 1, r.w / 2 - 1, r.h - 2); ctx.globalAlpha = 1; } }
    if (g.missing) ctx.setLineDash([3, 3]);
    ctx.strokeStyle = sel ? '#2f6fdf' : g.missing ? '#c0c6d1' : '#d7e0f0'; ctx.lineWidth = 1; ctx.strokeRect(Math.round(r.x) + 0.5, Math.round(r.y) + 0.5, Math.round(r.w) - 1, r.h - 1); ctx.setLineDash([]);
    // Glyphe
    const L = g.layers[m]; const paths = app.font.flatPaths(g.name, m);
    const s = (cell - 14) / upm; const w = (L ? L.width : 600) * s; const ox = r.x + (r.w - w) / 2, oy = r.y + 7 + asc * s;
    if (tileUnderHooks.length && !g.missing) { ctx.save(); ctx.beginPath(); ctx.rect(r.x + 1, r.y + 1, r.w - 2, cell - 1); ctx.clip(); for (const fn of tileUnderHooks) { try { fn(ctx, g, (q) => [ox + q[0] * s, oy - q[1] * s], s, r, paths.length > 0); } catch (e) { /* */ } } ctx.restore(); }
    if (paths.length) {
      ctx.beginPath(); for (const Pp of paths) tracePath(ctx, Pp, (q) => [ox + q[0] * s, oy - q[1] * s]); ctx.fillStyle = !isExported(g) ? '#8d939e' : '#17171a'; ctx.fill('nonzero');
    } else if (g.unicode != null) { // Platzhalter wie ein Schatten
      ctx.fillStyle = g.missing ? '#d9dfe9' : '#c9cfda'; ctx.font = Math.round(cell * 0.55) + 'px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      try { ctx.fillText(String.fromCodePoint(g.unicode), r.x + r.w / 2, oy); } catch (e) { /* */ }
    }
    /* veraltete Metrik-Schlüssel: Warndreieck oben rechts wie Glyphs */
    if (!g.missing && (g.keys || Object.values(g.layers || {}).some((Lx) => Lx && Lx.keys)) && staleSides(app.font, g.name, m).length) { const tx = r.x + r.w - 13, ty = r.y + 5; ctx.beginPath(); ctx.moveTo(tx + 5, ty); ctx.lineTo(tx + 10, ty + 9); ctx.lineTo(tx, ty + 9); ctx.closePath(); ctx.fillStyle = '#f2b233'; ctx.fill(); ctx.fillStyle = '#5a3d00'; ctx.fillRect(tx + 4.4, ty + 3, 1.2, 3.4); ctx.fillRect(tx + 4.4, ty + 7, 1.2, 1.2); }
    if (!g.missing && isIncompat(g)) { ctx.fillStyle = 'rgba(214,60,60,0.9)'; ctx.beginPath(); ctx.moveTo(r.x + 1, r.y + 1); ctx.lineTo(r.x + 13, r.y + 1); ctx.lineTo(r.x + 1, r.y + 13); ctx.closePath(); ctx.fill(); } /* Master nicht kompatibel: rote Ecke wie Glyphs */
    // Name
    ctx.fillStyle = sel ? '#1f4fa8' : g.missing ? '#9ba1ac' : '#545962'; ctx.font = '11px system-ui, "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let nm = g.name; const maxW = r.w - 8; while (ctx.measureText(nm).width > maxW && nm.length > 2) nm = nm.slice(0, -2) + '…';
    if (labelH) ctx.fillText(nm, r.x + r.w / 2, r.y + cell + labelH / 2 - 2);
    for (const fn of tileHooks) { try { fn(ctx, g, r, cell, sel); } catch (e) { /* */ } }
    ctx.strokeStyle = sel ? '#bcd0f3' : '#e2eaf8'; ctx.beginPath(); ctx.moveTo(r.x + 1, Math.round(r.y + cell) + 0.5); ctx.lineTo(r.x + r.w - 1, Math.round(r.y + cell) + 0.5); ctx.stroke();
  }
  // Überschriften (die aktuelle bleibt oben stehen)
  for (const S of secs) { if (S.y1 < top || S.y > bot) continue; let hy = S.y - top; const sticky = hy < 0; if (sticky) hy = Math.min(0, S.y1 - top - headH);
    if (sticky || hy < H) { ctx.fillStyle = 'rgba(241,245,252,0.96)'; ctx.fillRect(0, hy, W, headH);
      ctx.fillStyle = '#222831'; ctx.font = '600 13px system-ui, "Segoe UI", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(S.label, pad + 4, hy + headH / 2 + 1);
      const lw = ctx.measureText(S.label).width; ctx.fillStyle = '#7c828d'; ctx.font = '12px system-ui, "Segoe UI", sans-serif'; ctx.fillText(String(S.end - S.start), pad + 12 + lw, hy + headH / 2 + 1);
      ctx.strokeStyle = '#d6dce6'; ctx.beginPath(); ctx.moveTo(pad, Math.round(hy + headH - 6) + 0.5); ctx.lineTo(W - pad, Math.round(hy + headH - 6) + 0.5); ctx.stroke(); } }
  if (!list.length) { ctx.fillStyle = '#7c828d'; ctx.font = '13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('No glyphs found.', W / 2, 60); }
}
export function glyphAt(e) { return at(e); }
if (typeof window !== 'undefined') window.__ffFV = { visibleNames: () => list.map((g) => g.name) };
function at(e) { const r = cv.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top + scroller.scrollTop; const S = secs.find((S) => y >= S.yi && y < S.y1); if (!S) return null; const cw = (W - pad * 2) / cols; const c = Math.floor((x - pad) / cw), row = Math.floor((y - S.yi) / (cell + labelH)); if (c < 0 || c >= cols || row < 0) return null; const i = S.start + row * cols + c; return i < S.end ? list[i] : null; }
/* Klick auf den Namen unter der bereits gewählten Zelle: Name direkt bearbeiten (wie Glyphs) */
function nameEdit(g) {
  const idx = list.indexOf(g); if (idx < 0) return; const r = cellRect(idx); const cr = cv.getBoundingClientRect();
  const inp = document.createElement('input'); inp.className = 'cellRename'; inp.value = g.name; inp.spellcheck = false;
  Object.assign(inp.style, { left: cr.left + r.x + 2 + 'px', top: cr.top + r.y + r.h - labelH - 1 + 'px', width: r.w - 4 + 'px', height: labelH + 2 + 'px' });
  document.body.appendChild(inp); inp.focus(); inp.select(); let done = false;
  const fin = (ok) => { if (done) return; done = true; const v = inp.value.trim(); inp.remove(); if (ok && v && v !== g.name && window.__ff && window.__ff.renameGlyph) { window.__ff.renameGlyph(g.name, v); app.fontSel = new Set([v]); refresh(); } };
  inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') fin(true); if (e.key === 'Escape') fin(false); });
  inp.addEventListener('blur', () => fin(true));
}
function onDown(e) {
  { const g0 = at(e); if (g0 && e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.detail === 1 && !g0.missing) { const r = cellRect(list.indexOf(g0)); const cy = e.clientY - cv.getBoundingClientRect().top; if (cy > r.y + r.h - labelH) { /* R9: ein Klick auf den Namen bearbeitet ihn direkt (wählt die Zelle mit) */ if (!(app.fontSel.size === 1 && app.fontSel.has(g0.name))) { app.fontSel = new Set([g0.name]); anchor = list.indexOf(g0); changed('sel'); } clearTimeout(onDown.nt); onDown.nt = setTimeout(() => nameEdit(g0), 350); return; } } }
  const g = at(e); if (!g) { if (!e.shiftKey && !e.ctrlKey) { app.fontSel.clear(); computeList(); draw(); } return; }
  if (e.shiftKey && anchor != null) { clearTimeout(onDown.t); const a = list.findIndex((x) => x.name === anchor), b = list.indexOf(g); const [lo, hi] = a < b ? [a, b] : [b, a]; if (!e.ctrlKey) app.fontSel.clear(); for (let k = lo; k <= hi; k++) app.fontSel.add(list[k].name); }
  else if (e.ctrlKey || e.metaKey) { clearTimeout(onDown.t); /* späteres Einzelwählen eines vorigen Klicks verwerfen */ if (app.fontSel.has(g.name)) app.fontSel.delete(g.name); else app.fontSel.add(g.name); anchor = g.name; }
  else if (e.button === 0 && app.fontSel.size > 1 && app.fontSel.has(g.name)) { /* Klick in eine Mehrfachauswahl: erst einzeln wählen, wenn kein Doppelklick folgt (Doppelklick öffnet die ganze Auswahl, wie Glyphs) */
    anchor = g.name; clearTimeout(onDown.t); if (e.detail >= 2) return; const nm = g.name; onDown.t = setTimeout(() => { if (onDown.dbl) { onDown.dbl = false; return; } app.fontSel = new Set([nm]); computeList(); draw(); renderInfo(); window.dispatchEvent(new CustomEvent('ff-fontsel')); }, 320); return; }
  else if (!(e.button === 2 && app.fontSel.has(g.name))) { app.fontSel = new Set([g.name]); anchor = g.name; }
  computeList(); draw(); renderInfo(); window.dispatchEvent(new CustomEvent('ff-fontsel'));
}
function onDbl(e) { clearTimeout(onDown.t); clearTimeout(onDown.nt); onDown.dbl = false; const g = at(e); if (!g) return; if (g.missing) { addMissing([g.name]); return; } openSelected(e.ctrlKey || e.metaKey); }
function addMissing(names) { const n2 = names.filter((n) => !app.font.glyph(n)); if (!n2.length) return; editFont('Add Glyphs', (f) => { for (const n of n2) f.addGlyph(n); }); toast(n2.length === 1 ? 'Glyph “' + n2[0] + '” added.' : n2.length + ' glyphs added.', 'ok'); refresh(); }
export function openSelected(newTab) { const names = list.filter((g) => app.fontSel.has(g.name)).map((g) => g.name); if (names.length) window.dispatchEvent(new CustomEvent('ff-open', { detail: { names, newTab } })); }
let shiftRun = null;
export function fontKey(e) {
  if (!list.length) return false;
  const cur = list.findIndex((g) => g.name === anchor); const go = (d) => { let i = cur < 0 ? 0 : Math.max(0, Math.min(list.length - 1, cur + d)); const g = list[i]; if (e.shiftKey) { /* wie macOS: Umschalt+Pfeil erweitert vom Ausgangspunkt aus, zurück verkleinert wieder */ if (!shiftRun || shiftRun.cursor !== anchor) shiftRun = { pivot: cur < 0 ? i : cur, base: new Set(app.fontSel) }; const a = Math.min(shiftRun.pivot, i), b = Math.max(shiftRun.pivot, i); const S = new Set(shiftRun.base); for (let k = 0; k < list.length; k++) if (k >= a && k <= b) S.add(list[k].name); else if (!shiftRun.base.has(list[k].name)) S.delete(list[k].name); app.fontSel = S; shiftRun.cursor = g.name; } else { shiftRun = null; app.fontSel = new Set([g.name]); } anchor = g.name; scrollTo(i); computeList(); draw(); window.dispatchEvent(new CustomEvent('ff-fontsel')); };
  if (e.key === 'ArrowRight') { go(1); return true; } if (e.key === 'ArrowLeft') { go(-1); return true; }
  // hoch/runter: nächste Zeile in derselben Spalte, auch über Überschriften hinweg
  const vert = (dir) => { if (cur < 0) return go(0); const R = cellRect(cur); let best = -1, by = null, bd = 1e9;
    for (let i = cur + dir; i >= 0 && i < list.length; i += dir) { const r = cellRect(i); if (r.y === R.y) continue; if (by == null) by = r.y; if (r.y !== by) break; const d = Math.abs(r.x - R.x); if (d < bd) { bd = d; best = i; } }
    if (best >= 0) go(best - cur); };
  if (e.key === 'ArrowDown') { vert(1); return true; } if (e.key === 'ArrowUp') { vert(-1); return true; }
  if (e.key === 'Enter') { openSelected(e.ctrlKey); return true; }
  // Tippen springt zum Zeichen (wie in Glyphs)
  if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) { const n = app.font.glyphForChar(e.key); const i = list.findIndex((g) => g.name === n); if (i >= 0) { app.fontSel = new Set([n]); anchor = n; scrollTo(i); computeList(); draw(); window.dispatchEvent(new CustomEvent('ff-fontsel')); } return true; }
  return false;
}
function scrollTo(i) { const r = cellRect(i); const y = r.y + scroller.scrollTop; if (y - headH < scroller.scrollTop) scroller.scrollTop = y - headH; else if (y + cell + labelH > scroller.scrollTop + H) scroller.scrollTop = y + cell + labelH - H; }
export function glyphAtPoint(e) { const g = at(e); return g && !g.missing ? g.name : null; } /* Ablegen auf eine Zelle */
if (typeof window !== 'undefined') window.__ffGlyphAt = glyphAtPoint;
export function visibleNames() { return list.map((g) => g.name); }
export function selectAll() { app.fontSel = new Set(list.map((g) => g.name)); computeList(); draw(); }

// ---- Glyph-Info unten links (wie Glyphs): Name, Unicode, Abstände, Gruppen, Export, Farbe, Notiz ----
const escH = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let infoSig = '';
const TAGS = (g) => { const t = g.extra && g.extra.tags; return (Array.isArray(t) ? t : t ? String(t).split(/[\s,]+/) : []).filter(Boolean).join(', '); };
const setTagsOn = (gs, v) => editFont('Tags', () => { const tags = [...new Set(v.split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean))].sort(); for (const g of gs) { if (tags.length) g.extra = { ...(g.extra || {}), tags }; else if (g.extra) { delete g.extra.tags; if (!Object.keys(g.extra).length) delete g.extra; } } });
export const infoTargets = new Set(); /* weitere Ziele, z. B. das Fenster „Selection Info“ */
const METIC = '<svg width="16" height="14" viewBox="0 0 16 14" aria-hidden="true"><path d="M2 1 V13 M14 1 V13" stroke="currentColor" stroke-width="1.3"/><path d="M5 11 L8 3 L11 11 M6.2 8 H9.8" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
function moreHTML(g, op, win) { const I = GW.glyphInfo(g.name) || {}; const X = g.extra || {};
  const o = (id, label, val, def, list) => '<label class="giF"><span>' + label + '</span><input data-gi="' + id + '" value="' + escH(val || '') + '" placeholder="' + escH(def || '–') + '" spellcheck="false"' + (list ? ' list="' + list + '"' : '') + '></label>';
  /* R23: Schreibrichtung und Häkchen vor dem Sortiernamen (gesetzt = eigener Name bleibt, sonst automatisch) */
  const dir = '<label class="giF"><span>Direction</span><select data-gi="direction">' + [['', 'Default' + (I.direction ? ' (' + I.direction + ')' : '')], ['LTR', 'Left to Right'], ['RTL', 'Right to Left'], ['BIDI', 'Bidirectional']].map(([v, l]) => '<option value="' + v + '"' + ((X.direction || '') === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>';
  const sk = '<label class="giF"><span>Sort Name</span><span class="giSortRow"><input type="checkbox" data-gi-sortkeep title="Keep this sort name (otherwise it follows the glyph data)"' + (X.sortNameKeep ? ' checked' : '') + '><input data-gi="sortName" value="' + escH(X.sortName || '') + '" placeholder="' + escH(I.sortName || g.name) + '" spellcheck="false"></span></label>';
  return '<details class="giMore"' + (op ? ' open' : '') + '><summary>More</summary>' + o('productionName', 'Production Name', X.productionName, I.production || g.name) + '<div class="giRow">' + o('script', 'Script', X.script, I.script) + o('category', 'Category', X.category, I.category, 'giCats') + '</div><div class="giRow">' + o('subCategory', 'Subcategory', X.subCategory, I.subCategory, 'giSubs') + o('case', 'Case', X.case, I.case, 'giCases') + '</div><div class="giRow">' + dir + sk + '</div>' +
    '<datalist id="giCats">' + ['Letter', 'Number', 'Punctuation', 'Symbol', 'Mark', 'Separator', 'Other'].map((x) => '<option value="' + x + '">').join('') + '</datalist><datalist id="giSubs">' + ['Uppercase', 'Lowercase', 'Smallcaps', 'Ligature', 'Nonspacing', 'Spacing', 'Modifier', 'Decimal Digit', 'Fraction', 'Currency', 'Math', 'Arrow', 'Space', 'Conjunct', 'Halfform'].map((x) => '<option value="' + x + '">').join('') + '</datalist><datalist id="giCases">' + ['upper', 'lower', 'smallCaps', 'minor', 'none'].map((x) => '<option value="' + x + '">').join('') + '</datalist></details>'; }
export function renderInfo(force, target) {
  if (!target) for (const t of infoTargets) if (t.isConnected && !t.closest('[hidden]')) renderInfo(force, t);
  const box = target || document.getElementById('fontInfo'); if (!box) return; const win = !!target; /* win: Fenster „Selection Info“ (Edit › Info for Selection) */
  const names = [...app.fontSel]; const sig = names.join('\u0001') + '|' + app.master + '|' + app.font.glyphs.length + '|' + app.font.rev;
  if (!force && sig === (win ? box.dataset.sig : infoSig)) return; if (win) box.dataset.sig = sig; else infoSig = sig;
  if (document.activeElement && box.contains(document.activeElement) && !force) return;
  if (!names.length) { box.innerHTML = win ? '<div class="giNote">No glyphs selected.</div>' : ''; box.hidden = !win; return; } box.hidden = win ? false : app.settings.fontInfoPanel === false; /* Inspector ein/aus (View › Show Info) */
  const gs = names.map((n) => app.font.glyph(n)).filter(Boolean); const miss = names.filter((n) => !app.font.glyph(n));
  /* I12: × zuerst, dann die 12 Farben in zwei Reihen (wie Glyphs) */
  const dots = (cur) => '<div class="giColors"><button data-gi-color="" title="No color" class="none' + (!cur ? ' on' : '') + '">×</button>' + COLORS.map((c, i) => '<button data-gi-color="' + c[0] + '" title="' + c[1] + '" style="--c:' + c[2] + '" class="' + (cur === c[0] ? 'on' : '') + '"></button>').join('') + '</div>';
  /* I16: Tags als blaue Kapseln; Komma oder Return legt einen Tag an */
  const tagBox = (val) => { const ts = String(val || '').split(/\s*,\s*/).filter(Boolean); return '<div class="giTags" title="Tags: type and press Return or comma">' + ts.map((t) => '<span class="giTag">' + escH(t) + '<button data-gi-untag="' + escH(t) + '" title="Remove tag">×</button></span>').join('') + '<input data-gi-tagin placeholder="' + (ts.length ? '' : 'Tags') + '" spellcheck="false"><input type="hidden" data-gi="tags" value="' + escH(ts.join(', ')) + '"></div>'; };
  if (!gs.length) { box.innerHTML = '<div class="giHead">' + (miss.length === 1 ? escH(miss[0]) : miss.length + ' glyphs') + '</div><div class="giNote">Not in the font yet.</div><button class="btn primary giAdd" data-gi-add>Add ' + (miss.length === 1 ? 'Glyph' : miss.length + ' Glyphs') + '</button>'; bindInfo(box, gs, miss); return; }
  if (gs.length > 1) {
    const ex = gs.every(isExported), exMixed = !ex && gs.some(isExported); const c0 = colorOf(gs[0]); const same = gs.every((g) => colorOf(g) === c0);
    // wie Glyphs: gemeinsame Werte zeigen, verschiedene als „Multiple Values“; eine Eingabe gilt für alle gewählten Glyphen
    const m = app.master; const fmt = (v) => (v == null ? '' : Math.round(v * 10) / 10);
    const valOf = (g, k) => { const L = g.layers[m]; const b = app.font.bounds(g.name, m); const v = k === 'width' ? (L ? L.width : null) : !b ? null : k === 'lsb' ? b.xMin : L.width - b.xMax; const key = shownKey(app.font, g.name, m, k); return key || fmt(v); };
    const common = (fn) => { const v0 = fn(gs[0]); return gs.every((g) => fn(g) === v0) ? v0 : null; };
    const f = (id, label, val) => '<label class="giF"><span>' + label + '</span><input data-gi="' + id + '" value="' + escH(val == null ? '' : val) + '" placeholder="' + (val == null ? 'Multiple Values' : '–') + '" spellcheck="false"></label>';
    box.innerHTML = '<div class="giHead">' + gs.length + ' glyphs selected</div>' +
      /* I22: Name und Unicode bleiben stehen (Multiple Values) */ '<input class="giName giTopName" disabled placeholder="Multiple Values" title="Glyph names (select one glyph to rename)"><div class="giUniRow"><input disabled placeholder="Multiple Values" title="Unicode values"></div>' +
      '<div class="giRow three">' + f('lsb', 'LSB', common((g) => valOf(g, 'lsb'))) + f('width', 'Width', common((g) => valOf(g, 'width'))) + f('rsb', 'RSB', common((g) => valOf(g, 'rsb'))) + '</div>' +
      '<div class="giRow">' + f('leftGroup', 'Left Group', common((g) => g.leftGroup || '')) + f('rightGroup', 'Right Group', common((g) => g.rightGroup || '')) + '</div>' +
      tagBox(common((g) => TAGS(g)) || '') +
      '<details class="giMore"' + (app.settings.giMore || win ? ' open' : '') + '><summary>More</summary>' + f('productionName', 'Production Name', common((g) => (g.extra && g.extra.productionName) || '')) + '<div class="giRow">' + f('script', 'Script', common((g) => (g.extra && g.extra.script) || '')) + f('case', 'Case', common((g) => (g.extra && g.extra.case) || '')) + '</div><div class="giRow">' + f('category', 'Category', common((g) => (g.extra && g.extra.category) || '')) + f('subCategory', 'Subcategory', common((g) => (g.extra && g.extra.subCategory) || '')) + '</div>' + f('sortName', 'Sort Name', common((g) => (g.extra && g.extra.sortName) || '')) + '</details>' +
      '<label class="chk giEx"><input type="checkbox" data-gi-export' + (ex ? ' checked' : '') + '> Export</label>' + dots(same && c0 ? c0[0] : '') + (miss.length ? '<button class="btn giAdd" data-gi-add>Add ' + miss.length + ' missing</button>' : '');
    if (exMixed) box.querySelector('[data-gi-export]').indeterminate = true; bindInfo(box, gs, miss); return;
  }
  const g = gs[0]; const m = app.master; const L = g.layers[m]; const b = app.font.bounds(g.name, m); const fmt = (v) => (v == null ? '' : Math.round(v * 10) / 10);
  const lsb = b ? b.xMin : null, rsb = b && L ? L.width - b.xMax : null; const c = colorOf(g); const kv = (k, v) => { const key = shownKey(app.font, g.name, m, k); return key ? key + ' (' + fmt(v) + ')' : fmt(v); }; // Schlüssel + Ergebnis wie im Glyphs-Video
  const f = (id, label, val, opts = '') => '<label class="giF"><span>' + label + '</span><input data-gi="' + id + '" value="' + escH(val) + '" spellcheck="false" ' + opts + '></label>';
  const op = app.settings.giMore || win;
  /* I1/I18: Name oben ohne Beschriftung, darunter Unicode mit Pfeil, der Production Name, Script, Category, Subcategory (und Case, Richtung, Sort Name) aufklappt */
  box.innerHTML = '<input data-gi="name" class="giName giTopName" value="' + escH(g.name) + '" spellcheck="false" title="Glyph name">' +
    '<div class="giUniRow"><button class="giDisc' + (op ? ' open' : '') + '" data-gi-disc title="Show production name, script, category and subcategory">' + TW + '</button><input data-gi="unicode" value="' + escH(uniText(g)) + '" placeholder="Unicode" spellcheck="false" title="Unicode value(s)"></div>' + moreHTML(g, op, win) +
    (app.settings.giVert ? (() => { const V = vertOf(g.name, m, b); return '<div class="giRow three giVert">' + f('tsb', 'TSB', fmt(V.tsb), b ? '' : 'disabled') + f('vorigin', 'Origin', fmt(V.vo)) + f('bsb', 'BSB', fmt(V.bsb), b ? '' : 'disabled') + '<button class="giMetSw" data-gi-metsw title="Show horizontal metrics (LSB, width, RSB)">⇆</button></div><div class="giRow giVert"><span></span>' + f('vwidth', 'Height', fmt(V.adv)) + '<span></span></div>'; })()
      : /* I3: LSB links und RSB rechts vom Metrik-Symbol, Breite darunter */ '<div class="giMetRow"><input data-gi="lsb" value="' + escH(kv('lsb', lsb)) + '" title="Left sidebearing"' + (b ? '' : ' disabled') + ' spellcheck="false"><button class="giMetSw giMetIc" data-gi-metsw title="Metrics (click: vertical metrics TSB, BSB, origin and height)">' + METIC + '</button><input data-gi="rsb" value="' + escH(kv('rsb', rsb)) + '" title="Right sidebearing"' + (b ? '' : ' disabled') + ' spellcheck="false"></div><div class="giMetW"><input data-gi="width" value="' + escH(kv('width', L ? L.width : null)) + '" title="Width" spellcheck="false"></div>') +
    '<div class="giRow">' + f('leftGroup', 'Left Group', g.leftGroup || '', 'placeholder="–"') + f('rightGroup', 'Right Group', g.rightGroup || '', 'placeholder="–"') + '</div>' +
    '<label class="chk giEx"><input type="checkbox" data-gi-export' + (isExported(g) ? ' checked' : '') + '> Export</label>' + dots(c ? c[0] : '') +
    tagBox(TAGS(g)) +
    '<label class="giF wide"><span>Note</span><textarea data-gi="note" rows="2" placeholder="–">' + escH((g.extra && g.extra.note) || '') + '</textarea></label>';
  bindInfo(box, gs, miss);
}
/* senkrechte Metrik (Handbuch „Metrics“: TSB, BSB, vertical origin, vertical width) – Oberkante = Oberlänge − Ursprung */
export function vertOf(name, m, b) { const p = app.font.project; const L = app.font.layer(name, m); const adv = L && L.vertWidth != null && L.vertWidth !== '' ? +L.vertWidth : p.ascender - p.descender; const vo = L && L.vertOrigin != null && L.vertOrigin !== '' ? +L.vertOrigin : 0;
  const top = p.ascender - vo, bot = top - adv; b = b === undefined ? app.font.bounds(name, m) : b; return { adv, vo, top, bot, tsb: b ? top - b.yMax : null, bsb: b ? b.yMin - bot : null }; }
export function setVert(name, m, k, n) { const p = app.font.project; editFont(k === 'tsb' ? 'Top Sidebearing' : k === 'bsb' ? 'Bottom Sidebearing' : k === 'vorigin' ? 'Vertical Origin' : 'Vertical Width', (f) => { const L = f.layer(name, m); if (!L) return; const V = vertOf(name, m); const b = f.bounds(name, m);
  if (k === 'vorigin') L.vertOrigin = n; else if (k === 'vwidth') L.vertWidth = n;
  else if (k === 'tsb' && b) { L.vertOrigin = Math.round((p.ascender - (b.yMax + n)) * 100) / 100; }
  else if (k === 'bsb' && b) { L.vertWidth = Math.round((V.top - (b.yMin - n)) * 100) / 100; }
  if (L.vertOrigin === 0) delete L.vertOrigin; if (L.vertWidth === p.ascender - p.descender) delete L.vertWidth; }); }
function bindInfo(box, gs, miss) {
  { const d = box.querySelector('.giMore'); if (d) d.ontoggle = () => { app.settings.giMore = d.open; saveSettings(); }; }
  box.onclick = (e) => { const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.giMetsw != null) { app.settings.giVert = !app.settings.giVert; saveSettings(); renderInfo(true); return; }
    if (t.dataset.giDisc != null) { app.settings.giMore = !app.settings.giMore; saveSettings(); renderInfo(true); return; }
    if (t.dataset.giUntag != null) { const ts = TAGS(gs[0]).split(/\s*,\s*/).filter((x) => x && x !== t.dataset.giUntag); setTagsOn(gs, ts.join(', ')); draw(); renderInfo(true); return; }
    if (t.dataset.giAdd != null) { addMissing(miss); return; }
    if (t.dataset.giVert != null) { app.settings.giVert = !app.settings.giVert; saveSettings(); renderInfo(true); return; }
    if (t.dataset.giColor != null && e.altKey) { const v = t.dataset.giColor; const ci = COLORS.findIndex((c) => c[0] === v); editFont('Layer Color', (f) => { for (const g of gs) { const L = f.layer(g.name, app.master); if (!L) continue; if (ci >= 0) L.color = ci; else delete L.color; } }); draw(); renderInfo(true); return; } /* Alt-Klick: Farbe der aktuellen Ebene (wie Glyphs) */
    if (t.dataset.giColor != null) { const v = t.dataset.giColor; editFont('Color Label', () => { for (const g of gs) { if (v) g.extra = { ...(g.extra || {}), color: v }; else if (g.extra) { delete g.extra.color; if (!Object.keys(g.extra).length) delete g.extra; } } }); draw(); renderInfo(true); }
  };
  box.oninput = (e) => { const t = e.target; if (t.dataset.giTagin == null || !/,/.test(t.value)) return; addTag(t); };
  const addTag = (t) => { const nv = t.value.split(',').map((x) => x.trim()).filter(Boolean); if (!nv.length) { t.value = ''; return; } const cur = (box.querySelector('[data-gi="tags"]') || {}).value || ''; const all = [...new Set(cur.split(/\s*,\s*/).filter(Boolean).concat(nv))]; setTagsOn(gs, all.join(', ')); draw(); renderInfo(true); const ni = box.querySelector('[data-gi-tagin]'); if (ni) ni.focus(); };
  box.__addTag = addTag;
  box.onchange = (e) => { const t = e.target; if (t.dataset.giTagin != null) { addTag(t); return; }
    if (t.dataset.giSortkeep != null) { editFont('Glyph Info', () => { for (const g of gs) { if (t.checked) g.extra = { ...(g.extra || {}), sortNameKeep: 1 }; else if (g.extra) { delete g.extra.sortNameKeep; if (!Object.keys(g.extra).length) delete g.extra; } } }); return; }
    if (t.dataset.giExport != null) { editFont('Export', () => { for (const g of gs) setExported(g, t.checked); }); refresh(); return; }
    const k = t.dataset.gi; if (!k) return; const v = t.value.trim();
    if (gs.length > 1) { // Mehrfachauswahl: Gruppen und Metriken (auch Schlüssel wie =O) für alle
      if (k === 'tags') { setTagsOn(gs, v); draw(); renderInfo(true); return; }
      if (['productionName', 'script', 'category', 'subCategory', 'case', 'sortName'].includes(k)) { editFont('Glyph Info', () => { for (const g of gs) { if (v) g.extra = { ...(g.extra || {}), [k]: v }; else if (g.extra) { delete g.extra[k]; if (!Object.keys(g.extra).length) delete g.extra; } } }); refresh(); return; }
      if ((k === 'leftGroup' || k === 'rightGroup') && groupNameError(v)) { toast(groupNameError(v), 'err'); renderInfo(true); return; }
      if (k === 'leftGroup' || k === 'rightGroup') { editFont('Kerning Group', () => { for (const g of gs) { if (v) g[k] = v; else delete g[k]; } }); renderInfo(true); return; }
      if ((k === 'lsb' || k === 'rsb' || k === 'width') && v !== '') { editFont(k === 'width' ? 'Width' : k === 'lsb' ? 'Left Sidebearing' : 'Right Sidebearing', (f) => { for (const g of gs) applyMetricInput(f, g.name, app.master, k, v); }); draw(); }
      renderInfo(true); return; }
    const g = gs[0];
    if (k === 'name') { if (v && v !== g.name) { window.__ff.renameGlyph(g.name, v); app.fontSel = new Set([v]); refresh(); } return; }
    if (k === 'unicode') { const r = parseUniText(v, app.font, g); if (r.err) { toast(r.err, 'err'); renderInfo(true); return; } editFont('Unicode', () => { setUnicodes(g, r.list); }); refresh(); return; }
    if ((k === 'leftGroup' || k === 'rightGroup') && groupNameError(v)) { toast(groupNameError(v), 'err'); renderInfo(true); return; }
    if (k === 'leftGroup' || k === 'rightGroup') { editFont('Kerning Group', () => { g[k] = v; }); renderInfo(true); return; }
    if (['productionName', 'script', 'category', 'subCategory', 'case', 'sortName', 'direction'].includes(k)) { if (k === 'productionName' && v && !/^[A-Za-z0-9_.\-]+$/.test(v)) { toast('Production names may only use A–Z, a–z, 0–9, _ . and -.', 'err'); renderInfo(true); return; } editFont('Glyph Info', () => { if (v) g.extra = { ...(g.extra || {}), [k]: v }; else if (g.extra) { delete g.extra[k]; if (!Object.keys(g.extra).length) delete g.extra; } }); refresh(); return; }
    if (k === 'tags') { setTagsOn(gs, v); draw(); renderInfo(true); return; }
    if (k === 'note') { editFont('Note', () => { if (v) g.extra = { ...(g.extra || {}), note: t.value }; else if (g.extra) { delete g.extra.note; if (!Object.keys(g.extra).length) delete g.extra; } }); return; }
    if (['tsb', 'bsb', 'vorigin', 'vwidth'].includes(k)) { const n = parseFloat(v); if (v === '' || isNaN(n)) { renderInfo(true); return; } setVert(g.name, app.master, k, n); draw(); renderInfo(true); return; }
    if (k === 'lsb' || k === 'rsb' || k === 'width') { if (v === '') { renderInfo(true); return; } editFont(k === 'width' ? 'Width' : k === 'lsb' ? 'Left Sidebearing' : 'Right Sidebearing', (f) => applyMetricInput(f, g.name, app.master, k, v)); draw(); renderInfo(true); } // Zahl oder Schlüssel wie im Info-Feld
  };
  box.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' && e.target.dataset && e.target.dataset.giTagin != null) { e.preventDefault(); addTag(e.target); return; } if (e.key === 'Backspace' && e.target.dataset && e.target.dataset.giTagin != null && !e.target.value) { const last = box.querySelector('.giTag:last-of-type [data-gi-untag]'); if (last) last.click(); return; } if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); if (e.key === 'Escape') { renderInfo(true); e.target.blur && e.target.blur(); } };
}

// ---- Missing Glyphs: Liste mit Häkchen, „Generate“ legt an und baut Akzente aus Komponenten ----
/* Handbuch B157: Unterkategorien zeigen fehlende Glyphen (grauer Zähler / Häkchen), soweit Ductus sie aus den Schriften der Schrift ableiten kann:
   erwartet = alle Zeichen der Sprachen-Listen der vorhandenen Schriften, die zu dieser Unterkategorie gehören */
let ceCache = { key: '', map: new Map() };
export function catExpected(id) {
  if (!id || (!id.includes('/') && !CATS.some((c) => c.id === id && !c.group && id !== 'all')) || id.startsWith('lang:') || id.startsWith('cf')) return null; const key = app.font.glyphs.length + ':' + (app.font.rev || 0);
  if (ceCache.key !== key) ceCache = { key, map: new Map() }; if (ceCache.map.has(id)) return ceCache.map.get(id);
  const seen = new Set(); const out = [];
  for (const L of LANGS) { const it = setItems('lang:' + L.id) || []; if (!it.some((g) => !g.missing)) continue; for (const g of it) { if (seen.has(g.name)) continue; seen.add(g.name); if (matches(g, id)) out.push(g); } }
  for (const g of app.font.glyphs) if (!seen.has(g.name) && matches(g, id)) { seen.add(g.name); out.push(g); }
  const r = out.some((g) => g.missing) || out.length ? out : null; ceCache.map.set(id, r && r.some((g) => g.missing) ? r : r && r.length ? r : null); return ceCache.map.get(id);
}
export function showMissing(cat, anchorEl) {
  document.getElementById('ffMissing')?.remove(); const it = [customItems.has(cat) ? customItems.get(cat)() : null, setItems(cat), catExpected(cat)].find((x) => x && x.some((g) => g.missing)) || []; const miss = it.filter((g) => g.missing); if (!miss.length) return;
  const d = document.createElement('div'); d.id = 'ffMissing'; d.className = 'missPop'; d.tabIndex = -1;
  d.innerHTML = '<div class="missHead">Missing Glyphs <b>' + miss.length + '</b></div><div class="missList">' + miss.map((g) => '<label><input type="checkbox" checked value="' + escH(g.name) + '"><span class="ch">' + (g.unicode != null ? escH(String.fromCodePoint(g.unicode)) : '') + '</span>' + escH(g.name) + '</label>').join('') + '</div><div class="missActs"><button class="btn" data-ms="none">None</button><button class="btn" data-ms="cancel">Cancel</button><button class="btn primary" data-ms="gen">Generate</button></div>';
  document.body.appendChild(d); const r = anchorEl.getBoundingClientRect(); d.style.left = Math.round(r.right + 8) + 'px'; d.style.top = Math.max(8, Math.min(window.innerHeight - d.offsetHeight - 8, r.top - 20)) + 'px';
  const close = () => { d.remove(); document.removeEventListener('mousedown', out, true); }; const out = (e) => { if (!d.contains(e.target)) close(); }; setTimeout(() => document.addEventListener('mousedown', out, true), 0);
  d.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); };
  d.onclick = (e) => { const b = e.target.closest('[data-ms]'); if (!b) return; const a = b.dataset.ms;
    if (a === 'cancel') close(); if (a === 'none') { const all = [...d.querySelectorAll('input')]; const on = all.some((x) => !x.checked); all.forEach((x) => (x.checked = on)); b.textContent = on ? 'None' : 'All'; }
    if (a === 'gen') { const names = [...d.querySelectorAll('input:checked')].map((x) => x.value); close(); generateGlyphs(names); } };
  d.querySelector('[data-ms="gen"]').focus();
}
/* Bedien-Abgleich AG03: „uni00E4“ bekommt beim Anlegen den lesbaren Namen (adieresis), außer die Schrift nutzt Produktionsnamen */
const niceOf = (n) => { if (app.font.project.productionNames) return n; const m = /^uni([0-9A-F]{4,6})$/.exec(n) || /^u([0-9A-F]{5,6})$/.exec(n); if (!m) return n; const ch = String.fromCodePoint(parseInt(m[1], 16)); return GW.normalizeName(ch) || GW.glyphNameFor(ch) || n; };
export function generateGlyphs(names) {
  const n2 = [...new Set(names.map(niceOf))].filter((n) => !app.font.glyph(n)); if (!n2.length) return; let comp = 0;
  editFont('Generate Glyphs', (f) => { for (const n of n2) f.addGlyph(n); for (let pass = 0; pass < 2; pass++) for (const n of n2) { const L = f.layer(n, f.masters[0]); if (L.components.length || L.paths.length) continue; const r = buildComposite(f, n); if (r && !r.length) comp++; } });
  app.fontSel = new Set(n2); toast(n2.length + ' glyphs generated' + (comp ? ', ' + comp + ' built from components' : '') + '.', 'ok', 3500); refresh();
}
// Glyphe in der Übersicht zeigen und wählen (Rechtsklick › Show Glyph in Font View)
export function reveal(name) {
  app.fontSel = new Set([name]); anchor = name; computeList(); let i = list.findIndex((g) => g.name === name);
  if (i < 0) { app.settings.category = 'all'; const s = document.getElementById('fontSearch'); if (s) s.value = ''; refresh(); i = list.findIndex((g) => g.name === name); }
  requestAnimationFrame(() => { resize(); if (i >= 0) scrollTo(i); draw(); renderInfo(true); });
}
