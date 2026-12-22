// Ductus – Bauteile: Corner Components (_corner.*), Cap Components (_cap.*), Segment Components (_segment.*) und Brushes (_brush.*)
// Die Bauteile hängen an Punkten der Pfade (L.parts: { type, name, at:[Pfad, Punkt], to?, raw:{options, scale …} }).
// Die Engine rechnet die Formen (wie beim .glyphs-Import); hier: Anwenden fürs Zeichnen/Exportieren, Bedienung, Palette.
import { openComponentInLine } from './compnav.js';
import { app, changed, onChange, activeGlyphName, activeLayer, activeKey, editLayer, editFont, recordLayers, toast, cmd, cmdById, hooks, curTab } from './app.js';
import { partsHook, clone, newLayer, pathsBounds } from './model.js';
import { applyParts, crossOf } from './partsgeom.js';
import { extraNodes } from './nodeview.js';
import { screenOf } from './editview.js';
export { applyParts };
import { tracePath } from './geom.js';
import { dialog } from './main.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const PART_PREFIX = { corner: '_corner.', cap: '_cap.', segment: '_segment.', brush: '_brush.' };
const LABEL = { corner: 'Corner Component', cap: 'Cap Component', segment: 'Segment Component', brush: 'Brush' };

// ---- Bauteile an der aktiven Ebene ----
const selNodes = () => [...app.sel].filter((k) => k[0] === 'n').map((k) => k.split(':').slice(1).map(Number));
export function partGlyphs(type) { const pre = PART_PREFIX[type]; return app.font.glyphs.filter((g) => g.name.startsWith(pre)).map((g) => g.name); }
// Auswahl-Dialog mit Suche (wie Glyphs: Liste der passenden Teil-Glyphen); bietet an, ein neues Bauteil anzulegen
async function pickPart(type, replace) {
  const list = partGlyphs(type);
  const body = '<p class="dlgHint">' + (list.length ? 'Choose the ' + LABEL[type].toLowerCase() + '. The glyph names start with “' + PART_PREFIX[type] + '”.' : 'There is no glyph starting with “' + PART_PREFIX[type] + '” yet. Ductus can create one with a simple starting shape that you then redraw.') + '</p>' +
    (list.length ? '<input id="ppSearch" type="text" placeholder="Search" spellcheck="false"><div class="dlgList" id="ppList">' + list.map((n, i) => '<button data-ppk="' + esc(n) + '" class="' + (i === 0 ? 'on' : '') + '">' + esc(n) + '</button>').join('') + '</div>' : '') +
    '<label class="dlgRow"><span>New part named</span><input id="ppNew" value="' + esc(PART_PREFIX[type] + (type === 'corner' ? 'serif' : type === 'cap' ? 'round' : type === 'segment' ? 'wave' : 'calligraphic')) + '"></label>';
  let chosen = list[0] || null;
  const r = await dialog((replace ? 'Replace ' : 'Add ') + LABEL[type], body, [{ label: 'Cancel', value: null }, { label: 'Create New Part', value: 'new' }, { label: replace ? 'Replace' : 'Add', primary: true, value: 'ok' }], { onInput: (e) => {
    if (e.target.id === 'ppSearch') { const q = e.target.value.toLowerCase(); let first = null; document.querySelectorAll('#ppList [data-ppk]').forEach((b) => { const v = b.dataset.ppk.toLowerCase().includes(q); b.hidden = !v; b.classList.remove('on'); if (v && !first) first = b; }); if (first) { first.classList.add('on'); chosen = first.dataset.ppk; } } } });
  if (r === 'new' || (r === 'ok' && !chosen)) { const nn = document.getElementById('ppNew').value.trim(); if (!nn) return null; return createPartGlyph(type, nn.startsWith(PART_PREFIX[type]) ? nn : PART_PREFIX[type] + nn); }
  return r === 'ok' ? chosen : null;
}
// Klick in der Liste wählt
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('#ppList [data-ppk]'); if (!b) return; document.querySelectorAll('#ppList [data-ppk]').forEach((x) => x.classList.toggle('on', x === b)); const s = document.getElementById('ppSearch'); if (s) { s.value = b.dataset.ppk; s.dispatchEvent(new Event('input', { bubbles: true })); } });
document.addEventListener('dblclick', (e) => { const b = e.target.closest && e.target.closest('#ppList [data-ppk]'); if (!b) return; const ok = [...document.querySelectorAll('#dlgBtns [data-i]')].pop(); if (ok) ok.click(); });
// Neue Teil-Glyphe mit Startform, nicht exportiert, Anker wie Glyphs sie erwartet
export function createPartGlyph(type, name) {
  if (app.font.glyph(name)) return name;
  const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
  editFont('New ' + LABEL[type], (f) => {
    const g = f.addGlyph(name); g.export = false; g.unicode = null;
    for (const m of f.masters) {
      const L = newLayer(type === 'corner' ? 0 : 600); g.layers[m] = L;
      if (type === 'corner') { L.width = 0; L.paths = [{ closed: false, pts: [pt(0, 0), pt(0, -30), pt(60, -30), pt(60, 0)] }]; L.anchors = []; }
      else if (type === 'cap') { L.width = 100; L.paths = [{ closed: false, pts: [pt(0, 0), { a: [50, 40], l: [20, 40], r: [80, 40], smooth: true }, pt(100, 0)] }]; }
      else if (type === 'segment') { L.width = 400; L.paths = [{ closed: false, pts: [pt(0, 0), { a: [100, 40], l: [60, 40], r: [140, 40], smooth: true }, { a: [300, -40], l: [260, -40], r: [340, -40], smooth: true }, pt(400, 0)] }]; L.anchors = [{ name: 'start', x: 0, y: 0 }, { name: 'end', x: 400, y: 0 }]; }
      else { L.width = 400; L.paths = [{ closed: true, pts: [pt(0, -40), pt(400, -10), pt(400, 10), pt(0, 40)] }]; L.anchors = [{ name: 'start', x: 0, y: 0 }, { name: 'end', x: 400, y: 0 }]; }
    }
  });
  toast('Created “' + name + '” (not exported). Open it to draw the part – every glyph that uses it updates.', 'ok', 5000);
  return name;
}
// Bauteile gehören in alle Master (sonst passt die Interpolation nicht): gleich in jede Ebene mit gleichem Pfadaufbau mit einfügen
function everyLayer(label, fn) {
  const name = activeGlyphName(); const g = app.font.glyph(name); const k0 = activeKey(); const L0 = g.layers[k0];
  const shape = (L) => L.paths.map((P) => (P.closed ? 'c' : 'o') + P.pts.length).join(',');
  const keys = Object.keys(g.layers).filter((k) => k !== k0 && (!g.layers[k].meta || g.layers[k].meta.kind !== 'backup') && shape(g.layers[k]) === shape(L0));
  const map = {}; for (const k of keys) { const b = clone(g.layers[k]); fn(g.layers[k], k); if (JSON.stringify(b) !== JSON.stringify(g.layers[k])) map[k] = { before: b, after: clone(g.layers[k]) }; }
  const before = clone(L0); fn(L0, k0); map[k0] = { before, after: clone(L0) };
  recordLayers(label, name, map); return Object.keys(map).length;
}
function addPart(type, name, at, to) {
  const n = everyLayer('Add ' + LABEL[type], (L) => { L.parts = L.parts || []; const x = { type, name }; if (at) x.at = at; if (to) x.to = to; L.parts.push(x); });
  changed('layer'); if (n > 1) toast(LABEL[type] + ' “' + name + '” added in ' + n + ' layers (all compatible masters).', 'ok', 3500);
}
export async function addCornerComponent() {
  const L = activeLayer(); const ns = selNodes().filter(([ci, i]) => L.paths[ci] && L.paths[ci].pts[i]);
  if (!ns.length) { toast('Select one or more corner points first.', 'info'); return; }
  const name = await pickPart('corner'); if (!name) return;
  const n = everyLayer('Add Corner Component', (LL) => { LL.parts = LL.parts || []; for (const at of ns) { if (LL.parts.some((p) => p.type === 'corner' && p.at && p.at[0] === at[0] && p.at[1] === at[1])) continue; LL.parts.push({ type: 'corner', name, at }); } });
  changed('layer'); toast(ns.length + ' corner component(s) “' + name + '” added' + (n > 1 ? ' in ' + n + ' layers (all compatible masters)' : '') + '. Alignment and size: Parts palette on the right.', 'ok', 4500);
}
// Handbuch D124: Rechtsklick auf einen Extra-Knoten (View › Show Nodes › Extra Nodes) › Add Corner Component
export async function addCornerAtExtra(at) {
  const name = await pickPart('corner'); if (!name) return;
  const n = everyLayer('Add Corner Component', (LL) => { LL.parts = LL.parts || []; if (!LL.parts.some((p) => p.type === 'corner' && JSON.stringify(p.at) === JSON.stringify(at))) LL.parts.push({ type: 'corner', name, at: at.slice() }); });
  changed('layer'); toast('Corner component “' + name + '” added at the extra node' + (n > 1 ? ' in ' + n + ' layers' : '') + '. The overlap is removed there in the preview and on export.', 'ok', 4500);
}
export function extraNodeAtScreen(cx, cy) {
  if (!app.settings.extraNodes) return null; const L = activeLayer(); if (!L || !L.paths.length) return null;
  for (const x of extraNodes(L)) { const s = screenOf(x); if (s && Math.hypot(s[0] - cx, s[1] - cy) <= 6 && x.at) return x; } return null;
}
function initExtraCtx() {
  const cv = document.getElementById('editCanvas'); if (!cv || cv.__ffExtra) return; cv.__ffExtra = true;
  cv.addEventListener('contextmenu', (e) => { const x = extraNodeAtScreen(e.clientX, e.clientY); if (!x) return; e.preventDefault(); e.stopImmediatePropagation();
    window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'extra', items: [{ label: 'Add Corner Component…', run: () => addCornerAtExtra(x.at) }], x: e.clientX, y: e.clientY } })); }, true);
}
setTimeout(initExtraCtx, 0); document.addEventListener('DOMContentLoaded', initExtraCtx);
// zwei benachbarte Punkte eines Pfades (für Kappen und Segmente) in Pfadrichtung
function pairSel() {
  const L = activeLayer(); const ns = selNodes(); if (ns.length !== 2 || ns[0][0] !== ns[1][0]) return null; const P = L.paths[ns[0][0]]; const n = P.pts.length;
  let [a, b] = ns[0][1] < ns[1][1] ? [ns[0], ns[1]] : [ns[1], ns[0]];
  if (P.closed && a[1] === 0 && b[1] === n - 1) [a, b] = [b, a]; // über den Startpunkt hinweg
  return [a, b];
}
export async function addCapComponent() {
  const pr = pairSel(); if (!pr) { toast('Select the two points at the end of a stroke (for example both corners at the bottom of a stem).', 'info', 4500); return; }
  const name = await pickPart('cap'); if (!name) return; addPart('cap', name, pr[0], pr[1]);
}
// Gewählte Punkte je Pfad in Pfadfolge paaren: (1,2),(2,3) … – ein angeklicktes Segment wählt seine beiden Punkte (wie Glyphs)
function selPairs(adjacentOnly) {
  const L = activeLayer(); const by = new Map(); for (const [ci, i] of selNodes()) { if (!L.paths[ci]) continue; if (!by.has(ci)) by.set(ci, []); by.get(ci).push(i); }
  const out = [];
  for (const [ci, is] of by) { const P = L.paths[ci], n = P.pts.length; is.sort((a, b) => a - b);
    if (P.closed && is.length === 2 && is[0] === 0 && is[1] === n - 1) { out.push([[ci, n - 1], [ci, 0]]); continue; } // über den Startpunkt
    for (let k = 0; k + 1 < is.length; k++) if (!adjacentOnly || is[k + 1] === is[k] + 1) out.push([[ci, is[k]], [ci, is[k + 1]]]); }
  return out;
}
function addPartsOn(type, name, pairs) {
  const n = everyLayer('Add ' + LABEL[type], (L) => { L.parts = L.parts || []; for (const [a, b] of pairs) { if (L.parts.some((p) => p.type === type && JSON.stringify([p.at, p.to]) === JSON.stringify([a, b]))) continue; L.parts.push({ type, name, at: a.slice(), to: b.slice() }); } });
  changed('layer'); toast(pairs.length + ' ' + LABEL[type].toLowerCase() + (pairs.length > 1 ? 's' : '') + ' “' + name + '” added' + (n > 1 ? ' in ' + n + ' layers (all compatible masters)' : '') + '.', 'ok', 3000);
}
export async function addSegmentComponent() {
  const prs = selPairs(true); if (!prs.length) { toast('Click a segment (or select both of its points) first. Several segments get one each.', 'info', 3500); return; }
  const name = await pickPart('segment'); if (!name) return; addPartsOn('segment', name, prs);
}
// Brush wie Glyphs: an Segmenten; gewählte Punkte werden die Enden (zwei entfernte Punkte = ein Brush über alle Segmente dazwischen)
export async function addBrush() {
  const L = activeLayer(); const ns = selNodes(); if (!ns.length) { toast('Click a segment (or select its two end points) first.', 'info'); return; }
  const prs = selPairs(false); const name = await pickPart('brush'); if (!name) return;
  if (prs.length) { addPartsOn('brush', name, prs); return; }
  const ci = ns[0][0]; if (L.paths[ci].closed) toast('Brushes are meant for open paths; it is applied along the whole closed path.', 'warn');
  addPart('brush', name, [ci, 0], null); // ein einzelner Punkt: ganzer Pfad
}
export function removeParts(idx) {
  const L0 = activeLayer(); const ref = idx != null && L0.parts && L0.parts[idx] ? JSON.stringify([L0.parts[idx].type, L0.parts[idx].name, L0.parts[idx].at]) : null;
  everyLayer('Remove Parts', (L) => { if (ref && L.parts) { const j = L.parts.findIndex((p) => JSON.stringify([p.type, p.name, p.at]) === ref); if (j >= 0) L.parts.splice(j, 1); if (!L.parts.length) delete L.parts; return; } if (!L.parts) return; if (idx == null) { const sn = new Set(selNodes().map((x) => x.join(':'))); L.parts = L.parts.filter((p) => !(p.at && sn.has(p.at.join(':')))); } else L.parts.splice(idx, 1); if (!L.parts.length) delete L.parts; });
  changed('layer');
}
// Bauteile fest in die Umrisse übernehmen (wie Glyphs: Decompose Corner Components)
export function decomposeParts(idx) {
  const name = activeGlyphName(); const L0 = activeLayer(); const ref = idx != null && L0.parts && L0.parts[idx] ? JSON.stringify([L0.parts[idx].type, L0.parts[idx].name, L0.parts[idx].at]) : null;
  everyLayer('Decompose Parts', (L, k) => { if (!L.parts || !L.parts.length) return; const j = ref ? L.parts.findIndex((p) => JSON.stringify([p.type, p.name, p.at]) === ref) : -1; if (ref && j < 0) return; const keep = ref ? L.parts.filter((_, i) => i !== j) : []; const only = ref ? [L.parts[j]] : L.parts; const tmp = { ...L, parts: only }; L.paths = applyParts(app.font, name, k, tmp); L.parts = keep; if (!L.parts.length) delete L.parts; });
  changed('layer');
}
function setPartOpt(i, fn) { editLayer('Change Part', (L) => { const P = L.parts && L.parts[i]; if (!P) return; P.raw = P.raw || {}; fn(P); if (!Object.keys(P.raw).length) delete P.raw; }); changed('layer'); }
/* Ausrichtung/Fit gelten wie im Bauteile-Panel für alle kompatiblen Ebenen (Info-Feld und Panel verhalten sich gleich); die Skalierung bleibt je Ebene */
function setPartOptAll(i, label, fn) { const L0 = activeLayer(); const P0 = L0 && L0.parts && L0.parts[i]; if (!P0) return; const ref = JSON.stringify([P0.type, P0.name, P0.at]);
  everyLayer(label, (L) => { const P = (L.parts || []).find((p) => JSON.stringify([p.type, p.name, p.at]) === ref); if (!P) return; P.raw = P.raw || {}; fn(P); if (!Object.keys(P.raw).length) delete P.raw; }); changed('layer'); }

