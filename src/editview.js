// Ductus – Bearbeitungsansicht: Textzeile mit Glyphen, aktive Glyphe als Umriss mit Punkten
import { drawTTView } from './ttview.js';
import { guideShown } from './guidescope.js';
import { openComponentInLine } from './compnav.js';
import { mirrorRTL, vertLayout, vertCaret, vertCaretIndex, drawMarkCloud, drawCJKGrid, drawShoulder, cpOf } from './scripts.js';
import { withStrokes, hasStroke, freePens, freePenPos } from './monoline.js';
import { colorStack, paintContour } from './colorfont.js';
import { drawPSHints } from './hinting.js';
import { app, changed, onChange, curTab, activeGlyphName, activeLayer, activeKey, tabKey, editLayer, layerStruct, snapshotLayer, recordLayer, editFont, toast, runCmd, hooks, saveSettings } from './app.js';
import { pathsBounds, kernValue, clone, bezPt } from './model.js';
import { zonesOf } from './glyphsio.js';
import { mcCss, masterParamCss } from './ttformat.js';
import { measureAt, edgesOf } from '../engine/stems.js';
import { EXTRA_TOOLS, toolDown, toolMove, toolUp, drawToolOverlay } from './tools.js';
import { sub, add, mul, len, same, round, segOf, segCount, nearestOnSeg, insertNode, tracePath, lerp, isLine, specialTs, lineToCurve } from './geom.js';
import { evalMetric, shownKey, staleSides } from './metrics.js';
import { peMove } from '../engine/pointedit.js';
import { drawCompatLines , drawCompatBar } from './compat.js';
import { drawPartsOverlay, partAt } from './parts.js';
import { compColor, drawCompPlaceholder, placeholderRect, isCircular , compSnap, compSnapOff, isAutoAligned } from './compview.js';
import { alignLayer, isOffsetKey } from './autoalign.js';
import { gridStep, nameAt, PH } from './textline.js';
// Hooks for drawing and pointer handling from other modules (editextras.js: images, annotations, guides, kerning marks, rulers)
export const evHooks = { activeUnder: [], activeOver: [], over: [], top: [] };
const runHooks = (a, ...x) => { for (const f of a) try { f(...x); } catch (e) { console.error(e); } };
import { drawMarkPreview } from './anchors.js';
import { drawPathExtras } from './patherrors.js';
import { quadHidden } from './quadratic.js';
import { joinDraggedEnd } from './penextras.js';
import { starPath, g2Snap, drawG2Target } from './g2.js';

let cv, ctx, wrap, dpr = 1, W = 0, H = 0;
const ui = { hover: null, drag: null, space: false, spaceUsed: false, mouse: null, caretOn: true, slash: null };

export const MASTER_COLORS = ['#2f6fdf', '#e0573b', '#1a9e75', '#9b51e0', '#c98a00', '#0aa1c4', '#d14f9a', '#5b6b7f'];
const SHAPE_TINTS = ['rgba(120,190,90,0.16)', 'rgba(80,160,210,0.16)', 'rgba(230,170,60,0.16)', 'rgba(180,110,210,0.16)', 'rgba(220,100,120,0.16)', 'rgba(60,180,170,0.16)'];
export const COLOR_HEX = { rot: '#e5484d', orange: '#f08c2e', braun: '#9a6b3f', gelb: '#e8c547', 'hellgrün': '#8fd16a', 'grün': '#2f9e44', hellblau: '#6cc4f0', blau: '#2f6fdf', lila: '#8e5cd9', pink: '#e05fb5', grau: '#96aed7', dunkelgrau: '#555555' };
export function masterColor(i) { const pm = ((app.font && app.font.project.masters) || [])[i]; return (pm && (masterParamCss(app.font.project, pm, 'Master Stroke Color') || mcCss(pm.masterColor))) || MASTER_COLORS[i % MASTER_COLORS.length]; } /* Glyphs-Parameter Master Color */
const inkOf = () => { const P = app.font && app.font.project; const pm = P && (P.masters || [])[Math.max(0, app.font.masters.indexOf(app.master))]; return (pm && mcCss(pm.masterColor)) || C.inactive; };
const C = {
  bg: '#ffffff', ink: '#17171a', inactive: '#17171a', outline: '#2a2a30', fillActive: 'rgba(40,80,150,0.07)',
  metric: '#cdd3dd', metricText: '#7c828d', zone: 'rgba(47,111,223,0.07)', glyphBox: 'rgba(47,111,223,0.035)',
  node: '#2f6fdf', nodeSmooth: '#1a9e75', handle: '#8f96a3', handleLine: '#b8bec8', sel: '#2f6fdf', anchor: '#e0573b',
  comp: 'rgba(110,112,125,0.38)', compSel: 'rgba(47,111,223,0.30)', band: 'rgba(47,111,223,0.10)', bandLine: 'rgba(47,111,223,0.6)', caret: '#2f6fdf', bgLayer: '#e0573b', zoneHex: '#2f6fdf',
};
const C0 = Object.assign({}, C);
/* Zeichenfarben aus den Einstellungen (Settings › Appearance › Colors, wie Glyphs) */
function applyDrawColors() { const dc = app.settings.drawColors || {}; Object.assign(C, C0); for (const k of ['bg', 'node', 'nodeSmooth', 'anchor', 'bgLayer', 'ink']) if (dc[k]) C[k] = dc[k];
  if (dc.ink) { C.inactive = dc.ink; C.outline = dc.ink; }
  if (dc.zone) { const h = dc.zone.replace('#', ''); const n = parseInt(h, 16); C.zone = 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',0.09)'; } }
export const DRAW_COLOR_DEFAULTS = { bg: C0.bg, ink: C0.ink, node: C0.node, nodeSmooth: C0.nodeSmooth, anchor: C0.anchor, zone: C0.zoneHex, bgLayer: C0.bgLayer };

function itemKey(it) { return tabKey(curTab(), it.i) || app.master; }
export function initEditView() {
  wrap = document.getElementById('editWrap'); cv = document.getElementById('editCanvas'); ctx = cv.getContext('2d');
  new ResizeObserver(() => resize()).observe(wrap);
  cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
  // Umschalt/Alt mitten im Ziehen: sofort neu anwenden, damit Griff/Punkt ohne Mausbewegung hinspringt (wie Glyphs)
  const modKey = (e) => { if (!ui.drag || !ui.lastMoveEv || !['Shift', 'Alt', 'Control'].includes(e.key)) return; const o = ui.lastMoveEv; onMove({ clientX: o.clientX, clientY: o.clientY, shiftKey: e.shiftKey, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey }); if (e.key === 'Alt') e.preventDefault(); };
  window.addEventListener('keydown', modKey, true); window.addEventListener('keyup', modKey, true);
  cv.addEventListener('dblclick', onDbl);
  cv.addEventListener('wheel', onWheel, { passive: false });
  cv.addEventListener('contextmenu', (e) => { e.preventDefault(); const p = local(e); ui.ctxPoint = snap(p); const h = hit(p); const L = activeLayer();
    /* wie Glyphs: Rechtsklick auf ein Segment wählt das Segment (beide Endpunkte), auf die Fläche eines Pfads den ganzen Pfad – dann erscheinen die Pfadbefehle */
    const keys = !h ? [] : h.type === 'seg' && L && L.paths[h.ci] ? [h.i, (h.i + 1) % L.paths[h.ci].pts.length].map((i) => 'n:' + h.ci + ':' + i) : h.type === 'path' && L && L.paths[h.ci] ? L.paths[h.ci].pts.map((_, i) => 'n:' + h.ci + ':' + i) : [selKey(h)].filter(Boolean);
    if (keys.length && !keys.every((k) => app.sel.has(k))) { app.sel.clear(); for (const k of keys) app.sel.add(k); } else if (h && !keys.length) app.sel.clear(); changed('sel'); window.dispatchEvent(new CustomEvent('ff-context', { detail: { x: e.clientX, y: e.clientY, where: 'edit', hit: h, alt: e.altKey } })); });
  cv.addEventListener('pointerleave', () => { ui.mouse = null; if (app.tool === 'draw') draw(); });
  onChange(() => { if (isVisible()) draw(); });
  setInterval(() => { if (app.tool === 'text' && isVisible()) { ui.caretOn = !ui.caretOn; draw(); } }, 530);
  // Maße unter der Glyphe
  for (const k of ['lsb', 'width', 'rsb']) {
    const inp = document.getElementById('mb_' + k);
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { inp.blur(); } if (e.key === 'Escape') { inp.value = ''; inp.blur(); } });
    inp.addEventListener('change', () => { setMetric(k, inp.value); });
    inp.addEventListener('focus', () => inp.select()); inp.addEventListener('blur', () => setTimeout(draw, 0)); // danach „Schlüssel (Ergebnis)“ zeigen
  }
}
export const isVisible = () => curTab() && curTab().type === 'edit';

function resize() {
  dpr = window.devicePixelRatio || 1; W = wrap.clientWidth; H = wrap.clientHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const t = curTab(); if (t && t.type === 'edit' && !t.view) fitView(t);
  draw();
}

// ---------- Anordnung der Textzeile ----------
const P = () => app.font.project;
export function lineHeight() { const v = cpOf('EditView Line Height'); if (v > 0) return v; /* Glyphs-Parameter (Master oder Schrift) */ const p = P(); return Math.max(1200, (p.ascender - p.descender) * 1.25); }
export function layout(t) {
  const items = []; let x = 0, y = 0, prev = null, ls = 0; const TW = (+app.settings.textWidth || 0) * ((+app.font.project.unitsPerEm || 1000) / 1000);
  for (let i = 0; i < t.text.length; i++) {
    const n = nameAt(t, i); if (n === null) continue; // part of a ligature (Features button)
    if (n === '\n') { items.push({ i, nl: true, x, y, w: 0 }); x = 0; y -= lineHeight(); prev = null; ls = items.length; continue; }
    const g = app.font.glyph(n);
    const w = g ? (app.font.layer(n, tabKey(t, i) || app.master) || app.font.layer(n, app.master)).width : 500;
    const k = prev && g && t.kern !== false ? kernValue(app.font, prev, n, app.master, !!t.rtl && !t.vertical) : 0;
    x += k;
    /* Textbreite wie Glyphs (Einstellung in 1/1000 em, 0 = kein Umbruch): Umbruch nach dem letzten Leerzeichen der Zeile */
    if (TW > 0 && x + w > TW && x > 0) { let j = items.length - 1; while (j >= ls && items[j].name !== 'space') j--;
      if (j >= ls && j < items.length - 1) { const mv = items.splice(j + 1); y -= lineHeight(); let nx = 0; for (const m of mv) { if (nx === 0) m.kern = 0; m.x = nx + (nx === 0 ? 0 : m.kern); m.y = y; nx = m.x + m.w; items.push(m); } x = nx + k; ls = items.length - mv.length; }
      else if (j < ls) { x = 0; y -= lineHeight(); ls = items.length; } }
    items.push({ i, name: n, x, y, w, kern: x === 0 ? 0 : k, missing: !g, ph: t.text[i] === PH });
    x += w; prev = g ? n : null;
  }
  items.end = { x, y };
  if (t.rtl && !t.vertical) cursiveRTL(t, items);
  return t.vertical ? vertLayout(items, (it) => tabKey(t, it.i) || app.master) : t.rtl ? mirrorRTL(items) : items; /* senkrecht: scripts.js */
}

/* Handbuch A177/A310 „Cursive Attachment“: bei Rechts-nach-links-Satz hängt der „entry“-Anker einer Glyphe am „exit“-Anker der
   (logisch) vorigen. Hier in logischen Koordinaten vor dem Spiegeln: sichtbare Lage = -(x + w) + Anker-x. */
function cursiveRTL(t, items) {
  const anc = (it, nm) => { const L = app.font.layer(it.name, tabKey(t, it.i) || app.master) || app.font.layer(it.name, app.master); return L && (L.anchors || []).find((a) => a.name === nm || a.name === '#' + nm); };
  for (let k = 1; k < items.length; k++) { const A = items[k - 1], B = items[k]; if (A.nl || B.nl || A.missing || B.missing) continue;
    const ex = anc(A, 'exit'), en = anc(B, 'entry'); if (!ex || !en) continue;
    const want = A.x + A.w - ex.x - B.w + en.x; const dx = want - B.x; const dy = (A.cy || 0) + ex.y - en.y;
    for (let j = k; j < items.length && !items[j].nl; j++) items[j].x += dx;
    if (dy) { B.cy = dy; B.y += dy; } } /* B.y enthält die Verschiebung nach oben/unten (cy) */
  const last = items[items.length - 1]; if (last && !last.nl) items.end.x = last.x + last.w;
}

// Ansicht: s = Pixel pro Einheit, ox/oy = Bildschirmposition des Ursprungs
export function fitView(t, keepScale) {
  if (!W || !H) return;
  const p = P(); const hgt = p.ascender - p.descender;
  const Hh = H - (app.settings.infoBox && !app.settings.preview ? 160 : 0); // room for the info panel at the bottom
  const s = keepScale && t.view ? t.view.s : Math.min(1.2, (Hh * 0.72) / hgt);
  const items = layout(t); const a = items.find((it) => it.i === t.active) || items[0] || { x: 0, y: 0, w: 600 };
  t.view = { s, ox: W / 2 - (a.x + a.w / 2) * s, oy: Hh / 2 + ((p.ascender + p.descender) / 2 - a.y) * s };
}
const V = () => curTab().view;
function activeItem() { const t = curTab(); return layout(t).find((it) => it.i === t.active && !it.nl); }
// Bildschirm ↔ Glyphen-Koordinaten (bezogen auf die aktive Glyphe)
function toScreen(p, it) { const v = V(); return [v.ox + (p[0] + it.x) * v.s, v.oy - (p[1] + it.y) * v.s]; }
function local(e) { const r = cv.getBoundingClientRect(); const v = V(); const it = activeItem() || { x: 0, y: 0 }; const sx = e.clientX - r.left, sy = e.clientY - r.top; return [(sx - v.ox) / v.s - it.x, (v.oy - sy) / v.s - it.y]; }
function world(e) { const r = cv.getBoundingClientRect(); const v = V(); return [(e.clientX - r.left - v.ox) / v.s, (v.oy - (e.clientY - r.top)) / v.s]; }

