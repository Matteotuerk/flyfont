// Ductus – Palette auch in der Schriftübersicht (Handbuch: Palette, Transformations „in Font View und Edit View“).
// In der Übersicht wirken Spiegeln, Skalieren, Drehen, Schrägstellen und Union auf alle gewählten Glyphen (aktueller Master;
// mit „All masters“ auf alle Master). Remove Overlap, Round Coordinates, Reverse Contours und Decompose arbeiten dort ebenso.
import { app, editFont, onChange, toast, cmdById, curTab, changed } from './app.js';
import { pathsBounds } from './model.js';
import { transformComponent } from './pathplus.js';
import * as GW from '../engine/fontbuilder.js';
import { evalMetric, keyFor } from './metrics.js';
import { applyMetricValue } from './editview.js';

const isFont = () => { const t = curTab(); return !!t && t.type === 'font'; };
const sel = () => [...app.fontSel].filter((n) => app.font.glyph(n));
const masters = () => (app.settings.fpAllMasters ? app.font.masters : [app.master]);
const r2 = (v) => Math.round(v * 100) / 100;
const reverseP = (P) => { const pts = P.pts.slice().reverse().map((q) => ({ ...q, l: q.r, r: q.l })); if (P.closed && pts.length) pts.unshift(pts.pop()); return { ...P, pts }; };

export function fontPaletteHTML(pal, transform) {
  const n = sel().length;
  const head = '<div class="fpInfo muted">' + (n ? 'Applies to ' + n + ' selected glyph' + (n === 1 ? '' : 's') : 'Select glyphs in the grid') + '</div>' +
    '<label class="fpAll"><input type="checkbox" id="fpAll"' + (app.settings.fpAllMasters ? ' checked' : '') + '> All masters</label>';
  return pal('transform', 'Transformations', head + transform);
}
// Transformation (fn(p, origin, box)) auf die gewählten Glyphen; Ursprung je Glyphe aus ihrem Umriss
export function transformFonts(label, fn, originOf) {
  const ns = sel(); if (!ns.length) { toast('Select glyphs first.', 'info'); return; }
  const flip = (() => { const c = [0, 0], b = { xMin: -1, xMax: 1, yMin: -1, yMax: 1 }; const o = fn([0, 0], c, b), x = fn([1, 0], c, b), y = fn([0, 1], c, b); return (x[0] - o[0]) * (y[1] - o[1]) - (x[1] - o[1]) * (y[0] - o[0]) < 0; })();
  let k = 0;
  editFont(label, (f) => { for (const nm of ns) for (const m of masters()) { const L = f.layer(nm, m); if (!L) continue; const b = pathsBounds(f.flatPaths(nm, m)); if (!b) continue;
    const c = originOf(b); const tp = (p) => fn(p, c, b);
    for (const P of L.paths) for (const q of P.pts) { q.a = tp(q.a).map(r2); q.l = tp(q.l).map(r2); q.r = tp(q.r).map(r2); }
    for (const a of L.anchors) { const p = tp([a.x, a.y]); a.x = Math.round(p[0]); a.y = Math.round(p[1]); }
    for (const co of L.components) transformComponent(co, tp);
    if (flip) L.paths = L.paths.map(reverseP); k++; } });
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
  for (const id of ['#menuPop', '#ctxMenu']) { const m = document.querySelector(id); if (m) m.addEventListener('click', (e) => { menuAlt = !!e.altKey; setTimeout(() => { menuAlt = false; }, 50); }, true); }
}
export function initFontPal() {
  wrapUpdateMetrics();
  // Palette in die gerade sichtbare Ansicht hängen (sie steht im Edit-Bereich)
  const sb = document.getElementById('sidebar'), grip = document.getElementById('sideGrip'); if (!sb) return; const home = sb.parentNode;
  const place = () => { const fv = document.getElementById('fontView'); const want = isFont() ? fv : home; if (want && sb.parentNode !== want) { if (grip) want.appendChild(grip); want.appendChild(sb); } };
  onChange(place); setTimeout(place, 0);
  document.addEventListener('change', (e) => { if (e.target && e.target.id === 'fpAll') { app.settings.fpAllMasters = e.target.checked; changed('sel'); } }, true);
  setTimeout(() => {
    for (const id of ['flipH', 'flipV', 'rotL', 'rotR', 'scaleSel', 'rotateSel', 'scaleDown', 'scaleUp', 'rotCcw', 'rotCw', 'slantLeft', 'slantRight', 'slantDown', 'slantUp']) { const x = cmdById.get(id); if (!x) continue; const en = x.enabled; x.enabled = () => (isFont() ? sel().length > 0 : (en ? en() : true)); }
    for (const id of Object.keys(BATCH).concat(['pathUnion'])) { const x = cmdById.get(id); if (!x) continue; const en = x.enabled, run = x.run; const [label, fn] = BATCH[id === 'pathUnion' ? 'removeOverlap' : id];
      x.enabled = () => (isFont() ? sel().length > 0 : (en ? en() : true)); x.run = (...a) => (isFont() ? batch(id === 'pathUnion' ? 'Union' : label, fn) : run(...a)); }
  }, 0);
}