// ---- Zeichnen in der Bearbeitungsansicht: wie Glyphs zartblauer Grund unter jedem Bauteil, gewählte kräftiger ----
const selParts = () => [...app.sel].filter((k) => k[0] === 'p').map((k) => +k.split(':')[1]);
const regCache = new WeakMap();
// je Bauteil: Umriss mit nur diesem Bauteil (Bereich, den es ändert = Unterschied zum Umriss ohne Bauteile)
function partRegions(L) {
  const name = activeGlyphName(); const sig = app.font.rev + '|' + activeKey() + '|' + JSON.stringify(L.paths) + JSON.stringify(L.parts);
  const c = regCache.get(L); if (c && c.sig === sig) return c.regs;
  const regs = (L.parts || []).map((P) => { try { return applyParts(app.font, name, activeKey(), { ...L, parts: [P] }); } catch (e) { return null; } });
  regCache.set(L, { sig, regs }); return regs;
}
let hitCv = null;
const p2d = (paths, T) => { const pp = new Path2D(); for (const P of paths) tracePath(pp, P, T); return pp; };
// Treffer: Punkt liegt im Bereich, den das Bauteil hinzufügt oder wegnimmt
export function partAt(L, p) {
  if (!L || !L.parts || !L.parts.length) return -1; const regs = partRegions(L);
  const ctx = (hitCv || (hitCv = document.createElement('canvas'))).getContext('2d'); const id = (q) => q; const base = p2d(L.paths.filter((P) => P.closed), id);
  const inB = ctx.isPointInPath(base, p[0], p[1], 'nonzero');
  for (let k = L.parts.length - 1; k >= 0; k--) { const r = regs[k]; if (!r) continue; if (ctx.isPointInPath(p2d(r.filter((P) => P.closed !== false), id), p[0], p[1], 'nonzero') !== inB) return k; }
  return -1;
}
function fillDiff(ctx, A, B, W) { // Fläche in A, aber nicht in B
  ctx.save(); const clip = new Path2D(); clip.rect(-W, -W, 3 * W, 3 * W); clip.addPath(B); ctx.clip(clip, 'evenodd'); ctx.fill(A, 'nonzero'); ctx.restore();
}
export function drawPartsOverlay(ctx, name, L, T) {
  if (!L || !L.parts || !L.parts.length) return;
  const out = applyParts(app.font, name, activeKey(), L); const regs = partRegions(L); const sel = new Set(selParts());
  const W = Math.max(ctx.canvas.width, ctx.canvas.height) * 2;
  ctx.save(); const base = p2d(L.paths.filter((P) => P.closed), T);
  L.parts.forEach((P, k) => { const r = regs[k]; if (!r) return; const R = p2d(r.filter((Q) => Q.closed !== false), T);
    ctx.fillStyle = sel.has(k) ? 'rgba(47,111,223,0.38)' : 'rgba(47,111,223,0.13)'; fillDiff(ctx, R, base, W); fillDiff(ctx, base, R, W); });
  ctx.beginPath(); for (const P of out) tracePath(ctx, P, T); ctx.strokeStyle = 'rgba(80,84,96,0.55)'; ctx.lineWidth = 1; ctx.setLineDash([3, 2]); ctx.stroke(); ctx.setLineDash([]);
  ctx.font = '10px system-ui, "Segoe UI", sans-serif'; ctx.textBaseline = 'bottom';
  L.parts.forEach((P, k) => { const xq = P.at && P.at.length === 4 && crossOf(L.paths, P.at); const q = xq ? { a: xq } : P.at && L.paths[P.at[0]] && L.paths[P.at[0]].pts[P.at[1]]; if (!q) return; const s = T(q.a);
    ctx.fillStyle = sel.has(k) ? '#1f4fae' : '#2f6fdf'; ctx.globalAlpha = sel.has(k) ? 1 : 0.75; ctx.fillText(P.name.replace(/^_(corner|cap|segment|brush)\./, ''), s[0] + 8, s[1] - 6); ctx.globalAlpha = 1; });
  ctx.restore();
}

