// Ductus – Seitenleiste „Shapes“ (Handbuch A160, eigene Umsetzung): Liste der Formen der aktiven Ebene
// (Pfade, dann Komponenten), Klick wählt aus (Umschalt = hinzufügen), Ziehen ändert die Reihenfolge (rückgängig machbar).
import { app, activeLayer, editLayer, changed, hooks } from './app.js';
import { signedArea } from './geom.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isEdit = () => { const t = app.tabs[app.tab]; return t && t.type === 'edit'; };
const pathSel = (L, ci) => L.paths[ci].pts.length && L.paths[ci].pts.every((_, i) => app.sel.has('n:' + ci + ':' + i));

function shapesPalette(pal) {
  if (!isEdit()) return ''; const L = activeLayer(); if (!L || (L.paths.length + L.components.length) < 1) return '';
  const row = (kind, i, label, sub, on) => '<div class="shRow' + (on ? ' on' : '') + '" draggable="true" data-shk="' + kind + '" data-shi="' + i + '"><span class="shGrip" aria-hidden="true">⋮⋮</span><span class="shName">' + label + '</span><em>' + sub + '</em></div>';
  const paths = L.paths.map((P, i) => { let dir = ''; try { dir = P.closed ? (signedArea(P) > 0 ? 'counter-clockwise' : 'clockwise') : 'open'; } catch (e) { dir = P.closed ? '' : 'open'; } return row('p', i, 'Path ' + (i + 1), P.pts.length + ' nodes' + (dir ? ' · ' + dir : ''), pathSel(L, i)); }).join('');
  const comps = L.components.map((c, i) => row('k', i, '↳ ' + esc(c.ref), 'component', app.sel.has('k:' + i))).join('');
  return pal('shapes', 'Shapes', '<div class="shList">' + paths + comps + '</div><div class="hint">Drag to change the order (paths among paths, components among components).</div>');
}

let dragFrom = null;
function select(kind, i, add) {
  const L = activeLayer(); if (!L) return; if (!add) app.sel.clear();
  if (kind === 'k') app.sel.add('k:' + i); else L.paths[i].pts.forEach((_, j) => app.sel.add('n:' + i + ':' + j));
  changed('sel');
}
export function moveShape(kind, from, to) {
  if (from === to) return false; let ok = false;
  editLayer('Reorder Shapes', (L) => { const arr = kind === 'k' ? L.components : L.paths; if (!arr[from] || to < 0 || to >= arr.length) return; const [x] = arr.splice(from, 1); arr.splice(to, 0, x); ok = true; });
  if (ok) { app.sel.clear(); select(kind, to, false); } return ok;
}

/* Glyphs: mehrere gewählte Formen wandern beim Ziehen gemeinsam (Reihenfolge untereinander bleibt) */
export function moveShapes(kind, idx, to) {
  idx = [...new Set(idx)].sort((a, b) => a - b); if (idx.length < 2) return moveShape(kind, idx[0], to); let ok = false, at = 0;
  editLayer('Reorder Shapes', (L) => { const arr = kind === 'k' ? L.components : L.paths; if (idx.some((i) => !arr[i]) || to < 0 || to >= arr.length) return; const moving = idx.map((i) => arr[i]); const target = arr[to];
    const rest = arr.filter((_, i) => !idx.includes(i)); let pos = target && !idx.includes(to) ? rest.indexOf(target) + (to > idx[0] ? 1 : 0) : Math.min(to, rest.length); rest.splice(pos, 0, ...moving); arr.splice(0, arr.length, ...rest); at = pos; ok = true; });
  if (ok) { app.sel.clear(); idx.forEach((_, j) => select(kind, at + j, true)); } return ok;
}
export function initShapesPalette() {
  hooks.palettes.push(shapesPalette);
  const sb = document.getElementById('sidebar'); if (!sb) return;
  sb.addEventListener('click', (e) => { const r = e.target.closest('[data-shk]'); if (!r) return; select(r.dataset.shk, +r.dataset.shi, e.shiftKey); });
  sb.addEventListener('dragstart', (e) => { const r = e.target.closest('[data-shk]'); if (!r) return; dragFrom = { k: r.dataset.shk, i: +r.dataset.shi, all: r.classList.contains('on') ? [...sb.querySelectorAll('.shRow.on[data-shk="' + r.dataset.shk + '"]')].map((x) => +x.dataset.shi) : null }; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', 'shape'); } catch (er) { /* */ } });
  sb.addEventListener('dragover', (e) => { const r = e.target.closest('[data-shk]'); if (!r || !dragFrom || r.dataset.shk !== dragFrom.k) return; e.preventDefault(); sb.querySelectorAll('.shRow.drop').forEach((x) => x.classList.remove('drop')); r.classList.add('drop'); });
  sb.addEventListener('drop', (e) => { const r = e.target.closest('[data-shk]'); const d = dragFrom; dragFrom = null; if (!r || !d || r.dataset.shk !== d.k) return; e.preventDefault(); if (d.all && d.all.length > 1) moveShapes(d.k, d.all, +r.dataset.shi); else moveShape(d.k, d.i, +r.dataset.shi); });
  sb.addEventListener('dragend', () => { dragFrom = null; sb.querySelectorAll('.shRow.drop').forEach((x) => x.classList.remove('drop')); });
  window.__ffShapes = { moveShape, moveShapes };
}
