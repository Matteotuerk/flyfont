// Ductus – Pixel-Schrift wie in Glyphs: Pixel-Werkzeug (Variante des Pencil, Rechtsklick auf das Werkzeug),
// setzt bzw. löscht Komponenten der Glyphe „pixel“ auf dem Raster (Font Info › Grid Spacing). Ziehen malt weiter.
// Dazu Filter › Pixelate… (eigene Ergänzung): vorhandene Umrisse in Pixel-Komponenten umwandeln.
import { app, curTab, activeGlyphName, activeLayer, snapshotLayer, recordLayer, editFont, editLayer, changed, cmd, toast, saveSettings } from './app.js';
import { pixelHooks } from './tools.js';
import { pixelCells, pixelShape } from '../engine/pixel.js';
import { dialog, setTool, popMenu } from './main.js';

const $ = (s) => document.querySelector(s);
const PIX = 'pixel';
export const gridOf = () => { const g = +app.font.project.gridSpacing || 0; return g > 1 ? g : 0; };
// Glyphe „pixel“ (Quadrat einer Rasterzelle, nicht exportiert) bei Bedarf anlegen
function ensurePixelGlyph(g) {
  if (app.font.glyph(PIX)) return false;
  editFont('Add Pixel Glyph', (f) => { const G = f.addGlyph(PIX); G.export = false; G.unicode = null; for (const m of f.masters) { const L = G.layers[m]; L.width = g; L.paths = pixelShape('square', g, 1).filter((c) => !c.frame).map((c) => ({ closed: true, pts: c.pts.map((q) => ({ a: q.a.slice(), l: q.l.slice(), r: q.r.slice(), smooth: false })) })); } });
  toast('Created the glyph “pixel” (one grid cell, not exported). Change its shape to change every pixel.', 'ok', 4000); return true;
}
const cellOf = (p, g) => [Math.floor(p[0] / g) * g, Math.floor(p[1] / g) * g];
const findPix = (L, c) => L.components.findIndex((k) => k.ref === PIX && Math.abs(k.x - c[0]) < 0.5 && Math.abs(k.y - c[1]) < 0.5);
let D = null;
function down(e, p) {
  const g = gridOf(); if (!g) { toast('Set a Grid Spacing above 1 first (Font Info › Other). The pixel size is one grid cell.', 'warn', 4500); return; }
  /* Handbuch „Pixel Tool“: fehlt die Glyphe „pixel“, fragt Ductus erst, ob sie angelegt werden soll */
  if (!app.font.glyph(PIX)) { dialog('Add Pixel Glyph', '<div>The Pixel tool draws components of a glyph named “pixel”. The font has no such glyph yet.</div><div class="hint">It will be a square of the grid spacing (' + g + ' units) and does not export. Change its shape to change every pixel.</div>', [{ label: 'Cancel' }, { label: 'Add', primary: true, value: 'add' }]).then((r) => { if (r === 'add') ensurePixelGlyph(g); }); return; }
  const name = activeGlyphName(); const L = activeLayer(); if (!L) return;
  const c = cellOf(p, g); const k = findPix(L, c);
  D = { name, master: app.master, before: snapshotLayer(name, app.master), mode: k >= 0 ? 'erase' : 'paint', done: new Set() };
  apply(L, c); changed('layer');
}
function apply(L, c) {
  const key = c.join(','); if (D.done.has(key)) return; D.done.add(key); const k = findPix(L, c);
  if (D.mode === 'paint' && k < 0) L.components.push({ ref: PIX, x: c[0], y: c[1] });
  if (D.mode === 'erase' && k >= 0) { L.components.splice(k, 1); app.sel.clear(); }
}
function move(e, p) { if (!D) return false; const L = activeLayer(); const g = gridOf(); if (!L || !g) return false; apply(L, cellOf(p, g)); changed('layer'); return true; }
function up() { if (!D) return false; recordLayer(D.mode === 'paint' ? 'Pixel' : 'Erase Pixel', D.name, D.master, D.before); D = null; changed('layer'); return true; }