// ---- Info-Feld bei einem gewählten Bauteil (wie Glyphs: Name zum Tauschen, Pfeil öffnet, Skalierung – negativ spiegelt, Ausrichtung, Fit) ----
const scaleOf = (P) => { const raw = P.raw || {}; return raw.scale ? String(Array.isArray(raw.scale) ? raw.scale.join(',') : raw.scale).replace(/[{}()\s]/g, '').split(',').map(Number) : [1, 1]; };
// Werte wie in der .glyphs-Datei (Hint options): 0 = links (Standard), 1 = rechts, 2 = beide, 4 = keine
export const ALIGN = [[0, '←', 'Align the start node to the diagonal, the end node stays (bottom-left and top-right serifs)'], [1, '→', 'Align the end node to the diagonal, the start node stays (bottom-right and top-left serifs)'], [2, '↔', 'Blend left and right alignment (ink traps)'], [4, '×', 'Align neither node']];
export function partInfoHTML(f) {
  const ks = selParts(); if (ks.length !== 1 || [...app.sel].some((k) => k[0] !== 'p')) return '';
  const L = activeLayer(); const P = L && L.parts && L.parts[ks[0]]; if (!P) return '';
  const sc = scaleOf(P); const al = +(P.raw || {}).options || 0;
  let extra = '';
  if (P.type === 'corner') extra = '<span class="ib-palign">' + ALIGN.map(([v, l, t]) => '<button data-ibpal="' + v + '" class="' + (al === v ? 'on' : '') + '" title="' + esc(t) + '">' + l + '</button>').join('') + '</span>';
  if (P.type === 'cap') { const ca = (P.raw || {}).alignment != null ? +P.raw.alignment : 4; extra = '<span class="ib-palign">' + ALIGN.map(([v, l, t]) => '<button data-ibpcal="' + v + '" class="' + (ca === v ? 'on' : '') + '" title="' + esc(t.replace(/\(.*\)/, '').replace('Align the start node', 'Cap sides follow the stem at the start node').replace('Align the end node', 'Cap sides follow the stem at the end node')) + '">' + l + '</button>').join('') + '</span><label class="ib-chk" title="Match the cap to the width of the stroke"><input type="checkbox" id="ib_pfit"' + ((al & 3) ? ' checked' : '') + '> Fit</label>'; }
  return '<div class="ib-head"><span>' + LABEL[P.type] + '</span><button class="ib-go" id="ib_pgo" title="Open “' + esc(P.name) + '” for editing">→</button></div><div class="ib-row c2">' +
    '<label class="ib-f wide" title="Click to swap for another ' + LABEL[P.type].toLowerCase() + '"><span>⊡</span><input id="ib_pname" value="' + esc(P.name) + '" readonly></label>' +
    f('ib_psx', '↔', Math.round(sc[0] * 1000) / 10 + '%', { title: 'Horizontal scale in percent (negative flips, e.g. a left serif becomes a right one)' }) +
    f('ib_psy', '↕', Math.round((sc[1] ?? 1) * 1000) / 10 + '%', { title: 'Vertical scale in percent (negative flips)' }) + extra + '</div>';
}
function partIndex() { const ks = selParts(); return ks.length === 1 ? ks[0] : -1; }
async function swapPart(i) {
  const L = activeLayer(); const P = L.parts[i]; const name = await pickPart(P.type, true); if (!name || name === P.name) return;
  const ref = JSON.stringify([P.type, P.name, P.at]); everyLayer('Replace ' + LABEL[P.type], (LL) => { const Q = (LL.parts || []).find((q) => JSON.stringify([q.type, q.name, q.at]) === ref); if (Q) Q.name = name; }); changed('layer');
}
function initPartInfo() {
  const box = document.getElementById('infoBox'); if (!box) return;
  box.addEventListener('click', (e) => { const i = partIndex(); if (i < 0) return; const L = activeLayer();
    if (e.target.id === 'ib_pgo') { /* Handbuch: Pfeil fügt die Teil-Glyphe in den Edit-Tab ein und aktiviert sie */ if (!openComponentInLine(L.parts[i].name)) window.dispatchEvent(new CustomEvent('ff-open', { detail: { names: [L.parts[i].name], newTab: true } })); return; }
    if (e.target.id === 'ib_pname') { swapPart(i); return; }
    { const cb = e.target.closest('[data-ibpcal]'); if (cb) { cb.blur(); const v = +cb.dataset.ibpcal; setPartOptAll(i, 'Cap Alignment', (P) => { if (v === 4) delete P.raw.alignment; else P.raw.alignment = v; }); return; } }
    const b = e.target.closest('[data-ibpal]'); if (b) { b.blur(); const v = +b.dataset.ibpal; setPartOptAll(i, 'Corner Alignment', (P) => { if (v) P.raw.options = v; else delete P.raw.options; }); return; }
    if (e.target.id === 'ib_pfit') setPartOptAll(i, 'Fit Cap', (P) => { if (e.target.checked) P.raw.options = 3; else delete P.raw.options; });
  });
  box.addEventListener('change', (e) => { if (e.target.id !== 'ib_psx' && e.target.id !== 'ib_psy') return; const i = partIndex(); if (i < 0) return;
    const v = parseFloat(String(e.target.value).replace('%', '')) / 100; if (!v || isNaN(v)) { e.stopPropagation(); changed('sel'); return; } const ax = e.target.id === 'ib_psx' ? 0 : 1;
    e.stopPropagation(); setPartOpt(i, (P) => { const cur = scaleOf(P); cur[ax] = v; if (cur[0] === 1 && cur[1] === 1) delete P.raw.scale; else P.raw.scale = cur; }); }, true);
}
// Spiegeln (Transformations-Palette, Path › Flip) bei gewählten Bauteilen: Skalierung negativ
function flipParts(ax) { const ks = selParts(); editLayer('Flip ' + (ks.length > 1 ? 'Parts' : 'Part'), (L) => { for (const k of ks) { const P = L.parts && L.parts[k]; if (!P) continue; P.raw = P.raw || {}; const cur = scaleOf(P); cur[ax] = -cur[ax]; if (cur[0] === 1 && cur[1] === 1) delete P.raw.scale; else P.raw.scale = cur; if (!Object.keys(P.raw).length) delete P.raw; } }); }
// Kopieren/Einfügen wie Glyphs: gewähltes Bauteil kopieren, Punkte bzw. Segmente wählen, einfügen
let partClip = null;
function pasteParts() {
  let n = 0, first = true; const corners = selNodes(), pairs = selPairs(true);
  /* wie Hinzufügen: in allen kompatiblen Master-Ebenen (Runde 3 BT3-074) */
  const nl = everyLayer('Paste ' + (partClip.length > 1 ? 'Parts' : 'Part'), (LL) => { const cnt = first; first = false; LL.parts = LL.parts || [];
    for (const c of partClip) {
      if (c.type === 'corner') for (const at of corners) { if (LL.parts.some((p) => p.type === 'corner' && JSON.stringify(p.at) === JSON.stringify(at))) continue; LL.parts.push({ type: 'corner', name: c.name, at: at.slice(), ...(c.raw ? { raw: clone(c.raw) } : {}) }); if (cnt) n++; }
      else for (const [a, b] of pairs) { LL.parts.push({ type: c.type, name: c.name, at: a.slice(), to: b.slice(), ...(c.raw ? { raw: clone(c.raw) } : {}) }); if (cnt) n++; }
    } if (!LL.parts.length) delete LL.parts; });
  if (n) { changed('layer'); if (nl > 1) toast('Pasted in ' + nl + ' layers (all compatible masters).', 'ok', 2500); }
  if (!n) toast(partClip.some((c) => c.type === 'corner') ? 'Select the points that should get the corner component, then paste.' : 'Select the segments (both points of each) that should get the part, then paste.', 'info', 3500);
  return true;
}
export function wrapPartCommands() {
  const wrap = (id, fn) => { const c = cmdById.get(id); if (!c || c.todo) return; const orig = c.run; c.run = (...a) => (fn(...a) ? undefined : orig(...a)); };
  const onlyParts = () => { const ks = [...app.sel]; return ks.length > 0 && ks.every((k) => k[0] === 'p'); };
  wrap('delete', () => { if (!selParts().length || curTab().type !== 'edit') return false; const L = activeLayer(); const refs = selParts().map((k) => L.parts[k]).filter(Boolean).map((P) => JSON.stringify([P.type, P.name, P.at, P.to]));
    everyLayer('Delete ' + (refs.length > 1 ? 'Parts' : 'Part'), (LL) => { if (!LL.parts) return; LL.parts = LL.parts.filter((P) => !refs.includes(JSON.stringify([P.type, P.name, P.at, P.to]))); if (!LL.parts.length) delete LL.parts; });
    app.sel = new Set([...app.sel].filter((k) => k[0] !== 'p')); if (app.sel.size) return false; changed('layer'); return true; });
  wrap('copy', () => { if (!onlyParts()) { partClip = null; return false; } const L = activeLayer(); partClip = selParts().map((k) => L.parts[k]).filter(Boolean).map((P) => ({ type: P.type, name: P.name, raw: P.raw ? clone(P.raw) : null })); toast('Copied. Select points or segments and paste to add the same part there.', 'ok', 2500); return true; });
  wrap('cut', () => { partClip = null; return false; });
  wrap('paste', () => (partClip && curTab().type === 'edit' && selNodes().length ? pasteParts() : false));
  wrap('flipH', () => { if (!onlyParts()) return false; flipParts(0); return true; });
  wrap('flipV', () => { if (!onlyParts()) return false; flipParts(1); return true; });
  const dl = (k) => { const L = activeLayer(); const P = L && L.parts && L.parts[k]; return P ? { corner: 'Decompose Corner', cap: 'Decompose Cap', segment: 'Decompose Segment Component', brush: 'Decompose Brush' }[P.type] : 'Decompose'; };
  cmd('decomposeSelPart', '', () => dl(selParts()[0]), '', () => { const ks = selParts().sort((a, b) => b - a); for (const k of ks) decomposeParts(k); app.sel.clear(); changed('sel'); }, { enabled: () => selParts().length > 0, syn: 'decompose corner cap segment brush part' });
  hooks.ctx.push((d, ids) => (d.where !== 'font' && curTab().type === 'edit' && selParts().length ? ['decomposeSelPart', 'delete', '-', 'copy'].concat(ids.filter((x) => !['cut', 'copy', 'paste', 'delete', 'decomposeParts', 'removeParts'].includes(x))) : ids));
  initPartInfo();
  window.__ffParts = { partAt, regionPoint: (k) => { const L = activeLayer(); const regs = partRegions(L); const r = regs[k]; if (!r) return null; const b = pathsBounds(r); if (!b) return null;
    const ins = (x, y) => partAt(L, [x, y]) === k; for (let y = b.yMin; y <= b.yMax; y += 2) for (let x = b.xMin; x <= b.xMax; x += 2) if (ins(x, y) && ins(x - 3, y) && ins(x + 3, y) && ins(x, y - 3) && ins(x, y + 3)) return [x, y]; return null; } }; // für Tests: ein Punkt sicher innen
}

