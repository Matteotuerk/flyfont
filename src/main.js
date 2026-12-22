// Ductus – Oberfläche: Menüs, Werkzeuge, Reiter, Tastenkürzel, Info-Feld, Seitenleiste, Dialoge
import { cpOf } from './scripts.js';
import { masterIconHTML } from './mastericon.js';
import { drawColorGlyph } from './colorfont.js';
import { undoDepth, undoFor, redoFor, canUndoFor, canRedoFor } from './app.js';
const perGlyph = () => (isEdit() && activeGlyphName()) || null; /* A199: Undo je Glyphe in der Edit-Ansicht */
import { app, changed, onChange, curTab, activeGlyphName, activeLayer, editLayer, layerStruct, hooks, editFont, undo, undoGroup, redo, canUndo, canRedo, commands, cmd, cmdById, runCmd, toast, saveSettings, isDirty } from './app.js';
import { Font, clone, pathsBounds, kernValue, vertKernValue, vertKernEntry, isExported, setExported } from './model.js';
import { buildComposite } from './composite.js';
import { peMove } from '../engine/pointedit.js';
import { drawLayeredMasters, colorAxisFont } from './coloraxis.js';
import { focus as pathFocus, masterColor, screenOf, initEditView, draw as drawEdit, fitView, zoomBy, textKey, insertText, openFindInsert, textSelectAll, textRange, setSpace, spaceState, penFinish, penBusy, moveSelection, selectionInfo, applyMetricValue, setMetric, shiftAll, fmt, layout, syncActiveFromCaret, ensureVisible, compPaths, isVisible as editVisible, ctxPoint } from './editview.js';
import { COLORS, vertOf, setVert } from './fontview.js';
import { initFontView, refresh as refreshFont, draw as drawFont, fontKey, openSelected, selectAll as fontSelectAll, visibleNames, reveal as revealGlyph } from './fontview.js';
import { glyphsText, openDialog, openText, save, exportFonts, download, initDropAndInput, startAutosave, getAutosave, restoreAutosave, setFont, openRecent } from './io.js';
import { deleteNode, same, sub, add, mul, len, signedArea, tracePath } from './geom.js';
import { evalMetric, shownKey, keyFor, staleSides } from './metrics.js';
import * as GW from '../engine/fontbuilder.js';
import { openFontInfo } from './fontinfo.js';
import { subtractContours, intersectContours } from '../engine/overlap.js';
import { toolReset } from './tools.js';
import { proofNames, proofLayout, PREVIEW_MODES } from './proofs.js';
import { toggleTextPreview, registerTextPreviewCmds } from './textpreview.js';
import { openKerning, adjustKern, setKern, delKern, findEntry } from './kerning.js';
import { gridStep, nameAt, PH } from './textline.js';
import { fitCurve, balanceHandles } from '../engine/curvetools.js';
import { measureDimensions } from '../engine/stems.js';
import { initOverviewImages } from './ovimages.js';
import { initPrevInfo } from './ibprev.js';
import { initGroupsPlist } from './groupsplist.js';
import { initAutoAlign, alignLayer, isOffsetKey } from './autoalign.js';
import { initGlobalGuide, ggSelected } from './globalguide.js';
import { initDecompose } from './decomp.js';
import { initDocs, closeCurrentDoc, nextUntitled, markBlank } from './docs.js';
import { initCharPicker } from './charpicker.js';
import { isCJKGlyph, refPoint as tRefPoint, layerCenter, initTransformOrigin, imageSelected, extrasBounds, transformExtras } from './torigin.js';
import { strokeContour, offsetContour } from '../engine/stroke.js';
import { removeOverlap as engRemoveOverlap } from '../engine/overlap.js';
import { DIM_KEYS } from './glyphsio.js';
import { registerFilters } from './filters.js';
import { registerExtras } from './extras.js';
import { layersPaletteHTML, initLayers, registerLayerCommands, showAllMasters } from './layers.js';
import { initParts, partsPaletteHTML, registerPartCommands, partInfoHTML, remapPartsReversed } from './parts.js';
import { initSmart, smartPaletteHTML, registerSmartCommands } from './smart.js';
import { initAnchors } from './anchors.js';
import { initBgOps } from './bgops.js';
import { initPathErrors } from './patherrors.js';
import { initTransformMetrics } from './transformmetrics.js';
import { renameAnchorInline, initAnchorEdit, initAnchorContext } from './anchoredit.js';
import { initMasterBar } from './masterbar.js';
import { initPreviewPanel } from './pvpanel.js';
import { initSelectionInfo } from './selinfo.js';
import { openComponentInLine } from './compnav.js';
import { fontPaletteHTML, transformFonts, initFontPal, takeMenuAlt } from './fontpal.js';
import { initPathPlus, transformComponent, decomposeRefs } from './pathplus.js';
import { initG2 } from './g2.js';
import { compAnchors, placeOn, isAutoAligned } from './compview.js';
import { initHintTool, HINT_TOOL, HINT_ICON } from './hinttool.js';
import { initHOI, HOI_TOOL, HOI_ICON } from './hoi.js';
import { initScaler } from './scaler.js';
import { initAngled } from './angledhandles.js';
import { initTTTool, TT_TOOL, TT_ICON } from './ttinstrtool.js';
import { pairStems } from './ttinstruct.js';
import { initAutoSpacer } from './autospacer.js';
import { initWordOMat } from './wordomat.js';
import { initSmartHandles } from './smarthandles.js';
import { initCompareFonts } from './comparefonts.js';
import { initAxisMap } from './axismap.js';
import { initGenerateInstances } from './geninstances.js';
import { initShapesPalette } from './shapespal.js';
import { initCompAttr, compInfoExtra, compInfoChange } from './compattr.js';
import { updateCompatPanel, registerCompatCommands } from './compat.js';
import { vfLoc, glyphAt, renderVfBar, renderVfPop, allInstancesItems } from './vfpreview.js';
import { previewOpts, renderPreviewOpts, previewMirror } from './previewopts.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isEdit = () => curTab().type === 'edit';
const isFont = () => curTab().type === 'font';
const hasGlyph = () => !!activeGlyphName() && !!app.font.glyph(activeGlyphName());

// =============== Werkzeuge ===============
const ICON = {
  infoPanel: '<svg viewBox="0 0 20 20" width="16" height="16"><rect x="3" y="3.5" width="14" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="5.5" y="11" width="9" height="3.2" rx="1" fill="currentColor"/></svg>',
  pencil: '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M4 16 L5 12 L13.5 3.5 L16.5 6.5 L8 15 Z M12 5 L15 8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  shape: '<svg viewBox="0 0 20 20" width="17" height="17"><rect x="3" y="3" width="9" height="9" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="12.5" cy="12.5" r="4.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  pivot: '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M16 9.5 A6 6 0 1 0 10.5 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M13.2 13.4 L10.5 16 L13.4 18.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="10" r="2.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M10 6.3V7.6M10 12.4V13.7M6.3 10H7.6M12.4 10H13.7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  rotate: '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M15.5 10 A5.5 5.5 0 1 1 10 4.5 H13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M11.5 2 L14 4.5 L11.5 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  scale: '<svg viewBox="0 0 20 20" width="17" height="17"><rect x="3" y="9" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M9 3 H17 V11 M11 9 L17 3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  erase: '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M7.5 16.5 L3.5 12.5 L11.5 4.5 L16.5 9.5 L9.5 16.5 Z M7.5 8.5 L12.5 13.5 M7.5 16.5 H16.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
  lasso: '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M6 14.5 C2 12 3 4.5 10 4 C16.5 3.6 18 9.5 13 12 C10.5 13.2 8 13 6.5 12.6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M6.5 12.6 C5 14 6 16.5 7.5 17" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
  oval: '<svg viewBox="0 0 20 20" width="17" height="17"><ellipse cx="8.5" cy="8.5" rx="5" ry="5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M13 17 L17 13 L17 17 Z" fill="currentColor"/></svg>',
  pixel: '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M4 4h4v4H4zM8 8h4v4H8zM12 4h4v4h-4zM4 12h4v4H4z" fill="currentColor" opacity=".85"/></svg>',
  knife: '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M3 17 L13 4 C16 3 17 6 15 8 L6.5 15.5 Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  annotate: '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M3.5 4.5 H16.5 V13 H9 L5.5 16.5 V13 H3.5 Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  measure: '<svg viewBox="0 0 20 20" width="17" height="17"><rect x="2.5" y="7" width="15" height="6" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6 7 V10 M9 7 V9 M12 7 V10 M15 7 V9" stroke="currentColor" stroke-width="1.3"/></svg>',
  select: '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M5 2.5 L5 16 L8.6 12.6 L11 17.5 L13 16.6 L10.7 11.8 L15.5 11.6 Z" fill="currentColor"/></svg>',
  draw: '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M10 2 L14.5 9.5 L12 17 H8 L5.5 9.5 Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="10" cy="10.3" r="1.4" fill="currentColor"/><path d="M10 2 V8.8" stroke="currentColor" stroke-width="1.2"/></svg>',
  text: '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M4 4.5 H16 M10 4.5 V16.5 M7.5 16.5 H12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>',
  hand: '<svg viewBox="0 0 20 20" width="17" height="17"><path d="M6.5 10 V5.2 a1.2 1.2 0 0 1 2.4 0 V9 V3.8 a1.2 1.2 0 0 1 2.4 0 V9 V4.6 a1.2 1.2 0 0 1 2.4 0 V9.6 V7 a1.2 1.2 0 0 1 2.4 0 V12 c0 3.2-2.2 5.5-5.3 5.5 c-2.2 0-3.4-1-4.6-2.8 L3.6 11.2 a1.3 1.3 0 0 1 2.1-1.4 Z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
  zoom: '<svg viewBox="0 0 20 20" width="17" height="17"><circle cx="8.5" cy="8.5" r="5.3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12.5 12.5 L17 17 M6 8.5 H11 M8.5 6 V11" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  gridView: '<svg viewBox="0 0 20 20" width="16" height="16"><path d="M4 4h5v5H4zM11 4h5v5h-5zM4 11h5v5H4zM11 11h5v5h-5z" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
  listView: '<svg viewBox="0 0 20 20" width="16" height="16"><path d="M4 5.5h12M4 10h12M4 14.5h12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  info: '<svg viewBox="0 0 20 20" width="16" height="16"><circle cx="10" cy="10" r="7.3" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 9 V14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="10" cy="6.3" r="1.1" fill="currentColor"/></svg>',
  side: '<svg viewBox="0 0 20 20" width="16" height="16"><rect x="3" y="4" width="14" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M12.5 4 V16" stroke="currentColor" stroke-width="1.5"/></svg>',
  preview: '<svg viewBox="0 0 20 20" width="16" height="16"><rect x="3" y="4" width="14" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3 11.5 H17" stroke="currentColor" stroke-width="1.5"/></svg>',
};
/* Glyphs 4 hat das Erase-Werkzeug entfernt (Georg Seifert im Glyphs-Forum, 2026): der Knopf ist nur noch das Messer (E). Code bleibt in erasetool.js – true holt es zurück. */
export const ERASE_ON = false;
const TOOLS = [
  { id: 'select', label: () => (app.settings.lasso ? 'Lasso Select' : 'Select'), key: 'V' }, { id: 'draw', label: 'Draw (Pen)', key: 'P' }, { id: 'pencil', label: () => (app.settings.pencilKind === 'pixel' ? 'Pixel (click sets or removes a pixel · drag paints)' : 'Pencil (freehand, smoothed)'), key: 'B', run: () => { app.settings.pencilKind = 'pencil'; saveSettings(); setTool('pencil'); } /* K116: B = Bleistift, auch nach X (Pixel) */ },
  { id: 'shape', label: () => (app.settings.shapeKind === 'oval' ? 'Oval' : 'Rectangle') + ' (right-click: other shape · Shift = square · Alt = from center)', key: 'F' },
  { id: 'rotate', label: 'Rotate (click sets the origin · drag rotates · Shift = 90° steps)', key: 'R' }, { id: 'pivot', label: 'Rotate around Point (click sets the pivot · Alt snaps it to corners and edge midpoints · double-click: back to center · drag rotates, Shift = 15° steps)', key: 'Shift+R' }, { id: 'scale', label: 'Scale (click sets the origin · drag scales · Shift = proportional)', key: 'S' }, { id: 'erase', label: () => (app.settings.cutKind === 'knife' || !ERASE_ON ? 'Knife (drag a line across a path)' : 'Erase (click a node to delete it · drag across nodes to delete them)') + (ERASE_ON ? ' · Shift+E: ' + (app.settings.cutKind === 'knife' ? 'Erase' : 'Knife') : ''), key: 'E', /* HS3-040: ohne Erase (Glyphs 4) kein Hinweis darauf */ run: () => setTool(app.settings.cutKind === 'knife' ? 'knife' : 'erase') },
  { id: 'annotate', label: 'Annotation (Text, Arrow, Circle, Plus, Minus)', key: 'A' }, { id: 'hand', label: 'Hand (or hold Space)', key: 'H' }, { id: 'zoom', label: 'Zoom (Alt = zoom out)', key: 'Z' },
  { id: 'measure', label: 'Measurement (Shift = horizontal or vertical)', key: 'L' }, { id: 'text', label: 'Text', key: 'T' },
];
TOOLS.push(HINT_TOOL); ICON.hint = HINT_ICON; TOOLS.push(TT_TOOL); ICON.ttinstr = TT_ICON; TOOLS.push(HOI_TOOL); ICON.hoi = HOI_ICON; { /* L017: Reihenfolge wie die Glyphs-4-Werkzeugleiste: Auswahl, Zeichnen, Messer/Radierer, Bleistift, Formen, Drehen, Skalieren, Text, Annotation, Hand, Zoom, Messen, TT; eigene (Drehpunkt hinter Drehen, Hint) am Ende */ const ORD = ['select', 'draw', 'erase', 'pencil', 'shape', 'rotate', 'pivot', 'scale', 'text', 'annotate', 'hand', 'zoom', 'measure', 'ttinstr', 'hoi', 'hint']; TOOLS.sort((a, b) => (ORD.indexOf(a.id) + 1 || 99) - (ORD.indexOf(b.id) + 1 || 99)); } // eigenes Werkzeug am Ende (hinttool.js)
function renderTools() {
  /* Werkzeuggruppen (Handbuch): ein Knopf, Symbol und Tipp zeigen die aktive Variante; Eck-Dreieck = Menü (halten oder Rechtsklick) */
  if (app.tool === 'hoi' || app.tool === 'ttinstr') app.settings.iKind = app.tool; if (app.tool === 'knife' || app.tool === 'erase') app.settings.cutKind = app.tool; if (!ERASE_ON) { app.settings.cutKind = 'knife'; if (app.tool === 'erase') app.tool = 'knife'; } /* Gruppen merken die zuletzt benutzte Variante */
  const vIcon = (t) => (t.id === 'ttinstr' && (app.tool === 'hoi' || (app.tool !== 'ttinstr' && app.settings.iKind !== 'ttinstr' && app.font && app.font.masters.length >= 2)) && ICON.hoi ? ICON.hoi : t.id === 'select' && app.settings.lasso ? ICON.lasso : t.id === 'shape' && app.settings.shapeKind === 'oval' ? ICON.oval : t.id === 'pencil' && app.settings.pencilKind === 'pixel' ? ICON.pixel : t.id === 'erase' && app.settings.cutKind === 'knife' ? ICON.knife : ICON[t.id]);
  const isOn = (t) => app.tool === t.id || (t.id === 'erase' && app.tool === 'knife') || (t.id === 'ttinstr' && app.tool === 'hoi');
  const hasHoi = TOOLS.some((x) => x.id === 'hoi');
  $('#tools').innerHTML = TOOLS.filter((t) => t.id !== 'hoi').map((t) => '<button class="tool' + (isOn(t) ? ' on' : '') + (t.id === 'shape' || t.id === 'pencil' || t.id === 'select' || (t.id === 'erase' && ERASE_ON) || (t.id === 'ttinstr' && hasHoi) ? ' hasMenu' : '') + '" data-tool="' + t.id + '" data-tip="' + (typeof t.label === 'function' ? t.label() : t.label) + (t.id === 'shape' ? ' · right-click or hold: Rectangle / Oval' : t.id === 'pencil' ? ' · right-click or hold: Pencil / Pixel' : t.id === 'select' ? ' · right-click or hold: Select / Lasso Select' : t.id === 'erase' && ERASE_ON ? ' · right-click or hold: Erase / Knife' : t.id === 'ttinstr' && hasHoi ? ' · right-click or hold: TrueType Instructor / Higher-Order Interpolation · Shift+I switches' : '') + '" data-key="' + t.key + '"' + (isFont() && t.id !== 'text' ? ' disabled' : '') + (isFont() && t.id === 'text' ? ' title="Type text: opens a new tab"' : '') + '>' + vIcon(t) + '</button>').join('');
  $('#tools').hidden = isFont(); // Übersicht: keine Werkzeugleiste (juju), erst in der Edit-Ansicht
}
/* Werkzeug-Erweiterungen (SelectTool, src/plugkinds.js): am Ende der Werkzeugleiste */
export function addPluginTool(t, icon) { const i = TOOLS.findIndex((x) => x.id === t.id); if (i >= 0) TOOLS[i] = t; else TOOLS.push(t); if (icon) ICON[t.id] = icon; renderTools(); }
export function removePluginTools(pred) { for (let i = TOOLS.length - 1; i >= 0; i--) if (pred(TOOLS[i].id)) TOOLS.splice(i, 1); if (pred(app.tool)) app.tool = 'select'; renderTools(); }
export function setTool(id) {
  toolReset();
  // In der Übersicht: Text-Werkzeug öffnet einen Reiter mit den gewählten Glyphen und die Schreibmarke steht am Ende
  if (isFont() && id === 'text') { openEdit([...app.fontSel], true); const t2 = curTab(); app.tool = 'text'; t2.cursor = t2.text.length; renderTools(); updateHint(); changed('tool'); return; }
  if (app.tool === 'draw' && id !== 'draw') penFinish();
  app.tool = id; const t = curTab();
  if (id === 'text' && t.type === 'edit' && t.cursor == null) { t.cursor = Math.min(t.text.length, t.active + 1); }
  renderTools(); updateHint(); changed('tool');
}
function updateHint() {
  const h = { select: 'Click selects · Drag moves · Alt+click on a curve adds a point · Double-click a point: corner ↔ smooth', draw: 'Click = corner · Drag = curve · Click the start point to close · Esc finishes', text: 'Type to write · /name for glyphs · Esc back to Select', hand: 'Drag to move the view', zoom: 'Click zooms in · Alt+click zooms out',
    pivot: 'Click sets the pivot · Alt+click snaps to a corner, edge midpoint or the center · double-click: pivot back to the center · drag rotates (Shift = 15° steps)',
    pencil: 'Draw freehand – the stroke becomes a smooth curve with few points · end near the start to close', shape: 'Drag a rectangle or oval · Shift = square/circle · Alt = from center · right-click the tool for the other shape', rotate: 'Drag around the selection (or the whole glyph) · Shift = 15° steps', scale: 'Drag away from / toward the center · Shift = proportional', knife: 'Drag a line across a path to cut it', annotate: 'Notes and correction marks · pick a type in the palette below · Shift-click selects several · arrows move (Shift 10, Ctrl 100)', measure: 'Drag to measure · shows distances between outlines · Shift = horizontal or vertical' }[app.tool];
  $('#editHint').textContent = isEdit() ? h : '';
}

// =============== Reiter ===============
function renderTabs() {
  const html = app.tabs.map((t, i) => {
    if (t.type === 'font') return '<button class="tab font' + (i === app.tab ? ' on' : '') + '" data-tab="' + i + '" title="Font View: all glyphs of ' + esc(app.font.project.familyName || 'the font') + ' (Ctrl+Alt+1)"><span class="tx">Font</span></button>'; /* Handbuch: erster Reiter „Font“, immer links */
    const all = t.text.filter((n) => n !== '\n'); const label = all.slice(0, 40).map((n) => { const g = app.font.glyph(n); return g && g.unicode != null && g.unicode > 32 ? String.fromCodePoint(g.unicode) : '/' + n; }).join('') + (all.length > 40 ? '…' : '') || 'Empty';
    return '<button class="tab' + (i === app.tab ? ' on' : '') + '" data-tab="' + i + '" title="Ctrl+Shift+W closes"><span class="tx">' + esc(label) + '</span><span class="x" data-close="' + i + '" title="Close tab (Ctrl+Shift+W)">×</span></button>';
  }).join('') + '<button class="tab add" data-newtab title="New tab (Ctrl+T)">+</button>';
  $('#tabs').innerHTML = html;
}
function showTab(i) {
  app.tab = Math.max(0, Math.min(app.tabs.length - 1, i)); const t = curTab();
  $('#fontView').hidden = t.type !== 'font'; $('#editView').hidden = t.type !== 'edit';
  if (t.type === 'font' && app.tool !== 'select') app.tool = 'select';
  app.sel.clear(); renderTabs(); renderTools(); updateHint(); renderViewBtns();
  if (t.type === 'font') { refreshFont(); } else { if (!t.view) requestAnimationFrame(() => { fitView(t); drawEdit(); }); }
  changed('tab');
}
export function openEdit(names, newTab) {
  if (typeof names === 'string') names = [names];
  let t = app.tabs.find((x, i) => i === app.tab && x.type === 'edit');
  if (!t || newTab) { const last = [...app.tabs].reverse().find((x) => x.type === 'edit'); t = !newTab && last ? last : null; }
  if (!t) { t = { type: 'edit', text: [], active: 0, cursor: null, view: null }; app.tabs.push(t); }
  t.text = names.slice(); t.active = 0; t.cursor = names.length; t.view = null;
  if (app.tool === 'text') app.tool = 'select';
  showTab(app.tabs.indexOf(t));
}
window.addEventListener('ff-open', (e) => openEdit(e.detail.names, e.detail.newTab));

// =============== Ansicht-Knöpfe ===============
function renderViewBtns() {
  const b = (id, cmdId, on, label, icon) => '<button class="vbtn' + (on ? ' on' : '') + '" data-cmd="' + cmdId + '" data-tip="' + label + '" data-key="' + keyOf(cmdId) + '">' + icon + '</button>';
  /* wie Glyphs: ⓘ oben links öffnet die Schriftinfo; Info-Feld bzw. Glyph-Info hat einen eigenen Schalter */
  const fi = '<button class="vbtn" data-cmd="fontInfo" data-tip="Font Info – font name, masters, exports" data-key="' + keyOf('fontInfo') + '">' + ICON.info + '</button>';
  /* Handbuch/Glyphs-Reihenfolge: ⓘ, Raster, Liste (in der Edit-Ansicht ausgegraut); eigene Schalter danach */
  const lv = app.settings.fontListView === true, gl = (dis) => '<button class="vbtn' + (!lv && !dis ? ' on' : '') + '" data-cmd="gridView" data-tip="Grid view"' + (dis ? ' disabled' : '') + '>' + ICON.gridView + '</button><button class="vbtn' + (lv && !dis ? ' on' : '') + '" data-cmd="listView" data-tip="List view"' + (dis ? ' disabled' : '') + '>' + ICON.listView + '</button>';
  $('#viewBtns').innerHTML = isFont() ? fi + gl(false) + b('g', 'toggleInfo', app.settings.fontInfoPanel !== false, 'Show glyph info (bottom left)', ICON.infoPanel) : isEdit() ? fi + gl(true) + b('g', 'toggleInfo', app.settings.infoBox, 'Show info box', ICON.infoPanel) : fi;
  /* Glyphs 4: Palettenknopf oben rechts, Vorschau-Auge unten links */ $('#sideBtnBox').innerHTML = isEdit() || isFont() ? b('s', 'toggleSidebar', app.settings.sidebar, 'Palette (sidebar)', ICON.side) : ''; $('#pvEye').classList.toggle('on', !!app.settings.preview);
  { const fi = document.getElementById('fontInfo'); if (fi) fi.hidden = app.settings.fontInfoPanel === false; }
  $('#sidebar').hidden = !app.settings.sidebar; $('#sideGrip').classList.toggle('off', !app.settings.sidebar || !isEdit()); if (app.settings.sideW) $('#sidebar').style.width = app.settings.sideW + 'px'; if (app.settings.previewH) $('#previewStrip').style.height = app.settings.previewH + 'px'; $('#infoBox').hidden = !app.settings.infoBox || !isEdit(); $('#previewStrip').hidden = !app.settings.preview;
}
const keyOf = (id) => { const c = cmdById.get(id); return c ? c.keys.split(',')[0] : ''; };

// =============== Menu bar ===============
const MENUS = ['File', 'Edit', 'Glyph', 'Path', 'Filter', 'View', 'Script', 'Window', 'Help'];
function renderMenus() { $('#menus').innerHTML = MENUS.map((m) => '<button class="menuBtn" data-menu="' + m + '">' + m + '</button>').join(''); }
let openMenu = null;
function miHTML(c) {
  const dis = c.enabled && !c.enabled(); const lbl = typeof c.label === 'function' ? c.label() : c.label;
  return '<button class="mi' + (c.todo ? ' todo' : '') + '" data-run="' + c.id + '"' + (dis ? ' disabled' : '') + (c.todo ? ' title="' + SOON + '"' : c.tip ? ' title="' + esc(c.tip) + '"' : '') + '><span class="ck">' + (c.checked && c.checked() ? '✓' : '') + '</span><span class="lb">' + esc(lbl) + '</span><span class="k">' + esc(prettyKeys(c.keys.split(',')[0])) + '</span></button>';
}
/* Handbuch: bei gedrückter Alt-Taste (⌥) zeigen offene Menüs Alternativ-Einträge an derselben Stelle */
export const ALT_SWAP = { paste: 'pasteSpecial', closeTab: 'reopenTab', addExtremes: 'forceExtremes', assignBg: 'bgClear', correctDirection: 'correctDirectionAll', export: 'exportAll', runLastScript: 'reloadScripts', addGuide: 'addGlobalGuide', bgCopy: 'bgAdd', /* Handbuch: Glyph-/Path-Einträge mit * – mit ⌥ für alle Master (Bedien-Abgleich K251/K041) */ updateMetrics: 'updateMetricsMasters', addComponent: 'addComponentAll', createComposite: 'createCompositeAll', decompose: 'decomposeAll', tidy: 'tidyAll', removeOverlap: 'removeOverlapAll' };
const ALT_OF = new Set(Object.values(ALT_SWAP));
function menuHTML(items) {
  let html = ''; let pendingSep = false; const here = new Set(items.filter((x) => typeof x === 'string'));
  for (const it of items) {
    if (it === '-') { pendingSep = !!html; continue; }
    let h = '';
    if (typeof it === 'string' && ALT_OF.has(it) && [...here].some((x) => ALT_SWAP[x] === it)) continue; /* steht als Alt-Variante beim Haupteintrag */
    if (typeof it === 'string' && ALT_SWAP[it] && cmdById.get(ALT_SWAP[it])) { const c = cmdById.get(it); if (!c) continue; h = miHTML(c).replace('class="mi', 'class="mi altOff') + miHTML(cmdById.get(ALT_SWAP[it])).replace('class="mi', 'class="mi altOn'); }
    else if (typeof it === 'string') { const c = cmdById.get(it); if (!c) continue; if (c.hideDisabled && c.enabled && !c.enabled()) continue; h = miHTML(c); }
    else if (it.sub) { const list = typeof it.items === 'function' ? it.items() : it.items; h = '<div class="mi sub"><span class="ck"></span><span class="lb">' + esc(it.sub) + '</span><span class="k">›</span><div class="subPop">' + menuHTML(list) + '</div></div>'; }
    else if (it.label) { h = '<button class="mi" data-fn="' + (fnItems.push(it.run) - 1) + '"' + (it.disabled ? ' disabled' : '') + '><span class="ck">' + (it.checked === true ? '✓' : it.checked || '') + '</span><span class="lb">' + esc(it.label) + '</span><span class="k"></span></button>'; }
    if (pendingSep) { html += '<div class="msep"></div>'; pendingSep = false; } html += h;
  }
  return html;
}
let fnItems = []; let altDown = false;
if (typeof window !== 'undefined') { const upd = (e) => { altDown = e.altKey; for (const id of ['menuPop', 'ctxMenu']) { const pop = document.getElementById(id); if (pop) pop.classList.toggle('alt', altDown); } }; window.addEventListener('keydown', (e) => { if (e.key === 'Alt') { upd(e); if (openMenu) e.preventDefault(); } }, true); window.addEventListener('keyup', (e) => { if (e.key === 'Alt') upd(e); }, true); window.addEventListener('blur', () => { altDown = false; }); }
function showMenu(name, btn) {
  const pop = $('#menuPop'); fnItems = [];
  pop.innerHTML = menuHTML(MENU_SPEC[name] || []); pop.classList.toggle('alt', !!altDown); pop.hidden = false; const r = btn.getBoundingClientRect(); pop.style.left = r.left + 'px'; pop.style.top = (r.bottom + 2) + 'px'; fitPop(pop);
  document.querySelectorAll('.menuBtn').forEach((b) => b.classList.toggle('open', b === btn)); openMenu = name;
}
export function popMenu(b, items) { const pop = $('#ctxMenu'); fnItems = []; pop.innerHTML = menuHTML(items); pop.hidden = false; const r = b.getBoundingClientRect(); pop.style.left = Math.min(r.left, innerWidth - 220) + 'px'; pop.style.top = (r.bottom + 4) + 'px'; fitPop(pop); }
/* HS3-245: lange Menüs rollen statt aus dem Fenster zu ragen; Untermenüs werden dann am Eintrag festgemacht (fixed), damit das Rollen sie nicht abschneidet */
function fitPop(pop) { const top = pop.getBoundingClientRect().top; pop.style.maxHeight = Math.max(160, innerHeight - top - 8) + 'px'; pop.style.overflowY = pop.scrollHeight > pop.clientHeight + 1 ? 'auto' : ''; }
if (typeof document !== 'undefined') document.addEventListener('mouseover', (e) => { const it = e.target.closest && e.target.closest('#menuPop .mi.sub, #ctxMenu .mi.sub'); if (!it) return; const sp = it.querySelector(':scope > .subPop'); if (!sp) return;
  requestAnimationFrame(() => { const r = it.getBoundingClientRect(); sp.style.position = 'fixed'; sp.style.left = Math.min(r.right - 4, innerWidth - sp.offsetWidth - 4) + 'px'; sp.style.maxHeight = (innerHeight - 16) + 'px'; sp.style.overflowY = 'auto'; sp.style.top = Math.max(8, Math.min(r.top - 5, innerHeight - sp.offsetHeight - 8)) + 'px'; }); });
function closePops() { $('#menuPop').hidden = true; $('#ctxMenu').hidden = true; openMenu = null; document.querySelectorAll('.menuBtn').forEach((b) => b.classList.remove('open')); }
const prettyKeys = (k) => (k || '').replace(/Delete/g, 'Del').replace(/Backspace/g, '⌫').replace(/PageDown/g, 'PgDn').replace(/PageUp/g, 'PgUp').replace(/ArrowLeft/g, '←').replace(/ArrowRight/g, '→').replace(/Escape/g, 'Esc').replace(/Enter/g, 'Enter').replace(/Plus/g, '+').replace(/Minus/g, '−').replace(/Comma/g, ',');

// =============== Kontextmenü (Rechtsklick überall) ===============
window.addEventListener('ff-context', (e) => {
  const d = e.detail; let ids;
  if (d.items) ids = d.items;
  else if (d.where === 'font') ids = d.glyph ? ['openGlyph', 'openGlyphNewTab', '-', 'renameGlyph', 'duplicateGlyph', 'toggleExport', 'deleteGlyphs', '-', 'updateGlyphInfo', 'createComposite', '-', 'copyNames', 'addGlyphs'] : ['addGlyphs', 'selectAll'];
  else if (app.sel.size && [...app.sel].every((k) => k[0] === 'g')) ids = ['delete', '-', 'addGuide'];
  else if (app.sel.size) ids = ['cut', 'copy', 'paste', 'duplicate', 'delete', '-', 'toggleSmooth', 'setStart', 'reverse', '-', 'connectNodes', 'closePaths', 'reconnectNodes', 'openCorner', 'sharpenCorner', '-', 'flipH', 'flipV', '-', 'addComponent', 'addAnchor', 'addHHint', 'addVHint', 'addGuide', 'compFromSel'];
  if (app.sel.size && ids && !d.items && d.where !== 'font' && ![...app.sel].every((k) => k[0] === 'g')) ids = [...ids, '-', 'lockPath', 'focusPath'];
  else if (!app.sel.size && d.where !== 'font' && !d.items) ids = ['paste', 'selectAll', '-', 'addAnchor', 'addComponent', 'addGuide', '-', 'correctDirection', 'removeOverlap', 'addExtremes', 'closePaths', '-', 'updateMetrics'];
  if (!d.items) for (const f of hooks.ctx) { try { ids = f(d, ids) || ids; } catch (err) { console.error(err); } }
  // Glyph part like the classic context menu: export switch and color label for the glyph(s)
  const gn = d.items || d.noGlyph ? [] : d.where === 'font' ? (d.glyph ? [...app.fontSel] : []) : (activeGlyphName() ? [activeGlyphName()] : []);
  if (gn.length) { const g0 = app.font.glyph(gn[0]); ids = ids.filter((x) => x !== 'toggleExport'); ids.push('-', { label: 'Export', checked: isExported(g0), run: () => runCmd('toggleExport') }); if (cmdById.get('lockGlyph')) ids.push({ label: 'Locked', checked: !!(g0 && g0.extra && +g0.extra.locked), run: () => runCmd('lockGlyph') }); }
  const pop = $('#ctxMenu'); fnItems = []; pop.innerHTML = menuHTML(ids); pop.classList.toggle('alt', !!(d.alt || altDown));
  /* wie Glyphs: Alt+Rechtsklick in der Edit-Ansicht (und das Menü der Ebenen-Palette) setzt die Farbe der Ebene statt der Glyphe */
  /* Handbuch (Glyph & Layer Colors): Alt gedrückt halten, solange das Menü offen ist, macht aus „Set Glyph Color“ „Set Layer Color“ – in Edit-Ansicht und Übersicht (dort: Ebene des aktuellen Masters jeder gewählten Glyphe) */
  const layerOnly = d.where === 'layers' && !d.noColor; /* Filtermenü der Layers-Palette: nur die Optionen (Handbuch) */ const LC = d.where === 'font' ? (gn.length ? app.font.layer(gn[0], app.master) : null) : activeLayer();
  if (LC && (layerOnly || gn.length)) { const cur = LC.color != null && !Array.isArray(LC.color) ? +LC.color : null; let h = '<div class="ctxLayerCol"' + (layerOnly || d.alt ? '' : ' hidden') + '><div class="msep"></div><div class="ctxHead">Set Layer Color</div><div class="ctxColors" title="Layer color">';
    const setL = (idx) => (d.where === 'font' ? editFont('Layer Color', (f) => { for (const n of gn) { const L = f.layer(n, app.master); if (!L) continue; if (idx == null) delete L.color; else L.color = idx; } }) : editLayer('Layer Color', (L) => { if (idx == null) delete L.color; else L.color = idx; }));
    [[null, 'No color', '']].concat(COLORS).forEach(([k, en, hex], ci) => { const idx = k ? ci - 1 : null; const i = fnItems.length; fnItems.push(() => setL(idx));
      h += '<button data-fn="' + i + '" data-ctx-lcolor="' + (idx ?? '') + '" class="' + (cur === idx ? 'on' : '') + (k ? '' : ' none') + '" title="' + en + '"' + (hex ? ' style="background:' + hex + '"' : '') + '></button>'; });
    pop.insertAdjacentHTML('beforeend', h + '</div></div>'); }
  if (gn.length && !layerOnly) { const cur = (app.font.glyph(gn[0]).extra || {}).color; let h = '<div class="msep"></div><div class="ctxHead">Set Glyph Color</div><div class="ctxColors" title="Color label">';
    for (const [k, en, hex] of [[null, 'No color', '']].concat(COLORS)) { const i = fnItems.length; fnItems.push(() => editFont('Color Label', (f) => { for (const n of gn) { const g = f.glyph(n); if (!g) continue; if (k) g.extra = { ...(g.extra || {}), color: k }; else if (g.extra) { delete g.extra.color; if (!Object.keys(g.extra).length) delete g.extra; } } }));
      h += '<button data-fn="' + i + '" data-ctx-color="' + (k || '') + '" class="' + ((cur || null) === k ? 'on' : '') + (k ? '' : ' none') + '" title="' + en + '"' + (hex ? ' style="background:' + hex + '"' : '') + '></button>'; }
    pop.insertAdjacentHTML('beforeend', '<div class="ctxGlyphCol"' + (d.alt && LC ? ' hidden' : '') + '>' + h + '</div></div>'); }
  if (!d.items && d.tail && d.tail.length) { const t = menuHTML(d.tail); if (t) pop.insertAdjacentHTML('beforeend', '<div class="msep"></div>' + t); } // z. B. Show Glyph in Font View, Copy Glyph Names (wie Glyphs am Ende)
  pop.hidden = false; const w = 260, h = pop.offsetHeight; pop.style.left = Math.min(d.x, innerWidth - w - 8) + 'px'; pop.style.top = Math.min(d.y, innerHeight - h - 8) + 'px';
});

/* Alt während das Kontextmenü offen ist: Glyphen- ↔ Ebenenfarbe umschalten (wie Glyphs) */
for (const t of ['keydown', 'keyup']) window.addEventListener(t, (e) => { if (e.key !== 'Alt') return; const pop = $('#ctxMenu'); if (!pop || pop.hidden) return; const lc = pop.querySelector('.ctxLayerCol'), gc = pop.querySelector('.ctxGlyphCol'); if (!lc || !gc) return; e.preventDefault(); lc.hidden = t === 'keyup'; gc.hidden = t === 'keydown'; }, true);

// =============== Befehlssuche (Strg+K) ===============
const SYN = { overlap: 'überlappung', richtung: 'direction pfadrichtung', anker: 'anchor', export: 'exportieren otf ttf', speichern: 'save', öffnen: 'open laden', kerning: 'unterschneidung', komponente: 'component baustein', löschen: 'entfernen delete', rund: 'glatt smooth', ecke: 'corner', spiegeln: 'flip', drehen: 'rotate', metrik: 'abstand spacing breite lsb rsb' };
function palOpen() {
  const p = $('#palette'), inp = $('#palInput'); p.hidden = false; inp.value = ''; inp.focus(); palRender();
}
function palItems(q) {
  q = q.trim().toLowerCase(); const all = commands.filter((c) => c.menu && (!c.enabled || c.enabled()));
  if (!q) { const rec = (app.settings.recentCmds || []).map((id) => cmdById.get(id)).filter(Boolean); return { rec, list: all.slice(0, 40) }; }
  const words = q.split(/\s+/);
  const score = (c) => { const hay = ((typeof c.label === 'function' ? c.label() : c.label) + ' ' + c.menu + ' ' + (c.syn || '') + ' ' + Object.entries(SYN).filter(([k]) => (c.label + ' ' + (c.syn || '')).toLowerCase().includes(k)).map(([, v]) => v).join(' ')).toLowerCase(); let s = 0; for (const w of words) { if (!hay.includes(w)) return -1; s += hay.startsWith(w) ? 3 : hay.includes(' ' + w) ? 2 : 1; } return s; };
  return { rec: [], list: all.map((c) => [c, score(c)]).filter((x) => x[1] >= 0).sort((a, b) => b[1] - a[1]).map((x) => x[0]) };
}
let palSel = 0;
function palRender() {
  const { rec, list } = palItems($('#palInput').value); const row = (c, i) => '<li data-run="' + c.id + '" class="' + (i === palSel ? 'on' : '') + '"><span>' + esc(typeof c.label === 'function' ? c.label() : c.label) + '</span><span class="where">' + c.menu + '</span><span class="k">' + esc(prettyKeys(c.keys.split(',')[0])) + '</span></li>';
  let html = '', i = 0;
  if (rec.length) { html += '<li class="h">Zuletzt benutzt</li>'; for (const c of rec) html += row(c, i++); html += '<li class="h">All commands</li>'; }
  for (const c of list) html += row(c, i++);
  $('#palList').innerHTML = html || '<li class="h">Nothing found. Try another word.</li>';
}
function palRun(id) { $('#palette').hidden = true; const r = (app.settings.recentCmds || []).filter((x) => x !== id); r.unshift(id); app.settings.recentCmds = r.slice(0, 5); saveSettings(); runCmd(id); }

