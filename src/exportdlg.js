// Ductus – File › Export (Strg+E): Formate, Remove Overlap, Autohint, Prüfung vor dem Export, Export-Ziel merken
import { postExport } from './ttfautohint.js';
import { compressWoff2Files } from './woff2web.js';
import { feaVariants } from '../engine/feapre.js';
import { app, toast, saveSettings, layerStruct } from './app.js';
import { exportFonts, download } from './io.js';
import { dialog } from './main.js';
import { compileFeatures } from '../engine/otlayout.js';
import { tokenContext } from './featokens.js';
import * as GW from '../engine/fontbuilder.js';
import { makeWOFF2 } from '../engine/woff2.js';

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
  let up = false; /* Export Folder: Unterordner („Web/Trial“); „..“ führt im Browser nicht aus dem gewählten Ordner heraus */
  for (const f of files) { const parts = f.name.split(/[\\/]/).filter((x) => x && x !== '.'); if (parts.includes('..')) up = true; const segs = parts.filter((x) => x !== '..'); let d = dir; for (const sub of segs.slice(0, -1)) d = await d.getDirectoryHandle(sub, { create: true }); parts.length = 0; parts.push(...segs); const fh = await d.getFileHandle(parts[parts.length - 1], { create: true }); const w = await fh.createWritable(); await w.write(f.data); await w.close(); }
  if (up) toast('Export Folder with “..”: the browser can only write inside “' + dir.name + '”, so those files went into subfolders there.', 'warn', 6000);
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
    try { let fc = feaVariants(font.project.features)[0]; if (fc && fc.indexOf('$') >= 0) fc = GW.expandTokens(fc, tokenContext()); /* Tokens wie beim Export einsetzen */ compileFeatures(fc, { glyphNames: [...names], normalize: GW.normalizeName, warnings, errors }); } catch (e) { errors.push({ line: null, msg: e.message }); }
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

