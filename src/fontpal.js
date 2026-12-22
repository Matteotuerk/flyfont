// Ductus – Palette auch in der Schriftübersicht (Handbuch: Palette, Transformations „in Font View und Edit View“).
import { remapPartsReversed } from './parts.js';
// In der Übersicht wirken Spiegeln, Skalieren, Drehen, Schrägstellen und Union auf alle gewählten Glyphen (aktueller Master;
// mit „All masters“ auf alle Master). Remove Overlap, Round Coordinates, Reverse Contours und Decompose arbeiten dort ebenso.
import { app, editFont, onChange, toast, cmdById, cmd, curTab, changed, saveSettings } from './app.js';
import { pathsBounds, compMatrix, transformPath } from './model.js';
import { subtractContours, intersectContours } from '../engine/overlap.js';
import { transformComponent } from './pathplus.js';
import * as GW from '../engine/fontbuilder.js';
import { evalMetric, keyFor } from './metrics.js';
import { applyMetricValue } from './editview.js';
import { fitCurve, balanceHandles } from '../engine/curvetools.js';

const isFont = () => { const t = curTab(); return !!t && t.type === 'font'; };
const sel = () => [...app.fontSel].filter((n) => app.font.glyph(n));
const masters = () => (app.settings.fpAllMasters ? app.font.masters : [app.master]);
const r2 = (v) => Math.round(v * 100) / 100;
const reverseP = (P) => { const pts = P.pts.slice().reverse().map((q) => ({ ...q, l: q.r, r: q.l })); if (P.closed && pts.length) pts.unshift(pts.pop()); return { ...P, pts }; };

