// Ductus – Schriftinfo › Features: Liste (Präfix, Klassen, eigene und automatische Features), „Generate automatically“ je Feature,
// Update-Knopf, benannte Stylistic Sets, Tokens einfügen, Hilfe für Kontext-Kerning
import { LANGS as PROP_LANGS } from '../engine/propnames.js';
import { app } from './app.js';
import * as GW from '../engine/fontbuilder.js';
import { feaGeo } from './decomp.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const fea = { sel: null, pick: null, multi: new Set(), errs: new Map() }; // sel: gewähltes automatisches Feature; pick: offenes Zusatzfeld (tokens | ckern)

const FEA_NAMES = { aalt: 'Access All Alternates', ccmp: 'Glyph Composition', locl: 'Localized Forms', subs: 'Subscript', sinf: 'Scientific Inferiors', sups: 'Superscript', numr: 'Numerators', dnom: 'Denominators', frac: 'Fractions', ordn: 'Ordinals', case: 'Case-Sensitive Forms', tnum: 'Tabular Figures', pnum: 'Proportional Figures', onum: 'Oldstyle Figures', lnum: 'Lining Figures', zero: 'Slashed Zero', smcp: 'Small Capitals', c2sc: 'Capitals to Small Caps', liga: 'Standard Ligatures', dlig: 'Discretionary Ligatures', hist: 'Historical Forms', titl: 'Titling', salt: 'Stylistic Alternates', swsh: 'Swash', init: 'Initial Forms', medi: 'Medial Forms', fina: 'Final Forms', kern: 'Kerning', mark: 'Mark Positioning', mkmk: 'Mark to Mark', calt: 'Contextual Alternates' };
const MORE_NAMES = { kern: 'Kerning', mark: 'Mark Positioning', mkmk: 'Mark to Mark Positioning', dist: 'Distances', abvs: 'Above-base Substitutions', blwf: 'Below-base Forms', akhn: 'Akhand', half: 'Half Forms', haln: 'Halant Forms', nukt: 'Nukta Forms', pref: 'Pre-base Forms', pres: 'Pre-base Substitutions', pstf: 'Post-base Forms', psts: 'Post-base Substitutions', rkrf: 'Rakar Forms', rphf: 'Reph Form', vert: 'Vertical Writing', vrt2: 'Vertical Alternates and Rotation', vkna: 'Vertical Kana Alternates', vpal: 'Proportional Alternate Vertical Metrics', size: 'Optical Size', expt: 'Expert Forms', falt: 'Final Glyph on Line Alternates', fwid: 'Full Widths', hwid: 'Half Widths', halt: 'Alternate Half Widths', ital: 'Italics', jalt: 'Justification Alternates', mgrk: 'Mathematical Greek', nalt: 'Alternate Annotation Forms', opbd: 'Optical Bounds', palt: 'Proportional Alternate Widths', pcap: 'Petite Capitals', pkna: 'Proportional Kana', pwid: 'Proportional Widths', rtbd: 'Right Bounds', rtla: 'Right-to-left Alternates', smpl: 'Simplified Forms', twid: 'Third Widths', c2sc: 'Small Capitals From Capitals', afrc: 'Alternative Fractions', cpsp: 'Capital Spacing', curs: 'Cursive Positioning', init: 'Initial Forms', medi: 'Medial Forms', fina: 'Terminal Forms', isol: 'Isolated Forms', rclt: 'Required Contextual Alternates', rvrn: 'Required Variation Alternates', clig: 'Contextual Ligatures', hlig: 'Historical Ligatures', hist: 'Historical Forms', ornm: 'Ornaments', titl: 'Titling', unic: 'Unicase', rlig: 'Required Ligatures', swsh: 'Swash', zero: 'Slashed Zero', calt: 'Contextual Alternates', salt: 'Stylistic Alternates', dlig: 'Discretionary Ligatures', liga: 'Standard Ligatures', smcp: 'Small Capitals', onum: 'Oldstyle Figures', lnum: 'Lining Figures', pnum: 'Proportional Figures' };
export const feaName = (t) => FEA_NAMES[t] || MORE_NAMES[t] || (/^ss(\d\d)$/.test(t) ? 'Stylistic Set ' + +t.slice(2) : /^cv(\d\d)$/.test(t) ? 'Character Variant ' + +t.slice(2) : '');

// Features im eigenen Code: Name, Zeile, Inhalt
export function userFeatures(code) {
  const out = []; const re = /(^|\n)([ \t]*)feature\s+(\w{4})\s*\{([\s\S]*?)\}\s*\3\s*;/g; let m;
  while ((m = re.exec(code || ''))) { const start = m.index + m[1].length; out.push({ tag: m[3], body: m[4], start, end: re.lastIndex, line: (code.slice(0, start).match(/\n/g) || []).length + 1 }); }
  return out;
}
const isAutoBody = (b) => /^\s*#\s*Automatic Code[^\n]*\s*$/i.test(b);
export function autoInfo(p) {
  const names = app.font.glyphs.filter((g) => g.export !== false).map((g) => g.name);
  try { return GW.autoFeaCode(names, '', null, feaGeo(app.font)) || { tags: [], rules: {} }; } catch (e) { return { tags: [], rules: {}, err: e.message }; }
}
// Sprachsysteme wie beim Export (engine/fontbuilder.js): DFLT + latn, dazu die Schriften der automatischen Regeln
export function autoLangsys(a) {
  const L = ['languagesystem DFLT dflt;']; const ls = (a && a.langsys) || []; if (!ls.length) return L;
  L.push('languagesystem latn dflt;');
  for (const [sc, lang] of ls) { const d = 'languagesystem ' + sc + ' dflt;'; if (!L.includes(d)) L.push(d); if (lang && lang !== 'dflt') { const x = 'languagesystem ' + sc + ' ' + lang + ';'; if (!L.includes(x)) L.push(x); } }
  return L;
}
const autoBody = (a, t) => (a.rules && a.rules[t] ? a.rules[t].join('\n') : '');
const indent = (s) => s.split('\n').map((l) => (l ? '    ' + l : l)).join('\n');

