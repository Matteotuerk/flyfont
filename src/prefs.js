// Ductus – Preferences (Strg+,): Sample Strings, eigene Tastenkürzel, Appearance, Glyph Data
import { openPinnedSamples, isSamplePinned } from './samplepin.js';
import { app, saveSettings, toast, commands, cmdById, changed } from './app.js';
import { resetKeyMap, dialog, MENU_SPEC } from './main.js';
import { customGlyphDataDlg } from './glyphtools.js';
import { DRAW_COLOR_DEFAULTS } from './editview.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PAGES = [['updates', 'Updates'], ['appearance', 'Appearance'], ['user', 'User Settings'], ['samples', 'Sample Strings'], ['sharing', 'Sharing'], ['addons', 'Addons'], ['shortcuts', 'Shortcuts'], ['glyphdata', 'Glyph Data']];
let page = 'samples', root = null, rec = null, q = '', kf = 'all'; const kClosed = new Set();

// ---- Sample Strings ----
export const DEFAULT_SAMPLES = ['nnnonnoonoooo', 'HHHOHHOOHOOOO', 'Hamburgefonstiv', 'The quick brown fox jumps over the lazy dog', 'Sphinx of black quartz, judge my vow', 'Zwölf Boxkämpfer jagen Viktor quer über den großen Sylter Deich', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz', '0123456789', 'AVATAR WAVE LYT TOYOTA', 'office affine fluffy'];
const allSamples = () => (app.settings.sampleStrings && app.settings.sampleStrings.length ? app.settings.sampleStrings : DEFAULT_SAMPLES);
/* Zeilen mit „# Name“ sind Gruppen-Überschriften (wie die Gruppen der Probetexte in Glyphs) */
export const samples = () => allSamples().filter((t) => !/^#\s/.test(t));
export async function sampleTextDlg() {
  if (isSamplePinned()) { openPinnedSamples(allSamples, useSample); return; }
  const list = samples();
  let si = -1; const rows = allSamples().map((t) => { if (/^#\s/.test(t)) return '<div class="smpGroup" style="font-weight:600;margin:8px 0 2px;color:#2f4d8a">' + esc(t.replace(/^#\s*/, '')) + '</div>'; const i = ++si; return '<label class="chk"><input type="radio" name="smp" value="' + i + '"' + (i === (app.settings.sampleIdx || 0) % list.length ? ' checked' : '') + '> ' + esc(t) + '</label>'; });
  const r = await dialog('Select Sample Text', '<div class="sampleList">' + rows.join('') + '</div><input type="text" id="dlgSmp" placeholder="…or type your own text" spellcheck="false" style="margin-top:8px"><div class="hint">Edit this list in Preferences › Sample Strings.</div>', [{ label: 'Edit List…', value: 'edit' }, { label: 'Pin', value: 'pin' }, { label: 'Cancel' }, { label: 'Use', primary: true, value: 'ok' }]);
  if (r === 'edit') { openPrefs('samples'); return; }
  if (r === 'pin') { openPinnedSamples(allSamples, useSample); return; } /* angeheftet: bleibt offen (samplepin.js) */
  if (r !== 'ok') return; const own = $('#dlgSmp').value; const idx = +(document.querySelector('[name="smp"]:checked') || { value: 0 }).value; app.settings.sampleIdx = idx; saveSettings();
  useSample(own || list[idx]);
}
/* Probetext in Glyphennamen: /Name (bis Leerzeichen oder nächstem /) wie in Glyphs, \\n = neue Zeile, /Placeholder = Platzhalter */
export function sampleNames(txt) {
  const out = []; const s = String(txt).replace(/\\n/g, '\n'); const cs = [...s];
  for (let i = 0; i < cs.length; i++) { const c = cs[i];
    if (c === '\n') { out.push('\n'); continue; }
    if (c === '/' && i + 1 < cs.length && /[A-Za-z0-9_.\-]/.test(cs[i + 1])) { let j = i + 1, nm = ''; while (j < cs.length && /[A-Za-z0-9_.\-]/.test(cs[j])) nm += cs[j++]; if (nm === 'Placeholder') { out.push('/Placeholder'); i = j - (cs[j] === ' ' ? 0 : 1); continue; } { out.push(nm); /* wie Glyphs: auch fehlende Glyphen erscheinen (als fehlend) */ i = j - (cs[j] === ' ' ? 0 : 1); continue; } }
    out.push(app.font.glyphForChar(c)); }
  return out;
}
export function useSample(txt) {
  const names = sampleNames(txt);
  window.dispatchEvent(new CustomEvent('ff-sample', { detail: { names } }));
}
export function stepSample(d) { const list = samples(); const i = (((app.settings.sampleIdx || 0) + d) % list.length + list.length) % list.length; app.settings.sampleIdx = i; saveSettings(); useSample(list[i]); toast('Sample ' + (i + 1) + '/' + list.length + ': ' + list[i].slice(0, 40), 'info', 1500); }

// ---- Tastenkürzel ----
export function comboOf(e) {
  let k = e.key; if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(k)) return null; if (k === '+') k = 'Plus'; else if (k === '-') k = 'Minus'; else if (k === ' ') k = 'Space'; else if (k === ',') k = 'Comma'; else if (k.length === 1) k = k.toUpperCase();
  if (e.code && /^Digit\d$/.test(e.code) && (e.ctrlKey || e.altKey)) k = e.code.slice(5);
  return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey && !(k.length === 1 && !/[A-Z0-9]/.test(k)) ? 'Shift+' : '') + k;
}
export function applyShortcuts() {
  const ov = app.settings.shortcuts || {};
  for (const c of commands) { if (c.defKeys === undefined) c.defKeys = c.keys; c.keys = ov[c.id] !== undefined ? ov[c.id] : c.defKeys; }
  resetKeyMap();
}
export function setShortcut(id, keys) {
  const c = cmdById.get(id); if (!c) return; const ov = Object.assign({}, app.settings.shortcuts || {});
  if (keys === null || keys === c.defKeys) delete ov[id]; else ov[id] = keys;
  app.settings.shortcuts = ov; saveSettings(); applyShortcuts();
}
export function conflicts(keys, id) { const out = []; if (!keys) return out; for (const k of keys.split(',').filter(Boolean)) for (const c of commands) if (c.id !== id && c.keys.split(',').includes(k)) out.push(c); return out; }
const pretty = (k) => (k || '').split(',').filter(Boolean).map((x) => x.replace(/ArrowLeft/g, '←').replace(/ArrowRight/g, '→').replace(/ArrowUp/g, '↑').replace(/ArrowDown/g, '↓').replace(/Backspace/g, '⌫').replace(/Delete/g, 'Del').replace(/Comma/g, ',').replace(/Plus/g, '+').replace(/Minus/g, '−')).join(' / ');
const lbl = (c) => (typeof c.label === 'function' ? c.label() : c.label);
/* Befehle, die in einem Menü stehen (Filter „Menu“ / „Commands“ wie Glyphs) */
function menuIds() { const ids = new Set(); const walk = (items) => { for (const it of (typeof items === 'function' ? items() : items) || []) { if (typeof it === 'string') ids.add(it); else if (it && it.sub && typeof it.items !== 'function') walk(it.items); } }; for (const k in MENU_SPEC) walk(MENU_SPEC[k]); return ids; }
function shortcutsPage() {
  const ov = app.settings.shortcuts || {};
  const inMenu = menuIds();
  const list = commands.filter((c) => c.menu && !c.todo && (!q || (lbl(c) + ' ' + c.menu + ' ' + c.keys).toLowerCase().includes(q.toLowerCase())) &&
    (kf === 'all' || (kf === 'custom' ? ov[c.id] !== undefined : kf === 'menu' ? inMenu.has(c.id) : !inMenu.has(c.id))));
  const menus = [...new Set(list.map((c) => c.menu))];
  return '<div class="pfTop"><input id="pfQ" placeholder="Search commands or keys…" value="' + esc(q) + '" spellcheck="false"><span class="pfFilt">' + [['all', 'All'], ['custom', 'Customized'], ['menu', 'Menu'], ['cmds', 'Commands']].map(([k, l]) => '<button data-kf="' + k + '" class="' + (kf === k ? 'on' : '') + '">' + l + '</button>').join('') + '</span><span class="muted">' + Object.keys(ov).length + ' changed</span><button class="pbtn" id="pfResetAll"' + (Object.keys(ov).length ? '' : ' disabled') + '>Reset All</button></div>' +
    '<div class="hint">Click a shortcut, then press the new keys. Esc cancels, the × button removes the shortcut. Changed shortcuts are shown in blue.</div>' +
    menus.map((m) => '<div class="fiGrpT pfGrp' + (kClosed.has(m) && !q ? ' closed' : '') + '" data-kg="' + esc(m) + '">' + esc(m) + ' <span class="muted">' + list.filter((c) => c.menu === m).length + '</span></div>' + (kClosed.has(m) && !q ? [] : list.filter((c) => c.menu === m)).map((c) => { const cf = conflicts(c.keys, c.id).filter((x) => x.when === c.when || !x.when || !c.when);
      return '<div class="pfRow' + (ov[c.id] !== undefined ? ' changed' : '') + '"><span>' + esc(lbl(c)) + '</span><button class="pfKey' + (rec === c.id ? ' rec' : '') + '" data-rec="' + c.id + '">' + (rec === c.id ? 'Press keys…' : esc(pretty(c.keys)) || '<i>none</i>') + '</button><button class="pbtn" data-clear="' + c.id + '" title="Remove shortcut">×</button><button class="pbtn" data-reset="' + c.id + '" title="Back to the default (' + esc(pretty(c.defKeys)) + ')"' + (ov[c.id] !== undefined ? '' : ' disabled') + '>↺</button>' + (cf.length ? '<em class="pfConf">also used by ' + esc(cf.slice(0, 2).map(lbl).join(', ')) + '</em>' : '') + '</div>'; }).join('')).join('');
}
// ---- Appearance ----
const ACCENTS = [['#2f6fdf', '#e6eefc', '#1f4fa8', 'Blue'], ['#2b7fb8', '#e3f0f8', '#1d5b85', 'Steel Blue'], ['#5465d6', '#eaecfb', '#3a48a8', 'Indigo'], ['#2a8c82', '#e2f3f1', '#1d665e', 'Teal'], ['#7a5bd0', '#efe9fb', '#5a3fa6', 'Violet']];
export function applyAppearance() {
  const s = app.settings; const r = document.documentElement.style; const a = ACCENTS.find((x) => x[0] === s.accent) || ACCENTS[0];
  r.setProperty('--acc', a[0]); r.setProperty('--accSoft', a[1]); r.setProperty('--accInk', a[2]);
  const z = +s.uiScale || 100; document.body.style.zoom = z === 100 ? '' : z / 100;
}
function appearancePage() {
  const s = app.settings;
  return '<div class="fiSec"><h3>Interface size</h3></div><div class="pfLine"><input type="range" id="pfScale" min="80" max="140" step="5" value="' + (+s.uiScale || 100) + '"><b id="pfScaleV">' + (+s.uiScale || 100) + ' %</b><button class="pbtn" id="pfScaleReset">100 %</button></div>' +
    '<div class="fiSec"><h3>Accent color</h3></div><div class="pfAcc">' + ACCENTS.map((a) => '<button data-acc="' + a[0] + '" class="' + ((s.accent || ACCENTS[0][0]) === a[0] ? 'on' : '') + '" title="' + a[3] + '"><i style="background:' + a[0] + '"></i>' + a[3] + '</button>').join('') + '</div>' +
    '<div class="fiSec"><h3>Font view</h3></div><div class="pfLine"><span>Cell size</span><input type="range" id="pfCell" min="48" max="200" step="4" value="' + (s.fontCellSize || 84) + '"><b id="pfCellV">' + (s.fontCellSize || 84) + '</b></div>' +
    '<label class="chk"><input type="checkbox" id="pfList"' + (s.fontListView ? ' checked' : '') + '> Open the font view as a list</label>' +
    '<label class="chk"><input type="checkbox" id="pfUni"' + (s.cellUnicode ? ' checked' : '') + '> Display Unicode value in the cells</label>' +
    '<label class="chk" title="The interface of Ductus is always light"><input type="checkbox" checked disabled> Always use Light Mode</label>' +
    '<label class="chk" title="Shows the combining marks that fit a glyph as a light cloud, when an anchor is selected or with View › Show Mark Cloud"><input type="checkbox" data-set="markCloud"' + (s.markCloud ? ' checked' : '') + '> Display Mark Cloud</label>' +
    '<div class="fiSec"><h3>Edit view</h3></div><div class="pfLine"><span>Node size</span><input type="range" id="pfNode" min="70" max="170" step="10" value="' + (+s.nodeSize || 100) + '"><b id="pfNodeV">' + (+s.nodeSize || 100) + ' %</b></div>' + '<div class="pfLine" title="Long text in the edit view wraps at this width, in thousandths of an em (like Glyphs). 0 = no wrapping."><span>Text width</span><input type="number" id="pfTW" min="0" step="500" value="' + (+s.textWidth || 0) + '" style="width:80px"><b class="muted">/1000 em · 0 = off</b></div>' + [['showGrid', 'Show grid'], ['showMetricNames', 'Show metric names'], ['showHandles', 'Show handles'], ['showAnchors', 'Show anchors'], ['fillPreview', 'Filled preview while holding Space'], ['welcomeOnStart', 'Show the start window on startup']].map(([k, l]) => '<label class="chk"><input type="checkbox" data-set="' + k + '"' + (s[k] !== false ? ' checked' : '') + '> ' + l + '</label>').join('') +
    '<div class="fiSec"><h3>Colors</h3></div><div class="pfColors">' + [['bg', 'Canvas'], ['ink', 'Outlines'], ['node', 'Corner nodes'], ['nodeSmooth', 'Smooth nodes'], ['anchor', 'Anchors'], ['zone', 'Alignment zones'], ['bgLayer', 'Background layer'], ['visLayer', 'Visible layers'], ['kernNeg', 'Negative kerning'], ['kernPos', 'Positive kerning']].map(([k, l]) => '<label><input type="color" data-dc="' + k + '" value="' + ((s.drawColors || {})[k] || DRAW_COLOR_DEFAULTS[k] || { kernNeg: '#2f6fdf', kernPos: '#ce9600' }[k] || '#2f6fdf') + '"> ' + l + '</label>').join('') + '</div><button class="pbtn" id="pfColReset">Reset Colors</button>' +
    '<div class="hint">The interface stays light. Sizes and colors are stored on this computer.</div>';
}
const ck = (k, label, hint, extra = '') => '<label class="chk"' + (hint ? ' title="' + hint + '"' : '') + '><input type="checkbox" data-set="' + k + '"' + (app.settings[k] ? ' checked' : '') + extra + '> ' + label + '</label>';
function updatesPage() {
  const win = !!(window.__TAURI__ && window.__TAURI__.core);
  return '<div class="fiSec"><h3>Updates</h3></div><div class="pfLine"><button class="btn" id="pfCheckNow">Check Now</button><span class="muted" id="pfVer"></span></div>' +
    ck('updateAuto', 'Automatically check for updates', 'Looks for a new version when Ductus starts') + ck('updateBeta', 'Show cutting edge versions', 'Also offers test versions that come out more often but are less tested') +
    '<label class="fl">Version file address<input id="pfUpdUrl" value="' + (app.settings.updateURL || '').replace(/"/g, '&quot;') + '" placeholder="https://…/ductus-version.json" spellcheck="false"></label>' +
    '<div class="hint">' + (win ? 'Ductus asks before downloading anything.' : 'The web version is always up to date; these settings are for the Windows app.') + '</div>';
}
function userPage() {
  return '<div class="fiSec"><h3>User Settings</h3></div>' + ck('keepImportNames', 'Keep Glyph Names from Imported Files', 'Otherwise names like uni00E4 become nice names like adieresis when you open an OTF/TTF/UFO') +
    ck('importNoAutoAlign', 'Disable Automatic Alignment for Imported Files', 'Components in imported fonts keep their exact positions') +
    '<label class="chk" title="Ductus is in English only"><input type="checkbox" checked disabled> Disable Localization</label>' +
    ck('useVersions', 'Use Versions', 'Keeps earlier saved states of each file on this computer: File › Revert To › Browse All Versions…') +
    ck('crashReports', 'Send Crash Reports', 'Error reports go to the address below; without an address they stay on this computer (Help › Error Reports)') +
    '<div class="fiGrid"><label class="fi"><span>Name</span><input id="pfCrName" value="' + esc2(app.settings.crashName) + '" spellcheck="false"></label><label class="fi"><span>Email</span><input id="pfCrMail" value="' + esc2(app.settings.crashMail) + '" spellcheck="false"></label><label class="fi wide"><span>Report address</span><input id="pfCrUrl" value="' + esc2(app.settings.crashURL) + '" placeholder="https://… (optional)" spellcheck="false"></label></div>';
}
const esc2 = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function sharingPage() {
  const win = !!(window.__TAURI__ && window.__TAURI__.core); const st = window.__ffShare ? window.__ffShare.state() : {};
  return '<div class="fiSec"><h3>Sharing</h3></div>' + ck('externalPreview', 'Enable External Preview', 'Shows the current Edit view on a phone or tablet in the same network', win ? '' : ' disabled') +
    (win ? (st.url ? '<div class="pfShare"><p>Open <b>' + esc2(st.url) + '</b> in the browser of your phone or tablet (same network) and type the code <b class="pfPin">' + esc2(st.pin) + '</b>.</p><p class="hint">' + (st.devices || 0) + ' trusted device(s). Pinch to zoom, drag to pan.</p><button class="btn" id="pfShareReset">Reset</button></div>' : '<div class="hint">When enabled, Ductus shows an address and a code for your phone or tablet.</div>')
      : '<div class="hint">External Preview needs the Ductus app for Windows (it runs a small preview server in your network).</div>');
}
function addonsPage() {
  const repos = (app.settings.pluginRepos || []).join('\n');
  return '<div class="fiSec"><h3>Addons</h3></div><label class="fi"><span>Python version</span><select id="pfPy"><option selected>Python 3 (Pyodide, built in)</option></select></label><div class="hint" id="pfPyV">Scripts and plug-ins run in a built-in Python 3; it loads the first time a script runs.</div>' +
    ck('scriptConsole', 'Use system console for script output', 'Script output goes to the developer console (F12) instead of the Macro Panel') +
    '<label class="chk" title="Window › Plugin Manager lists the script packages of the public package directory under “Not Installed”"><input type="checkbox" data-set="pmDirectory"' + (app.settings.pmDirectory !== false ? ' checked' : '') + '> Show packages from the central directory</label>' +
    '<div class="fiSec"><h3>Alternate Plugin Repositories</h3></div><textarea id="pfRepos" rows="4" spellcheck="false" placeholder="https://…/packages.json (one address per line)">' + esc2(repos) + '</textarea><div class="hint">Window › Plugin Manager lists the plug-ins and scripts of these repositories under “Not Installed”. A repository is a JSON list or a Glyphs packages.plist. For a password-protected server write https://name:password@host/… (sent as Basic Auth).</div>';
}
/* PR11 (hb Sample Strings): Gruppenliste links mit + / −, Textfeld rechts mit den Texten der gewählten Gruppe.
   Gespeichert bleibt die flache Liste (Gruppenkopf = Zeile „# Name“), die Select Sample Text und die angeheftete Liste lesen. */
let smpG = 0;
function smpGroups() { const G = [{ name: 'Default', lines: [] }]; for (const t of allSamples()) { const m = /^#\s+(.*)$/.exec(t); if (m) G.push({ name: m[1].trim() || 'Group', lines: [] }); else G[G.length - 1].lines.push(t); } if (G.length > 1 && !G[0].lines.length) G.shift(); return G; }
function smpSave(G) { const out = []; G.forEach((g, i) => { if (i || g.name !== 'Default') out.push('# ' + g.name); out.push(...g.lines); }); app.settings.sampleStrings = out.length ? out : ['# Default']; saveSettings(); }
function samplesPage() {
  const G = smpGroups(); smpG = Math.max(0, Math.min(G.length - 1, smpG));
  return '<div class="fiSec"><h3>Sample Strings</h3></div><div class="smpWrap"><div class="smpSide"><div class="smpList" id="pfSmpList">' + G.map((g, i) => '<div class="smpG' + (i === smpG ? ' on' : '') + '" data-smpg="' + i + '" title="Double-click to rename">' + esc(g.name) + '<span class="muted">' + g.lines.length + '</span></div>').join('') + '</div>' +
    '<div class="smpBtns"><button class="pbtn" id="pfSmpAdd" title="Add a group">+</button><button class="pbtn" id="pfSmpDel" title="Delete the selected group"' + (G.length < 2 ? ' disabled' : '') + '>−</button></div></div>' +
    '<textarea id="pfSamples" rows="14" spellcheck="false">' + esc(G[smpG].lines.join('\n')) + '</textarea></div>' +
    '<div class="hint">One sample string per line. /name inserts a glyph by name (also without Unicode; several names in a row need no space), \\n a new line, /Placeholder a placeholder. Edit › Select Sample Text (Ctrl+Alt+F) offers them; Edit › Next/Previous Sample Text steps through them.</div>' +
    '<div class="pfLine"><button class="pbtn" id="pfSamplesReset" title="Reset all sample strings to the default values and delete all custom groups">Default</button><span class="spacer"></span></div>';
}
function glyphDataPage() {
  const n = (app.settings.customGlyphData || []).length;
  return '<div class="fiSec"><h3>Custom GlyphData</h3></div><p>' + n + ' custom entr' + (n === 1 ? 'y' : 'ies') + '. Your own names, Unicodes and categories win over the built-in glyph data (like a GlyphData.xml next to your font in Glyphs).</p><button class="btn" id="pfGD">Edit Custom GlyphData…</button>';
}

export function openPrefs(p) {
  root = document.getElementById('sheet'); if (p) page = p; rec = null; root.hidden = false; render();
  if (onKey) window.removeEventListener('keydown', onKey, true);
  onKey = (e) => {
    if (root.hidden) return;
    e.stopPropagation();
    if (rec) { e.preventDefault(); if (e.key === 'Escape') { rec = null; render(); return; } const k = comboOf(e); if (!k) return; const id = rec; rec = null; setShortcut(id, k); const cf = conflicts(k, id); if (cf.length) toast(k + ' is also used by “' + lbl(cf[0]) + '”.', 'warn', 4000); render(); return; }
    if (e.target && e.target.classList && e.target.classList.contains('smpRen')) { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.target.dispatchEvent(new CustomEvent('smpdone', { detail: e.key === 'Enter' })); } return; }
    if (e.key === 'Escape') close();
  };
  window.addEventListener('keydown', onKey, true);
}
let onKey = null;
function close() { root.hidden = true; if (onKey) window.removeEventListener('keydown', onKey, true); onKey = null; changed('view'); }
function render() {
  const body = page === 'shortcuts' ? shortcutsPage() : page === 'appearance' ? appearancePage() : page === 'glyphdata' ? glyphDataPage() : page === 'updates' ? updatesPage() : page === 'user' ? userPage() : page === 'sharing' ? sharingPage() : page === 'addons' ? addonsPage() : samplesPage();
  const keepScroll = root.querySelector('.shBody') ? root.querySelector('.shBody').scrollTop : 0;
  root.innerHTML = '<div class="shBox fiWin pfWin"><header class="fiHead"><div class="shTitle">Preferences</div><nav class="shTabs">' + PAGES.map(([id, l]) => '<button data-pp="' + id + '" class="' + (id === page ? 'on' : '') + '">' + l + '</button>').join('') + '</nav><button class="shClose" title="Close (Esc)">Done</button></header><div class="shBody">' + body + '</div></div>';
  root.querySelector('.shBody').scrollTop = keepScroll;
  root.querySelector('.shClose').onclick = close;
  root.onclick = (e) => { if (e.target === root) { close(); return; } const t = e.target.closest('button') || e.target; const D = t.dataset || {};
    if (t.id === 'pfColReset') { delete app.settings.drawColors; saveSettings(); changed('view'); render(); return; }
    if (D.pp) { page = D.pp; rec = null; render(); return; }
    if (D.kf) { kf = D.kf; render(); return; }
    { const g = e.target.closest('[data-kg]'); if (g) { const m = g.dataset.kg; if (kClosed.has(m)) kClosed.delete(m); else kClosed.add(m); render(); return; } }
    if (D.rec) { rec = rec === D.rec ? null : D.rec; render(); root.focus(); return; }
    if (D.clear) { setShortcut(D.clear, ''); render(); return; }
    if (D.reset) { setShortcut(D.reset, null); render(); return; }
    if (t.id === 'pfResetAll') { app.settings.shortcuts = {}; saveSettings(); applyShortcuts(); render(); return; }
    if (D.acc) { app.settings.accent = D.acc; saveSettings(); applyAppearance(); render(); return; }
    if (t.id === 'pfScaleReset') { app.settings.uiScale = 100; saveSettings(); applyAppearance(); render(); return; }
    if (t.id === 'pfSamplesReset') { delete app.settings.sampleStrings; smpG = 0; saveSettings(); render(); return; }
    { const g = t.closest && t.closest('[data-smpg]'); if (g && !t.closest('input')) { if (+g.dataset.smpg !== smpG) { smpG = +g.dataset.smpg; render(); } return; } }
    if (t.id === 'pfSmpAdd') { const G = smpGroups(); let n = G.length + 1; while (G.some((g) => g.name === 'Group ' + n)) n++; G.push({ name: 'Group ' + n, lines: [] }); smpSave(G); smpG = G.length - 1; render(); const ta = root.querySelector('#pfSamples'); if (ta) ta.focus(); return; }
    if (t.id === 'pfSmpDel') { const G = smpGroups(); if (G.length < 2) return; G.splice(smpG, 1); smpSave(G); smpG = Math.max(0, smpG - 1); render(); return; }
    if (t.id === 'pfGD') { close(); customGlyphDataDlg(); }
    if (t.id === 'pfCheckNow') { import('./winapp.js').then((W) => W.checkUpdates(false)); return; }
    if (t.id === 'pfShareReset') { if (window.__ffShare) window.__ffShare.reset().then(render); return; }
  };
  root.oninput = (e) => { const t = e.target;
    if (t.id === 'pfQ') { q = t.value; const pos = t.selectionStart; render(); const f = root.querySelector('#pfQ'); f.focus(); f.setSelectionRange(pos, pos); return; }
    if (t.id === 'pfSamples') { const G = smpGroups(); G[smpG].lines = t.value.split('\n').map((x) => x.trim()).filter((x) => x && !/^#\s/.test(x)); smpSave(G); const c = root.querySelector('[data-smpg="' + smpG + '"] .muted'); if (c) c.textContent = G[smpG].lines.length; return; }
    if (t.id === 'pfScale') { app.settings.uiScale = +t.value; root.querySelector('#pfScaleV').textContent = t.value + ' %'; saveSettings(); }
    if (t.id === 'pfTW') { app.settings.textWidth = Math.max(0, +t.value || 0); saveSettings(); changed('text'); }
    if (t.dataset && t.dataset.dc) { app.settings.drawColors = Object.assign({}, app.settings.drawColors, { [t.dataset.dc]: t.value }); saveSettings(); changed('view'); }
    if (t.id === 'pfNode') { app.settings.nodeSize = +t.value; root.querySelector('#pfNodeV').textContent = t.value + ' %'; saveSettings(); changed('view'); }
    if (t.id === 'pfCell') { app.settings.fontCellSize = +t.value; root.querySelector('#pfCellV').textContent = t.value; const cs = document.getElementById('cellSize'); if (cs) cs.value = t.value; saveSettings(); }
    if (t.id === 'pfList') { if (!!app.settings.fontListView !== t.checked) { const c = cmdById.get('toggleListView'); if (c) c.run(); else { app.settings.fontListView = t.checked; saveSettings(); } } } /* wirkt in beide Richtungen sofort (wie View › Font View as List) */
    if (t.id === 'pfUni') { app.settings.cellUnicode = t.checked; saveSettings(); if (window.__ff) window.__ff.changed('font'); }
    if (t.dataset && t.dataset.set) { app.settings[t.dataset.set] = t.checked; saveSettings(); if (t.dataset.set === 'markCloud') changed('view'); if (t.dataset.set === 'externalPreview' && window.__ffShare) window.__ffShare.toggle(t.checked).then(render); }
    if (t.id === 'pfUpdUrl') { app.settings.updateURL = t.value.trim(); saveSettings(); }
    if (t.id === 'pfCrName' || t.id === 'pfCrMail' || t.id === 'pfCrUrl') { app.settings[{ pfCrName: 'crashName', pfCrMail: 'crashMail', pfCrUrl: 'crashURL' }[t.id]] = t.value.trim(); saveSettings(); }
    if (t.id === 'pfRepos') { app.settings.pluginRepos = t.value.split('\n').map((x) => x.trim()).filter(Boolean); saveSettings(); }
  };
  root.onchange = (e) => { if (e.target.id === 'pfScale') applyAppearance(); };
  root.ondblclick = (e) => { const g = e.target.closest('[data-smpg]'); if (!g || g.querySelector('input')) return; const i = +g.dataset.smpg; const G = smpGroups(); g.innerHTML = '<input class="smpRen" value="' + esc(G[i].name) + '" spellcheck="false">'; const inp = g.querySelector('input'); inp.focus(); inp.select();
    const done = (ok) => { if (done.d) return; done.d = 1; const v = inp.value.trim().replace(/\s+/g, ' '); if (ok && v && v !== G[i].name) { G[i].name = v; smpSave(G); } render(); };
    inp.addEventListener('smpdone', (ev) => done(ev.detail)); inp.addEventListener('blur', () => done(true)); };
}