// ---- Der Dialog (Glyphs-4-Handbuch „Exporting Font Files“: Reiter OTF, Variable Fonts, UFO, Metrics) ----
const DEF = { tab: 'otf', flavor: 'cff', plain: true, woff: false, woff2: false, vfPlain: true, vfWoff: false, vfWoff2: false, removeOverlap: true, autohint: true, check: true, useDir: false };
export async function exportDlg() {
  const o = Object.assign({}, DEF, app.settings.exportOpts || {}); if (o.tab === 'web') { o.tab = 'otf'; o.woff = o.woff !== false; o.woff2 = o.woff2 !== false; } 
  const p = app.font.project; const inst = p.instances || []; const multi = app.font.masters.length > 1;
  const dir = await exportDir(); const dirName = dir ? dir.name : '';
  const seg = (v, l) => '<button class="segB' + (o.tab === v ? ' on' : '') + '" data-ex-tab="' + v + '">' + l + '</button>';
  const fmtRow = (pre, plainLbl) => '<p class="exLbl">File Format</p><div class="exFmt"><label class="chk"><input type="checkbox" id="' + pre + 'Plain"' + (o[pre === 'ex' ? 'plain' : 'vfPlain'] !== false ? ' checked' : '') + '> <span class="exPlainLbl">' + plainLbl + '</span></label><label class="chk"><input type="checkbox" id="' + pre + 'Woff"' + (o[pre === 'ex' ? 'woff' : 'vfWoff'] ? ' checked' : '') + '> WOFF</label><label class="chk"><input type="checkbox" id="' + pre + 'Woff2"' + (o[pre === 'ex' ? 'woff2' : 'vfWoff2'] ? ' checked' : '') + '> WOFF2</label></div>';
  const ufoSel = new Set(o.ufoMasters ? o.ufoMasters.filter((n) => app.font.masters.includes(n)) : app.font.masters);
  const body = '<div class="seg exSeg">' + seg('otf', 'OTF') + seg('var', 'Variable Fonts') + seg('ufo', 'UFO') + seg('metrics', 'Metrics') + '</div>' +
    '<div class="exPane" data-pane="metrics"' + (o.tab === 'metrics' ? '' : ' hidden') + '><p class="hint">Exports the spacing and kerning of the current master (' + esc(app.font.masterLabel(app.master || '')) + '), the master selected in the toolbar. Click Next… to choose the format and the destination.</p></div>' +
    '<div class="exPane" data-pane="ufo"' + (o.tab === 'ufo' ? '' : ' hidden') + '><p class="exLbl">Masters</p><div class="exMList" tabindex="0" title="Ctrl-click: add or remove · Shift-click: range · Ctrl+A: all">' + app.font.masters.map((n, i) => '<div class="exMRow' + (ufoSel.has(n) ? ' on' : '') + '" data-ufo-m="' + esc(n) + '" data-ufo-i="' + i + '">' + esc(app.font.masterLabel(n)) + '</div>').join('') + '</div>' +
      '<label class="chk"><input type="checkbox" id="exUfoProd"' + (o.ufoProd ? ' checked' : '') + '> Convert Glyph Names to Production Names</label><label class="chk"><input type="checkbox" id="exUfoSmart"' + (o.ufoSmart ? ' checked' : '') + '> Decompose Smart Stuff</label>' +
      '<p class="hint">UFO 3' + (multi ? ', plus a .designspace file with the axes and instances' : '') + '. Click Next… to choose the destination.</p></div>' +
    '<div class="exPane" data-pane="otf"' + (o.tab === 'otf' ? '' : ' hidden') + '><p class="exLbl">Outline Flavor</p><label class="chk"><input type="radio" name="exFl" value="cff"' + (o.flavor !== 'ttf' ? ' checked' : '') + '> PostScript/CFF</label><label class="chk"><input type="radio" name="exFl" value="ttf"' + (o.flavor === 'ttf' ? ' checked' : '') + '> TrueType</label>' + fmtRow('ex', o.flavor === 'ttf' ? '.ttf' : '.otf') +
      '<p class="exLbl">Options</p><label class="chk" title="Merge overlapping shapes into one outline (recommended for release versions)"><input type="checkbox" id="exR"' + (o.removeOverlap ? ' checked' : '') + '> Remove Overlap</label>' +
      '<label class="chk" title="PostScript/CFF: hints for all glyphs without manual hints. TrueType: autohinting of the whole font (manual TT hints are ignored); needs the separate ttfautohint program."><input type="checkbox" id="exH"' + (o.autohint ? ' checked' : '') + '> Autohint</label></div>' +
    '<div class="exPane" data-pane="var"' + (o.tab === 'var' ? '' : ' hidden') + '>' + (multi ? '' : '<p class="hint exWarn">A variable font needs at least two masters (File › Font Info › Masters).</p>') + '<p class="hint">Uses the variable font settings in File › Font Info › Exports, or a default setting. Variable fonts are always TrueType.</p>' + fmtRow('vf', '.ttf') + '</div>' +
    '<div class="exDest"' + (o.tab === 'ufo' || o.tab === 'metrics' ? ' hidden' : '') + '><p class="exLbl">Export Destination</p><div class="exDestRow"><label class="chk"><input type="checkbox" id="exD"' + (o.useDir && dirName ? ' checked' : '') + (FS_DIR ? '' : ' disabled') + '></label><button class="exDir linkish" id="exDirPick"' + (FS_DIR ? '' : ' disabled') + ' title="Click to choose the export folder">' + (dirName ? esc(dirName) : FS_DIR ? 'Choose a folder…' : 'Downloads folder (browser)') + '</button></div>' +
      '<label class="chk" title="' + (WIN() ? 'Installs the exported fonts for this Windows session without writing font files (re-install after a restart). The previous test version is removed first.' : 'Only in the Ductus app for Windows') + '"><input type="checkbox" id="exTest"' + (o.testInstall && WIN() ? ' checked' : '') + (WIN() ? '' : ' disabled') + '> Test Install</label></div>' +
    '<div class="exExtra"' + (o.tab === 'otf' || o.tab === 'var' ? '' : ' hidden') + '>' + (inst.length ? '<div class="exInstBox"' + (o.tab === 'otf' ? '' : ' hidden') + ' title="Static instances to export (a variable font always contains the whole design space)"><p class="exLbl">Instances</p><div class="exInst">' + inst.map((x, i) => '<label class="chk"><input type="checkbox" data-inst="' + i + '"' + (x.exports !== false ? ' checked' : '') + '> ' + esc(x.name) + (x.exports === false ? ' <span class="muted">(inactive)</span>' : '') + '</label>').join('') + '</div></div>' : '') + /* BT3-197: Instanzliste gilt nicht für den Variable Font */
      '<label class="chk" title="Looks for missing components, incompatible masters, duplicate Unicodes, feature errors … before writing files"><input type="checkbox" id="exC"' + (o.check ? ' checked' : '') + '> Check font before export</label>' +
      '<label class="chk" title="' + (WIN() ? 'Also writes the fonts into the Adobe Fonts folder (Common Files\\Adobe\\Fonts), where Adobe apps load them without installing.' : 'Only in the Ductus app for Windows') + '"><input type="checkbox" id="exAdobe"' + (o.adobe && WIN() ? ' checked' : '') + (WIN() ? '' : ' disabled') + '> Adobe Fonts folder</label></div>';
  let pickedDir = dir; let ufoAnchor = null;
  const pr = dialog('Export', body, [{ label: 'Cancel' }, { label: 'Next…', primary: true, value: 'ok' }]);
  const B = $('#dlgBody'); const paint = () => B.querySelectorAll('[data-ufo-m]').forEach((r) => r.classList.toggle('on', ufoSel.has(r.dataset.ufoM)));
  B.onclick = async (e) => {
    const t = e.target.closest('[data-ex-tab]'); if (t) { o.tab = t.dataset.exTab; B.querySelectorAll('[data-ex-tab]').forEach((b) => b.classList.toggle('on', b === t)); B.querySelectorAll('.exPane').forEach((x) => { x.hidden = x.dataset.pane !== o.tab; }); B.querySelector('.exDest').hidden = o.tab === 'ufo' || o.tab === 'metrics'; B.querySelector('.exExtra').hidden = !(o.tab === 'otf' || o.tab === 'var'); { const ib = B.querySelector('.exInstBox'); if (ib) ib.hidden = o.tab !== 'otf'; } return; }
    const um = e.target.closest('[data-ufo-m]'); if (um) { const n = um.dataset.ufoM, i = +um.dataset.ufoI; B.querySelector('.exMList').focus();
      if (e.shiftKey && ufoAnchor != null) { const [a, b] = ufoAnchor < i ? [ufoAnchor, i] : [i, ufoAnchor]; if (!e.ctrlKey && !e.metaKey) ufoSel.clear(); app.font.masters.slice(a, b + 1).forEach((x) => ufoSel.add(x)); }
      else if (e.ctrlKey || e.metaKey) { if (ufoSel.has(n)) ufoSel.delete(n); else ufoSel.add(n); ufoAnchor = i; } else { ufoSel.clear(); ufoSel.add(n); ufoAnchor = i; } paint(); return; }
    if (e.target.closest('#exDirPick')) { const h = await chooseDir(); if (h) { pickedDir = h; $('#exDirPick').textContent = h.name; $('#exD').checked = true; } }
  };
  B.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'A') && e.target.closest && e.target.closest('.exMList')) { e.preventDefault(); e.stopPropagation(); app.font.masters.forEach((x) => ufoSel.add(x)); paint(); } });
  B.addEventListener('change', (e) => { if (e.target.name === 'exFl') { const l = B.querySelector('[data-pane="otf"] .exPlainLbl'); if (l) l.textContent = e.target.value === 'ttf' ? '.ttf' : '.otf'; } });
  const r = await pr; if (r !== 'ok') return;
  const ck = (id) => { const x = document.getElementById(id); return !!(x && x.checked); };
  o.flavor = (document.querySelector('[name="exFl"]:checked') || { value: 'cff' }).value; o.plain = ck('exPlain'); o.woff = ck('exWoff'); o.woff2 = ck('exWoff2'); o.vfPlain = ck('vfPlain'); o.vfWoff = ck('vfWoff'); o.vfWoff2 = ck('vfWoff2');
  o.testInstall = ck('exTest'); o.adobe = ck('exAdobe'); o.removeOverlap = ck('exR'); o.autohint = ck('exH'); o.check = ck('exC'); o.useDir = ck('exD') && !!pickedDir;
  o.ufoMasters = app.font.masters.filter((n) => ufoSel.has(n)); o.ufoProd = ck('exUfoProd'); o.ufoSmart = ck('exUfoSmart');
  const chosen = inst.filter((_, i) => { const c = document.querySelector('[data-inst="' + i + '"]'); return c ? c.checked : true; });
  app.settings.exportOpts = o; saveSettings();
  if (o.tab === 'otf' && !o.plain && !o.woff && !o.woff2 && !o.testInstall) { toast('Check at least one file format.', 'warn'); return; }
  if (o.tab === 'var' && !multi) { toast('A variable font needs at least two masters.', 'warn'); return; }
  if (o.tab === 'var' && !o.vfPlain && !o.vfWoff && !o.vfWoff2) { toast('Check at least one file format.', 'warn'); return; }
  if (o.tab === 'ufo' && !o.ufoMasters.length) { toast('Select at least one master.', 'warn'); return; }
  if (inst.length && !chosen.length && o.tab === 'otf') { toast('Choose at least one instance.', 'warn'); return; }
  if (o.tab === 'metrics') { const r2 = await dialog('Export Metrics', '<p>Format for the metrics of “' + esc(app.font.masterLabel(app.master)) + '”:</p><label class="chk"><input type="radio" name="exMetFmt" value="metrics"' + (o.metFmt !== 'afm' ? ' checked' : '') + '> Metrics File (all spacing, metrics keys, groups and kerning)</label><label class="chk"><input type="radio" name="exMetFmt" value="afm"' + (o.metFmt === 'afm' ? ' checked' : '') + '> AFM File (for other apps; no group kerning or metrics keys)</label>', [{ label: 'Cancel' }, { label: 'Next…', primary: true, value: 'ok' }]);
    if (r2 !== 'ok') return; o.metFmt = (document.querySelector('[name="exMetFmt"]:checked') || { value: 'metrics' }).value; app.settings.exportOpts = o; saveSettings(); }
  /* Handbuch: ohne angehakte Ziele fragt „Next…“ nach dem Ordner (UFO und Metrics immer) */
  let target = o.useDir ? pickedDir : null;
  if (!target && !(o.testInstall && (o.tab === 'otf' || o.tab === 'var')) && FS_DIR && app.settings.exportAsk !== false && (WIN() || app.settings.exportAsk)) { /* im Browser fragt der Browser selbst (Downloads) */ target = await chooseDir(); if (!target) return; }
  return runExport(o, chosen, target);
}
/* Handbuch: Alt + File › Export All exportiert ohne Dialog mit den zuletzt benutzten Einstellungen (Ductus hat eine Schrift offen) */
export async function exportAllNow() { try { const M = await import('./menuextras.js'); if (M.exportAll) { const n = await M.exportAll(); return { files: new Array(n) }; } } catch (e) { /* weiter wie bisher */ } /* Handbuch: alle offenen Schriften */ const o = Object.assign({}, DEF, app.settings.exportOpts || {}); const inst = (app.font.project.instances || []).filter((x) => x.exports !== false); const dir = o.useDir ? await exportDir() : null; return runExport(o, inst, dir); }
export async function runExport(o, chosen, dir) {
  try { const I = await import('./feaincludes.js'); await I.preloadIncludes(); } catch (e) { /* */ } /* include()-Dateien neben der Schrift (Windows-App) */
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
  if (o.tab === 'var') Object.assign(opts, { variable: true, instances: [] }); else if (o.tab === 'web') Object.assign(opts, { woff: o.woff, woff2: o.woff2 !== false, ttf: o.otfWoff }); else { const plain = o.plain !== false || (!o.woff && !o.woff2); if (o.flavor === 'ttf') opts.ttf = plain; else { opts.otf = plain; opts.webCff = true; } opts.woff = !!o.woff; opts.woff2 = !!o.woff2; if (!plain && o.flavor !== 'ttf') opts.otfBase = true; }
  toast('Exporting …', 'info', 1200);
  await new Promise((r) => setTimeout(r, 30));
  let res; try { res = exportFonts(opts); } catch (e) { console.error(e); toast('Export failed: ' + e.message, 'err'); return; }
  try { res = await compressWoff2Files(res); } catch (e) { console.error(e); }
  try { res = await postExport(res, opts); } catch (e) { console.error(e); (res.warnings = res.warnings || []).push('ttfautohint: ' + e.message); }
  if (o.tab === 'var') { /* nur die variablen Dateien, in den gewählten Formaten (.ttf, WOFF, WOFF2) */
    const vf = res.files.filter((f) => /\.ttf$/.test(f.name)); const out = [];
    for (const f of vf) { if (o.vfPlain !== false) out.push(f); const base = f.name.replace(/\.ttf$/, ''); if (o.vfWoff) out.push({ name: base + '.woff', data: GW.makeWOFF(f.data) }); if (o.vfWoff2) out.push({ name: base + '.woff2', data: makeWOFF2(f.data), sfnt: f.data, woff2: true }); }
    res.files = out; if (o.vfWoff2) { try { res = await compressWoff2Files(res); } catch (e) { console.error(e); } } }
  if (!res.files.length) { toast('Nothing was exported.', 'warn'); return res; }
  let where = 'Downloads';
  if (!dir && o.testInstall) where = null; /* Handbuch: Test Install ohne Ziel schreibt keine Dateien */
  else if (dir) { try { await writeTo(dir, res.files); where = '“' + dir.name + '”'; } catch (e) { toast(e.message + ' – using Downloads instead.', 'warn', 6000); for (const f of res.files) download(f.name.split('/').pop(), f.data); } }
  else for (const f of res.files) download(f.name.split('/').pop(), f.data);
  const w = res.warnings || []; if (where) toast(res.files.length + ' file(s) exported to ' + where + (w.length ? ' – ' + w.length + ' note(s).' : '.'), w.length ? 'warn' : 'ok', 8000);
  /* Handbuch: Export-Ergebnis-Dialog mit allen Hinweisen und Fehlern */
  if (w.length) dialog('Export Results', '<p>' + res.files.length + ' file(s) exported' + (where ? ' to ' + esc(where.replace(/[“”]/g, '')) : '') + '. ' + w.length + ' note(s):</p><div class="pfList">' + w.slice(0, 300).map((x) => '<div class="pf warn"><b>Note</b><span>' + esc(x) + '</span></div>').join('') + '</div>', [{ label: 'OK', primary: true }]);
  app.lastExport = res.files.map((f) => f.name);
  if (o.testInstall || o.adobe) { const W = await import('./winapp.js'); /* Test Install / Adobe-Ordner (Windows-App) */
    if (o.testInstall) { const r = await W.testInstall(res.files); toast(r.ok ? r.ok + ' font(s) test-installed for this session.' + (r.err ? ' ' + r.err : '') : 'Test Install: ' + (r.err || 'no OTF/TTF file'), r.ok && !r.err ? 'ok' : 'warn', 7000); }
    if (o.adobe) { const r = await W.adobeWrite(res.files); toast(r.ok ? r.ok + ' font(s) written to the Adobe Fonts folder.' + (r.err ? ' ' + r.err : '') : 'Adobe Fonts folder: ' + (r.err || 'no OTF/TTF file'), r.ok && !r.err ? 'ok' : 'warn', 9000); } }
  return res;
}
