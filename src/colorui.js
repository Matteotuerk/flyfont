// Ductus – Bedienung der Farbschriften: Palette „Color Layers“ (Seitenleiste) und Fenster „Color Palettes“
// Farbebenen gehören zu einem Master (wie in Glyphs „Color Palette“-Ebenen). Reihenfolge = Stapel von unten nach oben.
import { sbixSizes, setSbixSizes } from './sbix.js';
import { app, curTab, activeGlyphName, editLayer, editFont, cmd, toast, changed, hooks } from './app.js';
import { clone } from './model.js';
import { dialog } from './main.js';
import { getPalettes, setPalettes, colorIndexOf, isColorLayer, newColorLayer, colorLayers, newExtraLayer, extraKind, glyphsRGBA } from './colorfont.js';
import { pickImage, addImageFile } from './editextras.js';
import { initGradientUI } from './gradientui.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isEdit = () => curTab().type === 'edit';
const masterLayer = () => { const n = activeGlyphName(); return n && app.font.glyph(n) ? app.font.layer(n, app.master) : null; };
const subIdx = () => { const s = app.subLayer, n = activeGlyphName(); return s && s.name === n && s.master === app.master ? s.i : null; };
const kindOf = (e) => { const at = e.attr || {}; if (isColorLayer(e)) return 'color'; if (+at.svg === 1 || /^svg/i.test(e.name)) return 'SVG'; if (at.sbixSize !== undefined || /^iColor/i.test(e.name)) return 'iColor ' + (at.sbixSize ?? ''); if (+at.color === 1) return 'Full color'; return 'Backup'; };