export function fontPaletteHTML(pal, transform, more = {}) {
  const n = sel().length;
  const head = '<div class="fpInfo muted">' + (n ? 'Applies to ' + n + ' selected glyph' + (n === 1 ? '' : 's') : 'Select glyphs in the grid') + '</div>' +
    '<label class="fpAll"><input type="checkbox" id="fpAll"' + (app.settings.fpAllMasters ? ' checked' : '') + '> All masters</label>';
  return (more.dims ? pal('dims', 'Dimensions', more.dims) : '') + (more.fit ? pal('fit', 'Fit Curve', more.fit) : '') + pal('layers', 'Layers', fontLayersHTML()) + pal('transform', 'Transformations', head + transform);
}
/* Glyphs: Ebenen-Palette auch in der Übersicht – Ebenen der gewählten Glyphe; Klick auf einen Master zeigt ihn im Raster, Auge = sichtbar im Hintergrund */
const escP = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const EYE_S = '<svg viewBox="0 0 20 20" width="13" height="13" aria-hidden="true"><path d="M1.8 10 C4.2 5.6 7 4.2 10 4.2 C13 4.2 15.8 5.6 18.2 10 C15.8 14.4 13 15.8 10 15.8 C7 15.8 4.2 14.4 1.8 10 Z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="2.8" fill="currentColor"/></svg>';
const FUN_S = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M2 3h12l-4.5 5.2V13l-3-1.5V8.2z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>';
let flSel = null; /* gewählte Unter-Ebene in der Übersicht (für −) */
const flBtns = (one) => '<div class="prow lyBtns"><button class="pbtn" data-flact="add" title="Add a copy of the master layer (backup) to the selected glyphs">+</button><button class="pbtn" data-flact="del" title="Delete the selected layer"' + (one && flSel ? '' : ' disabled') + '>−</button><span class="lyGrip"></span><button class="pbtn lyFilt' + (app.settings.lyOnlyCur || app.settings.lyHideBackup ? ' on' : '') + '" data-flact="filter" title="Filter the layer list">' + FUN_S + '</button><button class="pbtn" data-flact="menu" title="More">⋯</button></div>';
function fontLayersHTML() {
  const ns = sel(); if (ns.length !== 1) return '<div class="lyEmpty">' + (ns.length ? ns.length + ' glyphs selected.' : 'Select a glyph.') + '</div>' + (ns.length ? flBtns(false) : '');
  const g = app.font.glyph(ns[0]); let h = '<div class="lyList fpLayers">';
  app.font.masters.forEach((m, i) => { const L = g.layers[m]; const n = L ? L.paths.length + L.components.length : 0;
    h += '<div class="layerRow lyMaster' + (m === app.master ? ' on' : '') + '" data-flkey="' + escP(m) + '"><span class="dot"></span><span class="lyEye' + (L && L.visible ? ' on' : '') + '" data-fleye="' + escP(m) + '">' + EYE_S + '</span><span class="lyN">' + escP(app.font.masterLabel(m)) + '</span><span class="k">' + (n ? n + (n === 1 ? ' shape' : ' shapes') : 'empty') + (i < 9 ? ' · Ctrl+' + (i + 1) : '') + '</span></div>';
    if (app.settings.lyOnlyCur && m !== app.master) return;
    for (const [k, X] of Object.entries(g.layers)) { if (!X || !X.meta || X.meta.master !== m) continue; const kind = X.meta.kind; if (kind === 'backup' && app.settings.lyHideBackup) continue;
      h += '<div class="layerRow lySub ' + kind + (k === flSel ? ' msel' : '') + '" data-flkey="' + escP(k) + '"><span class="lyIcon">' + ({ brace: '{ }', bracket: '[ ]', smart: '⇄', backup: '·' }[kind] || '·') + '</span><span class="lyEye' + (X.visible ? ' on' : '') + '" data-fleye="' + escP(k) + '">' + EYE_S + '</span><span class="lyN">' + escP(X.meta.name || k) + '</span></div>'; } });
  if (flSel && !g.layers[flSel]) flSel = null;
  return h + '</div>' + flBtns(true);
}
const stampF = () => { const d = new Date(); return d.toLocaleString('en-US', { month: 'short' }) + ' ' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
async function flAction(a, b) {
  const ns = sel(); const S = app.settings; const save = () => { saveSettings(); changed('sel'); };
  if (a === 'add') { if (!ns.length) return; editFont('Add Layer', (F) => { for (const n of ns) { const g = F.glyph(n); const src = g && g.layers[app.master]; if (!src) continue; const L = JSON.parse(JSON.stringify(src)); delete L.visible; L.meta = { kind: 'backup', master: app.master, name: stampF() }; g.layers['~FF' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)] = L; } }); toast(ns.length + ' backup layer(s) added in “' + app.font.masterLabel(app.master) + '”.', 'ok'); return; }
  if (a === 'del') { const g = ns.length === 1 && app.font.glyph(ns[0]); if (!g || !flSel || !g.layers[flSel] || app.font.masters.includes(flSel)) return; const k = flSel; flSel = null; editFont('Delete Layer', (F) => { delete F.glyph(g.name).layers[k]; }); toast('Layer deleted.', 'ok'); return; }
  const items = a === 'filter'
    ? [{ label: 'Show Only Layers of the Current Master', checked: !!S.lyOnlyCur, run: () => { S.lyOnlyCur = !S.lyOnlyCur; save(); } }, { label: 'Hide Backup Layers', checked: !!S.lyHideBackup, run: () => { S.lyHideBackup = !S.lyHideBackup; save(); } }]
    : [{ label: 'Add Backup Layer', run: () => flAction('add') }, { label: 'Delete Layer', disabled: !flSel, run: () => flAction('del') }, { label: 'Delete All Backup Layers', disabled: !ns.length, run: () => editFont('Delete Backup Layers', (F) => { for (const n of ns) { const g = F.glyph(n); if (g) for (const k of Object.keys(g.layers)) if (g.layers[k].meta && g.layers[k].meta.kind === 'backup') delete g.layers[k]; } }) }];
  const M = await import('./main.js'); M.popMenu(b, items);
}
// Transformation (fn(p, origin, box)) auf die gewählten Glyphen; Ursprung je Glyphe aus ihrem Umriss
export function transformFonts(label, fn, originOf) {
  const ns = sel(); if (!ns.length) { toast('Select glyphs first.', 'info'); return; }
  const flip = (() => { const c = [0, 0], b = { xMin: -1, xMax: 1, yMin: -1, yMax: 1 }; const o = fn([0, 0], c, b), x = fn([1, 0], c, b), y = fn([0, 1], c, b); return (x[0] - o[0]) * (y[1] - o[1]) - (x[1] - o[1]) * (y[0] - o[0]) < 0; })();
  const flipAx = (() => { const c = [0, 0], b = { xMin: -1, xMax: 1, yMin: -1, yMax: 1 }; return fn([1, 0], c, b)[0] - fn([0, 0], c, b)[0] < 0 ? 0 : 1; })();
  let k = 0;
  editFont(label, (f) => { for (const nm of ns) for (const m of masters()) { const L = f.layer(nm, m); if (!L) continue; const b = pathsBounds(f.flatPaths(nm, m)); if (!b) continue;
    const c = originOf(b, L); const tp = (p) => fn(p, c, b);
    for (const P of L.paths) for (const q of P.pts) { q.a = tp(q.a).map(r2); q.l = tp(q.l).map(r2); q.r = tp(q.r).map(r2); }
    for (const a of L.anchors) { const p = tp([a.x, a.y]); a.x = Math.round(p[0]); a.y = Math.round(p[1]); }
    for (const co of L.components) transformComponent(co, tp);
    if (flip) { L.paths = L.paths.map(reverseP); remapPartsReversed(L, L.paths.map((_, i) => i), flipAx); } k++; } });
  toast(label + ': ' + k + ' layer(s) in ' + ns.length + ' glyph(s).', 'ok', 2200);
}
function batch(label, fn) { const ns = sel(); if (!ns.length) { toast('Select glyphs first.', 'info'); return; } let k = 0; editFont(label, (f) => { for (const nm of ns) for (const m of masters()) { const L = f.layer(nm, m); if (L) { fn(L, f, nm, m); k++; } } }); toast(label + ': ' + k + ' layer(s) in ' + ns.length + ' glyph(s).', 'ok', 2200); }
const BATCH = {
  removeOverlap: ['Remove Overlap', (L) => { const cl = L.paths.filter((P) => P.closed), op = L.paths.filter((P) => !P.closed); if (cl.length < 1) return; const res = GW.removeOverlap(cl.map((P) => ({ pts: P.pts.map((q) => ({ a: q.a, l: q.l, r: q.r })) })));
    L.paths = res.map((c) => ({ closed: true, pts: c.pts.map((q) => { const o = { a: q.a.map(r2), l: (q.l || q.a).map(r2), r: (q.r || q.a).map(r2), smooth: false }; const d1 = [o.a[0] - o.l[0], o.a[1] - o.l[1]], d2 = [o.r[0] - o.a[0], o.r[1] - o.a[1]]; const l1 = Math.hypot(...d1), l2 = Math.hypot(...d2); o.smooth = l1 > 0.01 && l2 > 0.01 && Math.abs(d1[0] * d2[1] - d1[1] * d2[0]) / (l1 * l2) < 0.02 && d1[0] * d2[0] + d1[1] * d2[1] > 0; return o; }) })).concat(op); }],
  roundCoords: ['Round Coordinates', (L) => { for (const P of L.paths) for (const q of P.pts) for (const s of ['a', 'l', 'r']) q[s] = [Math.round(q[s][0]), Math.round(q[s][1])]; for (const a of L.anchors) { a.x = Math.round(a.x); a.y = Math.round(a.y); } for (const c of L.components) { c.x = Math.round(+c.x || 0); c.y = Math.round(+c.y || 0); } }],
  reverse: ['Reverse Contours', (L) => { L.paths = L.paths.map(reverseP); }],
  decompose: ['Decompose Components', (L, f, nm, m) => { if (!L.components.length) return; const comps = L.components; L.components = []; const ownN = f.flatPaths(nm, m).length; L.components = comps; const add = f.flatPaths(nm, m).slice(ownN).map((P) => JSON.parse(JSON.stringify(P))); L.paths = L.paths.concat(add); L.components = []; }],
};
// ---- Handbuch B130/D11: Update Metrics wirkt auf die gewählten Glyphen (Übersicht) bzw. die aktive Glyphe, im aktuellen Master;
// Alt beim Menüklick oder „Edit All Masters at Once“ = alle Master ----
let menuAlt = false;
export function takeMenuAlt() { const a = menuAlt; menuAlt = false; return a; }
export function updateMetricsFor(names, allM) {
  let n = 0; const ms = allM ? app.font.masters : [app.master];
  editFont('Update Metrics', (f) => { for (const m of ms) for (const nm of names) { if (!f.glyph(nm)) continue; for (const k of ['width', 'lsb', 'rsb']) { const kk = keyFor(f, nm, m, k); if (!kk) continue; const r = evalMetric(f, nm, m, k, kk.key); if (r && !isNaN(r.value)) { applyMetricValue(f, nm, m, k, r.value); n++; } } } });
  toast(n ? n + ' value(s) updated from metrics keys' + (allM ? ' in all masters.' : ' in ' + app.master + '.') : 'No metrics keys found (e.g. =n in the LSB field).', n ? 'ok' : 'info');
}
function wrapUpdateMetrics() {
  const c = cmdById.get('updateMetrics'); if (!c) return; const en0 = c.enabled;
  const names = () => { if (isFont()) return sel(); const t = curTab(); const nm = t && t.text ? t.text[t.active] : null; return nm && app.font.glyph(nm) ? [nm] : []; };
  c.enabled = () => (isFont() ? sel().length > 0 : !en0 || en0());
  c.run = () => { const a = menuAlt || !!app.settings.allMasters; menuAlt = false; updateMetricsFor(names(), a); };
  if (!cmdById.get('updateMetricsMasters')) cmd('updateMetricsMasters', '', 'Update Metrics for all Masters', '', () => updateMetricsFor(names(), true), { enabled: c.enabled, syn: 'metrics keys all masters' });
  /* Handbuch: „Update Metrics for all Masters“ (⌘⌥⌃M). Unter Windows fällt das Kürzel mit Update Metrics (Strg+Alt+M) zusammen → Alt-Klick im Menü oder Befehlssuche */
  cmd('updateMetricsMasters', '', 'Update Metrics for all Masters', '', () => updateMetricsFor(names(), true), { enabled: () => !c.enabled || c.enabled(), syn: 'metrics keys all masters' });
  for (const id of ['#menuPop', '#ctxMenu']) { const m = document.querySelector(id); if (m) m.addEventListener('click', (e) => { menuAlt = !!e.altKey; setTimeout(() => { menuAlt = false; }, 50); }, true); }
}
// ---- Übersicht: Ausrichten, Subtract/Intersect und Fit Curve auf die gewählten Glyphen (je Glyphe wie „alles gewählt“) ----
const conv = (P) => ({ pts: P.pts.map((q) => ({ a: q.a, l: q.l, r: q.r })) });
const back = (c) => ({ closed: true, pts: c.pts.map((q) => ({ a: q.a.map(r2), l: (q.l || q.a).map(r2), r: (q.r || q.a).map(r2), smooth: false })) });
function shapesOf(f, L, m) { const out = []; L.paths.forEach((P, i) => { const b = pathsBounds([P]); if (b) out.push({ kind: 'p', i, b }); });
  L.components.forEach((c, i) => { const b = pathsBounds(f.flatPaths(c.ref, f.masterOfKey ? f.masterOfKey(c.ref, m) || m : m).map((P) => transformPath(P, compMatrix(c)))); if (b) out.push({ kind: 'c', i, b }); }); return out; }
