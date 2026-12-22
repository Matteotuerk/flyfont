// Ductus – Öffnen, Speichern, Exportieren, automatisch sichern
import { app, changed, toast, clearUndo, saveSettings } from './app.js';
import { Font } from './model.js';
import * as GW from '../engine/fontbuilder.js';
import { makeWOFF2 } from '../engine/woff2.js';
import { addHOIBraces } from './hoi.js';
import { prepParams, postParams, localInterpolationRaws } from '../engine/moreparams.js';
import { incompatible } from './compat.js';
import { scaleFont } from '../engine/gridtools.js';
import { applyExportParams, effectiveInstance, cpValue, instanceProject, instanceOutput, buildProject } from '../engine/exportparams.js';
import { buildGlyphsText, readBackgrounds, readLayers, readZones, readDims } from './glyphsio.js';
import { readTTZones } from './ttformat.js';
import { mappingsFromParam } from '../engine/varmodel.js';
import { mergeImports } from './importfont.js';
import { extractMorx } from '../engine/morx.js';

const FS = typeof window !== 'undefined' && 'showOpenFilePicker' in window;

export function loadFontFromText(text, fileName) {
  const lower = fileName.toLowerCase();
  if (!lower.endsWith('.glyphs')) throw new Error('Ductus cannot open this format yet. Open a .glyphs file instead (versions 2, 3 or 4).');
  const d = GW.parsePlist(text);
  const res = GW.parseGlyphsFile(d);
  const f = Font.fromEngine(res);
  if (Array.isArray(d.DisplayStrings)) f.displayStrings = d.DisplayStrings.map(String);
  try { readLayers(d, f); readBackgrounds(d, f); readZones(d, f); readDims(d, f); readTTZones(d, f); } catch (e) { console.warn('Ebenen lesen', e); }
  return f;
}
/* docs.js hängt sich hier ein: das bisherige Dokument bleibt offen (Glyphs: mehrere Dokumente) */
export const fontHooks = { before: [] };
export function setFont(f, fileName, handle) {
  for (const h of fontHooks.before) h(f, fileName, handle);
  app.font = f; app.fileName = fileName; app.fileHandle = handle || null; app.savedRev = f.rev;
  app.master = f.masters[0]; app.sel.clear(); app.fontSel.clear();
  app.tabs = [{ type: 'font' }]; app.tab = 0; clearUndo();
  remember(fileName, handle);
  changed('font'); window.dispatchEvent(new CustomEvent('ff-fontloaded'));
  const w = (f.warnings || []).filter((x) => !/Glyphs-4-Format gelesen|übernommen|Zusatz-Ebene/.test(x));
  if (w.length) toast(w.length + ' note(s) while opening: ' + enWarn(w[0]), 'warn', 8000);
}
function remember(name, handle) { const r = app.settings.recent.filter((x) => x !== name); r.unshift(name); app.settings.recent = r.slice(0, 8); saveSettings();
  if (handle) put('recent:' + name, handle).catch(() => {}); /* Datei-Handle merken: Open Recent öffnet wieder direkt */ }