// ---- Palette „Parts“ in der Seitenleiste ----
export function partsPaletteHTML() {
  const L = activeLayer(); if (!L) return '';
  const ps = L.parts || [];
  const rows = ps.map((P, i) => {
    const raw = P.raw || {}; const sc = raw.scale ? String(Array.isArray(raw.scale) ? raw.scale.join(',') : raw.scale).replace(/[{}()\s]/g, '').split(',').map(Number) : [1, 1];
    const al = +raw.options || 0;
    const where = P.at && P.at.length === 4 ? 'extra node: path ' + (P.at[0] + 1) + ' × path ' + (P.at[2] + 1) : P.at ? 'path ' + (P.at[0] + 1) + ', point ' + (P.at[1] + 1) + (P.to ? '–' + (P.to[1] + 1) : '') : 'whole path';
    let ctl = '';
    if (P.type === 'corner') ctl = '<span class="partAlign" title="Which side of the corner the part follows">' + ALIGN.map(([v, l, t]) => '<button data-palign="' + i + ':' + v + '" class="' + (al === v ? 'on' : '') + '" title="' + t + '">' + l + '</button>').join('') + '</span>';
    if (P.type === 'cap') ctl = '<span class="partAlign"><button data-pfit="' + i + '" class="' + ((al & 3) ? 'on' : '') + '" title="Stretch the cap to the width of the stroke">Fit</button></span>';
    const scale = '<span class="tNum sm" title="Scale width (this layer only, so each master can differ)"><input data-pscale="' + i + ':0" value="' + Math.round(sc[0] * 100) + '"><em>%</em></span><span class="tNum sm" title="Scale height"><input data-pscale="' + i + ':1" value="' + Math.round((sc[1] ?? 1) * 100) + '"><em>%</em></span>';
    return '<div class="partRow" data-prow="' + i + '"><div class="partTop"><span class="partType">' + P.type + '</span><button class="linkBtn" data-popen="' + esc(P.name) + '" title="Open the part glyph">' + esc(P.name) + '</button></div><div class="partWhere">' + where + '</div><div class="partCtl">' + ctl + scale + '<button class="pbtn sm" data-pdec="' + i + '" title="Make it part of the outline">Decompose</button><button class="pbtn sm" data-pdel="' + i + '" title="Remove">×</button></div></div>';
  }).join('');
  return (rows || '<div class="lyEmpty">No corner, cap or segment components. Right-click a point to add one.</div>') +
    '<div class="prow"><button class="pbtn" data-cmd="addCorner" title="Add a corner component at the selected point(s)">Corner…</button><button class="pbtn" data-cmd="addCap" title="Add a cap between two selected points">Cap…</button><button class="pbtn" data-cmd="addSegment" title="Replace the segment between two selected points">Segment…</button><button class="pbtn" data-cmd="addBrush" title="Apply a brush along the selected open path">Brush…</button></div>';
}

