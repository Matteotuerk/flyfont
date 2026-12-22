// Ductus – Menü „Filter“ (Round Corners, Roughen, Hatch Outline, Extrude, Rounded Font, Shape Order, Glyph as Image)
// und eigene Pfad-Befehle am Ende des Menüs „Path“ (Harmonize, Cursivy).
// Jeder Filter: Dialog mit Live-Vorschau in der Edit-Ansicht, wirkt auf die Auswahl (oder alle Pfade),
// in der Übersicht auf alle gewählten Glyphen (aktueller Master). Rerun Last Filter (Strg+R) wiederholt ihn.
import { registerAttributes } from './attrpal.js';
import { replaceCmd } from './extras.js';
import { registerErase } from './erasetool.js';
import { registerImageTools } from './imagetools.js';
import { registerToolExtras } from './toolextras.js';
import { drawColorGlyph, patternsReady, colorContours } from './colorfont.js';
import { fullLayer } from './gradientui.js';
import { tracePath } from './geom.js';
import { app, curTab, activeGlyphName, activeLayer, editLayer, editFont, cmd, toast, saveSettings, hooks } from './app.js';
import { hasStroke, strokeOutline, penOf, setPen, freePens } from './monoline.js';
import { registerColor } from './colorui.js';
import { registerPixel } from './pixeltool.js';
import { registerIcons } from './iconfont.js';
import { registerTTFA } from './ttfautohint.js';
import { registerScripts } from './scripts.js';
import { registerTTView } from './ttview.js';
import { registerHangul } from './hangul.js';
import { registerTTInstruct } from './ttinstruct.js';
import { registerHinting } from './hinting.js';
import { clone, pathsBounds, compMatrix, transformPath } from './model.js';
import { mixShapes, orderOf } from './glyphsio.js';
import { layerLabel } from './layers.js';
import { transformComponent } from './pathplus.js';
import { draw as drawEdit, textSelNames } from './editview.js';
import { download } from './io.js';
import { removeOverlap as engRemoveOverlap } from '../engine/overlap.js';
import { dialog, selNodes, setLastFilter, offsetLayerPaths, hasLastFilter } from './main.js';
import { commands } from './app.js';
import * as F from '../engine/glyphfilters.js';
import { registerNodeView } from './nodeview.js';
import { registerTTZones, psStems } from './ttzones.js';
import { registerCtxMenu } from './ctxmenu.js';
import { registerEditScroll } from './editscroll.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isEdit = () => curTab().type === 'edit';
const isFont = () => curTab().type === 'font';
const canRun = () => (isEdit() && !!activeLayer()) || (isFont() && app.fontSel.size > 0);

// ---- Auswahl ----
// Pfad-Indizes mit gewählten Punkten (null = keine Auswahl → alle Pfade)
function selPaths() { if (!isEdit()) return null; const s = new Set(selNodes().map(([ci]) => ci)); return s.size ? s : null; }
// gewählte Punkte je Pfad: Map ci → Set(i)
function selPoints() { if (!isEdit()) return null; const m = new Map(); for (const [ci, i] of selNodes()) { if (!m.has(ci)) m.set(ci, new Set()); m.get(ci).add(i); } return m.size ? m : null; }

// ---- Ziel: aktive Ebene oder gewählte Glyphen in der Übersicht ----
function applyTo(label, fn) {
  { const tn = isEdit() && textSelNames(); if (tn && tn.length) { let n = 0; /* wie Glyphs: im Text-Werkzeug markierte Glyphen */ editFont(label, (f) => { for (const nm of tn) { const L = f.layer(nm, app.master); if (!L || !L.paths.length) continue; fn(L, { paths: null, points: null }); n++; } }); return n; } }
  if (isEdit()) { const only = { paths: selPaths(), points: selPoints() }; let res; editLayer(label, (L) => { res = fn(L, L === activeLayer() ? only : { paths: null, points: null }); }); app.sel.clear(); return res; }
  const names = [...app.fontSel]; let n = 0;
  editFont(label, (f) => { for (const nm of names) { const L = f.layer(nm, app.master); if (!L || !L.paths.length) continue; fn(L, { paths: null, points: null }); n++; } });
  return n;
}
// Pfade ersetzen: nur die gewählten (only) werden durch fn(liste) ersetzt, die übrigen bleiben an ihrem Platz
function replacePaths(L, only, fn) {
  const pick = L.paths.filter((_, ci) => !only || only.has(ci)); if (!pick.length) return;
  const keep = L.paths.filter((_, ci) => only && !only.has(ci)); L.paths = keep.concat(fn(pick));
}