// =============== Dialog ===============
export function dialog(title, bodyHTML, buttons, opts = {}) {
  return new Promise((res) => {
    $('#dlgTitle').textContent = title; $('#dlgBody').innerHTML = bodyHTML; $('#dialog').hidden = false; $('#dialog').classList.toggle('side', !!opts.side); /* side: ohne Abdunkeln neben der Glyphe (Filter-Vorschau) */
    $('#dlgBtns').innerHTML = buttons.map((b, i) => '<button class="btn' + (b.primary ? ' primary' : '') + '" data-i="' + i + '">' + esc(b.label) + '</button>').join('');
    const done = (i) => { $('#dialog').hidden = true; $('#dialog').classList.remove('side'); document.removeEventListener('keydown', key, true); res(i == null ? null : buttons[i].value !== undefined ? buttons[i].value : i); };
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); } if (e.key === 'Enter' && !(e.target.tagName === 'TEXTAREA' && !e.ctrlKey)) { e.preventDefault(); e.stopPropagation(); const p = buttons.findIndex((b) => b.primary); done(p >= 0 ? p : 0); } };
    document.addEventListener('keydown', key, true);
    $('#dlgBtns').onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) done(+b.dataset.i); };
    $('#dlgBody').oninput = opts.onInput || null; $('#dlgBody').onchange = opts.onInput || null;
    const f = $('#dlgBody').querySelector('input,textarea'); if (f) setTimeout(() => { f.focus(); f.select && f.select(); }, 20);
  });
}

// =============== Info-Feld (wie ⓘ) ===============
function zoomTxt(t) { return t && t.view ? Math.round(t.view.s * (app.font.project.unitsPerEm || 1000)) + ' pt' : ''; }
let ibTabTo = null; /* Feld, in das Tab gerade springt */
function renderInfo() {
  const box = $('#infoBox'); if (box.hidden) return; const name = activeGlyphName(); const g = name && app.font.glyph(name);
  if (!g) { box.innerHTML = '<div class="muted" style="padding:4px">No active glyph. Double-click a glyph in the line or in the font overview.</div>'; return; }
  if (box.contains(document.activeElement)) return; // do not overwrite while typing
  const L = app.font.layer(name, app.master); const b = app.font.bounds(name, app.master);
  const f = (id, label, val, opts = {}) => '<label class="ib-f' + (opts.wide ? ' wide' : '') + (opts.off ? ' off' : '') + '" title="' + esc(opts.title || label) + '"><span>' + label + '</span><input id="' + id + '" value="' + esc(val == null ? '' : val) + '"' + (opts.off ? ' disabled' : '') + (opts.key ? ' class="key"' : '') + ' spellcheck="false" placeholder="–"></label>';
  const si = selectionInfo(); const nSel = app.sel.size;
  // Layout like the classic glyph info panel: name on top, kerning | LSB ⌖ RSB | kerning, group | width | group
  const t = curTab(); const ai = t.active; const prevN = nameAt(t, ai - 1), nextN = nameAt(t, ai + 1);
  const okN = (n) => n && n !== '\n' && app.font.glyph(n);
  const rtlK = !!t.rtl && !t.vertical; /* RTL: links sitzt die logisch nächste Glyphe, Paare sind Rechts-nach-links-Paare */
  const kL = rtlK ? (okN(nextN) ? kernValue(app.font, name, nextN, app.master, true) : null) : okN(prevN) ? kernValue(app.font, prevN, name, app.master) : null, kR = rtlK ? (okN(prevN) ? kernValue(app.font, prevN, name, app.master, true) : null) : okN(nextN) ? kernValue(app.font, name, nextN, app.master) : null;
  const kLe = kL != null && !!(rtlK ? findEntry(name, nextN, true) : findEntry(prevN, name)), kRe = kR != null && !!(rtlK ? findEntry(prevN, name, true) : findEntry(name, nextN));
  const auto = !L.paths.length && L.components.length && isAutoAligned(L, L.components[0]); /* wie Glyphs: automatisch ausgerichtete Glyphen zeigen „auto“ */
  const mv = (k, val) => { const sk = shownKey(app.font, name, app.master, k); return sk ? (val !== '' && val != null ? sk + ' (' + val + ')' : sk) : (auto && val !== '' ? 'auto' : val); }; /* Handbuch (Glyphs 4): Schlüssel und Ergebnis in einer Zeile, „=H/3*2 (20)“ */
  const rawK = (k) => { const sk = shownKey(app.font, name, app.master, k); return sk ? ' data-raw="' + esc(sk) + '"' : ''; };
  const stl = staleSides(app.font, name, app.master).filter((k) => !(auto && isOffsetKey(shownKey(app.font, name, app.master, k)))); /* HS3-137: =+n bei Auto-Ausrichtung ist ein Versatz, kein veralteter Schlüssel */ const orph = (k) => { const kf = keyFor(app.font, name, app.master, k); if (!kf) return false; const key = String(kf.key); const r = evalMetric(app.font, name, app.master, k, key.startsWith('=') ? key : '=' + key); return !r || isNaN(r.value); }; /* Handbuch: Schlüssel ohne Ziel = türkis */
  const kc = (k) => (shownKey(app.font, name, app.master, k) ? 'key' : '') + (orph(k) ? ' orphan' : stl.includes(k) ? ' stale' : '');
  const sub2 = (k, val) => (!shownKey(app.font, name, app.master, k) && auto && val !== '' ? '<em class="ib-res">' + val + '</em>' : '') + (stl.includes(k) ? '<button class="ib-upd" data-cmd="updateMetrics" title="The metrics key gives a different value – click to update (like Glyphs)">⟳</button>' : '');
  const lsb = b ? fmt(b.xMin) : '', rsb = b ? fmt(L.width - b.xMax) : '';
  const nP = L.paths.length, nN = L.paths.reduce((t, P) => t + P.pts.length, 0), nC = L.components.length;
  const lc = g.extra && g.extra.color && COLORS.find((c) => c[0] === g.extra.color);
  /* Handbuch: Glyphenfarbe links, Ebenenfarbe rechts (wie die Farbmarken in der Übersicht) */
  const LC0 = L && L.color; const lyc = LC0 == null ? null : Array.isArray(LC0) ? 'rgba(' + LC0.slice(0, 3).map((x) => Math.round(+x <= 1 && LC0.every((y) => +y <= 1) ? +x * 255 : +x)).join(',') + ',1)' : (COLORS[+LC0] || [])[2] || null;
  const gcol = lc ? lc[2] : null; const tint = gcol || (lyc && !lyc.startsWith('rgba') ? lyc : null);
  const topSt = gcol || lyc ? ' style="' + (tint ? 'background-color:' + tint + '22;' : '') + 'background-image:linear-gradient(to right,' + (gcol || 'transparent') + ' 0 50%,' + (lyc || 'transparent') + ' 50% 100%);background-size:100% 3px;background-repeat:no-repeat;background-position:top"' : '';
  let html = '<div class="ib-g3 ib-top"' + topSt + '>' /* Handbuch (Glyphs 4): kein Zähler im Glyphenteil – Punkte zählt der Auswahlteil (■ gewählt, □ gesamt) */ + '<input id="ib_name" class="ib-name" value="' + esc(g.name) + '" spellcheck="false" title="Glyph name. Renaming also updates components, kerning and features.">' + '<input id="ib_uni" class="ib-uni" value="' + esc(g.unicode != null ? g.unicode.toString(16).toUpperCase().padStart(4, '0') : '') + '" placeholder="Unicode" spellcheck="false" title="Unicode value (hex)"><button class="ib-gi" id="ib_gi" title="Unicode info for this character (on the Mac, Glyphs opens UnicodeChecker here): character, code point, block, category, script">→</button></div>';
  html += '<div class="ib-g5"><span class="ib-lbl">Kern</span><input id="ib_kl" class="ib-k" value="' + (kL == null || !kLe ? '' : fmt(kL)) + '"' + (kL == null ? ' disabled' : '') + ' placeholder="–" title="' + (kL == null ? 'Kerning with the glyph to the left (none in this line)' : 'Kerning ' + esc(prevN) + ' – ' + esc(name)) + '">' +
    '<span class="ib-mx"><input id="ib_lsb" class="' + kc('lsb') + '"' + rawK('lsb') + ' value="' + esc(mv('lsb', lsb)) + '" title="Left sidebearing. Also =n, =|o, +10">' + sub2('lsb', lsb) + '</span>' +
    '<span class="ib-mid" title="Left and right sidebearing">⌖</span>' +
    '<span class="ib-mx"><input id="ib_rsb" class="' + kc('rsb') + '"' + rawK('rsb') + ' value="' + esc(mv('rsb', rsb)) + '" title="Right sidebearing. Also =n, =|o, +10">' + sub2('rsb', rsb) + '</span>' +
    '<input id="ib_kr" class="ib-k" value="' + (kR == null || !kRe ? '' : fmt(kR)) + '"' + (kR == null ? ' disabled' : '') + ' placeholder="–" title="' + (kR == null ? 'Kerning with the glyph to the right (none in this line)' : 'Kerning ' + esc(name) + ' – ' + esc(nextN)) + '"><span class="ib-lbl r">Kern</span></div>';
  if (t.vertical) { /* senkrechte Schreibrichtung (Glyphs 3): oben/unten statt links/rechts, Höhe statt Breite */ const V = vertOf(name, app.master);
    html = html.replace(/<span class="ib-mx"><input id="ib_lsb"[\s\S]*?<\/span>/, '<span class="ib-mx"><input id="ib_tsb" value="' + (V.tsb == null ? '' : fmt(V.tsb)) + '" title="Top sidebearing (moves the vertical origin)"></span>').replace(/<span class="ib-mx"><input id="ib_rsb"[\s\S]*?<\/span>/, '<span class="ib-mx"><input id="ib_bsb" value="' + (V.bsb == null ? '' : fmt(V.bsb)) + '" title="Bottom sidebearing (changes the vertical width)"></span>').replace('title="Left and right sidebearing">⌖', 'title="Top and bottom sidebearing">⌖'); }
  html += '<div class="ib-g5 grp"><span class="ib-lbl">Group</span><input id="ib_lg" class="ib-k" value="' + esc(g.leftGroup || '') + '" placeholder="–" title="Left kerning group (used when this glyph is on the right of a pair)">' +
    (t.vertical ? '<span class="ib-mx wide ib-vpair"><span class="ib-vo"><i>O</i><input id="ib_vo" value="' + fmt(vertOf(name, app.master).vo) + '" title="O – vertical origin"></span><input id="ib_vw" value="' + fmt(vertOf(name, app.master).adv) + '" title="Vertical width (advance height)"></span>' /* HS3-151: Ursprung + Höhe in einer Zelle, damit die Zeile nicht umbricht */ : '<span class="ib-mx wide"><input id="ib_width" class="' + kc('width') + '"' + rawK('width') + ' value="' + esc(mv('width', fmt(L.width))) + '" title="Advance width">' + sub2('width', fmt(L.width)) + '</span>') +
    '<input id="ib_rg" class="ib-k" value="' + esc(g.rightGroup || '') + '" placeholder="–" title="Right kerning group (used when this glyph is on the left of a pair)"><span class="ib-lbl r">Group</span></div>';
  if (t.vertical) { /* Handbuch A204: senkrechtes Info-Feld – Kerning mit der Glyphe darüber/darunter, Gruppen oben/unten */
    const vk = (a, b2) => (okN(a) && okN(b2) ? { v: vertKernValue(app.font, a, b2, app.master), e: !!vertKernEntry(app.font, a, b2) } : null); const kt = vk(prevN, name), kb = vk(name, nextN);
    const kin = (id, k, tt) => '<input id="' + id + '" class="ib-k" value="' + (!k || !k.e ? '' : fmt(k.v)) + '"' + (k ? '' : ' disabled') + ' placeholder="–" title="' + tt + '">';
    html = html.replace(/<input id="ib_kl"[^>]*>/, () => kin('ib_vkt', kt, 'Vertical kerning with the glyph above')).replace(/<input id="ib_kr"[^>]*>/, () => kin('ib_vkb', kb, 'Vertical kerning with the glyph below'))
      .replace(/<input id="ib_lg"[^>]*>/, () => '<input id="ib_tg" class="ib-k" value="' + esc(g.topGroup || '') + '" placeholder="–" title="Top kerning group (used when this glyph is below another)">')
      .replace(/<input id="ib_rg"[^>]*>/, () => '<input id="ib_bg" class="ib-k" value="' + esc(g.bottomGroup || '') + '" placeholder="–" title="Bottom kerning group (used when this glyph is above another)">'); }
  // Selection part sits to the right of the glyph part (like the classic info panel); only shown when something is selected
  let sp = partInfoHTML(f); // ein gewähltes Bauteil (parts.js)
  { const gk = nSel === 1 && [...app.sel][0].startsWith('g:') ? +[...app.sel][0].split(':')[1] : null; const gd = gk != null && L.guides ? L.guides[gk] : null;
    if (!sp && gd) { /* Handbuch: gewählte Hilfslinie im Info-Feld – Position, Winkel mit Schloss, Ausrichtung, Messen, Name */
      const ab = (v, lbl, tip) => '<button class="ib-gal' + ((gd.align || '') === v ? ' on' : '') + '" data-gal="' + v + '" title="' + tip + '">' + lbl + '</button>';
      sp = '<div class="ib-head"><span>Guide</span></div><div class="ib-row c2">' + f('ib_gx', 'X', fmt(+gd.x || 0), { title: 'Position of the guide knob' }) + f('ib_gy', 'Y', fmt(+gd.y || 0), { title: 'Position of the guide knob' }) +
        f('ib_gang', '∠', fmt(+gd.angle || 0) + '°', { title: 'Angle in degrees' }) + '<button class="ib-glk' + (gd.lockAngle ? ' on' : '') + '" id="ib_glk" title="Lock the angle">' + (gd.lockAngle ? '🔒︎' : '🔓︎') + '</button>' +
        '<span class="ib-gals">' + ab('', '⇤', 'Relative to the left sidebearing') + ab('center', '⇹', 'Relative to the center of the width') + ab('right', '⇥', 'Relative to the right sidebearing') + '</span>' +
        '<button class="ib-gms' + (gd.measure ? ' on' : '') + '" id="ib_gms" title="Show measurements along the guide">📏︎</button>' +
        '<label class="ib-f wide" title="Name of the guide"><span>Name</span><input id="ib_gname" value="' + esc(gd.name || '') + '" spellcheck="false"></label></div>';
    } }
  if (!sp && si) {
    const sgl = si.single; const ro = (lbl, val, tip) => '<label class="ib-f ro" title="' + esc(tip) + '"><span>' + lbl + '</span><input value="' + esc(val) + '" readonly tabindex="-1"></label>';
    const kk = nSel === 1 && [...app.sel][0].startsWith('k:') ? +[...app.sel][0].split(':')[1] : null; const cc = kk != null && activeLayer() ? activeLayer().components[kk] : null;
    if (cc) { // a single component: like the classic panel – name, position (offset), scale and rotation
      const csx = cc.sx != null ? +cc.sx : 1, csy = cc.sy != null ? +cc.sy : 1;
      sp = '<div class="ib-head"><span>Component</span><button class="ib-go" id="ib_cgo" title="Open “' + esc(cc.ref) + '” for editing (or double-click the component)">→</button></div><div class="ib-row c2">' +
        '<label class="ib-f wide" title="Name of the glyph used as component. Type another name to swap it."><span>⊡</span><input id="ib_cref" value="' + esc(cc.ref) + '" spellcheck="false"></label>' +
        f('ib_cx', 'X', fmt(+cc.x || 0), { title: 'Horizontal offset of the component' }) + f('ib_cy', 'Y', fmt(+cc.y || 0), { title: 'Vertical offset of the component' }) +
        f('ib_csx', '↔', fmt(Math.round(csx * 1000) / 10) + '%', { title: 'Horizontal scale in percent (negative mirrors)' }) + f('ib_csy', '↕', fmt(Math.round(csy * 1000) / 10) + '%', { title: 'Vertical scale in percent (negative mirrors)' }) +
        f('ib_cang', '⟲', fmt(+cc.angle || 0) + '°', { title: 'Rotation in degrees (counter-clockwise)' }) + compInfoExtra(cc, f) + '</div>';
    }
    if (!cc) {
    const ro9 = refPoint(si); const nN = selNodes().length, nAll = (activeLayer() ? activeLayer().paths.reduce((t, P) => t + P.pts.length, 0) : 0);
    const pick = sgl ? '' : '<span class="ib-ref" title="Reference point for X/Y and for scaling with W/H">' + [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => '<button data-ibo="' + i + '" class="' + (i === (app.settings.ibOrigin ?? 6) ? 'on' : '') + '"></button>').join('') + '</span>';
    sp += '<div class="ib-head">' + pick /* Handbuch: Bezugspunkte links im Auswahlteil */ + '<span class="ib-hl">' + (nSel === 1 && ([...app.sel][0] || '')[0] === 'a' ? 'Anchor <input id="ib_an" class="ib-an" spellcheck="false" value="' + esc((activeLayer().anchors[+[...app.sel][0].split(':')[1]] || {}).name || '') + '">' : nSel === 1 ? esc(selKind()) : nSel + ' selected') + '</span><span class="ib-sc" title="■ selected points · □ all points on this layer">' + (nN ? '<i class="ib-sq on"></i>' + nN + ' <i class="ib-sq"></i>' + nAll : '') + '</span></div><div class="ib-row c2">' +
      f('ib_x', 'X', fmt(sgl ? sgl[0] : ro9[0]), { title: sgl ? 'X position' : 'X position of the reference point' }) + f('ib_y', 'Y', fmt(sgl ? sgl[1] : ro9[1]), { title: sgl ? 'Y position' : 'Y position of the reference point' });
    const hk = nSel === 1 && [...app.sel][0].startsWith('h:') ? [...app.sel][0].split(':') : null;
    const AL = activeLayer(); const q = hk && AL && AL.paths[+hk[1]] && AL.paths[+hk[1]].pts[+hk[2]];
    if (q) { // a single handle: offset from its node, length and angle (snaps to the grid, real values shown afterwards)
      const d = sub(q[hk[3]], q.a); const ang = Math.atan2(d[1], d[0]) * 180 / Math.PI;
      sp += f('ib_hdx', 'ΔX', fmt(d[0]), { title: 'Horizontal distance from its node – type a value to move the handle' }) + f('ib_hdy', 'ΔY', fmt(d[1]), { title: 'Vertical distance from its node – type a value to move the handle' }) + /* Handbuch: ΔX/ΔY eines Griffs sind bearbeitbar */
        f('ib_len', 'L', fmt(Math.round(len(d) * 10) / 10), { title: 'Handle length in units. Snaps to the grid.' }) + f('ib_ang', '∠', fmt(Math.round(ang * 10) / 10) + '°', { title: 'Handle angle in degrees (0 = right, 90 = up). Snaps to the grid, so the result may differ slightly.' });
    } else if (!sgl) {
      sp += f('ib_w', 'W', fmt(si.x1 - si.x0), { title: 'Width of the selection – type a value to scale it' }) + '<button class="ib-glk' + (app.settings.whLock ? ' on' : '') + '" id="ib_whlk" title="Keep proportions when changing W or H">' + (app.settings.whLock ? '🔒︎' : '🔓︎') + '</button>' + f('ib_h', 'H', fmt(si.y1 - si.y0), { title: 'Height of the selection – type a value to scale it' });
    }
    sp += '</div>';
    }
  }
  { const ex = hooks.infoSel ? hooks.infoSel() : ''; if (ex) sp += ex; } /* z. B. Pen-Point-Felder (filters.js) */
  html = '<div class="ib-glyph">' + html + '</div>' + (sp ? '<div class="ib-selp">' + sp + '</div>' : '');
  box.classList.toggle('withSel', !!sp);
  box.innerHTML = html;
}
// Bezugspunkt im Info-Feld (3×3 wie Glyphs): 0 = oben links … 8 = unten rechts, Standard unten links
function refPoint(si) { const o = app.settings.ibOrigin ?? 6; const c = o % 3, r = Math.floor(o / 3); return [si.x0 + (si.x1 - si.x0) * c / 2, si.y1 - (si.y1 - si.y0) * r / 2]; }
// Glyph-Info wie Glyphs (ⓘ im Info-Feld): was die Glyphe laut Glyphendaten ist
function glyphInfoPop(anchor) {
  document.getElementById('giPop')?.remove(); const name = activeGlyphName(); const g = name && app.font.glyph(name); if (!g) return;
  const info = GW.glyphInfo(name) || {}; const u = g.unicode != null ? g.unicode : info.unicode;
  const prod = /^[A-Za-z_][A-Za-z0-9_.]*$/.test(name) ? name : u != null ? 'uni' + u.toString(16).toUpperCase().padStart(4, '0') : name;
  const row = (k, v) => '<div class="giRow"><span>' + k + '</span><b>' + esc(v == null || v === '' ? '–' : String(v)) + '</b></div>';
  const d = document.createElement('div'); d.id = 'giPop'; d.className = 'giPop';
  d.innerHTML = '<div class="giHead">' + esc(name) + (u != null ? ' <em>' + esc(String.fromCodePoint(u)) + '</em>' : '') + '</div>' +
    row('Unicode', u != null ? u.toString(16).toUpperCase().padStart(4, '0') : '') + row('Category', info.category) + row('Subcategory', info.subCategory) + row('Case', info.case) + row('Script', info.script) +
    row('Production name', prod) + row('Components', (info.recipe || []).join(' + ')) + row('Export', g.export === false ? 'no' : 'yes') +
    (u != null ? row('UTF-8', [...new TextEncoder().encode(String.fromCodePoint(u))].map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ')) + row('UTF-16', [...String.fromCodePoint(u)].map((c) => [...Array(c.length).keys()].map((i) => c.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')).join(' ')).join(' ')) + row('HTML', '&#x' + u.toString(16).toUpperCase() + ';') +
      '<div class="giRow"><span></span><a href="https://util.unicode.org/UnicodeJsps/character.jsp?a=' + u.toString(16).toUpperCase().padStart(4, '0') + '" target="_blank" rel="noopener">Unicode character database ↗</a></div>' : ''); /* E266: Ersatz für UnicodeChecker auf Windows */
  document.body.appendChild(d); const r = anchor.getBoundingClientRect(); d.style.left = Math.max(8, Math.min(innerWidth - d.offsetWidth - 8, r.right - d.offsetWidth)) + 'px'; d.style.top = Math.max(8, r.top - d.offsetHeight - 8) + 'px';
  const close = (e) => { if (!d.contains(e.target)) { d.remove(); document.removeEventListener('mousedown', close, true); } }; setTimeout(() => document.addEventListener('mousedown', close, true), 0);
}
function selKind() { const k = [...app.sel][0] || ''; return { n: 'Point', h: 'Handle', a: 'Anchor ' + (activeLayer().anchors[+k.split(':')[1]] || {}).name, k: 'Component ' + (activeLayer().components[+k.split(':')[1]] || {}).ref }[k[0]] || ''; }
/* HS3-116: Felder rechnen wie in Glyphs (100+50, 3*20, (200-10)/2) */
function calcNum(v) { const x = String(v).replace(/,/g, '.').replace(/[%°\s]/g, ''); if (x === '') return NaN; if (/^-?\d*\.?\d+$/.test(x)) return +x; if (!/^[\d.+\-*/()]+$/.test(x)) return parseFloat(x); try { const r = Function('"use strict"; return (' + x + ')')(); return typeof r === 'number' && isFinite(r) ? r : NaN; } catch (e) { return NaN; } }
function infoChange(e) {
  if (e.target.id === 'ib_an') { const k = +([...app.sel][0] || 'a:-1').split(':')[1]; const L = activeLayer(); const nm = e.target.value.trim(); if (L && L.anchors[k] && nm && nm !== L.anchors[k].name) { if (L.anchors.some((x, i) => i !== k && x.name === nm)) toast('There is already an anchor “' + nm + '”.', 'warn'); else editLayer('Rename Anchor', (L2) => { L2.anchors[k].name = nm; }); } return; } /* Handbuch: Ankername im Info-Feld */
  const id = e.target.id, v = e.target.value.trim(); const name = activeGlyphName(); if (!name) return;
  if (hooks.infoSelChange && hooks.infoSelChange(id, v)) return;
  if (id === 'ib_name') { if (v && v !== name) renameGlyph(name, v); return; }
  if (/^ib_g(x|y|ang|name)$/.test(id)) { const k = +([...app.sel][0] || 'g:-1').split(':')[1]; editLayer('Edit Guide', (L2) => { const gd = L2.guides && L2.guides[k]; if (!gd) return; const n = parseFloat(v.replace('°', '').replace(',', '.'));
      if (id === 'ib_gname') { if (v) gd.name = v; else delete gd.name; } else if (!isNaN(n)) { if (id === 'ib_gx') gd.x = n; else if (id === 'ib_gy') gd.y = n; else if (!gd.lockAngle) gd.angle = ((n % 180) + 180) % 180; } }); renderInfo(); return; }
  if (compInfoChange(id, v)) return; // Schrägstellung, Bezugspunkt-Position/-Größe (compattr.js)
  if (/^ib_c(ref|x|y|sx|sy|ang)$/.test(id)) { // component part
    const k = +[...app.sel][0].split(':')[1]; const key = id.slice(4);
    if (key === 'ref') { if (!v) return renderInfo(); if (!app.font.glyph(v)) { toast('There is no glyph “' + v + '”.', 'warn'); return renderInfo(); } if (v === name) { toast('A glyph cannot contain itself.', 'warn'); return renderInfo(); } editLayer('Replace Component', (L) => { L.components[k].ref = v; }); return; }
    const num = calcNum(v); if (isNaN(num)) { toast('Please enter a number.', 'warn'); return renderInfo(); }
    editLayer(key === 'ang' ? 'Rotate Component' : key === 'x' || key === 'y' ? 'Move Component' : 'Scale Component', (L) => { const c = L.components[k];
      if (key === 'x' || key === 'y') c[key] = num; else if (key === 'ang') { if (num) c.angle = num; else delete c.angle; }
      else { if (c.sx == null) { c.sx = 1; c.sy = 1; } c[key] = num / 100; if (c.sx === 1 && c.sy === 1) { delete c.sx; delete c.sy; } } });
    return;
  }
  if (id === 'ib_uni') { editFont('Change Unicode', (f) => { const g = f.glyph(name); g.unicode = v ? parseInt(v.replace(/^U\+/i, ''), 16) : null; if (isNaN(g.unicode)) g.unicode = null; }); return; }
  if (id === 'ib_tsb' || id === 'ib_bsb' || id === 'ib_vw' || id === 'ib_vo') { const n = parseFloat(v); if (!isNaN(n)) setVert(name, app.master, id === 'ib_vw' ? 'vwidth' : id === 'ib_vo' ? 'vorigin' : id.slice(3), n); return renderInfo(); }
  if (id === 'ib_lsb' || id === 'ib_rsb' || id === 'ib_width') { const v2 = v.replace(/\s*\(-?[\d.]+\)\s*$/, ''); if (/^auto$/i.test(v2)) return renderInfo(); { const k = id.slice(3), nm = activeGlyphName(), g0 = nm && app.font.glyph(nm), L0 = activeLayer(); if (v2.trim() === '' && g0 && ((g0.keys && g0.keys[k]) || (L0 && L0.keys && L0.keys[k]))) { /* HS3-130/138: Feld leeren entfernt den Metrikschlüssel (bei Auto-Ausrichtung: zurück auf auto) */ editLayer('Remove Metrics Key', (L) => { const g = app.font.glyph(nm); if (g.keys) delete g.keys[k]; if (L.keys) delete L.keys[k]; alignLayer(app.font, g, app.master); /* HS3-138: Auto-Ausrichtung ohne Versatz neu anwenden */ }); renderInfo(); return; } } { const m = /^==?\|?([A-Za-z_][A-Za-z0-9._-]*)/.exec(v2.trim()); if (m && !/^auto$/i.test(m[1]) && !app.font.glyph(m[1])) { toast('Metrics key “' + v2.trim() + '”: there is no glyph named “' + m[1] + '”.', 'warn', 4000); renderInfo(); return; } } /* HS3-131: unbekannter Glyphenname im Schlüssel sichtbar melden */ setMetric(id.slice(3), v2); return; }
  if (id === 'ib_vkt' || id === 'ib_vkb') { const t = curTab(); const o = nameAt(t, t.active + (id === 'ib_vkt' ? -1 : 1)); if (!o || o === '\n') return; const [T0, B0] = id === 'ib_vkt' ? [o, name] : [name, o]; const num = calcNum(v);
    editFont('Vertical Kerning', (f) => { const p = f.project; p.vertKerning = p.vertKerning || []; const e0 = vertKernEntry(f, T0, B0); const TG = f.glyph(T0).bottomGroup, BG = f.glyph(B0).topGroup;
      let e = e0; if (!e) { e = { left: TG ? '@' + TG : T0, right: BG ? '@' + BG : B0, mv: {}, value: 0 }; for (const m of f.masters) e.mv[m] = 0; p.vertKerning.push(e); }
      if (v.trim() === '' || isNaN(num)) { e.mv = e.mv || {}; e.mv[app.master] = 0; if (Object.values(e.mv).every((x) => !x)) p.vertKerning.splice(p.vertKerning.indexOf(e), 1); return; }
      e.mv = e.mv || {}; e.mv[app.master] = Math.round(num); if (app.master === f.masters[0]) e.value = Math.round(num); }); return; }
  if ((id === 'ib_tg' || id === 'ib_bg') && v && !/^[A-Za-z0-9_.\-]+$/.test(v)) { toast('Kerning group names may only use A–Z, a–z, 0–9, “_”, “.” and “-” (no spaces).', 'warn', 3500); return renderInfo(); }
  if (id === 'ib_tg' || id === 'ib_bg') { editFont('Kerning Group', (f) => { f.glyph(name)[id === 'ib_tg' ? 'topGroup' : 'bottomGroup'] = v; }); return; }
  if (id === 'ib_kl' || id === 'ib_kr') { const t = curTab(); const lft = (id === 'ib_kl') !== (!!t.rtl && !t.vertical); /* RTL: linkes Feld = Paar mit der logisch nächsten Glyphe */ const o = nameAt(t, t.active + (lft ? -1 : 1)); const num = +v || 0; const [L0, R0] = lft ? [o, name] : [name, o]; editFont(String(v).trim() === '' ? 'Remove Kerning' : 'Kerning', () => { if (String(v).trim() === '') delKern(L0, R0); else setKern(L0, R0, num, { keepZero: true }); }); return; }
  if ((id === 'ib_lg' || id === 'ib_rg') && v && !/^[A-Za-z0-9_.\-]+$/.test(v)) { toast('Kerning group names may only use A–Z, a–z, 0–9, “_”, “.” and “-” (no spaces).', 'warn', 3500); return renderInfo(); } /* wie Glyphs */
  if (id === 'ib_lg' || id === 'ib_rg') { editFont('Kerning Group', (f) => { f.glyph(name)[id === 'ib_lg' ? 'leftGroup' : 'rightGroup'] = v; }); return; }
  if (id === 'ib_hdx' || id === 'ib_hdy') { const hk = [...app.sel][0].split(':'); const num = calcNum(v); if (isNaN(num)) { toast('Please enter a number.', 'warn'); return; }
    editLayer('Move Handle', (L) => { const q = L.paths[+hk[1]] && L.paths[+hk[1]].pts[+hk[2]]; if (!q) return; const s0 = hk[3], o = s0 === 'l' ? 'r' : 'l'; const nv = id === 'ib_hdx' ? [q.a[0] + num, q[s0][1]] : [q[s0][0], q.a[1] + num]; q[s0] = nv;
      if (q.smooth && !same(q[o], q.a)) { const d = sub(q.a, nv), ln = len(d), lo = len(sub(q[o], q.a)); if (ln > 1e-6) q[o] = [q.a[0] + d[0] / ln * lo, q.a[1] + d[1] / ln * lo]; } }); renderInfo(); return; }
  if (id === 'ib_ang' || id === 'ib_len') {
    const hk = [...app.sel][0].split(':'); const num = calcNum(v); if (isNaN(num)) { toast('Please enter a number.', 'warn'); return; }
    const g = gridStep(); const rd = (x) => (g ? Math.round(x / g) * g : Math.round(x * 100) / 100);
    editLayer('Handle Angle/Length', (L) => { const q = L.paths[+hk[1]].pts[+hk[2]]; const s0 = hk[3], o = s0 === 'l' ? 'r' : 'l'; const d = sub(q[s0], q.a);
      let ang = Math.atan2(d[1], d[0]), ln = len(d); if (id === 'ib_ang') ang = num * Math.PI / 180; else ln = Math.max(0, num);
      q[s0] = [rd(q.a[0] + Math.cos(ang) * ln), rd(q.a[1] + Math.sin(ang) * ln)];
      if (q.smooth && !same(q[o], q.a)) { const lo = len(sub(q[o], q.a)); q[o] = [rd(q.a[0] - Math.cos(ang) * lo), rd(q.a[1] - Math.sin(ang) * lo)]; } });
    e.target.blur(); renderInfo(); return;
  }
  if (['ib_x', 'ib_y', 'ib_w', 'ib_h'].includes(id)) {
    const si = selectionInfo(); if (!si) return; const num = calcNum(v); if (isNaN(num)) { toast('Please enter a number.', 'warn'); return; }
    editLayer('Move Selection', (L) => {
      const orig = clone(L);
      const rp = refPoint(si);
      if (id === 'ib_x' || id === 'ib_y') { const cur = si.single ? (id === 'ib_x' ? si.single[0] : si.single[1]) : (id === 'ib_x' ? rp[0] : rp[1]); moveSelection(L, orig, id === 'ib_x' ? [num - cur, 0] : [0, num - cur], false); }
      else { let sx = id === 'ib_w' && si.x1 > si.x0 ? num / (si.x1 - si.x0) : 1, sy = id === 'ib_h' && si.y1 > si.y0 ? num / (si.y1 - si.y0) : 1; if (app.settings.whLock) { if (id === 'ib_w') sy = sx; else sx = sy; } /* Handbuch: Schloss zwischen W und H koppelt proportional */ scaleSelection(L, sx, sy, rp); }
    });
  }
}

