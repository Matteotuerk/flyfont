// Flyfont – Strang „Features, Glyphen, Export, Import, Grundlagen“: Befehle anmelden und Menüs ergänzen.
// Eigene Befehle kommen ans Ende eines Menüs; vorhandene Platzhalter („soon“) werden hier durch echte Befehle ersetzt.
import { cmd, commands, cmdById, app, saveSettings } from './app.js';
import { MENU_SPEC, openEdit } from './main.js';
import * as PR from './prefs.js';
import * as FL from './fontlist.js';
import { curTab } from './app.js';
import { exportDlg, showPreflight, preflight, runExport } from './exportdlg.js';
import { readTables } from '../engine/fontbuilder.js';
import * as GT from './glyphtools.js';
import * as IM from './importer.js';

// Befehl ersetzen (gleiche Stelle in der Befehlsliste, gleiches Menü), sonst neu anlegen
export function replaceCmd(id, menu, label, keys, run, opts = {}) {
  const old = cmdById.get(id); const i = old ? commands.indexOf(old) : -1;
  const c = cmd(id, menu ?? (old && old.menu), label ?? (old && old.label), keys ?? (old && old.keys) ?? '', run, opts);
  if (i >= 0) { commands.splice(commands.length - 1, 1); commands[i] = c; }
  return c;
}
// Menüpunkt ans Ende eines Menüs (oder Untermenüs) hängen, ohne Vorhandenes zu verschieben
export function addToMenu(menu, ids, sub) {
  const list = MENU_SPEC[menu]; if (!list) return;
  if (sub) { const s = list.find((x) => x && x.sub === sub); if (s && Array.isArray(s.items)) { for (const id of ids) if (!s.items.includes(id)) s.items.push(id); return; } }
  if (!list.some((x) => x && x.ownEnd)) list.push('-'), list.push({ ownEnd: true });
  const at = list.length; for (const id of ids) if (!list.includes(id)) list.splice(list.length, 0, id);
  return at;
}

const hooks = [];
export function onRegister(f) { hooks.push(f); }

export function registerExtras() {
  replaceCmd('export', 'File', 'Export…', 'Ctrl+E', () => exportDlg(), { syn: 'otf ttf woff generate destination autohint overlap' });
  replaceCmd('validate', 'Edit', 'Validate Font…', '', () => showPreflight(), { syn: 'check problems errors before export' });
  // Glyphen
  GT.applyCustomGlyphData();
  replaceCmd('addGlyphs', 'Glyph', 'Add Glyphs…', 'Ctrl+Shift+G', () => GT.addGlyphsDlg(), { syn: 'new create characters recipe range components' });
  replaceCmd('glyphInfoWin', 'Window', 'Glyph Info', '', () => GT.glyphInfoWin(), { syn: 'glyph data unicode name category search' });
  cmd('batchRename', 'Glyph', 'Batch Rename…', '', () => GT.batchRenameDlg(), { syn: 'suffix rename many glyphs list' });
  cmd('customGlyphData', 'Glyph', 'Custom GlyphData…', '', () => GT.customGlyphDataDlg(), { syn: 'glyphdata xml names unicode own' });
  addToMenu('Glyph', ['batchRename', 'customGlyphData']);
  // Import
  replaceCmd('open', 'File', 'Open…', 'Ctrl+O', () => IM.openAnyDialog(), { syn: 'open glyphs otf ttf woff ufo import font' });
  cmd('importFont', 'File', 'Font File (OTF, TTF, WOFF, UFOZ)…', '', () => IM.openAnyDialog(), { syn: 'import otf ttf woff opentype truetype' });
  cmd('importUFO', 'File', 'UFO or Designspace Folder…', '', () => IM.openUFOFolder(), { syn: 'import ufo designspace folder' });
  cmd('importOutlines', 'File', 'Outlines from SVG or PDF…', '', () => IM.importOutlinesDialog(), { syn: 'import illustrator svg pdf ai paths vector' });
  addToMenu('File', ['importFont', 'importUFO', 'importOutlines'], 'Import');
  { const old = cmdById.get('paste'); const oldRun = old.run; replaceCmd('paste', 'Edit', 'Paste', 'Ctrl+V', async () => { const svg = await IM.clipboardSVG(); if (svg) { try { IM.insertOutlines(IM.svgOutlines(svg), 'Paste'); return; } catch (e) { /* kein SVG, normal einfügen */ } } return oldRun(); }, { enabled: old.enabled }); }
  IM.initDrop();
  // Grundlagen
  replaceCmd('sampleText', 'Edit', 'Select Sample Text…', 'Ctrl+Alt+F', () => PR.sampleTextDlg(), { syn: 'text proof words sample strings' });
  cmd('nextSample', 'Edit', 'Next Sample Text', '', () => PR.stepSample(1), { syn: 'sample string next' });
  cmd('prevSample', 'Edit', 'Previous Sample Text', '', () => PR.stepSample(-1), { syn: 'sample string previous' });
  cmd('preferences', 'Edit', 'Preferences…', 'Ctrl+Comma', () => PR.openPrefs(), { syn: 'settings options shortcuts keys appearance sample strings' });
  addToMenu('Edit', ['nextSample', 'prevSample', 'preferences']);
  cmd('sortGlyphs', 'Glyph', 'Sort Glyphs…', '', () => FL.sortGlyphsDlg(), { syn: 'glyph order reorder sort alphabetical unicode' });
  cmd('addFilter', 'Glyph', 'Add Sidebar Filter…', '', () => FL.filterDlg(null), { syn: 'smart filter list sidebar custom' });
  cmd('toggleListView', 'View', 'Font View as List', '', () => { app.settings.fontListView = !app.settings.fontListView; saveSettings(); FL.showFontList(); }, { checked: () => !!app.settings.fontListView, syn: 'list table spacing sidebearings' });
  addToMenu('Glyph', ['sortGlyphs', 'addFilter']); addToMenu('View', ['toggleListView']);
  window.addEventListener('ff-sample', (e) => openEdit(e.detail.names, curTab().type !== 'edit'));
  setTimeout(() => { FL.initFontList(); PR.applyAppearance(); }, 0);
  for (const f of hooks) f();
  PR.applyShortcuts();
  if (typeof window !== 'undefined') window.__ffx = Object.assign(window.__ffx || {}, { preflight, runExport, readTables, GT, IM, PR, FL });
}
