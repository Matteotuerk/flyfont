// Ductus – File › Export (Strg+E): Formate, Remove Overlap, Autohint, Prüfung vor dem Export, Export-Ziel merken
import { postExport } from './ttfautohint.js';
import { compressWoff2Files } from './woff2web.js';
import { feaVariants } from '../engine/feapre.js';
import { app, toast, saveSettings, layerStruct } from './app.js';
import { exportFonts, download } from './io.js';
import { dialog } from './main.js';
import { compileFeatures } from '../engine/otlayout.js';
import * as GW from '../engine/fontbuilder.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const WIN = () => !!(typeof window !== 'undefined' && window.__TAURI__ && window.__TAURI__.core);
const FS_DIR = typeof window !== 'undefined' && 'showDirectoryPicker' in window;

// ---- Export-Ziel: Ordner-Handle in IndexedDB (eigene Datenbank, damit io.js unverändert bleibt) ----
let dbp = null;
function db() { return dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('flyfont-export', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); }
async function kvGet(k) { try { const d = await db(); return await new Promise((res) => { const r = d.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch (e) { return null; } }
async function kvPut(k, v) { try { const d = await db(); await new Promise((res, rej) => { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); } catch (e) { /* privat */ } }
export async function exportDir() { return kvGet('dir'); }
export async function chooseDir() {
  if (!FS_DIR) { toast('This browser cannot pick a folder. Files go to the Downloads folder.', 'warn', 5000); return null; }
  try { const h = await window.showDirectoryPicker({ id: 'flyfont-export', mode: 'readwrite' }); await kvPut('dir', h); return h; } catch (e) { if (e.name !== 'AbortError') toast('Could not use this folder: ' + e.message, 'err'); return null; }
}
async function writeTo(dir, files) {
  if (dir.queryPermission && (await dir.queryPermission({ mode: 'readwrite' })) !== 'granted') { if (!dir.requestPermission || (await dir.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('No permission to write into “' + dir.name + '”'); }
  for (const f of files) { const parts = f.name.split('/'); let d = dir; for (const sub of parts.slice(0, -1)) d = await d.getDirectoryHandle(sub, { create: true }); const fh = await d.getFileHandle(parts[parts.length - 1], { create: true }); const w = await fh.createWritable(); await w.write(f.data); await w.close(); }
}

// ---- Prüfung vor dem Export (wie Glyphs’ Fehlermeldungen beim Exportieren, aber vorher und mit Sprung zur Glyphe) ----
export function preflight(font = app.font) {
  const out = []; const add = (level, glyph, msg) => out.push({ level, glyph, msg });
  const ex = font.glyphs.filter((g) => g.export !== false); const names = new Set(font.glyphs.map((g) => g.name));
  for (const g of ex) {
    if (!/^(?:\.notdef|\.null|[A-Za-z_][A-Za-z0-9_.\-]*)$/.test(g.name)) add('err', g.name, 'Invalid glyph name (use A–Z, a–z, 0–9, period, underscore, hyphen; no digit at the start).');
    for (const m of font.masters) {
      const L = g.layers[m]; if (!L) continue;
      for (const c of L.components) { if (!names.has(c.ref)) add('err', g.name, 'Component “' + c.ref + '” does not exist (' + m + ').'); else if (font.glyph(c.ref).export === false && !c.ref.startsWith('_')) add('info', g.name, 'Uses the non-exporting glyph “' + c.ref + '” as a component; it is decomposed on export.'); }
      const open = L.paths.filter((P) => !P.closed && P.pts.length > 1).length; if (open) add('warn', g.name, open + ' open path(s) in ' + m + ' (open paths are not exported).');
    }
    if (font.masters.length > 1) { const s0 = layerStruct(g.layers[font.masters[0]]); const bad = font.masters.filter((m) => layerStruct(g.layers[m]) !== s0); if (bad.length) add('err', g.name, 'Masters are not compatible: ' + bad.join(', ') + ' differ from ' + font.masters[0] + '.'); }
  }
  const seen = new Map(); for (const g of ex) if (g.unicode != null) { if (seen.has(g.unicode)) add('err', g.name, 'Same Unicode U+' + g.unicode.toString(16).toUpperCase().padStart(4, '0') + ' as “' + seen.get(g.unicode) + '”.'); else seen.set(g.unicode, g.name); }
  if (!names.has('space')) add('warn', '', 'The font has no “space” glyph.');
  if (!ex.length) add('err', '', 'No glyph is set to export.');
  // Kerning mit fehlenden Glyphen oder Gruppen
  const groups = new Set(); for (const g of font.glyphs) { if (g.leftGroup) groups.add('@' + g.leftGroup); if (g.rightGroup) groups.add('@' + g.rightGroup); }
  let kb = 0, kex = ''; for (const k of font.project.kerning || []) for (const s of [k.left, k.right]) if (s && !(s[0] === '@' ? groups.has(s) : names.has(s))) { kb++; kex = kex || s; }
  if (kb) add('warn', '', kb + ' kerning value(s) refer to missing glyphs or groups, e.g. “' + kex + '” (they are left out).');
  // Feature-Code
  if ((font.project.features || '').trim()) {
    const errors = [], warnings = [];
    try { compileFeatures(feaVariants(font.project.features)[0], { glyphNames: [...names], normalize: GW.normalizeName, warnings, errors }); } catch (e) { errors.push({ line: null, msg: e.message }); }
    for (const e of errors.slice(0, 5)) add('err', '', 'Features' + (e.line ? ', line ' + e.line : '') + ': ' + enFea(e.msg));
  }
  // Instanzen
  const inst = (font.project.instances || []).filter((x) => x.exports !== false); const dn = new Set(); for (const x of inst) { if (dn.has(x.name)) add('warn', '', 'Two exports are called “' + x.name + '” – the second file overwrites the first.'); dn.add(x.name); }
  const order = { err: 0, warn: 1, info: 2 }; out.sort((a, b) => order[a.level] - order[b.level]);
  return out;
}
export const enFea = (m) => String(m).replace(/Glyphe „(.+?)“ gibt es nicht/, 'glyph “$1” does not exist').replace(/Zeile (\d+)/, 'line $1');

const issueHTML = (list) => '<div class="pfList">' + list.slice(0, 300).map((x) => '<div class="pf ' + x.level + '"' + (x.glyph ? ' data-pf-glyph="' + esc(x.glyph) + '"' : '') + '><b>' + (x.level === 'err' ? 'Error' : x.level === 'warn' ? 'Warning' : 'Note') + '</b>' + (x.glyph ? '<span class="pfG">' + esc(x.glyph) + '</span>' : '') + '<span>' + esc(x.msg) + '</span></div>').join('') + (list.length > 300 ? '<div class="muted">… and ' + (list.length - 300) + ' more</div>' : '') + '</div>';
function bindIssueClicks() { const b = $('#dlgBody'); b.addEventListener('click', (e) => { const r = e.target.closest('[data-pf-glyph]'); if (!r) return; $('#dialog').hidden = true; window.dispatchEvent(new CustomEvent('ff-open', { detail: { names: [r.dataset.pfGlyph], newTab: true } })); }, { once: true }); }
export async function showPreflight() {
  const list = preflight(); const e = list.filter((x) => x.level === 'err').length, w = list.filter((x) => x.level === 'warn').length;
  const p = dialog('Check Font', list.length ? '<p>' + e + ' error(s), ' + w + ' warning(s). Click a line to open the glyph.</p>' + issueHTML(list) : '<p class="pfOK">No problems found. The font is ready to export.</p>', [{ label: 'OK', primary: true }]);
  bindIssueClicks(); return p;
}

// ---- Der Dialog ----
const DEF = { tab: 'otf', flavor: 'cff', woff: true, woff2: true, otfWoff: false, removeOverlap: true, autohint: true, check: true, useDir: false };
export async function exportDlg() {
  const o = Object.assign({}, DEF, app.settings.exportOpts || {});
  const p = app.font.project; const inst = p.instances || []; const multi = app.font.masters.length > 1;
  const dir = await exportDir(); const dirName = dir ? dir.name : '';
  const seg = (v, l) => '<button class="segB' + (o.tab === v ? ' on' : '') + '" data-ex-tab="' + v + '">' + l + '</button>';
  const body = '<div class="seg exSeg">' + seg('otf', 'OTF / TTF') + (multi ? seg('var', 'Variable Font') : '') + seg('web', 'Webfont') + seg('ufo', 'UFO') + seg('metrics', 'Metrics') + '</div>' +
    '<div class="exPane" data-pane="metrics"' + (o.tab === 'metrics' ? '' : ' hidden') + '><p class="hint">Spacing and kerning of the current master (' + esc(app.master || '') + '). Choose another master in the toolbar to export it.</p><label class="chk"><input type="radio" name="exMetFmt" value="metrics"' + (o.metFmt !== 'afm' ? ' checked' : '') + '> Metrics File (all spacing, metrics keys, groups and kerning)</label><label class="chk"><input type="radio" name="exMetFmt" value="afm"' + (o.metFmt === 'afm' ? ' checked' : '') + '> AFM File (for other apps; group kerning is written as glyph pairs)</label></div>' +
    '<div class="exPane" data-pane="ufo"' + (o.tab === 'ufo' ? '' : ' hidden') + '><p class="hint">One UFO 3 per master' + (multi ? ' and a .designspace file with the axes and instances' : '') + ', for other font tools. Outlines, components, anchors, kerning, groups and feature code are included. With an export destination the folders are written there; otherwise you get ' + (multi ? 'a .zip file' : 'a .ufoz file') + '.</p>' + (multi ? '<p class="exLbl">Masters</p><div class="exInst">' + app.font.masters.map((n) => '<label class="chk"><input type="checkbox" data-ufo-m="' + esc(n) + '"' + (!o.ufoMasters || o.ufoMasters.includes(n) ? ' checked' : '') + '> ' + esc(n) + '</label>').join('') + '</div>' : '') + '<label class="chk"><input type="checkbox" id="exUfoProd"' + (o.ufoProd ? ' checked' : '') + '> Use production names</label><label class="chk"><input type="checkbox" id="exUfoSmart"' + (o.ufoSmart ? ' checked' : '') + '> Decompose Smart Stuff</label></div>' +
    '<div class="exPane" data-pane="otf"' + (o.tab === 'otf' ? '' : ' hidden') + '><p class="exLbl">Outline flavor</p><label class="chk"><input type="radio" name="exFl" value="cff"' + (o.flavor !== 'ttf' ? ' checked' : '') + '> PostScript/CFF (.otf)</label><label class="chk"><input type="radio" name="exFl" value="ttf"' + (o.flavor === 'ttf' ? ' checked' : '') + '> TrueType (.ttf)</label></div>' +
    (multi ? '<div class="exPane" data-pane="var"' + (o.tab === 'var' ? '' : ' hidden') + '><p class="hint">One TrueType file with all masters (axes from Font Info › Font). Remove Overlap does not apply to variable fonts.</p></div>' : '') +
    '<div class="exPane" data-pane="web"' + (o.tab === 'web' ? '' : ' hidden') + '><label class="chk"><input type="checkbox" id="exWoff"' + (o.woff ? ' checked' : '') + '> WOFF</label><label class="chk"><input type="checkbox" id="exWoff2"' + (o.woff2 !== false ? ' checked' : '') + '> WOFF2</label><label class="chk"><input type="checkbox" id="exTtfToo"' + (o.otfWoff ? ' checked' : '') + '> also plain TTF</label></div>' +
    '<div class="exNotUfo"' + (o.tab === 'ufo' || o.tab === 'metrics' ? ' hidden' : '') + '>' + (inst.length ? '<p class="exLbl">Instances</p><div class="exInst">' + inst.map((x, i) => '<label class="chk"><input type="checkbox" data-inst="' + i + '"' + (x.exports !== false ? ' checked' : '') + '> ' + esc(x.name) + (x.exports === false ? ' <span class="muted">(inactive)</span>' : '') + '</label>').join('') + '</div>' : '') +
    '<p class="exLbl">Options</p><label class="chk" title="Merge overlapping shapes into one outline (recommended)"><input type="checkbox" id="exR"' + (o.removeOverlap ? ' checked' : '') + '> Remove Overlap</label>' +
    '<label class="chk" title="PostScript hints for stems and alignment zones (CFF). TrueType autohinting needs the external ttfautohint program and is not built in."><input type="checkbox" id="exH"' + (o.autohint ? ' checked' : '') + '> Autohint</label>' +
    '<label class="chk" title="Looks for missing components, incompatible masters, duplicate Unicodes, feature errors … before writing files"><input type="checkbox" id="exC"' + (o.check ? ' checked' : '') + '> Check font before export</label>' +
    '</div><div class="exDest"><label class="chk"><input type="checkbox" id="exD"' + (o.useDir && dirName ? ' checked' : '') + (FS_DIR ? '' : ' disabled') + '> Export Destination</label><span class="exDir" id="exDirName">' + (dirName ? esc(dirName) : FS_DIR ? 'not chosen' : 'Downloads folder (browser)') + '</span><button class="pbtn" id="exDirPick"' + (FS_DIR ? '' : ' disabled') + '>Choose…</button></div>' +
    '<div class="exWin"><label class="chk" title="' + (WIN() ? 'Installs the exported OTF/TTF for this Windows session only. The previous test version is removed first, so apps show the new outlines after reloading their font list.' : 'Only in the Ductus app for Windows') + '"><input type="checkbox" id="exTest"' + (o.testInstall && WIN() ? ' checked' : '') + (WIN() ? '' : ' disabled') + '> Test Install</label>' +
    '<label class="chk" title="' + (WIN() ? 'Also writes the fonts into the Adobe Fonts folder (Common Files\\Adobe\\Fonts), where Adobe apps load them without installing.' : 'Only in the Ductus app for Windows') + '"><input type="checkbox" id="exAdobe"' + (o.adobe && WIN() ? ' checked' : '') + (WIN() ? '' : ' disabled') + '> Adobe Fonts folder</label></div>' +
    '<div class="hint">Without a destination the files go to your Downloads folder.</div>';
  let pickedDir = dir;
  const pr = dialog('Export', body, [{ label: 'Cancel' }, { label: 'Next', primary: true, value: 'ok' }]);
  $('#dlgBody').onclick = async (e) => {
    const t = e.target.closest('[data-ex-tab]'); if (t) { o.tab = t.dataset.exTab; document.querySelectorAll('[data-ex-tab]').forEach((b) => b.classList.toggle('on', b === t)); document.querySelectorAll('.exPane').forEach((x) => { x.hidden = x.dataset.pane !== o.tab; }); const nu = document.querySelector('.exNotUfo'); if (nu) nu.hidden = o.tab === 'ufo' || o.tab === 'metrics'; return; }
    if (e.target.id === 'exDirPick') { const h = await chooseDir(); if (h) { pickedDir = h; $('#exDirName').textContent = h.name; $('#exD').checked = true; } }
  };
  const r = await pr; if (r !== 'ok') return;
  o.metFmt = (document.querySelector('[name="exMetFmt"]:checked') || { value: 'metrics' }).value;
  o.flavor = (document.querySelector('[name="exFl"]:checked') || { value: 'cff' }).value; o.woff = $('#exWoff').checked; o.woff2 = $('#exWoff2').checked; o.otfWoff = $('#exTtfToo').checked;
  o.testInstall = !!($('#exTest') && $('#exTest').checked); o.adobe = !!($('#exAdobe') && $('#exAdobe').checked); o.removeOverlap = $('#exR').checked; o.autohint = $('#exH').checked; o.check = $('#exC').checked; o.useDir = $('#exD').checked && !!pickedDir;
  { const um = [...document.querySelectorAll('[data-ufo-m]')]; o.ufoMasters = um.length ? um.filter((x) => x.checked).map((x) => x.dataset.ufoM) : null; const pe = document.getElementById('exUfoProd'); o.ufoProd = !!(pe && pe.checked); const ps = document.getElementById('exUfoSmart'); o.ufoSmart = !!(ps && ps.checked); }
  const chosen = inst.filter((_, i) => { const c = document.querySelector('[data-inst="' + i + '"]'); return c ? c.checked : true; });
  app.settings.exportOpts = o; saveSettings();
  if (inst.length && !chosen.length && o.tab !== 'var') { toast('Choose at least one instance.', 'warn'); return; }
  return runExport(o, chosen, o.useDir ? pickedDir : null);
}
/* Handbuch: Alt + File › Export All exportiert ohne Dialog mit den zuletzt benutzten Einstellungen (Ductus hat eine Schrift offen) */
export async function exportAllNow() { const o = Object.assign({}, DEF, app.settings.exportOpts || {}); const inst = (app.font.project.instances || []).filter((x) => x.exports !== false); const dir = o.useDir ? await exportDir() : null; return runExport(o, inst, dir); }
export async function runExport(o, chosen, dir) {
  if (o.tab === 'metrics') { // Metriken des aktuellen Masters (Metrics-Datei oder AFM)
    const MI = await import('./metricsio.js'); const afm = o.metFmt === 'afm'; const text = afm ? MI.buildAFM(app.font, app.master) : MI.buildMetricsFile(app.font, app.master);
    const name = ((app.font.project.familyName || 'Font') + '-' + (app.master || 'Regular')).replace(/[^\w\-]+/g, '') + (afm ? '.afm' : '.metrics'); const files = [{ name, data: new TextEncoder().encode(text) }];
    if (dir) { try { await writeTo(dir, files); toast('Exported to “' + dir.name + '”: ' + name, 'ok', 6000); return { files }; } catch (e) { toast(e.message + ' – using Downloads instead.', 'warn', 6000); } }
    download(name, files[0].data); toast('Exported: ' + name, 'ok', 6000); app.lastExport = [name]; return { files };
  }
  if (o.tab === 'ufo') { // UFO: eigene Dateien, keine Prüfung der Instanzen
    const { buildUFOFiles, zipStore } = await import('./ufoexport.js'); let files; try { if (o.ufoMasters && !o.ufoMasters.filter((n) => app.font.masters.includes(n)).length) { toast('Choose at least one master.', 'err'); return; } files = buildUFOFiles(app.font, { masters: o.ufoMasters && o.ufoMasters.filter((n) => app.font.masters.includes(n)), productionNames: o.ufoProd, decomposeSmart: o.ufoSmart }); } catch (e) { console.error(e); toast('UFO export failed: ' + e.message, 'err'); return; }
    const base = (app.font.project.familyName || 'Font').replace(/[^\w\-]+/g, ''); const multi = app.font.masters.length > 1;
    if (dir) { try { await writeTo(dir, files); toast(app.font.masters.length + ' UFO(s) written to “' + dir.name + '”.', 'ok', 6000); return { files }; } catch (e) { toast(e.message + ' – using Downloads instead.', 'warn', 6000); } }
    const name = multi ? base + '-UFO.zip' : base + '.ufoz'; download(name, zipStore(files)); toast('Exported: ' + name, 'ok', 6000); app.lastExport = [name]; return { files, zipName: name };
  }
  if (o.check) {
    const list = preflight(); const errs = list.filter((x) => x.level === 'err');
    if (errs.length || list.some((x) => x.level === 'warn')) {
      const pr = dialog('Before Export', '<p>' + errs.length + ' error(s) and ' + list.filter((x) => x.level === 'warn').length + ' warning(s) found. Click a line to open the glyph and fix it, or export anyway.</p>' + issueHTML(list), [{ label: 'Cancel' }, { label: 'Export Anyway', primary: !errs.length, value: 'ok' }]);
      bindIssueClicks(); if ((await pr) !== 'ok') return;
    }
  }
  const opts = { removeOverlap: o.removeOverlap, autohint: o.autohint, instances: chosen && chosen.length ? chosen : null };
  if (o.tab === 'var') Object.assign(opts, { variable: true, instances: [] }); else if (o.tab === 'web') Object.assign(opts, { woff: o.woff, woff2: o.woff2 !== false, ttf: o.otfWoff }); else if (o.flavor === 'ttf') opts.ttf = true; else opts.otf = true;
  toast('Exporting …', 'info', 1200);
  await new Promise((r) => setTimeout(r, 30));
  let res; try { res = exportFonts(opts); } catch (e) { console.error(e); toast('Export failed: ' + e.message, 'err'); return; }
  try { res = await compressWoff2Files(res); } catch (e) { console.error(e); }
  try { res = await postExport(res, opts); } catch (e) { console.error(e); (res.warnings = res.warnings || []).push('ttfautohint: ' + e.message); }
  if (o.tab === 'var') res.files = res.files.filter((f) => /\.ttf$/.test(f.name) && (opts.variable)); // nur die variable Datei
  if (!res.files.length) { toast('Nothing was exported.', 'warn'); return res; }
  let where = 'Downloads';
  if (dir) { try { await writeTo(dir, res.files); where = '“' + dir.name + '”'; } catch (e) { toast(e.message + ' – using Downloads instead.', 'warn', 6000); for (const f of res.files) download(f.name.split('/').pop(), f.data); } }
  else for (const f of res.files) download(f.name.split('/').pop(), f.data);
  const w = res.warnings || []; toast(res.files.length + ' file(s) exported to ' + where + (w.length ? ' – ' + w.length + ' note(s), e.g.: ' + w[0] : '.'), w.length ? 'warn' : 'ok', 8000);
  app.lastExport = res.files.map((f) => f.name);
  if (o.testInstall || o.adobe) { const W = await import('./winapp.js'); /* Test Install / Adobe-Ordner (Windows-App) */
    if (o.testInstall) { const r = await W.testInstall(res.files); toast(r.ok ? r.ok + ' font(s) test-installed for this session.' + (r.err ? ' ' + r.err : '') : 'Test Install: ' + (r.err || 'no OTF/TTF file'), r.ok && !r.err ? 'ok' : 'warn', 7000); }
    if (o.adobe) { const r = await W.adobeWrite(res.files); toast(r.ok ? r.ok + ' font(s) written to the Adobe Fonts folder.' + (r.err ? ' ' + r.err : '') : 'Adobe Fonts folder: ' + (r.err || 'no OTF/TTF file'), r.ok && !r.err ? 'ok' : 'warn', 9000); } }
  return res;
}
