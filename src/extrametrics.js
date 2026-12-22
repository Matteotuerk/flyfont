// Weitere Metriken wie in Glyphs: eigene Namen (z. B. „Accent Top“) oder Standard-Metriken mit Filter
// (z. B. x-Height für Kapitälchen mit „case == 3“). Schriftinfo › Masters › Other Metrics; in der Edit-Ansicht als Linien.
import { app, changed, hooks } from './app.js';
import * as GW from '../engine/fontbuilder.js';
import { predicateMatches, predicateError } from '../engine/predicate.js';

const TYPES = [['', 'Custom (named)'], ['ascender', 'Ascender'], ['cap height', 'Cap Height'], ['x-height', 'x-Height'], ['baseline', 'Baseline'], ['descender', 'Descender'], ['topHeight', 'Top Height'], ['midHeight', 'Middle Height'], ['bodyHeight', 'Body Height']];
const LINE_LABEL = { ascender: 'Ascender', 'cap height': 'Cap Height', 'x-height': 'x-Height', baseline: 'Baseline', descender: 'Descender' };
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function glyphProps(name) {
  const g = app.font && app.font.glyph(name); const I = GW.glyphInfo(name) || {}; const X = (g && g.extra) || {};
  const v = { name, category: X.category || I.category || '', subCategory: X.subCategory || I.subCategory || '', case: X.case || (/\.(sc|smcp|c2sc)(\.|$)/.test(name) ? 'smallCaps' : I.case) || '', script: X.script || I.script || '',
    unicode: g && g.unicode != null ? g.unicode.toString(16).toUpperCase().padStart(4, '0') : '', productionName: X.productionName || '', tags: X.tags || [], export: !(g && g.export === false),
    leftKerningGroup: (g && g.leftGroup) || '', rightKerningGroup: (g && g.rightGroup) || '', note: X.note || '', color: X.color ?? '' };
  return (k) => (k === 'glyphname' ? name : v[k]);
}
const valuesOf = (m) => (m.extraMetricValues = m.extraMetricValues || []);

