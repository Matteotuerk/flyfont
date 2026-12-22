// Ductus – eigene Skripte und Erweiterungen: Script-Menü (Skripte mit #MenuTitle, Unterordner als Untermenüs),
// Makro-Panel (Window › Macro Panel), Plugin Manager (Erweiterungen, Skripte, Python-Module) und Filter-Erweiterungen.
// Ablage: im Browser in IndexedDB, in der Windows-App als Dateien in Dokumente\Ductus\Scripts bzw. \Plugins.
import * as GW from '../engine/fontbuilder.js';
import { app, cmd, cmdById, commands, toast, saveSettings, curTab } from './app.js';
import { MENU_SPEC, dialog } from './main.js';
import { replaceCmd, addToMenu } from './extras.js';
import { KINDS, registerKind, resetKinds, initPluginKinds } from './plugkinds.js';
import { loadPython, runPython, pyStatus, onPyStatus, pythonVersion, PYODIDE_CDN } from './macro.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- Ablage ----------
const tauri = () => (window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke) || null;
let useTauri = null;
async function viaTauri(cmdName, args) { const inv = tauri(); if (!inv || useTauri === false) throw new Error('no tauri'); try { const r = await inv(cmdName, args); useTauri = true; return r; } catch (e) { if (useTauri === null && /not found|unknown command/i.test(String(e))) useTauri = false; throw e; } }
const DB = 'ductus-user', ST = 'files';
function idb() { return new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function idbDo(mode, fn) { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction(ST, mode); const st = tx.objectStore(ST); const r = fn(st); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); }); }
export const store = {
  async list(kind) {
    try { const r = await viaTauri('user_files_list', { kind }); return r.map(([name, code]) => ({ name, code })); } catch (e) { /* Browser */ }
    const db = await idb(); return new Promise((res, rej) => { const out = []; const tx = db.transaction(ST, 'readonly'); const c = tx.objectStore(ST).openCursor(); c.onsuccess = () => { const cur = c.result; if (!cur) return; if (String(cur.key).startsWith(kind + '/')) out.push({ name: String(cur.key).slice(kind.length + 1), code: cur.value }); cur.continue(); }; tx.oncomplete = () => res(out.sort((a, b) => a.name.localeCompare(b.name))); tx.onerror = () => rej(tx.error); });
  },
  async write(kind, name, code) { try { await viaTauri('user_file_write', { kind, name, content: code }); return; } catch (e) { /* Browser */ } await idbDo('readwrite', (st) => st.put(code, kind + '/' + name)); },
  async remove(kind, name) { try { await viaTauri('user_file_delete', { kind, name }); return; } catch (e) { /* Browser */ } await idbDo('readwrite', (st) => st.delete(kind + '/' + name)); },
  async openFolder(kind) { try { await viaTauri('user_folder_open', { kind }); return true; } catch (e) { return false; } },
};