function swatch(idx, pals) {
  const c = idx === '*' ? null : (pals[0] || [])[idx];
  return '<span class="clSw' + (idx === '*' ? ' fg' : '') + '" style="' + (c ? 'background:' + c.hex + ';opacity:' + Math.max(0.25, c.a) : '') + '" title="' + (idx === '*' ? 'Text color (*)' : 'Palette color ' + idx) + '"></span>';
}
function colorPalette(pal) {
  if (!isEdit()) return ''; const FL = masterLayer(); if (!FL) return '';
  const pals = getPalettes(app.font.project); const si = subIdx(); const list = FL.assoc || [];
  if (!list.length) return pal('colors', 'Color Layers', '<div class="prow clAddRow"><button class="pbtn" data-cl="add" title="New color layer, copies the outlines of the master">+ Color</button><button class="pbtn" data-cl="addFull" title="Full color layer: every shape has its own fill color (like Glyphs “Color”)">+ Full</button><button class="pbtn" data-cl="addSvg" title="SVG layer: an SVG picture for the SVG table">+ SVG</button><button class="pbtn" data-cl="addSbix" title="iColor layer: a bitmap picture for one pixel size (sbix table)">+ iColor</button><button class="pbtn" data-cl="pal" title="Edit the color palettes">Palettes…</button></div>'); /* ohne Farbebenen nur eine Knopfzeile (P-A08: Fuß bleibt niedrig) */
  const opts = (cur) => '<option value="*"' + (cur === '*' ? ' selected' : '') + '>* text color</option>' + (pals[0] || []).map((c, k) => '<option value="' + k + '"' + (cur === k ? ' selected' : '') + '>' + k + ' · ' + c.hex + '</option>').join('');
  const rows = list.map((e, i) => {
    const k = kindOf(e); const col = k === 'color'; const idx = col ? colorIndexOf(e) : null;
    return '<div class="layerRow clRow' + (si === i ? ' on' : '') + (e.editable ? '' : ' off') + '" data-cl="sel" data-i="' + i + '" title="' + (e.editable ? 'Click to edit this layer' : 'Kept as it is when saving (not editable in Ductus yet)') + '">' +
      (col ? swatch(idx, pals) : '<span class="clSw none"></span>') + '<span class="clN">' + esc(col ? 'Color ' + idx : k) + (e.name && !/^Color /.test(e.name) ? ' <em>' + esc(e.name) + '</em>' : '') + '</span>' +
      (col ? '<select data-cl="idx" data-i="' + i + '" title="Palette color">' + opts(idx) + '</select>' : '') +
      '<button data-cl="dn" data-i="' + i + '" title="Move up in the stack (drawn later)">↑</button><button data-cl="up" data-i="' + i + '" title="Move down in the stack (drawn earlier)">↓</button><button data-cl="del" data-i="' + i + '" title="Delete layer">×</button></div>';
  }).join('');
  const body = '<div class="layerRow clRow' + (si == null ? ' on' : '') + '" data-cl="master"><span class="clSw master"></span><span class="clN">' + esc(app.master) + ' <em>master</em></span></div>' + rows +
    extraTools(si != null ? list[si] : null) +
    '<div class="prow"><button class="pbtn" data-cl="add" title="New color layer, copies the outlines of the master">+ Color Layer</button><button class="pbtn" data-cl="pal" title="Edit the color palettes">Palettes…</button></div>' +
    '<div class="prow"><button class="pbtn" data-cl="addFull" title="Full color layer: every shape has its own fill color (like Glyphs “Color”)">+ Full</button><button class="pbtn" data-cl="addSvg" title="SVG layer: an SVG picture for the SVG table">+ SVG</button><button class="pbtn" data-cl="addSbix" title="iColor layer: a bitmap picture for one pixel size (sbix table)">+ iColor</button></div>' +
    (!pals.length ? '<div class="muted" style="font-size:11px;margin-top:4px">No palette yet. Palettes… adds one.</div>' : '');
  return pal('colors', 'Color Layers', body);
}
// Werkzeuge der aktiven Zusatz-Ebene: Füllfarbe (volle Farbe) bzw. Bild (SVG/iColor)
function extraTools(S) {
  const k = S && S.editable ? extraKind(S) : null; if (!k) return '';
  if (k === 'full') return '<div class="muted" style="font-size:11px;margin:4px 0">Stroke, fill, gradient and shadows of the selected paths: Attributes at the bottom of the palette.</div>';
  const im = S.image; return '<div class="prow clFill"><span>' + (im ? esc(im.path || 'picture') : 'No picture yet') + '</span><button class="pbtn" data-cl="img" title="Place a picture in this layer (' + (k === 'svg' ? 'SVG' : 'PNG') + ')">Picture…</button></div>';
}
function selPaths(S) { const out = new Set(); for (const key of app.sel) { const x = key.split(':'); if (x[0] === 'n' && S.paths[+x[1]]) out.add(+x[1]); } return [...out]; }
function editMaster(label, fn) { // Änderung an der Master-Ebene (inkl. Zusatz-Ebenen) mit Rückgängig
  const keep = app.subLayer; app.subLayer = null; try { editLayer(label, fn); } finally { app.subLayer = keep; }
}
function onEvent(e) {
  const el = e.target.closest('[data-cl]'); if (!el || !el.closest('[data-pal="colors"]')) return; const k = el.dataset.cl, i = +el.dataset.i;
  if (e.type === 'change') { if (k === 'idx') { const v = el.value === '*' ? '*' : +el.value; editMaster('Color Layer Color', (L) => { const S = L.assoc && L.assoc[i]; if (!S) return; S.attr = { ...(S.attr || {}), colorPalette: v }; S.name = 'Color ' + v; }); } return; }
  if (e.type !== 'click' || el.tagName === 'SELECT' || e.target.tagName === 'SELECT') return;
  const n = activeGlyphName(); const FL = masterLayer(); if (!FL) return;
  if (k === 'master') { app.subLayer = null; app.sel.clear(); changed('layer'); return; }
  if (k === 'sel') { const S = FL.assoc && FL.assoc[i]; if (!S || !S.editable) return toast('This layer is kept as it is when saving. Ductus cannot edit it yet.', 'info'); app.subLayer = { name: n, master: app.master, i }; app.sel.clear(); changed('layer'); return; }
  if (k === 'del') { e.stopPropagation(); editMaster('Delete Layer', (L) => { L.assoc.splice(i, 1); if (!L.assoc.length) delete L.assoc; }); app.subLayer = null; changed('layer'); return; }
  if (k === 'up') { e.stopPropagation(); if (i <= 0) return; editMaster('Layer Order', (L) => { const a = L.assoc; [a[i - 1], a[i]] = [a[i], a[i - 1]]; }); if (subIdx() === i) app.subLayer.i = i - 1; changed('layer'); return; }
  if (k === 'dn') { e.stopPropagation(); if (!FL.assoc || i >= FL.assoc.length - 1) return; editMaster('Layer Order', (L) => { const a = L.assoc; [a[i + 1], a[i]] = [a[i], a[i + 1]]; }); if (subIdx() === i) app.subLayer.i = i + 1; changed('layer'); return; }
  if (k === 'add') { const pals = getPalettes(app.font.project); const used = new Set(colorLayers(FL).map(colorIndexOf)); let idx = 0; const n0 = (pals[0] || []).length; while (idx < n0 && used.has(idx)) idx++; if (!n0) idx = 0;
    let at = 0; editMaster('Add Color Layer', (L) => { L.assoc = L.assoc || []; L.assoc.push(newColorLayer(L, idx, true)); at = L.assoc.length - 1; }); app.subLayer = { name: n, master: app.master, i: at }; app.sel.clear(); changed('layer');
    if (!n0) toast('Color layer added. Add a palette with Palettes… to give it a color.', 'info', 3500); return; }
  if (k === 'pal') { paletteDialog(); }
  if (k === 'addFull' || k === 'addSvg' || k === 'addSbix') { const kind = k === 'addFull' ? 'full' : k === 'addSvg' ? 'svg' : 'sbix'; let size = 128;
    if (kind === 'sbix') { const used = (FL.assoc || []).map((x) => +((x.attr || {}).sbixSize)).filter(Boolean); size = [160, 128, 64, 32].find((v) => !used.includes(v)) || 256; }
    let at = 0; editMaster(kind === 'full' ? 'Add Full Color Layer' : kind === 'svg' ? 'Add SVG Layer' : 'Add iColor Layer', (L) => { L.assoc = L.assoc || []; L.assoc.push(newExtraLayer(L, kind, size)); at = L.assoc.length - 1; });
    app.subLayer = { name: n, master: app.master, i: at }; app.sel.clear(); changed('layer'); return; }
  if (k === 'img') { pickImage().then(async (f) => { if (!f) return; await addImageFile(f); editLayer('Picture Opacity', (L) => { if (L.image) L.image.alpha = 1; }); }); }
}

