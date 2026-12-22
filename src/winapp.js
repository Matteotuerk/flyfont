// Ductus – Windows-App und Start von außen:
// Test Install (Schrift nur für diese Sitzung anmelden, ohne alte Fassung im Zwischenspeicher), Adobe-Schriftordner,
// „Show in Explorer“, Kommandozeile (Dateien öffnen, --script, --no-plugins), Start ohne Plug-ins (Umschalt beim Start),
// Plug-ins per Ziehen installieren, lokale Fehlerberichte (nichts wird gesendet), Update-Prüfung.
import { app, cmd, toast, saveSettings, activeLayer } from './app.js';
import { dialog, popMenu } from './main.js';
import { addToMenu } from './extras.js';
import { openText } from './io.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const tauri = () => (window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke) || null;
export const isWinApp = () => !!tauri();

// ---------- Start: Kommandozeile und Umschalt ----------
let launchP = null;
/* { files: [Pfade], script: Pfad|null, noPlugins } – einmal je Start */
export function launchInfo() {
  if (launchP) return launchP;
  launchP = (async () => {
    let args = [], shift = false; const inv = tauri();
    if (inv) { try { [args, shift] = await inv('launch_args'); } catch (e) { /* ältere App */ } }
    else { const q = new URLSearchParams(location.search); if (q.has('noplugins') || q.has('no-plugins')) args.push('--no-plugins'); }
    const info = parseArgs(args); if (shift) info.noPlugins = true;
    app.noPlugins = !!info.noPlugins; if (app.noPlugins) toast('Started without plug-ins (Shift was held or --no-plugins). Restart normally to load them again.', 'info', 7000);
    return info;
  })();
  return launchP;
}
export function parseArgs(args) {
  const out = { files: [], script: null, noPlugins: false, links: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (/^ductus:\/\//i.test(a)) out.links.push(a); /* URL-Schema (Handbuch „URL Scheme“) */
    else if (a === '--no-plugins' || a === '/safe') out.noPlugins = true;
    else if ((a === '--script' || a === '-s') && args[i + 1]) out.script = args[++i];
    else if (/^--script=/.test(a)) out.script = a.slice(9);
    else if (/\.glyphs$/i.test(a)) out.files.push(a);
    else if (/\.py$/i.test(a) && !out.script) out.script = a;
  }
  return out;
}
const baseOf = (p) => String(p).split(/[\\/]/).pop();
/* Dateien aus der Kommandozeile öffnen, danach ein Skript ausführen */
export async function processLaunch() {
  const info = await launchInfo(); const inv = tauri(); if (!inv) return info;
  for (const f of info.files) { try { const t = await inv('read_text_file', { path: f }); openText(t, baseOf(f)); app.docPath = f; app.docPathName = app.fileName; rememberPath(app.fileName, f); } catch (e) { toast('Could not open ' + f + ': ' + e, 'err', 6000); } }
  for (const l of info.links || []) await openShowURL(l);
  if (info.script) { try { const code = await inv('read_text_file', { path: info.script }); const us = await import('./userscripts.js'); await us.runAndReport(code, baseOf(info.script), baseOf(info.script)); } catch (e) { toast('Could not run ' + info.script + ': ' + e, 'err', 6000); } }
  return info;
}

// ---------- URL-Schema ductus://show/?path=…&glyph=…&production=…&layer=… ----------
// Handbuch: öffnet die Datei(en) – schon offene nicht noch einmal –, dann einen neuen Tab mit der Glyphe (Name oder
// Produktionsname) und der Ebene (Ebenen-/Master-ID, sonst Hauptmaster). Im Browser: dieselben Parameter in der Adresse.
export function parseShowURL(url) {
  const m = /^[a-z][\w+.-]*:\/\/show\/?\??(.*)$/i.exec(String(url).trim()); const q = new URLSearchParams(m ? m[1] : String(url).replace(/^[^?]*\?/, ''));
  return { paths: q.getAll('path'), glyph: q.get('glyph'), production: q.get('production'), layers: q.getAll('layer') };
}
export async function openShowURL(url) {
  const r = parseShowURL(url); const inv = tauri(); const D = await import('./docs.js');
  for (const path of r.paths) {
    const open = D.allDocs().find((d) => (d.current ? app.docPath : (D.docs.find((x) => x.id === d.id) || {}).docPath) === path);
    if (open) { if (!open.current) D.switchDoc(open.id); continue; } /* schon offen: nur einen neuen Tab */
    if (!inv) { toast('Opening files by path works in the Ductus app for Windows.', 'info', 5000); continue; }
    try { const t = await inv('read_text_file', { path }); openText(t, baseOf(path)); app.docPath = path; app.docPathName = app.fileName; rememberPath(app.fileName, path); } catch (e) { toast('Could not open ' + path + ': ' + e, 'err', 6000); }
  }
  if (!app.font) return r;
  let g = r.glyph ? app.font.glyph(r.glyph) : null;
  if (!g && r.production) { const GW = await import('../engine/fontbuilder.js'); g = app.font.glyphs.find((x) => (x.extra && x.extra.productionName) === r.production || ((GW.glyphInfo(x.name) || {}).production || '') === r.production) || null; }
  if (!g && (r.glyph || r.production)) { toast('Glyph “' + (r.glyph || r.production) + '” is not in ' + (app.fileName || 'this font') + '.', 'warn', 5000); return r; }
  if (!g) return r;
  const ms = app.font.project.masters || []; let key = null;
  for (const id of r.layers) { const m = ms.find((x) => x.name === id || x.id === id || (x.raw && x.raw.id === id)); if (m) { key = m.name; break; } if (g.layers[id]) { key = id; break; } }
  const { openEdit } = await import('./main.js'); openEdit([g.name], true);
  if (key) { if (app.font.masters.includes(key)) app.master = key; else { const t = app.tabs[app.tab]; if (t && t.text) { if (!Array.isArray(t.keys) || t.keys.length !== t.text.length) t.keys = t.text.map(() => null); t.keys[t.active || 0] = key; } } }
  const { changed } = await import('./app.js'); changed('view'); return r;
}
function pollLinks() { const inv = tauri(); if (!inv) return; setInterval(async () => { let l = []; try { l = await inv('pending_links'); } catch (e) { return; } for (const u of Array.isArray(l) ? l : []) await openShowURL(u); /* ältere App ohne pending_links liefert keine Liste */ }, 1200); }

// ---------- Show in Explorer ----------
const docPath = () => (app.docPath && app.docPathName === app.fileName ? app.docPath : null);
function imagePath() {
  let L = null; try { L = activeLayer(); } catch (e) { /* keine Ebene */ }
  const p = L && L.image && L.image.path; if (!p) return null;
  if (/^([a-z]:)?[\\/]/i.test(p)) return p; const d = docPath(); return d ? d.replace(/[^\\/]+$/, '') + p : null;
}
async function reveal(p) { const inv = tauri(); if (!inv) { toast('Show in Explorer works in the Ductus app for Windows.', 'info', 5000); return; } try { await inv('reveal_path', { path: p }); } catch (e) { toast('Could not show “' + p + '”: ' + e, 'err', 6000); } }

// ---------- Test Install und Adobe-Ordner (vom Export-Dialog benutzt) ----------
const fontFiles = (files) => files.filter((f) => /\.(otf|ttf)$/i.test(f.name));
export async function testInstall(files) {
  const inv = tauri(); const ff = fontFiles(files); if (!inv) return { ok: 0, err: 'Test Install works in the Ductus app for Windows.' };
  let ok = 0, err = ''; for (const f of ff) { try { await inv('font_test_install', { name: baseOf(f.name), data: Array.from(f.data) }); ok++; } catch (e) { err = String(e); } }
  return { ok, err };
}
export async function adobeWrite(files) {
  const inv = tauri(); const ff = fontFiles(files); if (!inv) return { ok: 0, err: 'The Adobe Fonts folder can be used from the Ductus app for Windows.' };
  let ok = 0, err = '', last = ''; for (const f of ff) { try { last = await inv('adobe_fonts_write', { name: baseOf(f.name), data: Array.from(f.data) }); ok++; } catch (e) { err = String(e); } }
  if (err && /denied|Zugriff|access/i.test(err)) err += ' – the Adobe Fonts folder needs administrator rights once: create “Common Files\\Adobe\\Fonts” and give your account write access.';
  return { ok, err, last };
}

// ---------- Fehlerberichte (nur lokal) ----------
const LOGK = 'ductus-errorlog';
export function errorLog() { try { return JSON.parse(localStorage.getItem(LOGK) || '[]'); } catch (e) { return []; } }
function logError(kind, msg, stack) {
  const l = errorLog(); const e = { t: new Date().toISOString(), kind, msg: String(msg || '').slice(0, 500), stack: String(stack || '').slice(0, 3000), ver: (app.version || '') };
  if (l.length && l[l.length - 1].msg === e.msg) { l[l.length - 1].n = (l[l.length - 1].n || 1) + 1; } else l.push(e);
  try { localStorage.setItem(LOGK, JSON.stringify(l.slice(-30))); } catch (x) { /* voll */ }
  /* Settings › User Settings › Send Crash Reports: nur mit eingetragener Adresse, ohne Schriftdaten */
  if (app.settings.crashReports && app.settings.crashURL) { try { fetch(app.settings.crashURL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...e, name: app.settings.crashName || '', email: app.settings.crashMail || '', platform: window.__TAURI__ ? 'windows' : 'web' }) }).catch(() => {}); } catch (x) { /* */ } }
  if (!logError.shown) { logError.shown = true; toast('Something went wrong. A report was saved on this computer only (Help › Error Reports…).', 'warn', 7000); setTimeout(() => { logError.shown = false; }, 20000); }
}
async function showErrorLog() {
  const l = errorLog(); const txt = l.map((e) => e.t + ' ' + e.kind + (e.n > 1 ? ' (' + e.n + '×)' : '') + '\n' + e.msg + (e.stack ? '\n' + e.stack : '')).reverse().join('\n\n');
  const r = await dialog('Error Reports', '<p class="hint">Reports stay on this computer. Nothing is sent. If you want help, copy them and pass them on yourself.</p><textarea id="errLog" rows="14" readonly spellcheck="false" style="width:100%;font:12px monospace">' + esc(txt || 'No errors recorded.') + '</textarea>', [{ label: 'Clear', value: 'clear' }, { label: 'Copy', value: 'copy' }, { label: 'Close', primary: true }]);
  if (r === 'clear') { localStorage.removeItem(LOGK); toast('Error reports cleared.', 'ok'); }
  if (r === 'copy') { try { await navigator.clipboard.writeText(txt); toast('Copied.', 'ok'); } catch (e) { toast('Could not copy.', 'warn'); } }
}

