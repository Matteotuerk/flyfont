// Flyfont – Bedienung der Farbschriften: Palette „Color Layers“ (Seitenleiste) und Fenster „Color Palettes“
// Farbebenen gehören zu einem Master (wie in Glyphs „Color Palette“-Ebenen). Reihenfolge = Stapel von unten nach oben.
import { sbixSizes, setSbixSizes } from './sbix.js';
import { app, curTab, activeGlyphName, editLayer, editFont, cmd, toast, changed, hooks } from './app.js';
import { clone } from './model.js';
import { dialog } from './main.js';
import { getPalettes, setPalettes, colorIndexOf, isColorLayer, newColorLayer, colorLayers } from './colorfont.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isEdit = () => curTab().type === 'edit';
const masterLayer = () => { const n = activeGlyphName(); return n && app.font.glyph(n) ? app.font.layer(n, app.master) : null; };
const subIdx = () => { const s = app.subLayer, n = activeGlyphName(); return s && s.name === n && s.master === app.master ? s.i : null; };
const kindOf = (e) => { const at = e.attr || {}; if (isColorLayer(e)) return 'color'; if (+at.svg === 1 || /^svg/i.test(e.name)) return 'SVG'; if (at.sbixSize || /^iColor/i.test(e.name)) return 'sbix'; if (+at.color === 1) return 'Full color'; return 'Backup'; };

function swatch(idx, pals) {
  const c = idx === '*' ? null : (pals[0] || [])[idx];
  return '<span class="clSw' + (idx === '*' ? ' fg' : '') + '" style="' + (c ? 'background:' + c.hex + ';opacity:' + Math.max(0.25, c.a) : '') + '" title="' + (idx === '*' ? 'Text color (*)' : 'Palette color ' + idx) + '"></span>';
}
function colorPalette(pal) {
  if (!isEdit()) return ''; const FL = masterLayer(); if (!FL) return '';
  const pals = getPalettes(app.font.project); const si = subIdx(); const list = FL.assoc || [];
  const opts = (cur) => '<option value="*"' + (cur === '*' ? ' selected' : '') + '>* text color</option>' + (pals[0] || []).map((c, k) => '<option value="' + k + '"' + (cur === k ? ' selected' : '') + '>' + k + ' · ' + c.hex + '</option>').join('');
  const rows = list.map((e, i) => {
    const k = kindOf(e); const col = k === 'color'; const idx = col ? colorIndexOf(e) : null;
    return '<div class="layerRow clRow' + (si === i ? ' on' : '') + (e.editable ? '' : ' off') + '" data-cl="sel" data-i="' + i + '" title="' + (e.editable ? 'Click to edit this layer' : 'Kept as it is when saving (not editable in Flyfont yet)') + '">' +
      (col ? swatch(idx, pals) : '<span class="clSw none"></span>') + '<span class="clN">' + esc(col ? 'Color ' + idx : k) + (e.name && !/^Color /.test(e.name) ? ' <em>' + esc(e.name) + '</em>' : '') + '</span>' +
      (col ? '<select data-cl="idx" data-i="' + i + '" title="Palette color">' + opts(idx) + '</select>' : '') +
      '<button data-cl="up" data-i="' + i + '" title="Move down in the stack">↓</button><button data-cl="del" data-i="' + i + '" title="Delete layer">×</button></div>';
  }).join('');
  const body = '<div class="layerRow clRow' + (si == null ? ' on' : '') + '" data-cl="master"><span class="clSw master"></span><span class="clN">' + esc(app.master) + ' <em>master</em></span></div>' + rows +
    '<div class="prow"><button class="pbtn" data-cl="add" title="New color layer, copies the outlines of the master">+ Color Layer</button><button class="pbtn" data-cl="pal" title="Edit the color palettes">Palettes…</button></div>' +
    (!pals.length ? '<div class="muted" style="font-size:11px;margin-top:4px">No palette yet. Palettes… adds one.</div>' : '');
  return pal('colors', 'Color Layers', body);
}
function editMaster(label, fn) { // Änderung an der Master-Ebene (inkl. Zusatz-Ebenen) mit Rückgängig
  const keep = app.subLayer; app.subLayer = null; try { editLayer(label, fn); } finally { app.subLayer = keep; }
}
function onEvent(e) {
  const el = e.target.closest('[data-cl]'); if (!el || !el.closest('[data-pal="colors"]')) return; const k = el.dataset.cl, i = +el.dataset.i;
  if (e.type === 'change') { if (k === 'idx') { const v = el.value === '*' ? '*' : +el.value; editMaster('Color Layer Color', (L) => { const S = L.assoc && L.assoc[i]; if (!S) return; S.attr = { ...(S.attr || {}), colorPalette: v }; S.name = 'Color ' + v; }); } return; }
  if (e.type !== 'click' || el.tagName === 'SELECT' || e.target.tagName === 'SELECT') return;
  const n = activeGlyphName(); const FL = masterLayer(); if (!FL) return;
  if (k === 'master') { app.subLayer = null; app.sel.clear(); changed('layer'); return; }
  if (k === 'sel') { const S = FL.assoc && FL.assoc[i]; if (!S || !S.editable) return toast('This layer is kept as it is when saving. Flyfont cannot edit it yet.', 'info'); app.subLayer = { name: n, master: app.master, i }; app.sel.clear(); changed('layer'); return; }
  if (k === 'del') { e.stopPropagation(); editMaster('Delete Layer', (L) => { L.assoc.splice(i, 1); if (!L.assoc.length) delete L.assoc; }); app.subLayer = null; changed('layer'); return; }
  if (k === 'up') { e.stopPropagation(); if (i <= 0) return; editMaster('Layer Order', (L) => { const a = L.assoc; [a[i - 1], a[i]] = [a[i], a[i - 1]]; }); if (subIdx() === i) app.subLayer.i = i - 1; changed('layer'); return; }
  if (k === 'add') { const pals = getPalettes(app.font.project); const used = new Set(colorLayers(FL).map(colorIndexOf)); let idx = 0; const n0 = (pals[0] || []).length; while (idx < n0 && used.has(idx)) idx++; if (!n0) idx = 0;
    let at = 0; editMaster('Add Color Layer', (L) => { L.assoc = L.assoc || []; L.assoc.push(newColorLayer(L, idx, true)); at = L.assoc.length - 1; }); app.subLayer = { name: n, master: app.master, i: at }; app.sel.clear(); changed('layer');
    if (!n0) toast('Color layer added. Add a palette with Palettes… to give it a color.', 'info', 3500); return; }
  if (k === 'pal') { paletteDialog(); }
}