// ---------- Zeichnen ----------
export function draw() {
  if (!ctx || !isVisible()) return;
  const t = curTab(); if (!t.view) fitView(t); if (!t.view) return;
  const v = t.view, p = P();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  applyDrawColors(); { const P = app.font && app.font.project; const pm = P && (P.masters || [])[Math.max(0, app.font.masters.indexOf(app.master))]; ctx.fillStyle = (pm && masterParamCss(P, pm, 'Master Background Color')) || C.bg; } /* Master Background Color */ ctx.fillRect(0, 0, W, H);
  guidesFollowWidth();
  const items = layout(t); const act = items.find((it) => it.i === t.active && !it.nl);
  const preview = ui.space || app.tool === 'text' && false;
  // Grid: visible when zoomed in far enough (spacing from Font Info › Other › Grid Spacing)
  const gs = +p.gridSpacing || 0; const gsub = gridStep();
  if (gsub && gsub < gs && !preview && app.settings.showGrid !== false && gsub * v.s >= 8) { // subdivision: lighter lines
    const step = gsub * v.s; const x0 = v.ox % step, y0 = v.oy % step; ctx.beginPath();
    for (let x = x0; x < W; x += step) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, H); }
    for (let y = y0; y < H; y += step) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(W, Math.round(y) + 0.5); }
    ctx.strokeStyle = 'rgba(47,111,223,0.05)'; ctx.lineWidth = 1; ctx.stroke();
  }
  if (gs && !preview && app.settings.showGrid !== false && gs * v.s >= 6) {
    const step = gs * v.s; const x0 = v.ox % step, y0 = v.oy % step; ctx.beginPath();
    for (let x = x0; x < W; x += step) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, H); }
    for (let y = y0; y < H; y += step) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(W, Math.round(y) + 0.5); }
    ctx.strokeStyle = 'rgba(0,0,0,' + Math.min(0.07, 0.012 * step / 6) + ')'; ctx.lineWidth = 1; ctx.stroke();
  }
  // Metriklinien (über die ganze Breite, an der aktiven Zeile)
  const lineY = act ? act.y : 0;
  const mlines = app.settings.showMetrics === false ? [] : metricLines(); /* View › Show Metrics (Strg+Umschalt+M): Linien, Zonen und Namen aus */
  ctx.lineWidth = 1;
  for (const m of preview ? [] : mlines) { // Leertaste: Vorschau ohne Linien
    const y = Math.round(v.oy - (m.y + lineY) * v.s) + 0.5;
    // like Glyphs: lines and zones only across the active glyph (whole line when there is no active glyph)
    const x0 = act && !preview ? Math.round(v.ox + act.x * v.s) : 0, x1 = act && !preview ? Math.round(v.ox + (act.x + act.w) * v.s) : W;
    if (m.over) { const y2 = v.oy - (m.y + m.over + lineY) * v.s; ctx.fillStyle = C.zone; ctx.fillRect(x0, Math.min(y, y2), x1 - x0, Math.abs(y2 - y)); }
    const hot = ui.drag && ui.drag.magY === m.y; // eingerastet: Linie kräftig blau
    ctx.strokeStyle = hot ? 'rgba(47,111,223,0.95)' : C.metric; ctx.lineWidth = hot ? 2 : 1; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); ctx.lineWidth = 1;
    if (m.over && ui.drag && ui.drag.magY === m.y + m.over) { const y3 = Math.round(v.oy - (m.y + m.over + lineY) * v.s) + 0.5; ctx.strokeStyle = 'rgba(47,111,223,0.95)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, y3); ctx.lineTo(x1, y3); ctx.stroke(); ctx.lineWidth = 1; }
  }
  // Glyphen
  for (const it of items) {
    if (it.nl) continue;
    const T = (q) => [v.ox + (q[0] + it.x) * v.s, v.oy - (q[1] + it.y) * v.s];
    if (it.x * v.s + v.ox > W + 50 || (it.x + it.w) * v.s + v.ox < -50) continue;
    if (it.missing) { drawMissing(it, T); continue; }
    const isAct = act && it.i === act.i && !preview;
    if (!preview) drawCompatBar(ctx, it.name, T); /* roter Balken bei nicht kompatiblen Mastern (compat.js) */
    if (isAct && !/^(text|hand|zoom)$/.test(app.tool)) drawActive(it, T); /* Handbuch: mit Text, Hand und Zoom ist auch die aktuelle Glyphe gefüllt */
    else {
      const fp = app.font.flatPaths(it.name, itemKey(it));
      if (!fp.length) { drawGhost(it, T); continue; }
      ctx.beginPath(); for (const Pp of fp) tracePath(ctx, Pp, T);
      if (app.settings.fillPreview === false) { ctx.strokeStyle = '#333942'; ctx.lineWidth = 1; ctx.stroke(); } else { ctx.fillStyle = inkOf(); ctx.fill('nonzero'); }
    }
    if (!preview) overBar(it, T);
  }
  runHooks(evHooks.over, ctx, { t, v, items, act, preview, W, H });
  // Metric names
  if (act && !preview && app.settings.showMetricNames !== false) {
    ctx.font = '11px ' + UI_FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const lx = v.ox + (act.x + act.w) * v.s + 6; // names right of the glyph, like Glyphs (plus the value)
    for (const m of mlines) { const y = v.oy - (m.y + lineY) * v.s; const tx = m.label + ' ' + m.y; const w = ctx.measureText(tx).width; ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(lx - 2, y - 8, w + 6, 16); ctx.fillStyle = C.metricText; ctx.fillText(tx, lx + 1, y); }
  }
  /* Zeilenende am Cursor: graues ¶ wie Glyphs */
  if (app.tool === 'text' && t.text[t.cursor ?? t.text.length] === '\n') { const c = caretPos(t, items); ctx.fillStyle = 'rgba(120,130,150,0.7)'; ctx.font = Math.max(12, Math.round((p.xHeight || 500) * v.s * 0.9)) + 'px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText('\u00b6', v.ox + c.x * v.s + 4, v.oy - c.y * v.s); }
  /* Textauswahl im Text-Werkzeug (Umschalt+Pfeil, Strg+A, Umschalt-Klick): blau hinterlegt wie in Glyphs */
  { const rg = app.tool === 'text' && textRange(t); if (rg) { ctx.fillStyle = 'rgba(47,111,223,0.14)';
    for (const it of items) if (!it.nl && it.i >= rg[0] && it.i < rg[1]) { const x0 = v.ox + it.x * v.s, x1 = v.ox + (it.x + it.w) * v.s; ctx.fillRect(x0, v.oy - (it.y + p.ascender) * v.s, x1 - x0, (p.ascender - p.descender) * v.s); } } }
  // Schreibmarke
  if (app.tool === 'text' && ui.caretOn) {
    const c = caretPos(t, items); ctx.strokeStyle = C.caret; ctx.lineWidth = 1.5;
    if (items.vertical) { const vc = vertCaret(items, t.cursor ?? t.text.length); const y = v.oy - vc.top * v.s; ctx.beginPath(); ctx.moveTo(v.ox + vc.x0 * v.s, y); ctx.lineTo(v.ox + vc.x1 * v.s, y); ctx.stroke(); } else {
    const x = v.ox + c.x * v.s; ctx.beginPath(); ctx.moveTo(x, v.oy - (c.y + p.ascender) * v.s); ctx.lineTo(x, v.oy - (c.y + p.descender) * v.s); ctx.stroke();
    const nx = items.find((x2) => x2.i === t.cursor && !x2.nl); const pv = items.find((x2) => x2.i === t.cursor - 1 && !x2.nl);
    if (nx && pv && !nx.missing && !pv.missing) { const kv = nx.kern || 0; const lbl = 'Kerning ' + (kv > 0 ? '+' : '') + fmt(kv); ctx.font = '11px ' + UI_FONT; const w = ctx.measureText(lbl).width + 10; const yy = v.oy - (c.y + p.descender) * v.s + 6; ctx.fillStyle = kv ? '#fbefd9' : '#e7edf9'; ctx.fillRect(x - w / 2, yy, w, 18); ctx.fillStyle = kv ? '#8a5a12' : C.metricText; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(lbl, x, yy + 9); } }
  }
  // Auswahlrahmen
  if (ui.drag && ui.drag.kind === 'zoomrect') { const a = ui.drag.start, b = ui.drag.cur; if (Math.abs(b[0] - a[0]) > 5 || Math.abs(b[1] - a[1]) > 5) { ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(47,111,223,0.9)'; ctx.lineWidth = 1; ctx.strokeRect(Math.round(Math.min(a[0], b[0])) + 0.5, Math.round(Math.min(a[1], b[1])) + 0.5, Math.round(Math.abs(b[0] - a[0])), Math.round(Math.abs(b[1] - a[1]))); ctx.setLineDash([]); } }
  if (ui.drag && ui.drag.kind === 'band' && ui.drag.cur && ui.drag.lassoS) {
    ctx.fillStyle = C.band; ctx.strokeStyle = C.bandLine; ctx.lineWidth = 1; ctx.beginPath(); ui.drag.lassoS.forEach((q, k) => (k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (ui.drag && ui.drag.kind === 'band' && ui.drag.cur) {
    const a = ui.drag.startS, b = ui.drag.curS; ctx.fillStyle = C.band; ctx.strokeStyle = C.bandLine; ctx.lineWidth = 1;
    if (ui.drag.slant) { const t = ui.drag.slant, hs = b[1] - a[1], off = -hs * t, w = b[0] - a[0] - off; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(a[0] + w, a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(a[0] + off, b[1]); ctx.closePath(); ctx.fill(); ctx.stroke(); } else {
    ctx.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    ctx.strokeRect(Math.min(a[0], b[0]) + 0.5, Math.min(a[1], b[1]) + 0.5, Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); }
  }
  if (app.bgEdit && act) { ctx.font = '600 12px ' + UI_FONT; const tx = 'Editing Background  ·  Ctrl+B to go back'; const w = ctx.measureText(tx).width + 20; ctx.fillStyle = '#e0573b'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(W / 2 - w / 2, 10, w, 26, 13) : ctx.rect(W / 2 - w / 2, 10, w, 26); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tx, W / 2, 23); }
  if (act && !preview) drawToolOverlay(ctx, (q) => toScreen(q, act), v.s);
  if (act && !preview && app.settings.showStems && ui.mouse && !ui.drag) drawStem(act);
  runHooks(evHooks.top, ctx, { t, v, items, act, preview, W, H });
  placeMetricBox(act, preview);
  window.dispatchEvent(new CustomEvent('ff-drawn'));
}
const UI_FONT = 'system-ui, "Segoe UI", sans-serif';
// Show Stem Thickness: thickness across the outline under the mouse (shortest way to the other side)
let stemCache = null;
function drawStem(act) {
  const L = activeLayer(); if (!L) return; const key = JSON.stringify(L.paths) + app.master;
  if (!stemCache || stemCache.key !== key) stemCache = { key, edges: edgesOf(app.font.flatPaths(act.name, activeKey()).filter((P) => P.closed !== false)) };
  const r = measureAt(null, (ui.mouseRaw || ui.mouse)[0], (ui.mouseRaw || ui.mouse)[1], { edges: stemCache.edges, maxDist: 40 / V().s }); if (!r.n) return;
  const a = toScreen(r.n.p, act), b = toScreen(r.n.q, act);
  ctx.strokeStyle = '#1a9e75'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  for (const q of [a, b]) { ctx.beginPath(); ctx.arc(q[0], q[1], 2.5, 0, Math.PI * 2); ctx.fillStyle = '#1a9e75'; ctx.fill(); }
  const M = (P().masters || []).find((x) => x.name === app.master) || {}; const dims = Object.values(M.dims || {}); const w = Math.round(r.n.w);
  const hitDim = dims.some((d) => Math.abs(d - w) <= 1); // matches a Dimensions value → highlighted (Ductus addition)
  const tx = String(w) + (hitDim ? ' ✓' : ''); ctx.font = '600 12px ' + UI_FONT; const tw = ctx.measureText(tx).width + 10; const mx = (a[0] + b[0]) / 2 + 8, my = (a[1] + b[1]) / 2 - 22;
  ctx.fillStyle = hitDim ? '#d9f2e8' : '#dde8fa'; ctx.fillRect(mx, my, tw, 18); ctx.fillStyle = hitDim ? '#1a6a45' : '#1f4fae'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(tx, mx + 5, my + 9);
}

/* Hilfslinien mit Bezug „rechter Rand“ / „beide Ränder“ wandern mit, wenn sich die Breite ändert (wie Glyphs) */
const lastW = new WeakMap();
function guidesFollowWidth() {
  const L = activeLayer(); if (!L || !L.guides || !L.guides.length) return; const w0 = lastW.get(L); lastW.set(L, L.width);
  if (w0 == null || w0 === L.width) return; const dw = L.width - w0;
  for (const g of L.guides) if (g.align === 'right') g.x = Math.round((g.x + dw) * 100) / 100; else if (g.align === 'center') g.x = Math.round((g.x + dw / 2) * 100) / 100;
}
export function anchorShape(an, ml) {
  const y = Math.round(an.y * 100) / 100;
  if (ml.some((m) => Math.abs(m.y - y) < 0.005)) return 'diamond';
  if (ml.some((m) => m.over && ((m.over > 0 && y > m.y && y <= m.y + m.over) || (m.over < 0 && y < m.y && y >= m.y + m.over)))) return 'square';
  return 'circle';
}
function metricLines() {
  const p = P(); const m = (p.masters || []).find((x) => x.name === app.master) || {};
  const ov = +p.overshoot || 0;
  const v = (k) => (m[k] != null ? +m[k] : +p[k]);
  const z = zonesOf(p, app.master);
  const out = [{ label: 'Ascender', y: v('ascender'), over: z.ascender }, { label: 'Cap Height', y: v('capHeight'), over: z.capHeight }, { label: 'x-Height', y: v('xHeight'), over: z.xHeight }, { label: 'Baseline', y: 0, over: z.baseline }, { label: 'Descender', y: v('descender'), over: z.descender }];
  return (hooks.metricLines ? hooks.metricLines(out, m, activeGlyphName()) : out).filter((x) => !isNaN(x.y)); /* weitere Metriken (extrametrics.js) */
}

// Farbmarkierung wie Glyphs: farbige Leiste über der Glyphe (Breite der Glyphe, oberhalb der Oberlänge)
function overBar(it, T) {
  const g = app.font.glyph(it.name); const col = g && g.extra && g.extra.color; if (!col) return; const hex = (COLOR_HEX[col] || ''); if (!hex) return;
  const p = P(); const L = app.font.layer(it.name, itemKey(it)) || app.font.layer(it.name, app.master); const a = T([0, p.ascender]), c = T([L.width, p.ascender]);
  ctx.fillStyle = hex; ctx.globalAlpha = 0.75; ctx.fillRect(a[0], a[1] - 9, c[0] - a[0], 6); ctx.globalAlpha = 1;
}
function drawMissing(it, T) {
  const p = P(); const a = T([0, p.ascender]), b = T([it.w, p.descender]);
  ctx.setLineDash([4, 4]); ctx.strokeStyle = '#bbc1cc'; ctx.lineWidth = 1; ctx.strokeRect(a[0] + 0.5, a[1] + 0.5, b[0] - a[0], b[1] - a[1]); ctx.setLineDash([]);
  ctx.fillStyle = '#a5abb6'; ctx.font = Math.max(9, Math.min(13, (b[0] - a[0]) / 6)) + 'px ' + UI_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(it.name, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
}

// Leere Glyphe: Zeichen blass andeuten (Hilfe zum Erkennen, wird nicht exportiert)
function drawGhost(it, T) {
  const g = app.font.glyph(it.name); if (!g || g.unicode == null || g.unicode <= 32) return;
  const p = P(); const a = T([it.w / 2, 0]); const hpx = (T([0, 0])[1] - T([0, p.capHeight])[1]);
  ctx.fillStyle = '#d8dee8'; ctx.font = Math.round(hpx * 1.38) + 'px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  withSlant(ctx, a[0], a[1], () => { try { ctx.fillText(String.fromCodePoint(g.unicode), a[0], a[1]); } catch (e) { /* */ } });
}
function drawActive(it, T) {
  const LF = app.font.layer(it.name, activeKey()) || app.font.layer(it.name, app.master); const L = activeLayer() || LF; const p = P(); const v = V();
  // Glyphenkasten
  const a = T([0, p.ascender]), b = T([LF.width, p.descender]);
  if (app.settings.showMetrics === false) { /* Show Metrics aus: auch keine Seitenlinien */ } else if (italicAngle()) drawItalicFrame(ctx, T, LF.width, p.ascender, p.descender, C.glyphBox); else { // kursiv: schräger Rahmen (nodeview.js)
  ctx.fillStyle = C.glyphBox; ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
  ctx.strokeStyle = '#bbc1cc'; ctx.lineWidth = 1; ctx.beginPath();
  for (const x of [a[0], b[0]]) { ctx.moveTo(Math.round(x) + 0.5, a[1]); ctx.lineTo(Math.round(x) + 0.5, b[1]); } ctx.stroke(); }
  runHooks(evHooks.activeUnder, ctx, it, T, L);
  if (!L.paths.length && !L.components.length) drawGhost(it, T);
  // Hintergrund bzw. Vordergrund als Hilfe dahinter
  if (app.bgEdit) { ctx.beginPath(); for (const Pp of app.font.flatPaths(it.name, activeKey())) tracePath(ctx, Pp, T); ctx.fillStyle = 'rgba(40,80,150,0.13)'; ctx.fill('nonzero'); }
  else if (LF.background && LF.background.paths.length && app.settings.showBackground !== false) { ctx.beginPath(); for (const Pp of LF.background.paths) tracePath(ctx, Pp, T); ctx.globalAlpha = 0.06; ctx.fillStyle = C.bgLayer; ctx.fill('nonzero'); ctx.globalAlpha = 0.45; ctx.strokeStyle = C.bgLayer; ctx.setLineDash([4, 3]); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
  // andere Master als farbige Umrisse (Ansicht › Master übereinander)
  if (app.settings.showMasters && !app.bgEdit) {
    const g = app.font.glyph(it.name);
    app.font.masters.forEach((M, mi) => {
      if (!g || !g.layers[M] || g.layers[M] === L) return;
      ctx.beginPath(); for (const Pp of app.font.flatPaths(it.name, M)) tracePath(ctx, Pp, T);
      ctx.strokeStyle = masterColor(mi); ctx.globalAlpha = 0.75; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.globalAlpha = 1; drawCompatLines(ctx, L, g.layers[M], T, masterColor(mi));
    });
  }
  // Komponenten (grau gefüllt)
  L.components.forEach((c, k) => {
    const phN = () => L.components.slice(0, k).filter((o) => (+o.x || 0) === (+c.x || 0) && (+o.y || 0) === (+c.y || 0) && (!app.font.glyph(o.ref) || isCircular(it.name, o.ref) || !compPaths(o).length)).length; const g = app.font.glyph(c.ref); if (!g) { drawCompPlaceholder(ctx, c, T, 'missing', phN()); return; } // Platzhalter wie Glyphs (compview.js)
    if (isCircular(it.name, c.ref)) { drawCompPlaceholder(ctx, c, T, 'circular', phN()); return; }
    ctx.beginPath(); // nur diese Komponente:
    const one = compPaths(c); if (!one.length) { drawCompPlaceholder(ctx, c, T, 'empty', phN()); return; } for (const Pp of one) tracePath(ctx, Pp, T);
    if (c.attr && +c.attr.mask) { ctx.fillStyle = app.sel.has('k:' + k) ? 'rgba(214,80,80,0.18)' : 'rgba(214,80,80,0.08)'; ctx.fill('nonzero'); ctx.setLineDash([4, 3]); ctx.strokeStyle = 'rgba(200,70,70,0.8)'; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]); return; } // Maske: schneidet aus
    ctx.fillStyle = compColor(L, c, app.sel.has('k:' + k)); ctx.fill('nonzero'); // automatisch ausgerichtet grün, Ziffer blau, sonst grau
  });
  if (!app.bgEdit) { drawPartsOverlay(ctx, it.name, L, T); drawMarkPreview(ctx, L, T); }
  if (!app.bgEdit) drawMarkCloud(ctx, it.name, T, tracePath);
  drawCJKGrid(ctx, LF.width, T); drawShoulder(ctx, LF.width, T);
  if (!app.bgEdit) drawTTView(ctx, it.name, LF.width, T);
  // Pfade
  const cstack = colorStack(app.font, LF, L, app.master); // Farbebene aktiv: alle Farbebenen des Masters in ihren Farben
  if (cstack) for (const s of cstack) { if (s.c) { paintContour(ctx, s.c, T, tracePath); continue; } ctx.beginPath(); for (const Pp of s.paths) tracePath(ctx, Pp, T); ctx.fillStyle = s.fill; ctx.fill('nonzero'); }
  ctx.beginPath(); for (const Pp of withStrokes(L.paths)) tracePath(ctx, Pp, T);
  /* Handbuch (Fill Preview): die aktuelle Glyphe wird beim Bearbeiten nicht gefüllt (nur Text, Hand und Zoom zeigen sie gefüllt) */
  if (L.paths.some(hasStroke)) { ctx.beginPath(); for (const Pp of L.paths) if (hasStroke(Pp)) tracePath(ctx, Pp, T); ctx.strokeStyle = '#b4b8c0'; ctx.lineWidth = 1; ctx.stroke(); /* FT3-081: Ausgangspfad hellgrau, der Konturumriss schwarz */ ctx.beginPath(); for (const Pp of withStrokes(L.paths)) tracePath(ctx, Pp, T); }
  // wie Glyphs 3 bei mehreren Mastern: jede Form in eigener Farbe + Nummer am Startpunkt (Reihenfolge für Kompatibilität)
  /* HS3-096 Glyphs 4: Formen-Farben + Nummern nur in View › Show Master Compatibility (oder ausdrücklich über Show Shape Order) */
  if (app.font.masters.length > 1 && (app.settings.showMasters || app.settings.shapeOrder === true) && !app.bgEdit) {
    // Tönung nur auf der tatsächlich gefüllten Fläche (Punzen bleiben weiß, wie Glyphs)
    const clip = new Path2D(); for (const Pp of L.paths) if (Pp.closed) tracePath(clip, Pp, T);
    L.paths.forEach((Pp, ci) => { if (!Pp.pts.length) return; if (Pp.closed) { ctx.save(); ctx.clip(clip, 'nonzero'); ctx.beginPath(); tracePath(ctx, Pp, T); ctx.fillStyle = SHAPE_TINTS[ci % SHAPE_TINTS.length]; ctx.fill('nonzero'); ctx.restore(); }
      if (L.paths.length > 1 || !Pp.closed) { const q = T(Pp.pts[0].a); ctx.font = '10px ' + UI_FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillStyle = 'rgba(80,90,170,0.85)'; ctx.fillText(String(ci + 1), q[0] + 5, q[1] - 3); } });
    L.components.forEach((c, k) => { const ci = L.paths.length + k; const one = compPaths(c); if (!one.length) return; ctx.beginPath(); for (const Pp of one) tracePath(ctx, Pp, T); ctx.fillStyle = SHAPE_TINTS[ci % SHAPE_TINTS.length]; ctx.fill('nonzero'); // Komponenten bekommen wie Formen eine eigene Tönung
      if (app.settings.showMasters) { ctx.fillStyle = checkerPattern(ctx); ctx.fill('nonzero'); } /* Handbuch: in der Kompatibilitätsansicht zusätzlich kariert, Nummer in der Mitte */
      if (L.paths.length + L.components.length > 1) { const bb = app.settings.showMasters && pathsBounds(one); const q = bb ? T([(bb.xMin + bb.xMax) / 2, (bb.yMin + bb.yMax) / 2]) : T([+c.x || 0, +c.y || 0]); ctx.font = '10px ' + UI_FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillStyle = 'rgba(80,90,170,0.85)'; ctx.fillText(String(ci + 1), q[0] + 5, q[1] - 3); } });
    ctx.beginPath(); for (const Pp of withStrokes(L.paths)) tracePath(ctx, Pp, T); // Umriss aller Pfade wieder aufbauen
  }
  ctx.strokeStyle = C.outline; ctx.lineWidth = 1; ctx.stroke();
  // Stamm-Hints als Bänder (horizontal: Höhe, vertikal: Breite)
  if (app.settings.showHints !== false) drawPSHints(ctx, L, T, LF.width, p.descender, p.ascender); /* FT3-123/124: Farben und Zahlen-Etiketten wie Glyphs (hinting.js) */
  if (app.settings.showGlyphBBox) { const bb = pathsBounds(app.font.flatPaths(it.name, itemKey(it))); if (bb) { const a1 = T([bb.xMin, bb.yMax]), b1 = T([bb.xMax, bb.yMin]); ctx.setLineDash([3, 3]); ctx.strokeStyle = '#9b51e0'; ctx.strokeRect(a1[0] + 0.5, a1[1] + 0.5, b1[0] - a1[0], b1[1] - a1[1]); ctx.setLineDash([]); } }
  if (!app.bgEdit) L.paths.forEach((Pp, ci) => freePens(Pp).forEach((f, k) => { const w = freePenPos(Pp, f); if (!w) return; const q = T(w), on = app.sel.has('pp:' + ci + ':' + k); /* FT3-088: frei platzierte Pen Points als kleine Feder */
    ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(-((+f.angle || 0) * Math.PI) / 180 + Math.PI / 4); ctx.beginPath(); ctx.rect(-3.5, -3.5, 7, 7); ctx.fillStyle = on ? '#2f6fdf' : '#fff'; ctx.fill(); ctx.strokeStyle = '#2f6fdf'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore(); }));
  if (!app.bgEdit) { drawPathExtras(ctx, L, T); drawG2Target(ctx, L, T, ui.drag && ui.drag.kind === 'move' && ui.drag.mode === 'slide'); } // Krümmungskamm, Pfadfehler (patherrors.js)
  // Griffe
  // Hilfslinien (lokal, wie Glyphs: durch einen Punkt mit Winkel)
  if (app.settings.showGuides !== false) (L.guides || []).forEach((gd, k) => {
    const a = (+gd.angle || 0) * Math.PI / 180, dir = [Math.cos(a), Math.sin(a)], A = T([gd.x - dir[0] * 30000, gd.y - dir[1] * 30000]), B = T([gd.x + dir[0] * 30000, gd.y + dir[1] * 30000]), Pc = T([gd.x, gd.y]);
    const on = app.sel.has('g:' + k), hot = ui.drag && ui.drag.gSnap === 'l' + k; ctx.strokeStyle = on || hot ? C.sel : 'rgba(47,111,223,0.7)'; ctx.lineWidth = hot ? 2 : on ? 1.4 : 1; /* Handbuch: lokale Hilfslinien blau; eingerastet: kräftig */ ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
    if (!gd.locked) { ctx.beginPath(); ctx.arc(Pc[0], Pc[1], 3.2, 0, Math.PI * 2); ctx.fillStyle = on ? C.sel : '#fff'; ctx.fill(); ctx.stroke(); } else drawGuideLock(ctx, Pc[0], Pc[1], ctx.strokeStyle); /* gesperrt: Schloss statt Knauf, nicht wählbar (Handbuch) */
    if (gd.name) { ctx.fillStyle = ctx.strokeStyle; ctx.font = '10px ' + UI_FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(gd.name, Pc[0] + 6, Pc[1] - 3); }
  });
  if (ui.drag && ui.drag.alignLines && ui.drag.alignSel) { ctx.save(); ctx.strokeStyle = 'rgba(224,53,43,0.85)'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    for (const al of ui.drag.alignLines) for (const a of ui.drag.alignSel) { if (al.x != null && Math.abs(a[0] - al.x) < 0.01) { const A = T([al.x, al.from[1]]), B = T([al.x, a[1]]); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); } if (al.y != null && Math.abs(a[1] - al.y) < 0.01) { const A = T([al.from[0], al.y]), B = T([a[0], al.y]); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); } }
    ctx.restore(); }
  if (ui.drag && ui.drag.guidePt) { const A = T(ui.drag.guidePt); ctx.save(); ctx.strokeStyle = 'rgba(224,53,43,0.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(A[0], A[1], 6, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); } /* Hilfslinie rastet an diesem Punkt ein */
  if (ui.drag && ui.drag.alignHints) { ctx.save(); ctx.strokeStyle = 'rgba(224,53,43,0.35)'; ctx.lineWidth = 1; ctx.setLineDash([2, 4]); /* Vorschau: gleich rastet es an diesem Punkt ein */
    for (const h of ui.drag.alignHints) { const A = T(h.from), B = T(h.x != null ? [h.x, h.to[1]] : [h.to[0], h.y]); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); }
    ctx.restore(); }
  const SH = app.settings.showHandles !== false && nodesFg();
  ctx.strokeStyle = C.handleLine; ctx.lineWidth = 1; ctx.beginPath();
  if (SH) L.paths.forEach((Pp, ci0) => !pathOff(Pp, ci0) && Pp.pts.forEach((q, i) => {
    for (const s of ['l', 'r']) if (!same(q[s], q.a) && handleVisible(Pp, i, s)) { const A = T(q.a), B = T(q[s]); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); }
  })); ctx.stroke();
  if (SH) L.paths.forEach((Pp, ci) => !pathOff(Pp, ci) && Pp.pts.forEach((q, i) => {
    for (const s of ['l', 'r']) if (!same(q[s], q.a) && handleVisible(Pp, i, s)) {
      const B = T(q[s]); const on = app.sel.has('h:' + ci + ':' + i + ':' + s);
      ctx.beginPath(); ctx.arc(B[0], B[1], (on ? 3.6 : 3) * NS(), 0, Math.PI * 2); ctx.fillStyle = on ? C.sel : '#fff'; ctx.fill(); ctx.strokeStyle = on ? C.sel : C.handle; ctx.lineWidth = 1.2; ctx.stroke();
    }
  }));
  // Wie Glyphs: Punkt genau auf einer Metriklinie / im Overshoot-Bereich markieren (zwei eigene Zeichen)
  const ML = metricLines(); const lineMark = (q) => { if (!app.settings.metricMarks && app.settings.metricMarks !== undefined) return null; const y = q.a[1];
    for (const m of ML) if (Math.abs(y - m.y) < 0.01) return { k: 'line', m };
    for (const m of ML) if (m.over) { const lo = Math.min(m.y, m.y + m.over), hi = Math.max(m.y, m.y + m.over); if (y >= lo - 0.01 && y <= hi + 0.01) return { k: 'zone', m }; }
    return null; };
  L.paths.forEach((Pp) => Pp.pts.forEach((q) => { const mk = lineMark(q); if (!mk) return; const A = T(q.a);
    if (mk.k === 'line') { const d = 10; ctx.beginPath(); ctx.moveTo(A[0], A[1] - d); ctx.lineTo(A[0] + d, A[1]); ctx.lineTo(A[0], A[1] + d); ctx.lineTo(A[0] - d, A[1]); ctx.closePath(); ctx.fillStyle = 'rgba(47,111,223,0.36)'; ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(A[0], A[1], 9, 0, Math.PI * 2); ctx.fillStyle = 'rgba(47,111,223,0.16)'; ctx.fill(); ctx.strokeStyle = 'rgba(47,111,223,0.75)'; ctx.lineWidth = 1.2; ctx.stroke(); }
  }));
  // Wie Glyphs: genau zwei Punkte gewählt → Verbindungslinie mit Abstand und Winkel
  { const ns = [...app.sel].filter((k) => k[0] === 'n').map((k) => k.split(':')).map((x) => L.paths[+x[1]] && L.paths[+x[1]].pts[+x[2]]).filter(Boolean);
    if (ns.length === 2 && app.settings.showDistance !== false) { const A = T(ns[0].a), B = T(ns[1].a); const dx = ns[1].a[0] - ns[0].a[0], dy = ns[1].a[1] - ns[0].a[1]; const d = Math.hypot(dx, dy);
      if (d > 0.01) { let ang = Math.atan2(dy, dx) * 180 / Math.PI; if (ang < 0) ang += 180; if (ang >= 180) ang -= 180;
        ctx.strokeStyle = 'rgba(47,111,223,0.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
        const t1 = fmt(Math.round(d * 10) / 10), t2 = fmt(Math.round(ang * 10) / 10) + '°'; ctx.font = '600 11px ' + UI_FONT; const tw = Math.max(ctx.measureText(t1).width, ctx.measureText(t2).width) + 10;
        const mx = (A[0] + B[0]) / 2 + 8, my = (A[1] + B[1]) / 2 - 15; ctx.fillStyle = '#dde8fa'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(mx, my, tw, 30, 4) : ctx.rect(mx, my, tw, 30); ctx.fill();
        ctx.fillStyle = '#1f4fae'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(t1, mx + 5, my + 8); ctx.fillText(t2, mx + 5, my + 22); } } }
  /* gesperrte Pfade: Schloss am Startpunkt; außerhalb des Fokus: blass überdeckt */
  { const g0 = app.font.glyph(it.name); if (g0 && g0.extra && +g0.extra.locked) { /* Handbuch: gesperrte Glyphe zeigt ein Schloss oben rechts */ const pr = P(); const S = T([L.width, pr.ascender]); ctx.save(); ctx.strokeStyle = '#6b7a99'; ctx.fillStyle = '#eef3fc'; ctx.lineWidth = 1.3; const x = S[0] - 14, y = S[1] + 6; ctx.beginPath(); ctx.arc(x + 5, y + 4, 3.2, Math.PI, 0); ctx.stroke(); ctx.fillRect(x, y + 4, 10, 8); ctx.strokeRect(x + 0.5, y + 4.5, 10, 8); ctx.restore(); } }
  L.paths.forEach((Pp, ci) => { if (!Pp.pts.length || !pathOff(Pp, ci)) return; if (Pp.locked) { const q = T(Pp.pts[0].a); ctx.save(); ctx.strokeStyle = '#6b7a99'; ctx.fillStyle = '#eef3fc'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.rect(q[0] - 4.5, q[1] - 1, 9, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(q[0], q[1] - 1, 3, Math.PI, 0); ctx.stroke(); ctx.restore(); }
    else { ctx.save(); ctx.beginPath(); tracePath(ctx, Pp, T); ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 3; ctx.stroke(); ctx.restore(); } });
  /* Handbuch: Punkte eines gesperrten Pfads werden rot, wenn der Zeiger darauf liegt (sie lassen sich nicht ziehen) */
  if (nodesFg() && ui.lockHover && app.tool === 'select') { const [lci, li] = ui.lockHover.split(':').map(Number); const Pl = L.paths[lci]; const q = Pl && Pl.locked && Pl.pts[li]; if (q) { const A = T(q.a), r = 4 * NS(); ctx.save(); ctx.beginPath(); if (q.smooth) ctx.arc(A[0], A[1], r, 0, Math.PI * 2); else ctx.rect(A[0] - r, A[1] - r, r * 2, r * 2); ctx.fillStyle = '#e5484d'; ctx.fill(); ctx.strokeStyle = '#b4262b'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore(); } }
  // Knoten
  if (nodesFg()) L.paths.forEach((Pp, ci) => !pathOff(Pp, ci) && Pp.pts.forEach((q, i) => {
    const A = T(q.a); const on = app.sel.has('n:' + ci + ':' + i); const col = q.smooth ? C.nodeSmooth : C.node;
    const r = (on ? 4.5 : 3.8) * NS(); ctx.beginPath();
    const isEnd = !Pp.closed && Pp.pts.length > 1 && (i === 0 || i === Pp.pts.length - 1); /* Handbuch: Enden offener Pfade nur als kurze blaue Querstriche */
    if (isEnd) { openEndMark(ctx, Pp, i, T, on ? col : C.node, r + (on ? 1.5 : 0), on ? 3 : 1.8); if (i === 0) startMark(Pp, T, '#8db4f0'); if (app.settings.nodeLabels) { ctx.fillStyle = '#5e646d'; ctx.font = '10px ' + UI_FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(fmt(q.a[0]) + ', ' + fmt(q.a[1]), A[0] + 6, A[1] + 5); } return; }
    if (q.smooth && q.g2) { starPath(ctx, A, r * 1.45); } else if (q.smooth) ctx.arc(A[0], A[1], r, 0, Math.PI * 2); else ctx.rect(A[0] - r, A[1] - r, r * 2, r * 2); // Stern = Super Smooth (G2)
    ctx.fillStyle = on ? col : '#fff'; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.stroke();
    if (i === 0) startMark(Pp, T, col);
    if (app.settings.nodeLabels) { ctx.fillStyle = '#5e646d'; ctx.font = '10px ' + UI_FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(fmt(q.a[0]) + ', ' + fmt(q.a[1]), A[0] + 6, A[1] + 5); }
  }));
  // Auswahlrahmen wie Glyphs: gepunktetes Rechteck mit 8 hohlen Kreisgriffen (Ziehen skaliert; Umschalt proportional, Alt von der Mitte)
  ui.boxH = null;
  ui.pivotS = null;
  { const sg = selSig(); if (sg !== ui.lastSig) { ui.lastSig = sg; if (ui.pivot && ui.pivot.sig !== sg) ui.pivot = null; } } // neu markiert → Drehpunkt wieder in der Mitte
  if (((app.tool === 'select' && app.settings.selBox !== false) || app.tool === 'pivot') && !ui.drag || (ui.drag && /^(scale|rotate|pivot)$/.test(ui.drag.kind))) { const si = selBox(L);
    if (si && (si.x1 - si.x0) * V().s + (si.y1 - si.y0) * V().s > 16) { const A = T([si.x0, si.y1]), B = T([si.x1, si.y0]);
      ctx.setLineDash([2, 3]); ctx.strokeStyle = 'rgba(47,111,223,0.6)'; ctx.lineWidth = 1; ctx.strokeRect(Math.round(A[0]) - 6.5, Math.round(A[1]) - 6.5, Math.round(B[0] - A[0]) + 13, Math.round(B[1] - A[1]) + 13); ctx.setLineDash([]);
      const xs = [A[0] - 6.5, (A[0] + B[0]) / 2, B[0] + 6.5], ys = [A[1] - 6.5, (A[1] + B[1]) / 2, B[1] + 6.5]; ui.boxH = [];
      for (let iy = 0; iy < 3; iy++) for (let ix = 0; ix < 3; ix++) { if (ix === 1 && iy === 1) continue; const x = xs[ix], y = ys[iy];
        ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = 'rgba(47,111,223,0.8)'; ctx.lineWidth = 1.2; ctx.stroke();
        ui.boxH.push({ x, y, ix, iy, box: si }); }
      if (app.tool === 'pivot' || (ui.drag && /^(pivot|rotate)$/.test(ui.drag.kind))) { /* sichtbar nur im Werkzeug und während des Drehens */ const pv = pivotOf(si), S = T(pv); ui.pivotS = { x: S[0], y: S[1], box: si }; // Drehpunkt (ziehbar, Alt rastet an Ecken/Mitten)
        ctx.beginPath(); ctx.arc(S[0], S[1], 5, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill(); ctx.strokeStyle = 'rgba(47,111,223,0.9)'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(S[0] - 8, S[1]); ctx.lineTo(S[0] + 8, S[1]); ctx.moveTo(S[0], S[1] - 8); ctx.lineTo(S[0], S[1] + 8); ctx.stroke(); }
      if (ui.drag && ui.drag.kind === 'rotate' && ui.drag.ang != null) { const t = fmt(Math.round(ui.drag.ang * 10) / 10) + '°'; ctx.font = '600 11px ' + UI_FONT; const tw = ctx.measureText(t).width + 10; const mx = B[0] + 14, my = A[1] - 24;
        ctx.fillStyle = '#dde8fa'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(mx, my, tw, 18, 4) : ctx.rect(mx, my, tw, 18); ctx.fill(); ctx.fillStyle = '#1f4fae'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(t, mx + 5, my + 9); }
      if (ui.drag && ui.drag.kind === 'scale' && ui.drag.sc) { const dd = ui.drag; // Größenanzeige beim Skalieren wie Glyphs: Prozent und Breite/Höhe
        const t1 = fmt(Math.round(dd.sc[0] * 1000) / 10) + '% / ' + fmt(Math.round(dd.sc[1] * 1000) / 10) + '%', t2 = 'w: ' + fmt(Math.round(si.x1 - si.x0)) + '  h: ' + fmt(Math.round(si.y1 - si.y0));
        ctx.font = '600 11px ' + UI_FONT; const tw = Math.max(ctx.measureText(t1).width, ctx.measureText(t2).width) + 10; const mx = B[0] + 14, my = B[1] + 10;
        ctx.fillStyle = '#dde8fa'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(mx, my, tw, 30, 4) : ctx.rect(mx, my, tw, 30); ctx.fill();
        ctx.fillStyle = '#1f4fae'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(t1, mx + 5, my + 8); ctx.fillText(t2, mx + 5, my + 22); } } }
  // Anker
  const aML = L.anchors.length ? metricLines() : [];
  if (app.settings.showAnchors !== false) L.anchors.forEach((an, k) => {
    const A = T([an.x, an.y]); const on = app.sel.has('a:' + k); ctx.beginPath(); const sh = anchorShape(an, aML);
    if (sh === 'diamond') { ctx.moveTo(A[0], A[1] - 5.5); ctx.lineTo(A[0] + 5.5, A[1]); ctx.lineTo(A[0], A[1] + 5.5); ctx.lineTo(A[0] - 5.5, A[1]); ctx.closePath(); }
    else if (sh === 'square') ctx.rect(A[0] - 4, A[1] - 4, 8, 8); else ctx.arc(A[0], A[1], 4.2, 0, Math.PI * 2); /* wie Glyphs: Raute auf Metriklinie, Quadrat in Zone, sonst Kreis */
    /* Glyphs 4: farbiger Punkt; gewählt mit Ring, Name nur bei gewählten Ankern; „_“-Anker mit Loch */
    ctx.fillStyle = C.anchor; ctx.fill(); ctx.strokeStyle = on ? '#1f4fae' : C.anchor; ctx.lineWidth = on ? 2 : 1.4; ctx.stroke();
    if (an.name[0] === '_') { ctx.beginPath(); ctx.arc(A[0], A[1], 1.9, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); }
    if (on || app.settings.allAnchorNames) { ctx.fillStyle = C.anchor; ctx.font = '11px ' + UI_FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(an.name, A[0] + 7, A[1] - 3); }
  });
  // Stift: Vorschau zum Mauszeiger
  if (app.tool === 'draw' && ui.mouse && ui.pen && !ui.drag) {
    const Pp = L.paths[ui.pen.ci]; if (Pp && !Pp.closed && Pp.pts.length) {
      const last = Pp.pts[ui.pen.end === 0 ? 0 : Pp.pts.length - 1]; const A = T(last.a), B = T(ui.mouse);
      const h = ui.pen.end === 0 ? last.l : last.r;
      ctx.strokeStyle = 'rgba(47,111,223,0.7)'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(A[0], A[1]);
      if (!same(h, last.a)) { const Hh = T(h); ctx.quadraticCurveTo(Hh[0], Hh[1], B[0], B[1]); } else ctx.lineTo(B[0], B[1]);
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  /* markierte Segmente (beide Endpunkte gewählt): blaue Linie direkt entlang der Kontur, egal wie markiert (Klick, Doppel-/Dreifachklick, Rahmen, Strg+A) */
  if (app.sel.size && app.tool !== 'text') { ctx.beginPath(); let any = false;
    L.paths.forEach((Pp, ci) => { const n = Pp.pts.length; for (let i = 0; i < n; i++) { if (!Pp.closed && i === n - 1) break; if (!app.sel.has('n:' + ci + ':' + i) || !app.sel.has('n:' + ci + ':' + ((i + 1) % n))) continue; const sg = segOf(Pp, i); const a0 = T(sg[0]), c1 = T(sg[1]), c2 = T(sg[2]), b0 = T(sg[3]); ctx.moveTo(a0[0], a0[1]); ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], b0[0], b0[1]); any = true; } });
    if (any) { ctx.strokeStyle = 'rgba(47,111,223,0.55)'; ctx.lineWidth = 3; ctx.stroke(); ctx.lineWidth = 1; } }
  // Hover-Hervorhebung
  if (ui.hover && ui.hover.type === 'seg' && app.tool !== 'text') {
    const Pp = L.paths[ui.hover.ci]; if (Pp) { const s = segOf(Pp, ui.hover.i); ctx.beginPath(); const a0 = T(s[0]), c1 = T(s[1]), c2 = T(s[2]), b0 = T(s[3]); ctx.moveTo(a0[0], a0[1]); ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], b0[0], b0[1]); ctx.strokeStyle = 'rgba(47,111,223,0.55)'; ctx.lineWidth = 3; ctx.stroke(); }
  }
  runHooks(evHooks.activeOver, ctx, it, T, L);
}
function startMark(Pp, T, col) {
  if (Pp.pts.length < 2) return; const q = Pp.pts[0]; let d = sub(q.r, q.a); if (len(d) < 0.01) d = sub(Pp.pts[1].l, q.a); if (len(d) < 0.01) d = sub(Pp.pts[1].a, q.a);
  const A = T(q.a); const B = T(add(q.a, d)); let dx = B[0] - A[0], dy = B[1] - A[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  const tip = [A[0] + dx * 13, A[1] + dy * 13]; ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(A[0] + dx * 7 - dy * 3.5, A[1] + dy * 7 + dx * 3.5); ctx.lineTo(A[0] + dx * 7 + dy * 3.5, A[1] + dy * 7 - dx * 3.5); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
}
function handleVisible(Pp, i, s) { if (Pp.quad && quadHidden(Pp, i, s)) return false; /* quadratisch: Off-Curve-Punkt statt Griffe (quadedit.js) */ if (Pp.closed) return true; return !(i === 0 && s === 'l') && !(i === Pp.pts.length - 1 && s === 'r'); }
function compPaths(c) { const { compMatrix, transformPath } = MODEL; const t = compMatrix(c); return (app.font.smartPaths(c, app.master) || app.font.flatPaths(c.ref, app.master)).map((Pp) => transformPath(Pp, t)); }
import * as MODEL from './model.js';
import { nodesFg, openEndMark, italicAngle, drawItalicFrame, withSlant } from './nodeview.js';

// ---------- Maße unter der Glyphe ----------
/* Info-Feld wie Glyphs direkt unter der aktuellen Glyphe (wandert mit Zoom/Scrollen, bleibt im Fenster sichtbar) */
function placeInfoBox(act, preview) {
  const ib = document.getElementById('infoBox'); if (!ib || ib.hidden) return;
  if (!act || preview) { ib.style.visibility = preview ? 'hidden' : ''; return; } ib.style.visibility = '';
  const v = V(), p = P(); const L = app.font.layer(act.name, app.master); if (!L) return;
  const cx = v.ox + (act.x + L.width / 2) * v.s, y = v.oy - (act.y + p.descender) * v.s + 12;
  const w = ib.offsetWidth || 430, h = ib.offsetHeight || 90;
  ib.style.bottom = 'auto'; ib.style.left = Math.round(Math.min(Math.max(cx, w / 2 + 6), W - w / 2 - 6)) + 'px'; ib.style.top = Math.round(Math.min(Math.max(y, 6), H - h - 6)) + 'px';
}
function placeMetricBox(act, preview) {
  const box = document.getElementById('metricBox');
  placeInfoBox(act, preview);
  if (!act || preview || !app.settings.showMetrics || app.settings.infoBox) { box.hidden = true; return; }
  const v = V(), p = P(); const L = app.font.layer(act.name, app.master);
  const x0 = v.ox + act.x * v.s, x1 = v.ox + (act.x + L.width) * v.s, y = v.oy - (act.y + p.descender) * v.s + 10;
  box.hidden = false; box.style.left = Math.round(Math.max(x0, x1 - Math.max(x1 - x0, 190)) + (x1 - x0) / 2) + 'px'; box.style.top = Math.round(y) + 'px';
  box.style.width = Math.max(190, x1 - x0) + 'px';
  const b = app.font.bounds(act.name, app.master); const g = app.font.glyph(act.name);
  const set = (id, val, key) => { const el = document.getElementById(id); if (document.activeElement !== el) el.value = val == null ? '' : key ? key + ' (' + fmt(val) + ')' : fmt(val); /* wie Glyphs: „=H/4 (25)“ */ el.classList.toggle('key', !!key); el.classList.toggle('stale', !!key && stale.includes(id.slice(3))); el.title = key ? 'Metrics key ' + key + (stale.includes(id.slice(3)) ? ' – out of date: Glyph › Update Metrics (Ctrl+Alt+M)' : '') : ''; };
  const stale = staleSides(app.font, act.name, app.master);
  const sk = (k) => shownKey(app.font, act.name, app.master, k); set('mb_lsb', b ? b.xMin : null, sk('lsb')); set('mb_width', L.width, sk('width')); set('mb_rsb', b ? L.width - b.xMax : null, sk('rsb'));
  const kern = document.getElementById('mb_kern'); kern.textContent = act.kern ? 'Kerning ' + fmt(act.kern) : ''; kern.hidden = !act.kern;
}
let checkerPat = null; function checkerPattern(ctx) { if (checkerPat) return checkerPat; const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); x.fillStyle = 'rgba(60,80,140,0.16)'; x.fillRect(0, 0, 4, 4); x.fillRect(4, 4, 4, 4); checkerPat = ctx.createPattern(c, 'repeat'); return checkerPat; }
export const fmt = (v) => String(Math.round(v * 10) / 10);
// Eingabe wie im Info-Feld (Zahl, +10, =n, =|o, =n+5, ==n) für eine beliebige Glyphe anwenden (Listenansicht, Glyph-Info der Übersicht)
export function applyMetricInput(f, name, master, k, raw) {
  const val = String(raw).replace(/\s*\([^)]*\)\s*$/, '').trim(); if (val === '') return false; const g = f.glyph(name); const L = f.layer(name, master); if (!g || !L) return false; // „=o+10 (55)“: Ergebnis in Klammern ignorieren
  const r = evalMetric(f, name, master, k, val); if (r == null || isNaN(r.value)) { toast('“' + val + '” is not a valid value. Examples: 50, +10, =n, =|o, =n+5', 'warn'); return false; }
  g.keys = g.keys || {};
  if (r.layer) L.keys = { ...(L.keys || {}), [k]: r.key };
  else { if (r.key) g.keys[k] = r.key; else delete g.keys[k]; if (L.keys) { delete L.keys[k]; if (!Object.keys(L.keys).length) delete L.keys; } }
  applyMetricValue(f, name, master, k, r.value); return true;
}
export { shownKey };
export function setMetric(k, raw) {
  const name = activeGlyphName(); if (!name) return;
  const val = String(raw).replace(/\s*\([^)]*\)\s*$/, '').trim(); if (val === '') { changed('layer'); return; } /* „=n (100)“: Ergebnis in Klammern ignorieren */
  { const L0 = app.font.layer(name, app.master); if (L0 && L0.components.length && isAutoAligned(L0, L0.components[0])) { /* Handbuch: bei automatisch ausgerichteten Komposits nur „=+n“/„=-n“ */
    const v2 = val.replace(/^==/, '='); if (k === 'width' || !isOffsetKey(v2)) { if (!/^auto$/i.test(val)) toast('Auto-aligned composite: metrics come from the base glyph. Use =+25 or =-10 to add to the automatic sidebearing, or disable automatic alignment (component context menu).', 'warn', 5000); changed('layer'); return; }
    editLayer('Change Metrics', (L) => { const g = app.font.glyph(name); if (/^==/.test(val)) L.keys = { ...(L.keys || {}), [k]: v2 }; else { g.keys = g.keys || {}; g.keys[k] = v2; } alignLayer(app.font, g, app.master); }); return; } }
  editLayer('Change Metrics', (L) => {
    const g = app.font.glyph(name);
    const r = evalMetric(app.font, name, app.master, k, val);
    if (r == null || isNaN(r.value)) { toast('“' + val + '” is not a valid value. Examples: 50, +10, =n, =|o, =n+5', 'warn'); return; }
    if (r.layer) L.keys = { ...(L.keys || {}), [k]: r.key }; // ==n: nur dieser Master
    else { if (r.key) g.keys[k] = r.key; else delete g.keys[k]; if (L.keys) { delete L.keys[k]; if (!Object.keys(L.keys).length) delete L.keys; } }
    applyMetricValue(app.font, name, app.master, k, r.value);
  });
}
export function applyMetricValue(font, name, master, k, v) {
  const L = font.layer(name, master); const b = font.bounds(name, master);
  if (k === 'width') { L.width = Math.round(v); return; }
  if (!b) { if (k === 'lsb') return; L.width = Math.round(v); return; }
  if (k === 'lsb') { const dx = Math.round(v - b.xMin); shiftAll(L, dx); L.width += dx; }
  if (k === 'rsb') L.width = Math.round(b.xMax + v);
}
export function shiftAll(L, dx, dy = 0) { for (const Pp of L.paths) for (const q of Pp.pts) for (const s of ['a', 'l', 'r']) { q[s][0] += dx; q[s][1] += dy; } for (const a of L.anchors) { a.x += dx; a.y += dy; } for (const c of L.components) { c.x = (+c.x || 0) + dx; c.y = (+c.y || 0) + dy; } }