// ---- Fenster „Color Palettes“ (wie Custom Parameter „Color Palettes“ in Glyphs) ----
async function paletteDialog() {
  let pals = getPalettes(app.font.project).map((P) => P.map((c) => ({ ...c }))); if (!pals.length) pals = [[{ hex: '#e5484d', a: 1 }, { hex: '#2f6fdf', a: 1 }]];
  const render = () => {
    const n = Math.max(...pals.map((P) => P.length), 0);
    $('#cpBox').innerHTML = pals.map((P, pi) => '<div class="cpRow"><span class="cpN">Palette ' + pi + '</span>' + Array.from({ length: n }, (_, k) => { const c = P[k] || P[0] || { hex: '#000000', a: 1 };
      return '<label class="cpCell" title="Color ' + k + '"><input type="color" data-cp="c" data-p="' + pi + '" data-k="' + k + '" value="' + c.hex + '"><input type="number" min="0" max="100" data-cp="a" data-p="' + pi + '" data-k="' + k + '" value="' + Math.round(c.a * 100) + '" title="Opacity %"><span>' + k + '</span></label>'; }).join('') +
      (pi ? '<button class="btn" data-cp="delp" data-p="' + pi + '" title="Remove palette">×</button>' : '') + '</div>').join('') +
      (n > 1 ? '<div class="cpRow cpDelRow"><span class="cpN"></span>' + Array.from({ length: n }, (_, k) => '<span class="cpCell cpDel"><button class="btn" data-cp="delc" data-k="' + k + '" title="Remove color ' + k + ' from all palettes (color layers after it move up one number)">×</button></span>').join('') + '</div>' : '');
  };
  let map = Array.from({ length: Math.max(...pals.map((P) => P.length), 0) }, (_, k) => k); // aktuelle Spalte → ursprüngliche Farbnummer
  const body = '<p class="ocHint" style="margin-top:0">Every palette has the same number of colors. Color layers use the color number; other palettes are alternatives (for example dark mode).</p><div id="cpBox" class="cpBox"></div>' +
    '<div style="display:flex;gap:8px;margin-top:10px"><button class="btn" id="cpAddC">+ Color</button><button class="btn" id="cpDelC">− Last Color</button><button class="btn" id="cpAddP">+ Palette</button></div>' +
    '<label class="ocChk" style="margin-top:12px"><input type="checkbox" id="cpSvg"' + (app.font.project.svgTable ? ' checked' : '') + '> Also export an SVG table (same color layers, for apps without COLR)</label>' +
    '<label class="ocChk" style="margin-top:6px;display:flex;gap:6px;align-items:center">sbix bitmap sizes (px) <input id="cpSbix" style="width:140px" value="' + sbixSizes(app.font.project).join(' ') + '" placeholder="e.g. 32 64 160"></label><p class="ocHint" style="margin:2px 0 0">Glyph images (Glyph › Add Image…) go into an Apple sbix table at these sizes. Empty = no sbix.</p>';
  setTimeout(() => {
    render();
    $('#cpBox').oninput = (e) => { const t = e.target; const pi = +t.dataset.p, k = +t.dataset.k; const P = pals[pi]; while (P.length <= k) P.push({ ...(P[P.length - 1] || { hex: '#000000', a: 1 }) }); if (t.dataset.cp === 'c') P[k].hex = t.value; if (t.dataset.cp === 'a') P[k].a = Math.max(0, Math.min(100, +t.value || 0)) / 100; };
    $('#cpBox').onclick = (e) => { const b = e.target.closest('[data-cp="delp"]'); if (b) { pals.splice(+b.dataset.p, 1); render(); } const c = e.target.closest('[data-cp="delc"]'); if (c) { const k = +c.dataset.k; for (const P of pals) if (P.length > 1) P.splice(k, 1); map.splice(k, 1); render(); } };
    $('#cpAddC').onclick = () => { for (const P of pals) P.push({ hex: '#888888', a: 1 }); map.push(null); render(); };
    $('#cpDelC').onclick = () => { for (const P of pals) if (P.length > 1) P.pop(); map.pop(); render(); };
    $('#cpAddP').onclick = () => { pals.push(clone(pals[0])); render(); };
  }, 20);
  const r = await dialog('Color Palettes', body, [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]); if (r !== 'ok') return; const svgT = !!($('#cpSvg') && $('#cpSvg').checked); const sbx = ($('#cpSbix') ? $('#cpSbix').value : '').split(/[\s,;]+/).map(Number).filter((x) => x >= 8 && x <= 512);
  const n = Math.max(...pals.map((P) => P.length)); pals = pals.map((P) => Array.from({ length: n }, (_, k) => P[k] || P[P.length - 1]));
  // gelöschte Farben: Farbebenen zeigen auf die neue Nummer derselben Farbe (bzw. der nächsten verbliebenen)
  const remap = (i) => { const k = map.indexOf(i); if (k >= 0) return k; const after = map.findIndex((x) => x != null && x > i); return Math.max(0, after >= 0 ? after : n - 1); };
  const moved = map.some((x, k) => x !== k) || map.length !== Math.max(...getPalettes(app.font.project).map((P) => P.length), 0);
  editFont('Color Palettes', (f) => { if (moved) for (const g of f.glyphs) for (const L of Object.values(g.layers)) for (const e of (L && L.assoc) || []) { const v = (e.attr || {}).colorPalette; if (v == null || v === '*' || isNaN(+v)) continue; const nv = remap(+v); if (nv !== +v) { e.attr = { ...e.attr, colorPalette: nv }; if (/^Color \d+$/.test(e.name || '')) e.name = 'Color ' + nv; } }
    setPalettes(f.project, pals); if (svgT) f.project.svgTable = true; else delete f.project.svgTable; setSbixSizes(f.project, sbx); }); toast(pals.length + ' palette(s) with ' + n + ' color(s) saved. Export makes a COLR/CPAL color font.', 'ok', 3000);
}