// =============== Seitenleiste ===============
function renderSidebar() {
  const sb = $('#sidebar'); if (sb.hidden || !(isEdit() || isFont())) return; /* Palette auch in der Übersicht (fontpal.js) */ if (hooks.sidebarBusy && hooks.sidebarBusy()) return; // Regler wird gerade gezogen
  const open = app.settings.palOpen || { layers: true, transform: true, anchors: true };
  const fae = document.activeElement; const fSel = fae && sb.contains(fae) && fae.tagName === 'INPUT' ? (fae.id ? '#' + CSS.escape(fae.id) : fae.dataset.dim ? '[data-dim="' + fae.dataset.dim + '"]' : null) : null; /* P-B07: Fokus übersteht das Neuzeichnen */
  if (fSel) queueMicrotask(() => { const n = sb.querySelector(fSel); if (n && document.activeElement !== n) { n.focus({ preventScroll: true }); try { n.select(); } catch (er) { /* kein Textfeld */ } } });
  const pal = (id, title, body) => '<section class="pal' + (open[id] === false ? ' closed' : '') + '" data-pal="' + id + '"><button class="palH">' + title + '</button><div class="palB">' + body + '</div></section>';
  const name = activeGlyphName(); const g = name && app.font.glyph(name);
  const layers = layersPaletteHTML(g);
  const T = (cmdId, svg, tip) => '<button data-cmd="' + cmdId + '" data-tip="' + tip + '" data-key="' + keyOf(cmdId) + '">' + svg + '</button>';
  const sv = (d) => '<svg viewBox="0 0 20 20" width="20" height="20">' + d + '</svg>';
  const st = 'fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"';
  const org = app.settings.tOrigin || 'c'; const lock = app.settings.tLock !== false;
  const oy = app.settings.tOriginY || '';
  const omode = app.settings.tOriginMode || 'box'; const cjk = isCJKGlyph(name);
  const grid9 = '<div class="tOrigin' + (omode === 'box' ? '' : ' off') + '" title="Transform origin: selection box">' + ['tl', 'tc', 'tr', 'ml', 'c', 'mr', 'bl', 'bc', 'br'].map((k) => '<button data-origin="' + k + '" class="' + (org === k && omode === 'box' ? 'on' : '') + (oy && k[0] !== 'm' && k !== 'c' ? ' dim' : '') + '"></button>').join('') + '</div>' +
    /* Handbuch: Bezugspunkt aus Rotate/Scale-Werkzeug; bei CJK statt Metrikpunkt „Mitte der Ebene“ */
    '<button class="tRef' + (omode === 'ref' ? ' on' : '') + '" data-tomode="ref" title="Reference point: the origin set with the Rotate around Point tool (click on the canvas with it)"><svg viewBox="0 0 20 20" width="18" height="18"><circle cx="10" cy="10" r="5.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M10 2V18M2 10H18" stroke="currentColor" stroke-width="1.2"/></svg></button>' +
    (cjk ? '<button class="tRef' + (omode === 'layer' ? ' on' : '') + '" data-tomode="layer" title="Layer dimensions: origin in the center of the layer (half the width, between ascender and descender)"><svg viewBox="0 0 20 20" width="18" height="18"><rect x="3" y="2" width="14" height="16" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="10" cy="10" r="1.8" fill="currentColor"/></svg></button>' : '');
  /* Handbuch/Bild: dritter Knopf oben = Metrikpunkt als Grafik „C x“ mit Punkten an Grundlinie, halber/voller Versalhöhe (links) und halber/voller x-Höhe (rechts); ein Klick */
  const mDot = (k, cx, cy, tip) => '<circle class="tmDot' + (oy === k ? ' on' : '') + '" data-my="' + k + '" cx="' + cx + '" cy="' + cy + '" r="2.6"><title>' + tip + '</title></circle>';
  const metricSel = cjk ? '' : '<span class="tMetricPick" title="Metrics point: origin at a metric line (click again to switch off)"><svg viewBox="0 0 64 28" width="64" height="28"><text x="9" y="23" font-size="25" font-family="system-ui, Segoe UI, sans-serif" fill="currentColor">C</text><text x="32" y="23" font-size="25" font-family="system-ui, Segoe UI, sans-serif" fill="currentColor">x</text>' +
    mDot('ch', 4, 5, 'Cap Height') + mDot('ch2', 4, 14, 'Half Cap Height') + mDot('base', 4, 23, 'Baseline') + mDot('xh', 52, 10, 'x-Height') + mDot('xh2', 52, 16.5, 'Half x-Height') + '</svg></span>';
  /* Handbuch-Bild: jedes Zahlenfeld hat ein Pfeilpaar (Klick ±1, Umschalt ±10) */
  const stp = (id) => '<span class="tStep"><button data-tstep="' + id + '" data-d="1" tabindex="-1" title="Increase (Shift: 10)"></button><button data-tstep="' + id + '" data-d="-1" tabindex="-1" title="Decrease (Shift: 10)"></button></span>';
  const numRow = (left, id, val, unit, right, mid) => '<div class="tRow">' + left + '<span class="tMid">' + (mid || '') + '</span><span class="tNum"><input id="' + id + '" value="' + val + '"><em>' + unit + '</em></span>' + stp(id) + right + '</div>';
  const transform =
    '<div class="tTop">' + grid9 + metricSel + '</div><div class="tFlip tFlipRow">' + T('flipH', sv('<path d="M10 3V17" stroke="currentColor" stroke-dasharray="2 2"/><path d="M8 5 L3 15 H8 Z" fill="currentColor"/><path d="M12 5 L17 15 H12 Z" ' + st + '/>'), 'Flip horizontally') + T('flipV', sv('<path d="M3 10H17" stroke="currentColor" stroke-dasharray="2 2"/><path d="M5 8 L15 3 V8 Z" fill="currentColor"/><path d="M5 12 L15 17 V12 Z" ' + st + '/>'), 'Flip vertically') + '</div>' +
    numRow(T('scaleDown', sv('<rect x="2.5" y="7.5" width="9" height="9" rx="1" ' + st + '/><rect x="7.5" y="3" width="9" height="9" rx="1" ' + st + ' opacity=".55"/><path d="M14 14.5a4 4 0 0 1-4 2.5" ' + st + '/><path d="M11.5 15.5 9.6 17l1.7 1.4" ' + st + '/>'), 'Reverse scale (undo a scaling by this percentage)'), 'tScaleX', app.settings.tScaleX ?? 110, '%', T('scaleUp', sv('<rect x="2.5" y="7.5" width="9" height="9" rx="1" ' + st + ' opacity=".55"/><rect x="7.5" y="3" width="9" height="9" rx="1" ' + st + '/><path d="M5 12 L13 5 M9.5 5H13V8.5" ' + st + '/>'), 'Scale'), '<button class="tLock' + (lock ? ' on' : '') + '" data-tlock title="' + (lock ? 'Proportional (click to scale width and height separately)' : 'Separate width and height (click to lock)') + '">' + sv(lock ? '<rect x="6" y="9" width="8" height="7" rx="1.2" fill="currentColor"/><path d="M7.8 9V7a2.2 2.2 0 0 1 4.4 0V9" fill="none" stroke="currentColor" stroke-width="1.4"/>' : '<rect x="6" y="9" width="8" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M7.8 9V7a2.2 2.2 0 0 1 4.4 0" fill="none" stroke="currentColor" stroke-width="1.4"/>') + '</button>') +
    '<div class="tRow sub"><span></span><span class="tMid"></span><span class="tNum' + (lock ? ' off' : '') + '"><input id="tScaleY" value="' + (lock ? (app.settings.tScaleX ?? 110) : (app.settings.tScaleY ?? 110)) + '"' + (lock ? ' disabled' : '') + ' title="Vertical scale"><em>%</em></span>' + (lock ? '<span class="tStep off"><button disabled></button><button disabled></button></span>' : stp('tScaleY')) + '<span></span></div>' +
    numRow(T('rotCcw', sv('<path d="M5.5 9 A5.5 5.5 0 1 1 7 14.5" ' + st + '/><path d="M3 5.5 V9.5 H7" ' + st + '/>'), 'Rotate counterclockwise'), 'tRot', app.settings.tRot ?? 90, '°', T('rotCw', sv('<path d="M14.5 9 A5.5 5.5 0 1 0 13 14.5" ' + st + '/><path d="M17 5.5 V9.5 H13" ' + st + '/>'), 'Rotate clockwise')) +
    numRow(T('slantLeft', sv('<path d="M6 4 H12 L15 16 H9 Z" ' + st + '/>'), 'Slant left'), 'tSlantX', app.settings.tSlantX ?? 1, '°', T('slantRight', sv('<path d="M5 16 L8 4 H14 L11 16 Z" ' + st + '/>'), 'Slant right')) +
    numRow(T('slantDown', sv('<path d="M4 6 L16 9 V15 L4 12 Z" ' + st + '/>'), 'Slant vertically down'), 'tSlantY', app.settings.tSlantY ?? 5, '°', T('slantUp', sv('<path d="M4 9 L16 6 V12 L4 15 Z" ' + st + '/>'), 'Slant vertically up')) +
    '<div class="tIcons">' + T('alignLeft', sv('<path d="M4 3V17" stroke="currentColor" stroke-width="1.5"/><rect x="6" y="5" width="9" height="3" fill="currentColor"/><rect x="6" y="11" width="6" height="3" fill="currentColor"/>'), 'Align left') +
    T('alignCenterX', sv('<path d="M10 3V17" stroke="currentColor" stroke-width="1.5"/><rect x="5" y="5" width="10" height="3" fill="currentColor"/><rect x="7" y="11" width="6" height="3" fill="currentColor"/>'), 'Align horizontal centers') +
    T('alignRight', sv('<path d="M16 3V17" stroke="currentColor" stroke-width="1.5"/><rect x="5" y="5" width="9" height="3" fill="currentColor"/><rect x="8" y="11" width="6" height="3" fill="currentColor"/>'), 'Align right') +
    T('alignTop', sv('<path d="M3 4H17" stroke="currentColor" stroke-width="1.5"/><rect x="5" y="6" width="3" height="9" fill="currentColor"/><rect x="11" y="6" width="3" height="6" fill="currentColor"/>'), 'Align top') +
    T('alignCenterY', sv('<path d="M3 10H17" stroke="currentColor" stroke-width="1.5"/><rect x="5" y="5" width="3" height="10" fill="currentColor"/><rect x="11" y="7" width="3" height="6" fill="currentColor"/>'), 'Align vertical centers') +
    T('alignBottom', sv('<path d="M3 16H17" stroke="currentColor" stroke-width="1.5"/><rect x="5" y="5" width="3" height="9" fill="currentColor"/><rect x="11" y="8" width="3" height="6" fill="currentColor"/>'), 'Align bottom') + '</div>' +
    '<div class="tIcons">' + T('pathUnion', sv('<path d="M3 3 H12 V8 H17 V17 H8 V12 H3 Z" fill="currentColor" opacity=".85"/>'), 'Union (merge selected paths, or all)') +
    T('pathSubtract', sv('<path d="M3 3 H12 V8 H8 V12 H3 Z" fill="currentColor" opacity=".85"/><rect x="8" y="8" width="9" height="9" ' + st + ' stroke-dasharray="2 2"/>'), 'Subtract the selected paths from the others') +
    T('pathIntersect', sv('<rect x="3" y="3" width="9" height="9" ' + st + ' stroke-dasharray="2 2"/><rect x="8" y="8" width="9" height="9" ' + st + ' stroke-dasharray="2 2"/><rect x="8" y="8" width="4" height="4" fill="currentColor"/>'), 'Intersect the selected paths with the others') + '</div>';
  const L = g && (activeLayer() || app.font.layer(name, app.master));
  const anchors = (L && L.anchors.length ? L.anchors.map((a, k) => '<div class="layerRow' + (app.sel.has('a:' + k) ? ' on' : '') + '" data-anchor="' + k + '"><span class="dot" style="background:#e0573b"></span><span>' + esc(a.name) + '</span><span class="k">' + fmt(a.x) + ', ' + fmt(a.y) + '</span></div>').join('') : '<div class="muted" style="padding:2px 0 6px">No anchors.</div>') +
    '<div class="prow"><button class="pbtn" data-cmd="addAnchor">Add…</button><button class="pbtn" data-cmd="autoAnchors" title="Set typical anchors (top, bottom …)">Automatic</button></div>';
  // Dimensions: stem widths of the current master (like Glyphs), with an on-demand Measure button (Ductus addition)
  const M = app.font.project.masters.find((x) => x.name === app.master) || {}; const dm = M.dims || {};
  const DIM_TIP = { HV: 'H: vertical stem', HH: 'H: crossbar', OV: 'O: thickest vertical part (sides)', OH: 'O: horizontal part (top/bottom)', nV: 'n: vertical stem', nd: 'Diagonal stem (v, w)', oV: 'o: sides', oH: 'o: top/bottom', tH: 't: crossbar' };
  // like Glyphs: large light letters “HO / no t”, the values sit right on the stems they describe
  const POS = { HV: [13, 47], HH: [38, 33], OV: [92, 33], OH: [118, 9], nV: [14, 108], nd: [44, 91], oV: [76, 103], oH: [96, 79], tH: [170, 86] };
  /* Bild: jedes Feld zeigt mit einer dünnen Maßlinie auf die gemessene Stelle (senkrechte Stämme: waagrechte Linie über die Stammbreite, Balken: senkrechte Linie); leer = „--“ */
  const MLINE = { HV: [4, 47, 20, 47], HH: [38, 28, 38, 38], OV: [88, 33, 101, 33], OH: [118, 4, 118, 15], nV: [6, 108, 20, 108], nd: [42, 84, 50, 96], oV: [73, 103, 85, 103], oH: [96, 78, 96, 89], tH: [170, 80, 170, 90] };
  const FOFF = { HV: [0, -12], HH: [19, 0], OV: [0, -12], OH: [19, 0], nV: [0, -12], nd: [0, -12], oV: [0, -12], oH: [19, 0], tH: [19, 0] };
  const df = (k) => '<input class="dimV" data-dim="' + k + '" value="' + (dm[k] ?? '') + '" placeholder="--" title="' + DIM_TIP[k] + '" style="left:' + (POS[k][0] - 17 + FOFF[k][0]) + 'px;top:' + (POS[k][1] - 9 + FOFF[k][1]) + 'px">';
  const mline = (L4) => { const [x1, y1, x2, y2] = L4; const v = x1 === x2; const t = (x, y) => (v ? 'M' + (x - 3) + ' ' + y + 'H' + (x + 3) : 'M' + x + ' ' + (y - 3) + 'V' + (y + 3)); return '<path d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + t(x1, y1) + t(x2, y2) + '"/>'; };
  const art = '<svg class="dimSvg" viewBox="0 0 216 130" width="216" height="130"><g fill="#d9e3f6">' +
    '<rect x="4" y="6" width="16" height="56"/><rect x="54" y="6" width="16" height="56"/><rect x="20" y="28" width="34" height="10"/>' +
    '<path fill-rule="evenodd" d="M118 4a30 30 0 1 0 0.01 0zM118 15a17 19 0 1 1 -0.01 0z"/>' +
    '<rect x="6" y="80" width="14" height="44"/><path d="M20 92c4-9 12-13 22-13c14 0 20 8 20 22v23h-14v-21c0-8-3-12-10-12c-8 0-12 5-18 12z"/>' +
    '<path fill-rule="evenodd" d="M96 78a23 23.5 0 1 0 0.01 0zM96 89a11 12.5 0 1 1 -0.01 0z"/>' +
    '<rect x="148" y="68" width="14" height="56"/><rect x="138" y="80" width="38" height="10"/></g><g class="dimLines" fill="none" stroke="#7d8ba3" stroke-width="0.8">' + Object.keys(MLINE).map((k) => mline(MLINE[k])).join('') + '</g></svg>';
  /* Handbuch: die Felder wechseln mit dem Schriftsystem der Glyphe (Arabisch: Alef-Stamm und Beh-Balken, Schlüssel arAlef/arBar wie in Glyphs-Dateien) */
  const scr = name ? ((g && g.extra && g.extra.script) || (GW.glyphInfo(name) || {}).script || '') : '';
  const AR = { arAlef: [62, 64], arBar: [112, 84] }; const AR_TIP = { arAlef: 'Alef: vertical stem', arBar: 'Beh: horizontal bar' };
  const dfA = (k) => '<input class="dimV" data-dim="' + k + '" value="' + (dm[k] ?? '') + '" placeholder="--" title="' + AR_TIP[k] + '" style="left:' + (AR[k][0] - 17) + 'px;top:' + (AR[k][1] - 9) + 'px">';
  const artAr = '<svg class="dimSvg" viewBox="0 0 216 130" width="216" height="130"><g fill="#d9e3f6"><path d="M30 8c6-2 10-1 14 1v108c-4 2-10 2-14 0z"/>' +
    '<path d="M96 70c2 10 4 18 10 22c10 6 44 6 72 4c10-1 16-6 18-18l10 2c-2 18-12 30-28 32c-30 3-60 3-76-2c-12-4-16-16-18-38z"/><circle cx="150" cy="118" r="6"/></g><g fill="none" stroke="#7d8ba3" stroke-width="0.8"><path d="M30 64H44M30 61V67M44 61V67"/><path d="M128 92V102M125 92H131M125 102H131"/></g></svg>';
  const dims = scr === 'arabic' ? '<div class="dimArt dimAr">' + artAr + Object.keys(AR).map(dfA).join('') + '</div>'
    : '<div class="dimArt">' + art + Object.keys(POS).map(df).join('') + '</div>' +
    '<div class="prow"><button class="pbtn" data-cmd="measureDims" title="Measure H, O, n, o and t of this master and fill in the values">Measure</button></div>';
  // Fit Curve: 8 steps between two tension values (Alt+1…8 = ⌥⌃1…8), Balance keeps the shape
  const [lo, hi] = fitRange();
  /* Bild/Handbuch: die zwei Prozentfelder oben links und rechts, darunter −, acht Knöpfe, +; Ausgleichen als Skalier-Symbol */
  const fit = '<div class="fitTop"><span class="tNum sm"><input id="fitLo" value="' + lo + '"><em>%</em></span><button class="fitBal" data-cmd="balanceHandles" title="Balance: make both handles of each selected curve equally tense while keeping the overall curvature"><svg viewBox="0 0 20 20" width="18" height="18"><path d="M3 15C6 5 14 5 17 15" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M3 15 7 9M17 15 13 9" stroke="currentColor" stroke-width="1.2" stroke-dasharray="1.6 1.6"/><circle cx="7" cy="9" r="1.6" fill="currentColor"/><circle cx="13" cy="9" r="1.6" fill="currentColor"/></svg></button><span class="tNum sm"><input id="fitHi" value="' + hi + '"><em>%</em></span></div>' +
    '<div class="fitRow"><span class="fitDots"><button class="fitPm" title="Shorter handles (flatter)">−</button>' + [1, 2, 3, 4, 5, 6, 7, 8].map((i) => '<button data-cmd="fitCurve' + i + '" title="' + Math.round(lo + (hi - lo) * (i - 1) / 7) + ' % · Ctrl+Alt+' + i + '"></button>').join('') + '<button class="fitPm" title="Longer handles (rounder)">+</button>' + '</span></div>' +
    (() => { const tv = selTension(); return tv ? '<div class="fitCur muted" title="Handle length of the selected curve(s) in percent of the way to where both handles meet (like Glyphs)">Current: ' + tv + '</div>' : ''; })() +
    '';
  const caseP = '<div class="caseBtns">' + [['caseUpper', 'Uppercase'], ['caseLower', 'Lowercase'], ['caseTitle', 'Title Case']].map(([c, l]) => '<button class="btn" data-cmd="' + c + '">' + l + '</button>').join('') + '</div>';
  if (isFont()) { sb.innerHTML = fontPaletteHTML(pal, transform, { dims, fit }); return; }
  sb.innerHTML = /* Handbuch: Dimensions, Fit Curve, Layers, Transformations zuerst; Eigenes danach */ '<div class="palScroll">' + pal('dims', 'Dimensions', dims) + pal('fit', 'Fit Curve', fit) + pal('layers', 'Layers', layers) + pal('transform', 'Transformations', transform) + (smartPaletteHTML() && app.settings.infoBox ? pal('smart', 'Smart Component', smartPaletteHTML()) : '') + (L && ((L.parts && L.parts.length) || app.font.glyphs.some((x) => /^_(corner|cap|segment|brush)\./.test(x.name))) ? pal('parts', 'Parts', partsPaletteHTML()) : '') + pal('anchors', 'Anchors', anchors) + pal('case', 'Change Case', caseP) + (() => { /* Kontext-Regler (CTX_PAL) sitzen fest am unteren Rand der Palette und erscheinen nur mit View › Show Info */ const pf = (id, t, b) => (CTX_PAL.has(id) && !app.settings.infoBox ? '' : pal(id, t, b)); const h = hooks.palettes.map((f) => f(pf)); const fix = h.filter((x) => [...CTX_PAL].some((c) => x.includes('data-pal="' + c + '"'))).sort((x, y) => (y.includes('data-pal="attributes"') ? 1 : 0) - (x.includes('data-pal="attributes"') ? 1 : 0)); /* Attributes zuerst (P-J06) */ return h.filter((x) => !fix.includes(x)).join('') + '</div>' + (fix.length ? '<div class="palCtx">' + fix.join('') + '</div>' : ''); })();
}
/* Handbuch „Show Info“: Kontext-Regler unten in der Palette (Stroke, Farb-Attribute, Komponente, Anker-Kontext) nur bei View › Show Info */
const CTX_PAL = new Set(['stroke', 'colors', 'component', 'anchorctx', 'attributes']);

// =============== Vorschau unten ===============
let pvHits = []; /* Doppelklick in der Vorschau öffnet die Glyphe (wie Glyphs) */
/* Fit Curve: aktuelle Grifflänge in % (Griff / Weg bis zum Schnittpunkt beider Griffe), wie Glyphs unter den Knöpfen */
function selTension() {
  const L = isEdit() && activeLayer(); if (!L || !app.sel.size) return ''; const vals = [];
  const X = (a, b, c, d) => { const r = [b[0] - a[0], b[1] - a[1]], q = [c[0] - d[0], c[1] - d[1]]; const den = r[0] * q[1] - r[1] * q[0]; if (Math.abs(den) < 1e-9) return null; const t = ((c[0] - a[0]) * q[1] - (c[1] - a[1]) * q[0]) / den; return [a[0] + r[0] * t, a[1] + r[1] * t]; };
  L.paths.forEach((P, ci) => { const n = P.pts.length; for (let i = 0; i < (P.closed ? n : n - 1); i++) { const j = (i + 1) % n; const A = P.pts[i], B = P.pts[j];
    const on = (app.sel.has('n:' + ci + ':' + i) && app.sel.has('n:' + ci + ':' + j)) || app.sel.has('h:' + ci + ':' + i + ':r') || app.sel.has('h:' + ci + ':' + j + ':l'); if (!on) continue;
    const curve = Math.hypot(A.r[0] - A.a[0], A.r[1] - A.a[1]) > 0.01 && Math.hypot(B.l[0] - B.a[0], B.l[1] - B.a[1]) > 0.01; if (!curve) continue;
    const m = X(A.a, A.r, B.a, B.l); if (!m) continue; const da = Math.hypot(m[0] - A.a[0], m[1] - A.a[1]), db = Math.hypot(m[0] - B.a[0], m[1] - B.a[1]); if (da < 0.01 || db < 0.01) continue;
    vals.push(Math.round(100 * Math.hypot(A.r[0] - A.a[0], A.r[1] - A.a[1]) / da), Math.round(100 * Math.hypot(B.l[0] - B.a[0], B.l[1] - B.a[1]) / db)); } });
  if (!vals.length) return ''; const lo = Math.min(...vals), hi = Math.max(...vals); return lo === hi ? lo + ' %' : lo + '–' + hi + ' %';
}
/* Preview Ascender/Descender (Glyphs-Parameter, Master oder Schrift): Höhe des Vorschaubereichs */
function previewProject() { const p = app.font.project; const a = cpOf('Preview Ascender'), d = cpOf('Preview Descender'); if (!(a > 0) && !(d < 0)) return p; return Object.assign(Object.create(p), a > 0 ? { ascender: a } : {}, d < 0 ? { descender: d } : {}); }
/* Fit Curve: Parameter „Fit Curve Panel Settings“ (Master oder Schrift, z. B. "56;75") gilt vor der eigenen Einstellung; Ändern im Panel schreibt ihn dann um */
function fitParam() { const p = app.font.project; const pm = (p.masters || []).find((m) => m.name === app.master); for (const l of [pm && pm.customParams, p.customParams]) { const x = (l || []).find((c) => c && c.name === 'Fit Curve Panel Settings' && !c.disabled); if (x) return x; } return null; }
export function fitRange() { const x = fitParam(); if (x) { const v = String(Array.isArray(x.value) ? x.value.join(';') : x.value).split(/[;,\s]+/).map(Number).filter((n) => !isNaN(n)); if (v.length >= 2) return [v[0], v[1]]; } return [app.settings.fitLo ?? 56, app.settings.fitHi ?? 75]; }
function setFitParam(k, v) { const x = fitParam(); if (!x) return false; const r = fitRange(); r[k] = v; x.value = r.join(';'); changed('font'); return true; }
function drawPreview() {
  if (!app.settings.preview || !isEdit()) return; const cv = $('#previewCanvas'); const w = cv.clientWidth, h = cv.clientHeight; const dpr = devicePixelRatio || 1; if (!w) return;
  cv.width = w * dpr; cv.height = h * dpr; const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); const PO = previewOpts(); ctx.fillStyle = PO.invert ? '#000' : '#fff'; ctx.fillRect(0, 0, w, h);
  const mode = app.settings.previewMode || 'line';
  $('#previewModes').innerHTML = PREVIEW_MODES.map(([k, l]) => '<button class="' + (k === mode ? 'on' : '') + '" data-pm="' + k + '">' + l + '</button>').join('');
  const t = curTab(); const p = previewProject(); const act = activeGlyphName();
  { const AI = act && allInstancesItems(); if (AI) { renderVfBar($('#previewStrip'), drawPreview); /* Show All Instances: aktive Glyphe je Instanz */
    const rs = AI.map((x) => ({ ...x, g: glyphAt(act, x.locs) })).filter((x) => x.g); const gap = 60; const tw = rs.reduce((a, x) => a + x.g.width + gap, -gap);
    const s0 = Math.min((PO.px || h * 0.5) / (p.ascender - p.descender), (w - 140) / Math.max(1, tw)); const ox = 110 + Math.max(0, (w - 126 - tw * s0) / 2), oy = h / 2 + (p.ascender + p.descender) / 2 * s0 - 6;
    ctx.save(); previewMirror(ctx, ox + tw * s0 / 2, h / 2); let x = 0; ctx.fillStyle = PO.invert ? '#fff' : '#17171a'; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'center';
    for (const r of rs) { ctx.beginPath(); for (const P of r.g.paths) tracePath(ctx, P, (q) => [ox + (q[0] + x) * s0, oy - q[1] * s0]); ctx.fillStyle = r.g.incompatible ? '#d23c3c' : PO.invert ? '#fff' : '#17171a'; ctx.fill('nonzero'); ctx.fillStyle = PO.invert ? '#9fb6dc' : '#6c7a92'; ctx.fillText(r.name, ox + (x + r.g.width / 2) * s0, h - 8); x += r.g.width + gap; }
    ctx.restore(); return; } }
  /* Glyphs 4: ganzer Text des Reiters in einer Zeile (Zeilenumbrüche werden Abstände), die aktive Glyphe in der Mitte */
  const LT = layout(t).filter((it) => it.nl || !it.missing); const lineNames = []; let actPos = -1;
  for (const it of LT) { if (it.nl) { if (lineNames.length && lineNames[lineNames.length - 1] !== '|') lineNames.push('|'); continue; } if (it.i === t.active) actPos = lineNames.filter((n) => n !== '|').length; lineNames.push(it.name); }
  const names = proofNames(app.font, act, app.master, mode, lineNames);
  const items = proofLayout(app.font, names, app.master);
  // Variable-Vorschau: Breiten und Umrisse an der gewählten Stelle des Designraums (Kerning vom aktiven Master)
  renderVfBar($('#previewStrip'), drawPreview); const vl = vfLoc();
  const pathsOf = (n) => { if (!vl) return app.font.flatPaths(n, app.master); const r = glyphAt(n, vl); return r ? r.paths : []; };
  if (vl) { let dx = 0; items.forEach((it, k) => { const r = glyphAt(it.name, vl); const nw = r ? r.width : it.w; it.x += dx; dx += nw - it.w; it.w = nw; }); }
  const s = (PO.px || h * 0.5) / (p.ascender - p.descender); renderPreviewOpts($('#previewStrip'), drawPreview, PO.px || h * 0.5); // Größe, Weiß auf Schwarz, Spiegeln (previewopts.js)
  const total = items.length ? (items[items.length - 1].x + items[items.length - 1].w) * s : 0;
  /* Ausrichtung: aktive Glyphe mittig („Always Center Active Glyph“, Rechtsklick); waagrecht ziehen verschiebt (t.pvPan) */
  const center = app.settings.pvCenter !== false; const key = t.active + '|' + names.length; if (center && t.pvKey !== key) { t.pvPan = 0; } t.pvKey = key;
  const ai = mode === 'line' ? (actPos >= 0 && items[actPos] && items[actPos].name === act ? items[actPos] : items.find((it) => it.name === act)) : items.find((it) => it.name === act);
  const base = ai ? w / 2 - (ai.x + ai.w / 2) * s : (total < w - 32 ? (w - total) / 2 : 16);
  const ox = base + (t.pvPan || 0), oy = h / 2 + (p.ascender + p.descender) / 2 * s;
  pvHits = items.map((it) => { const a = ox + it.x * s, b = ox + (it.x + it.w) * s; return PO.flipH ? { x0: w - b, x1: w - a, name: it.name } : { x0: a, x1: b, name: it.name }; });
  ctx.save(); previewMirror(ctx, w / 2, h / 2);
  if (!vl && drawLayeredMasters(ctx, items, (q, it) => [ox + (q[0] + it.x) * s, oy - q[1] * s], tracePath)) { ctx.restore(); return; } /* Farb-Achse: Master als Farbebenen (coloraxis.js) */
  const colored = new Set(); if (!vl && app.settings.previewColor !== false) for (const it of items) if (drawColorGlyph(ctx, app.font, it.name, app.master, (q) => [ox + (q[0] + it.x) * s, oy - q[1] * s], tracePath)) colored.add(it); /* Farbschrift farbig (colorfont.js) */
  ctx.beginPath(); for (const it of items) { if (colored.has(it)) continue; for (const P of pathsOf(it.name)) tracePath(ctx, P, (q) => [ox + (q[0] + it.x) * s, oy - q[1] * s]); } ctx.fillStyle = PO.invert ? '#fff' : '#17171a'; ctx.fill('nonzero');
  // aktuelle Glyphe in den Wörtern hervorheben
  if (mode !== 'line' && act) { ctx.beginPath(); for (const it of items) { if (it.name !== act) continue; for (const P of pathsOf(it.name)) tracePath(ctx, P, (q) => [ox + (q[0] + it.x) * s, oy - q[1] * s]); } ctx.fillStyle = PO.invert ? '#7fa8ff' : '#2f6fdf'; ctx.fill('nonzero'); }
  ctx.restore();
}

// =============== Bearbeiten-Befehle ===============
export function selNodes() { const out = []; for (const k of app.sel) { const s = k.split(':'); if (s[0] === 'n') out.push([+s[1], +s[2]]); } return out; }
function selPathIdx() { const set = new Set(); for (const k of app.sel) { const s = k.split(':'); if (s[0] === 'n' || s[0] === 'h') set.add(+s[1]); } return [...set]; }
function nudge(dx, dy) { editLayer('Move', (L) => { moveSelection(L, clone(L), [dx, dy], false); }); }
function deleteSel() {
  editLayer('Delete', (L) => {
    let drawCont = null; const byPath = new Map(); for (const [ci, i] of selNodes()) { if (!byPath.has(ci)) byPath.set(ci, []); byPath.get(ci).push(i); }
    const removePaths = [];
    for (const [ci, idx] of byPath) { const P = L.paths[ci]; if (idx.length >= P.pts.length) { removePaths.push(ci); continue; } idx.sort((a, b) => b - a).forEach((i) => deleteNode(P, i)); if ((P.pts.length < 2 && !(app.tool === 'draw' && !P.closed && P.pts.length === 1)) || (P.closed && P.pts.length === 2 && P.pts.every((q) => q.l[0] === q.a[0] && q.l[1] === q.a[1] && q.r[0] === q.a[0] && q.r[1] === q.a[1]))) removePaths.push(ci); /* HS3-078: kein flächenloser „Pfad“ aus zwei Punkten */ else if (app.tool === 'draw' && !P.closed) drawCont = [ci, P.pts.length - 1]; } /* Handbuch: Entf beim Zeichnen nimmt den letzten Punkt weg, man zeichnet weiter */
    // Griffe allein gewählt: Griff zurückziehen (Kurve → Gerade)
    for (const k of app.sel) { const s = k.split(':'); if (s[0] === 'h' && !byPath.has(+s[1])) { /* Handbuch: Griff löschen macht das Segment zur Geraden (beide Griffe weg) */ const P = L.paths[+s[1]], i = +s[2], n = P.pts.length, q = P.pts[i]; const j = s[3] === 'r' ? (i + 1) % n : (i - 1 + n) % n, o = P.pts[j]; q[s[3]] = q.a.slice(); if (o && (P.closed || (s[3] === 'r' ? i < n - 1 : i > 0))) { o[s[3] === 'r' ? 'l' : 'r'] = o.a.slice(); o.smooth = false; } q.smooth = false; } }
    removePaths.sort((a, b) => b - a).forEach((ci) => L.paths.splice(ci, 1));
    const an = [...app.sel].filter((k) => k[0] === 'a').map((k) => +k.split(':')[1]).sort((a, b) => b - a); an.forEach((k) => L.anchors.splice(k, 1));
    const co = [...app.sel].filter((k) => k[0] === 'k').map((k) => +k.split(':')[1]).sort((a, b) => b - a); co.forEach((k) => L.components.splice(k, 1));
    const gu = [...app.sel].filter((k) => k[0] === 'g').map((k) => +k.split(':')[1]).sort((a, b) => b - a); gu.forEach((k) => L.guides.splice(k, 1)); if (L.guides && !L.guides.length) delete L.guides;
    app.sel.clear();
    if (drawCont) { const ci = drawCont[0] - removePaths.filter((r) => r < drawCont[0]).length; app.sel.add('n:' + ci + ':' + drawCont[1]); }
  });
}
let clip = null;
function partRuns(Pp, ci) {
  const n = Pp.pts.length; const on = (i) => app.sel.has('n:' + ci + ':' + ((i % n + n) % n)); if (n < 2 || Pp.pts.every((_, i) => on(i))) return [];
  const runs = []; const start = Pp.closed ? Pp.pts.findIndex((_, i) => !on(i)) : 0;
  let cur = []; for (let k = 1; k <= n; k++) { const i = Pp.closed ? (start + k) % n : k - 1; if (on(i)) cur.push(i); else { if (cur.length >= 2) runs.push(cur); cur = []; } if (!Pp.closed && k === n && cur.length >= 2) runs.push(cur); }
  return runs;
}
function copySel(cut, silent) {
  if (isEdit() && app.tool === 'text') { textClip(cut); return; } /* Handbuch: im Textmodus wirken Kopieren/Einfügen auf den Text */
  const L = activeLayer(); if (!L) return;
  if (cut && !app.sel.size) { toast('Nothing selected to cut.', 'info', 1500); return; } /* wie Glyphs: ohne Auswahl nichts ausschneiden */
  const paths = selPathIdx().filter((ci) => L.paths[ci].pts.every((_, i) => app.sel.has('n:' + ci + ':' + i))).map((ci) => clone(L.paths[ci]));
  /* HS3-088/089 Handbuch: auch Teilauswahlen (Segmente, Teilpfade) kopieren – als offene Pfade aus je mindestens zwei aufeinanderfolgenden Punkten */
  L.paths.forEach((Pp, ci) => { for (const run of partRuns(Pp, ci)) { const pts = run.map((i) => clone(Pp.pts[i])); pts[0].l = pts[0].a.slice(); pts[pts.length - 1].r = pts[pts.length - 1].a.slice(); pts[0].smooth = false; pts[pts.length - 1].smooth = false; const np = { ...clone({ ...Pp, pts: [] }), pts, closed: false }; delete np.locked; paths.push(np); } });
  const all = !app.sel.size; const data = { paths: all ? clone(L.paths) : paths, components: all ? clone(L.components) : [...app.sel].filter((k) => k[0] === 'k').map((k) => clone(L.components[+k.split(':')[1]])), anchors: all ? clone(L.anchors) : [...app.sel].filter((k) => k[0] === 'a').map((k) => clone(L.anchors[+k.split(':')[1]])) };
  clip = data; try { navigator.clipboard && navigator.clipboard.writeText(JSON.stringify({ flyfont: 1, ...data })); } catch (e) { /* */ }
  if (!silent) toast((data.paths.length + data.components.length + data.anchors.length) + ' Element(e) kopiert.', 'ok', 1500);
  if (cut) { if (all) editLayer('Cut', (L2) => { L2.paths = []; L2.components = []; L2.anchors = []; }); else deleteSel(); }
}
let textClipBuf = '';
function namesToText(ns) { return ns.map((n) => { if (n === '\n') return '\n'; const g = app.font.glyph(n); return g && g.unicode != null ? String.fromCodePoint(g.unicode) : '/' + n + ' '; }).join(''); }
/* Handbuch: beim Öffnen kommen die gespeicherten Edit-Reiter (DisplayStrings / UIState.plist) wieder; die Übersicht bleibt vorne */
window.addEventListener('ff-fontloaded', () => { const f = app.font; if (!f || !Array.isArray(f.displayStrings) || !f.displayStrings.length || app.settings.restoreTabs === false) return;
  try { for (const s of f.displayStrings.slice(0, 50)) { const text = textToNames(String(s)); if (text.length) app.tabs.push({ type: 'edit', text, active: 0, cursor: text.length, view: null }); } if (app.tabs.length > 1) changed('tabs'); } catch (e) { console.warn(e); } });