// ---------- Treffer ----------
const tol = () => 7 * Math.max(1, NS()) / V().s;
/* Punktgröße aus den Einstellungen (Glyphs: Preferences › Appearance › Node size) */
const NS = () => (+app.settings.nodeSize || 100) / 100;
/* gesperrte Pfade (Lock Path) und Pfade außerhalb des Fokus (Focus on Selected Path) sind nicht wählbar und zeigen keine Punkte */
export const focus = { glyph: null, set: null };
function lockedNodeAt(p) { const L = activeLayer(); if (!L || app.tool !== 'select') return null; const r = 6 / V().s; let best = null, bd = r; L.paths.forEach((Pp, ci) => { if (!Pp.locked) return; Pp.pts.forEach((q, i) => { const d = Math.hypot(q.a[0] - p[0], q.a[1] - p[1]); if (d <= bd) { bd = d; best = ci + ':' + i; } }); }); return best; }
export function pathOff(Pp, ci) { return !!(Pp && Pp.locked) || (focus.set != null && focus.glyph === activeGlyphName() && !focus.set.has(ci)); }
function hit(p, opts = {}) {
  const L = activeLayer(); if (!L) return null; const r = tol();
  let best = null; const take = (h, d) => { if (d <= r && (!best || d < best.d)) best = { ...h, d }; };
  L.paths.forEach((Pp, ci) => !pathOff(Pp, ci) && Pp.pts.forEach((q, i) => take({ type: 'node', ci, i }, len(sub(q.a, p)))));
  if (best) return best;
  L.paths.forEach((Pp, ci) => !pathOff(Pp, ci) && freePens(Pp).forEach((f, k) => { const w = freePenPos(Pp, f); if (w) take({ type: 'penpt', ci, k }, len(sub(w, p))); })); /* FT3-088 */
  if (best) return best;
  L.paths.forEach((Pp, ci) => !pathOff(Pp, ci) && Pp.pts.forEach((q, i) => { for (const s of ['l', 'r']) if (!same(q[s], q.a) && handleVisible(Pp, i, s)) take({ type: 'handle', ci, i, s }, len(sub(q[s], p))); }));
  if (best) return best;
  L.anchors.forEach((a, k) => take({ type: 'anchor', k }, len(sub([a.x, a.y], p))));
  if (best) return best;
  if (opts.noSeg) return null;
  L.paths.forEach((Pp, ci) => { if (pathOff(Pp, ci)) return; for (let i = 0; i < segCount(Pp); i++) { const n = nearestOnSeg(segOf(Pp, i), p); if (n.d <= r) take({ type: 'seg', ci, i, t: n.t }, n.d); } });
  if (best) return best;
  if (app.settings.showGuides !== false) (L.guides || []).forEach((gd, k) => { if (gd.locked) return; const a = (+gd.angle || 0) * Math.PI / 180; const d = Math.abs(-(p[0] - gd.x) * Math.sin(a) + (p[1] - gd.y) * Math.cos(a)); take({ type: 'guide', k }, d); });
  if (best) return best;
  { const pk = partAt(L, p); if (pk >= 0) return { type: 'part', k: pk }; } // Bauteil (Corner/Cap/Segment/Brush) anklicken wie Glyphs (parts.js)
  // Komponente / Fläche
  const v = V(); const T = (q) => [q[0] * v.s, -q[1] * v.s]; const pt = T(p);
  for (let k = L.components.length - 1; k >= 0; k--) { if (L.components[k].locked) continue; const pp = new Path2D(); const cps = compPaths(L.components[k]); if (!cps.length) { const R = placeholderRect(L.components[k]); if (p[0] >= R[0] && p[0] <= R[2] && p[1] >= R[1] && p[1] <= R[3]) return { type: 'comp', k }; continue; } /* Platzhalter anklickbar (Handbuch) */ for (const Pp of cps) tracePath(pp, Pp, T); if (ctx.isPointInPath(pp, pt[0] * dpr, pt[1] * dpr) || isIn(pp, pt)) return { type: 'comp', k }; }
  for (let ci = L.paths.length - 1; ci >= 0; ci--) { if (pathOff(L.paths[ci], ci)) continue; /* gesperrte/ausgeblendete Pfade nicht über die Fläche wählen */ const pp = new Path2D(); tracePath(pp, L.paths[ci], T); if (isIn(pp, pt)) return { type: 'path', ci }; }
  return null;
}
function isIn(pp, pt) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); const r = ctx.isPointInPath(pp, pt[0], pt[1]); ctx.restore(); return r; }
export function selKey(h) { return h.type === 'node' ? 'n:' + h.ci + ':' + h.i : h.type === 'handle' ? 'h:' + h.ci + ':' + h.i + ':' + h.s : h.type === 'anchor' ? 'a:' + h.k : h.type === 'comp' ? 'k:' + h.k : h.type === 'guide' ? 'g:' + h.k : h.type === 'part' ? 'p:' + h.k : h.type === 'penpt' ? 'pp:' + h.ci + ':' + h.k : ''; }
function itemAt(e) { const w = world(e); const t = curTab(); const items = layout(t); const p = P(); return items.find((it) => !it.nl && w[0] >= it.x && w[0] <= it.x + it.w && w[1] <= it.y + p.ascender + 100 && w[1] >= it.y + p.descender - 100); }