export function alignGlyphs(mode) {
  batch('Align', (L, f, nm, m) => { const sh = shapesOf(f, L, m); if (sh.length < 2) return; const U = { xMin: Math.min(...sh.map((s) => s.b.xMin)), xMax: Math.max(...sh.map((s) => s.b.xMax)), yMin: Math.min(...sh.map((s) => s.b.yMin)), yMax: Math.max(...sh.map((s) => s.b.yMax)) };
    for (const s of sh) { const b = s.b; let dx = 0, dy = 0;
      if (mode === 'left') dx = U.xMin - b.xMin; else if (mode === 'right') dx = U.xMax - b.xMax; else if (mode === 'cx') dx = (U.xMin + U.xMax) / 2 - (b.xMin + b.xMax) / 2;
      else if (mode === 'top') dy = U.yMax - b.yMax; else if (mode === 'bottom') dy = U.yMin - b.yMin; else if (mode === 'cy') dy = (U.yMin + U.yMax) / 2 - (b.yMin + b.yMax) / 2;
      if (s.kind === 'p') { for (const q of L.paths[s.i].pts) for (const k of ['a', 'l', 'r']) q[k] = [r2(q[k][0] + dx), r2(q[k][1] + dy)]; } else { const c = L.components[s.i]; c.x = r2((+c.x || 0) + dx); c.y = r2((+c.y || 0) + dy); } } });
}
export function pathOpGlyphs(kind) {
  batch(kind === 'subtract' ? 'Subtract' : 'Intersect', (L) => { const closed = L.paths.map((P, i) => [P, i]).filter(([P]) => P.closed); if (closed.length < 2) return; const [mask, mi] = closed[closed.length - 1];
    const base = closed.filter(([, i]) => i !== mi).map(([P]) => P), open = L.paths.filter((P) => !P.closed); const fn = kind === 'subtract' ? subtractContours : intersectContours;
    L.paths = fn(base.map(conv), [conv(mask)]).map(back).concat(open); });
}
export function fitGlyphs(pc) { batch('Fit Curve', (L) => { L.paths = L.paths.map((P) => ({ ...P, pts: fitCurve(P.pts, P.closed, null, pc).pts })); }); }
function wrapOverviewTools() {
  const wrap = (id, run) => { const x = cmdById.get(id); if (!x) return; const en = x.enabled, r0 = x.run; x.enabled = () => (isFont() ? sel().length > 0 : (en ? en() : true)); x.run = (...a) => (isFont() ? run() : r0(...a)); };
  for (const [id, mode] of [['alignLeft', 'left'], ['alignCenterX', 'cx'], ['alignRight', 'right'], ['alignTop', 'top'], ['alignCenterY', 'cy'], ['alignBottom', 'bottom']]) wrap(id, () => alignGlyphs(mode));
  wrap('pathSubtract', () => pathOpGlyphs('subtract')); wrap('pathIntersect', () => pathOpGlyphs('intersect'));
  import('./main.js').then((M) => { for (let i = 1; i <= 8; i++) wrap('fitCurve' + i, () => { const [lo, hi] = M.fitRange(); fitGlyphs(lo + (hi - lo) * (i - 1) / 7); }); });
}
/* Handbuch B149: Balance auch in der Übersicht – auf alle Kurven der gewählten Glyphen (aktiver Master bzw. alle Master); Fit Curve übernimmt wrapOverviewTools */
function curveBatch(label, fn) { const ns = sel(); if (!ns.length) return toast('Select glyphs in the grid first.', 'info'); let n = 0;
  editFont(label, (f) => { for (const nm of ns) for (const m of masters()) { const L = f.layer(nm, m); if (!L) continue; for (const P of L.paths) { const r = fn(P.pts, P.closed, null); n += r.changed; r.pts.forEach((q, k) => { P.pts[k].l = q.l.map(Math.round); P.pts[k].r = q.r.map(Math.round); }); } } });
  toast(label + ': ' + n + ' curve segment(s) in ' + ns.length + ' glyph(s).', 'ok', 2500); }
