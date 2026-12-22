// Ductus – zentraler Zustand, Rückgängig, Befehle
import { Font, clone } from './model.js';
import { nameAt } from './textline.js';

export const app = {
  font: Font.create(),
  fileName: 'Untitled.glyphs',
  fileHandle: null,
  savedRev: 0,
  tabs: [{ type: 'font' }],
  tab: 0,
  tool: 'select',
  master: 'Regular',
  sel: new Set(),
  bgEdit: false, // Hintergrund bearbeiten (Strg+B) // Auswahl in der aktiven Glyphe: "n:c:i" Knoten, "h:c:i:l|r" Griff, "a:i" Anker, "k:i" Komponente
  fontSel: new Set(), // Auswahl in der Schriftübersicht (Glyphennamen)
  listeners: new Set(),
  settings: loadSettings(),
};

export function loadSettings() {
  try { return Object.assign(defaults(), JSON.parse(localStorage.getItem('flyfont-settings') || '{}')); } catch (e) { return defaults(); }
}
function defaults() { return { showHandles: true, showMetricNames: true, showAnchors: true, showGuides: true, showBackground: true, fillPreview: true, keepSelSync: true, showBBox: false, showGrid: true, infoBox: true, sidebar: true, preview: false, fontCellSize: 84, category: 'all', showMetrics: true, nodeLabels: false, recent: [] }; }
export function saveSettings() { try { localStorage.setItem('flyfont-settings', JSON.stringify(app.settings)); } catch (e) { /* voll */ } }

// ---- Benachrichtigung: alles neu zeichnen ----
let pending = false;
let muted = false;
export function changed(what = 'all') {
  app.lastChange = what;
  if (pending) return; pending = true;
  requestAnimationFrame(() => { pending = false; for (const f of app.listeners) try { f(what); } catch (e) { console.error(e); } });
}
export function onChange(f) { app.listeners.add(f); }

export function curTab() { return app.tabs[app.tab]; }
export function activeGlyphName() { const t = curTab(); if (!t || t.type !== 'edit') return null; const n = nameAt(t, t.active); return n && n !== '\n' ? n : null; }
// Zusatz-Ebene (z. B. Farbebene) der aktiven Glyphe bearbeiten: app.subLayer = { name, master, i } → L.assoc[i]
export function subLayerOf(n, L) { const s = app.subLayer; if (!s || s.name !== n || s.master !== app.master || !L || !L.assoc) return null; const S = L.assoc[s.i]; return S && S.editable ? S : null; }
// Ebene je Stelle der Textzeile: t.keys[i] (Show all Masters, Sonder-Ebenen aus der Layers-Palette), sonst der aktive Master
export function tabKey(t, i) {
  if (!t || t.type !== 'edit' || !t.keys || t.keys.length !== t.text.length) return null;
  const k = t.keys[i]; const g = k && app.font.glyph(t.text[i]); return g && g.layers[k] ? k : null;
}
export function activeKey() { const t = curTab(); return tabKey(t, t && t.active) || app.master; }
// Ebenen-Schlüssel für eine Glyphe: die aktive Glyphe kann eine andere Ebene zeigen als den Master
const realKey = (name, master) => (master === app.master && name && name === activeGlyphName() ? activeKey() : master);
export function activeLayer() {
  const n = activeGlyphName(); if (!n || !app.font.glyph(n)) return null; const L = app.font.layer(n, activeKey()) || app.font.layer(n, app.master);
  if (!app.bgEdit) { const S = subLayerOf(n, L); return S || L; }
  if (!L.background) L.background = { paths: [], components: [], anchors: [] };
  return L.background;
}