// ---------- Update-Prüfung ----------
const cmpVer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
export async function appVersion() { try { if (window.__TAURI__ && window.__TAURI__.app) return await window.__TAURI__.app.getVersion(); } catch (e) { /* */ } return app.version || '0.1.0'; }
/* settings.updateURL: JSON {version, url, notes} */
export async function checkUpdates(quiet) {
  if (!isWinApp() && !quiet) { toast('The web version is always up to date. Update checks are for the Ductus app for Windows.', 'info', 6000); }
  const u = app.settings.updateURL; const cur = await appVersion();
  if (!u) { if (!quiet) { const r = await dialog('Check for Updates', '<p>Ductus ' + esc(cur) + '.</p><label class="fl">Address of the version file (JSON with version, url, notes)<input id="updUrl" placeholder="https://…/ductus-version.json" spellcheck="false"></label><label class="chk"><input type="checkbox" id="updAuto"> Check automatically at start</label>', [{ label: 'Cancel' }, { label: 'Save and Check', primary: true, value: 'ok' }]); if (r !== 'ok') return; const v = document.getElementById('updUrl').value.trim(); if (!/^https:\/\//.test(v)) { toast('Please give an https address.', 'warn'); return; } app.settings.updateURL = v; app.settings.updateAuto = document.getElementById('updAuto').checked; saveSettings(); return checkUpdates(); } return; }
  try { const res = await fetch(u, { cache: 'no-store' }); if (!res.ok) throw new Error('HTTP ' + res.status); const j0 = await res.json(); const j = app.settings.updateBeta && j0.beta && j0.beta.version && cmpVer(j0.beta.version, j0.version || '0') > 0 ? j0.beta : j0; /* Show cutting edge versions */
    if (j.version && cmpVer(j.version, cur) > 0) { const r = await dialog('Update Available', '<p>Ductus ' + esc(j.version) + ' is available (you have ' + esc(cur) + ').</p>' + (j.notes ? '<p class="hint">' + esc(j.notes) + '</p>' : ''), [{ label: 'Later' }, { label: 'Download', primary: true, value: 'ok' }]); if (r === 'ok' && j.url) window.open(j.url, '_blank'); }
    else if (!quiet) toast('Ductus ' + cur + ' is up to date.', 'ok');
  } catch (e) { if (!quiet) toast('Could not check for updates: ' + e.message, 'warn', 6000); }
}

// ---------- Plug-ins per Ziehen installieren ----------
export async function installDropped(files) {
  const us = await import('./userscripts.js'); let n = 0;
  for (const f of files) {
    const code = await f.text(); const isPlugin = us.pluginClasses(code).length > 0;
    const r = await dialog('Install “' + esc(f.name) + '”?', '<p>' + (isPlugin ? 'This is a plug-in (' + esc(us.pluginClasses(code).map((c) => c.menuName).join(', ')) + '). It will appear in the Filter or Script menu.' : 'This is a script. It will appear in the Script menu.') + '</p><p class="hint">Only install code you trust: scripts can change the open font.</p>', [{ label: 'Cancel' }, { label: 'Install', primary: true, value: 'ok' }]);
    if (r !== 'ok') continue; await us.store.write(isPlugin ? 'Plugins' : 'Scripts', f.name, code); n++;
  }
  if (n) { await us.reloadScripts(true); toast(n + ' file(s) installed.', 'ok'); }
}

/* Pfade zuletzt geöffneter Dateien merken (für „Show in Explorer“ im Startfenster) */
function rememberPath(name, path) { if (!name || !path) return; app.settings.recentPaths = { ...(app.settings.recentPaths || {}), [name]: path }; saveSettings(); }
/* Startfenster: Rechtsklick auf eine zuletzt geöffnete Datei (Handbuch: im Dateimanager zeigen) */
function recentContext(e) {
  const b = e.target.closest && e.target.closest('#welcome [data-w="recent"]'); if (!b) return; e.preventDefault(); e.stopPropagation();
  const n = b.dataset.n; const p = (app.settings.recentPaths || {})[n];
  popMenu(b, [{ label: 'Open', run: () => { b.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); } },
    { label: 'Show in Explorer', disabled: !p || !tauri(), run: () => reveal(p) },
    '-', { label: 'Remove from List', run: () => { app.settings.recent = (app.settings.recent || []).filter((x) => x !== n); if (app.settings.recentPaths) delete app.settings.recentPaths[n]; saveSettings(); b.remove(); } }]);
  const m = document.getElementById('ctxMenu'); if (m) m.style.zIndex = 90;
}
export function initWinApp() {
  document.addEventListener('contextmenu', recentContext, true);
  window.addEventListener('error', (e) => { if (e && e.error) logError('error', e.message, e.error && e.error.stack); });
  window.addEventListener('unhandledrejection', (e) => { const r = e && e.reason; logError('promise', r && r.message ? r.message : r, r && r.stack); });
  cmd('showInExplorer', 'File', 'Show in Explorer', '', () => { const p = docPath(); if (p) reveal(p); else toast(isWinApp() ? 'This font was not opened from a file path (open it from Explorer or the command line).' : 'Show in Explorer works in the Ductus app for Windows.', 'info', 6000); }, { enabled: () => !!docPath(), syn: 'reveal finder folder file location' });
  cmd('showImageOriginal', 'File', 'Show Image Original in Explorer', '', () => { const p = imagePath(); if (p) reveal(p); else toast('The current layer has no image with a known file path.', 'info', 5000); }, { enabled: () => !!imagePath(), syn: 'reveal image picture original finder' });
  cmd('removeTestFonts', 'File', 'Remove Test Fonts', '', async () => { const inv = tauri(); if (!inv) { toast('Test Install works in the Ductus app for Windows.', 'info'); return; } try { await inv('font_test_uninstall_all'); toast('Test fonts removed.', 'ok'); } catch (e) { toast(String(e), 'err'); } }, { syn: 'test install uninstall fonts' });
  addToMenu('File', ['showInExplorer', 'showImageOriginal', 'removeTestFonts']);
  cmd('errorReports', 'Help', 'Error Reports…', '', showErrorLog, { syn: 'crash report log bug' });
  cmd('checkUpdates', 'Help', 'Check for Updates…', '', () => checkUpdates(false), { syn: 'update new version' });
  addToMenu('Help', ['errorReports', 'checkUpdates']);
  window.__ffWin = { parseArgs, launchInfo, testInstall, adobeWrite, errorLog, checkUpdates, installDropped, cmpVer };
  { const q = new URLSearchParams(location.search); if (!tauri() && (q.has('glyph') || q.has('production'))) setTimeout(() => openShowURL('ductus://show/?' + q.toString()), 800); } /* Browser: ?glyph=…&layer=… */
  pollLinks(); window.__ffWin.openShowURL = openShowURL; window.__ffWin.parseShowURL = parseShowURL;
  processLaunch().then(() => { if (isWinApp() && app.settings.updateAuto && app.settings.updateURL) checkUpdates(true); });
}