export function initParts() {
  wrapPartCommands();
  partsHook.apply = (font, name, key, L) => applyParts(font, name, key, L);
  const sb = document.getElementById('sidebar');
  if (sb) {
    sb.addEventListener('click', (e) => {
      const a = e.target.closest('[data-palign]'); if (a) { const [i, v] = a.dataset.palign.split(':').map(Number); const L0 = activeLayer(); const P0 = L0.parts[i]; const ref = JSON.stringify([P0.type, P0.name, P0.at]);
        everyLayer('Corner Alignment', (L) => { const P = (L.parts || []).find((p) => JSON.stringify([p.type, p.name, p.at]) === ref); if (!P) return; P.raw = P.raw || {}; if (v) P.raw.options = v; else delete P.raw.options; if (!Object.keys(P.raw).length) delete P.raw; }); changed('layer'); return; }
      const f = e.target.closest('[data-pfit]'); if (f) { const i = +f.dataset.pfit; setPartOptAll(i, 'Fit Cap', (P) => { if (+P.raw.options & 3) delete P.raw.options; else P.raw.options = 3; }); return; }
      const d = e.target.closest('[data-pdec]'); if (d) { decomposeParts(+d.dataset.pdec); return; }
      const x = e.target.closest('[data-pdel]'); if (x) { removeParts(+x.dataset.pdel); return; }
      const o = e.target.closest('[data-popen]'); if (o) { window.dispatchEvent(new CustomEvent('ff-open', { detail: { names: [o.dataset.popen], newTab: true } })); return; }
      const r = e.target.closest('[data-prow]'); if (r) { const L = activeLayer(); const P = L && L.parts && L.parts[+r.dataset.prow]; if (P && P.at) { app.sel = new Set(['n:' + P.at[0] + ':' + P.at[1]].concat(P.to ? ['n:' + P.to[0] + ':' + P.to[1]] : [])); changed('sel'); } }
    });
    sb.addEventListener('change', (e) => { const s = e.target.dataset && e.target.dataset.pscale; if (!s) return; const [i, ax] = s.split(':').map(Number); const v = parseFloat(e.target.value) / 100; if (!v || isNaN(v)) return; // negativ = spiegeln (wie Glyphs)
      setPartOpt(i, (P) => { const cur = P.raw.scale ? String(Array.isArray(P.raw.scale) ? P.raw.scale.join(',') : P.raw.scale).replace(/[{}()\s]/g, '').split(',').map(Number) : [1, 1]; cur[ax] = v; if (cur[0] === 1 && cur[1] === 1) delete P.raw.scale; else P.raw.scale = cur; }); });
  }
  // Kontextmenü am Punkt: Bauteile hinzufügen/entfernen
  hooks.ctx.push((d, ids) => {
    if (d.where === 'font' || !activeGlyphName()) return ids; const L = activeLayer(); const ns = selNodes(); if (!L) return ids;
    const extra = [];
    if (ns.length >= 1) extra.push('addCorner');
    if (ns.length === 2 && ns[0][0] === ns[1][0]) extra.push('addCap', 'addSegment');
    if (ns.length && L.paths[ns[0][0]]) extra.push('addBrush'); /* Glyphs: an jedem gewählten Segment */
    const has = L.parts && L.parts.some((p) => p.at && ns.some((n) => n[0] === p.at[0] && n[1] === p.at[1]));
    if (selParts().length) { /* ein gewähltes Bauteil hat schon „Decompose Corner“ usw. – keinen zweiten Decompose-Eintrag */ }
    else if (has) extra.push('removeParts', 'decomposeParts');
    else if (L.parts && L.parts.length) extra.push('decomposeParts');
    return extra.length ? ids.concat(['-'], extra) : ids;
  });
  // Punkte einfügen/löschen: Bauteile bleiben am selben Punkt (Zuordnung über die Lage der unveränderten Punkte)
  const prev = hooks.afterLayer;
  hooks.afterLayer = (name, before, after) => { if (prev) prev(name, before, after); remapParts(name, before, after); };
}
function remapParts(name, before, after) {
  if (!before || !after || !before.parts || !before.parts.length) return; const L = activeLayer(); if (!L || !L.parts) return;
  let moved = false;
  const map = (r) => { if (!r) return r; const B = before.paths[r[0]], A = after.paths[r[0]]; if (!B || !A || B.pts.length === A.pts.length) return r; const q = B.pts[r[1]]; if (!q) return r; const j = A.pts.findIndex((x) => x.a[0] === q.a[0] && x.a[1] === q.a[1]); if (j >= 0 && j !== r[1]) { moved = true; return [r[0], j]; } return r; };
  for (const P of L.parts) { P.at = map(P.at); if (P.to) P.to = map(P.to); }
  if (moved) changed('layer');
}