// ---- Rückgängig / Wiederholen ----
// Jeder Eintrag merkt sich Zustände vorher/nachher; Glyphen-Ebenen oder ganze Schrift.
const undoStack = [], redoStack = [];
export function snapshotLayer(name, master) { const L = app.font.layer(name, realKey(name, master)); return L ? clone(L) : null; }
// ---- Alle Master gleichzeitig (Einstellung allMasters) ----
// Aufbau einer Ebene: Pfade (offen/zu + Punktzahl), Komponenten, Anker – gleich = kompatibel
export function layerStruct(L) { return !L ? '' : (L.paths || []).map((q) => (q.closed ? 'c' : 'o') + q.pts.length).join(',') + '|' + (L.components || []).map((c) => c.ref).join(',') + '|' + (L.anchors || []).map((a) => a.name).join(','); }
export let propagating = false;
export const hooks = { afterLayer: null, ctx: [], palettes: [], derived: [] };
/* abgeleitete Ebenen (z. B. automatisch ausgerichtete Komposits) nach einer Änderung an „name“ nachziehen */
function runDerived(name, masters) { for (const fn of hooks.derived || []) try { fn(name, masters); } catch (e) { console.error(e); } } // ctx: Zusätze fürs Kontextmenü (d, ids) → ids
// Mehrere Ebenen einer Glyphe auf einmal (Ebenen anlegen/löschen/umbenennen): map { Schlüssel: { before, after } }, null = nicht vorhanden
/* Handbuch: kompilierte Schriften öffnen nur zum Ansehen – bis File › Save As in ein Quellformat */
let voWarn = 0;
export function viewOnlyBlocked() { if (!app.font || !app.font.viewOnly) return false; if (Date.now() - voWarn > 2500) { voWarn = Date.now(); toast('This compiled font is open view-only. File › Save As… saves it as a .glyphs source, then it can be edited.', 'warn', 4500); } return true; }
export function recordLayers(label, name, map, tabKeys) {
  if (!Object.keys(map).length) return;
  if (viewOnlyBlocked()) { const g = app.font.glyph(name); if (g) for (const k in map) { if (map[k].before) g.layers[k] = map[k].before; else delete g.layers[k]; } changed('layer'); return; } const master = app.master;
  stampChanged(name);
  undoStack.push({ label, kind: 'layers', name, master, layers: clone(map), tabKeys: tabKeys ? clone(tabKeys) : null, sel: [...app.sel] }); redoStack.length = 0; if (undoStack.length > 500) undoStack.shift();
  app.font.touch(); changed('layer');
}
function otherMasters() { return app.settings.allMasters && !app.bgEdit && !app.subLayer && activeKey() === app.master ? app.font.masters.filter((m) => m !== app.master) : []; }
const dxy = (o, b, a) => { o[0] += a[0] - b[0]; o[1] += a[1] - b[1]; };
// Änderung als Verschiebung übertragen: jeder Punkt bekommt dieselbe Bewegung wie im aktiven Master
function propagateDelta(B, A, M) {
  const sB = layerStruct(B), sA = layerStruct(A), sM = layerStruct(M);
  if (sM !== sB) return false;
  M.width += (A.width || 0) - (B.width || 0);
  if (sA === sB) {
    B.paths.forEach((P, ci) => P.pts.forEach((q, i) => { const a = A.paths[ci].pts[i], m = M.paths[ci].pts[i]; dxy(m.a, q.a, a.a); dxy(m.l, q.l, a.l); dxy(m.r, q.r, a.r); m.smooth = a.smooth; }));
    B.components.forEach((c, k) => { const a = A.components[k], m = M.components[k]; m.x += a.x - c.x; m.y += a.y - c.y; for (const f of ['sx', 'sy', 'angle']) if (a[f] !== c[f]) m[f] = a[f]; });
    B.anchors.forEach((c, k) => { const a = A.anchors[k], m = M.anchors[k]; m.x += a.x - c.x; m.y += a.y - c.y; });
    return true;
  }
  // Zeichenstift: Punkte am Ende eines Pfades, neue Pfade/Komponenten/Anker am Ende – in alle Master übernehmen
  if (A.paths.length < B.paths.length || A.components.length < B.components.length || A.anchors.length < B.anchors.length) return false;
  for (let ci = 0; ci < B.paths.length; ci++) if (A.paths[ci].pts.length < B.paths[ci].pts.length) return false;
  B.paths.forEach((P, ci) => { const PA = A.paths[ci], PM = M.paths[ci];
    P.pts.forEach((q, i) => { const a = PA.pts[i], m = PM.pts[i]; dxy(m.a, q.a, a.a); dxy(m.l, q.l, a.l); dxy(m.r, q.r, a.r); m.smooth = a.smooth; });
    for (let i = P.pts.length; i < PA.pts.length; i++) PM.pts.push(clone(PA.pts[i])); PM.closed = PA.closed; });
  for (let i = B.paths.length; i < A.paths.length; i++) M.paths.push(clone(A.paths[i]));
  B.components.forEach((c, k) => { const a = A.components[k], m = M.components[k]; m.x += a.x - c.x; m.y += a.y - c.y; });
  for (let i = B.components.length; i < A.components.length; i++) M.components.push(clone(A.components[i]));
  B.anchors.forEach((c, k) => { const a = A.anchors[k], m = M.anchors[k]; m.x += a.x - c.x; m.y += a.y - c.y; });
  for (let i = B.anchors.length; i < A.anchors.length; i++) M.anchors.push(clone(A.anchors[i]));
  return true;
}
let warnedAt = 0;
function warnStruct(n) { if (Date.now() - warnedAt < 4000) return; warnedAt = Date.now(); toast('Changed only in “' + app.master + '”: ' + n + ' other master(s) no longer match (point structure).', 'warn', 5000); }
export function recordLayer(label, name, master, before, others) {
  master = realKey(name, master);
  if (app.font.viewOnly && before) { const g = app.font.glyph(name); if (g && JSON.stringify(g.layers[master]) !== JSON.stringify(before)) { viewOnlyBlocked(); g.layers[master] = before; if (others) for (const M in others) g.layers[M] = others[M]; changed('layer'); } return; }
  const after = snapshotLayer(name, master);
  const multi = {}; let bad = 0;
  if (!propagating && master === app.master) for (const M of otherMasters()) {
    const g = app.font.glyph(name); if (!g || !g.layers[M]) continue;
    const LM = g.layers[M]; const bM = others && others[M] ? others[M] : clone(LM);
    if (others && others[M]) { if (JSON.stringify(bM) !== JSON.stringify(LM)) { multi[M] = { before: bM, after: clone(LM) }; continue; } }
    if (propagateDelta(before, after, LM)) { if (JSON.stringify(bM) !== JSON.stringify(LM)) multi[M] = { before: bM, after: clone(LM) }; } else if (JSON.stringify(before) !== JSON.stringify(after)) bad++;
  }
  if (bad) warnStruct(bad);
  if (JSON.stringify(after) === JSON.stringify(before) && !Object.keys(multi).length) return;
  multi[master] = { before, after };
  runDerived(name, Object.keys(multi));
  if (hooks.afterLayer) try { hooks.afterLayer(name, before, after); } catch (e) { console.error(e); }
  stampChanged(name);
  undoStack.push({ label, kind: 'layers', name, master, layers: multi, sel: [...app.sel] }); redoStack.length = 0; if (undoStack.length > 500) undoStack.shift();
  app.font.touch(); changed('layer');
}
// Befehle, die pro Master neu gerechnet werden (statt Verschiebung übertragen)
const PER_MASTER_RERUN = new Set(['Expand Outline', 'Break Path', 'Open Corners', 'Reconnect Nodes', 'Sharpen Corner', 'Connect Nodes', 'Close Open Paths', 'Toggle Corner / Smooth', 'Set Start Point', 'Reverse Contours', 'Delete', 'Remove Overlap', 'Decompose Components', 'Direction', 'Align', 'Flip', 'Rotate', 'Scale', 'Set Anchors', 'Correct Path Direction', 'Tidy up Paths', 'Add Extremes', 'Round Coordinates', 'Reset Anchors']);
// Änderung an der aktiven Ebene mit Rückgängig
export function editLayer(label, fn) {
  const name = activeGlyphName(); if (!name) return false; if (viewOnlyBlocked()) return false;
  { const g0 = app.font.glyph(name); if (g0 && g0.extra && +g0.extra.locked) { toast('This glyph is locked. Glyph › Unlock Glyph makes it editable.', 'warn', 2200); return false; } }
  const before = snapshotLayer(name, app.master); const L = activeLayer();
  const sel0 = [...app.sel]; const r = fn(L); const sel1 = [...app.sel];
  let others = null;
  const oms = otherMasters();
  if (oms.length && PER_MASTER_RERUN.has(label)) {
    others = {}; const keep = app.master, g = app.font.glyph(name); propagating = true; muted = true;
    try {
      for (const M of oms) { const LM = g.layers[M]; if (!LM) continue; if (layerStruct(LM) !== layerStruct(before)) continue; others[M] = clone(LM); app.master = M; app.sel = new Set(sel0); try { fn(LM); } catch (e) { console.error(e); } }
    } finally { app.master = keep; propagating = false; muted = false; app.sel = new Set(sel1); }
  }
  recordLayer(label, name, app.master, before, others); return r;
}
// Änderung an mehreren Glyphen/Schrift: ganzer Glyphen-Stand + Projekt
/* Zeitpunkt der letzten Änderung je Glyphe (wie Glyphs „lastChange“), außer mit Parameter „Disable Last Change“ */
const pad2 = (n) => String(n).padStart(2, '0');
export function stampChanged(name) { const f = app.font; if (!f || !name) return; const g = f.glyph(name); if (!g) return;
  if ((f.project.customParams || []).some((c) => c && c.name === 'Disable Last Change' && !c.disabled && c.value !== false && +c.value !== 0)) return;
  if ((f.project.customParams || []).some((c) => c && c.name === 'Write lastChange' && !c.disabled && (c.value === false || +c.value === 0 || /^(false|no)$/i.test(String(c.value))))) return; /* Handbuch: Write lastChange aus = nicht stempeln */
  const d = new Date(); g.extra = Object.assign({}, g.extra, { lastChange: d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()) + ' ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) + ':' + pad2(d.getUTCSeconds()) + ' +0000' }); }
export function snapshotFont() { return { glyphs: clone(app.font.glyphs), project: clone(app.font.project) }; }
export function recordFont(label, before) {
  const after = snapshotFont(); undoStack.push({ label, kind: 'font', before, after });
  /* N20: Glyphen, deren Ebenen sich geändert haben (z. B. Breite im Info-Feld der Übersicht), bekommen das Änderungsdatum */
  { const bm = new Map(before.glyphs.map((g) => [g.name, g])); if (after.glyphs.length <= 5000) for (const g of after.glyphs) { const b0 = bm.get(g.name); if (b0 && b0.layers !== g.layers && JSON.stringify(b0.layers) !== JSON.stringify(g.layers)) stampChanged(g.name); } } redoStack.length = 0; if (undoStack.length > 500) undoStack.shift();
  app.font.reindex(); app.font.touch(); changed('font');
}
export function editFont(label, fn) { if (viewOnlyBlocked()) return; const before = snapshotFont(); const r = fn(app.font);
  if ((hooks.derived || []).length && app.font.glyphs.length <= 5000) { const bm = new Map(before.glyphs.map((g) => [g.name, g])); const ch = app.font.glyphs.filter((g) => { const b0 = bm.get(g.name); return b0 && JSON.stringify(b0.layers) !== JSON.stringify(g.layers); }); for (const g of ch) runDerived(g.name, app.font.masters); }
  recordFont(label, before); return r; }
function apply(e, state, which) {
  if (e.kind === 'layers') { const g = app.font.glyph(e.name); if (g) { for (const M in e.layers) { const v = e.layers[M][which]; if (v == null) delete g.layers[M]; else g.layers[M] = clone(v); } runDerived(e.name, Object.keys(e.layers)); } if (e.tabKeys) { const t = app.tabs[e.tabKeys.tab]; if (t) t.keys = clone(e.tabKeys[which]); } app.master = app.font.masterOfKey(e.name, e.master); return; }
  if (e.kind === 'layer') { const g = app.font.glyph(e.name); if (g) g.layers[e.master] = clone(state); app.master = e.master; }
  else { app.font.glyphs = clone(state.glyphs); app.font.project = clone(state.project); app.font.reindex(); }
}
export function undo() { const e = undoStack.pop(); if (!e) return null; apply(e, e.before, 'before'); redoStack.push(e); app.sel.clear(); if (e.sel) for (const s of e.sel) app.sel.add(s); app.font.touch(); changed('undo'); return e.label; }
export function redo() { const e = redoStack.pop(); if (!e) return null; apply(e, e.after, 'after'); undoStack.push(e); app.font.touch(); changed('undo'); return e.label; }
/* Handbuch A199: in der Edit-Ansicht hat jede Glyphe ihren eigenen Rückgängig-Verlauf. Gesucht wird der jüngste Schritt dieser Glyphe;
   Schritte anderer Glyphen darüber bleiben unberührt. Ein schriftweiter Schritt (ganze Schrift) beendet die Suche – liegt er oben, gilt er. */
const isGlyphStep = (e) => e && (e.kind === 'layer' || e.kind === 'layers');
function pickFor(stack, name) { for (let i = stack.length - 1; i >= 0; i--) { const e = stack[i]; if (!isGlyphStep(e)) return i === stack.length - 1 ? i : -1; if (e.name === name) return i; } return -1; }
export function undoFor(name) { const i = pickFor(undoStack, name); if (i < 0) return null; if (i === undoStack.length - 1) return undo(); const [e] = undoStack.splice(i, 1); apply(e, e.before, 'before'); redoStack.push(e); app.sel.clear(); if (e.sel) for (const s of e.sel) app.sel.add(s); app.font.touch(); changed('undo'); return e.label; }
export function redoFor(name) { const i = pickFor(redoStack, name); if (i < 0) return null; if (i === redoStack.length - 1) return redo(); const [e] = redoStack.splice(i, 1); apply(e, e.after, 'after'); undoStack.push(e); app.font.touch(); changed('undo'); return e.label; }
export function canUndoFor(name) { const i = pickFor(undoStack, name); return i < 0 ? null : undoStack[i].label; }
export function canRedoFor(name) { const i = pickFor(redoStack, name); return i < 0 ? null : redoStack[i].label; }
export function undoDepth() { return undoStack.length; }
export function canUndo() { return undoStack.length ? undoStack[undoStack.length - 1].label : null; }
export function canRedo() { return redoStack.length ? redoStack[redoStack.length - 1].label : null; }
/* mehrere Ebenen-Schritte eines Befehls zu einem Rückgängig-Schritt zusammenfassen (z. B. Spiegeln = Umriss + Pfadrichtung) */
export function undoGroup(label, fn) {
  const n0 = undoStack.length; const r = fn(); const add = undoStack.slice(n0);
  if (add.length > 1 && add.every((e) => e.kind === 'layers' && e.name === add[0].name)) {
    const layers = {}; for (const e of add) for (const M in e.layers) { if (!layers[M]) layers[M] = { before: e.layers[M].before, after: e.layers[M].after }; else layers[M].after = e.layers[M].after; }
    undoStack.length = n0; undoStack.push({ ...add[add.length - 1], label, layers });
  }
  return r;
}
export function clearUndo() { undoStack.length = 0; redoStack.length = 0; }
/* mehrere offene Dokumente (docs.js): Rückgängig-Verlauf je Dokument tauschen */
export function swapUndo(st) { const old = { u: undoStack.splice(0), r: redoStack.splice(0) }; if (st) { undoStack.push(...st.u); redoStack.push(...st.r); } return old; }

// ---- Befehle: eine Liste für Menü, Tastenkürzel, Befehlssuche und Rechtsklick ----
export const commands = [];
export const cmdById = new Map();
// keys: "Ctrl+Shift+O", mehrere mit Komma; when: 'edit' | 'font' | undefined (überall)
export function cmd(id, menu, label, keys, run, opts = {}) {
  const c = { id, menu, label, keys: keys || '', run, ...opts }; commands.push(c); cmdById.set(id, c); return c;
}
export function runCmd(id, ...args) { const c = cmdById.get(id); if (!c) return; if (c.enabled && !c.enabled()) { toast(c.disabledMsg || ((typeof c.label === 'function' ? c.label() : c.label) + ' is not available right now.'), 'warn'); return; } return c.run(...args); }

// ---- Meldungen ----
export function toast(msg, kind = 'info', ms) {
  if (muted) return;
  const box = document.getElementById('toasts'); if (!box) { console.log(msg); return; }
  const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = msg; box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms || (kind === 'err' ? 7000 : 3200));
}
export const isDirty = () => app.font.rev !== app.savedRev;