// ---- Dialog mit Feldern ----
// fields: [{ id, label, type: 'num'|'chk'|'pct', def }]
function formHTML(fields, st) {
  return '<div class="ocGrid">' + fields.map((f) => {
    const v = st[f.id] ?? f.def;
    if (f.type === 'sel') return '<label for="ff_' + f.id + '">' + esc(f.label) + '</label><select id="ff_' + f.id + '">' + f.opts.map(([k, t]) => '<option value="' + k + '"' + (String(k) === String(v) ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select>';
    if (f.type === 'xy') return '<label>' + esc(f.label) + '</label><div class="ocXY">' + f.ids.map((k, i) => '<input type="number" id="ff_' + k + '" value="' + esc(st[k] ?? f.def[i]) + '" title="' + 'XY'[i] + '">').join('') + '</div>';
    if (f.type === 'chknum') return '<label class="ocChk"><input type="checkbox" id="ff_' + f.chk + '"' + ((st[f.chk] ?? f.chkDef) ? ' checked' : '') + '> ' + esc(f.label) + '</label><input type="number" id="ff_' + f.id + '" value="' + esc(v) + '">';
    if (f.type === 'slant') return '<select id="ff_cursivy" class="ocLblSel" title="Slant skews without optical correction; Cursivy corrects optically (needs the stems in Font Info › Masters)"><option value="0">Slant °</option><option value="1"' + (st.cursivy ? ' selected' : '') + '>Cursivy °</option></select><input type="number" id="ff_' + f.id + '" value="' + esc(v) + '">'; /* FT3-054: die Beschriftung schaltet auf Cursivy */
    if (f.type === 'chk') return '<span></span><label class="ocChk"><input type="checkbox" id="ff_' + f.id + '"' + (v ? ' checked' : '') + '> ' + esc(f.label) + '</label>';
    if (f.type === 'pct') return '<label>' + esc(f.label) + '</label><div class="ocPos"><input type="range" id="ff_' + f.id + '" min="0" max="100" value="' + v + '"><output>' + v + ' %</output></div>';
    return '<label for="ff_' + f.id + '">' + esc(f.label) + '</label><input type="number" id="ff_' + f.id + '" value="' + esc(v) + '"' + (f.step ? ' step="' + f.step + '"' : '') + '>';
  }).join('') + '</div>';
}
function readForm(fields) { const o = {}; for (const f of fields) { if (f.type === 'xy') { for (const k of f.ids) { const e = $('#ff_' + k); if (e) o[k] = +e.value || 0; } continue; } if (f.type === 'chknum') { const c = $('#ff_' + f.chk); if (c) o[f.chk] = c.checked; } if (f.type === 'slant') { const c = $('#ff_cursivy'); if (c) o.cursivy = c.value === '1'; } const el = $('#ff_' + f.id); if (!el) continue; o[f.id] = f.type === 'chk' ? el.checked : f.type === 'sel' ? el.value : +el.value || 0; if (f.type === 'pct' && el.nextElementSibling) el.nextElementSibling.textContent = el.value + ' %'; } return o; }

// Allgemeiner Filter-Ablauf: Dialog, Vorschau, Anwenden, Rerun merken
async function filterDialog(id, title, fields, apply, hint) {
  if (!canRun()) return toast(isFont() ? 'Select glyphs in the font overview first.' : 'Open a glyph first.', 'warn');
  const all = app.settings.filters || (app.settings.filters = {}); const st = Object.assign({}, all[id] || {});
  const tn = isEdit() ? textSelNames() : null; const L0 = isEdit() && !(tn && tn.length) ? activeLayer() : null; const before = L0 ? clone(L0.paths) : null; const beforeAC = L0 ? clone({ a: L0.anchors || [], c: L0.components || [], b: L0.background || null }) : null; const setBg = (L, b) => { if (b) L.background = clone(b); else delete L.background; }; /* Vorschau darf Anker/Komponenten nicht dauerhaft ändern */ const only = { paths: selPaths(), points: selPoints() };
  /* FT3-006: Vorschau auch für die im Text markierten Glyphen */ const TL = tn && tn.length ? tn.map((n) => app.font.layer(n, app.master)).filter((L) => L && L.paths.length) : []; const TB = TL.map((L) => clone({ p: L.paths, a: L.anchors || [], c: L.components || [], b: L.background || null }));
  const restoreT = () => TL.forEach((L, i) => { L.paths = clone(TB[i].p); L.anchors = clone(TB[i].a); L.components = clone(TB[i].c); setBg(L, TB[i].b); });
  const scope = tn && tn.length ? 'Applies to the ' + tn.length + ' glyph(s) selected in the text, master “' + app.master + '”.' : isFont() ? 'Applies to ' + app.fontSel.size + ' selected glyph(s), master “' + app.master + '”.' : only.paths ? 'Applies to the selected paths.' : 'Applies to all paths of this layer.';
  const preview = () => { if (TL.length) { const o = readForm(fields); restoreT(); TL.forEach((L) => { try { apply(L, o, { paths: null, points: null }); } catch (e) { console.error(e); } }); drawEdit(); return; } if (!L0) return; const o = readForm(fields); L0.paths = clone(before); L0.anchors = clone(beforeAC.a); L0.components = clone(beforeAC.c); setBg(L0, beforeAC.b); try { apply(L0, o, only); } catch (e) { console.error(e); } drawEdit(); };
  const body = formHTML(fields, st) + '<p class="ocHint">' + esc(scope) + (hint ? ' ' + esc(hint) : '') + '</p>';
  setTimeout(preview, 30);
  const r = await dialog(title, body, [{ label: 'Cancel' }, { label: 'Apply', primary: true, value: 'ok' }], { onInput: preview, side: !!(L0 || TL.length) });
  const o = $('#ff_' + fields[0].id) ? readForm(fields) : st; if (L0) { L0.paths = before; L0.anchors = beforeAC.a; L0.components = beforeAC.c; setBg(L0, beforeAC.b); drawEdit(); } if (TL.length) { TL.forEach((L, i) => { L.paths = TB[i].p; L.anchors = TB[i].a; L.components = TB[i].c; setBg(L, TB[i].b); }); drawEdit(); }
  if (r !== 'ok') return;
  all[id] = o; saveSettings();
  const run = () => { const n = applyTo(title, (L, on) => apply(L, o, on)); if (isFont()) toast(title + ': ' + n + ' glyph(s) changed.', 'ok', 1800); };
  run(); setLastFilter(run, title.replace(/…$/, ''));
}

// ---- Filter › Offset Curve (hb 4750–4773): wirkt wie die übrigen Filter auf die Auswahl, im Text-Werkzeug auf alle markierten
// Glyphen und in der Übersicht auf alle gewählten (FT3-015/016); Position 0 % zählt (FT3-027), Auto Stroke = 50 % (FT3-029),
// Keep Compatible auch mit Make Stroke (FT3-030), Cap Style mit „Aligned to Axis“ (FT3-031), Cap auch für offene Pfade (FT3-032).
const LOCK_SVG = '<svg width="12" height="12" viewBox="0 0 12 12"><rect x="2.5" y="5.5" width="7" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
async function offsetCurveDlg() {
  if (!canRun()) return toast(isFont() ? 'Select glyphs in the font overview first.' : 'Open a glyph first.', 'warn');
  const st = Object.assign({ h: 10, v: '', stroke: false, auto: false, pos: 50, keep: false, cap: 0 }, app.settings.offsetCurve || {});
  const tn = isEdit() ? textSelNames() : null; const TL = tn && tn.length ? tn.map((n) => app.font.layer(n, app.master)).filter((L) => L && L.paths.length) : isEdit() && activeLayer() ? [activeLayer()] : [];
  if (isEdit() && !TL.length) return toast('This layer has no paths to offset.', 'warn');
  const onlyA = !(tn && tn.length) ? selPaths() : null; const B = TL.map((L) => clone(L.paths)); const hasOpen = (isFont() ? [...app.fontSel].map((n) => app.font.layer(n, app.master)).filter(Boolean) : TL).some((L) => L.paths.some((P) => !P.closed));
  let lock = st.lock != null ? !!st.lock : st.v === '' || st.v == null;
  const read = () => ({ h: +$('#ocH').value || 0, v: $('#ocL').classList.contains('on') ? '' : $('#ocV').value.trim(), lock: $('#ocL').classList.contains('on'), stroke: $('#ocS').checked, auto: $('#ocA').checked, pos: +$('#ocP').value, keep: $('#ocK').checked, cap: +$('#ocC').value });
  const preview = () => { const o = read(); $('#ocA').disabled = !o.stroke; $('#ocP').disabled = !o.stroke || o.auto; $('#ocC').disabled = !o.stroke && !hasOpen; $('#ocPv').textContent = (o.auto ? 50 : o.pos) + ' %'; TL.forEach((L, i) => { L.paths = clone(B[i]); offsetLayerPaths(L, o, L === activeLayer() ? onlyA : null); }); drawEdit(); };
  const scope = tn && tn.length ? 'Applies to the ' + tn.length + ' glyph(s) selected in the text.' : isFont() ? 'Applies to ' + app.fontSel.size + ' selected glyph(s), master “' + app.master + '”.' : onlyA ? 'Applies to the selected paths.' : 'Applies to all paths of this layer.';
  const body = '<div class="ocGrid"><label>Horizontal</label><input type="number" id="ocH" value="' + st.h + '"><label>Vertical</label><div class="ocV"><input type="number" id="ocV" value="' + (lock ? st.h : st.v) + '"' + (lock ? ' disabled' : '') + '><button type="button" id="ocL" class="ocLock' + (lock ? ' on' : '') + '" title="Lock: use the horizontal value for both directions">' + LOCK_SVG + '</button></div>' +
    '<span></span><label class="ocChk"><input type="checkbox" id="ocS"' + (st.stroke ? ' checked' : '') + '> Make Stroke</label>' +
    '<span></span><label class="ocChk" title="Keeps the vertical extent of the path; the position is 50 %"><input type="checkbox" id="ocA"' + (st.auto ? ' checked' : '') + '> Auto Stroke</label>' +
    '<label>Position</label><div class="ocPos"><input type="range" id="ocP" min="0" max="100" value="' + st.pos + '"><output id="ocPv">' + st.pos + ' %</output></div>' +
    '<span></span><label class="ocChk" title="No overlaps are removed and no points are added, so the masters stay compatible"><input type="checkbox" id="ocK"' + (st.keep ? ' checked' : '') + '> Keep Compatible</label>' +
    '<label>Cap Style</label><select id="ocC" title="Ends of open paths and of strokes">' + [[0, 'Butt'], [2, 'Square'], [1, 'Round'], [3, 'Round Inset'], [4, 'Aligned to Axis']].map(([k, l]) => '<option value="' + k + '"' + (+st.cap === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
    '<p class="ocHint">' + esc(scope) + ' Open paths are always stroked.</p>';
  setTimeout(() => { if (!$('#ocL')) return; preview(); const lb = $('#ocL'); const sync = () => { const on = lb.classList.contains('on'); $('#ocV').disabled = on; if (on) $('#ocV').value = $('#ocH').value; };
    lb.onclick = () => { lb.classList.toggle('on'); sync(); preview(); }; $('#ocH').addEventListener('input', sync); }, 30);
  const r = await dialog('Offset Curve', body, [{ label: 'Cancel' }, { label: 'Offset', primary: true, value: 'ok' }], { side: isEdit(), onInput: preview });
  const o = $('#ocH') ? read() : st; TL.forEach((L, i) => { L.paths = B[i]; }); drawEdit();
  if (r !== 'ok') return; app.settings.offsetCurve = o; saveSettings();
  const run = () => { let sk = 0; const n = applyTo('Offset Curve', (L, on) => { sk += offsetLayerPaths(L, o, on.paths); }); if (sk) toast('Some open paths were left as they are: stroking needs a Horizontal value above 0.', 'warn', 3500); else if (isFont()) toast('Offset Curve: ' + n + ' glyph(s) changed.', 'ok', 1800); };
  run(); setLastFilter(run, 'Offset Curve');
}

// ---- Path › Remove Overlap (hb „Remove Overlap“): gewählte Pfade, sonst alle bzw. alle markierten Glyphen; entfernt dabei alle
// offenen Pfade und Streupunkte (FT3-059/060)
const r2 = (v) => Math.round(v * 100) / 100;
const smoothQ = (q) => { const d1 = [q.a[0] - q.l[0], q.a[1] - q.l[1]], d2 = [q.r[0] - q.a[0], q.r[1] - q.a[1]]; const l1 = Math.hypot(...d1), l2 = Math.hypot(...d2); if (l1 < 0.01 || l2 < 0.01) return false; return Math.abs(d1[0] * d2[1] - d1[1] * d2[0]) / (l1 * l2) < 0.02 && d1[0] * d2[0] + d1[1] * d2[1] > 0; };
export function removeOverlapLayer(L, only) {
  const pick = L.paths.filter((P, ci) => P.closed && (!only || only.has(ci))), keep = L.paths.filter((P, ci) => P.closed && only && !only.has(ci));
  const res = engRemoveOverlap(pick.map((P) => ({ pts: P.pts.map((q) => ({ a: q.a, l: q.l || q.a, r: q.r || q.a })) })));
  L.paths = keep.concat(res.map((c) => ({ closed: true, pts: c.pts.map((q) => { const o = { a: q.a.map(r2), l: (q.l || q.a).map(r2), r: (q.r || q.a).map(r2) }; o.smooth = smoothQ(o); return o; }) })));
}
function removeOverlapCmd() { if (!canRun()) return; const n = applyTo('Remove Overlap', (L, on) => removeOverlapLayer(L, on.paths)); if (isFont()) toast('Remove Overlap: ' + n + ' glyph(s).', 'ok', 1500); }

// ---------------- die Filter ----------------
function roundCornersDlg() {
  filterDialog('roundCorners', 'Round Corners', [{ id: 'radius', label: 'Radius', type: 'num', def: 30 }, { id: 'visual', label: 'Visual Corrections', type: 'chk', def: true }],
    (L, o, on) => { L.paths = L.paths.map((P, ci) => { if (on.paths && !on.paths.has(ci)) return P; const pts = on.points && on.points.get(ci); const r = F.roundCornersPath(P, o.radius, { visual: o.visual, only: pts || null }); return r.path; }); },
    'Positive radius rounds outer corners, negative radius rounds inner corners. Selected points: only those corners.');
}
let roughSeed = 7;
function roughenDlg() {
  roughSeed = 1 + Math.floor(Math.random() * 1e6); /* FT3-037: jedes Mal zufällig, die Vorschau im Dialog bleibt ruhig */
  filterDialog('roughen', 'Roughen', [{ id: 'seg', label: 'Segment Length', type: 'num', def: 20 }, { id: 'h', label: 'Horizontal', type: 'num', def: 5 }, { id: 'v', label: 'Vertical', type: 'num', def: 5 }, { id: 'angle', label: 'Angle', type: 'num', def: 0 }],
    (L, o, on) => { let seed = roughSeed; L.paths = L.paths.map((P, ci) => (on.paths && !on.paths.has(ci) ? P : F.roughenPath(P, o.seed || o.seg, o.h, o.v, o.angle, seed++))); });
}
function hatchDlg() {
  /* Handbuch: Origin, Step Width, Angle, Offset Path (Dicke, abschaltbar → offene Linien); Keep Outline ist Ductus-Zusatz */
  filterDialog('hatch', 'Hatch Outline', [{ id: 'ox', type: 'xy', ids: ['ox', 'oy'], label: 'Origin', def: [0, 0] }, { id: 'step', label: 'Step Width', type: 'num', def: 50 }, { id: 'angle', label: 'Angle', type: 'num', def: 45 }, { id: 'width', chk: 'offsetPath', chkDef: true, label: 'Offset Path', type: 'chknum', def: 20 }, { id: 'outline', label: 'Keep Outline', type: 'num', def: 0 }],
    (L, o, on) => { /* FT3-042 (hb Background): der Umriss wandert als Sicherung in den Hintergrund; erneutes Schraffieren geht wieder vom Hintergrund aus */
      if (!on.paths) { const src = L.background && L.background.hatchSrc && L.background.paths.length ? clone(L.background.paths) : clone(L.paths); L.background = { paths: clone(src), components: [], anchors: [], hatchSrc: true }; L.paths = src; }
      replacePaths(L, on.paths, (ps) => F.hatchOutline(ps, o)); }, 'The original outline is kept in the background. Keep Outline above 0 keeps a border of that width. Without Offset Path the hatch stays as open lines (e.g. for a stroke or a plotter).');
}
function extrudeDlg() {
  filterDialog('extrude', 'Extrude', [{ id: 'offset', label: 'Offset', type: 'num', def: 50 }, { id: 'angle', label: 'Angle', type: 'num', def: -45 }, { id: 'dontSubtract', label: "Don't Subtract", type: 'chk', def: false }],
    (L, o, on) => replacePaths(L, on.paths, (ps) => F.extrude(ps, { ...o, subtract: !o.dontSubtract })));
}
function roundedFontDlg() {
  /* FT3-043 (hb Rounded Font): richtet sich nach dem senkrechten Stamm des Masters (Font Info › Masters › Stems); die Ecken werden mit dem halben Stamm rund */
  const sv = stemV() || 40; const all = app.settings.filters || (app.settings.filters = {}); if (all.roundedFont && all.roundedFont.radius != null && all.roundedFont.stem == null) delete all.roundedFont;
  filterDialog('roundedFont', 'Rounded Font', [{ id: 'stem', label: 'Stem', type: 'num', def: sv }],
    (L, o, on) => replacePaths(L, on.paths, (ps) => F.roundedFont(ps, Math.max(1, (o.stem || sv) / 2))), 'Every corner becomes round with half the stem as radius, so stem ends turn fully round. The default is the vertical stem of this master (' + sv + ').');
}

// ---------------- Shape Order ----------------
// Alle Master nebeneinander, Pfade nummeriert. Zwei Formen anklicken tauscht sie. „Match First Master“ ordnet automatisch.
function thumb(P, all, key, k, sel) {
  const b = (() => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const Q of all) for (const q of Q.pts) { x0 = Math.min(x0, q.a[0]); y0 = Math.min(y0, q.a[1]); x1 = Math.max(x1, q.a[0]); y1 = Math.max(y1, q.a[1]); } return [x0, y0, x1, y1]; })();
  const w = Math.max(1, b[2] - b[0], b[3] - b[1]) * 1.1; const T = (v) => (v[0] - b[0] + w * 0.05).toFixed(1) + ' ' + (b[3] - v[1] + w * 0.05).toFixed(1);
  const d = (Q) => { let s = 'M' + T(Q.pts[0].a); const n = Q.closed ? Q.pts.length : Q.pts.length - 1; for (let i = 0; i < n; i++) { const p = Q.pts[i], q = Q.pts[(i + 1) % Q.pts.length]; s += ' C' + T(p.r || p.a) + ' ' + T(q.l || q.a) + ' ' + T(q.a); } return s + (Q.closed ? 'Z' : ''); };
  return '<button draggable="true" class="soCell' + (sel ? ' on' : '') + '" data-so="' + key + '" title="Path ' + (k + 1) + ': ' + P.pts.length + ' points"><svg viewBox="0 0 ' + w.toFixed(1) + ' ' + w.toFixed(1) + '" width="44" height="44">' + all.map((Q) => '<path d="' + d(Q) + '" fill="none" stroke="#c9d6ea" stroke-width="' + (w / 60).toFixed(2) + '"/>').join('') + '<path d="' + d(P) + '" fill="#2f6fdf" fill-opacity=".35" stroke="#2f6fdf" stroke-width="' + (w / 40).toFixed(2) + '"/></svg><span>' + (k + 1) + ' · ' + P.pts.length + '</span></button>';
}
/* FT3-044–046 (hb Shape Order): Pfade UND Komponenten aller Ebenen der Glyphe (Master, Zwischen-, Wechsel- und Smart-Ebenen);
   Formen per Ziehen umordnen (Klick auf zwei Formen tauscht weiterhin); Match First Master ist ein Ductus-Zusatz */
const soKeys = (L) => mixShapes(L.shOrder, L.paths.map((_, i) => 'p' + i), L.components.map((_, i) => 'k' + i));
function soApplyOrder(L, rest) {
  const pMap = {}, paths = [], comps = []; for (const k of rest) { const i = +k.slice(1); if (k[0] === 'p') { pMap[i] = paths.length; paths.push(L.paths[i]); } else comps.push(L.components[i]); }
  L.paths = paths; L.components = comps; const so = orderOf(rest.map((k) => (k[0] === 'p' ? { nodes: 1 } : {}))); if (so) L.shOrder = so; else delete L.shOrder;
  const re = (r) => (Array.isArray(r) && typeof r[0] === 'number' && pMap[r[0]] != null ? [pMap[r[0]], ...r.slice(1)] : r);
  for (const P of L.parts || []) { if (P.at) P.at = P.at.length === 4 ? [...re(P.at.slice(0, 2)), ...re(P.at.slice(2))] : re(P.at); if (P.to) P.to = re(P.to); }
  for (const h of L.hints || []) for (const f of ['o', 't', 'o2', 't2']) if (h[f]) h[f] = re(h[f]);
}
async function shapeOrderDlg() {
  const name = activeGlyphName(); if (!name) return toast('Open a glyph first.', 'warn');
  const g = app.font.glyph(name); const ms = app.font.masters;
  const keys = [...ms.filter((m) => g.layers[m]), ...Object.keys(g.layers).filter((k) => !ms.includes(k) && g.layers[k].meta && ['brace', 'bracket', 'smart'].includes(g.layers[k].meta.kind))];
  const work = {}; for (const k of keys) { const L = g.layers[k]; work[k] = clone({ paths: L.paths || [], components: L.components || [], parts: L.parts || [], hints: L.hints || [], shOrder: L.shOrder }); if (work[k].shOrder === undefined) delete work[k].shOrder; }
  const shapePaths = (k, W, key) => { if (key[0] === 'p') return [W.paths[+key.slice(1)]]; const c = W.components[+key.slice(1)]; const mk = app.font.masterOfKey(name, k); return (app.font.flatPaths(c.ref, mk) || []).map((P) => transformPath(P, compMatrix(c))); };
  let pick = null;
  const cell = (k, W, key, n, sel) => { const all = soKeys(W).flatMap((x) => shapePaths(k, W, x)); const ps = shapePaths(k, W, key); const isC = key[0] === 'k';
    const P0 = { closed: true, pts: [] }; const h = thumb(ps[0] || P0, all.length ? all : [P0], esc(k) + '|' + key, n, sel); /* mehrere Pfade einer Komponente: alle hervorheben */
    const extra = ps.slice(1).map((P) => thumb(P, all, '', 0, false).match(/<path d="[^"]*" fill="#2f6fdf"[^>]*>/g)?.pop() || '').join('');
    return h.replace('</svg>', extra + '</svg>').replace(/<button (draggable="true" )?class="soCell/, '<button draggable="true" class="soCell' + (isC ? ' soComp' : '')).replace(/title="Path \d+: \d+ points"/, 'title="' + (isC ? 'Component ' + esc(W.components[+key.slice(1)].ref) : 'Path ' + (+key.slice(1) + 1) + ': ' + W.paths[+key.slice(1)].pts.length + ' points') + '"').replace(/<span>[^<]*<\/span><\/button>$/, '<span>' + (n + 1) + (isC ? ' · ' + esc(W.components[+key.slice(1)].ref) : ' · ' + W.paths[+key.slice(1)].pts.length) + '</span></button>'); };
  const sig = (W) => soKeys(W).map((x) => (x[0] === 'p' ? 'p' + W.paths[+x.slice(1)].pts.length + (W.paths[+x.slice(1)].closed ? 'c' : 'o') : 'k' + W.components[+x.slice(1)].ref)).join();
  const render = () => { const ref = sig(work[keys[0]]);
    $('#soBox').innerHTML = keys.map((k) => { const W = work[k]; const ok = sig(W) === ref; return '<div class="soRow"><div class="soName">' + esc(layerLabel(g, k)) + (ok ? '' : ' <b class="soBad" title="Shapes differ from the first master">!</b>') + '</div><div class="soCells" data-sorow="' + esc(k) + '">' + soKeys(W).map((key, n) => cell(k, W, key, n, pick === k + '|' + key)).join('') + '</div></div>'; }).join(''); };
  const move = (k, from, to) => { const W = work[k]; const all = soKeys(W); if (from === to || !all.includes(from) || !all.includes(to)) return; const rest = all.filter((x) => x !== from); const ti = rest.indexOf(to) + (all.indexOf(to) > all.indexOf(from) ? 1 : 0); rest.splice(ti, 0, from); soApplyOrder(W, rest); };
  const body = '<p class="ocHint" style="margin-top:0">Shapes must be in the same order in every layer. Drag a shape to a new place (or click two shapes of one layer to swap them).</p><div id="soBox" class="soBox"></div>' +
    '<div style="margin-top:10px;display:flex;gap:8px"><button class="btn" id="soAuto">Match First Master</button><label class="chk"><input type="checkbox" id="soStart" checked> Also fix start points and direction</label></div>';
  setTimeout(() => {
    render(); const box = $('#soBox'); let drag = null;
    box.addEventListener('dragstart', (e) => { const b = e.target.closest('[data-so]'); if (!b) return; drag = b.dataset.so; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', drag); } catch (er) { /* */ } });
    box.addEventListener('dragover', (e) => { const b = e.target.closest('[data-so]'); if (b && drag && b.dataset.so.split('|')[0] === drag.split('|')[0]) e.preventDefault(); });
    box.addEventListener('drop', (e) => { const b = e.target.closest('[data-so]'); if (!b || !drag) return; e.preventDefault(); const [k, from] = drag.split('|'); const [k2, to] = b.dataset.so.split('|'); drag = null; if (k !== k2) return; move(k, from, to); pick = null; render(); });
    box.onclick = (e) => { const b = e.target.closest('[data-so]'); if (!b) return; const k = b.dataset.so; if (!pick) { pick = k; render(); return; }
      const [m1, i1] = pick.split('|'), [m2, i2] = k.split('|'); if (m1 === m2 && i1 !== i2) { const W = work[m1]; const all = soKeys(W); const a = all.indexOf(i1), c = all.indexOf(i2); all[a] = i2; all[c] = i1; soApplyOrder(W, all); } pick = null; render(); };
    $('#soAuto').onclick = () => { const ref = work[keys[0]]; for (const k of keys.slice(1)) { const W = work[k]; if (W.paths.length !== ref.paths.length) continue; const ord = F.matchOrder(ref.paths, W.paths); W.paths = ord.map((i) => W.paths[i]); if ($('#soStart').checked) W.paths = W.paths.map((P, i) => (ref.paths[i] ? F.matchStart(ref.paths[i], P) : P)); } render(); };
  }, 20);
  const r = await dialog('Shape Order', body, [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]);
  if (r !== 'ok') return;
  editFont('Shape Order', (f) => { const G = f.glyph(name); for (const k of keys) { const L = G.layers[k]; if (!L) continue; const W = work[k]; L.paths = W.paths; L.components = W.components; L.parts = W.parts; L.hints = W.hints; if (W.shOrder) L.shOrder = W.shOrder; else delete L.shOrder; } });
  app.sel.clear(); toast('Shape order applied to ' + keys.length + ' layer(s).', 'ok', 1800);
}

// ---------------- Glyph as Image ----------------
const colorOf = (name) => { const g = app.font.glyph(name); if (!g || !g.layers[app.master]) return null; try { const cs = colorContours(app.font, g, app.master); return cs && cs.length ? cs : null; } catch (e) { return null; } };
function glyphSVG(name, o) {
  const paths = app.font.flatPaths(name, app.master).filter((P) => P.closed !== false); const L = app.font.layer(name, app.master); const p = app.font.project;
  const m = (p.masters || []).find((x) => x.name === app.master) || {}; const asc = +(m.ascender ?? p.ascender ?? 800), desc = +(m.descender ?? p.descender ?? -200);
  const pad = +o.pad || 0, W = L.width + 2 * pad, H = asc - desc + 2 * pad; const T = (v) => (v[0] + pad).toFixed(1) + ' ' + (asc + pad - v[1]).toFixed(1);
  const dOf = (ps) => { let d = ''; for (const P of ps) { if (!P.pts.length) continue; d += 'M' + T(P.pts[0].a); for (let i = 0; i < P.pts.length; i++) { const a = P.pts[i], b = P.pts[(i + 1) % P.pts.length]; d += ' C' + T(a.r || a.a) + ' ' + T(b.l || b.a) + ' ' + T(b.a); } d += 'Z'; } return d; };
  const bg = o.bg ? '<rect width="100%" height="100%" fill="#ffffff"/>' : '';
  /* Handbuch F136: Farbglyphen (Farbebenen, volle Farbe) in ihren Farben, mit Deckkraft und Verläufen */
  const cs = colorOf(name); let body;
  if (cs) { let defs = ''; body = cs.map((c, k) => { let fill = c.color || '#000000'; const G = c.gradient; if (G && G.stops && G.stops.length) { const id = 'gr' + k; const Q = (q) => T(q).split(' '); const st = G.stops.map((x) => '<stop offset="' + (+x.o || 0) + '" stop-color="' + x.color + '"' + (x.alpha != null && x.alpha < 1 ? ' stop-opacity="' + x.alpha + '"' : '') + '/>').join('');
      if (G.type === 'radial') { const c0 = Q(G.start); defs += '<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + c0[0] + '" cy="' + c0[1] + '" r="' + (+G.r || 0).toFixed(1) + '">' + st + '</radialGradient>'; } else { const a0 = Q(G.start), a1 = Q(G.end); defs += '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + a0[0] + '" y1="' + a0[1] + '" x2="' + a1[0] + '" y2="' + a1[1] + '">' + st + '</linearGradient>'; } fill = 'url(#' + id + ')'; }
      return '<path d="' + dOf([c]) + '" fill="' + fill + '"' + (c.alpha != null && c.alpha < 1 ? ' fill-opacity="' + c.alpha + '"' : '') + ' fill-rule="nonzero"/>'; }).join(''); if (defs) body = '<defs>' + defs + '</defs>' + body; }
  else body = '<path d="' + dOf(paths) + '" fill="' + (o.color || '#000') + '" fill-rule="nonzero"/>';
  return { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + Math.round(W * o.size / H) + '" height="' + Math.round(o.size) + '">' + bg + body + '</svg>', W, H };
}
/* Vektor-PDF einer Glyphe: eine Seite in Punkt (1 Einheit = Höhe/(asc−desc)), Umriss als Pfad mit nonzero-Füllung */
export function glyphPDF(name, o) {
  const paths = app.font.flatPaths(name, app.master).filter((P) => P.closed !== false && P.pts.length); const L = app.font.layer(name, app.master); const p = app.font.project;
  const m = (p.masters || []).find((x) => x.name === app.master) || {}; const asc = +(m.ascender ?? p.ascender ?? 800), desc = +(m.descender ?? p.descender ?? -200);
  /* Point To Unit Ratio (Handbuch): so viele Einheiten = 1 pt; bestimmt den Maßstab des PDF statt der gewählten Höhe */ const pr = (p.customParams || []).find((c) => c && c.name === 'Point To Unit Ratio' && !c.disabled); const ptu = pr ? +pr.value : 0;
  const pad = +o.pad || 0, W = L.width + 2 * pad, H = asc - desc + 2 * pad, k = ptu > 0 ? 1 / ptu : (o.size || 512) / H; const f = (v) => (Math.round(v * 1000) / 1000).toString();
  const X = (v) => f((v[0] + pad) * k), Y = (v) => f((v[1] - desc + pad) * k);
  const hex = (o.color || '#000000').replace('#', ''); const rgb = [0, 2, 4].map((i) => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');
  const trace = (ps, dx = 0, dy = 0) => { let t = ''; for (const P of ps) { if (!P.pts.length) continue; const S = (v) => [v[0] + dx, v[1] + dy]; t += X(S(P.pts[0].a)) + ' ' + Y(S(P.pts[0].a)) + ' m\n'; for (let i = 0; i < P.pts.length; i++) { const a = P.pts[i], b = P.pts[(i + 1) % P.pts.length]; const r = S(a.r || a.a), l = S(b.l || b.a), e = S(b.a); t += X(r) + ' ' + Y(r) + ' ' + X(l) + ' ' + Y(l) + ' ' + X(e) + ' ' + Y(e) + ' c\n'; } t += 'h\n'; } return t; };
  const col3 = (h) => { const x = (h || '#000000').replace('#', ''); return [0, 2, 4].map((i) => f(parseInt(x.slice(i, i + 2), 16) / 255)).join(' '); };
  let c = ''; if (o.bg) c += '1 1 1 rg 0 0 ' + f(W * k) + ' ' + f(H * k) + ' re f\n';
  const extra = []; const gs = new Map(); const shades = []; const gsOf = (a) => { const key = f(a); if (!gs.has(key)) gs.set(key, 'GS' + gs.size); return '/' + gs.get(key) + ' gs\n'; };
  const cs = colorOf(name);
  if (cs) { /* Handbuch F135/F136: Farbglyphe mit Farben, Deckkraft, Verläufen (PDF-Shading) und Schatten (versetzt, ohne Weichzeichnen) */
    for (const cc of cs) { if (cc.shadow) { const sh = cc.shadow; c += 'q\n' + gsOf(sh.a == null ? 0.5 : sh.a) + col3(sh.hex) + ' rg\n' + trace([cc], sh.x, -sh.y) + 'f\nQ\n'; }
      const G = cc.gradient; if (G && G.stops && G.stops.length) { const fn = (a, b) => '<< /FunctionType 2 /Domain [0 1] /C0 [' + col3(a.color) + '] /C1 [' + col3(b.color) + '] /N 1 >>'; const S = G.stops.slice().sort((x, y) => x.o - y.o); const func = S.length < 2 ? fn(S[0], S[0]) : S.length === 2 ? fn(S[0], S[1]) : '<< /FunctionType 3 /Domain [0 1] /Functions [' + S.slice(1).map((x, i) => fn(S[i], x)).join(' ') + '] /Bounds [' + S.slice(1, -1).map((x) => f(x.o)).join(' ') + '] /Encode [' + S.slice(1).map(() => '0 1').join(' ') + '] >>';
          const P0 = (q) => [f((q[0] + pad) * k), f((q[1] - desc + pad) * k)]; const co = G.type === 'radial' ? [...P0(G.start), 0, ...P0(G.start), f((+G.r || 0) * k)] : [...P0(G.start), ...P0(G.end)];
          shades.push('<< /ShadingType ' + (G.type === 'radial' ? 3 : 2) + ' /ColorSpace /DeviceRGB /Coords [' + co.join(' ') + '] /Function ' + func + ' /Extend [true true] >>'); c += 'q\n' + trace([cc]) + 'W n\n/Sh' + (shades.length - 1) + ' sh\nQ\n'; continue; }
      c += 'q\n' + (cc.alpha != null && cc.alpha < 1 ? gsOf(cc.alpha) : '') + col3(cc.color) + ' rg\n' + trace([cc]) + 'f\nQ\n'; } }
  else { c += rgb + ' rg\n' + trace(paths); if (paths.length) c += 'f\n'; }
  const res = '<< ' + (gs.size ? '/ExtGState << ' + [...gs].map(([a, n]) => '/' + n + ' << /ca ' + a + ' >>').join(' ') + ' >> ' : '') + (shades.length ? '/Shading << ' + shades.map((x, i) => '/Sh' + i + ' ' + x).join(' ') + ' >> ' : '') + '>>';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + f(W * k) + ' ' + f(H * k) + '] /Contents 4 0 R /Resources ' + res + ' >>', '<< /Length ' + c.length + ' >>\nstream\n' + c + 'endstream'];
  let out = '%PDF-1.4\n'; const off = []; objs.forEach((ob, i) => { off.push(out.length); out += (i + 1) + ' 0 obj\n' + ob + '\nendobj\n'; });
  const xr = out.length; out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + off.map((x) => String(x).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xr + '\n%%EOF\n';
  return out;
}
async function glyphImageDlg() {
  const names = isFont() ? [...app.fontSel] : activeGlyphName() ? [activeGlyphName()] : []; if (!names.length) return toast('Select or open a glyph first.', 'warn');
  const st = Object.assign({ fmt: 'png', size: 512, pad: 0, bg: false, color: '#000000' }, (app.settings.filters || {}).glyphImage || {});
  const body = '<div class="ocGrid"><label>Format</label><select id="giF"><option value="png"' + (st.fmt === 'png' ? ' selected' : '') + '>PNG</option><option value="pdf"' + (st.fmt === 'pdf' ? ' selected' : '') + '>PDF</option><option value="svg"' + (st.fmt === 'svg' ? ' selected' : '') + '>SVG</option></select>' +
    '<label>Height (px / pt)</label><input type="number" id="giS" value="' + st.size + '"><label>Padding (units)</label><input type="number" id="giP" value="' + st.pad + '">' +
    '<label>Color</label><input type="color" id="giC" value="' + st.color + '"><span></span><label class="ocChk"><input type="checkbox" id="giB"' + (st.bg ? ' checked' : '') + '> White background</label></div>' +
    '<p class="ocHint">Saves ' + names.length + ' image file(s) of master “' + esc(app.master) + '”, from descender to ascender, with the glyph width.</p>';
  const r = await dialog('Glyph as Image', body, [{ label: 'Cancel' }, { label: 'Save', primary: true, value: 'ok' }]); if (r !== 'ok') return;
  const o = { fmt: $('#giF').value, size: Math.max(16, Math.min(4096, +$('#giS').value || 512)), pad: +$('#giP').value || 0, bg: $('#giB').checked, color: $('#giC').value };
  (app.settings.filters = app.settings.filters || {}).glyphImage = o; saveSettings();
  { const urls = new Set(); for (const n of names) { const L = app.font.layer(n, app.master); for (const e of (L && L.assoc) || []) for (const P of e.paths || []) if (P.attr && P.attr.patternImage && P.attr.patternImage.image) urls.add(P.attr.patternImage.image); } if (urls.size) await patternsReady([...urls]); } /* Musterbilder vor dem Zeichnen laden */
  for (const n of names) {
    const { svg } = glyphSVG(n, o);
    if (o.fmt === 'svg') { download(n + '.svg', svg, 'image/svg+xml'); continue; }
    if (o.fmt === 'pdf') { download(n + '.pdf', glyphPDF(n, o), 'application/pdf'); continue; } /* FT3-050: PDF (Vektor) wie in Glyphs */
    /* Farbglyphen (volle Farbe, Farbebenen) mit Verlauf und Schatten als Bild (Handbuch: Shadow nur für PNG) */
    { const g = app.font.glyph(n); const L = app.font.layer(n, app.master); const pr = app.font.project; const m = (pr.masters || []).find((x) => x.name === app.master) || {};
      const asc = +(m.ascender ?? pr.ascender ?? 800), desc = +(m.descender ?? pr.descender ?? -200), pad = +o.pad || 0, W = L.width + 2 * pad, H = asc - desc + 2 * pad, k = o.size / H;
      const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(o.size); const ctx = c.getContext('2d'); if (o.bg) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
      if (g && drawColorGlyph(ctx, app.font, n, app.master, (v) => [(v[0] + pad) * k, (asc + pad - v[1]) * k], tracePath)) { await new Promise((res) => c.toBlob((bl) => { if (bl) download(n + '.png', bl, 'image/png'); res(); }, 'image/png')); continue; } }
    const img = new Image(); const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    await new Promise((res) => { img.onload = res; img.onerror = res; img.src = url; });
    const c = document.createElement('canvas'); c.width = img.naturalWidth || o.size; c.height = img.naturalHeight || o.size; c.getContext('2d').drawImage(img, 0, 0); URL.revokeObjectURL(url);
    await new Promise((res) => c.toBlob((b) => { if (b) download(n + '.png', b, 'image/png'); res(); }, 'image/png'));
  }
  toast(names.length + ' image(s) saved.', 'ok', 1800);
}

// ---------------- Path › Harmonize / Cursivy (eigene Ergänzung am Ende des Path-Menüs) ----------------
function harmonize() {
  if (!canRun()) return toast('Open a glyph first.', 'warn'); let n = 0;
  const run = () => { n = 0; applyTo('Harmonize', (L, on) => { L.paths = L.paths.map((P, ci) => { if (on.paths && !on.paths.has(ci)) return P; const r = F.harmonizePath(P, on.points && on.points.get(ci)); n += r.done; return r.path; }); }); };
  run(); toast(n ? n + ' smooth point(s) harmonized (equal curvature on both sides, handles kept).' : 'Nothing to harmonize: needs smooth points between two curves.', n ? 'ok' : 'info', 3000);
}
function capHeight() { const p = app.font.project; const m = (p.masters || []).find((x) => x.name === app.master) || {}; return +(m.capHeight ?? p.capHeight ?? 700); }
export const metricOriginY = (k) => [capHeight(), capHeight() / 2, xHeight(), xHeight() / 2, 0][+k] ?? 0;
function xHeight() { const p = app.font.project; const m = (p.masters || []).find((x) => x.name === app.master) || {}; return +(m.xHeight ?? p.xHeight ?? 500); }
function stemV() { try { const v = (psStems(app.master) || []).find((x) => !x.horizontal && +x.width > 0); if (v) return +v.width; } catch (e) { /* */ } const p = app.font.project; const m = (p.masters || []).find((x) => x.name === app.master) || {}; return +m.stemV || 0; }
function cursivyLayer(L, o, on) {
  const t = Math.tan((o.angle * Math.PI) / 180), oy = o.oy;
  L.paths = L.paths.map((P, ci) => (on.paths && !on.paths.has(ci) ? P : F.cursivyPaths([P], o.angle, oy, o.strength / 100, o.useStems === false ? 0 : stemV())[0]));
  if (!on.paths) { for (const c of L.components || []) c.x = Math.round((c.x + (c.y - oy) * t) * 10) / 10; for (const a of L.anchors || []) a.x = Math.round((a.x + (a.y - oy) * t) * 10) / 10; }
}
function cursivyDlg() {
  filterDialog('cursivy', 'Cursivy', [{ id: 'angle', label: 'Angle', type: 'num', def: 12 }, { id: 'strength', label: 'Curve Correction', type: 'pct', def: 50 }, { id: 'oy', label: 'Origin Y', type: 'num', def: Math.round(xHeight() / 2) }, { id: 'useStems', label: 'Use Stems (narrow shapes stay straight)', type: 'chk', def: true }],
    cursivyLayer, 'Slants like Slant Right, but round parts turn a little extra so they look written, not just leaned. Origin: half x-height. With Use Stems, shapes about as wide as the vertical stem only slant; wide bowls get the full correction. As an export filter: Cursivy;12;50.');
}

// Path › Transformations (Handbuch: eigener Dialog mit Translate, Origin, Scale mit Schloss, Slant; Cursivy = optisch korrigiert)
/* FT3-053: Glyphs-Ursprünge (Export-Syntax Origin 0–4) zuerst, danach Rahmenpunkte */
const ORIGINS = [['m0', 'Cap Height'], ['m1', 'Half Cap Height'], ['m2', 'x-Height'], ['m3', 'Half x-Height'], ['m4', 'Baseline'], ['c', 'Selection Center'], ['bl', 'Bottom Left'], ['b', 'Bottom Center'], ['br', 'Bottom Right'], ['l', 'Left Center'], ['r', 'Right Center'], ['tl', 'Top Left'], ['t', 'Top Center'], ['tr', 'Top Right'], ['o', 'Origin (0, 0)']];
export function transformLayer(L, o, on) {
  const pick = (ci, i) => (on.points ? on.points.has(ci) && on.points.get(ci).has(i) : !on.paths || on.paths.has(ci));
  const pts = []; L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { if (pick(ci, i)) pts.push(q.a); }));
  let b = pathsBounds(on.paths || on.points ? L.paths.filter((_, ci) => (on.paths || on.points).has(ci)) : L.paths);
  if (on.points && pts.length) { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); b = { xMin: Math.min(...xs), xMax: Math.max(...xs), yMin: Math.min(...ys), yMax: Math.max(...ys) }; }
  b = b || { xMin: 0, xMax: 0, yMin: 0, yMax: 0 }; const k = o.origin || 'c';
  const cx = k === 'o' ? 0 : /^m\d$/.test(k) ? (b.xMin + b.xMax) / 2 : /l/.test(k) ? b.xMin : /r/.test(k) ? b.xMax : (b.xMin + b.xMax) / 2;
  const cy = /^m\d$/.test(k) ? metricOriginY(k[1]) : k === 'o' ? 0 : /^b/.test(k) ? b.yMin : /^t/.test(k) ? b.yMax : (b.yMin + b.yMax) / 2;
  const sx = (+o.scaleX || 100) / 100, sy = (o.lock !== false ? +o.scaleX || 100 : +o.scaleY || 100) / 100;
  const t = o.cursivy ? 0 : Math.tan(((+o.slant || 0) * Math.PI) / 180), dx = +o.dx || 0, dy = +o.dy || 0;
  const tp = (p) => { const x = cx + (p[0] - cx) * sx, y = cy + (p[1] - cy) * sy; return [Math.round((x + (y - cy) * t + dx) * 100) / 100, Math.round((y + dy) * 100) / 100]; };
  L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { if (pick(ci, i)) { q.a = tp(q.a); q.l = tp(q.l); q.r = tp(q.r); } }));
  if (!on.paths && !on.points) { for (const a of L.anchors || []) { const p = tp([a.x, a.y]); a.x = Math.round(p[0]); a.y = Math.round(p[1]); } for (const c of L.components || []) transformComponent(c, tp); }
  if (o.cursivy && +o.slant) cursivyLayer(L, { angle: +o.slant, oy: cy, strength: 50, useStems: true }, on);
}
function transformationsDlg() {
  filterDialog('transformations', 'Transformations', [{ id: 'dx', label: 'Translate X', type: 'num', def: 0 }, { id: 'dy', label: 'Translate Y', type: 'num', def: 0 }, { id: 'origin', label: 'Origin', type: 'sel', opts: ORIGINS, def: 'm4' },
    { id: 'scaleX', label: 'Scale X %', type: 'num', def: 100 }, { id: 'scaleY', label: 'Scale Y %', type: 'num', def: 100 }, { id: 'lock', label: 'Lock (horizontal value for both axes)', type: 'chk', def: true },
    { id: 'slant', type: 'slant', def: 0 }], transformLayer,
    'Translate moves by X/Y. Scale and Slant work around the origin.');
}

// ---------------- Befehle anmelden ----------------
export function registerFilters() {
  const E = () => canRun();
  cmd('fShapeOrder', 'Filter', 'Shape Order…', '', shapeOrderDlg, { enabled: () => isEdit() && !!activeGlyphName(), syn: 'compatible masters order contours' });
  cmd('fExtrude', 'Filter', 'Extrude…', '', extrudeDlg, { enabled: E, syn: '3d depth shadow' });
  cmd('fGlyphImage', 'Filter', 'Glyph as Image…', '', glyphImageDlg, { enabled: () => !!activeGlyphName() || (isFont() && app.fontSel.size > 0), syn: 'png svg export picture' });
  cmd('fRoughen', 'Filter', 'Roughen…', '', roughenDlg, { enabled: E, syn: 'distress grunge rough' });
  cmd('fRoundCorners', 'Filter', 'Round Corners…', '', roundCornersDlg, { enabled: E, syn: 'radius rounded fillet' });
  cmd('fHatch', 'Filter', 'Hatch Outline…', '', hatchDlg, { enabled: E, syn: 'lines stripes engraved' });
  cmd('fRoundedFont', 'Filter', 'Rounded Font…', '', roundedFontDlg, { enabled: E, syn: 'round all corners soft' });
  cmd('harmonize', 'Path', 'Harmonize', '', harmonize, { enabled: E, syn: 'g2 curvature smooth tangent continuity' });
  cmd('cursivy', 'Path', 'Cursivy…', '', cursivyDlg, { enabled: E, syn: 'italic oblique slant cursive' });
  registerStrokes();
  replaceCmd('removeOverlap', 'Path', 'Remove Overlap', 'Ctrl+Shift+O', removeOverlapCmd, { enabled: E, syn: 'union merge' });
  replaceCmd('fOffset', 'Filter', 'Offset Curve…', '', offsetCurveDlg, { enabled: E, syn: 'stroke expand outline thicken skeleton monoline' });
  /* FT3-013/055: Rerun Last Filter und Transformations auch in der Übersicht (gewählte Glyphen) */
  { const c = commands.find((x) => x.id === 'rerunFilter'); if (c) { const en = c.enabled; c.enabled = () => (en ? en() : true) || (isFont() && app.fontSel.size > 0 && hasLastFilter()); } }
  { const c = commands.find((x) => x.id === 'transformations'); if (c) c.enabled = E; }
  registerColor(); registerAttributes(); registerErase(); registerToolExtras();
  registerHinting(); registerPixel(); registerIcons(); registerTTFA(); registerScripts(); registerTTView(); registerHangul(); registerTTInstruct(); registerNodeView(); registerTTZones(); registerCtxMenu(); registerEditScroll(); hooks.transformDlg = transformationsDlg; { const pI = hooks.infoSel, pC = hooks.infoSelChange; hooks.infoSel = () => (pI ? pI() : '') + penInfo(); hooks.infoSelChange = (id, v) => (pC && pC(id, v)) || penInfoChange(id, v); } registerImageTools();
}

// ---------------- Palette „Stroke“ (Kontur an Pfaden, wie Glyphs 3) ----------------
const CAPS = [[0, 'Butt'], [1, 'Round'], [2, 'Square'], [3, 'Round Inset']]; // Werte wie Glyphs lineCap
const JOINS = [[0, 'Miter'], [1, 'Round'], [2, 'Bevel'], [3, 'Round Full']]; // Werte wie Glyphs lineJoin
// Pen Points: gewählte Knoten an Pfaden mit Kontur
const penNodesSel = (L) => (isEdit() && L ? selNodes().filter(([ci, i]) => L.paths[ci] && hasStroke(L.paths[ci]) && L.paths[ci].pts[i]) : []);
function penSect(L) {
  const sn = penNodesSel(L); if (!sn.length) return '';
  const pp = sn.map(([ci, i]) => penOf(L.paths[ci].pts[i])); const P0 = pp.find(Boolean);
  if (!P0) return '<div class="prow" style="margin-top:6px"><button class="pbtn" data-stk="penAdd" title="Give the selected point(s) their own pen: width, height, angle and position change gradually to the next pen point">Add Pen Point</button></div>';
  const f = (k, l, ph, tip) => '<label>' + l + '</label><input data-stk="pen:' + k + '" value="' + (P0[k] ?? '') + '" placeholder="' + ph + '" title="' + tip + '">';
  return '<div class="stkPen"><div class="muted" style="font-size:11px;margin:8px 0 4px">Pen Point (' + pp.filter(Boolean).length + ' of ' + sn.length + ' selected point(s))</div><div class="stkGrid">' +
    f('width', 'Width', 'path', 'Stroke width at this point') + f('height', 'Height', 'path', 'Stroke height at this point') + f('angle', 'Angle', '0', 'Angle of the pen in degrees') + f('pos', 'Position', 'path', 'Position at this point: -1 right, 0 center, 1 left') + f('progIn', 'Progr. in', '0', 'Stroke progression into the pen point: −1 close to the point … 2 spread across the segment') + f('progOut', 'Progr. out', '0', 'Stroke progression out of the pen point') +
    '</div><div class="prow"><button class="pbtn" data-stk="penDel">Remove Pen Point</button></div></div>';
}
/* Info-Feld (Handbuch E313): Punkt eines gestrichenen Pfads → Pen-Point-Felder Breite, Höhe, Winkel, Lage, Verlauf ein/aus */
const PEN_F = [['width', 'W', 'Stroke width at this point (empty = path value)'], ['height', 'H', 'Stroke height at this point'], ['angle', '∠', 'Pen angle in degrees'], ['pos', '⇹', 'Position: −1 right, 0 center, 1 left'], ['progIn', '↘', 'Stroke progression into the pen point (−1 … 2)'], ['progOut', '↗', 'Stroke progression out of the pen point (−1 … 2)']];
/* frei platzierte Pen Points (FT3-088): Auswahl „pp:Pfad:Nr“ */
const freeSel = (L) => (isEdit() && L ? [...app.sel].map((k) => /^pp:(\d+):(\d+)$/.exec(k)).filter(Boolean).map((m) => [+m[1], +m[2]]).filter(([ci, k]) => L.paths[ci] && freePens(L.paths[ci])[k]) : []);
function delFreePens() { const L0 = activeLayer(); const fs = freeSel(L0); if (!fs.length) return false; editLayer('Remove Pen Point', (L) => { for (const ci of new Set(fs.map((x) => x[0]))) { const P = L.paths[ci]; const drop = new Set(fs.filter((x) => x[0] === ci).map((x) => x[1])); const list = freePens(P).filter((_, k) => !drop.has(k)); const at = { ...P.attr }; if (list.length) at.penPoints = list; else delete at.penPoints; P.attr = at; } }); for (const k of [...app.sel]) if (k.startsWith('pp:')) app.sel.delete(k); return true; }
function penInfo() {
  if (!isEdit()) return ''; const L = activeLayer(); if (!L) return ''; const fs = freeSel(L); const sn = fs.length ? [] : penNodesSel(L); if (!sn.length && !fs.length) return '';
  const pp = fs.length ? fs.map(([ci, k]) => freePens(L.paths[ci])[k]) : sn.map(([ci, i]) => penOf(L.paths[ci].pts[i]) || {}); const P0 = pp[0]; const same = (k) => pp.every((x) => String(x[k] ?? '') === String(P0[k] ?? ''));
  const has = pp.some((x) => Object.keys(x).length);
  return '<div class="ib-head"><span>Pen Point</span><span class="ib-sc">' + (has ? '' : 'path values') + '</span></div><div class="ib-row c3">' + PEN_F.map(([k, l, t]) => '<label class="ib-f" title="' + esc(t) + '"><span>' + l + '</span><input id="ibpen_' + k + '" value="' + (same(k) ? esc(P0[k] ?? '') : '') + '" placeholder="' + (same(k) ? '–' : 'mixed') + '"></label>').join('') + '</div>';
}
function penInfoChange(id, v) {
  const m = /^ibpen_(\w+)$/.exec(id); if (!m) return false; const f = m[1];
  { const L0 = activeLayer(); const fs = freeSel(L0); if (fs.length) { editLayer('Pen Point', (L) => { for (const [ci, k] of fs) { const P = L.paths[ci]; const list = freePens(P).map((x) => ({ ...x })); const o = list[k]; if (!o) continue; if (v === '' || isNaN(+v)) delete o[f]; else o[f] = f === 'progIn' || f === 'progOut' ? Math.max(-1, Math.min(2, +v)) : +v; P.attr = { ...P.attr, penPoints: list }; } }); return true; } }
  editPens('Pen Point', (q) => { const o = { ...(penOf(q) || {}) }; if (v === '' || isNaN(+v)) delete o[f]; else o[f] = f === 'progIn' || f === 'progOut' ? Math.max(-1, Math.min(2, +v)) : +v; setPen(q, Object.keys(o).length ? o : null); }); return true;
}
function editPens(label, fn) { const L0 = activeLayer(); const sn = penNodesSel(L0); if (!sn.length) return false; editLayer(label, (L) => { for (const [ci, i] of sn) { const q = L.paths[ci] && L.paths[ci].pts[i]; if (q) fn(q, L.paths[ci]); } }); return true; }
const addPen = () => editPens('Add Pen Point', (q, P) => { if (!penOf(q)) setPen(q, { width: +P.attr.strokeWidth }); });
const delPen = () => editPens('Remove Pen Point', (q) => setPen(q, null));
function strokeTargets() { const L = activeLayer(); if (!L) return { L: null, idx: [] }; const s = selPaths(); return { L, idx: L.paths.map((_, i) => i).filter((i) => !s || s.has(i)) }; }
/* Symbole (eigene Zeichnungen) für Ecken und Enden */
const IC = (d) => '<svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true">' + d + '</svg>';
/* Ecken als umrissene dicke Linie: die Form der Außenecke ist so deutlich zu sehen; Round Full rundet auch innen */
const JOIN_IC = { 0: IC('<path d="M2 13 L9 3.5 L16 13" fill="none" stroke="currentColor" stroke-width="6" stroke-linejoin="miter"/><path d="M2 13 L9 3.5 L16 13" fill="none" stroke="#fff" stroke-width="3.4" stroke-linejoin="miter"/>'), 1: IC('<path d="M2 13 L9 3.5 L16 13" fill="none" stroke="currentColor" stroke-width="6" stroke-linejoin="round"/><path d="M2 13 L9 3.5 L16 13" fill="none" stroke="#fff" stroke-width="3.4" stroke-linejoin="round"/>'), 2: IC('<path d="M2 13 L9 3.5 L16 13" fill="none" stroke="currentColor" stroke-width="6" stroke-linejoin="bevel"/><path d="M2 13 L9 3.5 L16 13" fill="none" stroke="#fff" stroke-width="3.4" stroke-linejoin="bevel"/>'), 3: IC('<path d="M2 13 Q9 1 16 13" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="butt"/><path d="M2 13 Q9 1 16 13" fill="none" stroke="#fff" stroke-width="3.4"/>') };
const CAP_IC = { 0: IC('<path d="M2 7 H12" stroke="currentColor" stroke-width="6" stroke-linecap="butt"/><path d="M12 1 V13" stroke="#9fb3d6" stroke-width="1"/>'), 1: IC('<path d="M2 7 H11" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><path d="M11 1 V13" stroke="#9fb3d6" stroke-width="1"/>'), 2: IC('<path d="M2 7 H11" stroke="currentColor" stroke-width="6" stroke-linecap="square"/><path d="M11 1 V13" stroke="#9fb3d6" stroke-width="1"/>'),
  3: IC('<path d="M2 4 H12 A3 3 0 0 0 12 10 H2 Z" fill="currentColor"/><path d="M12 1 V13" stroke="#9fb3d6" stroke-width="1"/>'), 4: IC('<path d="M2 4 H14 L10 10 H2 Z" fill="currentColor"/><path d="M15 1 L9 13" stroke="#9fb3d6" stroke-width="1"/>') };
const CAPS5 = [[0, 'Butt'], [1, 'Round'], [2, 'Square'], [3, 'Round Inset'], [4, 'Aligned to axis (hold for X or Y)']];
function strokePalette(pal) {
  if (!isEdit() || !activeLayer() || fullLayer()) return ''; /* Ebene mit voller Farbe: Kontur steht unter Attributes (P-J06) */
  const { L, idx } = strokeTargets(); if (!idx.length) return ''; /* ohne Pfad kein Block (P-A08: Fuß bleibt niedrig) */
  const P = idx.map((i) => L.paths[i]).find(hasStroke); const at = (P && P.attr) || {};
  const scope = selPaths() ? idx.length + ' selected path(s)' : 'all ' + idx.length + ' path(s)';
  /* Handbuch (Masking): gewählter Pfad mit „Mask“ schneidet alle Formen darunter aus */
  const mk = selPaths() ? idx.map((i) => L.paths[i]).filter((Q) => Q && Q.closed) : []; const mOn = mk.length && mk.every((Q) => Q.attr && +Q.attr.mask === 1);
  const maskRow = mk.length ? '<div class="prow"><label class="chk" title="Subtract this path from all shapes below it (Filter › Shape Order sets the order)"><input type="checkbox" data-stk="mask"' + (mOn ? ' checked' : '') + '> Mask</label></div>' : '';
  /* Glyphs 4: W und H stehen immer da (leer = nicht gesetzt); eine Breite eintippen legt die Kontur an */
  const pos = at.strokePos === undefined || at.strokePos === '' ? 0.5 : +at.strokePos; const pct = Math.round((0.5 - pos) * 200);
  const seg = (v, l, tip) => '<button class="stkSeg' + (P && pct === v ? ' on' : '') + '" data-stk="pct" data-v="' + v + '" title="' + tip + '"' + (P ? '' : ' disabled') + '>' + l + '</button>';
  const icons = (id, list, cur, icon) => '<div class="stkSegs stkIco">' + list.map(([k, l]) => '<button class="stkSeg' + (P && (+cur || 0) === k || (k === 4 && +cur >= 4) ? ' on' : '') + '" data-stk="' + id + '" data-v="' + k + '" title="' + l + (k === 4 && +cur === 5 ? ' – X' : k === 4 && +cur === 6 ? ' – Y' : '') + '"' + (P ? '' : ' disabled') + '>' + icon[k] + '</button>').join('') + '</div>';
  const body = '<div class="stkGrid"><label title="Stroke width">W</label><input data-stk="strokeWidth" value="' + (at.strokeWidth ?? '') + '" placeholder="not set"><label title="Stroke height">H</label><input data-stk="strokeHeight" value="' + (at.strokeHeight ?? '') + '" placeholder="not set"' + (P ? '' : ' disabled') + '>' +
    '<label>Position</label><div class="stkPosRow"><div class="stkSegs">' + seg(-100, '◧', 'Left of the path (−100 %)') + seg(0, '▣', 'Center (0 %)') + seg(100, '◨', 'Right of the path (100 %)') + '</div><input data-stk="pctIn" value="' + (P ? pct : '') + '" title="Position in percent: −100 left, 0 center, 100 right"' + (P ? '' : ' disabled') + '><span class="muted">%</span></div>' +
    '<label>Join</label>' + icons('lineJoin', JOINS, at.lineJoin, JOIN_IC) +
    (P && P.closed ? '' : '<label>Start</label>' + icons('lineCapStart', CAPS5, at.lineCapStart, CAP_IC) + '<label>End</label>' + icons('lineCapEnd', CAPS5, at.lineCapEnd, CAP_IC)) +
    (P && P.closed ? '<span></span><label class="chk"><input type="checkbox" data-stk="fill"' + (+at.fill === 1 ? ' checked' : '') + '> Fill</label>' : '') + '</div>' +
    (P ? penSect(L) + '<div class="muted" style="font-size:11px;margin:6px 0">For ' + esc(scope) + '.</div><div class="prow"><button class="pbtn" data-stk="expand" title="Replace the stroke by its outline (Expand Outline). Alt-click: on all masters">Expand Outline</button><button class="pbtn" data-stk="remove">Remove</button></div>' : '<div class="muted" style="font-size:11px;margin:6px 0">Type a width to stroke ' + esc(scope) + '.</div>');
  return pal('stroke', 'Stroke', maskRow + body);
}
/* Expand Outline (Stroke-Palette und Kontextmenü); all = Alt gedrückt = alle Master */
let altHeld = false; for (const t of ['keydown', 'keyup']) window.addEventListener(t, (e) => { if (e.key === 'Alt') altHeld = t === 'keydown'; }, true); window.addEventListener('blur', () => { altHeld = false; });
function expandOutline(all) { const { idx } = strokeTargets(); const am0 = app.settings.allMasters; if (all) app.settings.allMasters = true; /* wie Glyphs: Alt = auf allen Mastern */ try { editLayer('Expand Outline', (L) => { const out = []; L.paths.forEach((P, i) => { if (idx.includes(i) && hasStroke(P)) out.push(...strokeOutline(P).map((c) => F.smoothen({ closed: true, pts: c.pts.map((q) => ({ a: q.a.map(r1), l: q.l.map(r1), r: q.r.map(r1) })) }))); else out.push(P); }); L.paths = out; }); } finally { app.settings.allMasters = am0; } app.sel.clear(); }
function setStroke(label, fn) { const { idx } = strokeTargets(); if (!idx.length) return; editLayer(label, (L) => { for (const i of idx) if (L.paths[i]) fn(L.paths[i], L); }); }
function strokeEvent(e) {
  const el = e.target.closest('[data-stk]'); if (!el || !el.closest('[data-pal="stroke"]')) return; const k = el.dataset.stk;
  if (e.type === 'click' && el.tagName === 'BUTTON') {
    if (k === 'add') { const w = (app.settings.lastStroke || 40); setStroke('Add Stroke', (P) => { P.attr = { ...(P.attr || {}), strokeWidth: w }; }); }
    else if (k === 'remove') setStroke('Remove Stroke', (P) => { if (P.attr) { for (const x of ['strokeWidth', 'strokeHeight', 'strokePos', 'lineCapStart', 'lineCapEnd', 'lineJoin', 'fill']) delete P.attr[x]; if (!Object.keys(P.attr).length) delete P.attr; } });
    else if (k === 'pos') setStroke('Stroke Position', (P) => { if (hasStroke(P)) P.attr.strokePos = +el.dataset.v; });
    else if (k === 'pct') { const v = +el.dataset.v; setStroke('Stroke Position', (P) => { if (hasStroke(P)) P.attr.strokePos = 0.5 - v / 200; }); }
    else if (k === 'lineJoin') { const v = +el.dataset.v; setStroke('Line Join', (P) => { if (hasStroke(P)) { if (v) P.attr.lineJoin = v; else delete P.attr.lineJoin; } }); }
    else if (k === 'lineCapStart' || k === 'lineCapEnd') { const v = +el.dataset.v; setStroke('Line Cap', (P) => { if (hasStroke(P)) { if (v) P.attr[k] = v; else delete P.attr[k]; } }); }
    else if (k === 'penAdd') addPen();
    else if (k === 'penDel') delPen();
    else if (k === 'expand') expandOutline(e.altKey);
    return;
  }
  if (e.type !== 'change') return;
  if (k === 'mask') return setStroke('Mask', (P) => { if (!P.closed) return; if (el.checked) P.attr = { ...(P.attr || {}), mask: 1 }; else if (P.attr) { delete P.attr.mask; if (!Object.keys(P.attr).length) delete P.attr; } });
  if (k === 'fill') return setStroke('Stroke Fill', (P) => { if (hasStroke(P)) { if (el.checked) P.attr.fill = 1; else delete P.attr.fill; } });
  if (k === 'lineCapStart' || k === 'lineCapEnd') return setStroke('Line Cap', (P) => { if (hasStroke(P)) { if (+el.value) P.attr[k] = +el.value; else delete P.attr[k]; } });
  const v = el.value.trim();
  if (k === 'lineJoin') return setStroke('Line Join', (P) => { if (hasStroke(P)) { if (+el.value) P.attr.lineJoin = +el.value; else delete P.attr.lineJoin; } });
  if (k === 'pctIn') { const x = +v; if (isNaN(x) || v === '') return; return setStroke('Stroke Position', (P) => { if (hasStroke(P)) P.attr.strokePos = 0.5 - Math.max(-100, Math.min(100, x)) / 200; }); }
  if (k === 'posPct') { const x = +v; if (isNaN(x)) return; return setStroke('Stroke Position', (P) => { if (hasStroke(P)) P.attr.strokePos = Math.max(0, Math.min(100, x)) / 100; }); }
  if (k.startsWith('pen:')) { const f = k.slice(4); return editPens('Pen Point', (q) => { const o = { ...(penOf(q) || {}) }; if (v === '' || isNaN(+v)) delete o[f]; else o[f] = f === 'progIn' || f === 'progOut' ? Math.max(-1, Math.min(2, +v)) : +v; /* FT3-091: −1 … 2 wie im Info-Feld */ setPen(q, Object.keys(o).length ? o : null); }); }
  if (k === 'strokeWidth') { const w = +v; if (v === '') return setStroke('Remove Stroke', (P) => { if (P.attr) { for (const x of ['strokeWidth', 'strokeHeight', 'strokePos', 'lineCapStart', 'lineCapEnd', 'lineJoin', 'fill']) delete P.attr[x]; if (!Object.keys(P.attr).length) delete P.attr; } }); if (!(w > 0)) return toast('Width must be above 0. Leave it empty to remove the stroke.', 'warn'); app.settings.lastStroke = w; saveSettings(); setStroke('Stroke Width', (P) => { P.attr = { ...(P.attr || {}), strokeWidth: w }; }); } /* Glyphs 4: Breite eintippen legt die Kontur an */
  if (k === 'strokeHeight') setStroke('Stroke Height', (P) => { if (!hasStroke(P)) return; if (v === '' || !(+v > 0)) delete P.attr.strokeHeight; else P.attr.strokeHeight = +v; });
}
const r1 = (x) => Math.round(x * 10) / 10;
let strokeInit = false;
export function registerStrokes() {
  hooks.palettes.push(strokePalette);
  const hasSel = () => penNodesSel(activeLayer()).length > 0;
  cmd('expandOutline', 'Path', 'Expand Outline', '', () => expandOutline(altHeld), { enabled: () => strokeTargets().idx.some((i) => hasStroke(activeLayer().paths[i])), hideDisabled: true, syn: 'stroke outline expand monoline' });
  cmd('addPenPoint', 'Path', 'Add Pen Point', '', addPen, { enabled: () => hasSel() && penNodesSel(activeLayer()).some(([ci, i]) => !penOf(activeLayer().paths[ci].pts[i])), hideDisabled: true, syn: 'stroke pen point width monoline' });
  cmd('removePenPoint', 'Path', 'Remove Pen Point', '', delPen, { enabled: () => penNodesSel(activeLayer()).some(([ci, i]) => !!penOf(activeLayer().paths[ci].pts[i])), hideDisabled: true, syn: 'stroke pen point' });
  hooks.ctx.push((d, ids) => (d.where === 'edit' && !d.items && ids && penNodesSel(activeLayer()).length ? [...ids, '-', 'addPenPoint', 'removePenPoint'] : ids));
  /* Entf löscht gewählte frei platzierte Pen Points (Handbuch) */
  window.addEventListener('keydown', (e) => { if ((e.key !== 'Delete' && e.key !== 'Backspace') || e.ctrlKey || e.metaKey || e.altKey) return; const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return; if (!freeSel(activeLayer()).length) return; e.preventDefault(); e.stopPropagation(); delFreePens(); }, true);
  if (!strokeInit) { strokeInit = true; const sb = document.getElementById('sidebar'); if (sb) { sb.addEventListener('click', strokeEvent); sb.addEventListener('change', strokeEvent);
    /* Handbuch: Knopf „an Achse ausgerichtet“ gedrückt halten → Achse wählen (X oder Y) */
    let hold = null; sb.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-stk^="lineCap"][data-v="4"]'); if (!b || b.disabled) return; const k = b.dataset.stk; clearTimeout(hold);
      hold = setTimeout(() => { hold = 'done'; const r = b.getBoundingClientRect(); const set = (v) => setStroke('Line Cap', (P) => { if (hasStroke(P)) P.attr[k] = v; });
        window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'stroke', items: [{ label: 'Automatic (closest axis)', run: () => set(4) }, { label: 'X Axis', run: () => set(5) }, { label: 'Y Axis', run: () => set(6) }], x: r.left, y: r.bottom + 2 } })); }, 450); });
    sb.addEventListener('pointerup', () => { if (hold !== 'done') clearTimeout(hold); }, true);
    sb.addEventListener('click', (e) => { if (hold === 'done' && e.target.closest('[data-stk^="lineCap"][data-v="4"]')) { hold = null; e.stopImmediatePropagation(); } }, true); } }
}