// ---- Fenster „Color Palettes“ (wie Custom Parameter „Color Palettes“ in Glyphs) ----
async function paletteDialog() {
  let pals = getPalettes(app.font.project).map((P) => P.map((c) => ({ ...c }))); if (!pals.length) pals = [[{ hex: '#e5484d', a: 1 }, { hex: '#2f6fdf', a: 1 }]];
  const render = () => {
    const n = Math.max(...pals.map((P) => P.length), 0);
    $('#cpBox').innerHTML = pals.map((P, pi) => '<div class="cpRow"><span class="cpN">Palette ' + pi + '</span>' + Array.from({ length: n }, (_, k) => { const c = P[k] || P[0] || { hex: '#000000', a: 1 };
      return '<label class="cpCell" title="Color ' + k + '"><input type="color" data-cp="c" data-p="' + pi + '" data-k="' + k + '" value="' + c.hex + '"><input type="number" min="0" max="100" data-cp="a" data-p="' + pi + '" data-k="' + k + '" value="' + Math.round(c.a * 100) + '" title="Opacity %"><span>' + k + '</span></label>'; }).join('') +
      (pi ? '<button class="btn" data-cp="delp" data-p="' + pi + '" title="Remove palette">×</button>' : '') + '</div>').join('');
  };
  const body = '<p class="ocHint" style="margin-top:0">Every palette has the same number of colors. Color layers use the color number; other palettes are alternatives (for example dark mode).</p><div id="cpBox" class="cpBox"></div>' +
    '<div style="display:flex;gap:8px;margin-top:10px"><button class="btn" id="cpAddC">+ Color</button><button class="btn" id="cpDelC">− Last Color</button><button class="btn" id="cpAddP">+ Palette</button></div>' +
    '<label class="ocChk" style="margin-top:12px"><input type="checkbox" id="cpSvg"' + (app.font.project.svgTable ? ' checked' : '') + '> Also export an SVG table (same color layers, for apps without COLR)</label>' +
    '<label class="ocChk" style="margin-top:6px;display:flex;gap:6px;align-items:center">sbix bitmap sizes (px) <input id="cpSbix" style="width:140px" value="' + sbixSizes(app.font.project).join(' ') + '" placeholder="e.g. 32 64 160"></label><p class="ocHint" style="margin:2px 0 0">Glyph images (Glyph › Add Image…) go into an Apple sbix table at these sizes. Empty = no sbix.</p>';
  setTimeout(() => {
    render();
    $('#cpBox').oninput = (e) => { const t = e.target; const pi = +t.dataset.p, k = +t.dataset.k; const P = pals[pi]; while (P.length <= k) P.push({ ...(P[P.length - 1] || { hex: '#000000', a: 1 }) }); if (t.dataset.cp === 'c') P[k].hex = t.value; if (t.dataset.cp === 'a') P[k].a = Math.max(0, Math.min(100, +t.value || 0)) / 100; };
    $('#cpBox').onclick = (e) => { const b = e.target.closest('[data-cp="delp"]'); if (b) { pals.splice(+b.dataset.p, 1); render(); } };
    $('#cpAddC').onclick = () => { for (const P of pals) P.push({ hex: '#888888', a: 1 }); render(); };
    $('#cpDelC').onclick = () => { for (const P of pals) if (P.length > 1) P.pop(); render(); };
    $('#cpAddP').onclick = () => { pals.push(clone(pals[0])); render(); };
  }, 20);
  const r = await dialog('Color Palettes', body, [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }]); if (r !== 'ok') return; const svgT = !!($('#cpSvg') && $('#cpSvg').checked); const sbx = ($('#cpSbix') ? $('#cpSbix').value : '').split(/[\s,;]+/).map(Number).filter((x) => x >= 8 && x <= 512);
  const n = Math.max(...pals.map((P) => P.length)); pals = pals.map((P) => Array.from({ length: n }, (_, k) => P[k] || P[P.length - 1]));
  editFont('Color Palettes', (f) => { setPalettes(f.project, pals); if (svgT) f.project.svgTable = true; else delete f.project.svgTable; setSbixSizes(f.project, sbx); }); toast(pals.length + ' palette(s) with ' + n + ' color(s) saved. Export makes a COLR/CPAL color font.', 'ok', 3000);
}

let init = false;
export function registerColor() {
  hooks.palettes.push(colorPalette);
  cmd('colorPalettes', 'Window', 'Color Palettes…', '', paletteDialog, { syn: 'colr cpal color font palette colour' });
  if (!init) { init = true; const sb = document.getElementById('sidebar'); if (sb) { sb.addEventListener('click', onEvent); sb.addEventListener('change', onEvent); } }
}
