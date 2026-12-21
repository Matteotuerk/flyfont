// Schriftinfo › Font: weitere Eigenschaften und Übersetzungen (wie Glyphs: „+“ in General, Sprachen je Feld)
// Gespeichert in project.props im Glyphs-3-Format: {key, value} oder {key, values: [{language, value}]}.
import { app, changed } from './app.js';
import { FIXED, LANGS } from '../engine/propnames.js';

// Schlüssel, die ein festes Feld oben in General haben (dort steht der Standardwert)
export const PROP_KEYS = [
  ['familyNames', 'Family Names', true], ['designers', 'Designers', true], ['manufacturers', 'Manufacturers', true], ['copyrights', 'Copyrights', true],
  ['licenses', 'Licenses', true], ['trademarks', 'Trademarks', true], ['descriptions', 'Descriptions', true], ['sampleTexts', 'Sample Texts', true],
  ['compatibleFullNames', 'Compatible Full Names', true], ['postscriptFullNames', 'PostScript Full Names', true],
  ['manufacturerURL', 'Manufacturer URL', false], ['licenseURL', 'License URL', false], ['versionString', 'Version String', false],
  ['uniqueID', 'Unique ID', false], ['postscriptFontName', 'PostScript Font Name', false], ['WWSFamilyName', 'WWS Family Name', false],
  ['variationsPostScriptNamePrefix', 'Variations PostScript Name Prefix', false],
];
const single = (k) => { const e = PROP_KEYS.find((x) => x[0] === k); return e ? !e[2] : /URL$|ID$|Name$|Prefix$|String$/.test(k); };
const label = (k) => (PROP_KEYS.find((x) => x[0] === k) || [k, k])[1];
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// sichtbare Zeilen: [propIndex, valueIndex|-1, key, language, value]
function rows(p) {
  const out = [];
  (p.props || []).forEach((x, i) => {
    if (!x || !x.key || x.key === 'vendorID') return;
    if (x.value !== undefined && !x.values) { if (FIXED[x.key]) return; out.push([i, -1, x.key, '', x.value]); return; }
    (x.values || []).forEach((v, j) => { if (FIXED[x.key] && v.language === 'dflt') return; out.push([i, j, x.key, v.language, v.value]); });
  });
  return out;
}
let menu = null; // offenes „+“-Menü
function sect(p) {
  const R = rows(p); const langSel = (pi, vi, cur) => '<select data-pp-lang="' + pi + ':' + vi + '">' + [['dflt', 'Default']].concat(LANGS).map(([t, n]) => '<option value="' + t + '"' + (t === cur ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>';
  const head = '<div class="fiMenuWrap"><button class="pbtn add" data-pp="menu" title="Add a property or a translation">+</button>' + (menu ? '<div class="fiMenu ppMenu">' +
    PROP_KEYS.map(([k, n, loc]) => { const has = (p.props || []).some((x) => x.key === k); const fixedSet = FIXED[k] && p[FIXED[k]]; const dis = !loc && has; return '<button data-pp="add:' + k + '"' + (dis ? ' disabled' : '') + '>' + esc(n) + (loc && (has || fixedSet) ? ' <em>+ language</em>' : '') + '</button>'; }).join('') + '</div>' : '') + '</div>';
  return '<div class="fiSec"><h3>Other Names and Translations</h3>' + head + '</div>' +
    (R.length ? '<div class="fiTable props"><div class="fiTh"><span>Property</span><span>Language</span><span>Value</span><span></span></div>' +
      R.map(([pi, vi, k, lang, v]) => '<div class="fiTr"><span class="pill" title="' + esc(k) + '">' + esc(label(k)) + '</span>' + (vi < 0 ? '<span class="ppNo">–</span>' : langSel(pi, vi, lang)) +
        '<input data-pp-val="' + pi + ':' + vi + '" value="' + esc(v) + '" spellcheck="false"><button class="pbtn" data-pp="del:' + pi + ':' + vi + '" title="Remove">−</button></div>').join('') + '</div>'
      : '<div class="hint">Translated family names, copyrights and more name-table entries (trademark, description, sample text …). The fields above are the default language.</div>');
}
let rerender = () => {};
function onClick(e) {
  const b = e.target.closest('[data-pp]'); if (!b || !app.font || b.closest('.pfWin')) return; /* Preferences-Reiter haben auch data-pp */ e.stopPropagation(); const p = app.font.project; const [a, k, j] = b.dataset.pp.split(':');
  if (a === 'menu') { menu = !menu; rerender(); return; }
  menu = false; p.props = p.props || [];
  if (a === 'add') {
    let x = p.props.find((q) => q.key === k);
    if (single(k)) { if (!x) p.props.push({ key: k, value: '' }); }
    else {
      if (!x) { x = { key: k, values: [] }; p.props.push(x); if (FIXED[k] && p[FIXED[k]]) x.values.push({ language: 'dflt', value: String(p[FIXED[k]]) }); }
      const used = new Set(x.values.map((v) => v.language)); const lang = !FIXED[k] && !used.has('dflt') ? 'dflt' : (LANGS.find(([t]) => !used.has(t)) || ['ENG'])[0];
      x.values.push({ language: lang, value: '' });
    }
  } else if (a === 'del') {
    const x = p.props[+k]; if (!x) return;
    if (+j < 0 || !x.values) p.props.splice(+k, 1); else { x.values.splice(+j, 1); if (!x.values.length || (FIXED[x.key] && x.values.every((v) => v.language === 'dflt') && !p[FIXED[x.key]])) p.props.splice(+k, 1); }
  }
  changed('font'); rerender();
}
function onInput(e) {
  const t = e.target; if (!app.font || !t.dataset) return; const p = app.font.project;
  const id = t.dataset.ppVal || t.dataset.ppLang; if (id == null) return; const [i, j] = id.split(':').map(Number); const x = (p.props || [])[i]; if (!x) return;
  if (t.dataset.ppVal != null) { if (j < 0) x.value = t.value; else if (x.values[j]) x.values[j].value = t.value; }
  else if (x.values[j]) x.values[j].language = t.value;
  changed('font');
}
export function initFontProps() {
  import('./fontinfo.js').then((F) => { (F.fiHooks.fontSects = F.fiHooks.fontSects || []).push(sect); rerender = F.fiRender; });
  document.addEventListener('click', onClick, true); document.addEventListener('input', onInput, true); document.addEventListener('change', onInput, true);
}
