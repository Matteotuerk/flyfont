// Flyfont – Komponenten-Extras wie im Glyphs-3-Info-Feld und in der Seitenleiste:
// Schrägstellung (slant), Bezugspunkt 3×3 mit Position/Größe der Komponente, Kästchen Mask und Reverse.
import { app, activeLayer, editLayer, toast, hooks } from './app.js';
import { compMatrix, transformPath, pathsBounds } from './model.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => String(Math.round(n * 100) / 100);
const isEdit = () => { const t = app.tabs[app.tab]; return t && t.type !== 'font'; };
const selComps = () => { const L = activeLayer(); if (!L) return []; return [...app.sel].filter((k) => k[0] === 'k').map((k) => +k.split(':')[1]).filter((i) => L.components[i]); };
const origin = () => app.settings.ibOrigin ?? 6; // 0 = oben links … 8 = unten rechts
function compBounds(c) {
  const f = app.font; const sub = f.smartPaths(c, f.masterOfKey(c.ref, app.master)) || f.flatPaths(c.ref, app.master);
  return pathsBounds(sub.map((P) => transformPath(P, compMatrix(c))));
}
const refOf = (b, o) => [b.xMin + (b.xMax - b.xMin) * (o % 3) / 2, b.yMax - (b.yMax - b.yMin) * Math.floor(o / 3) / 2];

// Zusatz für das Info-Feld bei genau einer gewählten Komponente: Schrägstellung, dann Bezugspunkt + X/Y/W/H
export function compInfoExtra(c, f) {
  const sl = c.slant ? +c.slant[0] || 0 : 0;
  let h = f('ib_cslant', '⫽', fmt(sl) + '°', { title: 'Slant in degrees (positive leans to the right)' });
  const b = compBounds(c); if (!b) return h;
  const o = origin(); const r = refOf(b, o);
  h += '<div class="ib-refrow"><span class="ib-ref" title="Reference point for X/Y and for W/H of the component">' + [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => '<button data-ibo="' + i + '" class="' + (i === o ? 'on' : '') + '"></button>').join('') + '</span><span>Position and size</span></div>' +
    f('ib_cbx', 'X', fmt(r[0]), { title: 'Position of the reference point (moves the component)' }) + f('ib_cby', 'Y', fmt(r[1]), { title: 'Position of the reference point (moves the component)' }) +
    f('ib_cbw', 'W', fmt(b.xMax - b.xMin), { title: 'Width of the component (scales it around the reference point)' }) + f('ib_cbh', 'H', fmt(b.yMax - b.yMin), { title: 'Height of the component (scales it around the reference point)' });
  return h;
}
// Eingaben aus diesen Feldern; true = erledigt
export function compInfoChange(id, v) {
  if (!/^ib_c(slant|bx|by|bw|bh)$/.test(id)) return false;
  const k = selComps()[0]; if (k == null) return true;
  const num = parseFloat(String(v).replace(',', '.').replace(/[%°]/g, '')); if (isNaN(num)) { toast('Please enter a number.', 'warn'); return true; }
  const key = id.slice(4);
  if (key === 'slant') {
    if (Math.abs(num) >= 89) { toast('Slant must be between −89° and 89°.', 'warn'); return true; }
    editLayer('Slant Component', (L) => { const c = L.components[k]; const y = c.slant ? +c.slant[1] || 0 : 0; if (num || y) c.slant = [num, y]; else delete c.slant; });
    return true;
  }
  editLayer(key === 'bx' || key === 'by' ? 'Move Component' : 'Scale Component', (L) => {
    const c = L.components[k]; const b = compBounds(c); if (!b) return; const o = origin(); const r = refOf(b, o);
    if (key === 'bx') c.x = Math.round(((+c.x || 0) + num - r[0]) * 100) / 100;
    else if (key === 'by') c.y = Math.round(((+c.y || 0) + num - r[1]) * 100) / 100;
    else {
      const cur = key === 'bw' ? b.xMax - b.xMin : b.yMax - b.yMin; if (cur < 0.01 || num === 0) return; const fct = num / cur;
      if (c.sx == null) { c.sx = 1; c.sy = 1; }
      if (key === 'bw') c.sx = Math.round(c.sx * fct * 100000) / 100000; else c.sy = Math.round(c.sy * fct * 100000) / 100000;
      if (c.sx === 1 && c.sy === 1) { delete c.sx; delete c.sy; }
      const b2 = compBounds(c); const r2 = refOf(b2, o); c.x = Math.round(((+c.x || 0) + r[0] - r2[0]) * 100) / 100; c.y = Math.round(((+c.y || 0) + r[1] - r2[1]) * 100) / 100; // Bezugspunkt bleibt stehen
    }
  });
  return true;
}

// Seitenleiste „Component“: Mask und Reverse (wie Glyphs 3)
function compPalette(pal) {
  if (!isEdit()) return ''; const ks = selComps(); if (!ks.length) return ''; const L = activeLayer();
  const all = (k) => ks.every((i) => L.components[i].attr && +L.components[i].attr[k] === 1);
  const chk = (k, label, tip) => '<label class="chk" title="' + esc(tip) + '"><input type="checkbox" data-cattr="' + k + '"' + (all(k) ? ' checked' : '') + '> ' + label + '</label>';
  return pal('component', 'Component', '<div class="prow">' + chk('mask', 'Mask', 'The component cuts its shape out of the other shapes of this glyph') + chk('reverse', 'Reverse', 'Reverse the path direction of the component (e.g. to punch a counter)') + '</div>');
}
function onSidebar(e) {
  const t = e.target; if (e.type !== 'change' || !t.dataset || !t.dataset.cattr) return; const key = t.dataset.cattr; const on = t.checked; const ks = selComps(); if (!ks.length) return;
  editLayer(key === 'mask' ? 'Mask Component' : 'Reverse Component', (L) => { for (const k of ks) { const c = L.components[k]; if (on) c.attr = { ...(c.attr || {}), [key]: 1 }; else if (c.attr) { delete c.attr[key]; if (!Object.keys(c.attr).length) delete c.attr; } } });
  toast(key === 'mask' ? (on ? 'Mask on: the component cuts out of the other shapes.' : 'Mask off.') : (on ? 'Reverse on: path direction of the component is reversed.' : 'Reverse off.'), 'ok');
}
let init = false;
export function initCompAttr() {
  hooks.palettes.push(compPalette);
  if (!init) { init = true; const sb = document.getElementById('sidebar'); if (sb) sb.addEventListener('change', onSidebar); }
}