export function featuresPage(p, chk) {
  const code = p.features || ''; const lines = code.split('\n'); syncView(code);
  const idx = []; let inPre = false; lines.forEach((l, i) => { let m; if (/^\s*feature\s+\w{4}\s*\{/.test(l)) inPre = false; /* Zeilen innerhalb eines „# Prefix:“ gehören zum Präfix (kein zweiter Eintrag, FE3-082) */
    if ((m = /^\s*(@[\w.\-]+)\s*=/.exec(l))) idx.push({ kind: 'Classes', name: m[1], line: i + 1 });
    if ((m = /^#\s*Prefix:\s*(.+?)\s*$/.exec(l))) { inPre = true; idx.push({ kind: 'Prefix', name: m[1], line: i + 1 }); return; }
    else if ((m = /^\s*(languagesystem|lookup|markClass|table)\b\s*([^\s;{]*)/.exec(l)) && !/^\s*lookup\s+\w+\s*;/.test(l) && !/^\s*(\s{2,}|\t)/.test(l) && !inPre) idx.push({ kind: 'Prefix', name: m[1] + (m[2] ? ' ' + m[2] : ''), line: i + 1 }); });
  const uf = userFeatures(code); const a = p.autoFeatures !== false ? autoInfo(p) : { tags: [], rules: {} };
  const userTags = new Set(uf.map((f) => f.tag)); const autoOnly = (a.tags || []).filter((t) => !userTags.has(t)); const genShow = (t) => autoOnly.includes(t) || uf.some((f) => f.tag === t && isAutoBody(f.body) && (a.tags || []).includes(t));
  const PLUS = { Prefix: 'data-fea-prefix-new', Classes: 'data-fea-pick="addCls"', Features: 'data-fea-pick="addFea"' };
  const grp = (k, items) => '<div class="fiGrpT">' + k + (PLUS[k] ? '<button class="feaGPlus" ' + PLUS[k] + ' title="Add ' + (k === 'Classes' ? 'a class' : k === 'Features' ? 'a feature' : 'a prefix') + '">+</button>' : '') + '</div>' + (items || '<div class="fiGrpE">none</div>');
  /* Fehler je Eintrag (nach Compile): rotes Zeichen, Klick springt zur Fehlerzeile */
  const errIn = (line) => { const r = entryRange(code, line); if (!r) return 0; const a = lineOf(code, r[0]), z = lineOf(code, Math.max(r[0], r[1] - 1)); for (const [l] of fea.errs) if (l >= a && l <= z) return l; return 0; };
  const mk = (line) => { const e = errIn(line); return e ? '<i class="feaErrMk" data-fea-errline="' + e + '" title="' + esc(fea.errs.get(e)) + '">!</i>' : ''; };
  const onL = (line) => (fea.multi.has(line) ? ' class="on"' : '');
  const userItems = uf.map((f) => { const can = (a.tags || []).includes(f.tag); const on = can && isAutoBody(f.body);
    return '<button draggable="true" data-fea-line="' + f.line + '"' + onL(f.line) + ' title="' + esc(feaName(f.tag)) + '">' + mk(f.line) + '<b>' + esc(f.tag) + (on ? ' <i class="feaA">auto</i>' : '') + '</b><em>' + esc(feaName(f.tag) || 'line ' + f.line) + '</em>' + (on ? '<i class="feaRef" data-fea-refresh="' + f.tag + '" title="Update this feature from the glyph names">⟳</i>' : '') + '</button>'; }).join('');
  const autoItems = autoOnly.map((t) => '<button data-fea-sel="' + t + '" class="feaGen' + (fea.sel === t ? ' on' : '') + '" title="Generated automatically from the glyph names"><b>' + esc(t) + ' <i class="feaA">auto</i></b><em>' + esc(feaName(t)) + '</em><i class="feaRef" data-fea-refresh="' + t + '" title="Update this feature from the glyph names">⟳</i></button>').join('');
  /* automatischer Präfix „Languagesystems“ wie in Glyphs: solange der eigene Code keine languagesystem-Zeilen hat */
  const lsAuto = p.autoFeatures !== false && !/^\s*languagesystem\b/m.test(code) ? autoLangsys(a) : null;
  const lsItem = lsAuto ? '<button data-fea-sel="__ls" class="feaGen' + (fea.sel === '__ls' ? ' on' : '') + '" title="Generated automatically from the scripts of your glyphs"><b>Languagesystems <i class="feaA">auto</i></b><em>' + lsAuto.length + ' line(s)</em></button>' : '';
  const side = '<aside class="fiSide"><div class="fiSideList">' + grp('Prefix', lsItem + idx.filter((x) => x.kind === 'Prefix').map((x) => '<button draggable="true" data-fea-line="' + x.line + '"' + onL(x.line) + '>' + mk(x.line) + '<b>' + esc(x.name) + '</b><em>line ' + x.line + '</em></button>').join('')) +
    grp('Classes', idx.filter((x) => x.kind === 'Classes').map((x) => '<button draggable="true" data-fea-line="' + x.line + '"' + onL(x.line) + '>' + mk(x.line) + '<b>' + esc(x.name) + '</b><em>line ' + x.line + '</em>' + (AUTO_CLASSES.some(([k]) => '@' + k === x.name) ? '<i class="feaRef" data-cls-refresh="' + esc(x.name.slice(1)) + '" title="Update this class from the glyph names">⟳</i>' : '') + '</button>').join('')) +
    grp('Features', userItems + (p.autoFeatures !== false ? autoItems : '')) /* wie Glyphs: nur Prefix, Classes, Features – automatische stehen bei den Features */ + '</div>' +
    '<div class="fiSideBar"><button class="pbtn feaDel" data-fea-del title="Remove the selected entries (Ctrl-click to select several)"' + (fea.multi.size ? '' : ' disabled') + '>−</button><button class="pbtn" data-fea-pick="addFea" title="Add a feature: searchable list of all feature tags">+ Feature</button><button class="pbtn" data-fea-pick="addCls" title="Add a class: empty or filled automatically">+ Class</button><button class="pbtn" data-fea-pick="tokens" title="Insert a token: classes and numbers that update themselves">Tokens</button><button class="pbtn" data-fea-pick="ckern" title="Kerning that only applies in a certain context">Context Kerning</button></div></aside>';
  let main = '<div class="fiMain">';
  if (fea.sel === '__ls' && lsAuto) {
    main += '<div class="feaGenBox"><div class="feaGenHead"><b>Languagesystems</b> <span class="muted">automatic prefix</span></div><pre class="feaGenCode">' + esc(lsAuto.join('\n')) + '</pre><div class="hint">Written on export from the scripts of your glyphs (e.g. locl for Turkish). Put your own languagesystem lines into the code to replace them.</div></div>';
  }
  if (fea.sel && genShow(fea.sel)) {
    main += '<div class="feaGenBox"><div class="feaGenHead"><b>' + esc(fea.sel) + '</b> <span class="muted">' + esc(feaName(fea.sel)) + '</span><span class="spacer"></span><label class="chk"><input type="checkbox" id="feaGenOn" checked> Generate automatically</label><button class="pbtn" data-fea-back>Back to code</button></div>' +
      '<pre class="feaGenCode">' + esc(autoBody(a, fea.sel)) + '</pre><div class="hint">This code is written from the glyph names every time you export. Turn off “Generate automatically” to copy it into your own code and change it.</div></div>';
  }
  if (fea.pick === 'addFea') main += addFeaBox(p);
  if (fea.pick === 'addCls') main += addClsBox();
  if (fea.pick === 'tokens') main += tokensBox();
  if (fea.pick === 'ckern') main += ckernBox();
  main += '<div id="feaHead" class="feaHead" hidden></div>';
  main += '<div class="feaWrap"' + ((fea.sel && genShow(fea.sel)) || (fea.sel === '__ls' && lsAuto) ? ' hidden' : '') + '><pre class="feaNums" id="feaNums"></pre><textarea id="feaCode" data-k="features" spellcheck="false" wrap="off">' + esc(viewText(code)) + '</textarea></div>';
  main += '<div id="feaNoteBar" class="feaNoteBar" hidden></div>';
  // Benannte Stylistic Sets: Zeilen mit Sprache, +/− (Handbuch), sichtbar für das gewählte ssXX
  const ssTag = [viewTag(code), fea.sel].find((t) => t && /^ss\d\d$/.test(t));
  if (ssTag) { const L = ((p.ssNameLangs || {})[ssTag] || []);
    const row = (lang, val, i) => '<div class="feaSSRow">' + (i < 0 ? '<select disabled><option>Default</option></select><input data-ssname="' + ssTag + '" value="' + esc(val) + '" placeholder="e.g. Single-storey a" spellcheck="false">' : '<select data-sslang-l="' + i + '">' + PROP_LANGS.map(([c, n]) => '<option value="' + c + '"' + (c === lang ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select><input data-sslang-v="' + i + '" value="' + esc(val) + '" spellcheck="false"><button class="pbtn" data-sslang-del="' + i + '" title="Remove this name">−</button>') + '</div>';
    main = main.replace('<div class="feaWrap"', '<div class="feaSS" data-ss-tag="' + ssTag + '"><div class="fiGrpT">Name of ' + ssTag + '<button class="feaGPlus" data-sslang-add title="Add a name in another language">+</button></div>' + row('dflt', (p.ssNames || {})[ssTag] || '', -1) + L.map((x, i) => row(x.language, x.value, i)).join('') + '<div class="hint">Apps show this name in their OpenType menus (name table, featureNames).</div></div><div class="feaWrap"'); }
  main += '<div class="fiActs feaActs"><button class="btn" id="feaUpdate" title="Read the glyph names again: adds the automatic features to the list and refreshes them">Update</button><button class="btn primary" id="feaCheck">Compile</button><span id="feaOut" class="muted"></span><span class="spacer"></span>' + chk('autoFeatures', p.autoFeatures !== false, 'Automatic features', 'liga, smcp, frac, locl, ss01 … are written from the glyph names') + '</div><ul id="feaErr" class="feaErr"></ul></div>';
  return '<div class="fiSplit">' + side + main + '</div>';
}

// ---- Tokens: kurze Liste mit Beispielen zum Einfügen ----
const TOKENS = [
  ['$[category == "Letter"]', 'All letters'], ['$[case == upper]', 'All uppercase glyphs'], ['$[name endswith ".sc"]', 'All glyphs ending in .sc'], ['$[name like "a*"]', 'Glyph names starting with a'],
  ['$[script == "latin" and case == lower]', 'Latin lowercase'], ['$[countOfUnicodes == 0 and export == YES]', 'Exporting glyphs without Unicode'], ['$padding', 'A number value of the current master (Font Info › Masters › Number Values)'], ['${padding*2}', 'Number value with arithmetic (+ - * /)'], ['${a:width}', 'A glyph property: width, LSB, RSB …'], ['${a:anchors.top.x}', 'Position of an anchor'],
];
function tokensBox() { return '<div class="feaPick"><div class="feaPickHead"><b>Insert Token</b><span class="spacer"></span><button class="pbtn" data-fea-pick-close>×</button></div>' + TOKENS.map(([t, d], i) => '<button data-fea-token="' + i + '"><code>' + esc(t) + '</code><em>' + esc(d) + '</em></button>').join('') + '<div class="hint">Tokens are replaced on export. Example: <code>@lower = [$[case == lower]];</code></div></div>'; }
// ---- Kontext-Kerning: Formular, das gültigen Feature-Code in „kern“ schreibt ----
function ckernBox() {
  const f = (id, l, ph) => '<label class="fi"><span>' + l + '</span><input id="' + id + '" placeholder="' + ph + '" spellcheck="false"></label>';
  return '<div class="feaPick ck"><div class="feaPickHead"><b>Contextual Kerning</b><span class="spacer"></span><button class="pbtn" data-fea-pick-close>×</button></div>' +
    '<div class="ckGrid">' + f('ckBefore', 'Before (optional)', 'e.g. f or @L_f') + f('ckLeft', 'Left', 'e.g. T or @L_T') + f('ckRight', 'Right', 'e.g. o or @R_o') + f('ckAfter', 'After (optional)', 'e.g. period') + f('ckVal', 'Value', '-40') + '</div>' +
    '<pre class="ckPrev" id="ckPrev"></pre><div class="fiActs"><span class="muted" id="ckMsg"></span><button class="btn primary" data-ck-insert>Insert into kern</button></div>' +
    '<div class="hint">The pair is only kerned when the context matches. Several glyphs: [T Tcaron] or a kerning group @L_T. Your normal kerning stays (the code goes next to “# Automatic Code”).</div></div>';
}
export function ckernLine(before, left, right, after, val) {
  const part = (s) => String(s || '').trim(); const L = part(left), R = part(right), B = part(before), A = part(after); const v = Math.round(+val);
  if (!L || !R) return { err: 'Left and right are needed.' }; if (!isFinite(v) || String(val).trim() === '') return { err: 'Type a value, e.g. -40.' };
  const known = (t) => t.split(/[\s\[\]]+/).filter(Boolean).every((n) => n.startsWith('@') || app.font.glyph(n));
  for (const t of [B, L, R, A].filter(Boolean)) if (!known(t)) return { err: '“' + t + '” is not a glyph in this font.' };
  return { line: 'pos ' + (B ? B + ' ' : '') + L + "' " + v + ' ' + R + (A ? ' ' + A : '') + ';' };
}
// In den kern-Code einfügen (Feature anlegen, falls nötig; # Automatic Code bleibt für die normalen Paare)
export function insertCkern(code, line) {
  const uf = userFeatures(code).find((f) => f.tag === 'kern');
  if (!uf) return (code.replace(/\s*$/, '') + '\n\nfeature kern {\n    # Automatic Code\n    ' + line + '\n} kern;\n').replace(/^\n+/, '');
  const body = uf.body.replace(/\s*$/, '') + '\n    ' + line + '\n';
  const head = code.slice(uf.start, uf.end).replace(/\{[\s\S]*\}/, '{' + body + '}');
  return code.slice(0, uf.start) + head + code.slice(uf.end);
}

// Klicks und Eingaben; gibt true zurück, wenn neu gezeichnet werden soll
const lineOf = (code, off) => (code.slice(0, off).match(/\n/g) || []).length + 1;
const offOf = (code, line) => { let o = 0; for (let i = 1; i < line; i++) { const n = code.indexOf('\n', o); if (n < 0) return code.length; o = n + 1; } return o; };
/* Bereich eines Eintrags im Code (Feature-Block, Klasse bis „;“, Lookup-Block, Präfix bis zum nächsten Präfix/Feature) */
export function entryRange(code, line) {
  const a = offOf(code, line); const rest = code.slice(a); const first = rest.split('\n')[0]; let m;
  const f = userFeatures(code).find((x) => x.line === line); if (f) return [f.start, f.end];
  if (/^\s*@[\w.\-]+\s*=/.test(first)) { const e = rest.indexOf(';'); return [a, a + (e < 0 ? first.length : e + 1)]; }
  if ((m = /^\s*lookup\s+(\w+)\s*(\w+\s*)?\{/.exec(first))) { const re = new RegExp('\\}\\s*' + m[1] + '\\s*;'); const r = re.exec(rest); return [a, a + (r ? r.index + r[0].length : first.length)]; }
  if (/^#\s*Prefix:/.test(first)) { const r = /\n(#\s*Prefix:|[ \t]*feature\s+\w{4}\s*\{)/.exec(rest); return [a, a + (r ? r.index : rest.length)]; }
  return [a, a + first.length];
}
/* Handbuch: der Editor zeigt den Code des gewählten Eintrags (Präfix, Klasse, Feature); ohne Wahl den ganzen Code */
export const feaView = { key: null, a: 0, z: -1 };
const firstLine = (code, line) => (code.split('\n')[line - 1] || '').trim();
export function setView(code, line) { if (line == null) { feaView.key = null; feaView.z = -1; return; } const r = entryRange(code, line); feaView.key = firstLine(code, line); feaView.a = r[0]; feaView.z = r[1]; }
export function syncView(code) { if (!feaView.key) { feaView.z = -1; return; } const i = code.split('\n').findIndex((l) => l.trim() === feaView.key); if (i < 0) { feaView.key = null; feaView.z = -1; return; } const r = entryRange(code, i + 1); feaView.a = r[0]; feaView.z = r[1]; }
export const viewText = (code) => (feaView.z < 0 ? code : code.slice(feaView.a, feaView.z));
export const viewLine0 = (code) => (feaView.z < 0 ? 0 : lineOf(code, feaView.a) - 1);
export function viewSet(p, txt) { const code = p.features || ''; if (feaView.z < 0) { p.features = txt; return; } p.features = code.slice(0, feaView.a) + txt + code.slice(feaView.z); feaView.z = feaView.a + txt.length; const f = txt.split('\n')[0].trim(); if (f) feaView.key = f; }
export function viewFeature(p, tag) { const f = userFeatures(p.features || '').find((x) => x.tag === tag); if (f) setView(p.features, f.line); }
export const viewTag = (code) => { if (feaView.z < 0) return null; const m = /^\s*feature\s+(\w{4})\b/.exec(viewText(code)); return m ? m[1] : null; };
let lastMods = { ctrl: false, shift: false }, lastDown = null;
if (typeof document !== 'undefined') document.addEventListener('mousedown', (e) => { lastMods = { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey }; lastDown = e.target; }, true);
export function featuresClick(t, p) {
  const sub = lastDown && lastDown.closest && lastDown.closest('[data-fea-errline], [data-fea-refresh], [data-cls-refresh]'); const D = sub && t.contains(sub) ? sub.dataset : t.dataset || {};
  if (D.feaErrline != null) { window.__ffFeaGoto && window.__ffFeaGoto(+D.feaErrline); return 'keep'; }
  if (D.feaRefresh != null) { fea.sel = D.feaRefresh; return true; }
  if (D.clsRefresh != null) { const k = D.clsRefresh; const re = new RegExp('(@' + k.replace(/[.\-]/g, '\\$&') + '\\s*=\\s*\\[)[^\\]]*(\\])'); p.features = (p.features || '').replace(re, (m0, a, b) => a + ' ' + autoClass(k).join(' ') + ' ' + b); return true; }
  if (D.feaPrefixNew != null) { const code = p.features || ''; let n = 1, nm = 'Prefix'; while (new RegExp('^#\\s*Prefix:\\s*' + nm + '\\s*$', 'm').test(code)) nm = 'Prefix ' + ++n; const ins = '# Prefix: ' + nm + '\n\n'; const fp = /^(?!#\s*Prefix:)[ \t]*(feature\s+\w{4}\s*\{|@[\w.\-]+\s*=)/m.exec(code); const at = /^#\s*Prefix:/m.test(code) && fp ? fp.index : 0; p.features = code.slice(0, at) + ins + code.slice(at); fea.multi = new Set([lineOf(p.features, at)]); return true; }
  if (D.feaDel != null) { let code = p.features || ''; const rs = [...fea.multi].map((l) => entryRange(code, l)).filter(Boolean).sort((x, y) => y[0] - x[0]); for (const [a, z] of rs) { let z2 = z; while (code[z2] === '\n') z2++; code = code.slice(0, a) + code.slice(z2); } p.features = code.replace(/^\n+/, ''); fea.multi.clear(); return true; }
  if (D.feaLine != null && lastMods.shift && fea.anchor != null) { /* Umschalt-Klick wählt einen Bereich wie in Glyphs */ const bs = [...document.querySelectorAll('[data-fea-line]')]; const i0 = bs.findIndex((b) => +b.dataset.feaLine === fea.anchor), i1 = bs.indexOf(t); if (i0 >= 0 && i1 >= 0) { fea.multi = new Set(bs.slice(Math.min(i0, i1), Math.max(i0, i1) + 1).map((b) => +b.dataset.feaLine)); bs.forEach((b) => b.classList.toggle('on', fea.multi.has(+b.dataset.feaLine))); const db = document.querySelector('[data-fea-del]'); if (db) db.disabled = !fea.multi.size; return 'keep'; } }
  if (D.feaLine != null) fea.anchor = +D.feaLine;
  if (D.feaLine != null) { const l = +D.feaLine; if (lastMods.ctrl) { if (fea.multi.has(l)) fea.multi.delete(l); else fea.multi.add(l); t.classList.toggle('on', fea.multi.has(l)); const db = document.querySelector('[data-fea-del]'); if (db) db.disabled = !fea.multi.size; return 'keep'; }
    fea.multi = new Set([l]); document.querySelectorAll('[data-fea-line].on').forEach((x) => x.classList.remove('on')); t.classList.add('on'); const db = document.querySelector('[data-fea-del]'); if (db) db.disabled = false; return false; }
  if (D.feaSel != null) { fea.sel = D.feaSel; return true; }
  if (D.sslangAdd != null) { const tag = t.closest('[data-ss-tag]').dataset.ssTag; p.ssNameLangs = p.ssNameLangs || {}; const L = (p.ssNameLangs[tag] = p.ssNameLangs[tag] || []); const used = new Set(L.map((x) => x.language)); const nx = PROP_LANGS.find(([c]) => c !== 'ENG' && !used.has(c)); L.push({ language: nx ? nx[0] : 'DEU', value: '' }); return true; }
  if (D.sslangDel != null) { const tag = t.closest('[data-ss-tag]').dataset.ssTag; const L = (p.ssNameLangs || {})[tag] || []; L.splice(+D.sslangDel, 1); if (!L.length) { delete p.ssNameLangs[tag]; if (!Object.keys(p.ssNameLangs).length) delete p.ssNameLangs; } return true; }
  if (D.feaBack != null) { fea.sel = null; return true; }
  if (D.feaPick != null) { fea.pick = fea.pick === D.feaPick ? null : D.feaPick; return true; }
  if (D.feaPickClose != null) { fea.pick = null; return true; }
  if (D.feaNew != null) { const tag = D.feaNew; const a = autoInfo(p); const can = (a.tags || []).includes(tag); p.features = ((p.features || '').replace(/\s*$/, '') + '\n\nfeature ' + tag + ' {\n' + (can ? '    # Automatic Code\n' : tag === 'cpsp' ? cpspCode(p) : '    \n') + '} ' + tag + ';\n').replace(/^\n+/, ''); viewFeature(p, tag); fea.pick = null; return true; }
  if (D.clsNew != null) { const k = D.clsNew; const nm = k === '' ? 'NewClass' : k; const body = k === '' ? ' ' : ' ' + autoClass(k).join(' ') + ' '; let name = nm, i = 2; while (new RegExp('@' + name + '\\s*=').test(p.features || '')) name = nm + i++;
    { const code = p.features || ''; const def = '@' + name + ' = [' + body + '];\n'; let at = -1, m; const re = /^@[\w.\-]+\s*=[^;]*;[ \t]*\n?/gm; while ((m = re.exec(code))) at = m.index + m[0].length; /* neue Klasse hinter die letzte Klasse, sonst vor das erste Feature */
      if (at < 0) { const f = /^[ \t]*(feature\s+\w{4}|lookup\s+\w+)[^;\n]*\{/m.exec(code); at = f ? f.index : code.length; }
      const pre = code.slice(0, at), post = code.slice(at); const ins = (pre && !pre.endsWith('\n') ? '\n' : '') + def + (post && !/^\s*@/.test(post) && !post.startsWith('\n') ? '\n' : '');
      p.features = pre + ins + post; fea.multi = new Set([lineOf(p.features, pre.length + (ins.startsWith('\n') ? 1 : 0))]); } fea.pick = null; return true; }
  if (D.feaToken != null) { const tok = TOKENS[+D.feaToken][0]; const ta = document.querySelector('#feaCode'); if (ta) { ta.focus(); ta.setRangeText(tok, ta.selectionStart, ta.selectionEnd, 'end'); viewSet(p, ta.value); } return 'keep'; }
  if (D.ckInsert != null) { const r = ckernLine(...['ckBefore', 'ckLeft', 'ckRight', 'ckAfter', 'ckVal'].map((id) => document.getElementById(id).value)); if (r.err) { document.getElementById('ckMsg').textContent = r.err; document.getElementById('ckMsg').style.color = 'var(--err)'; return 'keep'; } p.features = insertCkern(p.features || '', r.line); fea.pick = null; return true; }
  if (t.id === 'feaGenOn' && !t.checked && userFeatures(p.features || '').some((x) => x.tag === fea.sel)) { const tag = fea.sel; const f = userFeatures(p.features).find((x) => x.tag === tag); p.features = p.features.slice(0, f.start) + p.features.slice(f.start, f.end).replace(/\{[\s\S]*\}/, '{\n' + indent(autoBody(autoInfo(p), tag)) + '\n}') + p.features.slice(f.end); viewFeature(p, tag); fea.sel = null; return true; }
  if (t.id === 'feaGenOn' && !t.checked) { const tag = fea.sel; const a = autoInfo(p); p.features = (p.features || '').replace(/\s*$/, '') + '\n\nfeature ' + tag + ' {\n' + indent(autoBody(a, tag)) + '\n} ' + tag + ';\n'; p.features = p.features.replace(/^\n+/, ''); viewFeature(p, tag); fea.sel = null; return true; }
  if (D.feaAuto != null) { const tag = D.feaAuto; const f = userFeatures(p.features || '').find((x) => x.tag === tag); if (!f) return true; const a = autoInfo(p);
    const nb = t.checked ? '\n    # Automatic Code\n' : '\n' + indent(autoBody(a, tag)) + '\n';
    p.features = p.features.slice(0, f.start) + p.features.slice(f.start, f.end).replace(/\{[\s\S]*\}/, '{' + nb + '}') + p.features.slice(f.end); return true; }
  return false;
}
export function featuresInput(t, p) {
  if (t.dataset.feaNote != null) { setFeatureNote(p, t.dataset.feaNote, t.value); return 'keep'; }
  if (t.dataset.sslangL != null || t.dataset.sslangV != null) { const tag = t.closest('[data-ss-tag]').dataset.ssTag; const i = +(t.dataset.sslangL ?? t.dataset.sslangV); const L = (((p.ssNameLangs = p.ssNameLangs || {})[tag]) = p.ssNameLangs[tag] || []); if (!L[i]) return 'keep'; if (t.dataset.sslangL != null) L[i].language = t.value; else L[i].value = t.value; return 'keep'; }
  if (t.dataset.ssname != null) { p.ssNames = p.ssNames || {}; if (t.value.trim()) p.ssNames[t.dataset.ssname] = t.value; else delete p.ssNames[t.dataset.ssname]; if (!Object.keys(p.ssNames).length) delete p.ssNames; return true; }
  if (/^ck(Before|Left|Right|After|Val)$/.test(t.id)) { const r = ckernLine(...['ckBefore', 'ckLeft', 'ckRight', 'ckAfter', 'ckVal'].map((id) => document.getElementById(id).value)); document.getElementById('ckPrev').textContent = r.line || ''; const m = document.getElementById('ckMsg'); m.textContent = r.err || ''; m.style.color = r.err ? 'var(--err)' : ''; return true; }
  return false;
}

// ---- + Feature: searchable tag list; + Class: empty or automatic classes (like Glyphs) ----
const ALL_TAGS = ['aalt', 'abvs', 'afrc', 'akhn', 'blwf', 'c2sc', 'calt', 'case', 'ccmp', 'clig', 'cpsp', 'curs', 'dist', 'dlig', 'dnom', 'expt', 'falt', 'fina', 'frac', 'fwid', 'half', 'haln', 'halt', 'hist', 'hlig', 'hwid', 'init', 'isol', 'ital', 'jalt', 'kern', 'liga', 'lnum', 'locl', 'mark', 'medi', 'mgrk', 'mkmk', 'nalt', 'nukt', 'numr', 'onum', 'opbd', 'ordn', 'ornm', 'palt', 'pcap', 'pkna', 'pnum', 'pref', 'pres', 'pstf', 'psts', 'pwid', 'rclt', 'rkrf', 'rlig', 'rphf', 'rtbd', 'rtla', 'rvrn', 'salt', 'sinf', 'size', 'smcp', 'smpl', 'subs', 'sups', 'swsh', 'titl', 'tnum', 'twid', 'unic', 'vert', 'vkna', 'vpal', 'vrt2', 'zero',
  ...Array.from({ length: 20 }, (_, i) => 'ss' + String(i + 1).padStart(2, '0')), ...Array.from({ length: 10 }, (_, i) => 'cv' + String(i + 1).padStart(2, '0'))];
function addFeaBox(p) {
  const have = new Set(userFeatures(p.features || '').map((f) => f.tag)); const a = autoInfo(p); const can = new Set(a.tags || []);
  return '<div class="fiPick feaAddBox"><div class="ckHead"><b>Add Feature</b><span class="spacer"></span><button class="pbtn" data-fea-pick-close>×</button></div><input id="feaTagQ" placeholder="Search tag or name, e.g. small caps" spellcheck="false"><div class="fiPickList" id="feaTagList">' +
    ALL_TAGS.map((t) => '<button data-fea-new="' + t + '"' + (have.has(t) ? ' disabled' : '') + ' data-q="' + (t + ' ' + (feaName(t) || '')).toLowerCase() + '"><b>' + t + '</b>' + (can.has(t) ? ' <i class="feaA">auto</i>' : '') + '<em>' + esc(feaName(t) || '') + '</em></button>').join('') + '</div></div>';
}
const AUTO_CLASSES = [['All', 'All exporting glyphs'], ['AllLetters', 'All letters'], ['Uppercase', 'Uppercase letters'], ['Lowercase', 'Lowercase letters'], ['SmallCaps', 'Small capitals (.sc, .smcp)'], ['Figures', 'All figures'], ['DefaultFigures', 'Figures without suffix'], ['CombiningMarks', 'Combining marks (…comb)'], ['Punctuation', 'Punctuation'], ['Ligatures', 'Ligatures (f_i …)']];
export const autoClassNames = () => AUTO_CLASSES.map(([k]) => k);
export function autoClass(k) {
  const gs = app.font.glyphs.filter((g) => g.export !== false && g.name !== '.notdef' && g.name !== 'space'); const info = (g) => GW.glyphInfo(g.name) || {};
  const f = { All: () => true, AllLetters: (g) => info(g).category === 'Letter', Uppercase: (g) => info(g).category === 'Letter' && info(g).case === 'upper', Lowercase: (g) => info(g).category === 'Letter' && info(g).case === 'lower' && !/\.(sc|smcp|c2sc)$/.test(g.name),
    SmallCaps: (g) => /\.(sc|smcp|c2sc)$/.test(g.name), Figures: (g) => info(g).category === 'Number', DefaultFigures: (g) => info(g).category === 'Number' && !g.name.includes('.'), CombiningMarks: (g) => info(g).category === 'Mark' || /comb(\.|$)/.test(g.name), Punctuation: (g) => info(g).category === 'Punctuation', Ligatures: (g) => info(g).subCategory === 'Ligature' || /_/.test(g.name) }[k] || (() => false);
  return gs.filter(f).map((g) => g.name);
}
function addClsBox() {
  return '<div class="fiPick feaAddBox"><div class="ckHead"><b>Add Class</b><span class="spacer"></span><button class="pbtn" data-fea-pick-close>×</button></div><div class="fiPickList"><button data-cls-new=""><b>New Empty Class</b><em>@NewClass = [ ];</em></button>' +
    AUTO_CLASSES.map(([k, d]) => { const n = autoClass(k).length; return '<button data-cls-new="' + k + '"' + (n ? '' : ' disabled') + '><b>@' + k + '</b> <span class="muted">' + n + '</span><em>' + esc(d) + ' – filled from the glyphs of this font</em></button>'; }).join('') + '</div></div>';
}
document.addEventListener('keydown', (e) => { if (e.target.id !== 'feaTagQ' || !/^(ArrowDown|ArrowUp|Enter)$/.test(e.key)) return; e.preventDefault(); e.stopPropagation();
  const L = [...document.querySelectorAll('#feaTagList [data-fea-new]')].filter((b) => !b.hidden && !b.disabled); if (!L.length) return; let i = L.findIndex((b) => b.classList.contains('kbd'));
  if (e.key === 'Enter') { (L[i < 0 ? 0 : i]).click(); return; } L.forEach((b) => b.classList.remove('kbd')); i = e.key === 'ArrowDown' ? (i + 1) % L.length : (i <= 0 ? L.length - 1 : i - 1); L[i].classList.add('kbd'); L[i].scrollIntoView({ block: 'nearest' }); }, true);
document.addEventListener('input', (e) => { if (e.target.id !== 'feaTagQ') return; const q = e.target.value.toLowerCase().trim(); document.querySelectorAll('#feaTagList [data-fea-new]').forEach((b) => { b.hidden = !!q && !b.dataset.q.includes(q); }); });

/* Capital Spacing (wie Glyphs über das Plus-Menü): Großbuchstaben etwas sperren, Wert nach UPM */
function cpspCode(p) { const u = Math.max(1, Math.round((+p.unitsPerEm || 1000) / 200)); const hasCls = /@Uppercase\s*=/.test(p.features || ''); return (hasCls ? '' : '    @CPSP_Uppercase = [' + autoClass('Uppercase').join(' ') + '];\n') + '    pos ' + (hasCls ? '@Uppercase' : '@CPSP_Uppercase') + ' <' + u + ' 0 ' + 2 * u + ' 0>;\n'; }

// ---- Notiz und Spezifikations-Link je Feature (wie Glyphs: Notes-Feld, Spec-Knopf) ----
const SPEC_PAGES = [['ae', 'a', 'e'], ['fj', 'f', 'j'], ['ko', 'k', 'o'], ['pt', 'p', 't'], ['uz', 'u', 'z']];
export function specURL(tag) {
  const t = String(tag || '').toLowerCase(); if (!/^[a-z0-9]{4}$/.test(t)) return '';
  if (/^ss\d\d$/.test(t)) return 'https://learn.microsoft.com/en-us/typography/opentype/spec/features_pt#tag-ss01---ss20';
  if (/^cv\d\d$/.test(t)) return 'https://learn.microsoft.com/en-us/typography/opentype/spec/features_ae#tag-cv01---cv99';
  const pg = SPEC_PAGES.find(([, a, b]) => t[0] >= a && t[0] <= b); return pg ? 'https://learn.microsoft.com/en-us/typography/opentype/spec/features_' + pg[0] + '#tag-' + t : '';
}
/* Feature an einer Zeile des Codes (1-basiert) */
export function featureAtLine(code, line) { const f = userFeatures(code).find((x) => { const a = code.slice(0, x.start).split('\n').length, b = code.slice(0, x.end).split('\n').length; return line >= a && line <= b; }); return f ? f.tag : null; }
export function showNoteBar(p, tag) {
  const head = document.getElementById('feaHead'), bar = document.getElementById('feaNoteBar'); if (!bar) return;
  if (!tag) { bar.hidden = true; bar.dataset.tag = ''; if (head) { head.hidden = true; head.dataset.tag = ''; } return; }
  if (bar.dataset.tag === tag && !bar.hidden) return; bar.dataset.tag = tag; bar.hidden = false; const u = specURL(tag);
  /* über dem Code: Name, „Generate Feature Automatically“, rechts Spec (Handbuch) */
  if (head) { const code = p.features || ''; const f = userFeatures(code).find((x) => x.tag === tag); const can = !!f && (autoInfo(p).tags || []).includes(tag); const on = can && isAutoBody(f.body);
    head.hidden = false; head.dataset.tag = tag; head.innerHTML = '<b>' + esc(tag) + '</b><span class="muted">' + esc(feaName(tag)) + '</span>' + (can ? '<label class="chk feaTog" title="Ductus writes the rules from the glyph names. Off = your own code."><input type="checkbox" data-fea-auto="' + esc(tag) + '"' + (on ? ' checked' : '') + '> Generate Feature Automatically</label>' : '') + '<span class="spacer"></span>' + (u ? '<a class="pbtn" href="' + u + '" target="_blank" rel="noopener" title="Open the OpenType specification for this feature">Spec</a>' : ''); }
  /* Handbuch: solange „Generate Feature Automatically“ an ist, steht der erzeugte Code (nur lesbar) im Editor statt des Platzhalters */
  { const wrap = document.querySelector('#fiSheet .feaWrap'); let pv = document.getElementById('feaAutoView'); const f = userFeatures(p.features || '').find((x) => x.tag === tag); const on = !!f && p.autoFeatures !== false && isAutoBody(f.body) && (autoInfo(p).tags || []).includes(tag);
    if (on && wrap) { if (!pv) { pv = document.createElement('pre'); pv.id = 'feaAutoView'; pv.className = 'feaGenCode'; pv.title = 'Written from the glyph names on export. Switch off “Generate Feature Automatically” to edit it.'; wrap.parentNode.insertBefore(pv, wrap); } pv.textContent = autoBody(autoInfo(p), tag); wrap.hidden = true; }
    else { if (pv) pv.remove(); if (wrap && !(fea.sel && wrap.hidden && document.querySelector('#fiSheet .feaGenBox'))) wrap.hidden = false; } }
  /* unter dem Code: Notiz, Höhe über die Trennlinie ziehbar */
  const h = (app.settings && app.settings.feaNoteH) || 54;
  bar.innerHTML = '<div class="feaNoteGrip" title="Drag to resize the note"></div><textarea data-fea-note="' + esc(tag) + '" placeholder="Note for ' + esc(tag) + ' (saved in the file, not exported)" spellcheck="false" style="height:' + h + 'px">' + esc((p.featureNotes || {})[tag] || '') + '</textarea>';
  const g = bar.querySelector('.feaNoteGrip'); g.onmousedown = (e) => { e.preventDefault(); const ta = bar.querySelector('textarea'); const y0 = e.clientY, h0 = ta.offsetHeight;
    const mv = (ev) => { ta.style.height = Math.max(24, Math.min(400, h0 - (ev.clientY - y0))) + 'px'; }; const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); if (app.settings) { app.settings.feaNoteH = ta.offsetHeight; try { window.__ff && window.__ff.saveSettings && window.__ff.saveSettings(); } catch (x) { /* */ } } };
    document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up); };
}
/* Seitenleiste folgt dem Tippen (neues Feature erscheint gleich) */
let sideT = 0;
export function refreshSide(root, p) { clearTimeout(sideT); sideT = setTimeout(() => { const old = root.querySelector('.fiSplit > .fiSide'); if (!old) return; const tmp = document.createElement('div'); tmp.innerHTML = featuresPage(p, () => ''); const nw = tmp.querySelector('.fiSide'); if (nw && nw.innerHTML !== old.innerHTML) { const st = old.querySelector('.fiSideList') && old.querySelector('.fiSideList').scrollTop; old.replaceWith(nw); const L = nw.querySelector('.fiSideList'); if (L && st) L.scrollTop = st; } }, 350); }
export function setFeatureNote(p, tag, text) { p.featureNotes = p.featureNotes || {}; if (String(text).trim()) p.featureNotes[tag] = text; else delete p.featureNotes[tag]; if (!Object.keys(p.featureNotes).length) delete p.featureNotes; }

/* Nach Compile: Fehlerzeichen in der Seitenleiste aktualisieren */
export function markSide(root, code) {
  root.querySelectorAll('[data-fea-line]').forEach((b) => { const old = b.querySelector('.feaErrMk'); if (old) old.remove(); const r = entryRange(code, +b.dataset.feaLine); const a = lineOf(code, r[0]), z = lineOf(code, Math.max(r[0], r[1] - 1));
    let e = 0; for (const [l] of fea.errs) if (l >= a && l <= z) { e = l; break; } if (e) b.insertAdjacentHTML('afterbegin', '<i class="feaErrMk" data-fea-errline="' + e + '" title="' + esc(fea.errs.get(e)) + '">!</i>'); });
}
/* Korrekturvorschlag (Schraubenschlüssel): unbekannte Glyphe → ähnlichster vorhandener Name */
function dist(a, b) { const m = a.length, n = b.length; const d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
export function fixFor(msg, code) {
  const m = /(?:Glyphe „(.+?)“ gibt es nicht|glyph “(.+?)” does not exist|unknown glyph[^\w]*([\w.\-]+))/i.exec(msg || ''); if (m) { const from = m[1] || m[2] || m[3]; let best = null, bd = 1e9; for (const g of app.font.glyphs) { const d = dist(from, g.name) * 2 + (dist(from.toLowerCase(), g.name.toLowerCase()) ? 0 : -1); if (d < bd) { bd = d; best = g.name; } } if (best && bd <= Math.max(4, (2 * from.length) / 3)) return { from, to: best, label: 'Replace with “' + best + '”' }; }
  if (/semicolon/i.test(msg || '')) return { semi: true, label: 'Add “;”' };
  return null;
}
export function applyFix(code, line, fx) {
  const L = code.split('\n'); const i = line - 1; if (!L[i] && L[i] !== '') return code;
  if (fx.semi) L[i] = L[i].replace(/\s*(#.*)?$/, (m0, c) => ';' + (c ? ' ' + c : ''));
  else L[i] = L[i].replace(new RegExp('(^|[^\\w.\\-])' + fx.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w.\\-])'), (m0, a) => a + fx.to);
  return L.join('\n');
}

/* Einträge der Seitenleiste ziehen (FE3-089) und Kontextmenü (FE3-090): verschiebt bzw. dupliziert den Code-Block */
export function moveEntry(p, from, to) {
  let code = p.features || ''; const A = entryRange(code, from), B = entryRange(code, to); if (!A || !B || from === to) return false;
  let z = A[1]; while (code[z] === '\n') z++; const blk = code.slice(A[0], A[1]).replace(/\n*$/, '') + '\n\n';
  const down = B[0] > A[0]; code = code.slice(0, A[0]) + code.slice(z);
  let at = down ? B[1] - (z - A[0]) : B[0]; if (down) { while (code[at] === '\n') at++; }
  const pre = code.slice(0, at); p.features = (pre && !pre.endsWith('\n') ? pre + '\n\n' : pre) + blk + code.slice(at).replace(/^\n+/, ''); p.features = p.features.replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '');
  fea.multi = new Set([lineOf(p.features, (pre && !pre.endsWith('\n') ? pre.length + 2 : pre.length))]); return true;
}
export function duplicateEntry(p, line) {
  const code = p.features || ''; const r = entryRange(code, line); if (!r) return false; let blk = code.slice(r[0], r[1]).replace(/\n*$/, '');
  const mF = /^\s*feature\s+(\w{4})/.exec(blk), mC = /^\s*@([\w.\-]+)\s*=/.exec(blk), mL = /^\s*lookup\s+(\w+)/.exec(blk);
  if (mC) { let n = mC[1] + '_copy', i = 2; while (new RegExp('@' + n + '\\s*=').test(code)) n = mC[1] + '_copy' + i++; blk = blk.replace('@' + mC[1], '@' + n); }
  else if (mL) { let n = mL[1] + '_copy', i = 2; while (new RegExp('lookup\\s+' + n + '\\b').test(code)) n = mL[1] + '_copy' + i++; blk = blk.split(mL[1]).join(n); }
  const at = r[1]; p.features = code.slice(0, at).replace(/\n*$/, '') + '\n\n' + blk + '\n' + code.slice(at).replace(/^\n*/, '\n'); fea.multi = new Set([lineOf(p.features, code.slice(0, at).replace(/\n*$/, '').length + 2)]); return !!(mF || mC || mL || true);
}