// Linien für die Edit-Ansicht: gefilterte Standard-Metriken ersetzen die Linie, benannte kommen dazu
const STD_LABEL = { ascender: 'Ascender', capHeight: 'Cap Height', xHeight: 'x-Height', baseline: 'Baseline', descender: 'Descender' };
/* Kategorie-/Schriftnamen wie „letter“ und „Letter“ gleich behandeln (Dateien schreiben beides) */
const stdMatch = (f, get) => { if (predicateMatches(f, get)) return true; const lo = (k) => { const v = get(k); return typeof v === 'string' ? v.toLowerCase() : v; }; return predicateMatches(f.replace(/"([^"]*)"/g, (m0, x) => '"' + x.toLowerCase() + '"'), lo); };
function stdLines(out, glyphName) { /* Standardzeile mit Namen/Filter (Font Info › Masters): Name als Etikett, Linie nur in passenden Glyphen */
  const SM = (app.font && app.font.project.stdMetricMeta) || {}; if (!Object.keys(SM).length) return out; const get = glyphName ? glyphProps(glyphName) : null;
  return out.filter((l) => { const k = Object.keys(STD_LABEL).find((x) => STD_LABEL[x] === l.label); const me = k && SM[k]; if (!me) return true; if (me.hidden) return false; if (me.filter && !(get && stdMatch(me.filter, get))) return false; return true; })
    .map((l) => { const k = Object.keys(STD_LABEL).find((x) => STD_LABEL[x] === l.label); const me = k && SM[k]; return me && me.name ? { ...l, label: me.name } : l; });
}
function lines(out0, m, glyphName) {
  const out = stdLines(out0, glyphName);
  const p = app.font && app.font.project; const EX = (p && p.extraMetrics) || []; if (!EX.length || !m) return out;
  const vals = m.extraMetricValues || []; const get = glyphName ? glyphProps(glyphName) : null; const res = out.slice();
  EX.forEach((x, k) => {
    if (x.filter && !(get && predicateMatches(x.filter, get))) return;
    const v = vals[k] || {}; const y = +v.pos || 0, over = +v.over || 0;
    const std = !x.name && LINE_LABEL[x.type];
    if (std && x.filter) { const i = res.findIndex((l) => l.label === LINE_LABEL[x.type]); if (i >= 0) { res[i] = { ...res[i], y, over }; return; } }
    if (std && !x.filter) return; /* doppelte Standard-Metrik ohne Filter: steht schon oben */
    res.push({ label: x.name || (TYPES.find((t) => t[0] === x.type) || [0, x.type])[1], y, over, extra: true });
  });
  return res;
}

let rerender = () => {};
function sect(p, m, i) {
  const EX = p.extraMetrics || []; const vals = m.extraMetricValues || [];
  const typeSel = (k, cur) => '<select data-exm="' + k + ':type">' + TYPES.map(([t, n]) => '<option value="' + esc(t) + '"' + (t === (cur || '') ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>';
  return '<div class="fiSec"><h3>Other Metrics</h3><button class="pbtn add" data-exm-add title="Add a metric (for all masters)">+</button></div>' +
    (EX.length ? '<div class="fiTable exm"><div class="fiTh"><span>Type</span><span>Name</span><span>Filter</span><span>Position</span><span>Overshoot</span><span></span></div>' +
      EX.map((x, k) => { const v = vals[k] || {}; const err = x.filter ? predicateError(x.filter) : null;
        return '<div class="fiTr">' + typeSel(k, x.type) + '<input data-exm="' + k + ':name" value="' + esc(x.name || '') + '" placeholder="' + (x.type ? '' : 'Name') + '" spellcheck="false">' +
          '<input data-exm="' + k + ':filter" value="' + esc(x.filter || '') + '" placeholder="e.g. case == 3" spellcheck="false"' + (err ? ' class="bad" title="' + esc(err) + '"' : ' title="Only for glyphs that match, e.g. case == 3 (small caps) or name BEGINSWITH &quot;a&quot;"') + '>' +
          '<input data-exm="' + k + ':pos" value="' + esc(v.pos ?? '') + '" placeholder="0" inputmode="decimal"><input data-exm="' + k + ':over" value="' + esc(v.over ?? '') + '" placeholder="0" inputmode="decimal">' +
          '<button class="pbtn" data-exm-del="' + k + '" title="Remove this metric from all masters">−</button></div>'; }).join('') + '</div>'
      : '<div class="hint">Extra lines in Edit view, e.g. a height for accents, or an x-height only for small caps (Type x-Height, Filter case == 3).</div>');
}
function masterOf(e) { const inp = e.target.closest('.fiMain') && e.target.closest('.fiMain').querySelector('[data-m]'); const P = app.font.project; return inp ? P.masters[+inp.dataset.m] : P.masters[0]; }
/* Klick auf eine Standard-Metrik (Font Info › Masters): Typ, Name und Geltungsbereich wie in Glyphs 4 – eine Variante mit Filter wird als weitere Metrik angelegt */
const ZTYPE = { ascender: 'ascender', capHeight: 'cap height', xHeight: 'x-height', baseline: 'baseline', descender: 'descender' };
async function editStdMetric(k, e) {
  /* Handbuch: „Click the name of a metric to edit its category, name, and scope.“ – Name und Filter ändern die Zeile selbst */
  const { dialog } = await import('./main.js'); const p = app.font.project; const m = masterOf(e) || p.masters[0]; const SM = p.stdMetricMeta || {}; const me = SM[k] || {};
  const r = await dialog('Metric', '<label class="fl">Type<select id="emType">' + TYPES.map(([t, n]) => '<option value="' + esc(t) + '"' + (t === ZTYPE[k] ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select></label><label class="fl">Name<input id="emName" spellcheck="false" placeholder="(standard name)" value="' + esc(me.name || '') + '"></label><label class="fl">Filter<input id="emFilter" spellcheck="false" placeholder="e.g. case == 3 (small caps)" value="' + esc(me.filter || '') + '"></label><div class="hint">The filter limits the metric to matching glyphs; its line is hidden in all other glyphs.</div>', [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; const type = document.getElementById('emType').value, name = document.getElementById('emName').value.trim(), filter = document.getElementById('emFilter').value.trim();
  if (filter && predicateError(filter)) { const { toast } = await import('./app.js'); toast('Filter: ' + predicateError(filter), 'warn'); return; }
  const { editFont } = await import('./app.js');
  editFont('Edit Metric', () => { const S = (p.stdMetricMeta = Object.assign({}, p.stdMetricMeta || {}));
    if (type === ZTYPE[k]) { const x = Object.assign({}, S[k] || {}); if (name) x.name = name; else delete x.name; if (filter) x.filter = filter; else delete x.filter; if (Object.keys(x).length) S[k] = x; else delete S[k]; }
    else { /* andere Kategorie: die Zeile wird zu einer Metrik dieses Typs; der Standardwert bleibt nur intern erhalten */
      const x = {}; if (type) x.type = type; if (name) x.name = name; if (filter) x.filter = filter; if (!x.type && !x.name) x.name = 'Metric'; (p.extraMetrics = p.extraMetrics || []).push(x);
      for (const mm of p.masters) { const V = valuesOf(mm); while (V.length < p.extraMetrics.length) V.push({}); V[p.extraMetrics.length - 1] = { pos: +(mm[k] ?? p[k] ?? 0) || 0 }; }
      S[k] = Object.assign({}, S[k] || {}, { hidden: true }); }
    if (!Object.keys(S).length) delete p.stdMetricMeta; });
  void m; changed('font'); rerender();
}
async function editStemScope(k) {
  const { dialog } = await import('./main.js'); const p = app.font.project; const st = (p.stemDefs || [])[k]; if (!st) return;
  const r = await dialog('Stem “' + esc(st.name) + '”', '<label class="fl">Only for glyphs where<input id="stFilter" spellcheck="false" value="' + esc(st.filter || '') + '" placeholder="e.g. case == 3 or name BEGINSWITH &quot;a&quot;"></label><div class="hint">Empty = all glyphs. Hinting and the stem display use this stem only for matching glyphs.</div>', [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; const f = document.getElementById('stFilter').value.trim(); if (f && predicateError(f)) { const { toast } = await import('./app.js'); toast('Filter: ' + predicateError(f), 'warn'); return; }
  if (f) st.filter = f; else delete st.filter; changed('font'); rerender();
}
function onClick(e) {
  { const me = e.target.closest('[data-met-edit]'); if (me && app.font) { e.stopPropagation(); editStdMetric(me.dataset.metEdit, e); return; } const ss = e.target.closest('[data-stem-scope]'); if (ss && app.font) { e.stopPropagation(); editStemScope(+ss.dataset.stemScope); return; } }
  const a = e.target.closest('[data-exm-add],[data-exm-del]'); if (!a || !app.font) return; e.stopPropagation(); const p = app.font.project;
  p.extraMetrics = p.extraMetrics || [];
  if (a.dataset.exmAdd != null) { p.extraMetrics.push({ name: 'Metric ' + (p.extraMetrics.length + 1) }); for (const m of p.masters) valuesOf(m).length = p.extraMetrics.length; for (const m of p.masters) for (let k = 0; k < p.extraMetrics.length; k++) if (!m.extraMetricValues[k]) m.extraMetricValues[k] = {}; }
  else { const k = +a.dataset.exmDel; p.extraMetrics.splice(k, 1); for (const m of p.masters) if (m.extraMetricValues) m.extraMetricValues.splice(k, 1); if (!p.extraMetrics.length) { delete p.extraMetrics; for (const m of p.masters) delete m.extraMetricValues; } }
  changed('font'); rerender();
}
function onInput(e) {
  const t = e.target; if (!t.dataset || t.dataset.exm == null || !app.font) return; const p = app.font.project; const [k, f] = t.dataset.exm.split(':'); const x = (p.extraMetrics || [])[+k]; if (!x) return;
  if (f === 'type') { if (t.value) x.type = t.value; else delete x.type; if (!x.type && !x.name) x.name = 'Metric ' + (+k + 1);
    /* wird eine Metrik wieder zur ausgeblendeten Standardkategorie, kehrt die Standardzeile mit diesen Werten zurück */
    const sk = Object.keys(ZTYPE).find((q) => ZTYPE[q] === x.type); const SM = p.stdMetricMeta || {}; if (e.type === 'change' && sk && SM[sk] && SM[sk].hidden) {
      for (const m of p.masters) { const V = valuesOf(m); const v = V[+k]; if (v && v.pos != null) m[sk] = +v.pos; V.splice(+k, 1); } if (p.masters[0] && p.masters[0][sk] != null) p[sk] = p.masters[0][sk];
      p.extraMetrics.splice(+k, 1); const me = Object.assign({}, SM[sk]); delete me.hidden; if (x.name) me.name = x.name; if (x.filter) me.filter = x.filter; if (Object.keys(me).length) SM[sk] = me; else delete SM[sk]; p.stdMetricMeta = SM; changed('font'); rerender(); return; }
    if (e.type === 'change') rerender(); }
  else if (f === 'name') { if (t.value.trim()) x.name = t.value.trim(); else delete x.name; }
  else if (f === 'filter') { if (t.value.trim()) x.filter = t.value.trim(); else delete x.filter; t.classList.toggle('bad', !!(x.filter && predicateError(x.filter))); t.title = x.filter ? predicateError(x.filter) || '' : ''; }
  else { const m = masterOf(e); if (!m) return; const V = valuesOf(m); V[+k] = V[+k] || {}; const n = t.value.trim(); if (n === '' || isNaN(+n)) delete V[+k][f]; else V[+k][f] = +n; }
  changed('font');
}
export function initExtraMetrics() {
  import('./fontinfo.js').then((F) => { F.fiHooks.masterSects.push(sect); rerender = F.fiRender; });
  const prev = hooks.metricLines; hooks.metricLines = (out, m, n) => lines(prev ? prev(out, m, n) : out, m, n);
  document.addEventListener('click', onClick, true); document.addEventListener('input', onInput, true); document.addEventListener('change', onInput, true);
  window.__ffExm = { lines, glyphProps };
}