// ---------- Maus ----------
function onDown(e) {
  if (!isVisible()) return; cv.setPointerCapture(e.pointerId); document.activeElement && document.activeElement.blur && document.activeElement !== document.body && document.activeElement.blur();
  const t = curTab(); const r = cv.getBoundingClientRect(); const sp = [e.clientX - r.left, e.clientY - r.top];
  const zoomMode = ui.space && ui.spaceZoom ? ui.spaceZoom : app.tool === 'zoom' && e.button === 0 && !ui.space ? (e.altKey ? 'out' : 'in') : null; /* Zoom-Werkzeug oder Strg+Leertaste: Klick zoomt, Ziehen zoomt auf den Bereich (wie Glyphs) */
  if (zoomMode) { ui.drag = { kind: 'zoomrect', start: sp, cur: sp, out: zoomMode === 'out' || e.altKey }; return; }
  if (e.button === 1 || ui.space || app.tool === 'hand') { ui.drag = { kind: 'pan', start: sp, ox: t.view.ox, oy: t.view.oy }; ui.spaceUsed = true; return; }
  if (e.button !== 0) return;
  if (app.tool === 'text') { placeCaret(e); ui.drag = { kind: 'textsel', x: e.clientX, y: e.clientY }; return; } /* Bedien-Abgleich E161: Ziehen markiert Text */
  { const g0 = app.font.glyph(activeGlyphName()); if (g0 && g0.extra && +g0.extra.locked && !/^(hand|zoom|measure|annotate)$/.test(app.tool)) { const it0 = itemAt(e); const a0 = activeItem(); if (!it0 || !a0 || it0.i === a0.i) { toast('This glyph is locked. Glyph › Unlock Glyph makes it editable.', 'warn', 2200); return; } } }
  // Klick auf eine andere Glyphe der Zeile → aktivieren (wie Doppelklick in Glyphs; einfacher Klick reicht bei leerer Stelle)
  const it = itemAt(e); const act = activeItem();
  if (!act) { if (it) { t.active = it.i; app.sel.clear(); ui.pen = null; changed('active'); } return; } /* Handbuch: eine andere Glyphe der Zeile wird per Doppelklick aktiv (onDbl), ein Einfachklick bleibt bei der aktuellen */
  const p = local(e);
  if (tempSel(e)) return selectDown(e, p, sp); /* Bedien-Abgleich E108: Strg hält vorübergehend das Auswahlwerkzeug (wie Glyphs ⌘) */
  if (app.tool === 'draw') return penDown(e, p);
  if (app.tool === 'select' || (app.tool === 'measure' && (e.ctrlKey || e.metaKey) && !e.altKey)) return selectDown(e, p, sp); /* wie Glyphs: Strg im Messwerkzeug = vorübergehend Auswahl */
  if (app.tool === 'pivot') { const si = selBox(activeLayer()); if (!si) { ui.refPoint = [p[0], p[1]]; draw(); toast('Reference point set. Select something to rotate around it.', 'info', 1800); return; } /* ohne Auswahl: nur Bezugspunkt setzen (Transformations-Palette) */
    if (ui.pivotS && Math.hypot(ui.pivotS.x - sp[0], ui.pivotS.y - sp[1]) <= 6) { ui.drag = { kind: 'pivot', box: si }; return; }
    const name = activeGlyphName(); const before = snapshotLayer(name, app.master); ui.drag = { kind: 'rotate', name, master: app.master, before, orig: clone(before), box: si, piv: pivotOf(si), start: p, startS: sp, clickSet: true, label: 'Rotate' }; return; }
  if (EXTRA_TOOLS.has(app.tool)) { ui.toolActive = true; toolDown(e, p, V().s); draw(); return; }
}
const TEMP_SEL = /^(draw|pencil|shape|knife|erase|rotate|scale|pivot|hoi|annotate)$/;
const tempSel = (e) => !!((e.ctrlKey || e.metaKey) && !e.altKey && TEMP_SEL.test(app.tool));
function onMove(e) {
  ui.ctrlSel = tempSel(e);
  if (!isVisible()) return; const r = cv.getBoundingClientRect(); const sp = [e.clientX - r.left, e.clientY - r.top];
  const d = ui.drag; if (d) ui.lastMoveEv = { clientX: e.clientX, clientY: e.clientY };
  if (d && d.kind === 'textsel') { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 3 || d.on) { d.on = true; placeCaret({ clientX: e.clientX, clientY: e.clientY, shiftKey: true }); } return; }
  if (ui.toolActive && EXTRA_TOOLS.has(app.tool)) { toolMove(e, local(e)); draw(); return; }
  if (!d) { if (!activeItem()) return; const p = local(e); ui.mouse = snap(p); const h = app.tool === 'select' || app.tool === 'draw' ? hit(p) : null; const prevHover = JSON.stringify(ui.hover) + ui.lockHover; ui.hover = h; ui.mouseS = sp; cursorFor(h); ui.lockHover = h ? null : lockedNodeAt(p); if (ui.lockHover) cv.style.cursor = 'not-allowed'; if (JSON.stringify(h) + ui.lockHover !== prevHover) { draw(); return; } ui.mouseRaw = p; if (app.tool === 'draw' || app.settings.showStems || JSON.stringify(h) !== prevHover) draw(); return; }
  if (d.kind === 'zoomrect') { d.cur = sp; draw(); return; }
  if (d.kind === 'pan') { const t = curTab(); t.view.ox = d.ox + sp[0] - d.start[0]; t.view.oy = d.oy + sp[1] - d.start[1]; draw(); return; }
  const p = local(e);
  if (d.kind === 'band') { d.cur = p; d.curS = sp; if (!d.lasso) { /* Handbuch: Strg beim Ziehen ändert den Winkel der Auswahl (kursiv), loslassen = Größe im Winkel ändern */ const h = p[1] - d.start[1]; if (e.ctrlKey) { if (d.w0 == null) d.w0 = p[0] - d.start[0] - h * (d.slant || 0); if (Math.abs(h) > 1) d.slant = Math.max(-3, Math.min(3, (p[0] - d.start[0] - d.w0) / h)); } else d.w0 = null; } if (d.lasso) { d.lasso.push(p); d.lassoS.push(sp); } bandSelect(d, e.shiftKey, e.altKey); draw(); return; }
  if (d.kind === 'altseg') { if (Math.hypot(sp[0] - d.startS[0], sp[1] - d.startS[1]) < 3) return; altSegStart(d); moveDrag(ui.drag, p, e.shiftKey); return; }
  if (d.kind === 'scale') { scaleDrag(d, p, e); return; }
  if (d.kind === 'pivot') { setPivotAt(p, d.box, e.altKey); return; }
  if (d.kind === 'rotate') { if (d.clickSet && !d.moved && Math.hypot(sp[0] - d.startS[0], sp[1] - d.startS[1]) < 3) return; rotateDrag(d, p, e); return; }
  if (d.kind === 'move') { if (d.altNode) { const m = e.altKey && !e.ctrlKey ? d.altNode : null; if (m !== d.mode) { d.mode = m; d.label = 'Move'; } } d.noSnap = !!(e.ctrlKey && !e.altKey); /* Strg: Einrasten aus (Komponenten-Punkte, Metrik-Magnet) */ moveDrag(d, p, e.shiftKey); return; }
  if (d.kind === 'pen') { penDrag(d, p, e); return; }
  if (d.kind === 'guideRot') { const gd = activeLayer().guides[d.k]; if (!gd) return; let a = d.a0 + (Math.atan2(p[1] - gd.y, p[0] - gd.x) - d.m0) * 180 / Math.PI; if (e.shiftKey) a = Math.round(a / 90) * 90; /* juju: Umschalt = wieder waagrecht/senkrecht */ gd.angle = Math.round((((a % 180) + 180) % 180) * 100) / 100; d.moved = true; changed('layer'); return; }
}
function onUp(e) {
  if (ui.toolActive) { ui.toolActive = false; toolUp(e, local(e), V().s); draw(); return; }
  const d = ui.drag; ui.drag = null; ui.lastMoveEv = null; if (!d) return;
  if (d.kind === 'textsel') return;
  if (d.kind === 'altseg') { altSegClick(d.h, d.shift); changed('sel'); return; }
  if (d.kind === 'move' && d.unsel && !d.moved) { d.unsel.forEach((k) => app.sel.delete(k)); changed('sel'); return; }
  if (d.kind === 'pivot') { draw(); return; }
  if (d.kind === 'zoomrect') { const a = d.start, b = d.cur; const w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]);
    if (w < 6 && h < 6) { zoomAt(a, d.out ? 1 / 1.6 : 1.6); return; }
    const v = V(); const f = d.out ? Math.max(w / W, h / H) : Math.min(W / Math.max(w, 1), H / Math.max(h, 1)); const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; zoomAt(c, f); v.ox += W / 2 - c[0]; v.oy += H / 2 - c[1]; draw(); return; }
  if (d.kind === 'rotate' && d.clickSet && !d.moved) { setPivotAt(d.start, d.box, e.altKey); return; }
  if (d.kind === 'rotate') { if (d.moved) recordLayer('Rotate', d.name, d.master, d.before); changed('layer'); return; }
  if (d.kind === 'guideRot') { if (d.moved) recordLayer('Rotate Guide', d.name, d.master, d.before); changed('layer'); return; }
  if (d.kind === 'scale') { if (d.moved) recordLayer('Scale', d.name, d.master, d.before); changed('layer'); return; }
  if (d.kind === 'move' && d.moved && !d.others) { const L = activeLayer(); const nk = L && joinDraggedEnd(L, 6 / V().s); if (nk) { app.sel = new Set([nk]); d.label = 'Connect Paths'; } } // offenes Ende auf offenes Ende (penextras.js)
  if (d.kind === 'move' || d.kind === 'pen' || d.kind === 'insert') { recordLayer(d.label || 'Move', d.name, d.master, d.before, d.others); }
  if (d.kind === 'band' && !d.cur) { if (!e.shiftKey) app.sel.clear(); }
  changed('sel');
}
function onDbl(e) {
  if (!isVisible()) return;
  if (app.tool === 'pivot' || (ui.pivotS && Math.hypot(ui.pivotS.x - (e.clientX - cv.getBoundingClientRect().left), ui.pivotS.y - (e.clientY - cv.getBoundingClientRect().top)) <= 6)) { ui.pivot = null; draw(); return; } // Drehpunkt zurück in die Mitte
  const it = itemAt(e); const t = curTab();
  if (it && it.missing) { editFont('Create Glyph', (f) => f.addGlyph(it.name)); toast('Glyph “' + it.name + '” created.', 'ok'); return; }
  if (app.tool === 'text' && it && !it.missing && it.i != null) { t.active = it.i; t.selA = null; t.cursor = it.i; runCmd('tool_select'); changed('active'); return; } /* Handbuch: Doppelklick auf eine Glyphe wechselt in den Bearbeitungsmodus */
  if (app.tool !== 'select' && app.tool !== 'draw') return;
  const p = local(e); const h = hit(p);
  if (app.tool === 'draw' && !(h && h.type === 'node')) return;
  if (h && h.type === 'node' && e.altKey && !e.shiftKey) { app.sel.clear(); app.sel.add('n:' + h.ci + ':' + h.i); editLayer('Toggle Smooth', (L2) => { const q = L2.paths[h.ci] && L2.paths[h.ci].pts[h.i]; if (q) q.smooth = !q.smooth; }); return; } /* Handbuch: Alt+Doppelklick schaltet Ecke/Rund, ohne den Umriss zu ändern */
  if (h && h.type === 'node') { app.sel.clear(); app.sel.add('n:' + h.ci + ':' + h.i); runCmd(e.shiftKey ? 'superSmooth' : 'toggleSmooth'); return; } // Doppelklick auf Punkt: Ecke ↔ Rundung (Umschalt: Super Smooth)
  if (h && (h.type === 'seg' || h.type === 'path')) { // ganzen Pfad wählen
    const L = activeLayer(); if (!e.shiftKey) app.sel.clear(); L.paths[h.ci].pts.forEach((q, i) => app.sel.add('n:' + h.ci + ':' + i)); changed('sel'); return;
  }
  if (h && h.type === 'comp') { const c = activeLayer().components[h.k]; if (!openComponentInLine(c.ref)) openGlyphInTab(c.ref, true); return; } /* Glyphs: Grundglyphe in dieselbe Zeile (compnav.js) */
  if (h && h.type === 'anchor') { window.dispatchEvent(new CustomEvent('ff-anchor-rename', { detail: { k: h.k } })); return; } /* wie Glyphs: Doppelklick auf Anker = umbenennen */
  if (h && h.type === 'guide') { window.dispatchEvent(new CustomEvent(e.altKey ? 'ff-guide-edit' : 'ff-guide-rot', { detail: { k: h.k } })); return; } /* wie Glyphs: Doppelklick dreht um 90°, Alt+Doppelklick = Werte */
  if (it && it.i !== t.active) { t.active = it.i; app.sel.clear(); changed('active'); }
}
function onWheel(e) {
  if (!isVisible()) return; e.preventDefault(); const t = curTab(); const r = cv.getBoundingClientRect(); const sp = [e.clientX - r.left, e.clientY - r.top];
  if (e.ctrlKey || e.altKey || e.metaKey) { zoomAt(sp, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0022))); return; }
  t.view.ox -= e.shiftKey ? e.deltaY : e.deltaX; t.view.oy -= e.shiftKey ? 0 : e.deltaY; draw();
}
export function zoomAt(sp, f) { const t = curTab(); const v = t.view; const ns = Math.max(0.01, Math.min(60, v.s * f)); const k = ns / v.s; v.ox = sp[0] - (sp[0] - v.ox) * k; v.oy = sp[1] - (sp[1] - v.oy) * k; v.s = ns; draw(); }
export function zoomBy(f) { zoomAt([W / 2, H / 2], f); }
const ROT_CURSOR = 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\"><path d=\"M5 15a8 8 0 0 1 12-9\" fill=\"none\" stroke=\"white\" stroke-width=\"4\"/><path d=\"M5 15a8 8 0 0 1 12-9\" fill=\"none\" stroke=\"#1f4fae\" stroke-width=\"1.8\"/><path d=\"M14 3l4 3-4 3z M2 12l3 4 3-4z\" fill=\"#1f4fae\" stroke=\"white\" stroke-width=\"0.8\"/></svg>') + '") 12 12, crosshair';
function cursorFor(h) {
  const c = ui.ctrlSel && !ui.space ? (h && h.type !== 'path' ? 'pointer' : 'default') : EXTRA_TOOLS.has(app.tool) && !ui.space ? 'crosshair' : ui.space && ui.spaceZoom ? (ui.spaceZoom === 'out' ? 'zoom-out' : 'zoom-in') : app.tool === 'hand' || ui.space ? 'grab' : app.tool === 'zoom' ? 'zoom-in' : app.tool === 'text' ? 'text' : app.tool === 'draw' ? (h && h.type === 'seg' ? 'copy' : 'crosshair') : h && h.type !== 'path' ? 'pointer' : 'default';
  let cc = c; // Griffe des Auswahlrahmens: Pfeil-Cursor in Zugrichtung (wie Glyphs)
  if (app.tool === 'pivot' && !ui.space) cc = ui.pivotS && ui.mouseS && Math.hypot(ui.pivotS.x - ui.mouseS[0], ui.pivotS.y - ui.mouseS[1]) <= 6 ? 'move' : ROT_CURSOR;
  if (app.tool === 'select' && !ui.space && ui.boxH && ui.mouseS) { if (ui.pivotS && Math.hypot(ui.pivotS.x - ui.mouseS[0], ui.pivotS.y - ui.mouseS[1]) <= 6) cc = 'move'; else if (rotZone(ui.mouseS)) cc = ROT_CURSOR; const bh = ui.boxH.find((b) => Math.hypot(b.x - ui.mouseS[0], b.y - ui.mouseS[1]) <= 4.5); if (bh) cc = bh.ix === 1 ? 'ns-resize' : bh.iy === 1 ? 'ew-resize' : (bh.ix === 0) === (bh.iy === 0) ? 'nwse-resize' : 'nesw-resize'; }
  cv.style.cursor = cc;
}
/* Schloss-Symbol an gesperrten Hilfslinien (Handbuch „Lock Guides“) */
export function drawGuideLock(ctx, x, y, col) { ctx.save(); ctx.fillStyle = '#fff'; ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.rect(x - 4, y - 1.5, 8, 6); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y - 1.5, 2.6, Math.PI, 0); ctx.stroke(); ctx.restore(); }
function snap(p) { const g = gridStep(); return [round(p[0], g), round(p[1], g)]; }