let init = false;
/* ---- Farbebenen in der Layers-Palette (Handbuch: eingerückt unter dem Master, Kontextmenü Color Palette / Color / iColor / svg) ---- */
const KINDS = [['cpal', 'Color Palette'], ['full', 'Color'], ['sbix', 'iColor'], ['svg', 'svg']];
/* Auge wie bei den anderen Ebenen (Bedien-Abgleich P-D32): .glyphs „visible“ bleibt in raw */
const EYE_SVG = '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z" fill="none" stroke="currentColor" stroke-width="1.2"/><circle cx="8" cy="8" r="2" fill="currentColor"/></svg>';
const cEye = (e) => { const on = !!(e.raw && +e.raw.visible); return '<span class="lyEye' + (on ? ' on' : '') + '" data-cyeye="1" title="' + (on ? 'Hide this layer behind the others' : 'Show this layer as a faint blue line while another layer is active') + '">' + EYE_SVG + '</span>'; };
function layerRows(g, m) {
  const FL = g.layers[m]; const list = (FL && FL.assoc) || []; if (!list.length) return ''; const pals = getPalettes(app.font.project); const s = app.subLayer;
  return list.map((e, i) => { const on = s && s.name === g.name && s.master === m && s.i === i && app.master === m; const idx = colorIndexOf(e);
    return '<div class="layerRow lySub lyColor' + (on ? ' on' : '') + (e.editable ? '' : ' ro') + '" data-cmaster="' + esc(m) + '" data-ci="' + i + '" title="' + esc(kindOf(e)) + ' layer of master ' + esc(m) + '"><span class="lyIcon">◐</span>' + cEye(e) + '<span class="lyN">' + esc(e.name || kindOf(e)) + '</span><span class="k">' + (isColorLayer(e) ? swatch(idx, pals) : '') + '</span></div>'; }).join('');
}
/* Ebene in eine Farbebene der Art kind wandeln: aus einer Zusatz-Ebene (g.layers[key]) oder einer vorhandenen Farbebene (assoc) */
function toColorKind(kind, from) {
  const name = activeGlyphName(); if (!name) return; let pick = null;
  editFont(kind === 'cpal' ? 'Color Palette Layer' : kind === 'full' ? 'Color Layer' : kind === 'sbix' ? 'iColor Layer' : 'SVG Layer', (f) => {
    const g = f.glyph(name); if (!g) return; let src, m;
    if (from.key) { const X = g.layers[from.key]; if (!X) return; m = (X.meta && X.meta.master) || app.master; src = X; delete g.layers[from.key]; }
    else { m = from.master; src = ((g.layers[m] || {}).assoc || [])[from.i]; if (!src) return; }
    const FL = g.layers[m]; if (!FL) return; const base = { ...FL, paths: src.paths || [], components: src.components || [], width: src.width ?? FL.width };
    const used = (FL.assoc || []).map((x) => +((x.attr || {}).sbixSize)).filter(Boolean);
    const N = kind === 'cpal' ? newColorLayer(base, 0, true) : newExtraLayer(base, kind, kind === 'sbix' ? [128, 64, 32, 160].find((v) => !used.includes(v)) || 256 : 0);
    if (kind === 'svg' || kind === 'sbix') { N.paths = clone(src.paths || []); N.components = clone(src.components || []); }
    FL.assoc = FL.assoc || []; if (from.key) { FL.assoc.push(N); pick = { name, master: m, i: FL.assoc.length - 1 }; } else { FL.assoc[from.i] = N; pick = { name, master: m, i: from.i }; }
  });
  if (pick) { app.master = pick.master; app.subLayer = pick; app.sel.clear(); changed('master'); changed('layer'); }
}
function layerMenuExtra(key, isMaster) { return isMaster ? [] : ['-', ...KINDS.map(([k, l]) => ({ label: l, run: () => toColorKind(k, { key }) }))]; }
function onLayerRow(e) {
  const r = e.target.closest('[data-ci]'); const lr = e.target.closest('[data-lkey]');
  if (!r) { if (lr && e.type === 'click' && app.subLayer) { app.subLayer = null; changed('layer'); } return; }
  e.preventDefault(); e.stopPropagation(); const m = r.dataset.cmaster, i = +r.dataset.ci; const n = activeGlyphName(); const FL = n && app.font.layer(n, m); const S = FL && (FL.assoc || [])[i]; if (!S) return;
  if (e.type === 'click' && e.target.closest('[data-cyeye]')) { editFont(S.raw && +S.raw.visible ? 'Hide Layer' : 'Show Layer', (f) => { const X = ((f.layer(n, m) || {}).assoc || [])[i]; if (!X) return; X.raw = X.raw || {}; if (+X.raw.visible) delete X.raw.visible; else X.raw.visible = 1; }); changed('layer'); return; }
  if (e.type === 'contextmenu') { const items = [...KINDS.map(([k, l]) => ({ label: l, checked: (k === 'cpal' && isColorLayer(S)) || (k === 'full' && +((S.attr || {}).color) === 1) || (k === 'svg' && /^SVG/.test(kindOf(S))) || (k === 'sbix' && /^iColor/.test(kindOf(S))), run: () => toColorKind(k, { master: m, i }) })), '-',
      { label: 'Delete Layer', run: () => { editFont('Delete Layer', (f) => { const L = f.layer(n, m); if (L && L.assoc) { L.assoc.splice(i, 1); if (!L.assoc.length) delete L.assoc; } }); app.subLayer = null; changed('layer'); } }];
    window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'layers', items, x: e.clientX, y: e.clientY, noColor: true } })); return; }
  /* Handbuch: Farbfeld rechts vom Ebenennamen → Farbe aus der Palette wählen (oder * = Textfarbe) */
  if (e.type === 'click' && e.target.closest('.clSw') && isColorLayer(S)) { const pals = getPalettes(app.font.project); const cur = colorIndexOf(S); const r = e.target.getBoundingClientRect();
    const items = (pals[0] || []).map((c, k) => ({ label: k + '  ' + c.hex, checked: cur === k, run: () => setIdx(k) })).concat(['-', { label: '* (text color)', checked: cur === '*', run: () => setIdx('*') }]);
    function setIdx(v) { editFont('Color Layer Color', (f) => { const L = f.layer(n, m); const X = L && (L.assoc || [])[i]; if (!X) return; X.attr = { ...(X.attr || {}), colorPalette: v }; X.name = 'Color ' + v; }); changed('layer'); }
    window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'layers', items, x: r.left, y: r.bottom + 2, noColor: true } })); return; }
  if (!S.editable) return toast('This layer is kept as it is when saving. Ductus cannot edit it yet.', 'info');
  if (app.master !== m) { app.master = m; changed('master'); } app.subLayer = { name: n, master: m, i }; app.sel.clear(); changed('layer');
}
export function registerColor() {
  hooks.layerRows = layerRows; hooks.layerMenuExtra = layerMenuExtra;
  { const sb = document.getElementById('sidebar'); if (sb && !sb.__clRows) { sb.__clRows = true; sb.addEventListener('click', onLayerRow, true); sb.addEventListener('contextmenu', onLayerRow, true); } }
  hooks.palettes.push(colorPalette);
  cmd('colorPalettes', 'Window', 'Color Palettes…', '', paletteDialog, { syn: 'colr cpal color font palette colour' });
  if (!init) { init = true; const sb = document.getElementById('sidebar'); if (sb) { sb.addEventListener('click', onEvent); sb.addEventListener('change', onEvent); } initGradientUI(); }
}