export function registerPartCommands() {
  const E = () => !!activeGlyphName();
  cmd('addCorner', '', 'Add Corner Component…', '', addCornerComponent, { enabled: () => E() && selNodes().length > 0, syn: 'corner component serif _corner' });
  cmd('addCap', '', 'Add Cap Component…', '', addCapComponent, { enabled: () => E() && selNodes().length === 2, syn: 'cap component stroke end _cap' });
  cmd('addSegment', '', 'Add Segment Component…', '', addSegmentComponent, { enabled: () => E() && selNodes().length === 2, syn: 'segment component _segment' });
  cmd('addBrush', '', 'Add Brush…', '', addBrush, { enabled: () => E() && selNodes().length > 0, syn: 'brush stroke _brush' });
  cmd('removeParts', '', 'Remove Corner Component', '', () => removeParts(), { enabled: E });
  cmd('decomposeParts', '', 'Decompose Corner Components', '', () => decomposeParts(), { enabled: () => E() && !!(activeLayer() && activeLayer().parts && activeLayer().parts.length), syn: 'decompose corner cap segment brush' });
}
/* Pfad umgedreht (z. B. beim Spiegeln): Bauteile bleiben an denselben Punkten (Handbuch B51: aus einer linken Ecke wird so eine rechte) */
let FLIPAX = 1; let UNAL = 0;
export function remapPartsReversed(L, cis, mirrorAx = 0) { FLIPAX = 1; UNAL = mirrorAx; /* unausgerichtete Ecken: an der Spiegelachse umkehren */
  if (!L || !L.parts || !L.parts.length) return; const set = new Set(cis);
  const rev = (r) => { if (!r || !set.has(r[0])) return r; const P = L.paths[r[0]]; if (!P) return r; const n = P.pts.length; const i = r[1]; const j = P.closed ? (n - i) % n : n - 1 - i; return r.length > 2 ? [r[0], j, ...r.slice(2)] : [r[0], j]; };
  for (const P of L.parts) { if (!P.at || !set.has(P.at[0])) continue; const a = rev(P.at), t = P.to ? rev(P.to) : null; if (t) { P.at = t; P.to = a; } else P.at = a;
    if (P.type === 'corner') { P.raw = P.raw || {}; const o = +P.raw.options || 0; if (o === 0 || o === 1) { const n = 1 - o; if (n) P.raw.options = n; else delete P.raw.options; } } /* Ausrichtung am ausgehenden ↔ eingehenden Segment */
    /* gespiegelt + umgedreht: Bauteil auf der anderen Seite des Pfads – Höhe umkehren, damit es gespiegelt erscheint */ if (FLIPAX != null) { P.raw = P.raw || {}; const fa = P.type === 'corner' && +(P.raw || {}).options === 4 ? UNAL : FLIPAX; const cur = scaleOf(P); if (fa != null) cur[fa] = -cur[fa]; if (cur[0] === 1 && cur[1] === 1) delete P.raw.scale; else P.raw.scale = cur; if (!Object.keys(P.raw).length) delete P.raw; } }
}