// ---------- Auswählen und Bewegen ----------
// Alle Master: Punkt an derselben Stelle der Kurve (gleiches t) auch in den anderen Mastern einfügen
function insertOthers(name, before, h) {
  if (!app.settings.allMasters || app.bgEdit) return null; const g = app.font.glyph(name); const others = {};
  for (const M of app.font.masters) { if (M === app.master || !g.layers[M]) continue; const LM = g.layers[M]; if (layerStruct(LM) !== layerStruct(before)) continue; others[M] = clone(LM); insertNode(LM.paths[h.ci], h.i, h.t); }
  return others;
}
function selectDown(e, p, sp) {
  if (ui.pivotS && Math.hypot(ui.pivotS.x - sp[0], ui.pivotS.y - sp[1]) <= 6) { ui.drag = { kind: 'pivot', box: ui.pivotS.box }; return; }
  if (ui.boxH) { const rz = rotZone(sp); if (rz) { const name = activeGlyphName(); const before = snapshotLayer(name, app.master); ui.drag = { kind: 'rotate', name, master: app.master, before, orig: clone(before), box: rz.box, piv: e.altKey ? [(rz.box.x0 + rz.box.x1) / 2, (rz.box.y0 + rz.box.y1) / 2] : pivotOf(rz.box), /* Alt: um die Auswahlmitte (Handbuch) */ start: local(e), label: 'Rotate' }; return; } } // Drehpunkt gehört zur Auswahl: neue Auswahl = Mitte, mit Rotate around Point verstellt bleibt er auch fürs Drehen an den Ecken
  if (ui.boxH) { const bh = ui.boxH.find( /* Alt am Griff: von der Mitte aus skalieren (Handbuch) */(b) => Math.hypot(b.x - sp[0], b.y - sp[1]) <= 4.5); if (bh) { const name = activeGlyphName(); const before = snapshotLayer(name, app.master); ui.drag = { kind: 'scale', name, master: app.master, before, orig: clone(before), box: bh.box, ix: bh.ix, iy: bh.iy, start: local(e), label: 'Scale' }; return; } }
  const L = activeLayer(); let h = hit(p);
  /* Bedien-Abgleich E024 (Handbuch „Click a point or a segment to select it“): Einfachklick in die Fläche wählt nichts, sondern beginnt ein Auswahlrechteck; ein schon ganz gewählter Pfad lässt sich an der Fläche ziehen */
  if (h && h.type === 'path' && !(L.paths[h.ci] && L.paths[h.ci].pts.length && L.paths[h.ci].pts.every((_, i) => app.sel.has('n:' + h.ci + ':' + i)))) h = null;
  // Alt auf Segment: Klick = Gerade→Kurve bzw. Punkt einfügen; Ziehen = Segment mit festen Winkeln bzw. Pfad duplizieren
  if (h && h.type === 'seg' && e.altKey && !e.ctrlKey && !(app.sel.has('n:' + h.ci + ':' + h.i) && app.sel.has('n:' + h.ci + ':' + ((h.i + 1) % L.paths[h.ci].pts.length)))) { /* gewähltes Segment: Alt-Ziehen dupliziert (unten) */ ui.drag = { kind: 'altseg', h, shift: e.shiftKey, start: p, startS: sp }; return; }
  /* wie Glyphs: gewählte Hilfslinie außerhalb des Knaufs ziehen = um den Knauf drehen (Umschalt: 15°-Schritte) */
  if (h && h.type === 'guide' && !e.altKey) { const gd = L.guides[h.k]; const ks = toScreen([gd.x, gd.y], activeItem()); if (Math.hypot(ks[0] - sp[0], ks[1] - sp[1]) > 14 && !gd.lockAngle) { const name = activeGlyphName(); if (!e.shiftKey) app.sel.clear(); app.sel.add('g:' + h.k); changed('sel'); /* Handbuch: Ziehen außerhalb des Knopfs dreht die Hilfslinie – auch wenn sie noch nicht gewählt ist (juju 22.12.) */ ui.drag = { kind: 'guideRot', k: h.k, name, master: app.master, before: snapshotLayer(name, app.master), a0: +gd.angle || 0, m0: Math.atan2(p[1] - gd.y, p[0] - gd.x) }; return; } }
  if (!h) { if (!e.shiftKey) app.sel.clear(); ui.drag = { kind: 'band', start: p, startS: sp, base: new Set(app.sel), lasso: app.settings.lasso ? [p] : null, lassoS: app.settings.lasso ? [sp] : null }; changed('sel'); return; }
  let keys = [];
  if (h.type === 'seg') { const Pp = L.paths[h.ci], n = Pp.pts.length; keys = ['n:' + h.ci + ':' + h.i, 'n:' + h.ci + ':' + ((h.i + 1) % n)]; }
  else if (h.type === 'path') keys = L.paths[h.ci].pts.map((_, i) => 'n:' + h.ci + ':' + i);
  else keys = [selKey(h)];
  const allIn = keys.every((k) => app.sel.has(k));
  let unsel = null; if (e.shiftKey) { if (allIn) unsel = keys; else keys.forEach((k) => app.sel.add(k)); } // Umschalt-Klick auf Ausgewähltes: erst beim Loslassen ohne Ziehen abwählen, damit Umschalt-Ziehen geht
  else if (!allIn) { app.sel.clear(); keys.forEach((k) => app.sel.add(k)); }
  // Ziehen-Varianten wie Glyphs: Alt = Punkt gleitet / Griffwinkel bleibt / Duplikat; Strg+Alt = Nudge bzw. Gegengriff gleich lang
  const ca = e.altKey && e.ctrlKey, al = e.altKey && !e.ctrlKey; let mode = null, extra = null;
  const curveSeg = h.type === 'seg' && !isLine(segOf(L.paths[h.ci], h.i));
  /* wie Glyphs: Alt-Ziehen an einer bestehenden Auswahl (mehrere Punkte, ganzer Pfad, Komponente) dupliziert sie */
  const dupSel = al && allIn && !e.shiftKey && h.type !== 'handle' && [...app.sel].some((k) => k[0] === 'k' || k[0] === 'n'); /* juju 22.12.: Alt-Ziehen an einer Auswahl kopiert immer – ein Punkt, eine Linie (Segment) oder die ganze Form; Handbuch: Option-Ziehen dupliziert die Auswahl bzw. gewählte Segmente */ /* Handbuch: Alt-Ziehen an Teilpfaden dupliziert die gewählten Segmente */
  if (dupSel) mode = 'dup';
  else if (curveSeg && al && !e.shiftKey) { mode = 'segKeep'; extra = { ci: h.ci, i: h.i, t: h.t }; } /* Handbuch E049: Ziehen am Segment verschiebt beide Punkte samt Griffen; Alt-Ziehen ändert die Grifflängen bei gleichen Winkeln */
  else if (ca) mode = h.type === 'handle' ? 'equal' : 'nudge';
  else if (al && h.type === 'node') mode = L.paths[h.ci].pts[h.i].smooth ? 'slide' : 'noHandles';
  else if (al && h.type === 'handle') mode = 'keepDir';
  else if (al && (h.type === 'path' || h.type === 'comp' || h.type === 'seg' || h.type === 'anchor' || h.type === 'guide')) mode = 'dup'; /* Anker: Kopie mit „_“ am Namen (wie Glyphs) */
  const name = activeGlyphName(); const before = snapshotLayer(name, app.master);
  startMove(p, mode, extra, before); if (mode === 'dup') ui.drag.dupPending = true; /* Kopie erst beim Ziehen (Handbuch: Alt-Klick ohne Ziehen dupliziert nicht) */ if (unsel) ui.drag.unsel = unsel;
  if (h.type === 'handle' && keys.length === 1) ui.drag.handleKey = keys[0]; // Umschalt: Griff rastet waagrecht/senkrecht ein
  if (h.type === 'node' && !ca && (mode === null || mode === 'slide' || mode === 'noHandles')) ui.drag.altNode = L.paths[h.ci].pts[h.i].smooth ? 'slide' : 'noHandles'; // Alt auch während des Ziehens
  if (h.type === 'handle' && !ca && (mode === null || mode === 'keepDir')) ui.drag.altNode = 'keepDir'; // Alt auch mitten im Griff-Ziehen: Winkel bleibt
  if (mode === 'dup') ui.drag.label = 'Duplicate';
  changed('sel');
}
// Alt-Ziehen: ganze ausgewählte Pfade und Komponenten kopieren, Kopie wird gezogen
/* zusammenhängende gewählte Punkte eines teilweise gewählten Pfads (mind. 2 = mind. ein Segment); geschlossene Pfade über das Ende hinweg */
function selRuns(Pp, ci, min = 2) { /* min 1: auch einzelne Punkte (Alt-Ziehen kopiert sie, juju 22.12.) */
  const n = Pp.pts.length; const on = (i) => app.sel.has('n:' + ci + ':' + ((i % n + n) % n)); if (n < min) return []; const all = Pp.pts.every((_, i) => on(i)); if (all) return [];
  const runs = []; let start = 0; if (Pp.closed) { start = Pp.pts.findIndex((_, i) => !on(i)); }
  let cur = []; for (let k = 1; k <= n; k++) { const i = Pp.closed ? (start + k) % n : k - 1; if (on(i)) cur.push(i); else { if (cur.length >= min) runs.push(cur); cur = []; } if (!Pp.closed && k === n && cur.length >= min) runs.push(cur); }
  return runs;
}
function duplicateSel(L) {
  const whole = new Set(), comps = [];
  L.paths.forEach((Pp, ci) => { if (Pp.pts.length && Pp.pts.every((_, i) => app.sel.has('n:' + ci + ':' + i))) whole.add(ci); });
  const parts = []; L.paths.forEach((Pp, ci) => { if (!whole.has(ci)) for (const run of selRuns(Pp, ci, 1)) { const pts = run.map((i) => clone(Pp.pts[i])); pts[0].l = pts[0].a.slice(); pts[pts.length - 1].r = pts[pts.length - 1].a.slice(); pts[0].smooth = false; pts[pts.length - 1].smooth = false; const np = { ...clone({ ...Pp, pts: [] }), pts, closed: false }; delete np.locked; parts.push(np); } });
  for (const k of app.sel) { const s = k.split(':'); if (s[0] === 'k') comps.push(+s[1]); }
  const nsel = new Set();
  for (const ci of whole) { const nci = L.paths.length; L.paths.push(clone(L.paths[ci])); L.paths[nci].pts.forEach((_, i) => nsel.add('n:' + nci + ':' + i)); }
  for (const np of parts) { const nci = L.paths.length; L.paths.push(np); np.pts.forEach((_, i) => nsel.add('n:' + nci + ':' + i)); }
  for (const k of comps) { const nk = L.components.length; L.components.push(clone(L.components[k])); nsel.add('k:' + nk); }
  for (const k of app.sel) { const s = k.split(':'); if (s[0] !== 'g') continue; const g = (L.guides || [])[+s[1]]; if (!g) continue; const ng = L.guides.length; L.guides.push(clone(g)); nsel.add('g:' + ng); }
  for (const k of app.sel) { const s = k.split(':'); if (s[0] !== 'a') continue; const a = L.anchors[+s[1]]; if (!a) continue; let nm = a.name + '_'; while (L.anchors.some((x) => x.name === nm)) nm += '_'; const na = L.anchors.length; L.anchors.push({ ...clone(a), name: nm }); nsel.add('a:' + na); }
  if (nsel.size) app.sel = nsel;
}
function altSegClick(h, shift) {
  const L = activeLayer();
  if (isLine(segOf(L.paths[h.ci], h.i))) { // Alt+Klick auf Gerade: zur Kurve (Umschalt: Griffe waagrecht/senkrecht) wie Glyphs
    const name = activeGlyphName(), before = snapshotLayer(name, app.master); lineToCurve(L.paths[h.ci], h.i, shift);
    let others = null; if (app.settings.allMasters && !app.bgEdit && activeKey() === app.master) { const g = app.font.glyph(name); others = {}; for (const M of app.font.masters) { const LM = g.layers[M]; if (M === app.master || !LM || layerStruct(LM) !== layerStruct(before) || !isLine(segOf(LM.paths[h.ci], h.i))) continue; others[M] = clone(LM); lineToCurve(LM.paths[h.ci], h.i, shift); } }
    const n = L.paths[h.ci].pts.length; app.sel.clear(); app.sel.add('n:' + h.ci + ':' + h.i); app.sel.add('n:' + h.ci + ':' + ((h.i + 1) % n));
    recordLayer('Line to Curve', name, app.master, before, others); return;
  }
  // Alt+Klick auf Kurve: Punkt einfügen
  const name = activeGlyphName(), before = snapshotLayer(name, app.master);
  const others = insertOthers(name, before, h); const ni = insertNode(L.paths[h.ci], h.i, h.t); fixSel(h.ci, ni, +1); app.sel.clear(); app.sel.add('n:' + h.ci + ':' + ni);
  recordLayer('Insert Point', name, app.master, before, others);
}
// Alt-Ziehen auf Segment beginnt erst nach Bewegung
function altSegStart(d) {
  const L = activeLayer(), h = d.h, Pp = L.paths[h.ci], n = Pp.pts.length;
  const name = activeGlyphName(); const before = snapshotLayer(name, app.master);
  const whole = Pp.pts.every((_, i) => app.sel.has('n:' + h.ci + ':' + i)); /* ganze Form markiert: Alt-Ziehen dupliziert auch an einer Kurve */
  if (!isLine(segOf(Pp, h.i)) && !whole) { app.sel.clear(); app.sel.add('n:' + h.ci + ':' + h.i); app.sel.add('n:' + h.ci + ':' + ((h.i + 1) % n)); startMove(d.start, 'segKeep', { ci: h.ci, i: h.i, t: h.t }, before); }
  else { if (!Pp.pts.every((_, i) => app.sel.has('n:' + h.ci + ':' + i))) { app.sel.clear(); Pp.pts.forEach((_, i) => app.sel.add('n:' + h.ci + ':' + i)); } duplicateSel(L); startMove(d.start, 'dup', null, before); ui.drag.label = 'Duplicate'; }
  changed('sel');
}
function startMove(p, mode, extra, before) {
  const name = activeGlyphName(); const b = before || snapshotLayer(name, app.master);
  ui.drag = { kind: 'move', name, master: app.master, before: b, orig: snapshotLayer(name, app.master), start: p, label: mode === 'seg' || mode === 'segKeep' ? 'Edit Segment' : mode === 'nudge' ? 'Nudge' : 'Move', mode, extra };
}
const MAGNET_PX = 14;
// Magnet: liegt ein gezogener Punkt (y) bis 14 Bildschirmpixel neben einer Metriklinie, springt er genau darauf
/* Einrast-Ziele: die 5 Metriklinien und die äußere Kante jeder Overshoot-Zone (juju) */
export function snapYs() { const out = []; for (const m of metricLines()) { out.push(m.y); if (m.over) out.push(m.y + m.over); } return out; }
function magnetY(d, dv) {
  d.magY = null; const ys = snapYs(); if (!ys.length) return dv; const tol = MAGNET_PX / curTab().view.s; let best = null, by = null;
  for (const k of app.sel) { const s2 = k.split(':'); if (s2[0] !== 'n') continue; const q = d.orig.paths[+s2[1]] && d.orig.paths[+s2[1]].pts[+s2[2]]; if (!q) continue;
    const ny = q.a[1] + dv[1]; for (const y of ys) { const dd = y - ny; if (Math.abs(dd) <= tol && (best == null || Math.abs(dd) < Math.abs(best))) { best = dd; by = y; } } }
  d.magY = by;
  return best == null || Math.abs(best) < 1e-9 ? dv : [dv[0], dv[1] + best];
}
/* Einrasten an Hilfslinien (juju: eigener Schalter, unabhängig vom Metrik-Magnet) */
export function snapGuides() { const L = activeLayer(); const out = []; if (app.settings.guideSnap !== true || app.settings.showGuides === false) return out;
  ((L && L.guides) || []).forEach((g, k) => out.push({ g, id: 'l' + k })); ((((app.font && app.font.project.masterGuides) || {})[app.master]) || []).forEach((g, k) => { if (guideShown(g)) out.push({ g, id: 'm' + k }); }); return out; }