async function getKV(k) { try { const d = await idb(); return await new Promise((res) => { const tx = d.transaction('kv'); const r = tx.objectStore('kv').get(k); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch (e) { return null; } }
export async function hasRecentHandle(name) { return !!(await getKV('recent:' + name)); }
/* Font Info › Masters › Add Other Font: zuletzt geöffnete Datei lesen, ohne sie zu öffnen */
export async function readRecent(name) { const h = await getKV('recent:' + name); if (!h || !h.getFile) return null;
  try { let st = h.queryPermission ? await h.queryPermission({ mode: 'read' }) : 'granted'; if (st !== 'granted' && h.requestPermission) st = await h.requestPermission({ mode: 'read' }); if (st !== 'granted') return null; const file = await h.getFile(); return { name: file.name, text: await file.text() }; } catch (e) { return null; } }
export async function openRecent(name) {
  const h = await getKV('recent:' + name);
  if (h && h.getFile) {
    try { let st = h.queryPermission ? await h.queryPermission({ mode: 'readwrite' }) : 'granted'; if (st !== 'granted' && h.requestPermission) st = await h.requestPermission({ mode: 'readwrite' });
      const file = await h.getFile(); openText(await file.text(), file.name, st === 'granted' ? h : null); return true; } catch (e) { console.warn('Open Recent', e); }
  }
  toast('“' + name + '” cannot be reopened directly. Use File › Open… to pick it again.', 'info', 4000); return false;
}

export async function openDialog() {
  if (FS) {
    try {
      const [h] = await window.showOpenFilePicker({ types: [{ description: 'Glyphs file', accept: { 'application/octet-stream': ['.glyphs'] } }] });
      const file = await h.getFile(); openText(await file.text(), file.name, h); return;
    } catch (e) { if (e.name === 'AbortError') return; }
  }
  const inp = document.getElementById('fileInput'); inp.value = ''; inp.click();
}
export function openText(text, name, handle) {
  try { const t0 = performance.now(); const f = loadFontFromText(text, name); setFont(f, name, handle); toast('Opened “' + name + '”: ' + f.glyphs.length + ' glyphs, ' + f.masters.length + ' master(s) (' + Math.round(performance.now() - t0) + ' ms).', 'ok'); }
  catch (e) { console.error(e); toast('Could not open: ' + e.message, 'err'); }
}
export function initDropAndInput() {
  const inp = document.getElementById('fileInput');
  inp.addEventListener('change', async () => { const f = inp.files[0]; if (f) openText(await f.text(), f.name); });
  window.addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('dropping'); });
  window.addEventListener('dragleave', (e) => { if (e.target === document.documentElement || !e.relatedTarget) document.body.classList.remove('dropping'); });
  window.addEventListener('drop', async (e) => { e.preventDefault(); document.body.classList.remove('dropping'); const f = e.dataTransfer.files[0]; if (f) openText(await f.text(), f.name); });
}

// DisplayStrings: Texte der offenen Edit-Reiter („/a/b“), sonst die aus der Datei gelesenen; Parameter „Write DisplayStrings“ = 0 → keine
function displayStringsNow() {
  const w = cpValue(app.font.project, 'Write DisplayStrings'); if (w !== undefined && (w === false || +w === 0 || w === '0')) return null;
  const tabs = (app.tabs || []).filter((t) => t.type === 'edit' && Array.isArray(t.text) && t.text.length).map((t) => t.text.map((n) => (n === '\n' ? '\n' : '/' + n)).join(''));
  return tabs.length ? tabs : app.font.displayStrings || null;
}
export function glyphsText() { const keep = app.font.displayStrings; app.font.displayStrings = displayStringsNow(); try { return buildGlyphsText(app.font); } finally { app.font.displayStrings = keep; } }
export async function save(as, direct) {
  const vo = !!(app.font && app.font.viewOnly); if (vo) as = true; /* kompilierte Schrift: Speichern = Save As in .glyphs */
  if (!direct && app.saveHook) { const r = await app.saveHook(as); if (r !== undefined) return r; }
  let text; try { text = glyphsText(); } catch (e) { console.error(e); toast('Could not save: ' + e.message, 'err'); return false; }
  let name = app.fileName.replace(/\.[^.]+$/, '') + '.glyphs';
  if (FS && (as || !app.fileHandle)) {
    try { app.fileHandle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'Glyphs file', accept: { 'application/octet-stream': ['.glyphs'] } }] }); name = app.fileHandle.name; }
    catch (e) { if (e.name === 'AbortError') return false; app.fileHandle = null; }
  }
  if (app.fileHandle) { const w = await app.fileHandle.createWritable(); await w.write(text); await w.close(); }
  else download(name, text, 'text/plain');
  app.fileName = name; app.savedRev = app.font.rev; remember(name, app.fileHandle); if (vo) { delete app.font.viewOnly; changed('font'); } changed('saved'); toast('Saved: ' + name + (vo ? ' – the font can be edited now.' : ''), 'ok');
  return true;
}
export function download(name, data, type = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

// ---- Export ----
export function exportFonts(opts) {
  const { project, raws } = app.font.toEngine();
  const warnings0 = []; mergeImports(project, raws, warnings0); /* Import Font / Import Master */
  project.__morx = extractMorx(project); /* Präfix „morx“ (AAT, MIF) */
  const hoiN = addHOIBraces(project, raws);
  // Export-Optionen: Autohint (PostScript-Stämme) ein/aus, nur für diesen Export
  if (opts.noHints) { project.psHinting = false; project.psStemHints = false; }
  else if (opts.autohint === false) project.psStemHints = false; else if (opts.autohint === true) { project.psHinting = true; project.psStemHints = true; }
  const insts = opts.instances && opts.instances.length ? opts.instances : [null];
  const names = raws.map((r) => r.name);
  const fam = (project.familyName || 'Font').replace(/[^\w\-]+/g, '');
  const files = []; const warnings = [...warnings0]; if (hoiN) warnings.push('Higher-order interpolation: ' + hoiN + ' extra intermediate layer(s) so that nodes follow their curves.');
  /* Enforce Compatibility Check (wie Glyphs): alle Glyphen, auch nicht exportierte, müssen zwischen den Mastern kompatibel sein, sonst kein Export von Instanzen/Variable Font */
  { const ec = cpValue(project, 'Enforce Compatibility Check'); if (ec != null && ec !== false && +ec !== 0 && app.font.masters.length > 1 && (opts.variable || (opts.instances || []).length)) {
    const bad = app.font.glyphs.filter((g) => incompatible(g.name)).map((g) => g.name); if (bad.length) throw new Error('Enforce Compatibility Check: ' + bad.length + ' glyph(s) are not compatible between the masters: ' + bad.slice(0, 12).join(', ') + (bad.length > 12 ? ' …' : '') + '. Fix them (Glyph › Master Compatibility) or turn the parameter off.'); } }
  const locOf = (x) => (x.locs && x.locs.length ? x.locs : [x.loc]).map((v) => +v || 0).join(',');
  const atMaster = (it) => project.masters.some((m) => locOf(m) === locOf(it));
  /* Handbuch E26: auch ohne den Parameter – exportierte Glyphen, die zwischen den Mastern nicht kompatibel sind, verhindern Instanzen/Variable Font (wie Glyphs) */
  if (app.font.masters.length > 1 && (opts.variable || (opts.instances || []).some((it) => it && !atMaster(it)))) {
    const bad = app.font.glyphs.filter((g) => g.export !== false && incompatible(g.name)).map((g) => g.name);
    if (bad.length) throw new Error(bad.length + ' exported glyph(s) are not compatible between the masters, so instances cannot be interpolated: ' + bad.slice(0, 12).join(', ') + (bad.length > 12 ? ' …' : '') + '. Fix them (Glyph › Master Compatibility) or set them to not export.');
  }
  /* Instanzen außerhalb der Master werden extrapoliert (wie Glyphs) – Hinweis, damit es nicht unbemerkt passiert */
  if (project.masters.length > 1) { const ml = project.masters.map((m) => +m.loc); const lo = Math.min(...ml), hi = Math.max(...ml); for (const it of insts) if (it && !(it.locs && it.locs.length > 1) && (+it.loc < lo || +it.loc > hi)) warnings.push('Instance “' + it.name + '” (' + it.loc + ') lies outside the masters (' + lo + '–' + hi + ') and is extrapolated. Variable fonts cannot contain it.'); }
  if (opts.otf || opts.ttf || opts.woff || opts.woff2) for (const inst0 of insts) {
    // Instanz-Parameter: eigene Features/Klassen/Namen/Glyphen, Dateiname, Ordner, Format
    const pj = prepParams(buildProject(instanceProject(project, inst0)), names); const out = instanceOutput(inst0);
    const inst = effectiveInstance(pj, inst0, names);
    const asTT = opts.otf && out.trueType === true; const web = opts.woff || opts.woff2 ? (out.webFormats || [opts.woff && 'WOFF', opts.woff2 && 'WOFF2'].filter(Boolean)) : [];
    let pjI = { ...pj }; let rawsI = localInterpolationRaws(pjI, inst0, raws, warnings); /* Local Interpolation */
    { const su = +(cpValue(pj, 'Scale to UPM') || cpValue({ customParams: (inst0 && inst0.customParams) || [] }, 'unitsPerEm') || 0); if (su >= 16 && su <= 16384 && su !== +(pjI.unitsPerEm || 1000)) { const sc = GW.scaleFont(pjI, rawsI, su); pjI = sc.project; rawsI = sc.raws; } } /* Instanz-Parameter Scale to UPM / unitsPerEm (Handbuch) */
    const r = GW.buildFont(pjI, rawsI, { instance: inst, ttf: opts.ttf || (web.length && !(opts.webCff && !asTT)) || asTT, woff: !!web.length, removeOverlap: opts.removeOverlap !== false });
    warnings.push(...(r.warnings || []));
    const pst = (b, o) => { try { return postParams(applyExportParams(b, pj, Object.assign({ instance: inst, metrics: r.metrics }, o)), pj); } catch (e) { warnings.push('Custom Parameters: ' + e.message); return b; } };
    const base = (out.folder ? out.folder + '/' : '') + (out.fileName || fam + '-' + (r.styleName || 'Regular').replace(/[^\w\-]+/g, ''));
    if (opts.otf && !asTT) files.push({ name: base + '.otf', data: pst(r.otf) });
    { const ce = cpValue(pj, 'TrueType Curve Error'); if (r.ttf && ce != null && +ce > 0) { try { r.ttf = GW.applyComposites(GW.retessellateTTF(r.ttf, r.otGlyphs, +ce), r.ttComposites); } catch (e) { warnings.push('TrueType Curve Error: ' + e.message); } } }
    const ttf = r.ttf ? pst(r.ttf) : null;
    if (opts.ttf || asTT) files.push({ name: base + '.ttf', data: ttf });
    const cffWeb = opts.webCff && !asTT && r.otf; /* Handbuch: WOFF/WOFF2 im gewählten Umriss-Format (CFF bei PostScript/CFF) */ const wttf = cffWeb ? (cpValue(pj, 'Remove post names for webfonts') != null ? pst(r.otf, { web: true }) : pst(r.otf)) : web.length && cpValue(pj, 'Remove post names for webfonts') != null ? pst(r.ttf, { web: true }) : ttf; /* Webfonts ohne Glyphennamen */
    for (const f of web) { if (f === 'WOFF') files.push({ name: base + '.woff', data: GW.makeWOFF(wttf) }); else if (f === 'WOFF2') files.push({ name: base + '.woff2', data: makeWOFF2(wttf), sfnt: wttf, woff2: true }); else warnings.push('Webfont Formats: ' + f + ' is not supported, skipped.'); }
  }
  if (opts.variable && project.masters.length > 1) { // one file per active Variable Font Setting (Exports +), else one
    const vfs = (project.vfSettings || []).filter((v) => v.active !== false);
    for (const v of vfs.length ? vfs : [null]) { let pj = v ? { ...project, customParams: [...(project.customParams || []), ...(v.customParams || []).filter((c) => !c.disabled)] } : project; pj = instanceProject(pj, null); /* Add/Replace Feature, Class, Prefix auch im Variable Font */
      { const dis = String(cpValue(pj, 'Disable Masters') || '').split(/\s*[,;\n]\s*/).map((x) => x.trim()).filter(Boolean); /* Teil-Designraum wie Glyphs: Master weglassen */
        if (dis.length) { const ms = pj.masters.filter((m) => !dis.includes(m.name)); if (ms.length < 2) { warnings.push('Disable Masters: fewer than two masters left, variable font ' + (v ? v.name : '') + ' skipped.'); continue; }
          const lo = Math.min(...ms.map((m) => +m.loc)), hi = Math.max(...ms.map((m) => +m.loc)); pj = { ...pj, masters: ms, instances: (pj.instances || []).filter((it) => +it.loc >= lo && +it.loc <= hi) }; } }
      { const am = v && (v.customParams || []).find((c) => c && c.name === 'Axis Mappings' && !c.disabled); if (am) pj = { ...pj, axisMappings: mappingsFromParam(am.value, pj.axes, pj.axisMappings) }; } /* Axis Mappings nur für diese Variable-Font-Einstellung */
      { const ob = cpValue(pj, 'Ignore out of bounds instances'); if (ob !== undefined && ob !== false && +ob !== 0) { /* benannte Instanzen außerhalb der Master weglassen */
        const L = (x) => (x.locs && x.locs.length ? x.locs.map(Number) : [+x.loc]); const ml = pj.masters.map(L); const n = ml[0].length; const lo = [], hi = []; for (let a = 0; a < n; a++) { lo.push(Math.min(...ml.map((l) => l[a]))); hi.push(Math.max(...ml.map((l) => l[a]))); }
        pj = { ...pj, instances: (pj.instances || []).filter((it) => L(it).every((v, a) => a >= n || (v >= lo[a] && v <= hi[a]))) }; } }
      pj = prepParams(pj, names); { const ce = cpValue(pj, 'TrueType Curve Error'); GW.setCurveError(ce != null ? +ce : 0.5); } const vf = GW.buildVariableFont(pj, raws, {}); GW.setCurveError(0.5); const fn = cpValue(pj, 'Variable Font File Name'); const nm = fn ? String(fn).replace(/\.ttf$/i, '') : fam + (v && v.name && !/^(regular|variable)$/i.test(v.name) ? '-' + v.name.replace(/\s+/g, '') : '') + '-VF';
      let data = vf.ttf; try { data = postParams(applyExportParams(vf.ttf, pj, { variable: true, metrics: vf.metrics }), pj, { variable: true }); } catch (e) { warnings.push('Custom Parameters: ' + e.message); }
      files.push({ name: nm + '.ttf', data }); warnings.push(...(vf.warnings || [])); } }
  return { files, warnings };
}

// ---- Autosave (IndexedDB) ----
let db = null;
function idb() { return db || (db = new Promise((res, rej) => { const r = indexedDB.open('flyfont', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); }
async function put(k, v) { const d = await idb(); return new Promise((res, rej) => { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
export async function getAutosave() { try { const d = await idb(); return await new Promise((res) => { const tx = d.transaction('kv'); const r = tx.objectStore('kv').get('autosave'); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch (e) { return null; } }
let lastSaved = -1;
export function startAutosave() {
  setInterval(async () => {
    if (app.font.rev === lastSaved || app.font.rev === app.savedRev && lastSaved === -1) return;
    lastSaved = app.font.rev;
    try { const data = app.font.toEngine(); await put('autosave', { fileName: app.fileName, time: Date.now(), data, tabs: app.tabs.map((t) => (t.type === 'edit' ? { type: 'edit', text: t.text, active: t.active } : t)) }); document.getElementById('saveState').textContent = 'Autosaved ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
    catch (e) { console.warn('Autosave', e); }
  }, 4000);
}
export function restoreAutosave(a) {
  const f = Font.fromEngine({ project: a.data.project, raws: a.data.raws, masters: a.data.project.masters.map((m) => m.name), warnings: [] });
  setFont(f, a.fileName); app.savedRev = -1; f.rev = 1;
  if (a.tabs) { app.tabs = [{ type: 'font' }, ...a.tabs.filter((t) => t.type === 'edit').map((t) => ({ ...t, cursor: t.text.length }))]; }
  changed('font'); toast('Wiederhergestellt: Stand von ' + new Date(a.time).toLocaleString('de-AT'), 'ok');
}

// Engine notes are written in German; show the common ones in English
function enWarn(t) {
  const M = [[/Datei im Glyphs-2-Format: wird so gut wie möglich gelesen\. Am besten in Glyphs 3 einmal neu speichern\./, 'Version 2 file: read as well as possible. Best re-saved once in version 3.'], [/Überlappung in „(.+)“ konnte nicht entfernt werden\./, 'Could not remove overlap in “$1”.']];
  for (const [r, e] of M) if (r.test(t)) return t.replace(r, e); return t;
}