function textToNames(str) { const out = []; const re = /\/([A-Za-z0-9_.\-]+) ?|([\s\S])/gu; let m; while ((m = re.exec(str))) { if (m[1] && app.font.glyph(m[1])) { out.push(m[1]); continue; } const ch = m[2] != null ? m[2] : m[0]; if (ch === '\r') continue; if (ch === '\n') { out.push('\n'); continue; } for (const c of ch) { const cp = c.codePointAt(0); const g = app.font.glyphs.find((x) => x.unicode === cp || (x.moreUnicodes || []).includes(cp)); if (g) out.push(g.name); } } return out; }
function textClip(cut) { const t = curTab(); const rg = textRange(t); if (!rg) { toast('Select text first (Shift+Arrow keys).', 'info', 1500); return; } const s2 = namesToText(t.text.slice(rg[0], rg[1])); textClipBuf = s2; try { navigator.clipboard && navigator.clipboard.writeText(s2); } catch (e) { /* */ } if (cut) { t.text.splice(rg[0], rg[1] - rg[0]); t.cursor = rg[0]; t.selA = null; changed('text'); } }
async function paste() {
  if (isEdit() && app.tool === 'text') { let t = ''; try { t = navigator.clipboard ? await navigator.clipboard.readText() : ''; } catch (e) { /* */ } if (!t) t = textClipBuf; if (t && !/^\{"flyfont"/.test(t)) { insertText(textToNames(t)); return; } }
  let data = clip; try { const t = navigator.clipboard && await navigator.clipboard.readText(); const j = t && JSON.parse(t); if (j && j.flyfont) data = j; } catch (e) { /* */ }
  if (!data || !hasGlyph()) { toast('Nothing to paste.', 'warn'); return; }
  editLayer('Paste', (L) => {
    app.sel.clear(); for (const P of data.paths || []) { L.paths.push(clone(P)); const ci = L.paths.length - 1; P.pts.forEach((_, i) => app.sel.add('n:' + ci + ':' + i)); }
    for (const c of data.components || []) { L.components.push(clone(c)); app.sel.add('k:' + (L.components.length - 1)); }
    for (const a of data.anchors || []) { if (!L.anchors.some((x) => x.name === a.name)) { L.anchors.push(clone(a)); app.sel.add('a:' + (L.anchors.length - 1)); } }
  });
}
// wie Glyphs: Strg+A wählt zuerst Pfade (und Anker), ein zweites Strg+A auch die Komponenten
function pathOffE(P, ci) { return !!P.locked || (pathFocus.set != null && pathFocus.glyph === activeGlyphName() && !pathFocus.set.has(ci)); }
function selectAllEdit() { if (app.tool === 'text') { textSelectAll(); return; } const L = activeLayer(); if (!L) return; const first = new Set(); L.paths.forEach((P, ci) => !pathOffE(P, ci) && P.pts.forEach((_, i) => first.add('n:' + ci + ':' + i)));
  /* wie Glyphs: erst alle Pfade, beim zweiten Mal auch Anker und Komponenten */
  const had = first.size && [...first].every((k) => app.sel.has(k)); app.sel = new Set(first); if (!first.size || had) { L.anchors.forEach((_, k) => app.sel.add('a:' + k)); L.components.forEach((_, k) => app.sel.add('k:' + k)); } changed('sel'); }
// Ganze Pfade der Auswahl (oder alles, wenn nichts gewählt) transformieren
function transformSel(label, fn) {
  if (isFont()) return transformFonts(label, fn, originOf); /* Übersicht: alle gewählten Glyphen (fontpal.js) */
  editLayer(label, (L) => {
    const whole = !app.sel.size && !imageSelected(L); const si = whole ? null : selectionInfo();
    const b = whole ? pathsBounds(app.font.flatPaths(activeGlyphName(), app.master)) : (si && { xMin: si.x0, xMax: si.x1, yMin: si.y0, yMax: si.y1 }) || extrasBounds(L); if (!b) return;
    const c = originOf(b);
    const nodeSel = new Set(selNodes().map((x) => x.join(':')));
    const tp = (p) => fn(p, c, b);
    L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { if (whole || nodeSel.has(ci + ':' + i)) { q.a = tp(q.a); q.l = tp(q.l); q.r = tp(q.r); } else { for (const s of ['l', 'r']) if (app.sel.has('h:' + ci + ':' + i + ':' + s)) q[s] = tp(q[s]); } }));
    L.anchors.forEach((a, k) => { if (whole || app.sel.has('a:' + k)) { const p = tp([a.x, a.y]); a.x = Math.round(p[0]); a.y = Math.round(p[1]); } });
    L.components.forEach((co, k) => { if (whole || app.sel.has('k:' + k)) transformComponent(co, tp); }); // auch Spiegeln/Drehen/Schrägstellen der Komponente selbst (pathplus.js)
    transformExtras(L, tp); /* gewählte Hilfslinien und Bild (torigin.js) */
    for (const P of L.paths) for (const q of P.pts) for (const s of ['a', 'l', 'r']) q[s] = [Math.round(q[s][0] * 100) / 100, Math.round(q[s][1] * 100) / 100];
  });
}
function scaleSelection(L, sx, sy, origin) { const nodeSel = new Set(selNodes().map((x) => x.join(':'))); const f = (p) => [origin[0] + (p[0] - origin[0]) * sx, origin[1] + (p[1] - origin[1]) * sy]; L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { if (nodeSel.has(ci + ':' + i)) { q.a = f(q.a); q.l = f(q.l); q.r = f(q.r); } })); }
function flipDir(label, axis) { undoGroup(label, () => flipDir0(label, axis)); } /* Bedien-Abgleich P-E09: ein Spiegeln = ein Rückgängig-Schritt */
function flipDir0(label, axis) { transformSel(label, (p, c) => (axis === 'x' ? [2 * c[0] - p[0], p[1]] : [p[0], 2 * c[1] - p[1]])); if (isFont()) return; editLayer('Direction', (L) => { const cis = app.sel.size ? selPathIdx() : imageSelected(L) ? [] : L.paths.map((_, i) => i); for (const ci of cis) L.paths[ci] = GW.reverseContour ? reverseP(L.paths[ci]) : L.paths[ci]; if (GW.reverseContour) remapPartsReversed(L, cis, axis === 'x' ? 0 : 1); }); }
function reverseP(P) { const pts = P.pts.slice().reverse().map((q) => ({ a: q.a, l: q.r, r: q.l, smooth: q.smooth })); if (P.closed && pts.length) pts.unshift(pts.pop()); return { ...P, pts }; }
function rotate(deg) { const r = deg * Math.PI / 180, co = Math.cos(r), si = Math.sin(r); transformSel('Rotate', (p, c) => [c[0] + (p[0] - c[0]) * co - (p[1] - c[1]) * si, c[1] + (p[0] - c[0]) * si + (p[1] - c[1]) * co]); }
function align(mode) {
  const L = activeLayer(); if (!L) return; const si = selectionInfo();
  if (!si) return toast('Please select something first.', 'warn');
  // Wie Glyphs: ganze Pfade, Komponenten und Anker werden als Ganzes an die gemeinsame Kante/Mitte geschoben; nur einzelne Punkte (Teilauswahl eines Pfads) richten sich Punkt für Punkt aus
  const V = mode === 'cy' || mode === 'top' || mode === 'bottom';
  const target = mode === 'left' ? si.x0 : mode === 'right' ? si.x1 : mode === 'cx' ? (si.x0 + si.x1) / 2 : mode === 'top' ? si.y1 : mode === 'bottom' ? si.y0 : (si.y0 + si.y1) / 2;
  const ref = (b) => (mode === 'left' ? b.x0 : mode === 'right' ? b.x1 : mode === 'cx' ? (b.x0 + b.x1) / 2 : mode === 'top' ? b.y1 : mode === 'bottom' ? b.y0 : (b.y0 + b.y1) / 2);
  const bOf = (pts) => { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; };
  const byPath = new Map(); const comps = [], anchors = [];
  for (const k of app.sel) { const s = k.split(':'); if (s[0] === 'n') { if (!byPath.has(+s[1])) byPath.set(+s[1], []); byPath.get(+s[1]).push(+s[2]); } else if (s[0] === 'k') comps.push(+s[1]); else if (s[0] === 'a') anchors.push(+s[1]); }
  const whole = [...byPath].filter(([ci, is]) => L.paths[ci] && is.length === L.paths[ci].pts.length).map(([ci]) => ci);
  const loose = [...byPath].filter(([ci]) => !whole.includes(ci));
  const objects = whole.length + comps.length + anchors.length;
  editLayer('Align', (L2) => {
    const mv = (q, d) => { q.a = add(q.a, d); q.l = add(q.l, d); q.r = add(q.r, d); };
    const delta = (b) => { const r = ref(b); return V ? [0, Math.round(target - r)] : [Math.round(target - r), 0]; };
    if (objects >= 1 && (objects > 1 || loose.length)) {
      for (const ci of whole) { const P = L2.paths[ci]; const d = delta(pathsBounds([P]) ? (() => { const b = pathsBounds([P]); return { x0: b.xMin, x1: b.xMax, y0: b.yMin, y1: b.yMax }; })() : bOf(P.pts.map((q) => q.a))); P.pts.forEach((q) => mv(q, d)); }
      for (const ki of comps) { const c = L2.components[ki]; const b = pathsBounds(compPaths(c)); if (!b) continue; const d = delta({ x0: b.xMin, x1: b.xMax, y0: b.yMin, y1: b.yMax }); c.x = (c.x || 0) + d[0]; c.y = (c.y || 0) + d[1]; }
      for (const ai of anchors) { const a = L2.anchors[ai]; const d = delta({ x0: a.x, x1: a.x, y0: a.y, y1: a.y }); a.x += d[0]; a.y += d[1]; }
    }
    for (const [ci, is] of loose) for (const i of is) { const q = L2.paths[ci].pts[i]; const d = V ? [0, target - q.a[1]] : [target - q.a[0], 0]; mv(q, d); }
    if (objects === 1 && !loose.length) toast('Select at least two objects (paths, components or anchors) to align them.', 'info', 2500);
  });
}
function toggleSmooth() { editLayer('Toggle Corner / Smooth', (L) => { for (const [ci, i] of selNodes()) { const P = L.paths[ci]; const q = P.pts[i]; q.smooth = !q.smooth; if (!q.smooth) continue;
  const n = P.pts.length; const prev = P.closed || i > 0 ? P.pts[(i - 1 + n) % n] : null, next = P.closed || i < n - 1 ? P.pts[(i + 1) % n] : null;
  const hasL = !same(q.l, q.a), hasR = !same(q.r, q.a);
  if (hasL && hasR) { const d = sub(q.r, q.l); const l = len(d) || 1; const u = mul(d, 1 / l); q.r = add(q.a, mul(u, len(sub(q.r, q.a)))); q.l = sub(q.a, mul(u, len(sub(q.l, q.a)))); }
  else if (!hasL && !hasR && prev && next) { // Ecke zwischen zwei Geraden → Rundung: Griffe entlang der Tangente
    const d = sub(next.a, prev.a); const l = len(d) || 1; const u = mul(d, 1 / l); q.l = sub(q.a, mul(u, len(sub(q.a, prev.a)) * 0.4)); q.r = add(q.a, mul(u, len(sub(next.a, q.a)) * 0.4)); }
  else if (hasL !== hasR) { const h = hasL ? q.l : q.r; const other = hasL ? next : prev; if (!other) continue; const d = sub(q.a, h); const l = len(d) || 1; const k = len(sub(other.a, q.a)) * 0.4; const np = add(q.a, mul(d, k / l)); if (hasL) q.r = np; else q.l = np; }
} }); }
function setStart() { editLayer('Set Start Point', (L) => { const s = selNodes(); if (!s.length) return; const [ci, i] = s[0]; const P = L.paths[ci]; if (!P.closed) return; P.pts = P.pts.slice(i).concat(P.pts.slice(0, i)); app.sel.clear(); app.sel.add('n:' + ci + ':0'); }); }
// ---- Pfade verbinden/schließen/Ecken öffnen (Kontextmenü wie Glyphs) ----
function openEnds() { const L = activeLayer(); if (!L) return []; return selNodes().filter(([ci, i]) => { const P = L.paths[ci]; return P && !P.closed && P.pts.length > 0 && (i === 0 || i === P.pts.length - 1); }); }
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5;
function mergeEnds(P) { // gleicher Anfangs- und Endpunkt nach dem Schließen: zu einem Knoten machen
  const n = P.pts.length; if (n > 1 && near(P.pts[0].a, P.pts[n - 1].a)) { const last = P.pts.pop(); P.pts[0].l = last.l; }
}
function revPath(P) { P.pts.reverse(); for (const q of P.pts) { const t = q.l; q.l = q.r; q.r = t; } }
function connectNodes() {
  const ends = openEnds(); if (ends.length !== 2) return;
  editLayer('Connect Nodes', (L) => {
    const [[c1, i1], [c2, i2]] = ends;
    if (c1 === c2) { const P = L.paths[c1]; P.closed = true; mergeEnds(P); app.sel.clear(); app.sel.add('n:' + c1 + ':0'); return; }
    const A = L.paths[c1], B = L.paths[c2]; if (i1 === 0 && A.pts.length > 1) revPath(A); if (i2 !== 0) revPath(B);
    const a = A.pts[A.pts.length - 1], b = B.pts[0]; let pts = A.pts.concat(B.pts);
    if (near(a.a, b.a)) { a.r = b.r; pts = A.pts.concat(B.pts.slice(1)); }
    A.pts = pts; L.paths.splice(c2, 1); const ci = c2 < c1 ? c1 - 1 : c1; app.sel.clear(); app.sel.add('n:' + ci + ':' + (A.pts.length - B.pts.length + (near(a.a, b.a) ? 0 : 0)));
  });
}
function closePaths() {
  editLayer('Close Open Paths', (L) => { const only = new Set(selPathIdx()); L.paths.forEach((P, ci) => { if (P.closed || (only.size && !only.has(ci)) || P.pts.length < 2) return; P.closed = true; mergeEnds(P); }); app.sel.clear(); });
}
const unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
function tangents(P, i) { // Richtung hinein und heraus am Knoten i
  const n = P.pts.length, q = P.pts[i], pv = P.pts[(i - 1 + n) % n], nx = P.pts[(i + 1) % n];
  const inFrom = !near(q.l, q.a) ? q.l : !near(pv.r, q.a) ? pv.r : pv.a; const outTo = !near(q.r, q.a) ? q.r : !near(nx.l, q.a) ? nx.l : nx.a;
  return { din: unit([q.a[0] - inFrom[0], q.a[1] - inFrom[1]]), dout: unit([outTo[0] - q.a[0], outTo[1] - q.a[1]]) };
}
function openCorner() {
  editLayer('Open Corner', (L) => {
    const d = Math.max(10, Math.round((+app.font.project.upm || 1000) * 0.03)); const todo = selNodes().filter(([ci, i]) => L.paths[ci] && L.paths[ci].closed && !L.paths[ci].pts[i].smooth).sort((x, y) => y[0] - x[0] || y[1] - x[1]);
    app.sel.clear();
    for (const [ci, i] of todo) {
      const P = L.paths[ci], q = P.pts[i], { din, dout } = tangents(P, i); const sh = (p, v, k) => [Math.round(p[0] + v[0] * k), Math.round(p[1] + v[1] * k)];
      const A = { a: sh(q.a, din, d), l: sh(q.l, din, d), r: null, smooth: false }; A.r = A.a.slice();
      const B = { a: sh(q.a, dout, -d), l: null, r: sh(q.r, dout, -d), smooth: false }; B.l = B.a.slice();
      P.pts.splice(i, 1, A, B); app.sel.add('n:' + ci + ':' + i); app.sel.add('n:' + ci + ':' + (i + 1));
    }
  });
}
function reconnectNodes(label) {
  editLayer(typeof label === 'string' ? label : 'Reconnect Nodes', (L) => {
    const byPath = new Map(); for (const [ci, i] of selNodes()) { if (!byPath.has(ci)) byPath.set(ci, []); byPath.get(ci).push(i); }
    app.sel.clear();
    for (const [ci, idx] of byPath) {
      const P = L.paths[ci]; const n = P.pts.length; const set = new Set(idx); const pairs = [];
      for (const i of [...set].sort((a, b) => b - a)) { const j = (i + 1) % n; if (set.has(j) && (P.closed || j > i)) pairs.push(i); }
      for (const i of pairs.sort((a, b) => b - a)) {
        const j = (i + 1) % P.pts.length, A = P.pts[i], B = P.pts[j]; const din = tangents(P, i).din, dout = tangents(P, j).dout;
        const den = din[0] * dout[1] - din[1] * dout[0]; if (Math.abs(den) < 1e-6) continue;
        const t = ((B.a[0] - A.a[0]) * dout[1] - (B.a[1] - A.a[1]) * dout[0]) / den; const X = [Math.round(A.a[0] + din[0] * t), Math.round(A.a[1] + din[1] * t)];
        const N = { a: X, l: [A.l[0] + X[0] - A.a[0], A.l[1] + X[1] - A.a[1]], r: [B.r[0] + X[0] - B.a[0], B.r[1] + X[1] - B.a[1]], smooth: false };
        if (near(A.l, A.a)) N.l = X.slice(); if (near(B.r, B.a)) N.r = X.slice();
        if (j === 0) { P.pts.splice(i, 1, N); P.pts.shift(); app.sel.add('n:' + ci + ':' + (i - 1)); } else { P.pts.splice(i, 2, N); app.sel.add('n:' + ci + ':' + i); }
      }
    }
  });
}
// ---- Hilfslinien ----
function addGuide(global) {
  if (global === true) { /* Handbuch: Alt im Kontextmenü = „Add Global Guide“ (gilt im ganzen Master) */ const L0 = activeLayer(); if (!L0) return; const s = selNodes().map(([ci, i]) => L0.paths[ci] && L0.paths[ci].pts[i]).filter(Boolean); let g;
    if (s.length >= 2) { const a = s[0].a, b = s[s.length - 1].a; g = { x: Math.round((a[0] + b[0]) / 2), y: Math.round((a[1] + b[1]) / 2), angle: Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI * 1000) / 1000 }; } else if (s.length === 1) g = { x: Math.round(s[0].a[0]), y: Math.round(s[0].a[1]), angle: 0 }; else { const p = ctxPoint() || [Math.round(L0.width / 2), Math.round((+app.font.project.xHeight || 500) / 2)]; g = { x: Math.round(p[0]), y: Math.round(p[1]), angle: 0 }; }
    if (g.angle < 0) g.angle += 180; if (g.angle >= 180) g.angle -= 180;
    editFont('Add Global Guide', () => { const P = app.font.project; P.masterGuides = P.masterGuides || {}; (P.masterGuides[app.master] = P.masterGuides[app.master] || []).push(g); }); return; }
  editLayer('Add Guide', (L) => {
    const s = selNodes().map(([ci, i]) => L.paths[ci] && L.paths[ci].pts[i]).filter(Boolean); let g;
    if (s.length >= 2) { const a = s[0].a, b = s[s.length - 1].a; g = { x: Math.round((a[0] + b[0]) / 2), y: Math.round((a[1] + b[1]) / 2), angle: Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI * 1000) / 1000 }; }
    else if (s.length === 1) g = { x: Math.round(s[0].a[0]), y: Math.round(s[0].a[1]), angle: 0 };
    else { const p = ctxPoint() || [Math.round(L.width / 2), Math.round((+app.font.project.xHeight || 500) / 2)]; g = { x: Math.round(p[0]), y: Math.round(p[1]), angle: 0 }; }
    if (g.angle < 0) g.angle += 180; if (g.angle >= 180) g.angle -= 180;
    (L.guides = L.guides || []).push(g); app.sel.clear(); app.sel.add('g:' + (L.guides.length - 1));
  });
}
window.addEventListener('ff-guide-edit', async (e) => {
  const L = activeLayer(); const gd = L && L.guides && L.guides[e.detail.k]; if (!gd) return;
  const r = await dialog('Guide', '<div class="dlgGrid"><label>X <input type="number" id="gdX" value="' + gd.x + '"></label><label>Y <input type="number" id="gdY" value="' + gd.y + '"></label><label>Angle <input type="number" id="gdA" value="' + (gd.angle || 0) + '"></label><label>Name <input type="text" id="gdN" value="' + esc(gd.name || '') + '"></label><label><input type="checkbox" id="gdL"' + (gd.locked ? ' checked' : '') + '> Locked</label><label><input type="checkbox" id="gdLA"' + (gd.lockAngle ? ' checked' : '') + '> Lock angle</label><label title="Which sidebearing the guide follows when the width changes">Relative to <select id="gdO">' + [['', 'Left sidebearing'], ['center', 'Both sidebearings'], ['right', 'Right sidebearing']].map(([v, l]) => '<option value="' + v + '"' + ((gd.align || '') === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label><label><input type="checkbox" id="gdM"' + (gd.measure ? ' checked' : '') + '> Show Measurements</label></div>', [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; const x = +$('#gdX').value, y = +$('#gdY').value, a = +$('#gdA').value, nm = $('#gdN').value.trim(), lk = $('#gdL').checked, ms = $('#gdM').checked, la = $('#gdLA').checked, al = $('#gdO').value;
  editLayer('Edit Guide', (L2) => { const g2 = L2.guides[e.detail.k]; if (!isNaN(x)) g2.x = x; if (!isNaN(y)) g2.y = y; if (!isNaN(a)) g2.angle = ((a % 180) + 180) % 180; if (la) g2.lockAngle = true; else delete g2.lockAngle; if (al) g2.align = al; else delete g2.align; if (nm) g2.name = nm; else delete g2.name; if (lk) g2.locked = true; else delete g2.locked; if (ms) g2.measure = true; else delete g2.measure; }); if (lk) { app.sel.delete('g:' + e.detail.k); changed('sel'); }
});
window.addEventListener('ff-anchor-rename', async (e) => { renameAnchorInline(e.detail.k); return; /* Glyphs 4: Name direkt auf der Fläche */
  const L = activeLayer(); const a = L && L.anchors[e.detail.k]; if (!a) return;
  const r = await dialog('Rename Anchor', '<label>Name <input type="text" id="anN" value="' + esc(a.name) + '" spellcheck="false"></label>', [{ label: 'Cancel' }, { label: 'Rename', primary: true, value: 'ok' }]);
  const nm = r === 'ok' ? $('#anN').value.trim() : ''; if (!nm || nm === a.name) return;
  if (L.anchors.some((x, i) => i !== e.detail.k && x.name === nm)) return toast('There is already an anchor “' + nm + '”.', 'warn');
  editLayer('Rename Anchor', (L2) => { L2.anchors[e.detail.k].name = nm; });
});
window.addEventListener('ff-guide-rot', (e) => { editLayer('Rotate Guide', (L2) => { const g2 = L2.guides && L2.guides[e.detail.k]; if (g2 && !g2.lockAngle) g2.angle = (((+g2.angle || 0) + 90) % 180 + 180) % 180; }); });
const selGuide = () => { const k = [...app.sel].find((x) => x.startsWith('g:')); return k ? +k.split(':')[1] : -1; };
function guideFlag(f, title) { const k = selGuide(); if (k < 0) return; editLayer(title, (L2) => { const g2 = L2.guides[k]; if (!g2) return; if (g2[f]) delete g2[f]; else g2[f] = true; }); if (f === 'locked') { app.sel.delete('g:' + k); changed('sel'); } }
// ---- Pfeiltasten wie Glyphs (⌘ = Strg, ⌥ = Alt, ⌃ = Alt) ----
// ohne Auswahl: Alt = LSB, Strg = RSB, Strg+Alt = Umriss in der Breite verschieben (Textwerkzeug: Kerning am Cursor)
// mit Auswahl: Strg = 100er-Schritte, Strg+Alt = Nudge (Nachbargriffe passen sich an), Alt = Griffe in ihrer Richtung / Punkte ohne Griffe
function arrowKey(e) {
  const k = e.key, H = k === 'ArrowLeft' || k === 'ArrowRight', dir = k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0, vdir = k === 'ArrowUp' ? 1 : k === 'ArrowDown' ? -1 : 0;
  const step = e.shiftKey ? (+app.font.project.shiftStep || 10) : 1; const hasSel = app.sel.size > 0 && app.tool !== 'text';
  if (hasSel) {
    if (e.ctrlKey && e.altKey) { nudgeSel(dir * step, vdir * step, 'nudge'); return true; }
    if (e.altKey && !e.ctrlKey) { nudgeSel(dir * step, vdir * step, 'alt'); return true; }
    return false; // Strg allein: 100er-Schritte (unten)
  }
  if (!H || !hasGlyph()) return false;
  const name = activeGlyphName(); if (!name) return false;
  if (e.ctrlKey && e.altKey && app.tool === 'text' && curTab().kern === false) { toast('Kerning is off in this tab (button at the bottom).', 'info', 1800); return true; }
  if (!(e.ctrlKey && e.altKey) && (e.altKey || e.ctrlKey) && curTab().kern === 'locked') { toast('Kerning is locked in this tab: spacing shortcuts are off (button at the bottom).', 'info', 2000); return true; }
  if (e.ctrlKey && e.altKey && app.tool === 'text' && e.getModifierState && e.getModifierState('AltGraph')) { const t = curTab(); const c = t.cursor ?? 0; const a = nameAt(t, c), b = nameAt(t, c + 1); if (a && b && a !== '\n' && b !== '\n') adjustKern(a, b, dir * step); return true; } /* Handbuch ⌥⌘ = rechtes Paar (aktuelle + rechte Glyphe), → erhöht. Windows: AltGr (rechts auf der Tastatur) = rechtes Paar, Strg+Alt (links) = linkes Paar – wie Glyphs' Merkhilfe „links/rechts auf der Tastatur“ */
  if (e.ctrlKey && e.altKey && app.tool === 'text') { const t = curTab(); const c = t.cursor ?? 0; const a = nameAt(t, c - 1), b = nameAt(t, c); if (a && b && a !== '\n' && b !== '\n') adjustKern(a, b, -dir * step); return true; } /* Handbuch: ← erhöht, → verringert (linke Seite) */
  const L = activeLayer(); if (!L) return false; const bb = app.font.bounds(name, app.master);
  if (!L.paths.length && L.components.length && isAutoAligned(L, L.components[0])) { /* HS3-139: auch Strg+Alt (Umriss verschieben) nicht */ toast('Automatically aligned: the spacing comes from the base glyph. Type =+10 or =-10 into LSB/RSB, or turn off automatic alignment.', 'info', 3500); return true; } /* HS3-139 Handbuch: automatisch Ausgerichtetes nicht frei verschieben */
  if (e.ctrlKey && e.altKey) { editLayer('Shift Outline', (L2) => { shiftAll(L2, dir * step, 0); }); return true; }
  if (!bb) { if (e.ctrlKey) { editLayer('Width', (L2) => { L2.width = Math.max(0, L2.width + dir * step); }); return true; } return false; }
  if (e.altKey) { editLayer('Left Sidebearing', () => applyMetricValue(app.font, name, app.master, 'lsb', bb.xMin - dir * step)); return true; }
  if (e.ctrlKey) { editLayer('Right Sidebearing', () => applyMetricValue(app.font, name, app.master, 'rsb', L.width - bb.xMax + dir * step)); return true; }
  return false;
}
function nudgeSel(dx, dy, mode) {
  editLayer(mode === 'nudge' ? 'Nudge' : 'Move', (L) => {
    if (mode === 'nudge') {
      const paths = L.paths.map((P, ci) => ({ closed: P.closed, pts: P.pts.map((q, i) => { const n = app.sel.has('n:' + ci + ':' + i), hl = app.sel.has('h:' + ci + ':' + i + ':l'), hr = app.sel.has('h:' + ci + ':' + i + ':r'); return { a: q.a.slice(), l: q.l.slice(), r: q.r.slice(), smooth: q.smooth, sel: n ? 'a' : hl && hr ? 'lr' : hl ? 'l' : hr ? 'r' : '' }; }) }));
      const res = peMove(paths, { dx, dy, mode: 'nudge', grid: gridStep() });
      res.paths.forEach((P, ci) => P.pts.forEach((q, i) => { const o = L.paths[ci].pts[i]; o.a = q.a; o.l = q.l; o.r = q.r; }));
      const rest = new Set([...app.sel].filter((k) => k[0] !== 'n' && k[0] !== 'h')); if (rest.size) { const keep = app.sel; app.sel = rest; moveSelection(L, clone(L), [dx, dy], false); app.sel = keep; }
      return;
    }
    // Alt: Griffe nur länger/kürzer in ihrer Richtung, Punkte ohne ihre Griffe
    for (const key of app.sel) { const s2 = key.split(':'); const P = L.paths[+s2[1]]; if (!P) continue; const q = P.pts[+s2[2]]; if (!q) continue;
      if (s2[0] === 'h') { const h = s2[3]; let v = [q[h][0] - q.a[0], q[h][1] - q.a[1]], len = Math.hypot(v[0], v[1]);
        if (len < 1e-6) { const o = h === 'l' ? 'r' : 'l'; const w = [q.a[0] - q[o][0], q.a[1] - q[o][1]]; const lw = Math.hypot(w[0], w[1]); if (lw < 1e-6) { q[h] = [q[h][0] + dx, q[h][1] + dy]; continue; } v = w; len = 0; const u = [w[0] / lw, w[1] / lw]; const sp = dx * u[0] + dy * u[1]; q[h] = [q.a[0] + u[0] * Math.max(0, sp), q.a[1] + u[1] * Math.max(0, sp)]; continue; }
        const u = [v[0] / len, v[1] / len]; const sp = dx * u[0] + dy * u[1]; const nl = Math.max(0, len + sp); q[h] = [q.a[0] + u[0] * nl, q.a[1] + u[1] * nl]; }
      else if (s2[0] === 'n') { q.a = [q.a[0] + dx, q.a[1] + dy]; } }
  });
}
function allM(fn) { const k = app.settings.allMasters; app.settings.allMasters = true; try { fn(); } finally { app.settings.allMasters = k; } }
// Umschalt+Entf wie Glyphs: Punkte samt angrenzenden Segmenten entfernen, Pfad wird geöffnet/geteilt
function breakSel() {
  { /* Handbuch: sind Segmente gewählt (je zwei benachbarte Punkte), löscht Umschalt+Entf nur die Segmente, die Punkte bleiben */
    const L0 = activeLayer(); const by = new Map(); for (const [ci, i] of selNodes()) { if (!by.has(ci)) by.set(ci, new Set()); by.get(ci).add(i); }
    const segs = new Map(); let onlySegs = by.size > 0;
    for (const [ci, set] of by) { const P = L0 && L0.paths[ci]; if (!P) { onlySegs = false; break; } const n = P.pts.length; const sg = new Set();
      for (const i of set) { const j = (i + 1) % n; if (set.has(j) && (P.closed || i < n - 1)) sg.add(i); }
      for (const i of set) { const pv = (i - 1 + n) % n; if (!sg.has(i) && !(sg.has(pv) && (P.closed || i > 0))) onlySegs = false; }
      if (sg.size === n && P.closed) onlySegs = false; /* ganzer Pfad: normales Löschen */
      segs.set(ci, sg); }
    if (onlySegs && [...segs.values()].some((x) => x.size)) {
      editLayer('Delete Segment', (L) => { const out = [];
        L.paths.forEach((P, ci) => { const sg = segs.get(ci); if (!sg || !sg.size) { out.push(P); return; } const n = P.pts.length;
          const start = P.closed ? ([...sg][0] + 1) % n : 0; const runs = []; let cur = [];
          for (let k = 0; k < n; k++) { const i = (start + k) % n; cur.push(i); const last = !P.closed && i === n - 1; if (sg.has(i) || last) { runs.push(cur); cur = []; } }
          if (cur.length) runs.push(cur);
          for (const r of runs) { if (r.length < 2) continue; const pts = r.map((i) => clone(P.pts[i])); pts[0].l = pts[0].a.slice(); pts[pts.length - 1].r = pts[pts.length - 1].a.slice(); out.push({ closed: false, pts }); } });
        L.paths = out; app.sel.clear(); });
      return; } }
  editLayer('Break Path', (L) => {
    const byPath = new Map(); for (const [ci, i] of selNodes()) { if (!byPath.has(ci)) byPath.set(ci, new Set()); byPath.get(ci).add(i); }
    const out = [];
    L.paths.forEach((P, ci) => {
      const del = byPath.get(ci); if (!del) { out.push(P); return; }
      const n = P.pts.length; const runs = []; let cur = [];
      const order = P.closed ? (() => { let s0 = 0; while (s0 < n && !del.has(s0)) s0++; return Array.from({ length: n }, (_, k) => (s0 + 1 + k) % n); })() : Array.from({ length: n }, (_, k) => k);
      for (const i of order) { if (del.has(i)) { if (cur.length) runs.push(cur); cur = []; } else cur.push(i); }
      if (cur.length) runs.push(cur);
      for (const r of runs) { if (r.length < 2) continue; const pts = r.map((i) => clone(P.pts[i])); pts[0].l = pts[0].a.slice(); pts[pts.length - 1].r = pts[pts.length - 1].a.slice(); out.push({ closed: false, pts }); }
    });
    L.paths = out; app.sel.clear();
  });
}
function pathCmd(label, c) {
  editLayer(label, (L) => {
    const paths = L.paths.map((P, ci) => ({ closed: P.closed, pts: P.pts.map((q, i) => ({ a: q.a, l: q.l, r: q.r, smooth: q.smooth, sel: app.sel.has('n:' + ci + ':' + i) ? 'a' : '' })) }));
    const r = GW.pathCommand(paths, c); L.paths = r.paths.map((P) => ({ closed: P.closed !== false, pts: P.pts.map((q) => ({ a: q.a, l: q.l, r: q.r, smooth: !!q.smooth })) }));
    app.sel.clear(); if (r.info) toast(r.info, 'ok', 2200);
  });
}
// Transform origin (3×3 grid in the Transformations palette)
/* wie Glyphs: statt der Rahmen-Höhe auch ein Metrikpunkt als Ursprung (Grundlinie, halbe/volle x-Höhe, halbe/volle Versalhöhe) */
function metricOriginY() { const k = app.settings.tOriginY; if (!k) return null; const p = app.font.project; const m = (p.masters || []).find((x) => x.name === app.master) || {}; const v = (n) => (m[n] != null ? +m[n] : +p[n] || 0);
  return k === 'base' ? 0 : k === 'xh2' ? v('xHeight') / 2 : k === 'xh' ? v('xHeight') : k === 'ch2' ? v('capHeight') / 2 : k === 'ch' ? v('capHeight') : null; }
function originOf(b, L0) { const om = app.settings.tOriginMode; if (om === 'ref' && isEdit()) { const r = tRefPoint(); if (r) return [r[0], r[1]]; } if (om === 'layer' && isCJKGlyph(activeGlyphName())) return layerCenter(activeGlyphName());
  const o = app.settings.tOrigin || 'c'; const my = metricOriginY(); const LL = L0 || activeLayer(); /* Handbuch B50: mit Metrikpunkt liegt der Ursprung waagrecht in der Mitte der Ebene */ const x = my != null && LL ? LL.width / 2 : o.endsWith('l') ? b.xMin : o.endsWith('r') ? b.xMax : (b.xMin + b.xMax) / 2; const y = my != null ? my : o[0] === 't' ? b.yMax : o[0] === 'b' ? b.yMin : (b.yMin + b.yMax) / 2; return [x, y]; }
const tNum = (id, d) => { const v = parseFloat((($('#' + id) || {}).value || '').replace(',', '.')); return isNaN(v) ? d : v; };
function scaleBy(up) { const x = tNum('tScaleX', 100), y = app.settings.tLock === false ? tNum('tScaleY', x) : x; app.settings.tScaleX = x; app.settings.tScaleY = y; saveSettings(); const fx = up ? x / 100 : 100 / x, fy = up ? y / 100 : 100 / y; transformSel('Scale', (p, c) => [c[0] + (p[0] - c[0]) * fx, c[1] + (p[1] - c[1]) * fy]); }
function rotateBy(dir) { const v = tNum('tRot', 90); app.settings.tRot = v; saveSettings(); rotate(dir * v); }
function slantBy(axis, dir) { const id = axis === 'x' ? 'tSlantX' : 'tSlantY'; const v = tNum(id, axis === 'x' ? 1 : 5); app.settings[id] = v; saveSettings(); const k = Math.tan(dir * v * Math.PI / 180); transformSel('Slant', (p, c) => (axis === 'x' ? [p[0] + (p[1] - c[1]) * k, p[1]] : [p[0], p[1] + (p[0] - c[0]) * k])); }
function pathOp(kind) {
  const L = activeLayer(); if (!L) return; let sel = selPathIdx().filter((i) => L.paths[i] && L.paths[i].closed);
  if (kind !== 'union' && !sel.length) { /* wie Glyphs: ohne Auswahl gilt der vorderste (letzte) geschlossene Pfad */ for (let i = L.paths.length - 1; i >= 0; i--) if (L.paths[i].closed) { sel = [i]; break; } }
  if (kind !== 'union' && (!sel.length || sel.length === L.paths.length)) return toast('Select the path(s) to ' + (kind === 'subtract' ? 'cut away' : 'intersect with') + ' first – the other paths are the base.', 'warn', 3500);
  editLayer(kind === 'union' ? 'Union' : kind === 'subtract' ? 'Subtract' : 'Intersect', (L2) => {
    const conv = (P) => ({ pts: P.pts.map((q) => ({ a: q.a, l: q.l, r: q.r })) });
    const back = (c) => ({ closed: true, pts: c.pts.map((q) => { const o = { a: q.a.map((v) => Math.round(v * 100) / 100), l: (q.l || q.a).map((v) => Math.round(v * 100) / 100), r: (q.r || q.a).map((v) => Math.round(v * 100) / 100), smooth: false }; o.smooth = isSmoothNode(o); return o; }) });
    const masks = sel.map((i) => L2.paths[i]), rest = L2.paths.filter((P, i) => !sel.includes(i));
    let res;
    if (kind === 'union') { const src = sel.length > 1 ? masks : L2.paths.filter((P) => P.closed); const keep = sel.length > 1 ? rest : L2.paths.filter((P) => !P.closed); res = GW.removeOverlap(src.map(conv)).map(back).concat(keep); }
    else { const base = rest.filter((P) => P.closed), open = rest.filter((P) => !P.closed); const fn = kind === 'subtract' ? subtractContours : intersectContours; res = fn(base.map(conv), masks.map(conv)).map(back).concat(open); }
    L2.paths = res; app.sel.clear();
  });
}
function removeOverlap() {
  editLayer('Remove Overlap', (L) => {
    const closed = L.paths.filter((P) => P.closed), open = L.paths.filter((P) => !P.closed);
    const res = GW.removeOverlap(closed.map((P) => ({ pts: P.pts.map((q) => ({ a: q.a, l: q.l, r: q.r })) })));
    L.paths = res.map((c) => ({ closed: true, pts: c.pts.map((q) => ({ a: q.a.map((v) => Math.round(v * 100) / 100), l: (q.l || q.a).map((v) => Math.round(v * 100) / 100), r: (q.r || q.a).map((v) => Math.round(v * 100) / 100), smooth: false })) })).concat(open.filter((P) => P.pts.length > 1)); /* wie Glyphs: Streupunkte (Pfade mit einem Punkt) verschwinden */
    for (const P of L.paths) for (const q of P.pts) q.smooth = isSmoothNode(q);
    app.sel.clear();
  });
}
function isSmoothNode(q) { const d1 = sub(q.a, q.l), d2 = sub(q.r, q.a); const l1 = len(d1), l2 = len(d2); if (l1 < 0.01 || l2 < 0.01) return false; return Math.abs(d1[0] * d2[1] - d1[1] * d2[0]) / (l1 * l2) < 0.02 && d1[0] * d2[0] + d1[1] * d2[1] > 0; }
function decompose() {
  editLayer('Decompose Components', (L) => { const name = activeGlyphName(); const sel = [...app.sel].filter((k) => k[0] === 'k').map((k) => +k.split(':')[1]); const which = sel.length ? sel : L.components.map((_, k) => k); for (const k of which.sort((a, b) => b - a)) { const c = L.components[k]; for (const P of compPaths(c)) L.paths.push(clone(P)); L.components.splice(k, 1); } app.sel.clear(); });
}

// =============== Glyphen-Befehle ===============
async function addGlyphsDlg() {
  const r = await dialog('Add Glyphs', '<p>Characters or glyph names, separated by spaces. Examples: <b>ä ö ü ß</b>, <b>a.ss01 f_i</b>, <b>Euro</b></p><textarea id="dlgAdd" rows="3" placeholder="ä ö ü ß a.sc"></textarea><div class="hint">Characters without spaces between them (e.g. “äöü”) are added one by one.</div>', [{ label: 'Cancel' }, { label: 'Add', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; const txt = $('#dlgAdd') ? $('#dlgAdd').value : ''; addGlyphsFrom(txt);
}
export async function addGlyphsFrom(txt, opts = {}) {
  const names = []; for (const tok of txt.split(/\s+/).filter(Boolean)) { if ([...tok].length === 1) names.push(app.font.glyphForChar(tok)); else if (GW.GLYPH_DB[tok] || /[._]/.test(tok) || /^[A-Za-z][\w.\-]*$/.test(tok) && !/[^\x00-\x7f]/.test(tok)) names.push(tok); else for (const ch of tok) names.push(app.font.glyphForChar(ch)); }
  const fresh = names.filter((n, i) => !app.font.glyph(n) && names.indexOf(n) === i);
  /* Handbuch: schon vorhandene Glyphen – Replace / Keep Existing / Cancel (nur im Dialog Add Glyphs) */
  const exist = opts.ask ? names.filter((n, i) => app.font.glyph(n) && names.indexOf(n) === i) : [];
  let replace = [];
  if (exist.length) { const r = await dialog('Add Glyphs', '<p>' + (exist.length === 1 ? 'The glyph “' + esc(exist[0]) + '” exists' : exist.length + ' glyphs exist') + ' already' + (exist.length > 1 ? ': ' + esc(exist.slice(0, 8).join(', ')) + (exist.length > 8 ? ' …' : '') : '') + '.</p><p class="dlgHint">Replace empties them (outlines, components and anchors are removed); Keep Existing leaves them as they are.</p>',
    [{ label: 'Cancel' }, { label: 'Replace', value: 'replace' }, { label: 'Keep Existing', primary: true, value: 'keep' }]); if (r !== 'replace' && r !== 'keep') return; if (r === 'replace') replace = exist; }
  if (!fresh.length && !replace.length) { toast(names.length ? 'All these glyphs exist already.' : 'Nichts eingegeben.', 'warn'); return; }
  editFont('Add Glyphs', (f) => { for (const n of fresh) f.addGlyph(n); for (const n of replace) { const g = f.glyph(n); for (const m of f.masters) if (g.layers[m]) g.layers[m] = { width: g.layers[m].width, paths: [], components: [], anchors: [] }; } });
  if (replace.length && !fresh.length) { app.fontSel = new Set(replace); toast(replace.length + ' glyph(s) replaced.', 'ok'); return; }
  app.fontSel = new Set(fresh); toast(fresh.length + ' glyph(s) added: ' + fresh.slice(0, 6).join(', ') + (fresh.length > 6 ? ' …' : ''), 'ok');
}
// Sicheres Umbenennen: Komponenten, Kerning, Features, Reiter-Texte werden mitgeändert
export function renameGlyph(oldN, newN) {
  newN = newN.trim(); if (!/^[A-Za-z_.][\w.\-]*$/.test(newN)) { toast('„' + newN + '” is not a valid glyph name (only A–Z, a–z, 0–9, period, underscore, hyphen).', 'warn'); return false; }
  if (app.font.glyph(newN)) { toast('A glyph “' + newN + '” exists already.', 'warn'); return false; }
  let nComp = 0, nKern = 0, nFea = 0;
  editFont('Rename', (f) => {
    const g = f.glyph(oldN); g.name = newN; const info = GW.glyphInfo(newN);
    /* Handbuch „Renaming Glyphs“: neuer Grundname → Eigenschaften (Unicode) folgen dem neuen Namen; nur das Suffix geändert → nichts ändert sich */
    const base = (n) => String(n).split('.')[0]; if (base(oldN) !== base(newN)) { const u = info && info.unicode != null ? info.unicode : null; const used = u != null && f.glyphs.some((x) => x !== g && (x.unicode === u || (x.moreUnicodes || []).includes(u)));
      if (!used) { g.unicode = u; delete g.moreUnicodes; } } else if (info && info.unicode != null && g.unicode == null) g.unicode = info.unicode;
    for (const x of f.glyphs) for (const m in x.layers) for (const c of x.layers[m].components) if (c.ref === oldN) { c.ref = newN; nComp++; }
    for (const k of f.project.kerning || []) { if (k.left === oldN) { k.left = newN; nKern++; } if (k.right === oldN) { k.right = newN; nKern++; } }
    const B = "[\\s\\[\\]()',;]"; const re = new RegExp('(^|' + B + ')' + oldN.replace(/[.\-]/g, '\\$&') + '(?=' + B + '|$)', 'g');
    if (f.project.features) f.project.features = f.project.features.replace(re, (m, a) => { nFea++; return a + newN; });
    for (const x of f.glyphs) for (const k of ['lsb', 'rsb', 'width']) if (x.keys[k]) x.keys[k] = x.keys[k].replace(new RegExp('^(=\\|?)' + oldN.replace(/[.\-]/g, '\\$&') + '\\b'), '$1' + newN);
    for (const x of f.glyphs) for (const m in x.layers) { const LK = x.layers[m].keys; if (LK) for (const k in LK) LK[k] = LK[k].replace(new RegExp('^(=\\|?)' + oldN.replace(/[.\-]/g, '\\$&') + '\\b'), '$1' + newN); } // Ebenen-Schlüssel (==n)
    f.reindex();
  });
  for (const t of app.tabs) if (t.text) t.text = t.text.map((n) => (n === oldN ? newN : n));
  if (app.fontSel.has(oldN)) { app.fontSel.delete(oldN); app.fontSel.add(newN); }
  toast('Renamed to “' + newN + '“' + (nComp + nKern + nFea ? ' – angepasst: ' + [nComp && nComp + ' component(s)', nKern && nKern + ' Kerning-Paar(e)', nFea && nFea + '× in Features'].filter(Boolean).join(', ') : '') + '.', 'ok');
  changed('font'); return true;
}
async function renameDlg() {
  const name = isEdit() ? activeGlyphName() : [...app.fontSel][0]; if (!name) return;
  const r = await dialog('Rename Glyph', '<input type="text" id="dlgName" value="' + esc(name) + '" spellcheck="false"><div class="hint">Components, kerning pairs, features and metrics keys are renamed too.</div>', [{ label: 'Cancel' }, { label: 'Rename', primary: true, value: 'ok' }]);
  if (r === 'ok') renameGlyph(name, $('#dlgName').value);
}
async function deleteGlyphs() {
  const names = isFont() ? [...app.fontSel] : [activeGlyphName()].filter(Boolean); if (!names.length) return;
  let dec = false; const used = app.font.glyphs.filter((g) => !names.includes(g.name) && Object.values(g.layers).some((L) => L.components.some((c) => names.includes(c.ref)))).map((g) => g.name);
  if (used.length) { const r = await dialog('Remove glyphs?', '<p>' + used.length + ' other glyph(s) use them as a component: <b>' + esc(used.slice(0, 8).join(', ')) + '</b>. Those components would be missing. “Decompose” turns them into outlines first.</p>', [{ label: 'Cancel' }, { label: 'Decompose', value: 'dec' }, { label: 'Remove anyway', primary: true, value: 'ok' }]); if (r !== 'ok' && r !== 'dec') return; dec = r === 'dec'; }
  /* Handbuch B92: Metrik-Schlüssel anderer Glyphen, die auf die gelöschten verweisen, auflösen (Wert bleibt, Schlüssel fällt weg) */
  const refRe = new RegExp('(^|[^\\w.])(' + names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![\\w.])');
  const keyHit = (K) => K && Object.values(K).some((v) => typeof v === 'string' && refRe.test(v.replace(/^=+\|?/, ' ')));
  const keyUsers = app.font.glyphs.filter((g) => !names.includes(g.name) && (keyHit(g.keys) || Object.values(g.layers).some((L) => keyHit(L.keys)))).map((g) => g.name);
  if (!used.length && !keyUsers.length) { const r = await dialog(names.length === 1 ? 'Remove “' + esc(names[0]) + '”?' : 'Remove ' + names.length + ' glyphs?', '<p>' + (names.length === 1 ? 'The glyph' : 'The glyphs') + ' will be removed from the font.</p>', [{ label: 'Cancel' }, { label: 'Remove', primary: true, value: 'rm' }]); if (r !== 'rm') return; } /* Rückfrage wie Glyphs */
  let resolve = false; if (keyUsers.length) { const r = await dialog('Linked metrics keys', '<p>' + keyUsers.length + ' glyph(s) use the removed glyph(s) in a metrics key: <b>' + esc(keyUsers.slice(0, 8).join(', ')) + '</b>. “Resolve Keys” keeps their current values and removes those keys.</p>', [{ label: 'Cancel' }, { label: 'Keep Keys', value: 'keep' }, { label: 'Resolve Keys', primary: true, value: 'res' }]); if (r !== 'keep' && r !== 'res') return; resolve = r === 'res'; }
  const dropKeys = (K) => { if (!K) return; for (const k of Object.keys(K)) if (typeof K[k] === 'string' && refRe.test(K[k].replace(/^=+\|?/, ' '))) delete K[k]; };
  editFont('Remove Glyphs', (f) => { if (dec) decomposeRefs(f, names); if (resolve) for (const n of keyUsers) { const g = f.glyph(n); if (!g) continue; dropKeys(g.keys); for (const L of Object.values(g.layers)) dropKeys(L.keys); } for (const n of names) f.removeGlyph(n); });
  app.fontSel.clear(); toast(names.length + ' glyph(s) removed. Ctrl+Z brings them back.', 'ok');
}
function stepGlyph(d, filtered) {
  const t = curTab(); if (t.type !== 'edit') return; const name = activeGlyphName();
  // Umschalt: nur durch die Glyphen, die in der Schriftübersicht gerade gezeigt (gefiltert) bzw. ausgewählt sind
  let names = app.font.glyphs.map((g) => g.name); if (filtered) { const vis = visibleNames(); const sel = vis.filter((n) => app.fontSel.has(n)); names = sel.length > 1 ? sel : vis.length ? vis : names; }
  const i = names.indexOf(name); const nn = names[(i + d + names.length) % names.length]; const n = nn && app.font.glyph(nn); if (!n) return; if (t.text[t.active] === PH) { t.ph = n.name; app.phGlyph = n.name; } else t.text[t.active] = n.name; app.sel.clear(); changed('active'); ensureVisible();
}
async function addAnchorDlg() {
  if (!hasGlyph()) return; const r = await dialog('Add Anchor', '<input type="text" id="dlgAnchor" value="top" spellcheck="false"><div class="hint">Common names: top, bottom, center, ogonek, _top (for marks).</div>', [{ label: 'Cancel' }, { label: 'Add', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; const nm = $('#dlgAnchor').value.trim(); if (!nm) return;
  editLayer('Add Anchor', (L) => { const b = app.font.bounds(activeGlyphName(), app.master) || { xMin: 0, xMax: L.width, yMin: 0, yMax: app.font.project.xHeight }; const p = app.font.project; const y = /bottom|ogonek/.test(nm) ? 0 : /center/.test(nm) ? Math.round((b.yMin + b.yMax) / 2) : Math.round(Math.max(b.yMax, p.xHeight)); L.anchors.push({ name: nm, x: Math.round((b.xMin + b.xMax) / 2), y }); app.sel.clear(); app.sel.add('a:' + (L.anchors.length - 1)); });
}
function autoAnchors() {
  editLayer('Set Anchors', (L) => { const name = activeGlyphName(); const b = app.font.bounds(name, app.master); if (!b) return toast('The glyph is empty.', 'warn'); const info = GW.glyphInfo(name) || {}; const cx = Math.round((b.xMin + b.xMax) / 2); const want = info.category === 'Mark' ? [['_top', cx, app.font.project.xHeight]] : [['top', cx, Math.round(b.yMax)], ['bottom', cx, 0]]; let n = 0; for (const [nm, x, y] of want) if (!L.anchors.some((a) => a.name === nm)) { L.anchors.push({ name: nm, x, y }); n++; } toast(n ? n + ' anchor(s) set.' : 'Anchors are already there.', 'ok'); });
}
async function addComponentDlg() {
  if (!hasGlyph()) return; const r = await dialog('Add Component', '<input type="text" id="dlgComp" placeholder="Glyph name, e.g. dieresiscomb" spellcheck="false" list="dlgCompList"><datalist id="dlgCompList">' + app.font.glyphs.slice(0, 2000).map((g) => '<option value="' + esc(g.name) + '">').join('') + '</datalist><div class="hint">If both glyphs have matching anchors (top / _top), the component is aligned to them.</div>', [{ label: 'Cancel' }, { label: 'Add', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; const ref = $('#dlgComp').value.trim(); if (!app.font.glyph(ref)) return toast('Glyph “' + ref + '” does not exist.', 'warn'); if (ref === activeGlyphName()) return toast('A glyph cannot contain itself.', 'warn');
  editLayer('Add Component', (L) => {
    const C = app.font.layer(ref, app.master); let x = 0, y = 0;
    for (const a of C.anchors) if (a.name[0] === '_') { const base = (L.anchors.find((b) => b.name === a.name.slice(1)) || app.font.flatAnchors?.(activeGlyphName(), app.master, a.name.slice(1))); const host = base || findAnchorInComps(L, a.name.slice(1)); if (host) { x = host.x - a.x; y = host.y - a.y; break; } }
    L.components.push({ ref, x: Math.round(x), y: Math.round(y) }); if (!L.paths.length && L.components.length === 1) L.width = C.width; app.sel.clear(); app.sel.add('k:' + (L.components.length - 1));
  });
}
// ---- Stabile Anker: wer benutzt die Anker dieser Glyphe? ----
// Glyphen, in denen diese Glyphe Basis-Komponente ist und eine weitere Komponente am Anker hängt
function anchorUsers(base, anchorNames) {
  const out = []; const want = new Set(anchorNames.map((a) => '_' + a));
  for (const g of app.font.glyphs) { const L = g.layers[app.master]; if (!L || !L.components.length) continue; if (isAutoAligned(L, L.components[0])) continue; /* automatisch ausgerichtete folgen sofort (autoalign.js) */ const ci = L.components.findIndex((c) => c.ref === base); if (ci < 0) continue;
    if (L.components.some((c, k) => k !== ci && (app.font.glyph(c.ref)?.layers[app.master]?.anchors || []).some((a) => want.has(a.name)))) out.push(g.name); }
  return out;
}
hooks.afterLayer = (name, B, A) => {
  if (app.bgEdit) return; const key = (x) => x.name + '@' + Math.round(x.x) + ',' + Math.round(x.y);
  const bs = new Map(B.anchors.map((a) => [a.name, key(a)])), as = new Map(A.anchors.map((a) => [a.name, key(a)]));
  const changedNames = [...bs.keys()].filter((n) => bs.get(n) !== as.get(n)); if (!changedNames.length || changedNames[0][0] === '_') return;
  const users = anchorUsers(name, changedNames); if (!users.length) return;
  const gone = changedNames.filter((n) => !as.has(n));
  toast((gone.length ? 'Anchor “' + gone.join('”, “') + '” removed/renamed' : 'Anchor “' + changedNames.join('”, “') + '” moved') + ': ' + users.length + ' glyph(s) depend on it (' + users.slice(0, 6).join(' ') + (users.length > 6 ? ' …' : '') + '). Glyph › Realign Components to Anchors (Ctrl+Alt+Shift+A) makes them follow.', gone.length ? 'warn' : 'info', 7000);
};
// Zusammengesetzte Glyphen an den Ankern neu ausrichten (alle Master); nur auf Befehl
function realignComponents(onlyUsersOf) {
  let moved = 0;
  editFont('Realign Components', (f) => {
    for (const g of f.glyphs) for (const m of f.masters) { const L = g.layers[m]; if (!L || L.components.length < 2) continue;
      if (onlyUsersOf && !L.components.some((c) => c.ref === onlyUsersOf)) continue;
      for (let k = 1; k < L.components.length; k++) { const c = L.components[k]; if (c.alignment === -1) continue; if (!f.glyph(c.ref)?.layers[m]) continue;
        const own = compAnchors(c, m); const ox = +c.x || 0, oy = +c.y || 0; let done = false;
        for (const a of own) { if (a.name[0] !== '_') continue; if (c.anchor && c.anchor.replace(/_\d+$/, '') !== a.name.slice(1)) continue; const want = c.anchor || a.name.slice(1); let host = null;
          for (let j = k - 1; j >= 0 && !host; j--) { const ha = compAnchors(L.components[j], m).find((x) => x.name === want); if (ha) host = ha; }
          if (!host) { const ha = L.anchors.find((x) => x.name === want); if (ha) host = ha; }
          if (host) { placeOn(c, a, host); done = true; break; } }
        // Basis-Teile wie Glyphs: #entry dieser Komponente auf #exit der vorigen (z. B. n aus _part.stem + _part.arch)
        if (!done) { const en = own.find((x) => x.name === '#entry'); const ex = en && compAnchors(L.components[k - 1], m).find((x) => x.name === '#exit'); if (ex) placeOn(c, en, ex); }
        if (+c.x !== ox || +c.y !== oy) moved++; }
      if (f.project.autoAlign !== false) { const w0 = L.width, xs = L.components.map((c) => c.x + ',' + c.y).join(); if (alignLayer(f, g, m) && (L.width !== w0 || L.components.map((c) => c.x + ',' + c.y).join() !== xs)) moved++; } /* automatisch ausgerichtete Basen (auch #exit/#entry) samt Breite */ }
  });
  toast(moved ? moved + ' component(s) realigned to anchors.' : 'All components already sit on their anchors.', moved ? 'ok' : 'info');
}
function findAnchorInComps(L, name) { for (const c of L.components) { const a = compAnchors(c, app.master).find((x) => x.name === name); if (a) return { x: a.x, y: a.y }; } return null; }
function updateMetrics(all) {
  const names = all ? app.font.glyphs.map((g) => g.name) : [activeGlyphName()].filter(Boolean); let n = 0;
  editFont('Update Metrics', (f) => { for (const m of f.masters) for (const nm of names) { const g = f.glyph(nm); for (const k of ['width', 'lsb', 'rsb']) { const kk = keyFor(f, nm, m, k); if (!kk) continue; const r = evalMetric(f, nm, m, k, kk.key); if (r && !isNaN(r.value)) { applyMetricValue(f, nm, m, k, r.value); n++; } } } });
  toast(n ? n + ' value(s) updated from metrics keys.' : 'No metrics keys found (e.g. =n in the LSB field).', n ? 'ok' : 'info');
}
/* Handbuch: File › New (Strg+N) legt sofort ein neues Dokument mit den ASCII-Glyphen an; das bisherige bleibt offen (Window-Menü) */
function newFontDlg() { const fn = nextUntitled(); const f = Font.create(fn.replace(/\.glyphs$/, ''));
  for (let c = 0x21; c < 0x7f; c++) { const n = f.glyphForChar(String.fromCharCode(c)); if (n && !f.glyph(n)) f.addGlyph(n); } /* alle ASCII-Glyphen */ f.rev = 0; setFont(f, fn); }
async function exportDlg() {
  const p = app.font.project; const inst = p.instances || [];
  const body = '<p>Format</p><label class="chk"><input type="checkbox" id="exO" checked> OpenType/CFF (.otf)</label><label class="chk"><input type="checkbox" id="exT"> TrueType (.ttf)</label><label class="chk"><input type="checkbox" id="exW"> Web (.woff)</label>' +
    (app.font.masters.length > 1 ? '<label class="chk"><input type="checkbox" id="exV"> Variable font (.ttf)</label>' : '') +
    (inst.length ? '<p style="margin-top:10px">Schnitte</p>' + inst.map((x, i) => '<label class="chk"><input type="checkbox" data-inst="' + i + '" checked> ' + esc(x.name) + '</label>').join('') : '') +
    '<label class="chk" style="margin-top:8px"><input type="checkbox" id="exR" checked> Remove overlaps</label><div class="hint">The files go to your Downloads folder.</div>';
  const r = await dialog('Exportieren', body, [{ label: 'Cancel' }, { label: 'Exportieren', primary: true, value: 'ok' }]); if (r !== 'ok') return;
  const chosen = inst.filter((_, i) => { const c = document.querySelector('[data-inst="' + i + '"]'); return !c || c.checked; });
  const opts = { otf: $('#exO').checked, ttf: $('#exT').checked, woff: $('#exW').checked, variable: $('#exV') && $('#exV').checked, removeOverlap: $('#exR').checked, instances: inst.length ? chosen : null };
  toast('Exportiere …', 'info', 1200);
  setTimeout(() => {
    try { const { files, warnings } = exportFonts(opts); for (const f of files) download(f.name, f.data); toast(files.length + ' file(s) exported' + (warnings.length ? ' – ' + warnings.length + ' note(s), e.g.: ' + warnings[0] : '.'), warnings.length ? 'warn' : 'ok', 8000); }
    catch (e) { console.error(e); toast('Export fehlgeschlagen: ' + e.message, 'err'); }
  }, 30);
}
export function setMaster(i) { const m = app.font.masters[i]; if (!m) return; app.master = m; for (const t of app.tabs) if (t.keys) { t.keys = null; t.allMasters = false; } if (!app.settings.keepSelSync) app.sel.clear(); changed('master'); }

// =============== Commands ===============
// Menus follow the order and grouping of the classic font editor layout; own additions sit in a last group.
const SOON = 'Coming in a later Ductus version.';
function todo(id, menu, label, keys) { return cmd(id, menu, label, keys || '', () => toast(SOON, 'info', 2000), { todo: true, enabled: () => false, disabledMsg: SOON }); }
function toggle(id, menu, label, keys, key, after, opts = {}) { return cmd(id, menu, label, keys, () => { app.settings[key] = !app.settings[key]; saveSettings(); if (after) after(); changed('view'); }, { checked: () => !!app.settings[key], ...opts }); }
function registerCommands() {
  const E = () => isEdit() && hasGlyph(), S = () => isEdit() && hasGlyph() && app.sel.size > 0;
  const G = () => (isFont() ? app.fontSel.size > 0 : hasGlyph());
  // File
  cmd('new', 'File', 'New', 'Ctrl+N', newFontDlg, { syn: 'new font create' });
  cmd('newFromSets', 'File', 'New from Glyph Sets…', '', newFromSetsDlg, { syn: 'character set latin' });
  todo('newProject', 'File', 'New Project');
  cmd('open', 'File', 'Open…', 'Ctrl+O', openDialog);
  cmd('close', 'File', 'Close', 'Ctrl+W', closeFont);
  cmd('save', 'File', 'Save', 'Ctrl+S', () => save(false));
  cmd('saveAs', 'File', 'Save As…', 'Ctrl+Shift+S', () => save(true));
  cmd('saveAll', 'File', 'Save All', '', () => save(false));
  cmd('revert', 'File', 'Revert', '', revertFont, { enabled: () => !!app.fileHandle && isDirty() });
  cmd('fontInfo', 'File', 'Font Info…', 'Ctrl+I', () => openFontInfo(), { syn: 'masters axes instances exports features family name upm' });
  cmd('importFea', 'File', 'Features…', '', () => openFontInfo('features'), { syn: 'opentype code fea' });
  cmd('export', 'File', 'Export…', 'Ctrl+E', () => exportDlg(), { syn: 'otf ttf woff generate' });
  cmd('exportAll', 'File', 'Export All', 'Ctrl+Alt+E', () => import('./exportdlg.js').then((m) => m.exportAllNow()), { syn: 'export again last settings without dialog' });
  cmd('generateInstances', 'File', 'Generate Instances', '', () => exportDlg(true));
  todo('pageSetup', 'File', 'Page Setup…', 'Ctrl+Shift+P');
  cmd('print', 'File', 'Print…', 'Ctrl+P', () => window.print());
  // Edit
  cmd('undo', 'Edit', () => { const g = perGlyph(); const l = g ? canUndoFor(g) : canUndo(); return 'Undo' + (txUndoable() ? ' Typing' : l ? ' ' + l : ''); }, 'Ctrl+Z', () => { if (txStep(-1)) return; const g = perGlyph(); const l = g ? undoFor(g) : undo(); if (!l) toast(g ? 'Nothing to undo in “' + g + '”.' : 'Nothing to undo.', 'info', 1500); });
  cmd('redo', 'Edit', () => { const g = perGlyph(); const l = g ? canRedoFor(g) : canRedo(); return 'Redo' + (txRedoable() ? ' Typing' : l ? ' ' + l : ''); }, 'Ctrl+Shift+Z,Ctrl+Y', () => { if (txStep(1)) return; const g = perGlyph(); if (g) redoFor(g); else redo(); });
  cmd('cut', 'Edit', 'Cut', 'Ctrl+X', () => copySel(true), { enabled: () => E() || (isEdit() && app.tool === 'text') });
  cmd('copy', 'Edit', 'Copy', 'Ctrl+C', () => copySel(false), { enabled: () => E() || (isEdit() && app.tool === 'text') }); /* Text-Werkzeug: auch ohne aktive Glyphe Text kopieren */
  cmd('paste', 'Edit', 'Paste', 'Ctrl+V', paste, { enabled: () => E() || (isEdit() && app.tool === 'text') }); /* Bedien-Abgleich K196: auch in einen geleerten Text einfügen */
  cmd('delete', 'Edit', 'Clear', 'Delete,Backspace', () => (isFont() ? toast('To remove glyphs, press Ctrl+Delete (Glyph › Remove Glyph).', 'info', 2200) : deleteSel())); /* K038: in der Übersicht entfernt nur Strg+Entf (Handbuch) */
  cmd('deleteAllM', '', 'Delete in All Masters', 'Alt+Delete,Alt+Backspace', () => allM(deleteSel), { enabled: () => isEdit() && app.sel.size > 0 });
  cmd('breakSel', '', 'Delete and Break Path', 'Shift+Delete,Shift+Backspace', breakSel, { enabled: () => isEdit() && app.sel.size > 0 });
  cmd('breakSelAllM', '', 'Delete and Break Path in All Masters', 'Alt+Shift+Delete,Alt+Shift+Backspace', () => allM(breakSel), { enabled: () => isEdit() && app.sel.size > 0 });
  cmd('selectAll', 'Edit', 'Select All', 'Ctrl+A', () => (isFont() ? fontSelectAll() : selectAllEdit()));
  cmd('deselect', 'Edit', 'Deselect All', 'Ctrl+Alt+A,Escape', () => { if (isEdit()) { if (app.tool === 'draw') penFinish(); app.sel.clear(); changed('sel'); } else { app.fontSel.clear(); drawFont(); } });
  cmd('invertSel', 'Edit', 'Invert Selection', 'Ctrl+Alt+Shift+I', invertSelection);
  toggle('keepSelSync', 'Edit', 'Keep Layer Selections in Sync', '', 'keepSelSync');
  cmd('find', 'Edit', 'Find…', 'Ctrl+F', findCmd, { syn: 'search glyph' });
  cmd('findReplace', 'Edit', 'Find and Replace…', 'Ctrl+Shift+F', findReplaceDlg, { enabled: () => app.font.glyphs.length > 0, syn: 'rename glyph names suffix regex' });
  cmd('palette', 'Edit', 'Find Command…', 'Ctrl+K', palOpen, { syn: 'search commands' });
  // Edit › Find wie Glyphs: Replace, Find Next/Previous, Use Selection for Find/Replace (Textfelder wie Features-Code; sonst Glyphennamen in der Übersicht)
  cmd('findNext', 'Edit', 'Find Next', 'Ctrl+G', () => findStep(1), { syn: 'search again' });
  cmd('findPrev', 'Edit', 'Find Previous', '', () => findStep(-1));
  cmd('replaceOne', 'Edit', 'Replace', '', replaceOne);
  cmd('useSelFind', 'Edit', 'Use Selection for Find', '', () => useSel('find'));
  cmd('useSelReplace', 'Edit', 'Use Selection for Replace', '', () => useSel('replace'));
  // Edit › Other wie Glyphs
  cmd('commentSel', 'Edit', 'Comment Selection', 'Ctrl+/', () => codeLines('comment'), { syn: 'features code' });
  cmd('shiftRight', 'Edit', 'Shift Right', 'Ctrl+]', () => codeLines('right'), { syn: 'indent' });
  cmd('shiftLeft', 'Edit', 'Shift Left', 'Ctrl+[', () => codeLines('left'), { syn: 'outdent' });
  cmd('sampleText', 'Edit', 'Select Sample Text…', 'Ctrl+Alt+F', sampleTextDlg, { syn: 'text proof words' });
  todo('placeholder', 'Edit', 'Add Placeholder', 'Ctrl+Alt+Shift+P');
  cmd('showAllMasters', 'Edit', 'Show all Masters', '', showAllMasters, { enabled: () => isEdit(), syn: 'masters side by side compare all layers' });
  cmd('infoSel', 'Edit', 'Info for Selection', 'Ctrl+Alt+I', () => { app.settings.infoBox = true; saveSettings(); renderViewBtns(); renderInfo(); const f = (ggSelected() && document.querySelector('#ib_ggfilter')) || document.querySelector('#infoBox input'); if (f) f.focus(); }, { enabled: isEdit }); /* HS3-226: bei gewählter globaler Hilfslinie ins Feld „Glyphs“ (Geltungsbereich) */
  cmd('duplicate', 'Edit', 'Duplicate', '', () => { copySel(false, true); paste(); }, { enabled: S });
  cmd('welcome', 'Edit', 'Start Window', '', showWelcome);
  cmd('validate', 'Edit', 'Validate Font…', '', validateFont, { syn: 'check problems errors' });
  todo('compareFonts', 'Edit', 'Compare Fonts…');
  todo('compareFamily', 'Edit', 'Compare Family…');
  toggle('allMasters', 'Edit', 'Edit All Masters at Once', 'Ctrl+Alt+Shift+M', 'allMasters', () => toast(app.settings.allMasters ? 'Edits now apply to all masters.' : 'Edits apply to the active master only.'), { syn: 'masters together sync' });
  // Glyph
  cmd('addGlyphs', 'Glyph', 'Add Glyphs…', 'Ctrl+Shift+G', addGlyphsDlg, { syn: 'new create characters' });
  cmd('newGlyph', 'Glyph', 'New Glyph', 'Ctrl+Alt+Shift+N', newGlyphDlg, { enabled: isFont }); /* K248: in der Edit-Ansicht ausgegraut wie Glyphs */
  cmd('deleteGlyphs', 'Glyph', 'Remove Glyph', 'Ctrl+Backspace,Ctrl+Delete', deleteGlyphs, { enabled: G });
  cmd('duplicateGlyph', 'Glyph', 'Duplicate Glyph', 'Ctrl+D', () => (isEdit() && app.sel.size ? runCmd('duplicate') : duplicateGlyphs()), { enabled: G });
  cmd('updateGlyphInfo', 'Glyph', 'Update Glyph Info', '', updateGlyphInfo, { enabled: G, syn: 'unicode name' });
  cmd('updateMetrics', 'Glyph', 'Update Metrics', 'Ctrl+Alt+M', () => updateMetrics(false), { enabled: E, syn: 'metrics keys =n' });
  todo('transformMetrics', 'Glyph', 'Transform Metrics');
  cmd('addComponent', 'Glyph', 'Add Component', 'Ctrl+Shift+C', addComponentDlg, { enabled: E, syn: 'accent' });
  cmd('createComposite', 'Glyph', 'Create Composite', 'Ctrl+Alt+C', createComposite, { enabled: G, syn: 'accent build recipe' });
  cmd('createCompositeAll', '', 'Create Composite in all Masters', '', /* ⌘⌥⌃C fällt unter Windows mit ⌘⌃C (Strg+Alt+C) zusammen: Alt-Klick im Menü */ () => createComposite(true), { enabled: G, syn: 'accent build recipe all masters' }); /* Glyphs ⌘⌥⌃C */
  cmd('decompose', 'Glyph', 'Decompose Components', 'Ctrl+Shift+D', decompose, { enabled: E });
  cmd('compFromSel', 'Glyph', 'Component from Selection', '', compFromSelDlg, { enabled: () => isEdit() && (selNodes().length > 0 || [...app.sel].some((x) => x.startsWith('k:'))), syn: 'extract part reuse' });
  todo('addImage', 'Glyph', 'Add Image…');
  cmd('autoAnchors', 'Glyph', 'Set Anchors', 'Ctrl+U', autoAnchors, { enabled: E });
  cmd('resetAnchors', 'Glyph', 'Reset Anchors', 'Ctrl+Shift+U', resetAnchors, { enabled: E });
  cmd('renameGlyph', 'Glyph', 'Rename Glyph…', 'F2', renameDlg, { enabled: () => (isFont() ? app.fontSel.size === 1 : hasGlyph()) });
  cmd('toggleExport', 'Glyph', 'Export On/Off', '', () => { const ns = isFont() ? [...app.fontSel] : [activeGlyphName()]; editFont('Export On/Off', (f) => { for (const n of ns) { const g = f.glyph(n); if (g) setExported(g, !isExported(g)); } }); }, { enabled: G });
  cmd('copyNames', 'Glyph', 'Copy Glyph Names', '', () => { const s = [...app.fontSel].map((n) => '/' + n).join(''); navigator.clipboard && navigator.clipboard.writeText(s); toast('Copied: ' + s.slice(0, 60), 'ok'); }, { enabled: () => isFont() && app.fontSel.size > 0 });
  cmd('addAnchor', 'Glyph', 'Add Anchor…', '', addAnchorDlg, { enabled: E });
  cmd('realignComps', 'Glyph', 'Realign Components to Anchors', 'Ctrl+Alt+Shift+A', () => realignComponents(null), { syn: 'anchors accents follow' });
  cmd('updateMetricsAll', 'Glyph', 'Update Metrics of All Glyphs', '', () => updateMetrics(true));
  // Path
  cmd('reverse', 'Path', 'Reverse Contours', 'Ctrl+Alt+Shift+R', () => editLayer('Reverse Contours', (L) => { const ids = app.sel.size ? selPathIdx() : L.paths.map((_, i) => i); for (const ci of ids) L.paths[ci] = reverseP(L.paths[ci]); app.sel.clear(); }), { enabled: E });
  cmd('correctDirection', 'Path', 'Correct Path Direction', 'Ctrl+Shift+R', () => pathCmd('Correct Path Direction', 'direction'), { enabled: E });
  cmd('correctDirectionAll', 'Path', 'Correct Path Direction for all Masters', '', () => { const k = app.settings.allMasters; app.settings.allMasters = true; try { pathCmd('Correct Path Direction', 'direction'); } finally { app.settings.allMasters = k; } }, { enabled: E });
  cmd('roundCoords', 'Path', 'Round Coordinates', '', roundCoords, { enabled: E });
  cmd('tidy', 'Path', 'Tidy up Paths', 'Ctrl+Shift+T', () => pathCmd('Tidy up Paths', 'tidy'), { enabled: E, syn: 'redundant points' });
  cmd('addExtremes', 'Path', 'Add Extremes', '', () => pathCmd('Add Extremes', 'extremes'), { enabled: E });
  cmd('removeOverlap', 'Path', 'Remove Overlap', 'Ctrl+Shift+O', removeOverlap, { enabled: E, syn: 'union merge' });
  cmd('removeOverlapAll', 'Path', 'Remove Overlap for all Masters', 'Ctrl+Alt+Shift+O', () => { const k = app.settings.allMasters; app.settings.allMasters = true; try { removeOverlap(); } finally { app.settings.allMasters = k; } }, { enabled: E, syn: 'union merge all masters' }); /* Handbuch: ⌘⌥⇧O */
  cmd('transformations', 'Path', 'Transformations', '', () => hooks.transformDlg ? hooks.transformDlg() : null, { enabled: E, syn: 'scale rotate flip translate slant cursivy' }); /* Handbuch: eigener Dialog (filters.js) */
  cmd('alignSel', 'Path', 'Align Selection', 'Ctrl+Shift+A', alignSelection, { enabled: S });
  cmd('bgEdit', 'Path', () => (app.bgEdit ? 'Edit Foreground' : 'Edit Background'), 'Ctrl+B', () => { app.bgEdit = !app.bgEdit; app.sel.clear(); changed('layer'); }, { enabled: E, syn: 'background layer' });
  cmd('bgCopy', 'Path', () => (app.bgEdit ? 'Selection to Foreground' : 'Selection to Background'), 'Ctrl+J', () => { if (app.bgEdit) { /* HS3-234 Handbuch: im Hintergrund umgekehrt – Auswahl (sonst alles) ersetzt den Vordergrund */ const selI = selPathIdx(); app.bgEdit = false; editLayer('Selection to Foreground', (L) => { const B = (L.background && L.background.paths) || []; const src = app.sel.size && selI.length ? selI.map((i) => B[i]).filter(Boolean) : B; L.paths = clone(src); }); app.bgEdit = true; toast('Copied to foreground.', 'ok', 1500); return; } const was = app.bgEdit; app.bgEdit = false; editLayer('Selection to Background', (L) => { const sel = selPathIdx(); const src = app.sel.size && sel.length ? sel.map((i) => L.paths[i]) : L.paths; L.background = { paths: clone(src).concat(app.sel.size ? [] : app.font.flatPaths(activeGlyphName(), app.master).slice(L.paths.length)), components: [], anchors: [] }; }); app.bgEdit = was; toast('Copied to background.', 'ok', 1500); }, { enabled: E });
  /* Glyphs: ⌥⌘J = Auswahl zum Hintergrund HINZUFÜGEN (ersetzt nicht); ⌃⌘J ist bei uns schon Strg+Alt+J (Swap) → Strg+Umschalt+J */
  cmd('bgAdd', 'Path', 'Add Selection to Background', 'Ctrl+Alt+J', () => { const was = app.bgEdit; app.bgEdit = false; editLayer('Add Selection to Background', (L) => { const sel = selPathIdx(); const src = app.sel.size && sel.length ? sel.map((i) => L.paths[i]) : app.font.flatPaths(activeGlyphName(), app.master); const b = L.background || { paths: [], components: [], anchors: [] }; L.background = { ...b, paths: (b.paths || []).concat(clone(src)) }; }); app.bgEdit = was; toast('Added to background.', 'ok', 1500); }, { enabled: E });
  todo('assignBg', 'Path', 'Assign Background…');
  cmd('bgSwap', 'Path', 'Swap with Background', 'Ctrl+Alt+Shift+J', () => { const was = app.bgEdit; app.bgEdit = false; editLayer('Swap with Background', (L) => { const b = L.background || { paths: [], components: [], anchors: [] }; L.background = { paths: L.paths, components: L.components, anchors: [] }; L.paths = b.paths; L.components = b.components || []; }); app.bgEdit = was; app.sel.clear(); }, { enabled: E });
  todo('interpolateBg', 'Path', 'Interpolate with Background');
  const fg = () => app.font.layer(activeGlyphName(), app.master);
  cmd('bgClear', 'Path', 'Clear Background', '', () => { const was = app.bgEdit; app.bgEdit = false; editLayer('Clear Background', (L) => { delete L.background; }); app.bgEdit = was; app.sel.clear(); }, { enabled: () => E() && !!(fg() && fg().background) });
  cmd('metricMagnet', 'View', 'Snap Points to Metric Lines', '', () => { app.settings.metricMagnet = app.settings.metricMagnet === false; saveSettings(); { const b = document.querySelector('#btnMagnet'); if (b) b.classList.toggle('on', app.settings.metricMagnet !== false); } toast(app.settings.metricMagnet === false ? 'Points no longer snap to the metric lines.' : 'Points snap to the metric lines and overshoot edges (14 px).', 'ok', 1800); }, { checked: () => app.settings.metricMagnet !== false, syn: 'magnet einrasten metric lines baseline x-height' });
  cmd('pointSnap', 'View', 'Snap to Other Points', '', () => { app.settings.pointSnap = app.settings.pointSnap === false; saveSettings(); { const b = document.querySelector('#btnPointSnap'); if (b) b.classList.toggle('on', app.settings.pointSnap !== false); } changed('view'); }, { checked: () => app.settings.pointSnap !== false, syn: 'magnetic align nodes points red lines' }); /* juju 22.12.: eigener Knopf, unabhängig vom Metrik-Magnet */
  cmd('guidePointSnap', 'View', 'Snap Guides to Points', '', () => { app.settings.guidePointSnap = app.settings.guidePointSnap === false; saveSettings(); { const b = document.querySelector('#btnGuidePt'); if (b) b.classList.toggle('on', app.settings.guidePointSnap !== false); } changed('view'); }, { checked: () => app.settings.guidePointSnap !== false, syn: 'guide snap nodes points magnet' }); /* juju 22.12.: eigener Knopf */
  cmd('guideSnap', 'View', 'Snap to Guides', '', () => { app.settings.guideSnap = app.settings.guideSnap !== true; saveSettings(); { const b = document.querySelector('#btnGuideSnap'); if (b) b.classList.toggle('on', app.settings.guideSnap === true); } toast(app.settings.guideSnap ? 'Points and the selection frame snap to guides.' : 'No snapping to guides.', 'ok', 1800); }, { checked: () => app.settings.guideSnap === true, syn: 'guides hilfslinien einrasten snap magnet' });
  cmd('toggleSmooth', 'Path', 'Toggle Corner / Smooth', 'Enter', toggleSmooth, { enabled: S, when: 'edit' });
  cmd('toggleSmoothKeep', '', 'Toggle Corner / Smooth (keep shape)', 'Alt+Enter', () => editLayer('Toggle Corner / Smooth', (L) => { for (const [ci, i] of selNodes()) { const q = L.paths[ci].pts[i]; q.smooth = !q.smooth; } }), { enabled: S, when: 'edit' });
  cmd('setStart', 'Path', 'Set Start Point', 'Ctrl+Alt+S', setStart, { enabled: S });
  cmd('connectNodes', 'Path', 'Connect Nodes', '', connectNodes, { enabled: () => S() && openEnds().length === 2 });
  cmd('closePaths', 'Path', 'Close Open Paths', '', closePaths, { enabled: () => E() && activeLayer().paths.some((P) => !P.closed) });
  // Ductus-Ergänzung (juju): offenen Pfad glatt schließen – Endgriffe gespiegelt (gleicher Winkel, gleiche Länge wie auf der anderen Seite)
  const openTargets = (L) => { const sel = new Set(selNodes().map(([ci]) => ci)); const all = L.paths.map((P, ci) => ci).filter((ci) => !L.paths[ci].closed && L.paths[ci].pts.length > 1); const s2 = all.filter((ci) => sel.has(ci)); return s2.length ? s2 : all; };
  cmd('closePathSmooth', 'Path', 'Close Path Smoothly', '', () => editLayer('Close Path', (L) => { for (const ci of openTargets(L)) { const P = L.paths[ci]; const F = P.pts[0], Ln = P.pts[P.pts.length - 1];
      if (len(sub(F.a, Ln.a)) < 0.5) { F.l = Ln.l.slice(); P.pts.pop(); P.closed = true; F.smooth = !same(F.l, F.a) && !same(F.r, F.a); continue; }
      if (!same(F.r, F.a)) { F.l = sub(F.a, sub(F.r, F.a)).map((v) => Math.round(v * 10) / 10); F.smooth = true; }
      if (!same(Ln.l, Ln.a)) { Ln.r = sub(Ln.a, sub(Ln.l, Ln.a)).map((v) => Math.round(v * 10) / 10); Ln.smooth = true; }
      P.closed = true; } }), { enabled: () => E() && activeLayer().paths.some((P) => !P.closed), syn: 'close path smooth mirror handles illustrator join' });
  hooks.ctx.push((d, ids) => (d.where !== 'font' && isEdit() && activeLayer() && activeLayer().paths.some((P) => !P.closed) ? ids.concat(['-', 'closePathSmooth']) : ids));
  cmd('alwaysCenter', 'View', 'Always Center Active Glyph', '', () => { app.settings.alwaysCenter = !app.settings.alwaysCenter; saveSettings(); if (app.settings.alwaysCenter && isEdit()) { ensureVisible(); drawEdit(); } }, { checked: () => !!app.settings.alwaysCenter, syn: 'center active glyph scroll follow' });
  { let lastAct = ''; onChange(() => { if (!app.settings.alwaysCenter || !isEdit()) return; const t = curTab(); const key = app.tab + ':' + t.active; if (key === lastAct) return; lastAct = key; ensureVisible(); drawEdit(); }); }
  hooks.ctx.push((d, ids) => (d.where !== 'font' && isEdit() && !app.sel.size ? ids.concat(['-', 'alwaysCenter']) : ids));
  /* Maske wie Glyphs: der Pfad stanzt die Formen darunter nicht destruktiv aus (beim Export gerechnet) */
  const maskSel = () => { const L0 = isEdit() && activeLayer(); return L0 ? selPathIdx().filter((i) => L0.paths[i] && L0.paths[i].closed) : []; };
  cmd('pathMask', 'Path', 'Mask', '', () => { const ix = maskSel(); const on = !ix.every((i) => +((activeLayer().paths[i].attr || {}).mask) === 1);
    editLayer('Mask', (L2) => { for (const i of ix) { const P = L2.paths[i]; if (on) P.attr = { ...(P.attr || {}), mask: 1 }; else if (P.attr) { delete P.attr.mask; if (!Object.keys(P.attr).length) delete P.attr; } } }); },
    { enabled: () => maskSel().length > 0, checked: () => { const ix = maskSel(); return ix.length > 0 && ix.every((i) => +((activeLayer().paths[i].attr || {}).mask) === 1); }, syn: 'mask cut subtract knockout' });
  hooks.ctx.push((d, ids) => (d.where !== 'font' && isEdit() && maskSel().length ? ids.concat(['-', 'pathMask']) : ids));
  cmd('guideLock', 'Path', 'Lock Guide', '', () => guideFlag('locked', 'Lock Guide'), { enabled: () => selGuide() >= 0, syn: 'guide lock' });
  cmd('guideUnlockAll', 'Path', 'Unlock All Guides', '', () => editLayer('Unlock Guides', (L2) => { for (const g of L2.guides || []) delete g.locked; }), { enabled: () => !!(activeLayer() && (activeLayer().guides || []).some((g) => g.locked)) });
  cmd('guideMeasure', 'Path', () => { const L0 = activeLayer(); const g = L0 && L0.guides && L0.guides[selGuide()]; return g && g.measure ? 'Hide Measurements' : 'Show Measurements'; }, '', () => guideFlag('measure', 'Measurement Guide'), { enabled: () => selGuide() >= 0, syn: 'measurement guide distances' });
  cmd('guideRotate', 'Path', 'Rotate Guide 90°', '', () => { const k = selGuide(); if (k >= 0) window.dispatchEvent(new CustomEvent('ff-guide-rot', { detail: { k } })); }, { enabled: () => selGuide() >= 0 });
  hooks.ctx.push((d, ids) => { if (d.where === 'font' || !isEdit()) return ids; const L0 = activeLayer(); if (selGuide() >= 0) return ids.concat(['-', 'guideLock', 'guideMeasure', 'guideRotate', 'guideGlobal']); if (L0 && (L0.guides || []).some((g) => g.locked)) return ids.concat(['-', 'guideUnlockAll']); return ids; });
  cmd('openCorner', 'Path', 'Open Corners', '', openCorner, { enabled: () => S() && selNodes().some(([ci, i]) => { const P = activeLayer().paths[ci]; return P && P.closed && !P.pts[i].smooth; }) });
  cmd('reconnectNodes', 'Path', 'Reconnect Nodes', '', reconnectNodes, { enabled: () => S() && selNodes().length >= 2 });
  cmd('addGuide', 'Path', 'Add Guide', '', addGuide, { enabled: E });
  cmd('addGlobalGuide', 'Path', 'Add Global Guide', '', () => addGuide(true), { enabled: E, syn: 'master guide red' });
  cmd('sharpenCorner', 'Path', 'Sharpen Corner', '', () => { /* ein Punkt: mit dem Nachbarn der runden (bei zwei: kürzeren) Ecken-Kurve zusammenführen */
    const sn = selNodes(); if (sn.length === 1) { const [ci, i] = sn[0]; const P = activeLayer().paths[ci]; const n = P.pts.length; const cand = [];
      for (const j of [(i - 1 + n) % n, (i + 1) % n]) { if (!P.closed && (j === i - 1 + n || (i === 0 && j === n - 1) || (i === n - 1 && j === 0))) continue; const [A, B] = j === (i + 1) % n ? [P.pts[i], P.pts[j]] : [P.pts[j], P.pts[i]]; const curve = !near(A.r, A.a) || !near(B.l, B.a); cand.push({ j, curve, d: Math.hypot(A.a[0] - B.a[0], A.a[1] - B.a[1]) }); }
      const c = cand.filter((x) => x.curve).sort((a, b) => a.d - b.d)[0] || cand.sort((a, b) => a.d - b.d)[0]; if (c) app.sel.add('n:' + ci + ':' + c.j); }
    reconnectNodes('Sharpen Corner'); }, { enabled: () => S() && selNodes().length >= 1 });
  todo('toCubic', 'Path', 'Convert to Cubic'); todo('toQuadratic', 'Path', 'Convert to Quadratic'); cmd('addHHint', 'Path', 'Add Horizontal Hint', '', () => addStemHint(true), { enabled: () => isEdit() && (selNodes().length >= 1 || !!(ctxPoint() && !app.sel.size)), syn: 'stem hint hinting' }); cmd('removeHints', 'Path', 'Remove Hints', '', () => { const sn = new Set(selNodes().map((x) => x.join(':'))); editLayer('Remove Hints', (L) => { L.hints = sn.size ? (L.hints || []).filter((h) => h.raw || (!sn.has(h.o.join(':')) && !sn.has(h.t.join(':')))) : (L.hints || []).filter((h) => h.raw); if (!L.hints.length) delete L.hints; }); }, { enabled: () => isEdit() && !!(activeLayer() && activeLayer().hints && activeLayer().hints.length), syn: 'stem hint delete' }); cmd('addVHint', 'Path', 'Add Vertical Hint', '', () => addStemHint(false), { enabled: () => isEdit() && (selNodes().length >= 1 || !!(ctxPoint() && !app.sel.size)), syn: 'stem hint hinting' });
  cmd('flipH', 'Path', 'Flip Horizontally', 'Ctrl+Alt+H', () => flipDir('Flip', 'x'), { enabled: E });
  cmd('flipV', 'Path', 'Flip Vertically', 'Ctrl+Alt+Shift+V' /* K019: Strg+Alt+V gehört Paste Special (⌘⌥V) */, () => flipDir('Flip', 'y'), { enabled: E });
  cmd('rotL', 'Path', 'Rotate 90° Left', '', () => rotate(90), { enabled: E });
  cmd('rotR', 'Path', 'Rotate 90° Right', '', () => rotate(-90), { enabled: E });
  cmd('scaleSel', 'Path', 'Scale…', '', () => { const v = +($('#scalePct') || {}).value || 100; app.settings.scalePct = v; saveSettings(); transformSel('Scale', (p, c) => [c[0] + (p[0] - c[0]) * v / 100, c[1] + (p[1] - c[1]) * v / 100]); }, { enabled: E });
  cmd('rotateSel', 'Path', 'Rotate…', '', () => { const v = +($('#rotDeg') || {}).value || 0; app.settings.rotDeg = v; saveSettings(); rotate(v); }, { enabled: E });
  cmd('scaleDown', 'Path', 'Scale Down', '', () => scaleBy(false), { enabled: E }); cmd('scaleUp', 'Path', 'Scale Up', '', () => scaleBy(true), { enabled: E });
  cmd('rotCcw', 'Path', 'Rotate Counterclockwise', '', () => rotateBy(1), { enabled: E }); cmd('rotCw', 'Path', 'Rotate Clockwise', '', () => rotateBy(-1), { enabled: E });
  cmd('slantLeft', 'Path', 'Slant Left', '', () => slantBy('x', -1), { enabled: E }); cmd('slantRight', 'Path', 'Slant Right', '', () => slantBy('x', 1), { enabled: E, syn: 'italic skew oblique' });
  cmd('slantDown', 'Path', 'Slant Vertically Down', '', () => slantBy('y', -1), { enabled: E }); cmd('slantUp', 'Path', 'Slant Vertically Up', '', () => slantBy('y', 1), { enabled: E });
  cmd('alignTop', 'Path', 'Align Top', '', () => align('top'), { enabled: S }); cmd('alignBottom', 'Path', 'Align Bottom', '', () => align('bottom'), { enabled: S });
  cmd('pathUnion', 'Path', 'Union', '', () => pathOp('union'), { enabled: E, syn: 'merge combine pathfinder' }); cmd('pathSubtract', 'Path', 'Subtract', '', () => pathOp('subtract'), { enabled: E, syn: 'minus cut pathfinder' }); cmd('pathIntersect', 'Path', 'Intersect', '', () => pathOp('intersect'), { enabled: E, syn: 'pathfinder' });
  cmd('alignLeft', 'Path', 'Align Left', '', () => align('left'), { enabled: S });
  cmd('alignCenterX', 'Path', 'Align Horizontal Centers', '', () => align('cx'), { enabled: S });
  cmd('alignRight', 'Path', 'Align Right', '', () => align('right'), { enabled: S });
  cmd('alignCenterY', 'Path', 'Align Vertical Centers', '', () => align('cy'), { enabled: S });
  // Filter
  cmd('rerunFilter', 'Filter', () => (lastFilterName ? 'Rerun: ' + lastFilterName : 'Rerun Last Filter'), 'Ctrl+R', () => { if (lastFilter) lastFilter(); }, { enabled: () => isEdit() && !!lastFilter });
  // Change Case (Seitenleiste wie Glyphs): ganze Textzeile in Groß-/Kleinbuchstaben/Titel
  const caseOf = (n, up) => { const g = app.font.glyph(n); const u = g && g.unicode != null ? g.unicode : (GW.glyphInfo(n.split('.')[0]) || {}).unicode;
    const suf = n.includes('.') ? n.slice(n.indexOf('.')) : '';
    if (u == null) return n; const ch = String.fromCodePoint(u); const c2 = up ? ch.toUpperCase() : ch.toLowerCase(); if (c2 === ch || [...c2].length !== 1) return n;
    const base = app.font.glyphForChar(c2); if (!suf) return base; const withSuf = base + suf; return app.font.glyph(withSuf) ? withSuf : n; };
  const changeCase = (mode) => { const t = curTab(); if (!t || !t.text) return; let start = true;
    t.text = t.text.map((n) => { if (n === '\n') { start = true; return n; } const g = app.font.glyph(n); const u = g && g.unicode != null ? g.unicode : null; const letter = u != null && /\p{L}/u.test(String.fromCodePoint(u));
      const up = mode === 'u' ? true : mode === 'l' ? false : start; const r = letter || u == null ? caseOf(n, up) : n; start = !(letter || (u == null && /^[A-Za-z]/.test(n))); return r; });
    changed('text'); };
  cmd('caseUpper', 'Edit', 'Change Case: Uppercase', '', () => changeCase('u'), { enabled: isEdit, syn: 'capitals upper case' });
  cmd('caseLower', 'Edit', 'Change Case: Lowercase', '', () => changeCase('l'), { enabled: isEdit, syn: 'small lower case' });
  cmd('caseTitle', 'Edit', 'Change Case: Title Case', '', () => changeCase('t'), { enabled: isEdit, syn: 'title case capitalize' });
  cmd('fOffset', 'Filter', 'Offset Curve…', '', () => offsetCurveDlg(), { enabled: E, syn: 'stroke expand outline thicken skeleton monoline' });
  registerFilters();
  // View
  cmd('zoomIn', 'View', 'Zoom In', 'Ctrl+Plus,Ctrl+=', () => { zoomBy(1.5); renderStatus(); }, { enabled: isEdit });
  cmd('zoomOut', 'View', 'Zoom Out', 'Ctrl+Minus', () => { zoomBy(1 / 1.5); renderStatus(); }, { enabled: isEdit });
  // Fit Curve palette + Balance + Dimensions
  const curveSel = (L) => { const by = new Map(); for (const [ci, i] of selNodes()) { if (!by.has(ci)) by.set(ci, []); by.get(ci).push(i); } if (!by.size) L.paths.forEach((P, ci) => by.set(ci, null)); return by; };
  const applyCurve = (label, fn) => { let n = 0; editLayer(label, (L) => { for (const [ci, idx] of curveSel(L)) { const P = L.paths[ci]; if (!P) continue; const r = fn(P.pts, P.closed, idx); n += r.changed; r.pts.forEach((q, k) => { P.pts[k].l = q.l.map(Math.round); P.pts[k].r = q.r.map(Math.round); }); } }); if (!n) toast('Select curve segments (both of their nodes) first.', 'info', 2500); };
  for (let i = 1; i <= 8; i++) cmd('fitCurve' + i, 'Path', 'Fit Curve ' + i, 'Alt+' + i, () => { const [lo, hi] = fitRange(); const pc = lo + (hi - lo) * (i - 1) / 7; applyCurve('Fit Curve', (pts, cl, sel) => fitCurve(pts, cl, sel, pc)); }, { enabled: E, syn: 'tension handles curve' });
  cmd('balanceHandles', 'Path', 'Balance Handles', '', () => applyCurve('Balance Handles', (pts, cl, sel) => balanceHandles(pts, cl, sel)), { enabled: E, syn: 'tunni harmonize equalize' });
  cmd('measureDims', 'Glyph', 'Measure Dimensions', '', () => { const r = measureDimensions((n) => app.font.glyph(n) ? app.font.flatPaths(n, app.master).filter((P) => P.closed !== false) : null, Object.assign({}, app.font.project, app.font.project.masters.find((x) => x.name === app.master))); if (!Object.keys(r).length) { toast('Draw H, O, n, o or t first – the values are measured from them.', 'info', 3000); return; } editFont('Measure Dimensions', (F) => { const M = F.project.masters.find((x) => x.name === app.master); M.dims = Object.assign(M.dims || {}, r); }); changed('font'); renderSidebar(); toast('Measured: ' + Object.entries(r).map(([k, v]) => k + ' ' + v).join(', '), 'ok', 3000); }, { enabled: isEdit, syn: 'stems stem width dimensions' });
  cmd('zoomFit', 'View', 'Zoom to Active Layer', 'Ctrl+0', () => { fitView(curTab()); drawEdit(); }, { enabled: isEdit });
  cmd('zoomActual', 'View', 'Zoom to Actual Size', 'Ctrl+Alt+0', () => { const t = curTab(); if (t.view) { zoomBy(1 / t.view.s); /* Handbuch: eine Font-Einheit = ein Bildpunkt */ } }, { enabled: isEdit });
  cmd('newTab', 'View', 'New Tab', 'Ctrl+T', () => { const n = isFont() && app.fontSel.size ? [...app.fontSel] : activeGlyphName() ? [activeGlyphName()] : []; openEdit(n, true); setTool('text'); });
  const selPaths = () => { const L = activeLayer(); const out = new Set(); if (!L) return out; for (const k of app.sel) { const t = k.split(':'); if ((t[0] === 'n' || t[0] === 'h') && L.paths[+t[1]]) out.add(+t[1]); } return out; };
  cmd('lockPath', 'Path', 'Lock Path', '', () => { const ps = selPaths(); editLayer('Lock Path', (L) => { for (const ci of ps) L.paths[ci].locked = true; }); app.sel.clear(); changed('sel'); toast(ps.size + ' path(s) locked. Path › Unlock All Paths makes them editable again.', 'ok', 2200); }, { enabled: () => isEdit() && selPaths().size > 0, syn: 'sperren lock schloss' });
  cmd('unlockPaths', 'Path', 'Unlock All Paths', '', () => editLayer('Unlock Paths', (L) => { L.paths.forEach((P) => { delete P.locked; }); }), { enabled: () => { const L = isEdit() && activeLayer(); return !!(L && L.paths.some((P) => P.locked)); }, syn: 'entsperren unlock' });
  cmd('focusPath', 'Path', 'Focus on Selected Path', '', () => { pathFocus.glyph = activeGlyphName(); pathFocus.set = selPaths(); app.sel.clear(); changed('sel'); toast('Only the focused path can be edited. Path › Clear Focus shows all again.', 'info', 2200); }, { enabled: () => isEdit() && selPaths().size > 0, syn: 'fokus isolieren isolate' });
  cmd('clearFocus', 'Path', 'Clear Focus', '', () => { pathFocus.set = null; pathFocus.glyph = null; changed('sel'); }, { enabled: () => pathFocus.set != null, syn: 'fokus aufheben' });
  const lockTargets = () => (isFont() ? [...app.fontSel] : activeGlyphName() ? [activeGlyphName()] : []).map((n) => app.font.glyph(n)).filter(Boolean);
  cmd('lockGlyph', 'Glyph', () => (lockTargets().some((g) => g.extra && +g.extra.locked) ? 'Unlock Glyph' : 'Lock Glyph'), '', () => { const gs = lockTargets(); const on = !gs.some((g) => g.extra && +g.extra.locked); editFont(on ? 'Lock Glyph' : 'Unlock Glyph', () => { for (const g of gs) { const ex = { ...(g.extra || {}) }; if (on) ex.locked = 1; else delete ex.locked; g.extra = ex; } }); toast(on ? 'Locked: the outlines cannot be changed by accident.' : 'Unlocked.', 'ok', 1800); }, { enabled: () => lockTargets().length > 0, checked: () => lockTargets().some((g) => g.extra && +g.extra.locked), syn: 'sperren schloss glyphe lock' });
  cmd('closeTab', 'View', 'Close Tab', 'Ctrl+Shift+W', () => closeTab(app.tab), { enabled: isEdit });
  cmd('closeOtherTabs', '', 'Close Other Tabs', 'Alt+Shift+W', () => { const keep = app.tabs[app.tab]; for (let i = app.tabs.length - 1; i >= 0; i--) if (app.tabs[i] !== keep && app.tabs[i].type !== 'font') closeTab(i); showTab(app.tabs.indexOf(keep)); }, { enabled: () => app.tabs.filter((t) => t.type !== 'font').length > 1, syn: 'alle anderen tabs schließen' });
  cmd('reopenTab', '', 'Reopen Closed Tab', 'Ctrl+Alt+Shift+W', () => { const t = closedTabs.pop(); if (!t) return; app.tabs.push(t); showTab(app.tabs.length - 1); }, { enabled: () => closedTabs.length > 0, syn: 'tab wiederherstellen restore' });
  cmd('nextTab', 'View', 'Next Tab', 'Ctrl+Tab', () => showTab((app.tab + 1) % app.tabs.length), { enabled: () => app.tabs.length > 1 });
  cmd('prevTab', 'View', 'Previous Tab', 'Ctrl+Shift+Tab', () => showTab((app.tab - 1 + app.tabs.length) % app.tabs.length), { enabled: () => app.tabs.length > 1 });
  for (const [id, lb, v] of [['gridView', 'Grid View', 'grid'], ['listView', 'List View', 'list']]) cmd(id, '', lb, '', () => { const bt = document.querySelector('.flSeg [data-fl="' + v + '"]'); if (bt) bt.click(); else { app.settings.fontListView = v === 'list'; saveSettings(); } renderViewBtns(); }, { enabled: () => isFont() });
  cmd('fontTab', 'View', 'Show Font Overview', 'Ctrl+Alt+1', () => showTab(0));
  for (let i = 2; i <= 9; i++) cmd('gotoTab' + i, '', 'Go to Tab ' + i, 'Ctrl+Alt+' + i, () => { if (app.tabs[i - 1]) showTab(i - 1); }); /* Handbuch: ⌘⌥2…9 wechselt zum Reiter */
  cmd('nextGlyph', 'View', 'Show Next Glyph', 'End,PageDown', () => stepGlyph(1), { enabled: isEdit });
  cmd('prevGlyph', 'View', 'Show Previous Glyph', 'Home,PageUp', () => stepGlyph(-1), { enabled: isEdit });
  cmd('nextGlyphF', '', 'Show Next Glyph in Font View Selection', 'Shift+End', () => stepGlyph(1, true), { enabled: isEdit });
  cmd('prevGlyphF', '', 'Show Previous Glyph in Font View Selection', 'Shift+Home', () => stepGlyph(-1, true), { enabled: isEdit });
  cmd('nextInLine', 'View', 'Next Glyph in Line', '', () => { const t = curTab(); let i = t.active + 1; while (i < t.text.length && t.text[i] === '\n') i++; if (i < t.text.length) { t.active = i; app.sel.clear(); changed('active'); ensureVisible(); } }, { enabled: () => isEdit() && app.tool !== 'text' });
  cmd('prevInLine', 'View', 'Previous Glyph in Line', '', () => { const t = curTab(); let i = t.active - 1; while (i >= 0 && t.text[i] === '\n') i--; if (i >= 0) { t.active = i; app.sel.clear(); changed('active'); ensureVisible(); } }, { enabled: () => isEdit() && app.tool !== 'text' });
  for (let i = 0; i < 9; i++) cmd('master' + (i + 1), 'View', () => 'Master ' + (i + 1) + (app.font.masters[i] ? ': ' + app.font.masters[i] : ''), 'Ctrl+' + (i + 1), () => setMaster(i), { enabled: () => !!app.font.masters[i], hideDisabled: true });
  toggle('nodeLabels', 'View', 'Node Labels', '', 'nodeLabels');
  toggle('showHandles', 'View', 'Show Handles', '', 'showHandles');
  toggle('toggleMetrics', 'View', 'Show Metrics', 'Ctrl+Shift+M', 'showMetrics');
  toggle('showMetricNames', 'View', 'Show Metrics Names', '', 'showMetricNames');
  toggle('showAnchors', 'View', 'Show Anchors', '', 'showAnchors');
  cmd('toggleInfo', 'View', 'Show Info', 'Ctrl+Shift+I', () => { if (isFont()) app.settings.fontInfoPanel = app.settings.fontInfoPanel === false; else app.settings.infoBox = !app.settings.infoBox; saveSettings(); renderViewBtns(); renderInfo(); changed('view'); }, { checked: () => (isFont() ? app.settings.fontInfoPanel !== false : !!app.settings.infoBox) });
  toggle('showBackground', 'View', 'Show Background', 'Ctrl+Shift+B', 'showBackground');
  todo('showImage', 'View', 'Show Image');
  toggle('showGuides', 'View', 'Show Guides', 'Ctrl+Shift+L', 'showGuides');
  todo('showMeasure', 'View', 'Show Measurement Line', 'Ctrl+Alt+L');
  todo('showAnnotations', 'View', 'Show Annotations');
  cmd('showBBox', 'View', 'Show Bounding Box', 'Ctrl+Alt+Shift+B', () => { app.settings.selBox = app.settings.selBox === false; saveSettings(); changed('view'); }, { checked: () => app.settings.selBox !== false, syn: 'transform knobs scale rotate frame rahmen' }); /* Handbuch: schaltet den Auswahlrahmen mit den Griffen */
  cmd('shapeOrder', 'View', 'Show Shape Order', '', () => { app.settings.shapeOrder = app.settings.shapeOrder !== true; saveSettings(); changed('view'); }, { checked: () => app.settings.shapeOrder === true, /* HS3-096: Standard aus wie Glyphs 4 */ syn: 'path order compatibility colors numbers' });
  toggle('fillPreview', 'View', 'Fill Preview', '', 'fillPreview');
  toggle('showGrid', 'View', 'Show Grid (when zoomed in)', '', 'showGrid', null, { syn: 'raster grid spacing' });
  cmd('gridSettings', 'View', 'Grid Spacing…', '', () => openFontInfo('other'), { syn: 'raster grid units upm' });
  toggle('showMasters', 'View', 'Show Master Compatibility', 'Ctrl+Alt+N', 'showMasters', null, { syn: 'masters compare overlay interpolation' });
  todo('showPixel', 'View', 'Show Pixel Preview');
  todo('showGroups', 'View', 'Show Group Members');
  todo('showSpeedPunk', 'View', 'Show Curvature', 'Ctrl+Shift+X');
  toggle('showStems', 'View', 'Show Stem Thickness', 'Alt+S', 'showStems');
  cmd('fullscreen', 'View', 'Enter Full Screen', 'F11', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); });
  // Script
  todo('installPython', 'Script', 'Install Python Runtime');
  todo('runLastScript', 'Script', 'Run Last Script', 'Ctrl+Alt+R');
  todo('scriptsFolder', 'Script', 'Open Scripts Folder', 'Ctrl+Alt+Shift+Y');
  // Window
  todo('glyphInfoWin', 'Window', 'Glyph Info');
  todo('macroPanel', 'Window', 'Macro Panel');
  toggle('toggleSidebar', 'Window', 'Palette', 'Ctrl+Alt+P', 'sidebar', () => { renderViewBtns(); renderSidebar(); });
  cmd('kerning', 'Window', 'Kerning', 'Ctrl+Alt+K', openKerning, { syn: 'pairs spacing' });
  cmd('welcome2', 'Window', 'Start Window', '', showWelcome);
  todo('glyphPanel', 'Window', 'Glyph Panel');
  todo('pluginManager', 'Window', 'Plugin Manager');
  toggle('togglePreview', 'View', 'Show Preview', '', 'preview', () => { renderViewBtns(); requestAnimationFrame(drawPreview); });
  cmd('textPreview', 'Window', 'Text Preview', '', () => toggleTextPreview(), { enabled: () => !!app.font, syn: 'preview window sample text proof waterfall' }); registerTextPreviewCmds();
  // Kerning at the text cursor (no menu, but shortcuts + command search)
  const kernPair = () => { const t = curTab(); const c = t.cursor ?? 0; const a = nameAt(t, c - 1), b = nameAt(t, c); return a && b && a !== '\n' && b !== '\n' ? [a, b] : null; };
  const kernOK = () => isEdit() && app.tool === 'text' && !!kernPair() && curTab().kern !== false;
  const KM = { true: 'On', false: 'Off', locked: 'Locked' };
  cmd('kernMode', 'View', () => 'Kerning: ' + KM[String(isEdit() ? curTab().kern ?? true : true)], '', () => { const t = curTab(); const cur = t.kern ?? true; t.kern = cur === true ? false : cur === false ? 'locked' : true; changed('text'); toast(t.kern === false ? 'Kerning off in this tab: no kerning shown, kerning shortcuts are off.' : t.kern === 'locked' ? 'Kerning locked: kerning is shown, spacing shortcuts are off so you only change kerning.' : 'Kerning on.', 'info', 2600); }, { enabled: isEdit, syn: 'kerning modus aus an gesperrt locked' });
  for (const [id, lbl, keys, d] of [['kernMinus1', 'Kerning −1', 'Ctrl+Alt+ArrowRight', -1], ['kernPlus1', 'Kerning +1', 'Ctrl+Alt+ArrowLeft', 1], ['kernMinus', 'Kerning −10', 'Ctrl+Alt+Shift+ArrowRight', -10], ['kernPlus', 'Kerning +10', 'Ctrl+Alt+Shift+ArrowLeft', 10]])
    cmd(id, 'Kerning', lbl + ' (at text cursor)', keys, () => { const pr = kernPair(); if (pr) adjustKern(pr[0], pr[1], d); }, { enabled: kernOK, disabledMsg: 'Kerning: choose the Text tool (T) and place the cursor between two glyphs.' });
  const kernPairR = () => { const t = curTab(); const c = t.cursor ?? 0; const a = nameAt(t, c), b = nameAt(t, c + 1); return a && b && a !== '\n' && b !== '\n' ? [a, b] : null; };
  for (const [id, lbl, d] of [['kernRPlus1', 'Kerning right side +1', 1], ['kernRMinus1', 'Kerning right side −1', -1], ['kernRPlus', 'Kerning right side +10', 10], ['kernRMinus', 'Kerning right side −10', -10]])
    cmd(id, 'Kerning', lbl + ' (current and right glyph; key: AltGr+' + (d > 0 ? '→' : '←') + (Math.abs(d) === 10 ? ' with Shift' : '') + ')', '', () => { const pr = kernPairR(); if (pr) adjustKern(pr[0], pr[1], d); }, { enabled: () => isEdit() && app.tool === 'text' && !!kernPairR(), disabledMsg: 'Kerning: choose the Text tool (T) and place the cursor before a glyph that has a right neighbour.' });
  cmd('openGlyph', 'Glyph', 'Open in Tab', 'Enter', () => openSelected(false), { enabled: () => isFont() && app.fontSel.size > 0 });
  cmd('openGlyphNewTab', 'Glyph', 'Open in New Tab', 'Ctrl+Enter,Ctrl+ArrowDown', () => openSelected(true), { enabled: () => isFont() && app.fontSel.size > 0 });
  cmd('tool_lasso', 'Tool', 'Lasso Select (Shift+V switches between rectangle and lasso)', 'Shift+V', () => { app.settings.lasso = app.tool === 'select' ? !app.settings.lasso : true; setTool('select'); toast(app.settings.lasso ? 'Lasso selection' : 'Rectangle selection'); }, { enabled: () => isEdit(), tool: true });
  cmd('shapeToggle', 'Tool', 'Primitives: Rectangle ↔ Oval', 'Shift+F', () => { app.settings.shapeKind = app.settings.shapeKind === 'oval' ? 'rect' : 'oval'; saveSettings(); setTool('shape'); renderTools && renderTools(); toast(app.settings.shapeKind === 'oval' ? 'Oval' : 'Rectangle', 'info', 900); }, { enabled: isEdit, tool: true }); /* wie Glyphs: Umschalt+F wechselt die Grundform */
  for (const t of TOOLS) cmd('tool_' + t.id, 'Tool', typeof t.label === 'function' ? t.label() : t.label, t.key, t.run || (() => setTool(t.id)), { enabled: () => isEdit() || t.id === 'text', tool: true });
  cmd('tool_knife', 'Tool', 'Knife (drag a line across a path)', '', () => { app.settings.cutKind = 'knife'; saveSettings(); setTool('knife'); }, { enabled: () => isEdit(), tool: true });
  cmd('tool_eraseKnife', 'Tool', 'Erase ↔ Knife', ERASE_ON ? 'Shift+E' : '', () => { app.settings.cutKind = app.tool === 'knife' || (app.tool !== 'erase' && app.settings.cutKind === 'knife') ? 'erase' : 'knife'; saveSettings(); setTool(app.settings.cutKind === 'knife' ? 'knife' : 'erase'); }, { enabled: () => ERASE_ON && isEdit(), tool: true });
  // Help
  cmd('shortcuts', 'Help', 'Keyboard Shortcuts', 'F1', showShortcuts);
  cmd('palette2', 'Help', 'Find Command…', '', palOpen);
}
// Menu layout: '-' = separator, { sub, items } = submenu
export const MENU_SPEC = {
  File: ['new', 'newFromSets', 'newProject', 'open', { sub: 'Open Recent', items: () => recentItems() }, '-', 'close', 'save', 'saveAs', 'saveAll', 'revert', '-', 'fontInfo', { sub: 'Import', items: ['importFea', 'importIcons', 'importSymbolTemplate'] }, 'export', 'generateInstances', '-', 'pageSetup', 'print', '-', 'exportIconSheet', '-', 'quit'],
  Edit: ['undo', 'redo', '-', 'cut', 'copy', 'paste', 'pasteSpecial', 'delete', 'selectAll', 'deselect', 'invertSel', 'keepSelSync', '-', { sub: 'Find', items: ['find', 'replaceOne', 'findReplace', 'findNext', 'findPrev', 'useSelFind', 'useSelReplace', '-', 'palette'] }, 'sampleText', 'placeholder', 'showAllMasters', 'infoSel', { sub: 'Other', items: ['nextSample', 'prevSample', 'commentSel', 'shiftRight', 'shiftLeft', '-', 'duplicate', 'welcome'] }, '-', 'validate', 'compareFonts', 'compareFamily', '-', 'allMasters', '-', 'selectOutlineErrors'],
  Glyph: ['addGlyphs', 'newGlyph', 'deleteGlyphs', 'duplicateGlyph', 'updateGlyphInfo', 'updateMetrics', 'transformMetrics', '-', 'addComponent', 'createComposite', 'decompose', 'compFromSel', 'addImage', '-', 'autoAnchors', 'resetAnchors', '-', 'renameGlyph', 'toggleExport', 'copyNames', 'addAnchor', 'realignComps', 'updateMetricsAll', '-', 'hangulJamo', 'hangulSyllables', '-', 'lockGlyph', '-', 'autoSpacing'],
  Path: ['reverse', 'correctDirection', 'correctDirectionAll', 'roundCoords', 'tidy', 'addExtremes', 'forceExtremes', 'removeOverlap', 'transformations', '-', 'alignSel', '-', 'bgEdit', 'bgCopy', 'bgAdd', 'assignBg', 'bgSwap', 'interpolateBg', '-', { sub: 'Other', items: ['reconnectNodes', 'openCorner', 'sharpenCorner', 'toCubic', 'toQuadratic', 'addHHint', 'addVHint', '-', 'removeHints', 'connectNodes', 'closePaths', 'addGuide', 'toggleSmooth', 'setStart', 'pathMask', '-', 'flipH', 'flipV', 'rotL', 'rotR', 'scaleSel', 'rotateSel', '-', 'alignLeft', 'alignCenterX', 'alignRight', 'alignTop', 'alignCenterY', 'alignBottom', '-', 'pathUnion', 'pathSubtract', 'pathIntersect', '-', 'slantLeft', 'slantRight', '-'] }, '-', 'harmonize', 'cursivy', '-', 'addGhostHint', 'flipGhostHint', 'addTTStem', 'addTTAnchor', 'addTTInterpolate', 'addTTDelta', 'removeTTHints', '-', 'lockPath', 'unlockPaths', 'focusPath', 'clearFocus'],
  Filter: ['rerunFilter', '-', 'fShapeOrder', 'fExtrude', 'fGlyphImage', 'fOffset', 'fRoughen', 'fRoundCorners', 'fHatch', 'fRoundedFont', '-', 'fPixelate', '-', 'fScaler'],
  View: ['zoomIn', 'zoomOut', 'zoomFit', 'zoomActual', '-', 'newTab', 'closeTab', { sub: 'Navigation', items: ['fontTab', 'nextTab', 'prevTab', '-', 'nextGlyph', 'prevGlyph', 'nextInLine', 'prevInLine', '-', 'master1', 'master2', 'master3', 'master4', 'master5', 'master6', 'master7', 'master8', 'master9'] }, '-', { sub: 'Show Nodes', items: ['nodesFg', 'nodesBg', 'extraNodes', 'nodeLabels', '-', 'showHandles'] }, 'toggleMetrics', 'showMetricNames', 'showHints', 'showAnchors', 'toggleInfo', 'showBackground', 'showImage', 'showGuides', 'showMeasure', 'showAnnotations', 'showBBox', 'fillPreview', '-', 'showMasters', 'showPixel', 'showGroups', 'showSpeedPunk', 'showStems', 'fullscreen', '-', 'showGrid', 'gridSettings', '-', 'fixCompat', '-', 'textRTL', 'arabicForms', 'showMarkCloud', 'ttView', 'ttPointIdx', '-', 'showPathErrors', '-', 'metricMagnet', 'pointSnap', 'guideSnap', 'guidePointSnap', 'showAngled', 'shapeOrder'],
  Script: ['installPython', '-', 'runLastScript', 'scriptsFolder'],
  Window: ['minimize', 'zoomWindow', '-', 'glyphInfoWin', 'macroPanel', 'toggleSidebar', 'kerning', 'welcome2', 'glyphPanel', 'pluginManager', 'previewPanel', 'textPreview', '-', 'colorPalettes', 'hintingPreview', 'ttfAutohint', '-', 'wordOMat'],
  Help: ['palette2', '-', 'shortcuts'], /* K265: Suche oben im Help-Menü wie Glyphs */
};
function recentItems() { const r = app.settings.recent || []; return r.length ? r.map((n) => ({ label: n, run: () => openRecent(n) })).concat(['-', { label: 'Clear Menu', run: () => { app.settings.recent = []; saveSettings(); } }]) : [{ label: 'No recent files', disabled: true }]; }
// ---- File ----
async function closeFont() {
  if (isDirty()) { const r = await dialog('Close', '<p>The font has unsaved changes.</p>', [{ label: 'Cancel' }, { label: 'Save', value: 'save' }, { label: 'Don’t Save', value: 'ok', primary: true }]); if (r === 'save') { if (!(await save())) return; } else if (r !== 'ok') return; }
  if (closeCurrentDoc()) return; /* weitere offene Dokumente: zum nächsten wechseln */
  setFont(Font.create('Untitled'), 'Untitled.glyphs'); app.font.rev = app.savedRev; markBlank(); showWelcome();
}
async function revertFont() {
  const h = app.fileHandle; if (!h) return; const r = await dialog('Revert', '<p>Discard all changes since the last save?</p>', [{ label: 'Cancel' }, { label: 'Revert', primary: true, value: 'ok' }]); if (r !== 'ok') return;
  try { const f = await h.getFile(); openText(await f.text(), app.fileName); app.fileHandle = h; } catch (e) { toast('Could not read the file again: ' + e.message, 'err'); }
}
const SET_LABELS = { 'Großbuchstaben': 'Uppercase A–Z', 'Kleinbuchstaben': 'Lowercase a–z', 'Ziffern': 'Figures 0–9', 'Satzzeichen': 'Punctuation', 'Symbole': 'Symbols', 'Deutsch': 'German', 'Westeuropa': 'Western European', 'Mitteleuropa': 'Central European (Latin Extended-A)' };
async function newFromSetsDlg() {
  const sets = Object.entries(GW.CHAR_SETS).filter(([, v]) => v);
  const body = '<input type="text" id="dlgFam" value="Untitled" spellcheck="false"><p style="margin-top:10px">Glyph sets</p>' + sets.map(([k, v], i) => '<label class="chk"><input type="checkbox" data-set="' + esc(k) + '"' + (i < 4 ? ' checked' : '') + '> ' + esc(SET_LABELS[k] || k) + ' <span class="muted">(' + [...v].length + ')</span></label>').join('');
  const r = await dialog('New from Glyph Sets', body, [{ label: 'Cancel' }, { label: 'Create', primary: true, value: 'ok' }]); if (r !== 'ok') return;
  const fam = $('#dlgFam').value.trim() || 'Untitled'; let chars = 'ˇ'.slice(1);
  document.querySelectorAll('[data-set]').forEach((c) => { if (c.checked) chars += GW.CHAR_SETS[c.dataset.set]; });
  const f = Font.create(fam); for (const g of [...f.glyphs]) if (g.name !== 'space') f.removeGlyph ? f.removeGlyph(g.name) : null;
  f.addGlyph('space'); for (const ch of new Set([...chars])) { if (ch === ' ') continue; f.addGlyph(f.glyphForChar(ch)); }
  f.rev = 0; setFont(f, fam + '.glyphs');
}
// ---- Edit ----
function invertSelection() {
  if (isFont()) { const all = visibleNames(); app.fontSel = new Set(all.filter((n) => !app.fontSel.has(n))); drawFont(); return; }
  const L = activeLayer(); if (!L) return; const out = new Set();
  L.paths.forEach((P, ci) => P.pts.forEach((_, i) => { const k = 'n:' + ci + ':' + i; if (!app.sel.has(k)) out.add(k); }));
  L.anchors.forEach((_, k) => { if (!app.sel.has('a:' + k)) out.add('a:' + k); }); L.components.forEach((_, k) => { if (!app.sel.has('k:' + k)) out.add('k:' + k); });
  app.sel = out; changed('sel');
}
// Find and Replace in Glyph Name (wie Glyphs): für die gewählten Glyphen, sonst alle; sicher umbenennen (Komponenten, Kerning, Features)
async function findReplaceDlg() {
  const sel = isFont() ? [...app.fontSel].filter((n) => app.font.glyph(n)) : hasGlyph() ? [activeGlyphName()] : []; const scope = sel.length ? sel : app.font.glyphs.map((g) => g.name);
  const r = await dialog('Find and Replace in Glyph Name', '<p>' + (sel.length ? 'In the ' + sel.length + ' selected glyph' + (sel.length > 1 ? 's' : '') + '.' : 'In all glyphs (nothing selected).') + '</p><label class="fl">Find<input type="text" id="frFind" spellcheck="false"></label><label class="fl">Replace<input type="text" id="frRep" spellcheck="false"></label><label class="chk"><input type="checkbox" id="frRx"> Regex</label><div class="hint" id="frPrev"></div>', [{ label: 'Cancel' }, { label: 'Replace', primary: true, value: 'ok' }], {
    onInput: () => { const pv = frPlan(scope, $('#frFind').value, $('#frRep').value, $('#frRx').checked); $('#frPrev').textContent = pv.err ? pv.err : pv.list.length ? pv.list.slice(0, 4).map(([a, b]) => a + ' → ' + b).join(',  ') + (pv.list.length > 4 ? '  … (' + pv.list.length + ')' : '') : 'No matches.'; } });
  if (r !== 'ok') return; const pv = frPlan(scope, $('#frFind').value, $('#frRep').value, $('#frRx').checked); if (pv.err) return toast(pv.err, 'err');
  if (!pv.list.length) return toast('No glyph names matched.', 'warn');
  let n = 0; const bad = []; for (const [a, b] of pv.list) { if (app.font.glyph(b)) { bad.push(b); continue; } renameGlyph(a, b); n++; }
  if (isFont()) app.fontSel = new Set(pv.list.filter(([, b]) => app.font.glyph(b)).map(([, b]) => b)); changed('font');
  toast(n + ' glyph' + (n === 1 ? '' : 's') + ' renamed.' + (bad.length ? ' Skipped (name exists): ' + bad.slice(0, 5).join(' ') : ''), bad.length ? 'warn' : 'ok', 4000);
}
function frPlan(names, find, rep, rx) {
  if (!find) { if (!rep) return { list: [] }; return { list: names.map((n) => [n, n + rep]).filter(([n, m]) => n !== m) }; } /* FE3-168 Handbuch: leeres Suchfeld hängt den Ersatz an alle gewählten Namen an */ let re;
  try { re = rx ? new RegExp(find, 'g') : new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'); } catch (e) { return { err: 'Invalid regular expression: ' + e.message, list: [] }; }
  /* Regex: Rückverweise wie Glyphs als \1, \2 (JS-Schreibweise $1 geht auch); ohne Regex wird der Text wörtlich eingesetzt */
  const r2 = rx ? String(rep).replace(/\\(\d)/g, '$$$1') : () => rep;
  const list = []; for (const n of names) { const m = n.replace(re, r2); if (m !== n && m) list.push([n, m]); } return { list };
}
// Zuletzt benutzte Textfelder (Features-Code, Notizen …) für Find/Replace merken
let lastField = null; document.addEventListener('focusin', (e) => { if (e.target && e.target.tagName === 'TEXTAREA') lastField = e.target; });
const FIND = { find: '', replace: '' };
function codeField() { const a = document.activeElement; if (a && a.tagName === 'TEXTAREA') return a; return lastField && document.body.contains(lastField) && lastField.offsetParent ? lastField : null; }
function useSel(which) { const f = codeField(); let t = f ? f.value.slice(f.selectionStart, f.selectionEnd) : ''; if (!t) t = isEdit() ? activeGlyphName() || '' : [...app.fontSel][0] || '';
  if (!t) return toast('Nothing selected.', 'warn'); FIND[which] = t; if (which === 'find' && !f && $('#fontSearch')) { } toast((which === 'find' ? 'Find: ' : 'Replace with: ') + t, 'ok', 1800); }
function findStep(dir) {
  const f = codeField(); if (!FIND.find) { const s = $('#fontSearch'); FIND.find = (f ? f.value.slice(f.selectionStart, f.selectionEnd) : '') || (s && s.value.trim()) || ''; }
  const q = FIND.find; if (!q) { findCmd(); return; }
  if (f) { const v = f.value; let i = dir > 0 ? v.indexOf(q, f.selectionEnd) : v.lastIndexOf(q, Math.max(0, f.selectionStart - 1)); if (i < 0) i = dir > 0 ? v.indexOf(q) : v.lastIndexOf(q); if (i < 0) return toast('„' + q + '“ not found.', 'warn');
    f.focus(); f.setSelectionRange(i, i + q.length); const line = v.slice(0, i).split('\n').length; f.scrollTop = Math.max(0, (line - 4) * 16); return; }
  const names = app.font.glyphs.map((g) => g.name).filter((n) => n.toLowerCase().includes(q.toLowerCase())); if (!names.length) return toast('No glyph name contains „' + q + '“.', 'warn');
  const cur = isEdit() ? activeGlyphName() : [...app.fontSel][0]; const all = app.font.glyphs.map((g) => g.name); const ci = all.indexOf(cur);
  const order = dir > 0 ? all.slice(ci + 1).concat(all.slice(0, ci + 1)) : all.slice(0, Math.max(0, ci)).reverse().concat(all.slice(Math.max(0, ci)).reverse());
  const nx = order.find((n) => names.includes(n)); if (!nx) return;
  if (isEdit()) { const t = curTab(); t.text[t.active] = nx; changed('layer'); showTab(app.tab); } else { revealGlyph(nx); }
}
function replaceOne() { const f = codeField(); if (!f) return toast('Replace works in text fields such as the feature code. For glyph names use Find and Replace…', 'warn', 3500);
  const sel = f.value.slice(f.selectionStart, f.selectionEnd); if (!sel || (FIND.find && sel !== FIND.find)) { findStep(1); return; }
  const a = f.selectionStart; f.focus(); f.setRangeText(FIND.replace, a, f.selectionEnd, 'end'); f.dispatchEvent(new Event('input', { bubbles: true })); findStep(1); }
function codeLines(mode) { const f = codeField(); if (!f) return toast('Works in text fields such as the feature code.', 'warn');
  const v = f.value; const a = v.lastIndexOf('\n', f.selectionStart - 1) + 1; let b = v.indexOf('\n', Math.max(f.selectionEnd - (f.selectionEnd > f.selectionStart && v[f.selectionEnd - 1] === '\n' ? 1 : 0), a)); if (b < 0) b = v.length;
  const lines = v.slice(a, b).split('\n'); let out;
  if (mode === 'comment') { const all = lines.filter((l) => l.trim()).every((l) => /^\s*#/.test(l)); out = lines.map((l) => (!l.trim() ? l : all ? l.replace(/^(\s*)# ?/, '$1') : '# ' + l)); }
  else if (mode === 'right') out = lines.map((l) => '\t' + l); else out = lines.map((l) => l.replace(/^(\t| {1,4})/, ''));
  const txt = out.join('\n'); f.focus(); f.setRangeText(txt, a, b, 'select'); f.dispatchEvent(new Event('input', { bubbles: true })); }
function stepSample(dir) { const t = isEdit() ? curTab() : null; let i = app.sampleIdx; i = i == null ? (dir > 0 ? 0 : SAMPLES.length - 1) : (i + dir + SAMPLES.length) % SAMPLES.length; app.sampleIdx = i;
  const names = [...SAMPLES[i]].map((c) => (c === '\n' ? '\n' : app.font.glyphForChar(c))); if (t) { t.text = names; t.active = 0; t.cursor = names.length; t.view = null; showTab(app.tab); } else openEdit(names, true); toast(SAMPLES[i], 'ok', 1500); }
function findCmd() { if (isEdit()) { openFindInsert(); return; } if (!isFont()) showTab(0); const s = $('#fontSearch'); s.focus(); s.select(); }
const SAMPLES = ['nnnonnoonoooo', 'HHHOHHOOHOOOO', 'Hamburgefonstiv', 'The quick brown fox jumps over the lazy dog', 'Sphinx of black quartz, judge my vow', 'Zwölf Boxkämpfer jagen Viktor quer über den großen Sylter Deich', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz', '0123456789', 'AVATAR WAVE LYT TOYOTA', 'office affine fluffy'];
async function sampleTextDlg() {
  const pr = dialog('Select Sample Text', '<div class="sampleList">' + SAMPLES.map((t, i) => '<label class="chk"><input type="radio" name="smp" value="' + i + '"' + (i === 0 ? ' checked' : '') + '> ' + esc(t) + '</label>').join('') + '</div><input type="text" id="dlgSmp" placeholder="…or type your own text" spellcheck="false" style="margin-top:8px">', [{ label: 'Cancel' }, { label: 'Use', primary: true, value: 'ok' }]);
  { const inp = $('#dlgSmp'); const rs = () => [...document.querySelectorAll('[name="smp"]')]; if (inp) inp.addEventListener('keydown', (e) => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); e.stopPropagation(); const l = rs(); if (!l.length) return; const k = l.findIndex((x) => x.checked); const n = Math.max(0, Math.min(l.length - 1, k + (e.key === 'ArrowDown' ? 1 : -1))); l[n].checked = true; l[n].closest('label').scrollIntoView({ block: 'nearest' }); }); } /* Handbuch: Pfeiltasten wählen in der Liste */
  const r = await pr;
  if (r !== 'ok') return; const own = $('#dlgSmp').value; const txt = own || SAMPLES[+(document.querySelector('[name="smp"]:checked') || { value: 0 }).value];
  const names = [...txt].map((c) => (c === '\n' ? '\n' : app.font.glyphForChar(c)));
  if (isEdit()) { const t = curTab(); t.text = names; t.active = 0; t.cursor = names.length; t.view = null; showTab(app.tab); } else openEdit(names, true);
}
function validateFont() {
  const issues = [];
  for (const g of app.font.glyphs) for (const m of app.font.masters) {
    const L = g.layers[m]; if (!L) continue;
    for (const c of L.components) if (!app.font.glyph(c.ref)) issues.push(g.name + ' (' + m + '): component “' + c.ref + '” does not exist');
    for (const P of L.paths) if (!P.closed && P.pts.length) issues.push(g.name + ' (' + m + '): open path');
  }
  for (const g of app.font.glyphs) { const st = app.font.masters.map((m) => layerStruct(g.layers[m])); if (new Set(st).size > 1) issues.push(g.name + ': masters are not compatible (different points or shapes)'); }
  const seen = new Map(); for (const g of app.font.glyphs) if (g.unicode != null) { if (seen.has(g.unicode)) issues.push(g.name + ': same Unicode as ' + seen.get(g.unicode)); else seen.set(g.unicode, g.name); }
  dialog('Validate Font', issues.length ? '<p>' + issues.length + ' issue(s):</p><div style="max-height:50vh;overflow:auto;font-size:12px">' + issues.slice(0, 400).map((x) => '<div>' + esc(x) + '</div>').join('') + '</div>' : '<p>No problems found.</p>', [{ label: 'OK', primary: true }]);
}
// ---- Glyph ----
async function newGlyphDlg() {
  /* Handbuch: New Glyph bzw. „+“ unten links legt sofort eine leere Glyphe „newGlyph“ an (ohne Dialog) */
  let n = 'newGlyph'; for (let i = 1; app.font.glyph(n); i++) n = 'newGlyph.' + String(i).padStart(3, '0');
  editFont('New Glyph', (f) => { f.addGlyph(n); }); app.fontSel = new Set([n]); if (isFont()) refreshFont(); else openEdit([n], false);
}
function duplicateGlyphs() {
  const names = isFont() ? [...app.fontSel] : [activeGlyphName()]; const made = [];
  editFont('Duplicate Glyph', (f) => { for (const n of names) { const g = f.glyph(n); if (!g) continue; let k = 1, nn; do { nn = n + '.' + String(k++).padStart(3, '0'); } while (f.glyph(nn)); const c = clone(g); c.name = nn; c.unicode = null; f.glyphs.splice(f.glyphs.indexOf(g) + 1, 0, c); made.push(nn); } });
  app.fontSel = new Set(made); if (isFont()) refreshFont(); toast(made.length + ' glyph(s) duplicated.', 'ok', 1500);
}
function updateGlyphInfo() {
  const names = isFont() ? [...app.fontSel] : [activeGlyphName()]; let n = 0;
  editFont('Update Glyph Info', (f) => { for (const nm of names) { const g = f.glyph(nm); const info = GW.glyphInfo(nm) || {}; const u = info.unicode != null ? info.unicode : null; if (u !== g.unicode) { g.unicode = u; n++; } } });
  toast(n ? n + ' glyph(s) updated.' : 'Glyph info is already up to date.', 'ok', 1800);
}
/* Handbuch D55: aktueller Master; Alt beim Menüklick oder „Edit All Masters at Once“ = alle Master (neue Glyphen immer alle Master) */
function createComposite(all) {
  const allM = all === true || takeMenuAlt() || !!app.settings.allMasters;
  const names = isFont() ? [...app.fontSel] : [activeGlyphName()]; let n = 0; const miss = new Set(); let none = 0;
  editFont('Create Composite', (f) => { for (const nm of names) { const g0 = f.glyph(nm); const fresh = !g0 || f.masters.every((m) => !g0.layers[m] || (!g0.layers[m].paths.length && !g0.layers[m].components.length)); const r = buildComposite(f, nm, allM || fresh ? null : [app.master]); if (r === null) { none++; continue; } if (r.length) { r.forEach((x) => miss.add(x)); continue; } n++; } });
  toast(n ? n + ' composite(s) built.' + (miss.size ? ' Missing parts: ' + [...miss].join(' ') : '') : miss.size ? 'Missing parts: ' + [...miss].join(' ') : 'No recipe known for this glyph.', n ? 'ok' : 'warn', 4000);
}
// Component from Selection wie Glyphs: gewählte Pfade werden eigene Glyphe und als Komponente eingesetzt (alle kompatiblen Master)
// ---- Filter › Offset Curve (wie Glyphs: Horizontal, Vertical, Make Stroke, Auto Stroke, Position, Keep Compatible) ----
let lastFilter = null, lastFilterName = '';
export function setLastFilter(f, name) { lastFilter = f; lastFilterName = name || ''; } export const hasLastFilter = () => !!lastFilter;
function smoothFlags(P) { P.pts.forEach((q) => { const a = sub(q.l, q.a), b = sub(q.r, q.a); const la = len(a), lb = len(b); q.smooth = la > 0.01 && lb > 0.01 && Math.abs(a[0] * b[1] - a[1] * b[0]) / (la * lb) < 0.02 && (a[0] * b[0] + a[1] * b[1]) < 0; }); return P; }
export function offsetLayerPaths(L, o, only) {
  const h = +o.h || 0, v = o.v === '' || o.v == null ? h : +o.v || 0; const out = []; let skipped = 0;
  L.paths.forEach((P, ci) => {
    if (only && !only.has(ci)) { out.push(P); return; }
    const pts = P.pts.map((q) => ({ a: q.a.slice(), l: (q.l || q.a).slice(), r: (q.r || q.a).slice() }));
    if (o.stroke || !P.closed) {
      if (!(h > 0)) { out.push(P); skipped++; return; }
      const pos = Math.max(-1, Math.min(1, (50 - (o.auto || o.pos == null || o.pos === '' ? 50 : +o.pos)) / 50)); /* FT3-027: 0 % ist ein Wert; FT3-029: Auto Stroke = 50 % */
      let res = strokeContour(pts, P.closed, { width: h * 2, height: (v > 0 ? v : h) * 2, pos, join: 0, capStart: +o.cap || 0, capEnd: +o.cap || 0 });
      if (o.auto && res.length) { // Auto Stroke: senkrechte Ausdehnung des Pfads beibehalten
        const ys = P.pts.map((q) => q.a[1]), y0 = Math.min(...ys), y1 = Math.max(...ys); const ry = res.flatMap((c) => c.pts.map((q) => q.a[1])); const r0 = Math.min(...ry), r1 = Math.max(...ry);
        if (r1 - r0 > 1 && y1 - y0 > 1) { const k = (y1 - y0) / (r1 - r0); const m = (y) => y0 + (y - r0) * k; res.forEach((c) => c.pts.forEach((q) => { q.a[1] = m(q.a[1]); q.l[1] = m(q.l[1]); q.r[1] = m(q.r[1]); })); } }
      if (res.length && !o.keep) res = engRemoveOverlap(res); /* FT3-030: Keep Compatible lässt die Überlappungen stehen */
      res.forEach((c) => out.push(smoothFlags({ closed: true, pts: c.pts.map((q) => ({ a: q.a.map(rnd), l: q.l.map(rnd), r: q.r.map(rnd) })) })));
    } else if (o.keep) { out.push(smoothFlags(compatOffset(P, h, v))); // Keep Compatible: gleiche Punkte, keine Überlappungen entfernt
    } else {
      const c0 = offsetContour(pts, h, v); engRemoveOverlap([c0]).forEach((c) => out.push(smoothFlags({ closed: true, pts: c.pts.map((q) => ({ a: q.a.map(rnd), l: q.l.map(rnd), r: q.r.map(rnd) })) })));
    }
  });
  L.paths = out; return skipped;
}
const rnd = (x) => Math.round(x * 10) / 10;
// Versatz ohne neue Punkte (wie „Keep Compatible“ in Glyphs): jeder Punkt wandert entlang der Winkelhalbierenden seiner Tangenten, Griffe mit
function compatOffset(P, h, v) {
  const n = P.pts.length; let area = 0; for (let i = 0; i < n; i++) { const a = P.pts[i].a, b = P.pts[(i + 1) % n].a; area += a[0] * b[1] - b[0] * a[1]; } const sg = area >= 0 ? 1 : -1;
  const unit = (d) => { const l = Math.hypot(d[0], d[1]); return l > 1e-6 ? [d[0] / l, d[1] / l] : null; };
  const pts = P.pts.map((q, i) => { const pv = P.pts[(i - 1 + n) % n], nx = P.pts[(i + 1) % n];
    const tin = unit(sub(q.a, len(sub(q.l, q.a)) > 0.01 ? q.l : len(sub(pv.r, q.a)) > 0.01 ? pv.r : pv.a)), tout = unit(sub(len(sub(q.r, q.a)) > 0.01 ? q.r : len(sub(nx.l, q.a)) > 0.01 ? nx.l : nx.a, q.a));
    const nr = (t) => (t ? [sg * t[1], -sg * t[0]] : null); const n1 = nr(tin) || nr(tout), n2 = nr(tout) || n1; if (!n1) return { a: q.a.slice(), l: q.l.slice(), r: q.r.slice() };
    const m = unit([n1[0] + n2[0], n1[1] + n2[1]]) || n1; const f = 1 / Math.max(0.25, m[0] * n1[0] + m[1] * n1[1]); const d = [m[0] * f * h, m[1] * f * v];
    return { a: [rnd(q.a[0] + d[0]), rnd(q.a[1] + d[1])], l: [rnd(q.l[0] + d[0]), rnd(q.l[1] + d[1])], r: [rnd(q.r[0] + d[0]), rnd(q.r[1] + d[1])] }; });
  return { closed: true, pts };
}
async function offsetCurveDlg() {
  const L0 = activeLayer(); if (!L0 || !L0.paths.length) return toast('This layer has no paths to offset.', 'warn');
  const st = Object.assign({ h: 10, v: '', stroke: false, auto: false, pos: 50, keep: false, cap: 0 }, app.settings.offsetCurve || {});
  const only = (() => { const s = new Set(selNodes().map(([ci]) => ci)); return s.size ? s : null; })();
  const before = clone(L0.paths); let lockOC = st.lock != null ? !!st.lock : st.v === '' || st.v == null; /* Schloss wie Glyphs: H gilt für beide */
  const LOCK_SVG = '<svg width="12" height="12" viewBox="0 0 12 12"><rect x="2.5" y="5.5" width="7" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
  const read = () => ({ h: +$('#ocH').value || 0, v: $('#ocL').classList.contains('on') ? '' : $('#ocV').value.trim(), lock: $('#ocL').classList.contains('on'), stroke: $('#ocS').checked, auto: $('#ocA').checked, pos: +$('#ocP').value, keep: $('#ocK').checked, cap: +$('#ocC').value });
  const preview = () => { const o = read(); $('#ocA').disabled = !o.stroke; $('#ocP').disabled = !o.stroke; $('#ocC').disabled = !o.stroke; $('#ocK').disabled = o.stroke; L0.paths = clone(before); offsetLayerPaths(L0, o, only); drawEdit(); };
  const body = '<div class="ocGrid"><label>Horizontal</label><input type="number" id="ocH" value="' + st.h + '"><label>Vertical</label><div class="ocV"><input type="number" id="ocV" value="' + (lockOC ? st.h : st.v) + '"' + (lockOC ? ' disabled' : '') + '><button type="button" id="ocL" class="ocLock' + (lockOC ? ' on' : '') + '" title="Lock: use the horizontal value for both directions">' + LOCK_SVG + '</button></div>' +
    '<span></span><label class="ocChk"><input type="checkbox" id="ocS"' + (st.stroke ? ' checked' : '') + '> Make Stroke</label>' +
    '<span></span><label class="ocChk"><input type="checkbox" id="ocA"' + (st.auto ? ' checked' : '') + '> Auto Stroke</label>' +
    '<label>Cap Style</label><select id="ocC">' + [[0, 'Butt'], [1, 'Round'], [2, 'Square'], [3, 'Round Inset']].map(([k, l]) => '<option value="' + k + '"' + (+st.cap === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
    '<label>Position</label><div class="ocPos"><input type="range" id="ocP" min="0" max="100" value="' + st.pos + '"><output id="ocPv">' + st.pos + ' %</output></div>' +
    '<span></span><label class="ocChk"><input type="checkbox" id="ocK"' + (st.keep ? ' checked' : '') + '> Keep Compatible</label></div>' +
    '<p class="ocHint">' + (only ? 'Applies to the selected paths.' : 'Applies to all paths of this layer.') + ' Open paths are always stroked.</p>';
  setTimeout(() => { preview(); const lb = $('#ocL'); if (!lb) return; const sync = () => { const on = lb.classList.contains('on'); $('#ocV').disabled = on; if (on) $('#ocV').value = $('#ocH').value; };
    lb.onclick = () => { lb.classList.toggle('on'); sync(); preview(); }; $('#ocH').addEventListener('input', sync); }, 30);
  const r = await dialog('Offset Curve', body, [{ label: 'Cancel' }, { label: 'Offset', primary: true, value: 'ok' }], { side: true, onInput: () => { $('#ocPv').textContent = $('#ocP').value + ' %'; preview(); } }); /* FL04: neben der Glyphe ohne Abdunkeln */
  const o = $('#ocH') ? read() : st; L0.paths = before; drawEdit();
  if (r !== 'ok') return;
  app.settings.offsetCurve = o; saveSettings();
  const run = () => { let sk = 0; editLayer('Offset Curve', (L) => { sk += offsetLayerPaths(L, o, only && L === activeLayer() ? only : null); }); if (sk) toast('Some open paths were left as they are: stroking needs a Horizontal value above 0.', 'warn', 3500); };
  run(); lastFilter = run; lastFilterName = 'Offset Curve';
}
async function compFromSelDlg() {
  const L0 = activeLayer(); if (!L0) return; const cis = [...new Set(selNodes().map(([ci]) => ci))].filter((ci) => L0.paths[ci]).sort((a, b) => a - b); const kis = [...app.sel].filter((x) => x.startsWith('k:')).map((x) => +x.split(':')[1]).filter((k) => L0.components[k]).sort((a, b) => a - b); /* E255: auch gewählte Komponenten */ if (!cis.length && !kis.length) return toast('Select a path or a component first.', 'warn');
  const src = activeGlyphName(); const info = GW.glyphInfo(src) || {}; let guess = '_part.' + src.split('.')[0]; for (let i = 1; app.font.glyph(guess); i++) guess = '_part.' + src.split('.')[0] + '.' + i;
  const r = await dialog('Component from Selection', '<p>Name of the new component glyph. It gets the selected paths, and “' + esc(src) + '” uses it as a component. This applies to all masters.</p><input type="text" id="dlgCfs" placeholder="e.g. dotaccentcomb" value="' + esc(guess) + '" spellcheck="false"><div class="hint">Names starting with an underscore are not exported.</div>', [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]);
  if (r !== 'ok') return; const nm = ($('#dlgCfs').value || '').trim();
  if (!/^[A-Za-z_.][\w.\-]*$/.test(nm)) return toast('Please use a valid glyph name (letters, digits, . _ -).', 'warn');
  if (app.font.glyph(nm)) return toast('A glyph “' + nm + '” already exists. Choose another name.', 'warn');
  const s0 = layerStruct(L0); const skipped = [];
  editFont('Component from Selection', (f) => {
    const g = f.addGlyph(nm, f.glyphs.findIndex((x) => x.name === src) + 1);
    for (const m of f.masters) { const L = f.layer(src, m); const ok = m === app.master || layerStruct(L) === s0; if (!ok) { skipped.push(m); continue; }
      const N = g.layers[m]; N.paths = cis.map((ci) => clone(L.paths[ci])); N.components = kis.map((k) => clone(L.components[k])).filter(Boolean); N.width = L.width;
      L.paths = L.paths.filter((_, ci) => !cis.includes(ci)); L.components = L.components.filter((_, k) => !kis.includes(k)); L.components.push({ ref: nm, x: 0, y: 0 }); }
  });
  /* Handbuch: die neue Komponenten-Glyphe kommt in den aktuellen Edit-Tab und wird aktiv */
  app.sel.clear(); { const t = curTab(); if (t && t.type === 'edit') { const i = t.active ?? 0; t.text.splice(i + 1, 0, nm); if (Array.isArray(t.keys)) t.keys.splice(i + 1, 0, null); t.active = i + 1; if (t.cursor != null && t.cursor > i) t.cursor++; } } changed('layer'); changed('tab');
  toast('“' + nm + '” created and placed as a component.' + (skipped.length ? ' Not compatible, left as is: ' + skipped.join(', ') : ''), skipped.length ? 'warn' : 'ok', 4000);
}
// Stamm-Hint zwischen zwei gewählten Punkten (wie Glyphs: Kontextmenü › Add Horizontal/Vertical Hint), je Ebene
function addStemHint(horiz) {
  let sn = selNodes();
  /* Kontextmenü der leeren Fläche (wie Glyphs): ohne Auswahl wird der Stamm an der Klickstelle genommen – nächster Punkt darunter und darüber (waagrecht) bzw. links und rechts (senkrecht) */
  if (!sn.length && ctxPoint() && activeLayer()) { const p = ctxPoint(), L = activeLayer(); const ax = horiz ? 1 : 0, o = 1 - ax; const c = []; L.paths.forEach((P, ci) => P.pts.forEach((q, i) => c.push({ k: [ci, i], v: q.a[ax], d: Math.abs(q.a[o] - p[o]) })));
    const pick = (side) => c.filter((x) => (side < 0 ? x.v <= p[ax] : x.v > p[ax])).sort((a, b) => Math.abs(a.v - p[ax]) + a.d * 0.5 - (Math.abs(b.v - p[ax]) + b.d * 0.5))[0];
    let lo = pick(-1), hi = pick(1); if (!lo || !hi) { /* außerhalb der Form: die zwei nächsten Kanten */ const srt = c.slice().sort((x, y) => Math.abs(x.v - p[ax]) + x.d * 0.5 - (Math.abs(y.v - p[ax]) + y.d * 0.5)); lo = srt[0]; hi = lo && srt.find((x) => Math.abs(x.v - lo.v) > 0.5); }
    if (lo && hi) sn = [lo.k, hi.k]; }
  /* Handbuch: ein Punkt + Add Horizontal Hint = Ghost Hint; Add Vertical Hint = Stamm zum nächsten Punkt waagrecht daneben */
  if (sn.length === 1) { if (horiz) return runCmd('addGhostHint'); const L = activeLayer(); const q0 = L && L.paths[sn[0][0]] && L.paths[sn[0][0]].pts[sn[0][1]]; if (q0) { let best = null, bd = Infinity; L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { const dx = Math.abs(q.a[0] - q0.a[0]); if (dx < 0.5) return; const d = dx + Math.abs(q.a[1] - q0.a[1]) * 2; if (d < bd) { bd = d; best = [ci, i]; } })); if (best) sn = [sn[0], best]; } }
  if (sn.length < 2) return toast('Select two points (both edges of a stem), or several pairs.', 'warn');
  const prs = sn.length === 2 ? [[sn[0], sn[1]]] : pairStems(activeLayer(), sn, horiz); /* mehrere Punktpaare wie Glyphs */
  editLayer(horiz ? 'Add Horizontal Hint' : 'Add Vertical Hint', (L) => { L.hints = (L.hints || []).concat(prs.map(([o, t]) => ({ h: horiz, o: o.slice(0, 2), t: t.slice(0, 2) }))); });
  toast((horiz ? 'Horizontal' : 'Vertical') + ' hint added. It is used for PostScript (CFF) hinting on export.', 'ok', 2500);
}
function resetAnchors() { editLayer('Reset Anchors', (L) => { L.anchors = []; }); autoAnchors(); }
// ---- Path ----
function roundCoords() { editLayer('Round Coordinates', (L) => { for (const P of L.paths) for (const q of P.pts) for (const k of ['a', 'l', 'r']) q[k] = [Math.round(q[k][0]), Math.round(q[k][1])]; for (const a of L.anchors) { a.x = Math.round(a.x); a.y = Math.round(a.y); } }); }
function alignSelection() {
  /* wie Glyphs: ein einzelner Punkt springt auf den nächsten Hintergrundpunkt; ein Punkt + eine Komponente: Komponente mit ihrem Ursprung auf den Punkt */
  { const L = activeLayer(); const ns = selNodes(); const ks = [...app.sel].filter((k) => k[0] === 'k').map((k) => +k.split(':')[1]); const hs = [...app.sel].some((k) => k[0] === 'h' || k[0] === 'a');
    if (L && ns.length === 1 && !hs && ks.length === 1) { const q = L.paths[ns[0][0]].pts[ns[0][1]].a; /* Handbuch: hat die Komponenten-Glyphe einen Anker „origin“, landet dieser auf dem Punkt */
      const c0 = L.components[ks[0]]; const CL = app.font.layer(c0.ref, app.master); const oa = CL && (CL.anchors || []).find((x) => x.name === 'origin'); let ox = 0, oy = 0;
      if (oa) { const an = (c0.angle || 0) * Math.PI / 180, sx = c0.sx ?? 1, sy = c0.sy ?? 1; const X = oa.x * sx, Y = oa.y * sy; ox = X * Math.cos(an) - Y * Math.sin(an); oy = X * Math.sin(an) + Y * Math.cos(an); }
      editLayer('Align Component', (L2) => { const c = L2.components[ks[0]]; c.x = q[0] - ox; c.y = q[1] - oy; }); return; }
    if (L && ns.length === 1 && !hs && !ks.length) { const bg = (L.background && L.background.paths) || []; const q = L.paths[ns[0][0]].pts[ns[0][1]].a; let best = null, bd = Infinity; for (const P of bg) for (const r of P.pts) { const d = Math.hypot(r.a[0] - q[0], r.a[1] - q[1]); if (d < bd) { bd = d; best = r.a; } }
      if (!best) return toast('Align Selection with one point: the point jumps to the nearest point in the background – this glyph has no background yet.', 'info', 3000);
      const dx = best[0] - q[0], dy = best[1] - q[1]; editLayer('Align to Background', (L2) => { const r = L2.paths[ns[0][0]].pts[ns[0][1]]; for (const k of ['a', 'l', 'r']) r[k] = [r[k][0] + dx, r[k][1] + dy]; }); return; } }
  /* Handbuch: ein Anker + ein Punkt = Anker über den Punkt, ein Anker + zwei Punkte = Anker mittig dazwischen (mit Kursivwinkel) */
  { const L = activeLayer(); const ns = selNodes(); const as = [...app.sel].filter((k) => k[0] === 'a').map((k) => +k.split(':')[1]); const other = [...app.sel].some((k) => k[0] === 'k' || k[0] === 'h');
    if (L && as.length === 1 && !other && (ns.length === 1 || ns.length === 2)) { const qs = ns.map(([ci, i]) => L.paths[ci].pts[i].a); const mx = qs.reduce((t, q) => t + q[0], 0) / qs.length, my = qs.reduce((t, q) => t + q[1], 0) / qs.length;
      const M = (app.font.project.masters || []).find((x) => x.name === app.master) || {}; const ia = +(M.italicAngle ?? app.font.project.italicAngle) || 0; const tn = Math.tan(ia * Math.PI / 180);
      editLayer('Align Anchor', (L2) => { const an = L2.anchors[as[0]]; an.x = Math.round(mx + (an.y - my) * tn); }); return; } }
  /* Handbuch: richtet Punkte, Griffe und Anker aus – waagrecht oder senkrecht (das Kleinere) – und achtet auf den Ursprung der Transformations-Palette */
  const si = selectionInfo(); if (!si) return; const vert = si.x1 - si.x0 < si.y1 - si.y0; const o = originOf({ xMin: si.x0, xMax: si.x1, yMin: si.y0, yMax: si.y1 }); const ax = vert ? 0 : 1; const v = o[ax];
  if ([...app.sel].some((k) => k[0] === 'k')) { align(vert ? 'cx' : 'cy'); return; }
  editLayer('Align Selection', (L) => { L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { if (app.sel.has('n:' + ci + ':' + i)) { const d = v - q.a[ax]; for (const k of ['a', 'l', 'r']) q[k][ax] += d; }
      else for (const sd of ['l', 'r']) if (app.sel.has('h:' + ci + ':' + i + ':' + sd)) q[sd][ax] = v; }));
    L.anchors.forEach((a, k) => { if (app.sel.has('a:' + k)) a[ax ? 'y' : 'x'] = Math.round(v); }); }); }
const closedTabs = []; /* zuletzt geschlossene Tabs (Strg+Alt+Umschalt+W holt sie zurück) */
function closeTab(i) { if (app.tabs[i].type === 'font') return; closedTabs.push(JSON.parse(JSON.stringify(app.tabs[i]))); if (closedTabs.length > 20) closedTabs.shift(); app.tabs.splice(i, 1); showTab(Math.min(i, app.tabs.length - 1) === 0 && app.tabs.length > 1 ? Math.min(i, app.tabs.length - 1) : Math.max(0, i - 1)); }
async function showShortcuts() {
  const rows = commands.filter((c) => c.keys && c.menu).map((c) => '<div style="display:flex;justify-content:space-between;gap:20px;padding:2px 0"><span>' + esc(typeof c.label === 'function' ? c.label() : c.label) + '</span><span class="muted">' + esc(c.keys.split(',').map(prettyKeys).join(' / ')) + '</span></div>').join('');
  await dialog('Keyboard Shortcuts', '<div style="max-height:60vh;overflow:auto;font-size:12px">' + rows + '<div class="hint" style="margin-top:10px">Arrow keys move by 1 unit, with Shift by 10, with Ctrl by 100. Tab selects the next point. Hold Space: preview and move the view.</div></div>', [{ label: 'Close', primary: true }]);
}

// =============== Tastatur ===============
function comboOf(e) {
  let k = e.key; if (k === '+') k = 'Plus'; else if (k === '-') k = 'Minus'; else if (k === ',') k = 'Comma'; else if (k.length === 1) k = k.toUpperCase();
  if (e.code && /^Digit\d$/.test(e.code) && e.ctrlKey) k = e.code.slice(5);
  if (e.ctrlKey && e.altKey && !/^[a-z]$/i.test(k) && e.code && /^Key[A-Z]$/.test(e.code)) k = e.code.slice(3); /* K042: Strg+Alt = AltGr auf deutscher Tastatur liefert µ, €, @ … – dann zählt die Taste */
  return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey && !(k.length === 1 && !/[A-Z0-9]/.test(k)) ? 'Shift+' : '') + k;
}
function keyMap() { { const mp = commands.find((c) => c.id === 'macroPanel'); if (mp && !mp.keys && !mp._k) { mp._k = 1; mp.keys = 'Alt+F11'; } } /* FE3-234: Glyphs 4 hat Macro Panel ⌘⌥M und Update Metrics ⌃⌘M – unter Windows beide Strg+Alt+M. Strg+Alt+M bleibt Update Metrics (auch Übersicht mit Auswahl), Macro Panel = Alt+F11 (Windows-Kürzel für den Makro-Editor) */ const m = new Map(); for (const c of commands) for (const k of c.keys.split(',').filter(Boolean)) { if (!m.has(k)) m.set(k, []); m.get(k).push(c); } return m; }
let KEYS = null;
export function resetKeyMap() { KEYS = null; }
function onKey(e) {
  if (!$('#dialog').hidden) return; // Dialog hat eigene Tasten
  if (!$('#palette').hidden) return palKey(e);
  if (!$('#welcome').hidden) { if (e.key === 'Escape') hideWelcome(); return; }
  const inField = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (inField && e.key.length === 1 && e.getModifierState && e.getModifierState('AltGraph')) return; /* AltGr-Zeichen (@ € µ …) tippen, nicht als Kürzel */
  if (e.ctrlKey && e.altKey && !e.shiftKey && e.code === 'KeyP' && document.activeElement.closest && document.activeElement.closest('#textPreviewWin .tpFind')) { const pb = document.getElementById('tpPat'); if (pb) { e.preventDefault(); pb.click(); return; } } /* K028: Glyphs ⌘⌥⌃P = Insert Pattern im Suchen-Feld; sonst bleibt Strg+Alt+P die Palette (⌘⌥P) */
  if (inField) { if (e.key === 'Escape') document.activeElement.blur(); const inInput = document.activeElement.tagName === 'INPUT' && !document.activeElement.closest('#dialog,#sheet,#palette'); /* Handbuch: Menü-Kürzel wirken auch im Zahlenfeld, außer den Textkürzeln */ if (!(e.ctrlKey && (/^[ksoe]$/i.test(e.key) || (document.activeElement.tagName === 'TEXTAREA' && /^[\/\[\]g]$/i.test(e.key)) || (inInput && !/^(a|c|v|x|z|y|Arrow\w+|Backspace|Delete|Home|End|Control|Alt|Shift)$/i.test(e.key))))) return; }
  if (!$('#menuPop').hidden || !$('#ctxMenu').hidden) { if (e.key === 'Escape') { closePops(); e.preventDefault(); return; } }
  const combo = comboOf(e);
  if (isEdit() && /^Arrow/.test(e.key) && (e.ctrlKey || e.altKey) && !(e.getModifierState && e.getModifierState('AltGraph') && !e.ctrlKey) && arrowKey(e)) { e.preventDefault(); return; }
  // Text-Werkzeug: Tippen geht vor
  const altGr = e.getModifierState && e.getModifierState('AltGraph');
  if (isEdit() && app.tool === 'text' && (!e.ctrlKey || altGr || e.key === 'Home' || e.key === 'End') && !e.metaKey) { /* Strg+Pos1/Ende: Textanfang/-ende */
    if (e.key === 'Escape') { setTool('select'); e.preventDefault(); return; }
    if (textKey(e)) { e.preventDefault(); return; }
  }
  if (isEdit() && e.key === 'Escape' && app.tool !== 'text' && !app.sel.size && !(app.tool === 'draw' && penBusy()) && !e.ctrlKey && !e.altKey && !e.shiftKey) { e.preventDefault(); const t = curTab(); if (t.active != null) { t.cursor = t.active; t.selA = null; } setTool('text'); return; } /* Handbuch: Escape wechselt zwischen Bearbeiten und Text (Schreibmarke vor der aktuellen Glyphe) */
  if (isEdit() && (e.key === 'Control' || e.key === 'Alt') && spaceState()) { e.preventDefault(); setSpace(true, e.ctrlKey ? (e.altKey ? 'out' : 'in') : null); return; } /* HS3-058: erst Leertaste, dann Strg = Zoom (beide Reihenfolgen) */
  if (isEdit() && e.key === ' ' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!e.repeat) setSpace(true, e.altKey ? 'out' : 'in'); return; } /* Strg+Leertaste = Zoom, mit Alt verkleinern (wie Glyphs) */
  if (isEdit() && e.key === ' ' && app.tool !== 'text') { e.preventDefault(); if (!e.repeat) setSpace(true); return; }
  if (isFont() && !e.ctrlKey && !e.altKey && fontKey(e)) { e.preventDefault(); return; }
  if (isEdit() && !e.ctrlKey && /^Arrow/.test(e.key) && app.sel.size) { e.preventDefault(); const s = e.shiftKey ? (+app.font.project.shiftStep || 10) : (+app.font.project.nudgeStep || 1); nudge(e.key === 'ArrowLeft' ? -s : e.key === 'ArrowRight' ? s : 0, e.key === 'ArrowUp' ? s : e.key === 'ArrowDown' ? -s : 0); return; }
  if (isEdit() && e.ctrlKey && !e.altKey && /^Arrow/.test(e.key) && app.sel.size) { e.preventDefault(); const s = +app.font.project.bigStep || 100; nudge(e.key === 'ArrowLeft' ? -s : e.key === 'ArrowRight' ? s : 0, e.key === 'ArrowUp' ? s : e.key === 'ArrowDown' ? -s : 0); return; }
  if (e.key === 'Tab' && e.ctrlKey) { e.preventDefault(); runCmd(e.shiftKey ? 'prevTab' : 'nextTab'); return; }
  if (isEdit() && e.key === 'Tab') { e.preventDefault(); tabNode(e.shiftKey ? -1 : 1); return; }
  KEYS = KEYS || keyMap(); const list = KEYS.get(combo); if (!list) return;
  const c = list.find((x) => (!x.tool || isEdit()) && (!x.when || (x.when === 'edit' ? isEdit() : isFont())) && (!x.enabled || x.enabled())) || null;
  if (!c) { if (list.some((x) => x.id === 'toggleSmooth') && isFont()) { e.preventDefault(); openSelected(false); } return; }
  if (c.tool && (e.ctrlKey || e.altKey)) return;
  e.preventDefault(); runCmd(c.id);
}
/* eigenes Symbol: zwei Stämme mit Doppelpfeil (an), durchgestrichen (aus), mit Schloss (gesperrt) */
function kernModeIcon(km) { const st = 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
  return '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3 4 V16 M17 4 V16" ' + st + '/><path d="M6 10 H14 M8 8 L6 10 L8 12 M12 8 L14 10 L12 12" ' + st + '/>' + (km === false ? '<path d="M4 17 L16 3" ' + st + '/>' : km === 'locked' ? '<rect x="11.5" y="12.5" width="6.5" height="5" rx="1" fill="currentColor"/><path d="M12.8 12.5 V11 a2 2 0 0 1 4 0 V12.5" ' + st + '/>' : '') + '</svg>'; }
/* HS3-162 Handbuch (übliche Textsteuerung): im Text-Werkzeug macht Strg+Z das Tippen rückgängig. Jeder Text-Schritt merkt sich die Tiefe des
   Modell-Rückgängig-Stapels; nur wenn seitdem nichts am Modell geändert wurde, gehört Strg+Z dem Text. */
const txState = (t) => t.__tx || (t.__tx = { snap: { text: [...t.text], cursor: t.cursor }, undo: [], redo: [] });
const txEq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
function txWatch() { const t = curTab(); if (!t || t.type !== 'edit' || !Array.isArray(t.text)) return; const s = txState(t); if (s.busy) return;
  if (txEq(s.snap.text, t.text)) { s.snap.cursor = t.cursor; return; }
  if (app.tool === 'text') { const last = s.undo[s.undo.length - 1]; const now = Date.now();
    if (!(last && last.n === undoDepth() && now - last.at < 700 && last.merge)) s.undo.push({ ...s.snap, n: undoDepth(), at: now, merge: t.text.length === s.snap.text.length + 1 }); else last.at = now;
    if (s.undo.length > 200) s.undo.shift(); s.redo = []; }
  s.snap = { text: [...t.text], cursor: t.cursor }; }
const txOk = () => isEdit() && app.tool === 'text' && !document.activeElement?.matches?.('input,textarea,[contenteditable="true"]');
function txUndoable() { const t = curTab(); if (!txOk() || !t || !t.__tx) return false; const e = t.__tx.undo[t.__tx.undo.length - 1]; return !!(e && e.n === undoDepth()); }
function txRedoable() { const t = curTab(); if (!txOk() || !t || !t.__tx) return false; const e = t.__tx.redo[t.__tx.redo.length - 1]; return !!(e && e.n === undoDepth()); }
function txStep(dir) { if (!(dir < 0 ? txUndoable() : txRedoable())) return false; const t = curTab(); const s = t.__tx; const e = (dir < 0 ? s.undo : s.redo).pop();
  (dir < 0 ? s.redo : s.undo).push({ text: [...t.text], cursor: t.cursor, n: undoDepth(), at: 0 });
  t.text = [...e.text]; t.cursor = Math.min(e.cursor ?? e.text.length, e.text.length); t.selA = null; s.snap = { text: [...t.text], cursor: t.cursor }; changed('text'); return true; }
onChange(() => txWatch());
function onKeyUp(e) { if (e.key === ' ') setSpace(false); else if ((e.key === 'Control' || e.key === 'Alt') && spaceState()) setSpace(true, e.ctrlKey ? (e.altKey ? 'out' : 'in') : null); }
function tabNode(d) {
  { const cur = [...app.sel]; const L0 = activeLayer(); if (L0 && cur.length === 1 && (cur[0][0] === 'a' || cur[0][0] === 'g')) { /* wie Glyphs: Tab/Umschalt+Tab läuft durch Anker bzw. Hilfslinien */
    if (cur[0][0] === 'a') { const ks = (L0.anchors || []).map((a, i) => 'a:' + i); const i = ks.indexOf(cur[0]); if (ks.length) { app.sel = new Set([ks[(i + d + ks.length) % ks.length]]); changed('sel'); } return; }
    const ks = (L0.guides || []).map((g, i) => (g.locked ? null : 'g:' + i)).filter(Boolean); const i = ks.indexOf(cur[0]); if (ks.length) { app.sel = new Set([ks[(i + d + ks.length) % ks.length]]); changed('sel'); } return; } }
  { const cur = [...app.sel]; const L0 = activeLayer(); if (L0 && cur.length === 1 && cur[0][0] === 'k' && L0.components.length) { const k = +cur[0].split(':')[1]; app.sel = new Set(['k:' + ((k + d + L0.components.length) % L0.components.length)]); changed('sel'); return; } } // Komponente gewählt: Tab wechselt zur nächsten (wie Glyphs)
  // wie Glyphs: Punkte und Griffe in Pfadreihenfolge (auch Null-Griffe an Kurven), Umschalt+Tab rückwärts
  const L = activeLayer(); if (!L) return; const all = []; const eq = (a, b) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;
  L.paths.forEach((P, ci) => { const n = P.pts.length; P.pts.forEach((q, i) => { const pv = P.pts[(i - 1 + n) % n], nx = P.pts[(i + 1) % n];
    const inCurve = (P.closed || i > 0) && (!eq(pv.r, pv.a) || !eq(q.l, q.a)), outCurve = (P.closed || i < n - 1) && (!eq(q.r, q.a) || !eq(nx.l, nx.a));
    if (inCurve) all.push('h:' + ci + ':' + i + ':l'); all.push('n:' + ci + ':' + i); if (outCurve) all.push('h:' + ci + ':' + i + ':r'); }); });
  if (!all.length) return;
  // Reihenfolge: Punkt, sein rechter Griff, dann linker Griff des nächsten Punkts, nächster Punkt …
  const order = []; for (const k of all) { if (k.endsWith(':l')) continue; order.push(k); } const res = []; for (const k of order) { res.push(k); if (k.endsWith(':r')) { const [, ci, i] = k.split(':'); const P = L.paths[+ci]; const j = (+i + 1) % P.pts.length; const lk = 'h:' + ci + ':' + j + ':l'; if (all.includes(lk) && (P.closed || j > 0)) res.push(lk); } }
  for (const k of all) if (!res.includes(k)) res.push(k);
  const cur = [...app.sel].find((k) => k[0] === 'n' || k[0] === 'h'); let i = cur ? res.indexOf(cur) : -1; i = (i + d + res.length) % res.length; app.sel = new Set([res[i]]); changed('sel');
}
function palKey(e) {
  const lis = [...document.querySelectorAll('#palList li[data-run]')];
  if (e.key === 'Escape') { $('#palette').hidden = true; e.preventDefault(); return; }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); palSel = (palSel + (e.key === 'ArrowDown' ? 1 : -1) + lis.length) % Math.max(1, lis.length); lis.forEach((l, i) => l.classList.toggle('on', i === palSel)); lis[palSel] && lis[palSel].scrollIntoView({ block: 'nearest' }); return; }
  if (e.key === 'Enter') { e.preventDefault(); const l = lis[palSel]; if (l) palRun(l.dataset.run); }
}

// =============== Startfenster ===============
async function showWelcome() {
  const auto = await getAutosave(); const w = $('#welcome');
  const ago = auto ? Math.round((Date.now() - auto.time) / 60000) : 0;
  w.innerHTML = '<div class="wcBox' + ((app.settings.recent || []).length ? ' hasRecent' : '') + '"><h1><svg viewBox="0 0 24 24" width="30" height="30"><path d="M3.5 19.5 C8 19.5 9 4.5 15 4.5 C18.6 4.5 20.3 7.4 19 10.6 L17.3 10 C18.2 7.8 17.2 6.4 15 6.4 C11 6.4 10.6 21.4 3.5 21.4 Z" fill="currentColor"/><circle cx="18.6" cy="14.2" r="1.9" fill="currentColor"/></svg>Ductus</h1><p>Design fonts – draw, space, export.</p><div class="wcCards">' +
    (auto ? '<button class="wcCard first" data-w="restore"><b>Continue</b><span>' + esc(auto.fileName) + ' · ' + (ago < 60 ? ago + ' min ago' : Math.round(ago / 60) + ' h ago') + ' · autosaved</span></button>' : '') +
    '<button class="wcCard' + (auto ? '' : ' first') + '" data-w="new"><b>New Font</b><span>With A–Z, a–z, figures and punctuation</span></button>' +
    '<button class="wcCard" data-w="open"><b>Open File</b><span>.glyphs (versions 2, 3, 4) – or drop it here</span></button>' +
    '</div>' + ((app.settings.recent || []).length ? '<div class="wcRecent"><h4>Recent</h4>' + app.settings.recent.slice(0, 6).map((n) => '<button data-w="recent" data-n="' + esc(n) + '" title="Double-click to open">' + esc(n) + '</button>').join('') + '</div>' : '') + '<div class="wcKeys"><div><span>Find command</span><kbd>Ctrl K</kbd></div><div><span>Select / Draw / Text</span><span><kbd>V</kbd> <kbd>P</kbd> <kbd>T</kbd></span></div><div><span>Preview (hold)</span><kbd>Space</kbd></div><div><span>Info panel</span><kbd>Ctrl Shift I</kbd></div><div><span>Open glyph</span><span>Double-click / <kbd>Enter</kbd></span></div><div><span>All shortcuts</span><kbd>F1</kbd></div></div>' +
    '<p style="margin-top:18px;text-align:center"><a href="#" data-w="close" style="color:var(--mut)">Continue without a file</a></p><label class="chk" style="justify-content:center;margin-top:6px;font-size:12px;color:var(--mut)"><input type="checkbox" id="wcStartup"' + (app.settings.welcomeOnStart !== false ? ' checked' : '') + '> Show this window on startup</label></div>';
  { const c = w.querySelector('#wcStartup'); if (c) c.onchange = () => { app.settings.welcomeOnStart = c.checked; saveSettings(); }; }
  w.hidden = false;
  w.ondblclick = (e) => { const b = e.target.closest('[data-w="recent"]'); if (!b) return; hideWelcome(); openRecent(b.dataset.n); };
  w.onclick = async (e) => { const b = e.target.closest('[data-w]'); if (!b) return; e.preventDefault(); const a = b.dataset.w; if (a === 'recent') { w.querySelectorAll('.wcRecent button').forEach((x) => x.classList.toggle('on', x === b)); return; } hideWelcome(); if (a === 'restore') restoreAutosave(auto); if (a === 'new') newFontDlg(); if (a === 'open') openDialog(); };
}
function hideWelcome() { $('#welcome').hidden = true; }

// =============== Tooltips ===============
function tips() {
  let tip = null, timer = null;
  document.addEventListener('mouseover', (e) => {
    const el = e.target.closest('[data-tip]'); clearTimeout(timer); if (tip) { tip.remove(); tip = null; } if (!el) return;
    timer = setTimeout(() => { tip = document.createElement('div'); tip.className = 'tip'; tip.innerHTML = esc(el.dataset.tip) + (el.dataset.key ? '<kbd>' + esc(prettyKeys(el.dataset.key)) + '</kbd>' : ''); document.body.appendChild(tip); const r = el.getBoundingClientRect(); tip.style.left = Math.min(innerWidth - tip.offsetWidth - 6, r.left) + 'px'; tip.style.top = (r.bottom + 6) + 'px'; }, 450);
  });
  document.addEventListener('mousedown', () => { clearTimeout(timer); if (tip) { tip.remove(); tip = null; } });
}

// =============== Status ===============
function renderStatus() {
  $('#fileLabel').textContent = app.fileName + (isDirty() ? ' •' : ''); { const df = $('#docFile'); if (df) { df.textContent = app.font.project.familyName || app.fileName || 'Untitled'; $('#docSub').textContent = (app.master || '') + (isDirty() ? ' — Edited' : ''); /* T6: wie Glyphs-Bild #14: Familienname, darunter Master und „Edited“ */ $('#docTitle').title = app.fileName + (isDirty() ? ' (unsaved changes)' : ''); } } /* Handbuch-Bild: Dateiname und Familie samt „Edited“ in der Werkzeugleiste */ document.title = (isDirty() ? '• ' : '') + app.fileName + ' – Ductus';
  const n = activeGlyphName(); const L = activeLayer();
  $('#selLabel').textContent = isEdit() && n ? n + ' · ' + app.font.masterLabel(app.master) + (app.sel.size ? ' · ' + app.sel.size + ' selected' : '') + (L ? ' · ' + L.paths.length + ' path(s)' + (L.components.length ? ', ' + L.components.length + ' component(s)' : '') : '') : isFont() ? app.font.glyphs.length + ' glyphs · ' + app.font.masters.length + ' master(s)' : '';
  const gA = n && app.font.glyph(n); const sAct = gA && layerStruct(gA.layers[app.master]);
  const MS = $('#masterSwitch'); const many = app.font.masters.length > 3; MS.classList.toggle('drop', many);
  if (many) { MS.innerHTML = '<button class="on msDrop" title="Master (Ctrl+1…9). Click to choose">' + esc(app.font.masterLabel(app.master)) + '<span class="caret">▾</span></button>'; }
  else MS.innerHTML = app.font.masters.map((m, i) => { const bad = !colorAxisFont() && gA && gA.layers[m] && layerStruct(gA.layers[m]) !== sAct; /* Farb-Achse: Master müssen nicht kompatibel sein */ return '<button class="' + (m === app.master ? 'on' : '') + (bad ? ' bad' : '') + '" data-mi="' + i + '" title="Strg+' + (i + 1) + (bad ? ' – not compatible with the active master (points/paths)' : '') + '">' + (app.settings.showMasters && m !== app.master ? '<span class="mdot" style="background:' + masterColor(i) + '"></span>' : '') + masterIconHTML(m) + esc(app.font.masterLabel(m)) + '</button>'; }).join('');
  $('#btnMagnet').classList.toggle('on', app.settings.metricMagnet !== false); { const gb = $('#btnGuideSnap'); if (gb) gb.classList.toggle('on', app.settings.guideSnap === true); } { const pb = $('#btnPointSnap'); if (pb) pb.classList.toggle('on', app.settings.pointSnap !== false); } { const gp = $('#btnGuidePt'); if (gp) gp.classList.toggle('on', app.settings.guidePointSnap !== false); } if (isEdit()) { const km = curTab().kern ?? true; const kb = $('#btnKernMode'); kb.innerHTML = kernModeIcon(km); kb.title = km === false ? 'Kerning off' : km === 'locked' ? 'Kerning locked' : 'Kerning on'; kb.setAttribute('aria-label', kb.title); /* L077: Symbol unten rechts wie Glyphs */ kb.classList.toggle('on', km !== false); kb.classList.toggle('locked', km === 'locked'); } $('#btnAllMasters').classList.toggle('on', !!app.settings.allMasters); $('#btnShowMasters').classList.toggle('on', !!app.settings.showMasters);
  $('#btnAllMasters').hidden = $('#btnShowMasters').hidden = app.font.masters.length < 2;
  const t = curTab(); { const zl = $('#zoomLabel'); if (zl !== document.activeElement) zl.value = zoomTxt(t); }
}

// =============== Start ===============
function bind() {
  document.addEventListener('keydown', onKey); document.addEventListener('keyup', onKeyUp); window.addEventListener('blur', () => setSpace(false));
  document.addEventListener('mousedown', (e) => { if (!e.target.closest('.pop') && !e.target.closest('.menuBtn')) closePops(); });
  $('#menus').addEventListener('mousedown', (e) => { const b = e.target.closest('[data-menu]'); if (!b) return; e.preventDefault(); if (openMenu === b.dataset.menu) closePops(); else showMenu(b.dataset.menu, b); });
  $('#menus').addEventListener('mouseover', (e) => { const b = e.target.closest('[data-menu]'); if (b && openMenu && openMenu !== b.dataset.menu) showMenu(b.dataset.menu, b); });
  for (const id of ['#menuPop', '#ctxMenu']) $(id).addEventListener('click', (e) => { const f = e.target.closest('[data-fn]'); if (f && !f.disabled) { closePops(); fnItems[+f.dataset.fn](); return; } const b = e.target.closest('[data-run]'); if (!b || b.disabled) return; closePops(); runCmd(b.dataset.run); });
  $('#palList').addEventListener('click', (e) => { const l = e.target.closest('[data-run]'); if (l) palRun(l.dataset.run); });
  $('#palInput').addEventListener('input', () => { palSel = 0; palRender(); });
  $('#palette').addEventListener('mousedown', (e) => { if (e.target.id === 'palette') $('#palette').hidden = true; });
  $('#cmdSearchBtn').onclick = palOpen;
  $('#tools').addEventListener('click', (e) => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); });
  { let lp = null; $('#tools').addEventListener('mousedown', (e) => { const b = e.target.closest('.tool.hasMenu'); if (!b || e.button !== 0) return; lp = setTimeout(() => { lp = null; b.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY })); }, 450); });
    for (const ev of ['mouseup', 'mouseleave']) $('#tools').addEventListener(ev, () => { if (lp) { clearTimeout(lp); lp = null; } }); }
  $('#tools').addEventListener('contextmenu', (e) => { const g = e.target.closest('[data-tool="select"], [data-tool="erase"], [data-tool="ttinstr"]'); if (!g || (g.dataset.tool === 'erase' && !ERASE_ON)) return; e.preventDefault(); e.stopImmediatePropagation();
    if (g.dataset.tool === 'ttinstr') { if (!TOOLS.some((x) => x.id === 'hoi')) return; popMenu(g, [{ label: 'TrueType Instructor', checked: app.settings.iKind !== 'hoi', run: () => { app.settings.iKind = 'ttinstr'; saveSettings(); setTool('ttinstr'); } }, { label: 'Higher-Order Interpolation', checked: app.settings.iKind === 'hoi', run: () => { app.settings.iKind = 'hoi'; saveSettings(); setTool('hoi'); } }]); return; }
    const sel = g.dataset.tool === 'select'; const items = sel ? [{ label: 'Select', checked: !app.settings.lasso, run: () => { app.settings.lasso = false; saveSettings(); setTool('select'); } }, { label: 'Lasso Select', checked: !!app.settings.lasso, run: () => { app.settings.lasso = true; saveSettings(); setTool('select'); } }]
      : [{ label: 'Erase', checked: app.settings.cutKind !== 'knife', run: () => { app.settings.cutKind = 'erase'; saveSettings(); setTool('erase'); } }, { label: 'Knife', checked: app.settings.cutKind === 'knife', run: () => { app.settings.cutKind = 'knife'; saveSettings(); setTool('knife'); } }];
    popMenu(g, items); }, true);
  $('#tools').addEventListener('contextmenu', (e) => { const b = e.target.closest('[data-tool="shape"]'); if (!b) return; e.preventDefault(); const pick = (k) => () => { app.settings.shapeKind = k; saveSettings(); setTool('shape'); };
    const pop = $('#ctxMenu'); fnItems = []; pop.innerHTML = menuHTML([{ label: 'Rectangle', checked: app.settings.shapeKind !== 'oval', run: pick('rect') }, { label: 'Oval', checked: app.settings.shapeKind === 'oval', run: pick('oval') }]); pop.hidden = false; const r = b.getBoundingClientRect(); pop.style.left = Math.min(r.left, innerWidth - 220) + 'px'; pop.style.top = (r.bottom + 4) + 'px'; });
  $('#tabs').addEventListener('click', (e) => { const x = e.target.closest('[data-close]'); if (x) { if (e.altKey) { showTab(+x.dataset.close); runCmd('closeOtherTabs'); return; } closeTab(+x.dataset.close); return; } if (e.target.closest('[data-newtab]')) { runCmd('newTab'); return; } const b = e.target.closest('[data-tab]'); if (b) showTab(+b.dataset.tab); });
  $('#tabs').addEventListener('auxclick', (e) => { const b = e.target.closest('[data-tab]'); if (b && e.button === 1) closeTab(+b.dataset.tab); });
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-cmd]'); if (b && !b.closest('.pop')) runCmd(b.dataset.cmd); });
  $('#previewModes').addEventListener('click', (e) => { const b = e.target.closest('[data-pm]'); if (!b) return; app.settings.previewMode = b.dataset.pm; saveSettings(); drawPreview(); });
  $('#masterSwitch').addEventListener('click', (e) => { const b = e.target.closest('[data-mi]'); if (b) return setMaster(+b.dataset.mi);
    const d = e.target.closest('.msDrop'); if (!d) return; e.stopPropagation(); const gA = activeGlyphName() && app.font.glyph(activeGlyphName());
    const pop = $('#ctxMenu'); fnItems = []; pop.innerHTML = menuHTML(app.font.masters.map((m, i) => ({ label: app.font.masterLabel(m), checked: m === app.master, run: () => setMaster(i) })));
    pop.hidden = false; const r = d.getBoundingClientRect(); pop.style.left = r.left + 'px'; pop.style.top = Math.max(8, r.top - pop.offsetHeight - 6) + 'px'; });
  /* Zoomfeld unten rechts wie Glyphs: Prozent eintippen */
  /* Handbuch: Zoomfeld zeigt die Schriftgröße in pt (1 Einheit = 1 Punkt bei 1000 pt), ↑/↓ zoomen schrittweise */
  $('#zoomLabel').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.target.blur(); renderStatus(); return; }
    const t = curTab(); if (!t || !t.view) return; const upm = app.font.project.unitsPerEm || 1000; const cur = t.view.s * upm;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const f = e.shiftKey ? 2 : 1.25; zoomBy(e.key === 'ArrowUp' ? f : 1 / f); e.target.value = zoomTxt(t); e.target.select(); return; }
    if (e.key !== 'Enter') return; const v = parseFloat(e.target.value.replace(',', '.')); if (v > 0) zoomBy(Math.min(64000, Math.max(5, v)) / cur); e.target.blur(); renderStatus(); });
  setInterval(() => { const zl = $('#zoomLabel'); const t = curTab(); if (zl && zl !== document.activeElement && t && t.view) { const v = zoomTxt(t); if (zl.value !== v) zl.value = v; } }, 300); /* bleibt nach Mausrad/Strg+0 aktuell */
  $('#zoomLabel').addEventListener('focus', (e) => e.target.select());
  { const cv = $('#previewCanvas'); let pd = null; /* Glyphs 4: Vorschau-Text waagrecht ziehen; Rechtsklick „Always Center Active Glyph“ */
    cv.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; const t = curTab(); if (!t) return; pd = { x: e.clientX, p0: t.pvPan || 0, moved: false }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (!pd) return; const dx = e.clientX - pd.x; if (Math.abs(dx) > 2) pd.moved = true; const t = curTab(); if (!t) return; t.pvPan = pd.p0 + (previewOpts().flipH ? -dx : dx); cv.style.cursor = 'grabbing'; drawPreview(); });
    cv.addEventListener('pointerup', () => { pd = null; cv.style.cursor = ''; });
    cv.addEventListener('contextmenu', (e) => { e.preventDefault(); window.dispatchEvent(new CustomEvent('ff-context', { detail: { x: e.clientX, y: e.clientY, items: [{ label: 'Always Center Active Glyph', checked: app.settings.pvCenter !== false, run: () => { app.settings.pvCenter = app.settings.pvCenter === false; const t = curTab(); if (t) t.pvPan = 0; saveSettings(); drawPreview(); } }] } })); }); }
  $('#previewCanvas').addEventListener('dblclick', (e) => { const r = e.currentTarget.getBoundingClientRect(); const x = e.clientX - r.left; const hit = pvHits.find((q) => x >= q.x0 && x <= q.x1); if (!hit) return; const t = curTab(); const i = t.text.indexOf(hit.name); if (i >= 0) { t.active = i; app.sel.clear(); changed('active'); } else openEdit([hit.name], true); });
  { const g = $('#pvGrip'); let d = null; /* Vorschau-Leiste höher/niedriger ziehen, Text wächst mit (wie Glyphs) */
    g.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; e.preventDefault(); g.setPointerCapture(e.pointerId); d = { y: e.clientY, h: $('#previewStrip').getBoundingClientRect().height }; g.classList.add('on'); });
    g.addEventListener('pointermove', (e) => { if (!d) return; const h = Math.max(70, Math.min(520, Math.round(d.h - (e.clientY - d.y)))); $('#previewStrip').style.height = h + 'px'; app.settings.previewH = h; drawPreview(); });
    g.addEventListener('pointerup', () => { if (!d) return; d = null; g.classList.remove('on'); saveSettings(); });
    g.addEventListener('dblclick', () => { delete app.settings.previewH; $('#previewStrip').style.height = ''; saveSettings(); drawPreview(); }); }
  { const g = $('#sideGrip'); let d = null; // Seitenleiste breiter/schmaler ziehen, Breite wird gemerkt
    g.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; e.preventDefault(); g.setPointerCapture(e.pointerId); d = { x: e.clientX, w: $('#sidebar').getBoundingClientRect().width }; g.classList.add('on'); });
    g.addEventListener('pointermove', (e) => { if (!d) return; const w = Math.max(180, Math.min(520, Math.round(d.w - (e.clientX - d.x)))); $('#sidebar').style.width = w + 'px'; app.settings.sideW = w; });
    g.addEventListener('pointerup', () => { if (!d) return; d = null; g.classList.remove('on'); saveSettings(); });
    g.addEventListener('dblclick', () => { delete app.settings.sideW; $('#sidebar').style.width = ''; saveSettings(); }); }
  $('#sidebar').addEventListener('click', (e) => {
    const h = e.target.closest('.palH'); if (h) { const p = h.parentNode; const id = p.dataset.pal; const o = app.settings.palOpen || {}; o[id] = p.classList.contains('closed'); app.settings.palOpen = o; saveSettings(); p.classList.toggle('closed'); return; }
    const m = e.target.closest('[data-master]'); if (m) { app.master = m.dataset.master; if (!app.settings.keepSelSync) app.sel.clear(); changed('master'); return; }
    const o = e.target.closest('[data-origin]'); if (o) { app.settings.tOrigin = o.dataset.origin; app.settings.tOriginMode = 'box'; saveSettings(); renderSidebar(); return; }
    { const ts = e.target.closest('[data-tstep]'); if (ts) { const inp = document.getElementById(ts.dataset.tstep); if (inp && !inp.disabled) { const v = parseFloat(String(inp.value).replace(',', '.')) || 0; const nv = Math.round((v + (+ts.dataset.d) * (e.shiftKey ? 10 : 1)) * 1000) / 1000; inp.value = nv; app.settings[ts.dataset.tstep] = nv; saveSettings(); } return; } }
    { const md = e.target.closest('[data-my]'); if (md) { const k = md.getAttribute('data-my'); if (app.settings.tOriginY === k) delete app.settings.tOriginY; else { app.settings.tOriginY = k; if (app.settings.tOriginMode !== 'box') app.settings.tOriginMode = 'box'; } saveSettings(); renderSidebar(); return; } }
    { const tm = e.target.closest('[data-tomode]'); if (tm) { const m = tm.dataset.tomode; app.settings.tOriginMode = app.settings.tOriginMode === m ? 'box' : m; if (m === 'ref' && app.settings.tOriginMode === 'ref' && !tRefPoint()) toast('Set the reference point with the Rotate around Point tool (Shift+R): click on the canvas.', 'info', 2600); saveSettings(); renderSidebar(); changed('view'); return; } }
    if (e.target.closest('[data-tlock]')) { app.settings.tScaleX = tNum('tScaleX', 110); app.settings.tLock = app.settings.tLock === false; saveSettings(); renderSidebar(); return; }
    const a = e.target.closest('[data-anchor]'); if (a) { app.sel = new Set(['a:' + a.dataset.anchor]); changed('sel'); }
  });
  /* P-F01: eingetippte Werte der Transformations-Palette sofort merken, damit ein Neuzeichnen sie nicht zurücksetzt */
  $('#sidebar').addEventListener('input', (e) => { const t = e.target; if (!t.id || !/^t(ScaleX|ScaleY|Rot|SlantX|SlantY)$/.test(t.id)) return; const v = parseFloat(String(t.value).replace(',', '.')); if (!isNaN(v)) { app.settings[t.id] = v; saveSettings(); } });
  $('#sidebar').addEventListener('change', (e) => {
    const d = e.target.dataset && e.target.dataset.dim;
    if (d) { const v = e.target.value.trim().replace(',', '.'); /* Bedien-Abgleich P-B08: Dezimalkomma und Nachkommastellen */ editFont('Dimensions', (F) => { const M = F.project.masters.find((x) => x.name === app.master); if (!M) return; M.dims = M.dims || {}; if (v === '' || isNaN(+v)) delete M.dims[d]; else M.dims[d] = Math.round(+v * 100) / 100; }); changed('font'); renderSidebar(); return; }
    if (e.target.id === 'tOriginY') { app.settings.tOriginY = e.target.value || ''; if (!app.settings.tOriginY) delete app.settings.tOriginY; saveSettings(); renderSidebar(); return; }
    if (e.target.id === 'fitLo' || e.target.id === 'fitHi') { const v = +e.target.value; if (!isNaN(v)) { const c = Math.max(1, Math.min(100, v)) /* wie Glyphs: 1–100 % */; if (!setFitParam(e.target.id === 'fitLo' ? 0 : 1, c)) { app.settings[e.target.id] = c; saveSettings(); } } renderSidebar(); }
  });
  /* Bedien-Abgleich P-B07: Tab springt ins nächste Feld, auch wenn die Palette nach dem Übernehmen neu gezeichnet wird */
  const fieldSel = (n) => (n.id ? '#' + CSS.escape(n.id) : n.dataset.dim ? '[data-dim="' + n.dataset.dim + '"]' : null);
  $('#sidebar').addEventListener('keydown', (e) => { if (e.key !== 'Tab' || e.target.tagName !== 'INPUT') return; const sb = $('#sidebar');
    const list = [...sb.querySelectorAll('input:not([disabled]):not([type="checkbox"]), textarea')].filter((n) => n.offsetParent && fieldSel(n)); const i = list.indexOf(e.target); if (i < 0) return;
    const nx = list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length]; const sel = fieldSel(nx); e.preventDefault(); e.target.blur();
    const n2 = sb.querySelector(sel); if (n2) { n2.focus(); try { n2.select(); } catch (er) { /* */ } } }, true);
  /* Bedien-Abgleich P-F08: Pfeil hoch/runter in allen Zahlenfeldern der Palette (Umschalt 10) */
  $('#sidebar').addEventListener('keydown', (e) => { const t = e.target; if (!(t.tagName === 'INPUT' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) || t.disabled || t.type === 'checkbox') return;
    const raw = String(t.value).replace(',', '.').trim(); if (raw !== '' && isNaN(+raw)) return; e.preventDefault(); e.stopPropagation();
    const nv = Math.round(((+raw || (t.dataset.dim ? 0 : +t.placeholder || 0)) + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1)) * 1000) / 1000; t.value = nv;
    if (t.dataset.dim || t.id === 'fitLo' || t.id === 'fitHi') t.dispatchEvent(new Event('change', { bubbles: true })); else if (t.id) { app.settings[t.id] = nv; saveSettings(); } }, true);
  $('#infoBox').addEventListener('change', infoChange);
  $('#infoBox').addEventListener('click', (e) => { { const u = e.target.closest('.ib-upd'); if (u) u.blur(); } if (e.target.closest('#ib_whlk')) { app.settings.whLock = !app.settings.whLock; saveSettings(); e.target.closest('#ib_whlk').blur(); renderInfo(); return; } { const gb = e.target.closest('#ib_glk,#ib_gms,[data-gal]'); if (gb) { gb.blur(); const k = +([...app.sel][0] || 'g:-1').split(':')[1]; editLayer('Edit Guide', (L2) => { const gd = L2.guides && L2.guides[k]; if (!gd) return; if (gb.id === 'ib_glk') { if (gd.lockAngle) delete gd.lockAngle; else gd.lockAngle = true; } else if (gb.id === 'ib_gms') { if (gd.measure) delete gd.measure; else gd.measure = true; } else { if (gb.dataset.gal) gd.align = gb.dataset.gal; else delete gd.align; } }); renderInfo(); return; } } if (e.target.id === 'ib_gi') { glyphInfoPop(e.target); return; } const ob = e.target.closest('[data-ibo]'); if (ob) { app.settings.ibOrigin = +ob.dataset.ibo; saveSettings(); ob.blur(); renderInfo(); return; } if (e.target.id === 'ib_cgo') { const L = activeLayer(); const c = L && L.components[+[...app.sel][0].split(':')[1]]; if (c && !openComponentInLine(c.ref)) openEdit([c.ref], true); } });
  $('#infoBox').addEventListener('keydown', (e) => { if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') { if (e.target.blur && (e.ctrlKey || e.altKey)) e.target.blur(); return; } /* HS3-199: nach Klick auf einen Knopf (z. B. Schloss) wirken alle Kürzel weiter */ if (!((e.ctrlKey || e.metaKey) && !/^(a|c|v|x|z|y|Arrow\w+|Backspace|Delete|Home|End|Tab|Control|Alt|Shift)$/i.test(e.key))) e.stopPropagation(); /* K212: Menükürzel (Strg+S, Strg+T …) wirken auch aus dem Info-Feld */
    /* wie Glyphs: Pfeil hoch/runter ändert Zahlen im Info-Feld um 1 (Umschalt 10) und wendet sie gleich an */
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && e.target.tagName === 'INPUT' && !e.target.disabled && /^\s*-?\d*(\.\d+)?\s*$/.test(e.target.value) && e.target.type !== 'checkbox') { e.preventDefault(); const id = e.target.id; const v = (+e.target.value || 0) + (e.key === 'ArrowUp' ? 1 : -1) * ((e.ctrlKey || e.metaKey) ? 100 : e.shiftKey ? 10 : 1); /* Handbuch: Umschalt 10, Strg (⌘) 100 */ e.target.value = String(Math.round(v * 100) / 100); e.target.dispatchEvent(new Event('change', { bubbles: true })); requestAnimationFrame(() => { const n = id && document.getElementById(id); if (n) { n.focus(); n.select(); } }); return; }
    /* Handbuch: Tab / Umschalt+Tab springt ins nächste / vorige Feld – auch nach LSB, Breite, RSB, wenn der Wert das Feld neu aufbaut */
    if (e.key === 'Tab' && e.target.tagName === 'INPUT' && !e.ctrlKey) { const ins = [...$('#infoBox').querySelectorAll('input:not([disabled]):not([type=checkbox])')].filter((x) => x.offsetParent); const k = ins.indexOf(e.target); if (k >= 0) { e.preventDefault(); const nx = ins[(k + (e.shiftKey ? -1 : 1) + ins.length) % ins.length]; const nid = nx.id; ibTabTo = nid; e.target.dispatchEvent(new Event('change', { bubbles: true })); const go = () => { const n = nid && document.getElementById(nid); if (n && document.activeElement !== n) { n.focus(); n.select(); } }; if (nx.isConnected) { nx.focus(); nx.select(); } requestAnimationFrame(() => { go(); ibTabTo = null; }); return; } }
    if (e.key === 'Enter') { e.target.dispatchEvent(new Event('change', { bubbles: true })); e.target.blur(); } if (e.key === 'Escape') { e.target.blur(); renderInfo(); } });
  $('#infoBox').addEventListener('focusout', () => setTimeout(() => { if (!ibTabTo) renderInfo(); }, 0));
  let ibFresh = null; // like Glyphs: clicking into a field selects its whole value
  $('#infoBox').addEventListener('focusin', (e) => { if (e.target.tagName === 'INPUT') { if (e.target.dataset.raw != null) e.target.value = e.target.dataset.raw; /* beim Bearbeiten nur der Schlüssel, ohne „(20)“ */ e.target.select(); ibFresh = e.target; } });
  $('#infoBox').addEventListener('mouseup', (e) => { if (ibFresh === e.target) { e.preventDefault(); ibFresh = null; } });
  window.addEventListener('ff-fontsel', renderStatus);
  window.addEventListener('ff-fontloaded', () => { renderTabs(); showTab(0); });
  window.addEventListener('beforeunload', (e) => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } });
  onChange((w) => { renderTabs(); renderStatus(); renderInfo(); renderSidebar(); drawPreview(); if (w === 'font' || w === 'undo') refreshFont(); });
}
function init() {
  registerCommands(); registerExtras(); registerLayerCommands(); registerCompatCommands(); registerPartCommands(); registerSmartCommands(); renderMenus(); renderTools(); renderTabs(); renderViewBtns(); tips();
  initEditView(); initGlobalGuide(); initFontView(); initFontPal(); initDropAndInput(); bind(); initLayers(); initParts(); initSmart(); initAnchors(); initCompAttr(); initBgOps(); initPathErrors(); initTransformMetrics(); initPathPlus(); initG2(); initHintTool(); initHOI(); initAnchorEdit(); initAnchorContext(); initMasterBar(); initPreviewPanel(); initSelectionInfo(); initTransformOrigin(); initOverviewImages(); initPrevInfo(); initGroupsPlist(); initCharPicker(); initDocs(); initAutoAlign(); initDecompose(); onChange(() => renderVfPop()); setTimeout(() => renderVfPop(), 0); initTTTool(); initScaler(); initAngled(); initAutoSpacer(); initWordOMat(); initSmartHandles(); initCompareFonts(); initAxisMap(); initGenerateInstances(); initShapesPalette(); onChange(() => updateCompatPanel());
  app.master = app.font.masters[0]; showTab(0); startAutosave(); if (app.settings.welcomeOnStart !== false) showWelcome();
  window.__ff = { changed, glyphsText, exportFonts, screenOf, app, runCmd, openEdit, setTool, renameGlyph, addGlyphsFrom, openText, commands, layout };
}
init();