function wrapCurveCmds() {
  const wrap = (id, run) => { const c = cmdById.get(id); if (!c || c.fvWrapped) return; const r0 = c.run, e0 = c.enabled; c.run = (...a) => (isFontTab() ? run() : r0(...a)); c.enabled = () => (isFontTab() ? sel().length > 0 : (e0 ? e0() : true)); c.fvWrapped = true; };
  wrap('balanceHandles', () => curveBatch('Balance Handles', (pts, cl, s) => balanceHandles(pts, cl, s)));
}
const isFontTab = () => { const t = curTab(); return t && t.type === 'font'; };
export function initFontPal() { wrapCurveCmds();
  wrapUpdateMetrics();
  setTimeout(wrapOverviewTools, 0);
  // Palette in die gerade sichtbare Ansicht hängen (sie steht im Edit-Bereich)
  const sb = document.getElementById('sidebar'), grip = document.getElementById('sideGrip'); if (!sb) return; const home = sb.parentNode;
  const place = () => { const fv = document.getElementById('fontView'); const want = isFont() ? fv : home; if (want && sb.parentNode !== want) { if (grip) want.appendChild(grip); want.appendChild(sb); } };
  onChange(place); setTimeout(place, 0);
  /* Bedien-Abgleich T11/T14/P-L03: Palette folgt der Auswahl im Raster sofort (Maus und Tastatur) */
  let selT = 0; window.addEventListener('ff-fontsel', () => { if (!isFont() || sb.hidden) return; cancelAnimationFrame(selT); selT = requestAnimationFrame(() => changed('fontsel')); });
  sb.addEventListener('click', (e) => { if (!isFont()) return; const ey = e.target.closest('[data-fleye]'); const g = app.font.glyph(sel()[0]);
    if (ey && g) { e.stopPropagation(); const k = ey.dataset.fleye; editFont('Layer Visibility', (f) => { const L = f.glyph(g.name).layers[k]; if (L) { if (L.visible) delete L.visible; else L.visible = true; } }); return; }
    { const fb = e.target.closest('[data-flact]'); if (fb) { e.stopPropagation(); if (!fb.disabled) flAction(fb.dataset.flact, fb); return; } }
    const r = e.target.closest('[data-flkey]'); if (!r || !g) return; const k = r.dataset.flkey; flSel = app.font.masters.includes(k) ? null : k; const m = app.font.masters.includes(k) ? k : (g.layers[k] && g.layers[k].meta && g.layers[k].meta.master);
    const i = app.font.masters.indexOf(m); if (i >= 0) { const c = cmdById.get('master' + (i + 1)); if (c) c.run(); else { app.master = m; changed('master'); } }
    if (!app.font.masters.includes(k)) changed('sel'); });
  document.addEventListener('change', (e) => { if (e.target && e.target.id === 'fpAll') { app.settings.fpAllMasters = e.target.checked; changed('sel'); } }, true);
  setTimeout(() => {
    for (const id of ['flipH', 'flipV', 'rotL', 'rotR', 'scaleSel', 'rotateSel', 'scaleDown', 'scaleUp', 'rotCcw', 'rotCw', 'slantLeft', 'slantRight', 'slantDown', 'slantUp']) { const x = cmdById.get(id); if (!x) continue; const en = x.enabled; x.enabled = () => (isFont() ? sel().length > 0 : (en ? en() : true)); }
    for (const id of Object.keys(BATCH).concat(['pathUnion'])) { const x = cmdById.get(id); if (!x) continue; const en = x.enabled, run = x.run; const [label, fn] = BATCH[id === 'pathUnion' ? 'removeOverlap' : id];
      x.enabled = () => (isFont() ? sel().length > 0 : (en ? en() : true)); x.run = (...a) => (isFont() ? batch(id === 'pathUnion' ? 'Union' : label, fn) : run(...a)); }
  }, 0);
}