function guideSnapDv(d, dv, axis) {
  d.gSnap = null; const gs = snapGuides(); if (!gs.length) return dv; const tol = MAGNET_PX / curTab().view.s; let best = null;
  for (const k of app.sel) { const s2 = k.split(':'); let q = null;
    if (s2[0] === 'n') { const o = d.orig.paths[+s2[1]] && d.orig.paths[+s2[1]].pts[+s2[2]]; q = o && o.a; }
    else if (s2[0] === 'a') { const o = (d.orig.anchors || [])[+s2[1]]; q = o && [o.x, o.y]; }
    if (!q) continue; const x = q[0] + dv[0], y = q[1] + dv[1];
    for (const { g, id } of gs) { const a = (+g.angle || 0) * Math.PI / 180, nx = -Math.sin(a), ny = Math.cos(a); const dist = (x - g.x) * nx + (y - g.y) * ny; if (Math.abs(dist) > tol) continue;
      let c = [-dist * nx, -dist * ny];
      if (axis === 'x') { if (Math.abs(nx) < 1e-6) continue; c = [-dist / nx, 0]; if (Math.abs(c[0]) > tol) continue; }
      if (axis === 'y') { if (Math.abs(ny) < 1e-6) continue; c = [0, -dist / ny]; if (Math.abs(c[1]) > tol) continue; }
      if (d.magY != null && Math.abs(c[1]) > 1e-9) continue; /* Metriklinie hat schon eingerastet: Hilfslinie darf y nicht mehr ändern */
      const m = Math.hypot(c[0], c[1]); if (best == null || m < best.m) best = { m, c, id }; } }
  if (!best) return dv; d.gSnap = best.id; return [dv[0] + best.c[0], dv[1] + best.c[1]];
}
/* Ausrichten an Punkten anderer (nicht gewählter) Stellen: x bzw. y rastet ein, rote Hilfslinien zeigen es */
function nodeAlignDv(d, dv, axis) {
  const L0 = d.orig; if (!L0 || !L0.paths) return dv; const tol = MAGNET_PX / curTab().view.s; const near = 2 * tol; const selN = []; const others = []; d.alignHints = null; /* juju 22.12.: gleich stark wie das Einrasten an den Metriklinien; schwache Linie schon kurz davor */
  L0.paths.forEach((P, ci) => P.pts.forEach((q, i) => { (app.sel.has('n:' + ci + ':' + i) ? selN : others).push(q.a); }));
  if (!selN.length || selN.length > 8 || !others.length) return dv;
  let bx = null, by = null;
  for (const a of selN) { const x = a[0] + dv[0], y = a[1] + dv[1];
    for (const o of others) { const ddx = o[0] - x, ddy = o[1] - y;
      if (axis !== 'y' && Math.abs(ddx) <= tol && (bx == null || Math.abs(ddx) < Math.abs(bx.d))) bx = { d: ddx, x: o[0], from: o };
      if (axis !== 'x' && d.magY == null && !d.gSnap && Math.abs(ddy) <= tol && (by == null || Math.abs(ddy) < Math.abs(by.d))) by = { d: ddy, y: o[1], from: o };
      if (axis !== 'y' && Math.abs(ddx) > tol && Math.abs(ddx) <= near) (d.alignHints = d.alignHints || []).push({ x: o[0], from: o, to: [x, y] });
      if (axis !== 'x' && d.magY == null && Math.abs(ddy) > tol && Math.abs(ddy) <= near) (d.alignHints = d.alignHints || []).push({ y: o[1], from: o, to: [x, y] }); } }
  if (d.alignHints && d.alignHints.length > 6) d.alignHints.length = 6;
  if (!bx && !by) return dv; const nd = [dv[0] + (bx ? bx.d : 0), dv[1] + (by ? by.d : 0)];
  d.alignLines = []; if (bx) d.alignLines.push({ x: bx.x, from: bx.from }); if (by) d.alignLines.push({ y: by.y, from: by.from }); d.alignSel = selN.map((a) => [a[0] + nd[0], a[1] + nd[1]]);
  return nd;
}
/* Hilfslinie an Punkten einrasten: Abstand Punkt–Linie entlang der Normalen; gleich stark wie der Metrik-Magnet */
function guideToPointDv(d, dv) {
  const L0 = d.orig; if (!L0) return dv; const tol = MAGNET_PX / curTab().view.s; const pts = [];
  for (const P of L0.paths || []) for (const q of P.pts) pts.push(q.a);
  for (const a of L0.anchors || []) pts.push([a.x, a.y]);
  if (!pts.length) return dv; let best = null;
  for (const k of app.sel) { const g = (L0.guides || [])[+k.split(':')[1]]; if (!g) continue; const ang = ((+g.angle || 0) * Math.PI) / 180; const n = [-Math.sin(ang), Math.cos(ang)]; const gx = (+g.x || 0) + dv[0], gy = (+g.y || 0) + dv[1];
    for (const p of pts) { const dist = (p[0] - gx) * n[0] + (p[1] - gy) * n[1]; if (Math.abs(dist) <= tol && (!best || Math.abs(dist) < Math.abs(best.dist))) best = { dist, n, p }; } }
  if (!best) return dv; d.guidePt = best.p; return [dv[0] + best.n[0] * best.dist, dv[1] + best.n[1] * best.dist];
}
// gleicher Magnet für neue Punkte des Zeichenstifts
function magnetPt(p) { if (app.settings.metricMagnet === false) return p; const tol = MAGNET_PX / curTab().view.s; let b = null; for (const y of snapYs()) if (Math.abs(y - p[1]) <= tol && (b == null || Math.abs(y - p[1]) < Math.abs(b - p[1]))) b = y; return b == null ? p : [p[0], b]; }
function moveDrag(d, p, shift) {
  let dv = sub(p, d.start);
  if (d.dupPending) { if (Math.hypot(dv[0], dv[1]) * V().s < 3) return; d.dupPending = false; duplicateSel(activeLayer()); d.orig = snapshotLayer(d.name, d.master); }
  d.moved = true;
  if (shift && !d.handleKey) { dv = Math.abs(dv[0]) >= Math.abs(dv[1]) ? [dv[0], 0] : [0, dv[1]]; } // Umschalt: nur waagrecht oder senkrecht (90°), wie Glyphs
  const L = activeLayer();
  if (!d.mode && d.altNode) { L.paths = clone(d.orig.paths); }
  if (d.mode && d.mode !== 'dup') { L.paths = clone(d.orig.paths); dragSpecial(L, d, dv); if (d.mode === 'slide') g2Snap(L, 10 / V().s); changed('layer'); return; }
  d.magY = null; const shiftH = shift && !d.handleKey && dv[1] === 0; /* Umschalt waagrecht: Magnet darf y nicht ändern (juju) */
  if (!d.handleKey && app.sel.size && [...app.sel].every((k) => k[0] === 'k' && isAutoAligned(L, L.components[+k.split(':')[1]] || {}))) dv = [0, dv[1]]; /* automatisch ausgerichtete Komponenten: nur senkrecht (Handbuch D67/D79, compview.js) */
  if (d.noSnap) compSnapOff();
  if (!d.handleKey && !shiftH && !d.noSnap && L.components.length && L.paths.length) dv = compSnap(L, d.orig, app.sel, dv, 6 / V().s); /* Einrasten an Komponenten-Punkten (compview.js) */
  if (!d.handleKey && !shiftH && !d.noSnap && app.settings.metricMagnet !== false) dv = magnetY(d, dv); // juju-Wunsch (stärker als Glyphs): Punkte rasten an den 5 Metriklinien ein
  d.gSnap = null; if (!d.handleKey && !d.noSnap && app.settings.guideSnap === true) dv = guideSnapDv(d, dv, shift ? (dv[1] === 0 ? 'x' : dv[0] === 0 ? 'y' : null) : null); /* Einrasten an Hilfslinien (eigener Schalter) */
  d.guidePt = null; if (!d.noSnap && app.settings.guidePointSnap !== false && app.sel.size && [...app.sel].every((k) => k[0] === 'g')) dv = guideToPointDv(d, dv); /* juju 22.12.: Hilfslinien rasten beim Ziehen an Punkten ein (eigener Knopf) */
  d.alignLines = null; d.alignHints = null; if (!d.handleKey && !d.noSnap && app.settings.pointSnap !== false) dv = nodeAlignDv(d, dv, shift ? (dv[1] === 0 ? 'x' : dv[0] === 0 ? 'y' : null) : null); /* Handbuch: magnetische Ausrichtung an anderen Punkten (rote Linien) */
  moveSelection(L, d.orig, dv, true);
  if (shift && d.handleKey) { const k = d.handleKey.split(':'); const q = L.paths[+k[1]] && L.paths[+k[1]].pts[+k[2]]; const sd = k[3];
    if (q) { const v = sub(q[sd], q.a); q[sd] = Math.abs(v[0]) >= Math.abs(v[1]) ? [q[sd][0], q.a[1]] : [q.a[0], q[sd][1]];
      if (q.smooth) { const o = sd === 'l' ? 'r' : 'l'; const ol = len(sub(q[o], q.a)), nv = sub(q[sd], q.a), nl = len(nv); if (ol > 1e-6 && nl > 1e-6) q[o] = [Math.round((q.a[0] - nv[0] / nl * ol) * 100) / 100, Math.round((q.a[1] - nv[1] / nl * ol) * 100) / 100]; } } }
  changed('layer');
}
// Ziehen mit Sondertasten; L ist frisch aus d.orig kopiert
function dragSpecial(L, d, dv) {
  const g = gridStep(); const rp = (q) => [round(q[0], g), round(q[1], g)];
  if (d.mode === 'seg' || d.mode === 'segKeep') { segDrag(L, d.orig, d.extra, dv, d.mode === 'segKeep', rp); return; }
  if (d.mode === 'noHandles') { for (const k of app.sel) { const s = k.split(':'); if (s[0] !== 'n') continue; const q = L.paths[+s[1]].pts[+s[2]]; q.a = rp(add(q.a, dv)); } return; }
  // übrige Modi über die Punkt-Engine (dieselbe wie Pfeiltasten)
  const mode = d.mode === 'equal' ? 'normal' : d.mode;
  const paths = L.paths.map((Pp, ci) => ({ closed: Pp.closed, pts: Pp.pts.map((q, i) => { const n = app.sel.has('n:' + ci + ':' + i), hl = app.sel.has('h:' + ci + ':' + i + ':l'), hr = app.sel.has('h:' + ci + ':' + i + ':r'); return { a: q.a.slice(), l: q.l.slice(), r: q.r.slice(), smooth: q.smooth, sel: n ? 'a' : hl && hr ? 'lr' : hl ? 'l' : hr ? 'r' : '' }; }) }));
  const res = peMove(paths, { dx: dv[0], dy: dv[1], mode, equal: d.mode === 'equal', grid: d.mode === 'slide' ? 0 : g });
  res.paths.forEach((Pp, ci) => Pp.pts.forEach((q, i) => { const o = L.paths[ci].pts[i]; o.a = q.a; o.l = q.l; o.r = q.r; }));
  const rest = new Set([...app.sel].filter((k) => k[0] !== 'n' && k[0] !== 'h')); if (rest.size) { const keep = app.sel; app.sel = rest; moveSelection(L, d.orig, dv, true); app.sel = keep; }
}
// Kurvensegment direkt ziehen: Griffe so ändern, dass der gepackte Kurvenpunkt der Maus folgt (Alt: Winkel bleiben)
function segDrag(L, orig, ex, dv, keep, rp) {
  const Pp = L.paths[ex.ci], O = orig.paths[ex.ci]; const n = Pp.pts.length; const j = (ex.i + 1) % n;
  const t = Math.min(0.95, Math.max(0.05, ex.t)); const b1 = 3 * (1 - t) * (1 - t) * t, b2 = 3 * (1 - t) * t * t;
  const A = O.pts[ex.i], B = O.pts[j]; let d1, d2;
  if (keep) {
    const v1 = sub(A.r, A.a), v2 = sub(B.l, B.a); const l1 = len(v1), l2 = len(v2); if (l1 < 1e-6 || l2 < 1e-6) return;
    const u1 = mul(v1, 1 / l1), u2 = mul(v2, 1 / l2);
    // b1*s1*u1 + b2*s2*u2 = dv (2x2), bei parallelen Griffen Kleinste-Quadrate
    const a11 = b1 * u1[0], a12 = b2 * u2[0], a21 = b1 * u1[1], a22 = b2 * u2[1]; const det = a11 * a22 - a12 * a21;
    let s1, s2; if (Math.abs(det) > 1e-6) { s1 = (dv[0] * a22 - a12 * dv[1]) / det; s2 = (a11 * dv[1] - a21 * dv[0]) / det; }
    else { const pr = dv[0] * u1[0] + dv[1] * u1[1]; const w = b1 * b1 + b2 * b2; s1 = pr * b1 / w; s2 = pr * b2 / w; }
    s1 = Math.max(-l1 + 1, s1); s2 = Math.max(-l2 + 1, s2);
    d1 = mul(u1, s1); d2 = mul(u2, s2);
  } else { const w = b1 * b1 + b2 * b2; d1 = mul(dv, b1 / w); d2 = mul(dv, b2 / w); }
  Pp.pts[ex.i].r = rp(add(A.r, d1)); Pp.pts[j].l = rp(add(B.l, d2));
  // glatte Punkte: Gegengriff mitdrehen (Länge bleibt)
  for (const [k, side, oth] of [[ex.i, 'r', 'l'], [j, 'l', 'r']]) { const q = Pp.pts[k]; if (!q.smooth || same(q[oth], q.a)) continue; const dir = sub(q.a, q[side]); const l = len(dir); const ol = len(sub(q[oth], q.a)); if (l > 0.01) q[oth] = add(q.a, mul(dir, ol / l)); }
}
// Auswahl um dv verschieben (auf Raster); orig = Stand vor dem Ziehen
export function moveSelection(L, orig, dv, toGrid) {
  const g = toGrid ? gridStep() : 0;
  const nodeSel = new Set(), hSel = [];
  for (const k of app.sel) { const s = k.split(':'); if (s[0] === 'n') nodeSel.add(s[1] + ':' + s[2]); if (s[0] === 'h') hSel.push(s); }
  // Knoten: mit ihren Griffen
  for (const key of nodeSel) {
    const [ci, i] = key.split(':').map(Number); const o = orig.paths[ci] && orig.paths[ci].pts[i]; const q = L.paths[ci] && L.paths[ci].pts[i]; if (!o || !q) continue;
    const ny = o.a[1] + dv[1], onLine = ui.drag && ui.drag.magY != null && Math.abs(ny - ui.drag.magY) < 1e-6; // eingerastet: Metriklinie geht vor dem Raster
    const na = [round(o.a[0] + dv[0], g), onLine ? ui.drag.magY : round(ny, g)]; const dd = sub(na, o.a);
    q.a = na; q.l = add(o.l, dd); q.r = add(o.r, dd);
  }
  // Griffe ohne ihren Knoten
  for (const s of hSel) {
    const ci = +s[1], i = +s[2], side = s[3]; if (nodeSel.has(ci + ':' + i)) continue;
    const o = orig.paths[ci].pts[i], q = L.paths[ci].pts[i];
    q[side] = [round(o[side][0] + dv[0], g), round(o[side][1] + dv[1], g)];
    const other = side === 'l' ? 'r' : 'l';
    if (q.smooth && !app.sel.has('h:' + ci + ':' + i + ':' + other) && !same(o[other], o.a)) {
      const dir = sub(q.a, q[side]); const l = len(dir); const ol = len(sub(o[other], o.a));
      if (l > 0.01) q[other] = add(q.a, mul(dir, ol / l));
    }
  }
  // Glatte Knoten neben bewegten Knoten: Griff entlang einer Geraden ausrichten
  for (const key of nodeSel) {
    const [ci, i] = key.split(':').map(Number); const Pp = L.paths[ci]; if (!Pp) continue; const n = Pp.pts.length;
    for (const j of [i - 1, i + 1]) {
      if (!Pp.closed && (j < 0 || j >= n)) continue; const jj = (j + n) % n; if (nodeSel.has(ci + ':' + jj)) continue;
      const q = Pp.pts[jj]; if (!q.smooth) continue;
      // Liegt zwischen q und dem bewegten Knoten eine Gerade? Dann Griff auf der anderen Seite in Linienrichtung drehen
      const lineSide = j === i - 1 ? 'r' : 'l'; const other = lineSide === 'r' ? 'l' : 'r';
      const moved = Pp.pts[i]; const nearH = lineSide === 'r' ? q.r : q.l, farH = lineSide === 'r' ? moved.l : moved.r;
      if (same(nearH, q.a) && same(farH, moved.a) && !same(q[other], q.a)) { const dir = sub(q.a, moved.a); const l = len(dir); const ol = len(sub(q[other], q.a)); if (l > 0.01) q[other] = add(q.a, mul(dir, ol / l)); }
    }
  }
  // Anker, Komponenten
  for (const k of app.sel) {
    const s = k.split(':');
    if (s[0] === 'a') { const o = orig.anchors[+s[1]], a = L.anchors[+s[1]]; if (o && a) { a.x = round(o.x + dv[0], g); a.y = round(o.y + dv[1], g); } }
    if (s[0] === 'k') { const o = orig.components[+s[1]], c = L.components[+s[1]]; if (o && c) { c.x = round((+o.x || 0) + dv[0], g); c.y = round((+o.y || 0) + dv[1], g); } }
    if (s[0] === 'g') { const o = (orig.guides || [])[+s[1]], gd = (L.guides || [])[+s[1]]; if (o && gd) { gd.x = round(o.x + dv[0], g); gd.y = round(o.y + dv[1], g); } }
  }
}
function bandSelect(d, shift, nodesOnly) {
  const L = activeLayer(); const t = d.slant || 0; const ux = (q) => q[0] - (q[1] - d.start[1]) * t; /* schräge Auswahl: in die gerade Form zurückscheren */
  const x0 = Math.min(d.start[0], ux(d.cur)), x1 = Math.max(d.start[0], ux(d.cur)), y0 = Math.min(d.start[1], d.cur[1]), y1 = Math.max(d.start[1], d.cur[1]);
  const inRect = (q) => { const x = ux(q); return x >= x0 && x <= x1 && q[1] >= y0 && q[1] <= y1; };
  const poly = d.lasso && d.lasso.length > 2 ? d.lasso : null;
  const inPoly = (q) => { let c = false; for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) { const A = poly[a], B = poly[b]; if ((A[1] > q[1]) !== (B[1] > q[1]) && q[0] < (B[0] - A[0]) * (q[1] - A[1]) / (B[1] - A[1]) + A[0]) c = !c; } return c; };
  const inR = d.lasso ? (q) => !!poly && inPoly(q) : inRect;
  app.sel = new Set(shift ? d.base : []);
  /* Handbuch: mit Umschalt erweitert ODER verringert der Rahmen die Auswahl – schon Gewähltes im Rahmen wird abgewählt */
  const tog = (k) => { if (shift && d.base && d.base.has(k)) app.sel.delete(k); else app.sel.add(k); };
  L.paths.forEach((Pp, ci) => !pathOff(Pp, ci) && Pp.pts.forEach((q, i) => { if (inR(q.a)) tog('n:' + ci + ':' + i); if (!nodesOnly) for (const s of ['l', 'r']) if (!same(q[s], q.a) && inR(q[s])) tog('h:' + ci + ':' + i + ':' + s); }));
  L.anchors.forEach((a, k) => { if (inR([a.x, a.y])) tog('a:' + k); });
  if (!nodesOnly && L.paths.length) return; /* Glyphs: Rahmen-Ziehen ignoriert Komponenten außer mit Alt (bzw. wenn es nur Komponenten gibt) */
  L.components.forEach((c, k) => { if (c.locked) return; const b = pathsBounds(compPaths(c)); if (b && inR([b.xMin, b.yMin]) && inR([b.xMax, b.yMax]) && inR([b.xMin, b.yMax]) && inR([b.xMax, b.yMin])) tog('k:' + k); });
}
// Auswahl-Indizes nach Einfügen (+1) / Löschen (-1) eines Punktes verschieben
function fixSel(ci, at, delta) {
  const out = new Set(); for (const k of app.sel) { const s = k.split(':'); if ((s[0] === 'n' || s[0] === 'h') && +s[1] === ci && +s[2] >= at) s[2] = String(+s[2] + delta); out.add(s.join(':')); } app.sel = out;
}

