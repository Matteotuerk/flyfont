// Ductus – Strang „Features, Glyphen, Export, Import, Grundlagen“: Befehle anmelden und Menüs ergänzen.
// Eigene Befehle kommen ans Ende eines Menüs; vorhandene Platzhalter („soon“) werden hier durch echte Befehle ersetzt.
import { cmd, commands, cmdById, app, saveSettings } from './app.js';
import { MENU_SPEC, openEdit } from './main.js';
import * as PR from './prefs.js';
import * as FL from './fontlist.js';
import { curTab, activeGlyphName, toast } from './app.js';
import { exportDlg, showPreflight, preflight, runExport } from './exportdlg.js';
import { readTables } from '../engine/fontbuilder.js';
import * as GT from './glyphtools.js';
import * as IM from './importer.js';
import * as EX from './editextras.js';
import { initSymbolTemplate } from './sfsymbol.js';
import { initUserScripts } from './userscripts.js';
import { initOverviewExtras } from './ovextras.js';
import { initFeaImport } from './feaimport.js';
import { initGlyphsPackage } from './glyphspackage.js';
import { initUFOSave } from './ufosave.js';
import { initFeaIncludes } from './feaincludes.js';
import { initFontProps } from './fontprops.js';
import { initExtraMetrics } from './extrametrics.js';
import { initMetricsIO } from './metricsio.js';
import * as FP from './feapreview.js';
import { newFromGlyphSets } from './newfont.js';
import { openKerningWindow, cleanUpKerning, compressKerning } from './kernwin.js';
import { toggleKerningFloat } from './kernfloat.js';
import { changed, onChange } from './app.js';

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
  { const c = cmdById.get('updateGlyphInfo'); if (c) c.run = () => { const t = curTab(); const names = t && t.type === 'font' ? [...app.fontSel] : [activeGlyphName()]; const r = GT.updateGlyphInfoFor(names.filter(Boolean));
    if (t && t.type === 'font') app.fontSel = new Set(r.names); toast(r.renamed || r.changed ? (r.renamed ? r.renamed + ' renamed' : '') + (r.renamed && r.changed ? ', ' : '') + (r.changed ? r.changed + ' updated' : '') + '.' : 'Glyph info is already up to date.', 'ok', 2200); }; }
  cmd('batchRename', 'Glyph', 'Batch Rename…', '', () => GT.batchRenameDlg(), { syn: 'suffix rename many glyphs list' });
  cmd('customGlyphData', 'Glyph', 'Custom GlyphData…', '', () => GT.customGlyphDataDlg(), { syn: 'glyphdata xml names unicode own' });
  addToMenu('Glyph', ['batchRename', 'customGlyphData']);
  // Import
  replaceCmd('open', 'File', 'Open…', 'Ctrl+O', () => IM.openAnyDialog(), { syn: 'open glyphs otf ttf woff ufo import font' });
  cmd('importFont', 'File', 'Font File (OTF, TTF, WOFF, UFOZ)…', '', () => IM.openAnyDialog(), { syn: 'import otf ttf woff opentype truetype' });
  cmd('importUFO', 'File', 'UFO or Glyphs Package Folder…', '', () => IM.openUFOFolder(), { syn: 'import ufo designspace folder glyphspackage package open' });
  cmd('importOutlines', 'File', 'Outlines from SVG, PDF or EPS…', '', () => IM.importOutlinesDialog(), { syn: 'import illustrator svg pdf ai eps paths vector' });
  addToMenu('File', ['importFont', 'importUFO', 'importOutlines'], 'Import');
  { const old = cmdById.get('paste'); const oldRun = old.run; replaceCmd('paste', 'Edit', 'Paste', 'Ctrl+V', async () => { if (app.tool === 'text' && curTab() && curTab().type === 'edit') return oldRun(); const svg = await IM.clipboardSVG(); if (svg) { try { IM.insertOutlines(IM.svgOutlines(svg), 'Paste'); return; } catch (e) { /* kein SVG, normal einfügen */ } } return oldRun(); }, { enabled: old.enabled }); }
  IM.initDrop();
  import('./importfont.js').then((m) => m.loadImports());
  import('./winapp.js').then((m) => m.initWinApp());
  import('./numfields.js').then((m) => m.initNumFields());
  import('./menuextras.js').then((m) => m.initMenuExtras());
  import('./sidebargroups.js').then((m) => m.initSidebarGroups());
  import('./versions.js').then((m) => m.initVersions());
  import('./share.js').then((m) => m.initShare());
  initSymbolTemplate(); addToMenu('File', ['exportSymbolTemplate']);
  initUserScripts();
  initOverviewExtras();
  initFeaImport();
  initGlyphsPackage(); initUFOSave(); initFeaIncludes();
  initFontProps();
  initExtraMetrics();
  initMetricsIO();
  // Grundlagen
  replaceCmd('sampleText', 'Edit', 'Select Sample Text…', 'Ctrl+Alt+F', () => PR.sampleTextDlg(), { syn: 'text proof words sample strings' });
  cmd('nextSample', 'Edit', 'Next Sample Text', '', () => PR.stepSample(1), { syn: 'sample string next' });
  cmd('prevSample', 'Edit', 'Previous Sample Text', '', () => PR.stepSample(-1), { syn: 'sample string previous' });
  cmd('preferences', 'Edit', 'Preferences…', 'Ctrl+Comma', () => PR.openPrefs(), { syn: 'settings options shortcuts keys appearance sample strings' });
  addToMenu('Edit', ['preferences']); /* Next/Previous Sample Text stehen schon unter Edit › Other */
  cmd('sortGlyphs', 'Glyph', 'Sort Glyphs…', '', () => FL.sortGlyphsDlg(), { syn: 'glyph order reorder sort alphabetical unicode' });
  cmd('addFilter', 'Glyph', 'Add Sidebar Filter…', '', () => FL.filterDlg(null), { syn: 'smart filter list sidebar custom' });
  cmd('toggleListView', 'View', 'Font View as List', '', () => { app.settings.fontListView = !app.settings.fontListView; saveSettings(); FL.showFontList(); }, { checked: () => !!app.settings.fontListView, syn: 'list table spacing sidebearings' });
  addToMenu('Glyph', ['sortGlyphs', 'addFilter']); addToMenu('View', ['toggleListView']);
  // Edit view extras: Placeholder, image (Sketching), annotations, guides, rulers, kerning display, measurement line
  const tog = (id, menu, label, keys, key, def, opts = {}) => replaceCmd(id, menu, label, keys, () => { app.settings[key] = def ? app.settings[key] === false : !app.settings[key]; saveSettings(); changed('view'); }, { checked: () => (def ? app.settings[key] !== false : !!app.settings[key]), ...opts });
  replaceCmd('placeholder', 'Edit', 'Add Placeholder', 'Ctrl+Alt+Shift+P', () => EX.addPlaceholder(), { syn: 'placeholder spacing step through glyphs' });
  replaceCmd('addImage', 'Glyph', 'Add Image…', '', async () => { const f = await EX.pickImage(); if (f) EX.addImageFile(f); }, { syn: 'image picture sketch scan background trace' });
  cmd('imageSettings', 'Glyph', 'Image Settings…', '', () => EX.imageSettings(), { syn: 'image lock opacity scale position remove sketch' });
  tog('showImage', 'View', 'Show Image', '', 'showImage', true, { syn: 'image sketch picture' });
  tog('showMeasure', 'View', 'Show Measurement Line', 'Ctrl+Alt+L', 'showMeasure', false, { syn: 'measure line distances sidebearing' });
  tog('showAnnotations', 'View', 'Show Annotations', '', 'showAnnotations', true, { syn: 'notes annotation' });
  tog('showGroups', 'View', 'Show Group Members', '', 'showGroups', false, { syn: 'kerning groups members' });
  cmd('showKerning', 'View', 'Show Kerning', '', () => { app.settings.showKerning = app.settings.showKerning === false; saveSettings(); changed('view'); }, { checked: () => app.settings.showKerning !== false, syn: 'kerning marks colors pairs' });
  cmd('showRulers', 'View', 'Show Rulers', '', () => { app.settings.showRulers = !app.settings.showRulers; saveSettings(); changed('view'); }, { checked: () => !!app.settings.showRulers, syn: 'ruler guides drag' });
  cmd('guideGlobal', 'Path', 'Make Guide Global / Local', '', () => EX.toggleGlobal(), { syn: 'guide global master local' });
  replaceCmd('kerning', 'Window', 'Kerning', 'Ctrl+Alt+K', () => toggleKerningFloat(), { syn: 'pairs spacing exceptions clean up compress floating' });
  replaceCmd('kerningTable', '', 'Kerning Table…', '', () => openKerningWindow(), { syn: 'kerning pairs table filter exceptions' });
  replaceCmd('newFromSets', 'File', 'New from Glyph Sets…', null, () => newFromGlyphSets(), { syn: 'new font scripts languages latin greek cyrillic regions' });
  addToMenu('Glyph', ['imageSettings']); addToMenu('View', ['showKerning', 'showRulers']); addToMenu('Path', ['guideGlobal']);
  setTimeout(() => { EX.initEditExtras(); FP.initFeatureButton(); onChange(() => FP.updateFeatureButton()); }, 0);
  window.addEventListener('ff-sample', (e) => openEdit(e.detail.names, curTab().type !== 'edit'));
  setTimeout(() => { FL.initFontList(); PR.applyAppearance(); }, 0);
  for (const f of hooks) f();
  PR.applyShortcuts();
  if (typeof window !== 'undefined') window.__ffx = Object.assign(window.__ffx || {}, { preflight, runExport, readTables, GT, IM, PR, FL, EX, FP, cleanUpKerning, compressKerning });
}
