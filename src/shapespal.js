// Ductus – Seitenleiste „Shapes“ (Handbuch A160, eigene Umsetzung): Liste der Formen der aktiven Ebene
// (in Glyphs-Reihenfolge, Pfade und Komponenten gemischt), Klick wählt aus (Umschalt = hinzufügen), Ziehen ändert die Reihenfolge (rückgängig machbar).
import { app, activeLayer, editLayer, changed, hooks } from './app.js';
import { signedArea } from './geom.js';
import { mixShapes, orderOf } from './glyphsio.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isEdit = () => { const t = app.tabs[app.tab]; return t && t.type === 'edit'; };
const pathSel = (L, ci) => L.paths[ci].pts.length && L.paths[ci].pts.every((_, i) => app.sel.has('n:' + ci + ':' + i));

/* Formen in Glyphs-Reihenfolge: eine Liste aus Pfaden und Komponenten (L.shOrder, siehe glyphsio mixShapes) */
const keysOf = (L) => mixShapes(L.shOrder, L.paths.map((_, i) => 'p' + i), L.components.map((_, i) => 'k' + i));
function shapesPalette(pal) {
  if (!isEdit()) return ''; const L = activeLayer(); if (!L || (L.paths.length + L.components.length) < 1) return '';
  const row = (kind, i, label, sub, on) => '<div class="shRow' + (on ? ' on' : '') + '" draggable="true" data-shk="' + kind + '" data-shi="' + i + '"><span class="shGrip" aria-hidden="true">⋮⋮</span><span class="shName">' + label + '</span><em>' + sub + '</em></div>';
  const pathRow = (P, i) => { let dir = ''; try { dir = P.closed ? (signedArea(P) > 0 ? 'counter-clockwise' : 'clockwise') : 'open'; } catch (e) { dir = P.closed ? '' : 'open'; } return row('p', i, 'Path ' + (i + 1), P.pts.length + ' nodes' + (dir ? ' · ' + dir : ''), pathSel(L, i)); };
  const html = keysOf(L).map((k) => { const i = +k.slice(1); return k[0] === 'p' ? pathRow(L.paths[i], i) : row('k', i, '↳ ' + esc(L.components[i].ref), 'component', app.sel.has('k:' + i)); }).join('');
  return pal('shapes', 'Shapes', '<div class="shList">' + html + '</div><div class="hint">Drag a shape to change the order. A selection of several shapes moves together.</div>');
}

let dragFrom = null;
function select(kind, i, add) {
  const L = activeLayer(); if (!L) return; if (!add) app.sel.clear();
  if (kind === 'k') app.sel.add('k:' + i); else L.paths[i].pts.forEach((_, j) => app.sel.add('n:' + i + ':' + j));
  changed('sel');
}
/* Reihenfolge ändern: keys = gezogene Formen ('p0', 'k1' …), target = Form, an deren Stelle sie landen (Glyphs hb 878 f.) */
export function moveMixed(keys, target) {
  let ok = false, out = [];
  editLayer('Reorder Shapes', (L) => { const all = keysOf(L); keys = [...new Set(keys)].filter((k) => all.includes(k)); if (!keys.length || !all.includes(target)) return;
    const moving = all.filter((k) => keys.includes(k)); if (moving.length === 1 && moving[0] === target) return;
    const rest = all.filter((k) => !keys.includes(k)); const down = all.indexOf(target) > all.indexOf(moving[0]);
    let pos = keys.includes(target) ? all.slice(0, all.indexOf(target)).filter((k) => !keys.includes(k)).length : rest.indexOf(target) + (down ? 1 : 0);
    rest.splice(pos, 0, ...moving); if (rest.join() === all.join()) return;
    const pMap = {}, paths = [], comps = []; for (const k of rest) { const i = +k.slice(1); if (k[0] === 'p') { pMap[i] = paths.length; paths.push(L.paths[i]); } else comps.push(L.components[i]); }
    const kMap = {}; rest.filter((k) => k[0] === 'k').forEach((k, j) => { kMap[+k.slice(1)] = j; });
    L.paths = paths; L.components = comps; const so = orderOf(rest.map((k) => (k[0] === 'p' ? { nodes: 1 } : {}))); if (so) L.shOrder = so; else delete L.shOrder;
    const re = (r) => (Array.isArray(r) && typeof r[0] === 'number' && pMap[r[0]] != null ? [pMap[r[0]], ...r.slice(1)] : r);
    for (const P of L.parts || []) { if (P.at) P.at = P.at.length === 4 ? [...re(P.at.slice(0, 2)), ...re(P.at.slice(2))] : re(P.at); if (P.to) P.to = re(P.to); }
    for (const h of L.hints || []) for (const f of ['o', 't', 'o2', 't2']) if (h[f]) h[f] = re(h[f]);
    out = moving.map((k) => (k[0] === 'p' ? 'p' + pMap[+k.slice(1)] : 'k' + kMap[+k.slice(1)])); ok = true; });
  if (ok) { app.sel.clear(); for (const k of out) select(k[0], +k.slice(1), true); } return ok;
}
export function moveShape(kind, from, to) { return moveMixed([kind + from], kind + to); }
export function moveShapes(kind, idx, to) { return moveMixed(idx.map((i) => kind + i), kind + to); }
export function initShapesPalette() {
  hooks.palettes.push(shapesPalette);
  const sb = document.getElementById('sidebar'); if (!sb) return;
  sb.addEventListener('click', (e) => { const r = e.target.closest('[data-shk]'); if (!r) return; select(r.dataset.shk, +r.dataset.shi, e.shiftKey); });
  sb.addEventListener('dragstart', (e) => { const r = e.target.closest && e.target.closest('[data-shk]'); if (!r) return; dragFrom = r.classList.contains('on') ? [...sb.querySelectorAll('.shRow.on[data-shk]')].map((x) => x.dataset.shk + x.dataset.shi) : [r.dataset.shk + r.dataset.shi]; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', 'shape'); } catch (er) { /* */ } });
  sb.addEventListener('dragover', (e) => { const r = e.target.closest && e.target.closest('[data-shk]'); if (!r || !dragFrom) return; e.preventDefault(); sb.querySelectorAll('.shRow.drop').forEach((x) => x.classList.remove('drop')); r.classList.add('drop'); });
  sb.addEventListener('drop', (e) => { const r = e.target.closest && e.target.closest('[data-shk]'); const d = dragFrom; dragFrom = null; if (!r || !d) return; e.preventDefault(); moveMixed(d, r.dataset.shk + r.dataset.shi); });
  sb.addEventListener('dragend', () => { dragFrom = null; sb.querySelectorAll('.shRow.drop').forEach((x) => x.classList.remove('drop')); });
  window.__ffShapes = { moveShape, moveShapes, moveMixed };
}