// ---------- Stift ----------
function penDown(e, p0) {
  const L = activeLayer(); const name = activeGlyphName(); const p = magnetPt(snap(p0));
  const before = snapshotLayer(name, app.master);
  const h = hit(p0);
  let cur = ui.pen && L.paths[ui.pen.ci] && !L.paths[ui.pen.ci].closed ? ui.pen : null;
  // An Endpunkt eines offenen Pfades: fortsetzen oder schließen
  if (h && h.type === 'node') {
    const Pp = L.paths[h.ci];
    if (cur && h.ci === cur.ci && Pp.pts.length > 1 && ((cur.end === 1 && h.i === 0) || (cur.end === 0 && h.i === Pp.pts.length - 1))) {
      Pp.closed = true; if (cur.end === 0) { /* Anfang gezeichnet: nichts */ }
      ui.drag = { kind: 'pen', name, master: app.master, before, ci: h.ci, i: h.i, start: Pp.pts[h.i].a.slice(), closing: true, label: 'Close Path' }; ui.pen = null; app.sel.clear(); app.sel.add('n:' + h.ci + ':' + h.i); changed('layer'); return;
    }
    if (cur && h.ci === cur.ci && h.i === (cur.end === 0 ? 0 : Pp.pts.length - 1)) { /* eigener letzter Punkt nochmal: kein zweiter Punkt an derselben Stelle, Ziehen formt nur die Griffe */
      ui.drag = { kind: 'pen', name, master: app.master, before, ci: h.ci, i: h.i, start: Pp.pts[h.i].a.slice(), label: 'Zeichnen' }; app.sel.clear(); app.sel.add('n:' + h.ci + ':' + h.i); changed('sel'); return; }
    if (cur && h.ci !== cur.ci && !Pp.closed && (h.i === 0 || h.i === Pp.pts.length - 1)) { /* Ende eines ANDEREN offenen Pfads: beide Pfade verbinden */
      const rev = (pts) => pts.slice().reverse().map((q) => ({ ...q, l: q.r, r: q.l }));
      const nB = Pp.pts.length; const bFirst = h.i === 0;
      const join = (LX) => { const A0 = LX.paths[cur.ci], P2 = LX.paths[h.ci]; const A = cur.end === 0 ? rev(A0.pts) : A0.pts; const B = bFirst ? P2.pts : rev(P2.pts); const ji = A.length; A0.pts = A.concat(B); LX.paths.splice(h.ci, 1); return ji; };
      let others = null; if (app.settings.allMasters && !app.bgEdit && activeKey() === app.master) { const g = app.font.glyph(name); others = {}; /* alle Master: dieselbe Verbindung in jedem kompatiblen Master */
        for (const M of app.font.masters) { const LM = g.layers[M]; if (M === app.master || !LM || layerStruct(LM) !== layerStruct(before) || !LM.paths[h.ci] || LM.paths[h.ci].pts.length !== nB) continue; others[M] = clone(LM); join(LM); } }
      const ji = join(L); const ci2 = cur.ci > h.ci ? cur.ci - 1 : cur.ci; const A0 = L.paths[ci2];
      ui.pen = null; app.sel.clear(); app.sel.add('n:' + ci2 + ':' + ji);
      ui.drag = { kind: 'pen', name, master: app.master, before, others, ci: ci2, i: ji, start: A0.pts[ji].a.slice(), closing: true, label: 'Connect Paths' }; changed('layer'); return; }
    if (!Pp.closed && (h.i === 0 || h.i === Pp.pts.length - 1) && !cur) { ui.pen = { ci: h.ci, end: h.i === 0 && Pp.pts.length > 1 ? 0 : 1 }; app.sel.clear(); app.sel.add('n:' + h.ci + ':' + h.i); changed('sel'); return; }
    if (!cur && !e.altKey && !e.shiftKey) { /* wie Glyphs: Klick mit dem Zeichenwerkzeug auf einen Punkt öffnet den Pfad dort (geschlossen → offen, offen → zwei Pfade) */
      const n = Pp.pts.length; const cl = (q) => ({ ...q, a: q.a.slice(), l: q.l.slice(), r: q.r.slice() });
      if (Pp.closed && n > 1) { const rot = Pp.pts.slice(h.i).concat(Pp.pts.slice(0, h.i)).map(cl); const first = rot[0], last = cl(first); first.l = first.a.slice(); last.r = last.a.slice(); first.smooth = last.smooth = false; Pp.pts = rot.concat([last]); Pp.closed = false; app.sel.clear(); app.sel.add('n:' + h.ci + ':0'); recordLayer('Open Path', name, app.master, before); changed('layer'); return; }
      if (!Pp.closed && h.i > 0 && h.i < n - 1) { const a = Pp.pts.slice(0, h.i + 1).map(cl), b = Pp.pts.slice(h.i).map(cl); a[a.length - 1].r = a[a.length - 1].a.slice(); b[0].l = b[0].a.slice(); a[a.length - 1].smooth = b[0].smooth = false; Pp.pts = a; L.paths.splice(h.ci + 1, 0, { ...Pp, pts: b }); app.sel.clear(); app.sel.add('n:' + h.ci + ':' + (a.length - 1)); recordLayer('Open Path', name, app.master, before); changed('layer'); return; } }
    if (!cur) { app.sel.clear(); app.sel.add('n:' + h.ci + ':' + h.i); changed('sel'); return; } // vorhandener Punkt: nur wählen (Doppelklick schaltet Ecke ↔ rund)
  }
  // Auf einer Kurve: Punkt einfügen
  if (!cur && h && h.type === 'seg' && e.altKey && !e.ctrlKey && isLine(segOf(L.paths[h.ci], h.i))) { altSegClick(h, e.shiftKey); changed('layer'); return; } // Alt+Klick auf Gerade auch im Zeichenwerkzeug: zur Kurve
  if (!cur && h && h.type === 'seg' && e.shiftKey) { const ts = specialTs(segOf(L.paths[h.ci], h.i)); if (ts.length) h.t = ts.reduce((b, t) => (Math.abs(t - h.t) < Math.abs(b - h.t) ? t : b)); } // Umschalt: an Extrem-/Wendepunkt
  if (!cur && h && h.type === 'seg') { const others = insertOthers(name, before, h); const ni = insertNode(L.paths[h.ci], h.i, h.t); fixSel(h.ci, ni, 1); app.sel.clear(); app.sel.add('n:' + h.ci + ':' + ni); ui.drag = { kind: 'insert', name, master: app.master, before, others, label: 'Insert Point' }; changed('layer'); return; }
  let pt = p;
  if (cur && e.shiftKey) { const Pp = L.paths[cur.ci]; const last = Pp.pts[cur.end === 0 ? 0 : Pp.pts.length - 1].a; pt = constrain45(last, p); }
  const node = { a: pt.slice(), l: pt.slice(), r: pt.slice(), smooth: false };
  let ci, i;
  if (cur) { const Pp = L.paths[cur.ci]; if (cur.end === 0) { Pp.pts.unshift(node); i = 0; } else { Pp.pts.push(node); i = Pp.pts.length - 1; } ci = cur.ci; }
  else { L.paths.push({ closed: false, pts: [node] }); ci = L.paths.length - 1; i = 0; ui.pen = { ci, end: 1 }; }
  app.sel.clear(); app.sel.add('n:' + ci + ':' + i);
  ui.drag = { kind: 'pen', name, master: app.master, before, ci, i, start: pt.slice(), label: 'Zeichnen' };
  changed('layer');
}
function penDrag(d, p0, e) {
  if (d.kind !== 'pen') return; const L = activeLayer(); const Pp = L.paths[d.ci]; if (!Pp) return; const q = Pp.pts[d.i];
  let p = snap(p0);
  if (d.spaceMove) { if (d.spaceLast) { const dd = sub(p, d.spaceLast); for (const k of ['a', 'l', 'r']) q[k] = add(q[k], dd); d.start = add(d.start, dd); if (d.frozen) d.frozen = add(d.frozen, dd); changed('layer'); } d.spaceLast = p; return; } d.spaceLast = null; /* Leertaste: neuen Punkt samt Griffen verschieben */ if (e.shiftKey) p = constrain45(d.start, p);
  const dv = sub(p, d.start); if (len(dv) * V().s < 3) return;
  // Ziehen = Griffe: in Zeichenrichtung r (am Ende) bzw. l (am Anfang)
  const forward = !(ui.pen && ui.pen.end === 0) || d.closing;
  const out = forward ? 'r' : 'l', inn = forward ? 'l' : 'r';
  // wie Glyphs: mit Alt nur den ausgehenden Griff ziehen – der eingehende bleibt, wo er beim Drücken war (Ecke)
  if (e.altKey) { if (!d.frozen) d.frozen = d.dragged && !d.closing ? q[inn].slice() : d.closing ? q[inn].slice() : d.start.slice(); q[out] = add(d.start, dv); q[inn] = d.frozen; q.smooth = false; }
  else if (e.ctrlKey && d.dragged) { /* wie Glyphs (⌘): nur der nächste Griff ändert die Länge, beide bleiben in einer Linie */
    d.frozen = null; if (d.innLen == null) d.innLen = len(sub(q[inn], d.start)); const l = len(dv) || 1; q[out] = add(d.start, dv); q[inn] = [d.start[0] - dv[0] / l * d.innLen, d.start[1] - dv[1] / l * d.innLen]; q.smooth = true; }
  else { d.frozen = null; d.innLen = null; q[out] = add(d.start, dv); q[inn] = sub(d.start, dv); q.smooth = true; }
  d.dragged = true;
  changed('layer');
}
function constrain45(a, p) { const d = sub(p, a); const ang = Math.round(Math.atan2(d[1], d[0]) / (Math.PI / 4)) * (Math.PI / 4); const l = len(d); return [round(a[0] + Math.cos(ang) * l, 1), round(a[1] + Math.sin(ang) * l, 1)]; }
export function penBusy() { return !!(ui.pen); } /* Zeichnen: offener Pfad in Arbeit */
export function penFinish() { ui.pen = null; app.sel.clear(); changed('sel'); }