// ---- Filter › Pixelate… ----
async function pixelateDlg() {
  const g = gridOf(); if (!g) return toast('Set a Grid Spacing above 1 first (Font Info › Other).', 'warn', 4000);
  const names = curTab().type === 'font' ? [...app.fontSel] : activeGlyphName() ? [activeGlyphName()] : []; if (!names.length) return toast('Select or open a glyph first.', 'warn');
  const st = Object.assign({ mode: 'center', keep: false }, app.settings.pixelate || {});
  const body = '<div class="ocGrid"><label>Cell</label><div style="font-size:12px">' + g + ' units (Grid Spacing)</div><label>Rule</label><select id="pxM"><option value="center"' + (st.mode === 'center' ? ' selected' : '') + '>Cell center inside</option><option value="coverage"' + (st.mode === 'coverage' ? ' selected' : '') + '>At least half covered</option></select>' +
    '<span></span><label class="ocChk"><input type="checkbox" id="pxK"' + (st.keep ? ' checked' : '') + '> Keep outlines (in the background)</label></div><p class="ocHint">Turns the outlines of ' + names.length + ' glyph(s) into “pixel” components, master “' + app.master + '”.</p>';
  const r = await dialog('Pixelate', body, [{ label: 'Cancel' }, { label: 'Pixelate', primary: true, value: 'ok' }]); if (r !== 'ok') return;
  const o = { mode: $('#pxM').value, keep: $('#pxK').checked }; app.settings.pixelate = o; saveSettings();
  ensurePixelGlyph(g); let n = 0;
  editFont('Pixelate', (f) => { for (const nm of names) { const L = f.layer(nm, app.master); if (!L || nm === PIX) continue; const cells = pixelCells(f.flatPaths(nm, app.master).filter((P) => P.closed !== false), g, { mode: o.mode });
    if (o.keep) L.background = { paths: JSON.parse(JSON.stringify(L.paths)), components: [], anchors: [] };
    L.paths = []; L.components = L.components.filter((c) => c.ref === PIX).concat(cells.filter((c) => !L.components.some((k) => k.ref === PIX && k.x === c[0] && k.y === c[1])).map((c) => ({ ref: PIX, x: c[0], y: c[1] }))); n += cells.length; } });
  toast(n + ' pixel(s) placed.', 'ok', 2000);
}

let init = false;
export function registerPixel() {
  pixelHooks.on = () => app.settings.pencilKind === 'pixel'; pixelHooks.down = down; pixelHooks.move = move; pixelHooks.up = up;
  cmd('fPixelate', 'Filter', 'Pixelate…', '', pixelateDlg, { enabled: () => (curTab().type === 'font' ? app.fontSel.size > 0 : !!activeGlyphName()), syn: 'pixel font bitmap grid raster' });
  cmd('tool_pixel', 'Tool', 'Pixel tool (variant of Pencil)', 'X', () => { app.settings.pencilKind = 'pixel'; saveSettings(); setTool('pencil'); }, { tool: true, enabled: () => curTab().type === 'edit' });
  if (init) return; init = true;
  /* Handbuch: Pixel = X, oder Umschalt+B bei aktivem Bleistift (wechselt Bleistift ↔ Pixel) */
  window.addEventListener('keydown', (e) => { if (!e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || (e.key !== 'B' && e.code !== 'KeyB')) return; if (app.tool !== 'pencil' || curTab().type !== 'edit') return;
    const ae = document.activeElement; if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable)) return;
    e.preventDefault(); e.stopImmediatePropagation(); app.settings.pencilKind = app.settings.pencilKind === 'pixel' ? 'pencil' : 'pixel'; saveSettings(); setTool('pencil'); changed('tool'); }, true);
  const tools = document.getElementById('tools'); if (!tools) return;
  // Rechtsklick (oder Halten) auf das Pencil-Werkzeug: Pencil / Pixel (wie Rectangle / Oval beim Formen-Werkzeug)
  tools.addEventListener('contextmenu', (e) => { const b = e.target.closest('[data-tool="pencil"]'); if (!b) return; e.preventDefault(); e.stopImmediatePropagation();
    const pick = (k) => () => { app.settings.pencilKind = k; saveSettings(); setTool('pencil'); };
    popMenu(b, [{ label: 'Pencil', checked: app.settings.pencilKind !== 'pixel', run: pick('pencil') }, { label: 'Pixel', checked: app.settings.pencilKind === 'pixel', run: pick('pixel') }]); }, true);
}
