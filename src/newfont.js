// Ductus – File › New from Glyph Sets: scripts as tiles, regions per script, accents built from components with their marks
import { app, toast, saveSettings } from './app.js';
import { dialog } from './main.js';
import { Font } from './model.js';
import { setFont } from './io.js';
import { LANGS } from './charsets.js';
import { recipeOf, buildComposite } from './composite.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const R = (a, b) => { let s = ''; for (let c = a; c <= b; c++) s += String.fromCodePoint(c); return s; };
const uniq = (s) => [...new Set([...s])].filter((c) => c.trim()).join('');
const both = (l) => l + l.toUpperCase();
const latinSub = (id) => ((LANGS[0].sub.find((x) => x.id === id) || {}).chars || '');
const ASCII = R(0x21, 0x7e);
const COMMON = '¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶·¸¹º»¼½¾¿×÷–—‘’‚“”„†‡•…‰‹›€™';
// Regions (own compilation from Unicode data; names like the usual language groupings)
export const SCRIPTS = [
  { id: 'latin', label: 'Latin', sample: 'Aa', regions: [
    ['basic', 'Basic', uniq(ASCII + COMMON)],
    ['western', 'Western European', latinSub('western')],
    ['central', 'Central European', latinSub('central')],
    ['southeast', 'South Eastern European', latinSub('southeast')],
    ['southam', 'South American', both('ãẽĩõũỹñ') + 'ʼ'],
    ['oceanian', 'Oceanian', both('āēīōū') + 'ʻ'],
    ['panafrican', 'Pan African', latinSub('panafrican')],
    ['vietnamese', 'Vietnamese', latinSub('vietnamese')],
    ['sami', 'Sámi', both('áčđŋšŧžæøåäöâǯǥǧǩïõ')],
    ['esperanto', 'Esperanto', both('ĉĝĥĵŝŭ')],
    ['ipa', 'IPA', latinSub('ipa')],
    ['roman', 'Romanization', both('āīūṛṝḷḹēōṃḥṅñṭḍṇśṣǎěǐǒǔ')],
  ] },
  // weitere Schriftsysteme: dieselben Gruppen wie in der Seitenleiste (Languages)
  ...LANGS.slice(1).map((L) => ({ id: L.id.toLowerCase(), label: L.label, sample: L.sample, regions: L.sub.map((x) => [x.id, x.label, x.chars]) })),
];
let state = null;
/* Handbuch (Create a New Document): Schrift anklicken, oben rechts „No“ → „Yes“ nimmt sie auf (farbiges Symbol),
   rechts die Glyphen per Häkchen anpassen, Suche oben, „Create Document“; die Liste merkt sich die letzte Auswahl */