// ---------- Text-Werkzeug ----------
function placeCaret(e) {
  { const t0 = curTab(); if (e.shiftKey) { if (t0.selA == null) t0.selA = t0.cursor ?? t0.text.length; } else t0.selA = null; }
  const t = curTab(); const w = world(e); const items = layout(t); const p = P();
  // nächste Zeile, dann nächste Lücke
  let bestI = t.text.length, bd = Infinity;
  if (items.vertical) { t.cursor = vertCaretIndex(items, w, t.text.length); syncActiveFromCaret(t); ui.caretOn = true; changed('active'); return; }
  const lines = new Map(); for (const it of items) { if (!lines.has(it.y)) lines.set(it.y, []); lines.get(it.y).push(it); }
  let ly = 0, lbd = Infinity; for (const y of lines.keys()) { const d = Math.abs(w[1] - (y + (p.ascender + p.descender) / 2)); if (d < lbd) { lbd = d; ly = y; } }
  const row = lines.get(ly) || [];
  for (const it of row) { if (it.nl) { const d = Math.abs(w[0] - it.x); if (d < bd) { bd = d; bestI = it.i; } continue; } for (const [x, idx] of (items.rtl ? [[it.x + it.w, it.i], [it.x, it.i + 1]] : [[it.x, it.i], [it.x + it.w, it.i + 1]])) { const d = Math.abs(w[0] - x); if (d < bd) { bd = d; bestI = idx; } } }
  if (!row.length) bestI = t.text.length;
  t.cursor = bestI; syncActiveFromCaret(t); ui.caretOn = true; changed('active');
}
export function syncActiveFromCaret(t) { /* Handbuch: im Textmodus ist die aktuelle Glyphe die NACH der Schreibmarke; am Zeilen-/Textende die davor */ const c = t.cursor ?? 0; const i = c < t.text.length && t.text[c] !== '\n' ? c : c - 1; if (i >= 0 && i < t.text.length && t.text[i] !== '\n') t.active = i; }
function caretPos(t, items) {
  const c = t.cursor ?? t.text.length; const it = items.find((x) => x.i === c);
  if (it) return items.rtl ? { x: it.x + it.w + (it.kern || 0) / 2, y: it.y } : { x: it.x - (it.kern || 0) / 2, y: it.y };
  const e = items.end; return { x: e.x, y: e.y };
}
export function textRange(t) { t = t || curTab(); if (!t || t.selA == null || t.cursor == null || t.selA === t.cursor) return null; return [Math.min(t.selA, t.cursor), Math.max(t.selA, t.cursor)]; }
/* Namen der im Text-Werkzeug markierten Glyphen (für Filter und Befehle, wie Glyphs) */
export function textSelNames() { const t = curTab(); const rg = t && t.type === 'edit' && app.tool === 'text' && textRange(t); if (!rg) return null; return [...new Set(t.text.slice(rg[0], rg[1]).filter((n) => n !== '\n' && app.font.glyph(n)))]; }
export function textSelectAll() { const t = curTab(); t.selA = 0; t.cursor = t.text.length; syncActiveFromCaret(t); changed('active'); }
function delRange(t) { const rg = textRange(t); t.selA = null; if (!rg) return false; t.text.splice(rg[0], rg[1] - rg[0]); t.cursor = rg[0]; return true; }
export function textKey(e) {
  const t = curTab(); if (t.cursor == null) t.cursor = t.text.length;
  if (ui.slash != null) return false;
  if (t.vertical && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { t.cursor = Math.max(0, Math.min(t.text.length, t.cursor + (e.key === 'ArrowUp' ? -1 : 1))); syncActiveFromCaret(t); changed('active'); return true; }
  if (t.rtl && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { t.cursor = Math.max(0, Math.min(t.text.length, t.cursor + (e.key === 'ArrowLeft' ? 1 : -1))); syncActiveFromCaret(t); changed('active'); return true; }
  if (/^(ArrowLeft|ArrowRight|Home|End)$/.test(e.key)) { if (e.shiftKey) { if (t.selA == null) t.selA = t.cursor; } else if (t.selA != null) { const rg = textRange(t); t.selA = null; if (rg && /^Arrow/.test(e.key)) { t.cursor = e.key === 'ArrowLeft' ? rg[0] : rg[1]; syncActiveFromCaret(t); changed('active'); return true; } } }
  if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !t.vertical) { /* Zeile hoch/runter wie in jedem Texteditor (Handbuch: übliche Textsteuerung) */
    const items = layout(t); const cp = caretPos(t, items); const dir = e.key === 'ArrowUp' ? 1 : -1; const ys = [...new Set(items.filter((x) => !x.nl).map((x) => x.y))];
    const ty = ys.filter((y) => (dir > 0 ? y > cp.y + 1 : y < cp.y - 1)).sort((a, b) => (dir > 0 ? a - b : b - a))[0];
    if (ty == null) { if (e.shiftKey && t.selA == null) t.selA = t.cursor; else if (!e.shiftKey) t.selA = null; t.cursor = dir > 0 ? 0 : t.text.length; syncActiveFromCaret(t); changed('active'); return true; }
    let best = null; for (const x of items) { if (x.nl || Math.abs(x.y - ty) > 1) continue; for (const [pos, xx] of [[x.i, x.x], [x.i + 1, x.x + x.w]]) { const d = Math.abs(xx - cp.x); if (!best || d < best.d) best = { d, pos }; } }
    if (best) { if (e.shiftKey) { if (t.selA == null) t.selA = t.cursor; } else t.selA = null; t.cursor = best.pos; syncActiveFromCaret(t); changed('active'); } return true; }
  if (e.key === 'ArrowLeft') { t.cursor = Math.max(0, t.cursor - 1); syncActiveFromCaret(t); changed('active'); return true; }
  if (e.key === 'ArrowRight') { t.cursor = Math.min(t.text.length, t.cursor + 1); syncActiveFromCaret(t); changed('active'); return true; }
  /* Bedien-Abgleich K111 (Handbuch „Change the Current Glyph“): Pos1/Ende wechseln die Glyphe (Umschalt: wie in der Übersicht sichtbar); Strg+Pos1/Ende springt an Textanfang/-ende */
  if ((e.key === 'Home' || e.key === 'End') && !e.ctrlKey && !e.metaKey) { runCmd((e.key === 'Home' ? 'prevGlyph' : 'nextGlyph') + (e.shiftKey ? 'F' : '')); return true; }
  if (e.key === 'Home') { if (e.shiftKey && t.selA == null) t.selA = t.cursor; else if (!e.shiftKey) t.selA = null; t.cursor = 0; syncActiveFromCaret(t); changed('active'); return true; }
  if (e.key === 'End') { if (e.shiftKey && t.selA == null) t.selA = t.cursor; else if (!e.shiftKey) t.selA = null; t.cursor = t.text.length; syncActiveFromCaret(t); changed('active'); return true; }
  if ((e.key === 'Backspace' || e.key === 'Delete') && delRange(t)) { syncActiveFromCaret(t); changed('text'); return true; }
  if (e.key === 'Backspace') { if (t.cursor > 0) { t.text.splice(t.cursor - 1, 1); t.cursor--; syncActiveFromCaret(t); changed('text'); } return true; }
  if (e.key === 'Delete') { if (t.cursor < t.text.length) { t.text.splice(t.cursor, 1); syncActiveFromCaret(t); changed('text'); } return true; }
  if (e.key === 'Enter') { insertText(['\n']); return true; }
  if (e.key === '/' ) { openSlash(); return true; }
  const altGr = e.getModifierState && e.getModifierState('AltGraph');
  if ([...e.key].length === 1 && ((!e.ctrlKey && !e.altKey) || altGr) && !e.metaKey) { insertText([app.font.glyphForChar(e.key)]); return true; }
  return false;
}
export function insertText(names) {
  const t = curTab(); if (t.cursor == null) t.cursor = t.text.length; if (app.tool === 'text') delRange(t); else t.selA = null;
  t.text.splice(t.cursor, 0, ...names); t.cursor += names.length; syncActiveFromCaret(t); ui.caretOn = true; changed('text'); ensureVisible();
}
/* Edit › Find… in der Edit-Ansicht wie Glyphs: Glyphen suchen (mehrere Wörter, Name/Unicode/Alle),
   mehrere Treffer mit Umschalt/Strg wählen, Enter fügt sie an der Schreibmarke ein */
export function openFindInsert() {
  let box = document.getElementById('findIns');
  if (!box) { box = document.createElement('div'); box.id = 'findIns'; document.getElementById('editWrap').appendChild(box); }
  const scope0 = app.settings.findScope || 'name';
  box.innerHTML = '<div class="fiHd"><b>Find Glyphs</b><span class="fiScope">' + [['name', 'Name'], ['uni', 'Unicode'], ['all', 'All']].map(([k, l]) => '<button data-fs="' + k + '" class="' + (k === scope0 ? 'on' : '') + '">' + l + '</button>').join('') + '</span></div><input placeholder="Search, e.g. a dieresis" spellcheck="false"><ul></ul><div class="fiFt muted">Shift/Ctrl-click for several · Enter inserts</div>';
  box.hidden = false; const inp = box.querySelector('input'), list = box.querySelector('ul'); let res = [], on = new Set(), last = 0;
  const scope = () => app.settings.findScope || 'name';
  const hit = (g, w) => { const n = g.name.toLowerCase(); const u = g.unicode != null ? g.unicode.toString(16).toUpperCase().padStart(4, '0') : ''; const ch = g.unicode != null ? String.fromCodePoint(g.unicode) : '';
    const byU = (w.length === 1 && ch === w) || (u && u.toLowerCase().startsWith(w.replace(/^u\+/, ''))); if (scope() === 'uni') return byU;
    if (scope() === 'all') return n.includes(w) || byU || String(g.category || '').toLowerCase().includes(w) || String(g.script || '').toLowerCase().includes(w); return n.includes(w); };
  const render = () => { const ws = inp.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    res = ws.length ? app.font.glyphs.filter((g) => ws.every((w) => hit(g, w))).slice(0, 300) : app.font.glyphs.slice(0, 300); on = new Set(res.length ? [0] : []); last = 0; paint(); };
  const paint = () => { list.innerHTML = res.map((g, k) => '<li data-k="' + k + '" class="' + (on.has(k) ? 'on' : '') + '"><span>' + esc(g.name) + '</span><em>' + (g.unicode != null ? g.unicode.toString(16).toUpperCase().padStart(4, '0') : '') + '</em></li>').join(''); const el = list.querySelector('li[data-k="' + last + '"]'); if (el) el.scrollIntoView({ block: 'nearest' }); };
  const close = (ok) => { if (ok && on.size) { const t = curTab(); if (t.cursor == null) t.cursor = t.active + 1; insertText([...on].sort((a, b) => a - b).map((k) => res[k].name)); } box.hidden = true; inp.onkeydown = null; draw(); };
  box.onmousedown = (e) => { const b = e.target.closest('[data-fs]'); if (b) { e.preventDefault(); app.settings.findScope = b.dataset.fs; saveSettings(); box.querySelectorAll('[data-fs]').forEach((x) => x.classList.toggle('on', x === b)); render(); return; }
    const li = e.target.closest('li'); if (!li) return; e.preventDefault(); const k = +li.dataset.k;
    if (e.shiftKey) { const [a, z] = [Math.min(last, k), Math.max(last, k)]; for (let i = a; i <= z; i++) on.add(i); } else if (e.ctrlKey || e.metaKey) { if (on.has(k)) on.delete(k); else on.add(k); } else on = new Set([k]); last = k; paint(); };
  list.ondblclick = (e) => { const li = e.target.closest('li'); if (li) { on = new Set([+li.dataset.k]); close(true); } };
  inp.oninput = render;
  inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); close(true); } else if (e.key === 'Escape') { e.preventDefault(); close(false); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const k = Math.max(0, Math.min(res.length - 1, last + (e.key === 'ArrowDown' ? 1 : -1))); if (e.shiftKey) on.add(k); else on = new Set([k]); last = k; paint(); } };
  inp.onblur = () => setTimeout(() => { if (!box.hidden && !box.contains(document.activeElement)) close(false); }, 150);
  render(); inp.focus();
}
// „/Name“ eintippen wie in Glyphs
function openSlash() {
  const box = document.getElementById('slashBox'), inp = box.querySelector('input'); const t = curTab(); const items = layout(t); const c = caretPos(t, items); const v = V();
  box.hidden = false; box.style.left = Math.round(v.ox + c.x * v.s) + 'px'; box.style.top = Math.round(v.oy - (c.y + P().descender) * v.s + 6) + 'px';
  ui.slash = ''; inp.value = ''; inp.focus();
  const list = box.querySelector('ul');
  const render = () => { const q = inp.value.trim().toLowerCase(); const m = app.font.glyphs.filter((g) => g.name.toLowerCase().startsWith(q)).slice(0, 8); list.innerHTML = m.map((g, k) => '<li' + (k === 0 ? ' class="on"' : '') + '>' + esc(g.name) + '</li>').join(''); };
  render(); inp.oninput = render;
  const done = (ok) => { box.hidden = true; ui.slash = null; inp.onkeydown = null; const v2 = inp.value.trim(); if (ok && v2) { const f = list.querySelector('li.on'); const nm = app.font.glyph(v2) ? v2 : f ? f.textContent : v2; insertText([nm]); } inp.blur(); };
  inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); done(true); } else if (e.key === 'Escape') done(false); else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const lis = [...list.children]; const k = lis.findIndex((x) => x.classList.contains('on')); lis.forEach((x) => x.classList.remove('on')); const n = lis[(k + (e.key === 'ArrowDown' ? 1 : -1) + lis.length) % lis.length]; if (n) n.classList.add('on'); } };
  list.onmousedown = (e) => { const li = e.target.closest('li'); if (li) { e.preventDefault(); inp.value = li.textContent; done(true); } };
  inp.onblur = () => setTimeout(() => { if (ui.slash != null) done(false); }, 100);
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function ensureVisible() {
  const t = curTab(); if (!t.view) return; const it = activeItem(); if (!it) return; const v = t.view;
  const x0 = v.ox + it.x * v.s, x1 = v.ox + (it.x + it.w) * v.s;
  if (app.settings.alwaysCenter) { v.ox = W / 2 - (it.x + it.w / 2) * v.s; return; } /* Always Center Active Glyph (Glyphs-Kontextmenü) */
  if (x1 > W - 40) v.ox -= x1 - (W - 40); else if (x0 < 40) v.ox += 40 - x0;
}

// ---------- Leertaste: Vorschau + Hand ----------
export function setSpace(on, zoom) { ui.spaceZoom = on ? zoom || null : null; if (ui.drag && ui.drag.kind === 'pen') { ui.drag.spaceMove = on; ui.drag.spaceLast = null; return; } if (ui.space === on) { cursorFor(null); draw(); return; } ui.space = on; ui.spaceUsed = false; cursorFor(null); draw(); }
export function spaceState() { return ui.space; }
export function openGlyphInTab(name, newTab) { window.dispatchEvent(new CustomEvent('ff-open', { detail: { names: [name], newTab } })); }
function selBox(L) { // Rahmen nur bei mehreren Punkten oder Komponenten (wie Glyphs)
  if (!app.sel.size) return null; let n = 0, comp = false; for (const k of app.sel) { if (k[0] === 'n') n++; if (k[0] === 'k') comp = true; }
  if (n < 2 && !comp) return null; const si = selectionInfo(); if (!si || (si.x1 - si.x0 < 0.5 && si.y1 - si.y0 < 0.5)) return null; return si; }
// Drehpunkt der Auswahl: frei gesetzt (gilt, solange dieselbe Auswahl besteht), sonst Mitte des Rahmens
function setPivotAt(p, b, alt) { let q = p; if (alt) { const cand = []; for (const x of [b.x0, (b.x0 + b.x1) / 2, b.x1]) for (const y of [b.y0, (b.y0 + b.y1) / 2, b.y1]) cand.push([x, y]); q = cand.reduce((m, c) => (Math.hypot(c[0] - p[0], c[1] - p[1]) < Math.hypot(m[0] - p[0], m[1] - p[1]) ? c : m)); }
  ui.pivot = { p: [q[0], q[1]], sig: selSig() }; ui.refPoint = [q[0], q[1]]; /* Bezugspunkt der Transformations-Palette (torigin.js) */ draw(); }
function selSig() { return [...app.sel].sort().join('|'); }
function pivotOf(b) { return ui.pivot && ui.pivot.sig === selSig() ? ui.pivot.p : [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; }
// Drehzone: knapp außerhalb eines Eckgriffs (wie in Zeichenprogrammen)
function rotZone(sp) { if (!ui.boxH) return null; for (const b of ui.boxH) { if (b.ix === 1 || b.iy === 1) continue; const dd = Math.hypot(b.x - sp[0], b.y - sp[1]); const outX = b.ix === 0 ? sp[0] < b.x + 2 : sp[0] > b.x - 2, outY = b.iy === 0 ? sp[1] < b.y + 2 : sp[1] > b.y - 2; if (dd > 4.5 && dd <= 18 && outX && outY) return b; } return null; }
function rotateDrag(d, p, e) {
  const c = d.piv; let a = Math.atan2(p[1] - c[1], p[0] - c[0]) - Math.atan2(d.start[1] - c[1], d.start[0] - c[0]); let deg = a * 180 / Math.PI; deg = ((deg + 540) % 360) - 180;
  if (e.shiftKey) deg = Math.round(deg / 15) * 15; d.ang = deg; a = deg * Math.PI / 180; const co = Math.cos(a), si = Math.sin(a);
  const g = gridStep(); const Rf = (q) => [c[0] + (q[0] - c[0]) * co - (q[1] - c[1]) * si, c[1] + (q[0] - c[0]) * si + (q[1] - c[1]) * co]; const R = (q) => { const r = Rf(q); return [round(r[0], g), round(r[1], g)]; };
  const L = activeLayer(); L.paths = clone(d.orig.paths); L.anchors = clone(d.orig.anchors); L.components = clone(d.orig.components);
  for (const k of app.sel) { const s2 = k.split(':');
    if (s2[0] === 'n') { const q = L.paths[+s2[1]] && L.paths[+s2[1]].pts[+s2[2]]; if (!q) continue; q.a = R(q.a); q.l = R(q.l); q.r = R(q.r); }
    else if (s2[0] === 'a') { const an = L.anchors[+s2[1]]; if (an) { const r = R([an.x, an.y]); an.x = r[0]; an.y = r[1]; } }
    else if (s2[0] === 'k') { const cp = L.components[+s2[1]]; if (cp) { const r = Rf([cp.x || 0, cp.y || 0]); cp.x = Math.round(r[0]); cp.y = Math.round(r[1]); cp.angle = ((+cp.angle || 0) + deg); } } }
  d.moved = true; changed('layer');
}
export const scaleCompHooks = []; /* (c, sx, sy, Sf) → true: Komponente selbst angepasst (Smart-Eigenschaften Width/Height) */
function scaleDrag(d, p, e) {
  const b = d.box; const fx = d.ix === 1 ? null : (d.ix === 0 ? b.x1 : b.x0), fy = d.iy === 1 ? null : (d.iy === 0 ? b.y0 : b.y1); // fester Gegenpunkt
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2; const alt = e.altKey;
  const ox = fx == null ? cx : alt ? cx : fx, oy = fy == null ? cy : alt ? cy : fy;
  const hx = d.ix === 0 ? b.x0 : d.ix === 2 ? b.x1 : cx, hy = d.iy === 0 ? b.y1 : d.iy === 2 ? b.y0 : cy;
  const px = hx + p[0] - d.start[0], py = hy + p[1] - d.start[1];
  let sx = fx == null || Math.abs(hx - ox) < 1e-6 ? 1 : (px - ox) / (hx - ox), sy = fy == null || Math.abs(hy - oy) < 1e-6 ? 1 : (py - oy) / (hy - oy);
  if (e.shiftKey) { if (fx == null) sx = sy; else if (fy == null) sy = sx; else { const m = Math.abs(sx) > Math.abs(sy) ? sx : sy; sx = sy = m; } }
  d.magY = null; d.gSnap = null;
  if (!e.ctrlKey) { /* Einrasten beim Skalieren am Rahmen: bewegte Kante an Metriklinien/Overshoot (Snap) und an Hilfslinien (eigener Schalter) – juju */
    const tol = MAGNET_PX / curTab().view.s, gsn = snapGuides();
    const ys = (app.settings.metricMagnet !== false ? snapYs().map((v) => ({ v, id: null })) : []).concat(gsn.filter((o) => Math.abs(((+o.g.angle || 0) % 180 + 180) % 180) < 1e-6).map((o) => ({ v: o.g.y, id: o.id })));
    const xs = gsn.filter((o) => Math.abs(((+o.g.angle || 0) % 180 + 180) % 180 - 90) < 1e-6).map((o) => ({ v: o.g.x, id: o.id }));
    const fit = (vals, lo, hi, o, sc) => { let best = null; for (const E of [lo, hi]) { if (Math.abs(E - o) < 1e-6) continue; const cur = o + (E - o) * sc; for (const t of vals) { const dd = t.v - cur; if (Math.abs(dd) <= tol && (best == null || Math.abs(dd) < Math.abs(best.dd))) best = { dd, s: (t.v - o) / (E - o), v: t.v, id: t.id }; } } return best; };
    const by = fy == null ? null : fit(ys, b.y0, b.y1, oy, sy), bx = fx == null ? null : fit(xs, b.x0, b.x1, ox, sx);
    if (e.shiftKey) { const pk = by && (!bx || Math.abs(by.dd) <= Math.abs(bx.dd)) ? by : bx; if (pk) { sx = sy = pk.s; if (pk === by) { if (pk.id == null) d.magY = pk.v; else d.gSnap = pk.id; } else d.gSnap = pk.id; } }
    else { if (by) { sy = by.s; if (by.id == null) d.magY = by.v; else d.gSnap = by.id; } if (bx) { sx = bx.s; d.gSnap = bx.id; } }
  }
  d.sc = [sx, sy];
  const g = gridStep(); const S = (q) => [round(ox + (q[0] - ox) * sx, g), round(oy + (q[1] - oy) * sy, g)]; const Sf = (q) => [ox + (q[0] - ox) * sx, oy + (q[1] - oy) * sy];
  const L = activeLayer(); L.paths = clone(d.orig.paths); L.anchors = clone(d.orig.anchors); L.components = clone(d.orig.components);
  for (const k of app.sel) { const s2 = k.split(':');
    if (s2[0] === 'n') { const q = L.paths[+s2[1]] && L.paths[+s2[1]].pts[+s2[2]]; if (!q) continue; q.a = S(q.a); q.l = S(q.l); q.r = S(q.r); }
    else if (s2[0] === 'a') { const an = L.anchors[+s2[1]]; if (an) { const r = S([an.x, an.y]); an.x = r[0]; an.y = r[1]; } }
    else if (s2[0] === 'k') { const c = L.components[+s2[1]]; if (c && scaleCompHooks.some((f) => f(c, sx, sy, Sf))) continue; if (c) { const r = Sf([c.x || 0, c.y || 0]); c.x = Math.round(r[0]); c.y = Math.round(r[1]); c.sx = (c.sx ?? 1) * sx; c.sy = (c.sy ?? 1) * sy; } } }
  d.moved = true; changed('layer');
}
export function selectionInfo() {
  // Für Info-Feld: Grenzen der Auswahl
  const L = activeLayer(); if (!L || !app.sel.size) return null; const pts = [];
  for (const k of app.sel) { const s = k.split(':');
    if (s[0] === 'n') { const q = L.paths[+s[1]] && L.paths[+s[1]].pts[+s[2]]; if (q) pts.push(q.a); }
    if (s[0] === 'h') { const q = L.paths[+s[1]] && L.paths[+s[1]].pts[+s[2]]; if (q) pts.push(q[s[3]]); }
    if (s[0] === 'a') { const a = L.anchors[+s[1]]; if (a) pts.push([a.x, a.y]); }
    if (s[0] === 'k') { const c = L.components[+s[1]]; if (c) { const b = pathsBounds(compPaths(c)); if (b) pts.push([b.xMin, b.yMin], [b.xMax, b.yMax]); else { const R = placeholderRect(c); pts.push([R[0], R[1]], [R[2], R[3]]); } } } /* Platzhalter: Rahmen zählt */
  }
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { n: pts.length, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys), single: pts.length === 1 ? pts[0] : null };
}
export { compPaths };
// Für Tests: Glyphen-Koordinate → Bildschirm (Seite)
export function screenOf(p) { const it = activeItem(); const r = cv.getBoundingClientRect(); const s = toScreen(p, it); return [s[0] + r.left, s[1] + r.top]; }
export const evApi = { items: () => { const t = curTab(); return t && t.type === 'edit' ? layout(t).filter((it) => !it.nl).map((it) => ({ name: it.name, x: it.x, y: it.y, key: itemKey(it), active: it.i === t.active })) : []; }, local: (e) => local(e), world: (e) => world(e), activeItem: () => activeItem(), hitAt: (e) => hit(local(e)), canvas: () => cv, size: () => [W, H], toScreen: (p, it) => toScreen(p, it), uiState: () => ui };
export function ctxPoint() { return ui.ctxPoint || null; }
