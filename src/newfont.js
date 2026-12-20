// Flyfont – File › New from Glyph Sets: scripts as tiles, regions per script, accents built from components with their marks
import { app, toast } from './app.js';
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
  { id: 'greek', label: 'Greek', sample: 'Ωω', regions: [['basic', 'Basic', R(0x391, 0x3a1) + R(0x3a3, 0x3a9) + R(0x3b1, 0x3c9) + 'ΆΈΉΊΌΎΏάέήίόύώϊϋΐΰΪΫ;·'], ['polytonic', 'Polytonic', R(0x1f00, 0x1f15) + R(0x1f18, 0x1f1d) + R(0x1f20, 0x1f45) + R(0x1f48, 0x1f4d) + R(0x1f50, 0x1f57) + R(0x1f60, 0x1f7d) + R(0x1f80, 0x1fb4)]] },
  { id: 'cyrillic', label: 'Cyrillic', sample: 'Жж', regions: [['basic', 'Basic (Russian)', R(0x410, 0x44f) + 'Ёё№'], ['eastern', 'Ukrainian, Belarusian', 'ЄєІіЇїҐґЎў'], ['western', 'Serbian, Macedonian', 'ЂђЈјЉљЊњЋћЏџЃѓЌќЅѕ'], ['asian', 'Central Asian', 'ҒғҚқҢңҮүҰұҲҳӘәӨөҺһЁё']] },
  { id: 'armenian', label: 'Armenian', sample: 'Աա', regions: [['basic', 'Basic', R(0x531, 0x556) + R(0x561, 0x587) + '։']] },
  { id: 'georgian', label: 'Georgian', sample: 'ა', regions: [['basic', 'Basic (Mkhedruli)', R(0x10d0, 0x10f0)]] },
  { id: 'hebrew', label: 'Hebrew', sample: 'א', regions: [['basic', 'Basic', R(0x5d0, 0x5ea) + '־׳״']] },
];
let state = null;
export async function newFromGlyphSets() {
  state = { q: '', on: new Set(['latin']), prep: true, regions: { latin: new Set(['basic', 'western']) } };
  const r = await dialog('New from Glyph Sets', '<div id="nfsBody"></div>', [{ label: 'Cancel' }, { label: 'Create Document', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; create(); state = null;
}
function render() {
  const el = document.getElementById('nfsBody'); if (!el) return; const q = state.q.toLowerCase();
  const tiles = SCRIPTS.filter((s) => !q || s.label.toLowerCase().includes(q)).map((s) => '<button class="nfsTile' + (state.on.has(s.id) ? ' on' : '') + '" data-script="' + s.id + '"><span class="nfsS">' + esc(s.sample) + '</span><span>' + esc(s.label) + '</span></button>').join('');
  const regs = SCRIPTS.filter((s) => state.on.has(s.id)).map((s) => { const set = state.regions[s.id] || (state.regions[s.id] = new Set(['basic']));
    return '<div class="nfsRegHead">' + esc(s.label) + '</div>' + s.regions.map(([id, lbl, ch]) => '<label class="chk' + (state.prep ? '' : ' off') + '"><input type="checkbox" data-reg="' + s.id + ':' + id + '"' + (set.has(id) ? ' checked' : '') + (state.prep ? '' : ' disabled') + '> ' + esc(lbl) + ' <span class="muted">' + [...ch].length + '</span></label>').join(''); }).join('');
  const n = chars().length;
  el.innerHTML = '<div class="nfs"><div class="nfsLeft"><input type="text" id="nfsFam" value="' + esc(state.fam || 'Untitled') + '" placeholder="Family name" spellcheck="false"><input type="search" id="nfsQ" placeholder="Search scripts" value="' + esc(state.q) + '"><div class="nfsGrid">' + tiles + '</div></div>' +
    '<div class="nfsRight"><div class="nfsPrep"><span>Prepare glyphs for</span><button class="nfsSw' + (state.prep ? ' on' : '') + '" id="nfsPrep">' + (state.prep ? 'YES' : 'NO') + '</button></div>' + (regs || '<div class="hint">Choose at least one script.</div>') + '<div class="hint">' + n + ' characters. Accented letters are built from components; the combining marks they need are added too.</div></div></div>';
}
function chars() {
  let s = ''; for (const sc of SCRIPTS) { if (!state.on.has(sc.id)) continue; const set = state.prep ? state.regions[sc.id] || new Set(['basic']) : new Set(['basic']); for (const [id, , ch] of sc.regions) if (set.has(id)) s += ch; }
  return [...new Set([...s])].filter((c) => c.trim());
}
document.addEventListener('click', (e) => { if (!state || !document.getElementById('nfsBody')) return; const t = e.target;
  const tile = t.closest('[data-script]'); if (tile) { const id = tile.dataset.script; if (state.on.has(id)) state.on.delete(id); else state.on.add(id); keepFam(); render(); return; }
  if (t.id === 'nfsPrep') { state.prep = !state.prep; keepFam(); render(); } });
document.addEventListener('change', (e) => { if (!state) return; const t = e.target; if (t.dataset && t.dataset.reg) { const [s, id] = t.dataset.reg.split(':'); const set = state.regions[s] || (state.regions[s] = new Set()); if (t.checked) set.add(id); else set.delete(id); keepFam(); render(); } });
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
