// .glyphspackage: Schrift als Ordner (fontinfo.plist, order.plist, UIState.plist, glyphs/*.glyph) öffnen und speichern.
// Speichern unter… fragt wie Glyphs nach dem Dateiformat (Glyphs File / Glyphs Package).
import { app, toast, changed } from './app.js';
import { dialog } from './main.js';
import { replaceCmd } from './extras.js';
import { glyphsText, save, download, loadFontFromText, setFont } from './io.js';
import * as GW from '../engine/fontbuilder.js';
import { glifFileName, zipStore } from './ufoexport.js';

const enc = new TextEncoder();
export const glyphFileName = (name, used) => glifFileName(name, used).replace(/\.glif$/, '.glyph');

// .glyphs-Text → Dateien des Pakets (Pfade relativ zum Paketordner)
export function packageFiles(text) {
  const d = GW.parsePlist(text); const glyphs = d.glyphs || []; delete d.glyphs;
  const files = [{ name: 'fontinfo.plist', data: GW.stringifyPlist(d) }, { name: 'order.plist', data: GW.stringifyPlist(glyphs.map((g) => g.glyphname)) }];
  const tabs = (app.tabs || []).filter((t) => t && t.type === 'edit' && typeof t.text === 'string').map((t) => t.text);
  files.push({ name: 'UIState.plist', data: GW.stringifyPlist({ displayStrings: tabs }) });
  const used = new Set(); for (const g of glyphs) files.push({ name: 'glyphs/' + glyphFileName(String(g.glyphname), used), data: GW.stringifyPlist(g) });
  return files;
}

// Dateien (Map Pfad → File/Text) → .glyphs-Text, wenn es ein Glyphs-Paket ist, sonst null
export async function packageTextFromFiles(files) {
  const keys = [...files.keys()].map((k) => k.replace(/\\/g, '/'));
  let info = keys.find((k) => /\.glyphspackage\/fontinfo\.plist$/i.test(k)) || keys.find((k) => /(^|\/)fontinfo\.plist$/i.test(k) && keys.some((x) => x.startsWith(k.replace(/fontinfo\.plist$/i, '') + 'glyphs/') && /\.glyph$/i.test(x)));
  if (!info || keys.some((k) => /metainfo\.plist$/i.test(k) && k.replace(/metainfo\.plist$/i, '') === info.replace(/fontinfo\.plist$/i, ''))) return null;
  const base = info.replace(/fontinfo\.plist$/i, ''); const byKey = new Map([...files].map(([k, v]) => [k.replace(/\\/g, '/'), v]));
  const texts = new Map(); for (const k of keys) if (k.startsWith(base) && /\.(plist|glyph|fea|md)$/i.test(k)) { const v = byKey.get(k); texts.set(k.slice(base.length), typeof v === 'string' ? v : await v.text()); }
  const d = GW.assembleGlyphsPackage((p) => texts.get(p) ?? null, (dir) => [...texts.keys()].filter((k) => k.startsWith(dir + '/') && !k.slice(dir.length + 1).includes('/')).map((k) => k.slice(dir.length + 1)));
  return { text: GW.stringifyPlist(d), name: (base.replace(/\/$/, '').split('/').pop() || 'Untitled.glyphspackage') };
}

async function writeDir(dirHandle, files) {
  for (const f of files) {
    const parts = f.name.split('/'); let h = dirHandle;
    for (const p of parts.slice(0, -1)) h = await h.getDirectoryHandle(p, { create: true });
    const fh = await h.getFileHandle(parts[parts.length - 1], { create: true }); const w = await fh.createWritable(); await w.write(f.data); await w.close();
  }
  // Glyphen, die es nicht mehr gibt, aus dem Ordner glyphs/ entfernen
  try { const keep = new Set(files.filter((f) => f.name.startsWith('glyphs/')).map((f) => f.name.slice(7))); const gd = await dirHandle.getDirectoryHandle('glyphs'); const old = []; for await (const [n] of gd.entries()) if (/\.glyph$/i.test(n) && !keep.has(n)) old.push(n); for (const n of old) await gd.removeEntry(n); } catch (e) { /* */ }
}

