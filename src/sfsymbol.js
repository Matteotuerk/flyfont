// Ductus – Symbol-Vorlage exportieren (SVG-Vorlage für Symbol-Apps mit den Gewichten Ultralight, Regular, Black in Größe S).
// Jede gewählte Glyphe wird eine SVG-Datei. Die Master werden den drei Gewichten zugeordnet; die Grundlinie und Versalhöhe
// der Vorlage bestimmen die Skalierung (Versalhöhe des Masters = Capline der Vorlage).
import { app, cmd, toast, activeGlyphName } from './app.js';
import { download } from './io.js';
import { dialog } from './main.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Maße der Vorlage (Größe S): Grundlinie, Versalhöhe, Spalten-Mitten der drei Gewichte
export const TPL = { w: 3300, h: 2200, base: 696, cap: 625.541, cols: { Ultralight: 559.6, Regular: 1449.6, Black: 2339.6 } };
const WEIGHTS = ['Ultralight', 'Regular', 'Black'];
const r2 = (v) => Math.round(v * 1000) / 1000;

// Master je Gewicht raten: nach Namen, sonst leichtester / mittlerer / schwerster laut erster Achse
export function guessMasters() {
  const ms = app.font.project.masters; const by = (re) => ms.find((m) => re.test(m.name));
  const sorted = ms.slice().sort((a, b) => (+((a.locs || [a.loc])[0]) || 0) - (+((b.locs || [b.loc])[0]) || 0));
  return {
    Ultralight: (by(/ultra\s*light|hairline|thin|extra\s*light/i) || sorted[0]).name,
    Regular: (by(/^regular$|^book$|^normal$/i) || sorted[Math.floor((sorted.length - 1) / 2)]).name,
    Black: (by(/black|heavy|ultra\s*bold/i) || sorted[sorted.length - 1]).name,
  };
}
// SVG-Pfad (y nach unten) aus Flyfont-Pfaden
function pathD(paths, sc, ox, oy) {
  const X = (p) => r2(ox + p[0] * sc), Y = (p) => r2(oy - p[1] * sc); let d = '';
  for (const P of paths) { const n = P.pts.length; if (!n) continue; d += 'M' + X(P.pts[0].a) + ' ' + Y(P.pts[0].a);
    const segs = P.closed ? n : n - 1;
    for (let i = 0; i < segs; i++) { const p = P.pts[i], q = P.pts[(i + 1) % n];
      const straight = p.r[0] === p.a[0] && p.r[1] === p.a[1] && q.l[0] === q.a[0] && q.l[1] === q.a[1];
      d += straight ? 'L' + X(q.a) + ' ' + Y(q.a) : 'C' + X(p.r) + ' ' + Y(p.r) + ' ' + X(q.l) + ' ' + Y(q.l) + ' ' + X(q.a) + ' ' + Y(q.a); }
    if (P.closed) d += 'Z'; }
  return d;
}
const capOf = (m) => { const z = m && (m.capHeight ?? app.font.project.capHeight); return +z > 0 ? +z : 700; };
// Vorlage für eine Glyphe
export function symbolSVG(name, map) {
  const ms = app.font.project.masters; const g = app.font.glyph(name); if (!g) return null;
  const guides = [], syms = [], notes = [];
  for (const w of WEIGHTS) {
    const m = ms.find((x) => x.name === map[w]) || ms[0]; const L = g.layers[m.name]; if (!L) continue;
    const sc = (TPL.base - TPL.cap) / capOf(m); const wd = (L.width || 0) * sc; const x0 = r2(TPL.cols[w] - wd / 2);
    const paths = app.font.flatPaths(name, m.name) || [];
    syms.push('<g id="' + w + '-S"><path d="' + pathD(paths, sc, x0, TPL.base) + '"/></g>');
    guides.push('<line id="left-margin-' + w + '-S" x1="' + x0 + '" x2="' + x0 + '" y1="600.785" y2="720.121" style="fill:none;stroke:#00AEEF;stroke-width:0.5;opacity:1.0;"/>');
    guides.push('<line id="right-margin-' + w + '-S" x1="' + r2(x0 + wd) + '" x2="' + r2(x0 + wd) + '" y1="600.785" y2="720.121" style="fill:none;stroke:#00AEEF;stroke-width:0.5;opacity:1.0;"/>');
    notes.push('<text x="' + r2(TPL.cols[w] - 30) + '" y="1915" style="font-size:13px;">' + w + '</text>');
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n<!-- Symbol template exported by Ductus -->\n<svg version="1.1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + TPL.w + '" height="' + TPL.h + '">\n' +
    '<g id="Notes">\n<rect height="' + TPL.h + '" id="artboard" style="fill:white;opacity:1" width="' + TPL.w + '" x="0" y="0"/>\n<text id="template-version" style="stroke:none;fill:black;font-size:13px;text-anchor:end;" x="3036" y="1933">Template v.3.0</text>\n<text style="font-size:13px;" x="263" y="1933">' + esc(name) + '</text>\n' + notes.join('\n') + '\n</g>\n' +
    '<g id="Guides">\n<line id="Baseline-S" style="fill:none;stroke:#27AAE1;opacity:1;stroke-width:0.577;" x1="263" x2="3036" y1="' + TPL.base + '" y2="' + TPL.base + '"/>\n<line id="Capline-S" style="fill:none;stroke:#27AAE1;opacity:1;stroke-width:0.577;" x1="263" x2="3036" y1="' + TPL.cap + '" y2="' + TPL.cap + '"/>\n' + guides.join('\n') + '\n</g>\n' +
    '<g id="Symbols">\n' + syms.join('\n') + '\n</g>\n</svg>\n';
}
async function exportSymbolTemplate() {
  const names = app.tabs[app.tab] && app.tabs[app.tab].type === 'font' ? [...app.fontSel] : [activeGlyphName()].filter(Boolean);
  if (!names.length) { toast('Select one or more glyphs first.'); return; }
  const ms = app.font.project.masters; const g = guessMasters();
  const sel = (w) => '<label class="fl">' + w + '<select data-sfw="' + w + '">' + ms.map((m) => '<option' + (m.name === g[w] ? ' selected' : '') + '>' + esc(m.name) + '</option>').join('') + '</select></label>';
  const r = await dialog('Export Symbol Template', '<div class="hint">One SVG template per glyph (' + names.length + ') with the weights Ultralight, Regular and Black in size S. The cap height of each master is scaled to the template’s cap line.</div>' + WEIGHTS.map(sel).join('') + (ms.length < 3 ? '<div class="hint">This font has fewer than three masters; weights share a master.</div>' : ''), [{ label: 'Cancel' }, { label: 'Export', primary: true, value: 'ok' }]);
  if (r !== 'ok') return;
  const map = {}; for (const w of WEIGHTS) { const s = document.querySelector('[data-sfw="' + w + '"]'); map[w] = s ? s.value : g[w]; }
  let n = 0; for (const nm of names.slice(0, 50)) { const svg = symbolSVG(nm, map); if (!svg) continue; download(nm + '.svg', svg, 'image/svg+xml'); n++; }
  toast(n + ' symbol template' + (n === 1 ? '' : 's') + ' exported.', 'ok');
}
export function initSymbolTemplate() {
  cmd('exportSymbolTemplate', 'File', 'Export Symbol Template…', '', exportSymbolTemplate, { enabled: () => !!app.font, syn: 'sf symbol svg template icon ultralight regular black' });
}
// Für Tests
if (typeof window !== 'undefined') window.__ffsym = { symbolSVG, guessMasters, exportSymbolTemplate };