export async function newFromGlyphSets() {
  const last = app.settings.nfsLast || {};
  state = { q: '', on: new Set(last.on || ['latin']), cur: (last.on || ['latin'])[0] || 'latin', regions: {}, excl: new Set(last.excl || []), openReg: new Set(), fam: '' };
  for (const [k, v] of Object.entries(last.regions || { latin: ['basic', 'western'] })) state.regions[k] = new Set(v);
  const r = await dialog('New from Glyph Sets', '<div id="nfsBody"></div>', [{ label: 'Cancel' }, { label: 'Create Document', primary: true, value: 'ok' }]);
  if (r !== 'ok') { state = null; return; }
  keepFam(); app.settings.nfsLast = { on: [...state.on], regions: Object.fromEntries(Object.entries(state.regions).map(([k, v]) => [k, [...v]])), excl: [...state.excl] }; saveSettings();
  create(); state = null;
}
const regSet = (id) => state.regions[id] || (state.regions[id] = new Set(['basic']));
function render() {
  const el = document.getElementById('nfsBody'); if (!el) return; const q = state.q.toLowerCase();
  const tiles = SCRIPTS.filter((s) => !q || s.label.toLowerCase().includes(q)).map((s) => '<button class="nfsTile' + (state.on.has(s.id) ? ' on' : '') + (state.cur === s.id ? ' cur' : '') + '" data-script="' + s.id + '" title="' + (state.on.has(s.id) ? 'Included' : 'Not included') + '"><span class="nfsS">' + esc(s.sample) + '</span><span>' + esc(s.label) + '</span></button>').join('');
  const sc = SCRIPTS.find((s) => s.id === state.cur) || SCRIPTS[0]; const inc = state.on.has(sc.id); const set = regSet(sc.id);
  const regs = sc.regions.map(([id, lbl, ch]) => { const cs = [...new Set([...ch])].filter((c) => c.trim()); const k = sc.id + ':' + id; const op = state.openReg.has(k); const nOn = set.has(id) ? cs.filter((c) => !state.excl.has(c)).length : 0;
    return '<div class="nfsReg"><button type="button" class="nfsTw' + (op ? ' open' : '') + '" data-nfsopen="' + k + '" title="Show the glyphs"></button><label class="chk' + (inc ? '' : ' off') + '"><input type="checkbox" data-reg="' + k + '"' + (set.has(id) ? ' checked' : '') + (inc ? '' : ' disabled') + '> ' + esc(lbl) + ' <span class="muted">' + nOn + '/' + cs.length + '</span></label></div>' +
      (op ? '<div class="nfsGlyphs">' + cs.map((c) => '<label class="nfsG' + (inc && set.has(id) ? '' : ' off') + '" title="U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + '"><input type="checkbox" data-ch="' + esc(c) + '"' + (state.excl.has(c) ? '' : ' checked') + (inc && set.has(id) ? '' : ' disabled') + '><span>' + esc(c) + '</span></label>').join('') + '</div>' : ''); }).join('');
  const n = chars().length;
  el.innerHTML = '<div class="nfs"><div class="nfsLeft"><input type="text" id="nfsFam" value="' + esc(state.fam || 'Untitled') + '" placeholder="Family name" spellcheck="false"><div class="nfsGrid">' + tiles + '</div></div>' +
    '<div class="nfsRight"><input type="search" id="nfsQ" placeholder="Search scripts" value="' + esc(state.q) + '"><div class="nfsPrep"><b>' + esc(sc.label) + '</b><button class="nfsSw' + (inc ? ' on' : '') + '" id="nfsPrep" title="Include this script in the new document">' + (inc ? 'Yes' : 'No') + '</button></div>' + regs +
    '<div class="hint">' + n + ' characters in ' + state.on.size + ' script' + (state.on.size === 1 ? '' : 's') + '. Accented letters are built from components; the combining marks they need are added too.</div></div></div>';
}
function chars() {
  let s = ''; for (const sc of SCRIPTS) { if (!state.on.has(sc.id)) continue; const set = regSet(sc.id); for (const [id, , ch] of sc.regions) if (set.has(id)) s += ch; }
  return [...new Set([...s])].filter((c) => c.trim() && !state.excl.has(c));
}
document.addEventListener('click', (e) => { if (!state || !document.getElementById('nfsBody')) return; const t = e.target;
  const tile = t.closest('[data-script]'); if (tile) { state.cur = tile.dataset.script; keepFam(); render(); return; }
  const tw = t.closest('[data-nfsopen]'); if (tw) { const k = tw.dataset.nfsopen; if (state.openReg.has(k)) state.openReg.delete(k); else state.openReg.add(k); keepFam(); render(); return; }
  if (t.id === 'nfsPrep') { if (state.on.has(state.cur)) state.on.delete(state.cur); else state.on.add(state.cur); keepFam(); render(); } });
document.addEventListener('dblclick', (e) => { if (!state) return; const tile = e.target.closest && e.target.closest('[data-script]'); if (!tile) return; const id = tile.dataset.script; if (state.on.has(id)) state.on.delete(id); else state.on.add(id); keepFam(); render(); });
document.addEventListener('change', (e) => { if (!state) return; const t = e.target;
  if (t.dataset && t.dataset.reg) { const [s, id] = t.dataset.reg.split(':'); const set = regSet(s); if (t.checked) set.add(id); else set.delete(id); keepFam(); render(); return; }
  if (t.dataset && t.dataset.ch != null) { if (t.checked) state.excl.delete(t.dataset.ch); else state.excl.add(t.dataset.ch); keepFam(); render(); } });
document.addEventListener('input', (e) => { if (!state || e.target.id !== 'nfsQ') return; state.q = e.target.value; keepFam(); const pos = e.target.selectionStart; render(); const n = document.getElementById('nfsQ'); n.focus(); n.setSelectionRange(pos, pos); });
const keepFam = () => { const f = document.getElementById('nfsFam'); if (f) state.fam = f.value; };
// the dialog body appears after dialog() has rendered it
new MutationObserver(() => { const el = document.getElementById('nfsBody'); if (el && state && !el.firstChild) render(); }).observe(document.documentElement, { childList: true, subtree: true });
function create() {
  keepFam(); const fam = (state.fam || 'Untitled').trim() || 'Untitled'; const cs = chars();
  const f = Font.create(fam); for (const g of [...f.glyphs]) if (g.name !== 'space' && f.removeGlyph) f.removeGlyph(g.name);
  if (!f.glyph('space')) f.addGlyph('space');
  const names = []; for (const ch of cs) { const n = f.glyphForChar(ch); if (n && !names.includes(n)) names.push(n); }
  for (const n of names) if (!f.glyph(n)) f.addGlyph(n);
  // the marks accented letters are built from (acutecomb …)
  let marks = 0; for (const n of names) { const rec = recipeOf(f, n); if (rec) for (const part of rec) if (!f.glyph(part)) { f.addGlyph(part); marks++; } }
  let comp = 0; for (const n of names) { const L = f.layer(n, f.masters[0]); if (L.paths.length || L.components.length) continue; const r = buildComposite(f, n); if (r && !r.length) comp++; }
  f.rev = 0; setFont(f, fam + '.glyphs');
  toast(f.glyphs.length + ' glyphs created (' + comp + ' from components, ' + marks + ' marks added).', 'ok', 4000);
}
export { chars as nfsChars };
