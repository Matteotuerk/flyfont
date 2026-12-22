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
/* feste General-Felder, die erst über „+“ erscheinen (wenn leer) */
const GEN = [['designer', 'Designer'], ['designerURL', 'Designer URL'], ['manufacturer', 'Manufacturer'], ['copyright', 'Copyright'], ['license', 'License']];
let FI = null;
const single = (k) => { const e = PROP_KEYS.find((x) => x[0] === k); return e ? !e[2] : /URL$|ID$|Name$|Prefix$|String$/.test(k); };
const label = (k) => (PROP_KEYS.find((x) => x[0] === k) || [k, k])[1];
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// sichtbare Zeilen: [propIndex, valueIndex|-1, key, language, value]
function rows(p) {
  const out = [];
  (p.props || []).forEach((x, i) => {
    if (!x || !x.key || x.key === 'vendorID') return;
    if (x.value !== undefined && !x.values) { if (FIXED[x.key]) return; out.push([i, -1, x.key, '', x.value]); return; }
    if (Object.values(GLOBE_KEYS).includes(x.key)) return; /* stehen am Feld (Globus) */
    (x.values || []).forEach((v, j) => { if (FIXED[x.key] && v.language === 'dflt') return; out.push([i, j, x.key, v.language, v.value]); });
  });
  return out;
}
let menu = null; // offenes „+“-Menü
/* „+“ rechts neben General (wie Glyphs 4): leere Standardfelder und weitere Eigenschaften/Übersetzungen */
function generalBtn(p) {
  const shown = (k) => (p[k] != null && p[k] !== '') || (FI && FI.fiHooks.gShown.has(k));
  return '<div class="fiMenuWrap"><button class="pbtn add" data-fpp="menu" title="Add a field, property or translation">+</button>' + (menu ? '<div class="fiMenu ppMenu">' +
    GEN.map(([k, n]) => '<button data-fpp="gen:' + k + '"' + (shown(k) ? ' disabled' : '') + '>' + esc(n) + '</button>').join('') + '<hr>' +
    PROP_KEYS.map(([k, n, loc]) => { const has = (p.props || []).some((x) => x.key === k); const fixedSet = FIXED[k] && p[FIXED[k]]; const dis = !loc && has; return '<button data-fpp="add:' + k + '"' + (dis ? ' disabled' : '') + '>' + esc(n) + (loc && (has || fixedSet) ? ' <em>+ language</em>' : '') + '</button>'; }).join('') + '</div>' : '') + '</div>';
}
function sect(p) {
  const R = rows(p); if (!R.length) return ''; const langSel = (pi, vi, cur) => '<select data-fpp-lang="' + pi + ':' + vi + '">' + [['dflt', 'Default']].concat(LANGS).map(([t, n]) => '<option value="' + t + '"' + (t === cur ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>';
  return '<div class="fiSec"><h3>Other Names and Translations</h3></div>' +    (R.length ? '<div class="fiTable props"><div class="fiTh"><span>Property</span><span>Language</span><span>Value</span><span></span></div>' +
      R.map(([pi, vi, k, lang, v]) => '<div class="fiTr"><span class="pill" title="' + esc(k) + '">' + esc(label(k)) + '</span>' + (vi < 0 ? '<span class="ppNo">–</span>' : langSel(pi, vi, lang)) +
        '<input data-fpp-val="' + pi + ':' + vi + '" value="' + esc(v) + '" spellcheck="false"><button class="pbtn" data-fpp="del:' + pi + ':' + vi + '" title="Remove">−</button></div>').join('') + '</div>'
      : '<div class="hint">Use + next to General for more fields: designer, copyright, translated names, trademark, description, sample text …</div>');
}
/* Globus am Feld: Werte je Sprache direkt unter dem Feld */
const GLOBE_KEYS = { familyName: 'familyNames', designer: 'designers', manufacturer: 'manufacturers', copyright: 'copyrights', license: 'licenses' };
const globeOpen = new Set();
const GLOBE_SVG = '<svg viewBox="0 0 14 14" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.1"><circle cx="7" cy="7" r="5.6"/><ellipse cx="7" cy="7" rx="2.4" ry="5.6"/><path d="M1.6 5h10.8M1.6 9h10.8"/></svg>';
function globe(fieldKey) {
  const pk = GLOBE_KEYS[fieldKey]; if (!pk || !app.font) return null; const p = app.font.project; const pi = (p.props || []).findIndex((x) => x.key === pk); const x = pi >= 0 ? p.props[pi] : null;
  const tr = x && x.values ? x.values.map((v, j) => [v, j]).filter(([v]) => v.language !== 'dflt') : []; const open = globeOpen.has(pk);
  const btn = '<button type="button" class="fiGlobe' + (tr.length ? ' has' : '') + (open ? ' on' : '') + '" data-fpp="globe:' + pk + '" title="Values in other languages' + (tr.length ? ' (' + tr.length + ')' : '') + '">' + GLOBE_SVG + '</button>';
  const langSel = (j, cur) => '<select data-fpp-lang="' + pi + ':' + j + '">' + LANGS.map(([t, n]) => '<option value="' + t + '"' + (t === cur ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>';
  const rows = open ? '<span class="fiGlobeRows">' + tr.map(([v, j]) => '<span class="fiGlobeRow">' + langSel(j, v.language) + '<input data-fpp-val="' + pi + ':' + j + '" value="' + esc(v.value) + '" spellcheck="false"><button type="button" class="pbtn" data-fpp="del:' + pi + ':' + j + '" title="Remove">−</button></span>').join('') + '<button type="button" class="pbtn" data-fpp="add:' + pk + '" title="Add a language">+ Language</button></span>' : '';
  return { btn, rows, open };
}
let rerender = () => {};
function onClick(e) {
  const b = e.target.closest('[data-fpp]'); if (!b || !app.font) return; e.stopPropagation(); const p = app.font.project; const [a, k, j] = b.dataset.fpp.split(':');
  if (a === 'menu') { menu = !menu; rerender(); return; }
  if (a === 'globe') { e.preventDefault(); if (globeOpen.has(k)) globeOpen.delete(k); else globeOpen.add(k); rerender(); return; }
  menu = false; if (a === 'gen') { if (FI) FI.fiHooks.gShown.add(k); rerender(); setTimeout(() => { const i = document.querySelector('[data-k="' + k + '"]'); if (i) i.focus(); }, 0); return; } p.props = p.props || [];
  if (a === 'add') {
    if (Object.values(GLOBE_KEYS).includes(k)) globeOpen.add(k); /* Übersetzung erscheint am Feld */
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
  const id = t.dataset.fppVal || t.dataset.fppLang; if (id == null) return; const [i, j] = id.split(':').map(Number); const x = (p.props || [])[i]; if (!x) return;
  if (t.dataset.fppVal != null) { if (j < 0) x.value = t.value; else if (x.values[j]) x.values[j].value = t.value; }
  else if (x.values[j]) x.values[j].language = t.value;
  changed('font');
}
export function initFontProps() {
  import('./fontinfo.js').then((F) => { FI = F; (F.fiHooks.fontSects = F.fiHooks.fontSects || []).push(sect); F.fiHooks.generalBtn = generalBtn; F.fiHooks.globe = globe; rerender = F.fiRender; });
  document.addEventListener('click', onClick, true); document.addEventListener('input', onInput, true); document.addEventListener('change', onInput, true);
}