// ---------- Script-Menü ----------
let scripts = [], plugins = []; const myIds = new Set();
export const titleOf = (f) => { const m = /^#\s*MenuTitle\s*:\s*(.+)$/m.exec(f.code); return (m ? m[1].trim() : f.name.split('/').pop().replace(/\.py$/i, '')); };
// Erweiterungen statisch lesen (ohne Python zu laden): Klassen und Menünamen
export function pluginClasses(code) {
  const out = []; const re = /^class\s+(\w+)\s*\(\s*(FilterWithoutDialog|FilterWithDialog|GeneralPlugin|ReporterPlugin|SelectTool|PalettePlugin|FileFormatPlugin)\s*\)/gm; let m; const starts = []; while ((m = re.exec(code))) starts.push([m.index, m[1], m[2]]);
  starts.forEach(([at, cls, base], i) => { const rest = code.slice(at, i + 1 < starts.length ? starts[i + 1][0] : undefined); const str = (k) => { const x = new RegExp('(?:self\\.)?\\b' + k + '\\s*=\\s*(?:Glyphs\\.localize\\(\\s*\\{[^}]*?[\'"]en[\'"]\\s*:\\s*)?[\'"]([^\'"]+)[\'"]').exec(rest); return x ? x[1] : null; };
    out.push({ cls, base, menuName: str('menuName') || str('toolName') || str('name') || cls, ext: str('fileExtension'), keys: str('keyboardShortcut'), read: /def\s+read\s*\(/.test(rest) }); });
  return out;
}
function unregisterMine() {
  for (const k of Object.keys(MENU_SPEC)) MENU_SPEC[k] = MENU_SPEC[k].filter((x) => !(typeof x === 'string' && myIds.has(x)) && !(x && x.usSub));
  for (const id of myIds) { const c = cmdById.get(id); const i = commands.indexOf(c); if (i >= 0) commands.splice(i, 1); cmdById.delete(id); } myIds.clear();
}
/* __doc__ = """…""" im Skript = Beschreibung (Tooltip im Menü), wie Glyphs */
export const docOf = (f) => { const m = /^__doc__\s*=\s*("""|''')([\s\S]*?)\1/m.exec(f.code) || /^__doc__\s*=\s*(["'])(.*?)\1/m.exec(f.code); return m ? m[2].trim() : ''; };
function reg(id, menu, label, run, keys = '', tip = '', opts = {}) { cmd(id, menu, label, keys, run, { syn: 'script plugin python ' + label + (tip ? ' ' + tip : ''), tip: tip || undefined, ...opts }); myIds.add(id); return id; }
export async function reloadScripts(quiet) {
  [scripts, plugins] = await Promise.all([store.list('Scripts'), store.list('Plugins')]);
  unregisterMine();
  // Skripte: oberste Ebene direkt, Unterordner als Untermenü, alles am Ende des Script-Menüs
  const top = [], subs = {};
  for (const f of scripts.filter((x) => /\.py$/i.test(x.name))) { const id = reg('us:' + f.name, 'Script', titleOf(f), () => runScriptFile(f.name), '', docOf(f)); const parts = f.name.split('/'); if (parts.length > 1) (subs[parts[0]] = subs[parts[0]] || []).push(id); else top.push(id); }
  const list = MENU_SPEC.Script; if (top.length || Object.keys(subs).length) { list.push('-'); for (const k of Object.keys(subs).sort()) list.push({ sub: k, items: subs[k], usSub: true }); list.push(...top); }
  // Erweiterungen: Filter ins Filter-Menü, allgemeine ins Script-Menü (jeweils am Ende)
  const dis = app.noPlugins ? plugins.map((f) => f.name) : app.settings.disabledPlugins || []; /* Start ohne Plug-ins (Umschalt beim Start, --no-plugins) */
  const fl = [], gl = [], vl = [], fil = []; resetKinds();
  for (const f of plugins) { if (dis.includes(f.name)) continue; for (const c of pluginClasses(f.code)) { if (KINDS.includes(c.base)) { const o = registerKind(f, c, reg); vl.push(...o.View); fil.push(...o.File); continue; } /* Reporter, Werkzeug, Palette, Dateiformat (plugkinds.js) */ const id = reg('plug:' + f.name + ':' + c.cls, c.base === 'GeneralPlugin' ? 'Script' : 'Filter', c.menuName + (c.base === 'FilterWithDialog' ? '…' : ''), () => runPlugin(f.name, c)); (c.base === 'GeneralPlugin' ? gl : fl).push(id); } }
  if (fl.length) { MENU_SPEC.Filter.push('-'); MENU_SPEC.Filter.push(...fl); }
  if (gl.length) { list.push('-'); list.push(...gl); }
  if (vl.length) { MENU_SPEC.View.push('-'); MENU_SPEC.View.push(...vl.map((id) => id)); for (const id of vl) myIds.add(id); }
  if (fil.length) { MENU_SPEC.File.push('-'); MENU_SPEC.File.push(...fil); }
  if (!quiet) toast(scripts.length + ' script' + (scripts.length === 1 ? '' : 's') + ', ' + plugins.length + ' plugin' + (plugins.length === 1 ? '' : 's') + ' loaded.', 'ok');
}
async function runScriptFile(name) {
  const f = scripts.find((x) => x.name === name); if (!f) { toast('Script not found: ' + name); return; }
  app.settings.lastScript = name; saveSettings();
  await runAndReport(f.code, titleOf(f), name);
}
export async function runAndReport(code, label, filename) {
  if (pyStatus() !== 'ready') toast('Starting Python… (the first time takes a few seconds)', 'info', 4000);
  const r = await runPython(code, { label, filename });
  if (r.output || r.error) { openMacroPanel(); appendOut((r.output ? r.output + '\n' : '') + (r.error ? r.error : ''), !!r.error); }
  else toast(label + ': done' + (r.changes && r.changes.glyphs ? ' (' + r.changes.glyphs + ' glyph' + (r.changes.glyphs === 1 ? '' : 's') + ' changed)' : '') + '.', 'ok');
  return r;
}
// ---------- Erweiterungen ausführen ----------
async function runPlugin(file, c) {
  const f = plugins.find((x) => x.name === file); if (!f) return;
  let params = {};
  if (c.base === 'FilterWithDialog') {
    const fields = fieldsOf(f.code);
    const r = await dialog(esc(c.menuName), fields.map(([k, l, v]) => '<label class="fl">' + esc(l) + '<input data-pf="' + esc(k) + '" value="' + esc(v) + '" spellcheck="false"></label>').join('') || '<p>No options.</p>', [{ label: 'Cancel' }, { label: 'Apply', primary: true, value: 'ok' }]);
    if (r !== 'ok') return;
    for (const [k, , v] of fields) { const el = document.querySelector('[data-pf="' + k + '"]'); const s = el ? el.value : String(v); params[k] = s !== '' && !isNaN(+s) ? +s : s; }
  }
  const inEdit = !!(curTab() && curTab().type === 'edit');
  const body = c.base === 'GeneralPlugin' ? '_p.run()' : 'for _L in Glyphs.font.selectedLayers:\n    _p.filter(_L, ' + (inEdit ? 'True' : 'False') + ', _params)';
  const code = 'import GlyphsApp.plugins as _PL\n_PL._REGISTRY.clear()\n' + f.code + '\n_p = _PL._instance(' + JSON.stringify(c.cls) + ')\n_p.settings()\n_p.start()\nimport json as _json\n_params = _json.loads(' + JSON.stringify(JSON.stringify(params)) + ')\n' + body + '\n';
  await runAndReport(code, c.menuName, file);
}
// Felder von FilterWithDialog statisch lesen: dialogFields = [('offset', 'Offset', 10), …]
export function fieldsOf(code) {
  const m = /dialogFields\s*=\s*\[([\s\S]*?)\]/.exec(code); if (!m) return [];
  const out = []; const re = /\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]*)['"]\s*,\s*([^)]*?)\s*\)/g; let x;
  while ((x = re.exec(m[1]))) out.push([x[1], x[2], x[3].replace(/^['"]|['"]$/g, '')]);
  return out;
}

// ---------- Makro-Panel ----------
let panel = null;
function appendOut(t, err) { if (!panel) return; const o = panel.querySelector('#mpOut'); const s = document.createElement('span'); if (err) s.className = 'err'; s.textContent = t.endsWith('\n') ? t : t + '\n'; o.appendChild(s); o.scrollTop = o.scrollHeight; }
function statusText(s) { return s === 'loading' ? 'Starting Python…' : s === 'ready' ? 'Python ready' : s === 'error' ? 'Python could not be loaded' : 'Python starts on first run'; }
export function openMacroPanel() {
  if (panel) { panel.hidden = false; panel.querySelector('#mpCode').focus(); return panel; }
  panel = document.createElement('div'); panel.id = 'macroPanel'; panel.className = 'macroPanel';
  panel.innerHTML = '<div class="mpHead"><b>Macro Panel</b><span id="mpStatus" class="muted">' + statusText(pyStatus()) + '</span><span class="mpSp"></span>' +
    '<button class="btn" id="mpSave" title="Save the code as a script in the Script menu">Save as Script…</button><button class="btn" id="mpClear" title="Clear the output">Clear</button><button class="btn primary" id="mpRun" title="Run (Ctrl+Enter)">Run</button><button class="mpX" id="mpClose" title="Close">×</button></div>' +
    '<textarea id="mpCode" spellcheck="false" wrap="off" placeholder="# Python, e.g.\nfor layer in Glyphs.font.selectedLayers:\n    print(layer.parent.name, layer.width)"></textarea><pre id="mpOut"></pre>';
  document.body.appendChild(panel);
  const ta = panel.querySelector('#mpCode'); ta.value = app.settings.macroCode || '';
  ta.addEventListener('input', () => { app.settings.macroCode = ta.value; saveSettings(); });
  ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runMacro(); }
    if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('    ', s, ta.selectionEnd, 'end'); } });
  panel.querySelector('#mpRun').onclick = runMacro;
  panel.querySelector('#mpClear').onclick = () => { panel.querySelector('#mpOut').textContent = ''; };
  panel.querySelector('#mpClose').onclick = () => { panel.hidden = true; };
  panel.querySelector('#mpSave').onclick = saveMacroAsScript;
  onPyStatus((s) => { const el = panel && panel.querySelector('#mpStatus'); if (el) el.textContent = statusText(s) + (s === 'ready' ? '' : ''); if (s === 'ready') pythonVersion().then((v) => { if (el) el.textContent = 'Python ' + v; }); });
  loadPython().catch((e) => appendOut('Python could not be loaded: ' + e.message + '\nCheck the internet connection or set a local Python folder in Window › Plugin Manager › Modules.', true));
  ta.focus(); return panel;
}
async function runMacro() {
  const code = panel.querySelector('#mpCode').value; if (!code.trim()) return;
  const b = panel.querySelector('#mpRun'); b.disabled = true;
  try { const r = await runPython(code, { label: 'Macro' }); if (r.output) appendOut(r.output); if (r.error) appendOut(r.error, true); if (!r.output && !r.error) appendOut('✓ done' + (r.changes && r.changes.glyphs ? ' – ' + r.changes.glyphs + ' glyph(s) changed' : '')); }
  catch (e) { appendOut(String(e.message || e), true); }
  finally { b.disabled = false; }
}
async function saveMacroAsScript() {
  const code = panel.querySelector('#mpCode').value;
  const r = await dialog('Save as Script', '<label class="fl">Menu title<input id="usTitle" value="My Script" spellcheck="false"></label><label class="fl">Folder (optional)<input id="usFolder" value="" spellcheck="false" placeholder="e.g. Spacing"></label>', [{ label: 'Cancel' }, { label: 'Save', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; const t = (document.getElementById('usTitle').value || 'Script').trim(); const fd = document.getElementById('usFolder').value.trim().replace(/[\\/]+/g, '');
  const file = (fd ? fd + '/' : '') + t.replace(/[\\/:*?"<>|]+/g, '-') + '.py'; const body = /^#\s*MenuTitle\s*:/m.test(code) ? code : '#MenuTitle: ' + t + '\n' + code;
  await store.write('Scripts', file, body); await reloadScripts(true); toast('Saved “' + t + '” in the Script menu.', 'ok');
}

// ---------- Plugin Manager ----------
const EXAMPLE_FILTER = '#MenuTitle: Offset Outlines Example\n# Example filter: moves the outlines of the selected glyphs.\nfrom GlyphsApp import *\nfrom GlyphsApp.plugins import *\n\nclass MoveOutlines(FilterWithDialog):\n    dialogFields = [(\'dx\', \'Move X\', 10), (\'dy\', \'Move Y\', 0)]\n\n    def settings(self):\n        self.menuName = Glyphs.localize({\'en\': \'Move Outlines\'})\n\n    def filter(self, layer, inEditView, customParameters):\n        layer.applyTransform((1, 0, 0, 1, customParameters.get(\'dx\', 10), customParameters.get(\'dy\', 0)))\n';
let pmTab = 'plugins', pmQuery = '', pmState = 'all'; const pmUpdates = new Map();
/* PM05 (hb Plugin Manager): zentrales Verzeichnis. Ductus liest die öffentliche Paketliste im Glyphs-Format; nutzbar sind die
   Python-Skriptsammlungen (laufen mit dem GlyphsApp-Modul von Ductus). Plug-in-Bündel für macOS lassen sich hier nicht ausführen. */
export const PM_DIRECTORY = 'https://raw.githubusercontent.com/schriftgestalt/glyphs-packages/glyphs3/packages.plist';
async function installPackage(x, btn) {
  const api = 'https://api.github.com/repos/' + x.owner + '/' + x.name; const tr = await fetch(api + '/git/trees/HEAD?recursive=1'); if (!tr.ok) throw new Error('GitHub answered ' + tr.status); const tj = await tr.json();
  const files = (tj.tree || []).filter((f) => f.type === 'blob' && /\.py$/i.test(f.path) && !/(^|\/)\./.test(f.path) && !/(^|\/)(tests?|setup)\b/i.test(f.path)); if (!files.length) throw new Error('no Python scripts in this package');
  let done = 0; const q = files.slice(); const one = async () => { while (q.length) { const f = q.shift(); const r = await fetch('https://raw.githubusercontent.com/' + x.owner + '/' + x.name + '/HEAD/' + f.path.split('/').map(encodeURIComponent).join('/')); if (r.ok) await store.write('Scripts', x.name + '/' + f.path, await r.text()); done++; if (btn) btn.textContent = 'Installing… ' + done + '/' + files.length; } };
  await Promise.all([one(), one(), one(), one(), one(), one()]);
  app.settings.pmPackages = Object.assign({}, app.settings.pmPackages, { [x.name]: { url: x.url, title: x.title, files: files.length, sha: tj.sha || '' } }); saveSettings(); return files.length;
}
async function removePackage(name) { const all = await store.list('Scripts'); for (const f of all) if (f.name.startsWith(name + '/')) await store.remove('Scripts', f.name); const P = Object.assign({}, app.settings.pmPackages); delete P[name]; app.settings.pmPackages = P; saveSettings(); }
/* Settings › Addons › Alternate Plugin Repositories: Einträge (JSON-Liste oder Glyphs packages.plist) für „Not Installed“ */
let pmCatalog = null;
/* Handbuch (Alternate Plugin Repositories): Adresse mit Anmeldung „https://name:passwort@host/…“ = Basic Auth (Browser verbieten Zugangsdaten in der Adresse, darum als Kopfzeile) */
async function repoFetch(u) { const m = /^(https?:\/\/)([^/@:]+):([^/@]*)@(.+)$/.exec(u); if (!m) return fetch(u, { cache: 'no-store' }); return fetch(m[1] + m[4], { cache: 'no-store', headers: { Authorization: 'Basic ' + btoa(decodeURIComponent(m[2]) + ':' + decodeURIComponent(m[3])) } }); }
/* Handbuch (Plugin Manager): Vorschaubild zum Vergrößern, Link zur Website, Spendensymbol */
const pmMeta = (x, url) => { const web = x.website || x.homepage || x.web || (/^https:\/\/github\.com\//.test(url) ? url.replace(/\/raw\/.*$|\/blob\/.*$/, '') : ''); return { shot: x.screenshot || x.image || x.preview || '', web, donate: x.donationURL || x.donateURL || x.donate || x.donation || '' }; };
const pmExtras = (x) => (x.shot ? '<img class="pmShot" src="' + esc(x.shot) + '" alt="" loading="lazy" data-pm-shot="' + esc(x.shot) + '" title="Click to enlarge">' : '') + '<span class="pmLinks">' + (x.web ? '<a href="' + esc(x.web) + '" target="_blank" rel="noopener" title="Website">Website</a>' : '') + (x.donate ? '<a href="' + esc(x.donate) + '" target="_blank" rel="noopener" class="pmDonate" title="Support the developer">♥ Donate</a>' : '') + '</span>';
async function loadCatalog() {
  const out = []; for (const u0 of [...(app.settings.pmDirectory !== false ? [PM_DIRECTORY] : []), ...(app.settings.pluginRepos || [])]) { const u = rawURL(u0); try { const res = await repoFetch(u); if (!res.ok) continue; const txt = await res.text(); let d; try { d = JSON.parse(txt); } catch (e) { d = GW.parsePlist(txt); }
    const add = (kind, arr) => { for (const x of arr || []) { const url = x.url || x.path || x.download || ''; { const gm = /^https:\/\/github\.com\/([^/]+)\/([^/#?]+?)(?:\.git)?\/?$/.exec(String(url)); /* PM05: Skript-Sammlung als Git-Repository (Format des zentralen Verzeichnisses) */
        if (gm) { if (kind === 'Scripts') { const t = x.titles && (x.titles.en || Object.values(x.titles)[0]) || x.name || gm[2]; out.push({ kind, pkg: true, name: gm[2], owner: gm[1], title: t, url: String(url), desc: x.description || x.descriptions && (x.descriptions.en || Object.values(x.descriptions)[0]) || '', repo: u0 , ...pmMeta(x, String(url)) }); } continue; } } const name = x.name || x.titles && (x.titles.en || Object.values(x.titles)[0]) || decodeURIComponent(String(url).split('/').pop() || ''); if (!url || !name) continue; out.push({ kind, name: /\.py$/.test(name) ? name : (String(url).split('?')[0].split('/').pop().endsWith('.py') ? decodeURIComponent(String(url).split('?')[0].split('/').pop()) : name + '.py'), title: name.replace(/\.py$/, ''), url: rawURL(String(url)), desc: x.description || x.descriptions && (x.descriptions.en || Object.values(x.descriptions)[0]) || '', repo: u0, ...pmMeta(x, String(url)) }); } };
    if (Array.isArray(d)) add('Scripts', d.filter((x) => !/plugin/i.test(x.kind || x.type || ''))), add('Plugins', d.filter((x) => /plugin/i.test(x.kind || x.type || '')));
    else { const pk = d.packages || d; add('Plugins', pk.plugins); add('Scripts', pk.scripts); } } catch (e) { /* offline */ } }
  return out;
}
function pmApplyFilter(box) { const q = pmQuery.trim().toLowerCase(); let n = 0; box.querySelectorAll('.pmRow[data-pm-text]').forEach((r) => { const show = (!q || r.dataset.pmText.includes(q)) && (pmState === 'all' ? true : pmState === 'installed' ? r.dataset.pmState !== 'avail' : r.dataset.pmState === pmState); r.hidden = !show; if (show) n++; }); let e = box.querySelector('.pmNone'); if (!e) { e = document.createElement('div'); e.className = 'pmEmpty pmNone'; e.textContent = 'Nothing matches.'; const l = box.querySelector('.pmList'); if (l) l.appendChild(e); } e.hidden = !!n || !box.querySelector('.pmRow[data-pm-text]'); }
export { pmUpdates };
export async function openPluginManager(tab) {
  if (tab) pmTab = tab;
  [scripts, plugins] = await Promise.all([store.list('Scripts'), store.list('Plugins')]);
  const dis = app.settings.disabledPlugins || [];
  const src = app.settings.pmSources || {};
  const row = (kind, f, extra) => { const title = kind === 'Plugins' ? (pluginClasses(f.code).map((c) => c.menuName).join(', ') || f.name) : titleOf(f); const doc = docOf(f); const key = kind + '|' + f.name; const up = pmUpdates.get(key);
    return '<div class="pmRow" data-pm-text="' + esc((title + ' ' + f.name + ' ' + doc + ' ' + (src[key] || '')).toLowerCase()) + '" data-pm-state="' + (kind === 'Plugins' && dis.includes(f.name) ? 'off' : 'on') + '"><div class="pmName"><b>' + esc(title) + '</b><em>' + esc(f.name) + (doc ? ' · ' + esc(doc.split('\n')[0]) : '') + (src[key] ? ' · <span title="' + esc(src[key]) + '">from URL</span>' : '') + '</em></div>' + (up ? '<button class="btn primary" data-pm-update="' + esc(key) + '" title="A newer version is available at the link it was installed from">Update</button>' : '') + (extra || '') + '<button class="btn" data-pm-del="' + esc(key) + '">Remove</button></div>'; };
  const tabs = [['plugins', 'Plugins'], ['scripts', 'Scripts'], ['modules', 'Modules']];
  let body = '<div class="seg pmTabs">' + tabs.map(([k, l]) => '<button class="segB' + (pmTab === k ? ' on' : '') + '" data-pm-tab="' + k + '">' + l + '</button>').join('') + '</div>';
  /* Handbuch: Suche und Filter All / Installed / Not Installed gelten für alle drei Arten */
  body += '<div class="pmFilter"><input id="pmSearch" placeholder="Search name, description, link…" spellcheck="false" value="' + esc(pmQuery) + '">' + (pmTab === 'scripts' || pmTab === 'modules' ? '<select id="pmState"><option value="all">All</option><option value="installed"' + (pmState === 'installed' ? ' selected' : '') + '>Installed</option><option value="avail"' + (pmState === 'avail' ? ' selected' : '') + '>Not Installed</option></select>' : '') + (pmTab === 'plugins' ? '<select id="pmState"><option value="all">All</option><option value="installed"' + (pmState === 'installed' ? ' selected' : '') + '>Installed</option><option value="avail"' + (pmState === 'avail' ? ' selected' : '') + '>Not Installed</option><option value="on"' + (pmState === 'on' ? ' selected' : '') + '>Active</option><option value="off"' + (pmState === 'off' ? ' selected' : '') + '>Inactive</option></select>' : '') + (Object.keys(src).some((k) => k.startsWith(pmTab === 'plugins' ? 'Plugins|' : 'Scripts|')) ? '<label class="chk" title="Installed scripts and plug-ins update themselves once a day when their source has a newer version"><input type="checkbox" id="pmAuto"' + (app.settings.pmAutoUpdate !== false ? ' checked' : '') + '> Update automatically</label><button class="btn" data-pm-check>Check for Updates</button>' : '') + '</div>';
  if (pmCatalog == null && (app.settings.pmDirectory !== false || (app.settings.pluginRepos || []).length)) { pmCatalog = []; loadCatalog().then((c) => { pmCatalog = c; if (document.querySelector('.pm') && c.length) { document.querySelector('#dlgBtns .primary').click(); setTimeout(() => openPluginManager(), 30); } }); }
  const pkgs = app.settings.pmPackages || {};
  const pkgRows = () => Object.entries(pkgs).map(([n, v]) => '<div class="pmRow" data-pm-text="' + esc((n + ' ' + (v.title || '') + ' ' + v.url).toLowerCase()) + '" data-pm-state="on"><div class="pmName"><b>' + esc(v.title || n) + '</b><em>package · ' + (v.files || 0) + ' scripts · <span title="' + esc(v.url) + '">' + esc(v.url.replace(/^https:\/\/github\.com\//, '')) + '</span></em></div><button class="btn" data-pm-pkg-up="' + esc(n) + '" title="Download the package again">Update</button><button class="btn" data-pm-pkg-del="' + esc(n) + '">Remove</button></div>').join('');
  const pkgAvail = () => (pmCatalog || []).filter((x) => x.pkg && !pkgs[x.name]).map((x) => '<div class="pmRow avail" data-pm-text="' + esc((x.title + ' ' + x.name + ' ' + x.desc + ' ' + x.url).toLowerCase()) + '" data-pm-state="avail"><div class="pmName"><b>' + esc(x.title) + '</b><em>' + esc(x.desc || x.url) + '</em>' + pmExtras(x) + '</div><button class="btn" data-pm-pkg="' + esc(x.name) + '" title="Install all scripts of this package">Install</button></div>').join('');
  const availRows = (kind, have) => (kind === 'Scripts' ? pkgAvail() : '') + (pmCatalog || []).filter((x) => !x.pkg && x.kind === kind && !have.some((f) => f.name === x.name)).map((x) => '<div class="pmRow avail" data-pm-text="' + esc((x.title + ' ' + x.name + ' ' + x.desc + ' ' + x.repo).toLowerCase()) + '" data-pm-state="avail"><div class="pmName"><b>' + esc(x.title) + '</b><em>' + esc(x.desc || x.repo) + '</em>' + pmExtras(x) + '</div><button class="btn" data-pm-get="' + esc(x.kind + '|' + x.name + '|' + x.url) + '">Install</button></div>').join('');
  if (pmTab === 'plugins') body += '<div class="pmList">' + availRows('Plugins', plugins) + (plugins.map((f) => row('Plugins', f, '<label class="chk"><input type="checkbox" data-pm-on="' + esc(f.name) + '"' + (dis.includes(f.name) ? '' : ' checked') + '> Active</label>')).join('') || '<div class="pmEmpty">No plugins installed yet.</div>') + '</div><div class="pmActs"><button class="btn" data-pm-install="Plugins">Install from File…</button><button class="btn" data-pm-url="Plugins">Install from URL…</button><button class="btn" data-pm-example>Add Example Filter</button>' + (tauri() ? '<button class="btn" data-pm-folder="Plugins">Open Plugins Folder</button>' : '') + '</div><div class="hint">A plugin is a Python file with a class based on FilterWithoutDialog, FilterWithDialog or GeneralPlugin (module GlyphsApp.plugins). Filters appear at the end of the Filter menu.</div>';
  if (pmTab === 'scripts') body += '<div class="pmList">' + availRows('Scripts', scripts) + pkgRows() + (scripts.filter((f) => !pkgs[f.name.split('/')[0]] || !f.name.includes('/')).map((f) => row('Scripts', f)).join('') || '<div class="pmEmpty">No scripts yet. Write one in Window › Macro Panel and choose “Save as Script…”, or import .py files.</div>') + '</div><div class="pmActs"><button class="btn" data-pm-install="Scripts">Import Scripts…</button><button class="btn" data-pm-url="Scripts">Install from URL…</button><button class="btn" data-pm-folder="Scripts">Open Scripts Folder</button></div><div class="hint">Scripts appear at the end of the Script menu; a first line “#MenuTitle: Name” sets the menu name, folders become submenus.</div>';
  if (pmTab === 'modules') body += '<div class="pmList">' + ((app.settings.pyModules || []).map((m) => '<div class="pmRow" data-pm-text="' + esc(String(m).toLowerCase()) + '" data-pm-state="on"><div class="pmName"><b>' + esc(m) + '</b><em>installed when Python starts</em></div><button class="btn" data-pm-mod-del="' + esc(m) + '">Remove</button></div>').join('') || '<div class="pmEmpty">No extra Python modules.</div>') + '</div><div class="pmActs"><input id="pmMod" placeholder="Module name from PyPI, e.g. fontTools" spellcheck="false"><button class="btn" data-pm-mod-add>Add Module</button></div>' +
    '<label class="fl">Python runtime folder (optional)<input id="pmBase" value="' + esc(app.settings.pyodideBase || '') + '" placeholder="' + esc(PYODIDE_CDN) + '" spellcheck="false"></label><div class="hint">Only pure-Python modules work. Python is loaded the first time a script runs (from the internet unless a folder is set).</div>';
  const pr = dialog('Plugin Manager', '<div class="pm">' + body + '</div>', [{ label: 'Done', primary: true }], { onInput: (e) => { if (e.target.id === 'pmBase') { app.settings.pyodideBase = e.target.value.trim(); saveSettings(); } } });
  const box = document.querySelector('.pm'); if (!box) return pr;
  pmApplyFilter(box);
  box.addEventListener('input', (e) => { if (e.target.id === 'pmSearch') { pmQuery = e.target.value; pmApplyFilter(box); } });
  box.addEventListener('change', (e) => { if (e.target.id === 'pmState') { pmState = e.target.value; pmApplyFilter(box); } if (e.target.id === 'pmAuto') { app.settings.pmAutoUpdate = e.target.checked; saveSettings(); } });
  box.addEventListener('click', async (e) => {
    { const im = e.target.closest('[data-pm-shot]'); if (im) { const ov = document.createElement('div'); ov.className = 'pmShotBig'; ov.innerHTML = '<img src="' + esc(im.dataset.pmShot) + '" alt="">'; ov.title = 'Click to close'; ov.addEventListener('click', () => ov.remove()); document.body.appendChild(ov); return; } } /* Vorschaubild vergrößern */
    const t = e.target; const D = t.dataset || {};
    if (D.pmTab) { document.querySelector('#dlgBtns .primary').click(); setTimeout(() => openPluginManager(D.pmTab), 30); return; }
    if (D.pmDel) { const [kind, name] = D.pmDel.split('|'); await store.remove(kind, name); if (app.settings.pmSources && app.settings.pmSources[D.pmDel]) { delete app.settings.pmSources[D.pmDel]; saveSettings(); } pmUpdates.delete(D.pmDel); await reloadScripts(true); document.querySelector('#dlgBtns .primary').click(); setTimeout(() => openPluginManager(), 30); return; }
    if (D.pmInstall) { const kind = D.pmInstall; const files = await pickPy(); for (const f of files) await store.write(kind, f.name, await f.text()); if (files.length) { await reloadScripts(true); toast(files.length + ' file(s) installed.', 'ok'); document.querySelector('#dlgBtns .primary').click(); setTimeout(() => openPluginManager(), 30); } return; }
    if (D.pmGet) { const [kind, name, ...rest] = D.pmGet.split('|'); const u = rest.join('|'); t.disabled = true; t.textContent = 'Installing…'; try { const res = await fetch(u); if (!res.ok) throw new Error('HTTP ' + res.status); await store.write(kind, name, await res.text()); app.settings.pmSources = Object.assign({}, app.settings.pmSources, { [kind + '|' + name]: u }); saveSettings(); await reloadScripts(true); toast('Installed “' + name + '”.', 'ok'); } catch (er) { toast('Could not install: ' + er.message, 'warn'); } document.querySelector('#dlgBtns .primary').click(); setTimeout(() => openPluginManager(), 30); return; }
    if (D.pmCheck != null) { t.disabled = true; t.textContent = 'Checking…'; let n = 0; for (const [key, u] of Object.entries(app.settings.pmSources || {})) { const [kind, name] = key.split('|'); const f = (kind === 'Plugins' ? plugins : scripts).find((x) => x.name === name); if (!f) continue;
        try { const res = await fetch(u, { cache: 'no-store' }); if (!res.ok) continue; const code = await res.text(); if (code !== f.code) { pmUpdates.set(key, code); n++; } else pmUpdates.delete(key); } catch (er) { /* offline */ } }
      toast(n ? n + ' update' + (n === 1 ? '' : 's') + ' available.' : 'Everything is up to date.', n ? 'info' : 'ok'); document.querySelector('#dlgBtns .primary').click(); setTimeout(() => openPluginManager(), 30); return; }
    if (D.pmUpdate) { const [kind, name] = D.pmUpdate.split('|'); const code = pmUpdates.get(D.pmUpdate); if (code != null) { await store.write(kind, name, code); pmUpdates.delete(D.pmUpdate); await reloadScripts(true); toast('Updated “' + name + '”.', 'ok'); } document.querySelector('#dlgBtns .primary').click(); setTimeout(() => openPluginManager(), 30); return; }
    if (D.pmPkg || D.pmPkgUp) { const nm = D.pmPkg || D.pmPkgUp; const x = (pmCatalog || []).find((c) => c.pkg && c.name === nm) || (() => { const v = (app.settings.pmPackages || {})[nm]; const m = v && /github\.com\/([^/]+)\/([^/#?]+)/.exec(v.url); return m ? { pkg: true, name: nm, owner: m[1], url: v.url, title: v.title } : null; })(); if (!x) return;
      t.disabled = true; t.textContent = 'Installing…'; try { if (D.pmPkgUp) await removePackage(nm); const n = await installPackage(x, t); await reloadScripts(true); toast('Installed “' + (x.title || nm) + '” (' + n + ' scripts in the Script menu).', 'ok'); } catch (er) { toast('Could not install: ' + er.message, 'warn'); }
      document.querySelector('#dlgBtns .primary').click(); setTimeout(() => openPluginManager(), 30); return; }
    if (D.pmPkgDel) { await removePackage(D.pmPkgDel); await reloadScripts(true); document.querySelector('#dlgBtns .primary').click(); setTimeout(() => openPluginManager(), 30); return; }
    if (D.pmUrl) { const kind = D.pmUrl; document.querySelector('#dlgBtns .primary').click(); setTimeout(() => installFromURL(kind), 30); return; }
    if (D.pmExample != null) { await store.write('Plugins', 'MoveOutlines.py', EXAMPLE_FILTER); await reloadScripts(true); document.querySelector('#dlgBtns .primary').click(); setTimeout(() => openPluginManager(), 30); return; }
    if (D.pmFolder) { if (!(await store.openFolder(D.pmFolder))) toast('In the browser version, scripts are stored inside the browser. Use “Import…” and “Remove” here to manage them.', 'info', 5000); return; }
    if (D.pmModAdd != null) { const v = (document.getElementById('pmMod').value || '').trim(); if (!v) return; app.settings.pyModules = [...new Set([...(app.settings.pyModules || []), v])]; saveSettings(); document.querySelector('#dlgBtns .primary').click(); setTimeout(() => openPluginManager(), 30); installModules([v]); return; }
    if (D.pmModDel) { app.settings.pyModules = (app.settings.pyModules || []).filter((m) => m !== D.pmModDel); saveSettings(); document.querySelector('#dlgBtns .primary').click(); setTimeout(() => openPluginManager(), 30); }
  });
  box.addEventListener('change', async (e) => { const n = e.target.dataset && e.target.dataset.pmOn; if (n == null) return; const s = new Set(app.settings.disabledPlugins || []); if (e.target.checked) s.delete(n); else s.add(n); app.settings.disabledPlugins = [...s]; saveSettings(); await reloadScripts(true); });
  return pr;
}
// Installieren aus dem Netz: Link auf eine .py-Datei (GitHub-Seitenlinks werden zur Rohdatei umgeschrieben)
export function rawURL(u) { const m = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/.exec(u.trim()); return m ? 'https://raw.githubusercontent.com/' + m[1] + '/' + m[2] + '/' + m[3] : u.trim(); }
async function installFromURL(kind) {
  const r = await dialog('Install from URL', '<label class="fl">Link to a .py file<input id="pmUrlIn" placeholder="https://github.com/…/script.py" spellcheck="false"></label><div class="hint">GitHub file links work directly. Only install code you trust: scripts can change the open font.</div>', [{ label: 'Cancel' }, { label: 'Install', primary: true, value: 'ok' }]);
  if (r !== 'ok') { openPluginManager(); return; }
  const u = rawURL(document.getElementById('pmUrlIn').value || ''); if (!/^https:\/\/.+\.py(\?.*)?$/i.test(u)) { toast('Please give an https link to a .py file.', 'warn'); openPluginManager(); return; }
  try { const res = await fetch(u); if (!res.ok) throw new Error('HTTP ' + res.status); const code = await res.text(); const name = decodeURIComponent(u.split('?')[0].split('/').pop());
    await store.write(kind, name, code); app.settings.pmSources = Object.assign({}, app.settings.pmSources, { [kind + '|' + name]: u }); saveSettings(); await reloadScripts(true); toast('Installed “' + name + '”.', 'ok'); }
  catch (e) { toast('Could not download: ' + e.message, 'err', 5000); }
  openPluginManager();
}
function pickPy() { return new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.py'; i.multiple = true; i.onchange = () => res([...i.files]); i.click(); }); }
async function installModules(list) {
  try { const py = await loadPython(); await py.loadPackage('micropip'); const mp = py.pyimport('micropip'); for (const m of list) { await mp.install(m); toast('Python module “' + m + '” installed.', 'ok'); } }
  catch (e) { toast('Module could not be installed: ' + String(e.message || e).split('\n').pop(), 'err', 6000); }
}

// ---------- Befehle ----------
/* Handbuch: installierte Erweiterungen aktualisieren sich automatisch – höchstens einmal am Tag, still im Hintergrund (Plugin Manager › Automatic Updates) */
export async function autoUpdateExtensions(force) {
  if (app.settings.pmAutoUpdate === false) return 0; const day = 864e5; if (!force && Date.now() - (+app.settings.pmLastAuto || 0) < day) return 0;
  app.settings.pmLastAuto = Date.now(); saveSettings(); let n = 0;
  const [sc, pl] = await Promise.all([store.list('Scripts'), store.list('Plugins')]);
  for (const [key, u] of Object.entries(app.settings.pmSources || {})) { const [kind, name] = key.split('|'); const f = (kind === 'Plugins' ? pl : sc).find((x) => x.name === name); if (!f) continue;
    try { const res = await fetch(u, { cache: 'no-store' }); if (!res.ok) continue; const code = await res.text(); if (code && code !== f.code) { await store.write(kind, name, code); pmUpdates.delete(key); n++; } } catch (er) { /* offline */ } }
  /* Handbuch: auch Skriptpakete aktualisieren sich von selbst (neuer Stand im Repository → neu installieren) */
  for (const [nm, v] of Object.entries(app.settings.pmPackages || {})) { const m = v && /github\.com\/([^/]+)\/([^/#?]+)/.exec(v.url || ''); if (!m) continue;
    try { const r = await fetch('https://api.github.com/repos/' + m[1] + '/' + nm + '/git/trees/HEAD', { cache: 'no-store' }); if (!r.ok) continue; const sha = (await r.json()).sha; if (!sha || sha === v.sha) continue;
      if (!v.sha) { app.settings.pmPackages = Object.assign({}, app.settings.pmPackages, { [nm]: { ...v, sha } }); saveSettings(); continue; } /* ältere Installation: Stand nur merken */
      await removePackage(nm); await installPackage({ pkg: true, name: nm, owner: m[1], url: v.url, title: v.title }); n++; } catch (er) { /* offline */ } }
  if (n) { await reloadScripts(true); toast(n + ' extension' + (n === 1 ? '' : 's') + ' updated automatically.', 'ok', 4000); }
  return n;
}
export function initUserScripts() {
  initPluginKinds();
  setTimeout(() => { autoUpdateExtensions().catch(() => {}); }, 8000);
  replaceCmd('macroPanel', 'Window', 'Macro Panel', '', /* Glyphs ⌥⌘M fiele auf Strg+Alt+M = Update Metrics; Kürzel frei wählbar in den Einstellungen */ () => openMacroPanel(), { syn: 'python script console code run' });
  replaceCmd('pluginManager', 'Window', 'Plugin Manager…', '', () => openPluginManager(), { syn: 'plugins scripts modules extensions install python' });
  replaceCmd('installPython', 'Script', 'Install Python Runtime', '', async () => { toast('Loading Python…', 'info', 3000); try { const v = await pythonVersion(); toast('Python ' + v + ' is ready.', 'ok'); } catch (e) { toast('Python could not be loaded: ' + e.message, 'err', 6000); } }, { syn: 'python pyodide' });
  replaceCmd('runLastScript', 'Script', 'Run Last Script', 'Ctrl+Alt+R', () => { const n = app.settings.lastScript; if (!n) { toast('No script has been run yet.'); return; } runScriptFile(n); }, { enabled: () => !!app.settings.lastScript, syn: 'repeat again' });
  replaceCmd('scriptsFolder', 'Script', 'Open Scripts Folder', 'Ctrl+Shift+Y', async () => { if (!(await store.openFolder('Scripts'))) openPluginManager('scripts'); }, { syn: 'scripts folder' });
  cmd('reloadScripts', 'Script', 'Reload Scripts', 'Ctrl+Alt+Shift+Y', () => reloadScripts(), { syn: 'refresh scripts plugins' });
  addToMenu('Script', ['reloadScripts']);
  setTimeout(() => { import('./winapp.js').then((m) => m.launchInfo()).catch(() => null).then(() => reloadScripts(true)).catch(() => {}); }, 0);
}
if (typeof window !== 'undefined') window.__ffus = { pmUpdates, autoUpdateExtensions, store, reloadScripts, openMacroPanel, openPluginManager, pluginClasses, fieldsOf, runPython, titleOf, rawURL, runScriptFile: (n) => runScriptFile(n) };