export async function savePackage(as) {
  let text; try { text = glyphsText(); } catch (e) { console.error(e); toast('Could not save: ' + e.message, 'err'); return false; }
  const files = packageFiles(text); const stem = app.fileName.replace(/\.(glyphs|glyphspackage)$/i, '');
  let dir = as ? null : app.packageDir;
  if (!dir && 'showDirectoryPicker' in window) {
    try { const parent = await window.showDirectoryPicker({ id: 'ductus-package', mode: 'readwrite' }); dir = await parent.getDirectoryHandle(stem + '.glyphspackage', { create: true }); }
    catch (e) { if (e.name === 'AbortError') return false; dir = null; }
  }
  if (dir) { await writeDir(dir, files); app.packageDir = dir; app.fileHandle = null; }
  else download(stem + '.glyphspackage.zip', zipStore(files.map((f) => ({ name: stem + '.glyphspackage/' + f.name, data: enc.encode(f.data) }))));
  app.fileName = stem + '.glyphspackage'; app.savedRev = app.font.rev; changed('saved'); toast('Saved: ' + app.fileName + (dir ? '' : ' (as ZIP in Downloads)'), 'ok');
  return true;
}

async function saveAsDlg() {
  if (!app.font) return false;
  const isPkg = /\.glyphspackage$/i.test(app.fileName || '');
  const body = '<div class="pkgFmt"><p class="exLbl">File Format</p>' +
    '<label class="chk"><input type="radio" name="pkgFmt" value="glyphs"' + (isPkg ? '' : ' checked') + '> Glyphs File (.glyphs)</label>' +
    '<label class="chk"><input type="radio" name="pkgFmt" value="package"' + (isPkg ? ' checked' : '') + '> Glyphs Package (.glyphspackage)</label>' +
    '<label class="chk"><input type="radio" name="pkgFmt" value="ufo"> Unified Font Object (.ufo)</label>' + /* Handbuch: drei Formate (Source Formats) */
    '<p class="hint">A package is a folder with one file per glyph – practical for version control like Git.</p></div>';
  const r = await dialog('Save As', body, [{ label: 'Cancel' }, { label: 'Save', primary: true, value: 'ok' }]);
  if (r !== 'ok') return false;
  const fmt = (document.querySelector('[name="pkgFmt"]:checked') || { value: 'glyphs' }).value;
  if (fmt === 'package') return savePackage(true);
  if (fmt === 'ufo') { /* UFO: je Master ein .ufo (mehrere Master zusätzlich .designspace), in einen Ordner oder als .ufoz */
    const ED = await import('./exportdlg.js'); let dir = null;
    if ('showDirectoryPicker' in window) { try { dir = await window.showDirectoryPicker({ id: 'ductus-ufo', mode: 'readwrite' }); } catch (e) { if (e.name === 'AbortError') return false; dir = null; } }
    const r = await ED.runExport({ tab: 'ufo', ufoMasters: [...app.font.masters], ufoProd: false, ufoSmart: false }, [], dir); return !!r; }
  app.packageDir = null; if (isPkg) app.fileName = app.fileName.replace(/\.glyphspackage$/i, '.glyphs');
  return save(true, true);
}

export async function openPackageFiles(files, handle) {
  const r = await packageTextFromFiles(files); if (!r) return false;
  const f = loadFontFromText(r.text, r.name.replace(/\.glyphspackage$/i, '.glyphs')); setFont(f, r.name); app.packageDir = handle || null; try { const I = await import('./feaincludes.js'); await I.rememberIncludes(files); } catch (e) { /* */ }
  toast('Opened “' + r.name + '”: ' + f.glyphs.length + ' glyphs, ' + f.masters.length + ' master(s).', 'ok');
  return true;
}

export function initGlyphsPackage() {
  // Speichern: zurück ins Paket, wenn die Schrift eines ist
  app.saveHook = (as) => (as ? saveAsDlg() : /\.glyphspackage$/i.test(app.fileName || '') ? savePackage(false) : undefined);
  replaceCmd('saveAs', 'File', 'Save As…', 'Ctrl+Shift+S', () => saveAsDlg(), { syn: 'glyphspackage package folder format' });
  window.__ffPkg = { packageFiles, packageTextFromFiles, glyphFileName, savePackage, openPackageFiles };
}
