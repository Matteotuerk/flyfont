// Ductus – Window › Word-o-Mat… (Arbeitsweise wie das bekannte gleichnamige Plug-in, eigene Umsetzung):
// Testwörter aus einer Wortliste nach Bedingungen: nur Zeichen, die es in der Schrift gibt, muss X enthalten (eins/alle),
// darf Y nicht enthalten, Länge, Anzahl, Schreibweise, Sprache. Ausgabe in einen neuen Tab oder die aktuelle Textzeile.
import { app, cmd, toast, curTab, activeGlyphName, saveSettings } from './app.js';
import { dialog, openEdit } from './main.js';
import { WORDLISTS } from './data/wordlists.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const LANGS = [['en', 'English'], ['de', 'German'], ['fr', 'French'], ['es', 'Spanish'], ['it', 'Italian'], ['nl', 'Dutch'], ['pt', 'Portuguese'], ['custom', 'Custom words']];
const cache = {}; const list = (k) => cache[k] || (cache[k] = (WORDLISTS[k] || '').split(' ').filter(Boolean));
const chars = (s) => [...new Set([...String(s || '').replace(/\s+/g, '')])];
export function applyCase(w, c) { if (c === 'upper') return w.toLocaleUpperCase(); if (c === 'lower') return w.toLocaleLowerCase(); if (c === 'title') return w.charAt(0).toLocaleUpperCase() + w.slice(1).toLocaleLowerCase(); return w; }
// Zeichen, deren Glyphe es gibt und die nicht leer ist
export function fontHas(ch) { const f = app.font; const g = f.byUni.get(ch.codePointAt(0)); if (!g) return false; const L = f.layer(g.name, app.master); return !!L && (L.paths.length > 0 || L.components.length > 0); }
// o: lang, custom, count, min, max, caseMode, must, mustMode ('any'|'all'), not, onlyFont, only, random, seed
export function makeWords(o) {
  const src = o.lang === 'custom' ? String(o.custom || '').split(/[\s,;]+/).filter(Boolean) : list(o.lang);
  const must = chars(o.must), not = chars(o.not), only = o.only ? new Set(chars(o.only)) : null;
  let rnd = (o.seed >>> 0) || 1; const R = () => { rnd = (rnd * 1664525 + 1013904223) >>> 0; return rnd / 4294967296; };
  const ok = []; const seen = new Set();
  for (const w0 of src) {
    const w = applyCase(w0, o.caseMode); if (seen.has(w)) continue;
    const n = [...w].length; if (n < (o.min || 1) || n > (o.max || 99)) continue;
    const lw = w.toLocaleLowerCase(); const has = (c) => lw.includes(c.toLocaleLowerCase());
    if (must.length && (o.mustMode === 'all' ? !must.every(has) : !must.some(has))) continue;
    if (not.some(has)) continue;
    if (only && ![...w].every((c) => only.has(c))) continue;
    if (o.onlyFont && ![...w].every(fontHas)) continue;
    seen.add(w); ok.push(w);
  }
  if (o.random !== false) for (let i = ok.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [ok[i], ok[j]] = [ok[j], ok[i]]; }
  return { words: ok.slice(0, o.count || 10), total: ok.length };
}
export function wordsToNames(words) {
  const f = app.font; const sp = f.glyph('space') ? 'space' : null; const out = [];
  for (const w of words) { if (out.length && sp) out.push(sp); for (const c of w) { const g = f.byUni.get(c.codePointAt(0)); out.push(g ? g.name : f.glyphForChar(c)); } }
  return out;
}
export function outputWords(words, where) {
  const names = wordsToNames(words); const t = curTab();
  if (where === 'append' && t && t.type === 'edit') { const sep = app.font.glyph('space') ? ['space'] : []; t.text = t.text.concat(t.text.length ? sep : [], names); t.cursor = t.text.length; window.dispatchEvent(new CustomEvent('ff-open', { detail: { names: t.text, newTab: false } })); return; }
  openEdit(names, where !== 'current');
}
function defaults() {
  const s = app.settings.wordomat || {}; const act = activeGlyphName(); const g = act && app.font.glyph(act); const ch = g && g.unicode != null ? String.fromCodePoint(g.unicode) : '';
  return { lang: s.lang || 'en', custom: s.custom || '', count: s.count ?? 12, min: s.min ?? 3, max: s.max ?? 10, caseMode: s.caseMode || 'lower', must: s.must != null ? s.must : ch && /\p{L}/u.test(ch) ? ch : '', mustMode: s.mustMode || 'any', not: s.not || '', onlyFont: s.onlyFont !== false, only: s.only || '', where: s.where || 'new' };
}
async function openWordOMat() {
  if (!app.font) return; const o = defaults();
  const sel = (id, v, opts) => '<select id="' + id + '">' + opts.map(([k, l]) => '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>';
  const inp = (id, v, w, ph) => '<input id="' + id + '" value="' + esc(v) + '" style="width:' + w + 'px"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '>';
  const row = (l, h) => '<label class="dlgRow"><span>' + l + '</span>' + h + '</label>';
  const body = '<p class="dlgHint">Makes test words from a word list. Only words that can be set with the glyphs of this font are used (unless switched off).</p>' +
    row('Words', inp('woCount', o.count, 60)) + row('Length', inp('woMin', o.min, 40) + ' to ' + inp('woMax', o.max, 40)) +
    row('Language', sel('woLang', o.lang, LANGS)) + '<textarea id="woCustom" rows="2" style="width:100%;' + (o.lang === 'custom' ? '' : 'display:none') + '" placeholder="Paste your own words">' + esc(o.custom) + '</textarea>' +
    row('Case', sel('woCase', o.caseMode, [['lower', 'lowercase'], ['title', 'Capitalized'], ['upper', 'UPPERCASE'], ['keep', 'as in the list']])) +
    row('Must contain', inp('woMust', o.must, 90, 'letters') + ' ' + sel('woMode', o.mustMode, [['any', 'any of them'], ['all', 'all of them']])) +
    row('Must not contain', inp('woNot', o.not, 90, 'letters')) +
    '<label class="chk"><input type="checkbox" id="woFont"' + (o.onlyFont ? ' checked' : '') + '> Only glyphs that exist in the font</label>' +
    row('Only these letters', inp('woOnly', o.only, 160, 'empty = no limit')) +
    row('Output', sel('woWhere', o.where, [['new', 'New tab'], ['current', 'Current tab (replace text)'], ['append', 'Add to current tab']])) +
    '<div id="woPrev" class="dlgHint" style="min-height:3em;max-width:420px;word-break:break-word"></div>';
  let seed = (Date.now() & 0xffff) || 7;
  const read = () => { const g = (id) => document.getElementById(id); return { lang: g('woLang').value, custom: g('woCustom').value, count: Math.max(1, parseInt(g('woCount').value, 10) || 10), min: parseInt(g('woMin').value, 10) || 1, max: parseInt(g('woMax').value, 10) || 99, caseMode: g('woCase').value, must: g('woMust').value, mustMode: g('woMode').value, not: g('woNot').value, onlyFont: g('woFont').checked, only: g('woOnly').value, where: g('woWhere').value, seed }; };
  const prev = () => { const q = read(); document.getElementById('woCustom').style.display = q.lang === 'custom' ? '' : 'none'; const r = makeWords(q); document.getElementById('woPrev').textContent = r.words.length ? r.words.join(' ') + '  (' + r.total + ' matching)' : 'No word matches these conditions.'; };
  const pr = dialog('Word-o-Mat', body, [{ label: 'Cancel', value: null }, { label: 'Shuffle', value: 'again' }, { label: 'Make Words', primary: true, value: 'ok' }], { onInput: prev });
  setTimeout(prev, 30);
  const r = await pr; if (!r) return; const q = read();
  app.settings.wordomat = { ...q, seed: undefined }; saveSettings();
  if (r === 'again') { seed = (seed * 7 + 13) & 0xffff; return openWordOMat(); }
  const res = makeWords(q); if (!res.words.length) { toast('No word matches these conditions.', 'warn'); return; }
  outputWords(res.words, q.where);
}
export function initWordOMat() {
  window.__ffWO = { makeWords, wordsToNames, outputWords, openWordOMat };
  cmd('wordOMat', 'Window', 'Word-o-Mat…', '', openWordOMat, { enabled: () => !!app.font, syn: 'word o mat test words generator word list proof language must contain' });
}
