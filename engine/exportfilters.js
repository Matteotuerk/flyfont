// Flyfont – Filter als Export-Parameter (wie die Glyphs-Parameter „Filter“ und „PreFilter“ in Schrift oder Instanz):
// „RoundCorner;30;1“, „RoundCornerInverted;20“, „Roughenizer;20;6;6;0“, „OffsetCurve;10;10;0;0.5“,
// „HatchOutlineFilter;0;0;10;45;30“, „Extrude;40;-35“, „RoundedFont;20“, jeweils optional mit „include:a,b“ / „exclude:c,d“.
// PreFilter läuft vor dem Entfernen der Überlappungen, Filter danach. Wirkt auf die interpolierten Exportglyphen.
import { roundCornersPath, roughenPath, hatchOutline, extrude, roundedFont, copyPath } from './glyphfilters.js';
import { offsetContour, strokeContour } from './stroke.js';

const num = (v, d) => (v === undefined || v === '' || isNaN(+v) ? d : +v);
const wild = (t) => new RegExp('^' + t.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
export function parseFilter(str) {
  const parts = String(str || '').split(';').map((s) => s.trim()); const name = parts.shift(); if (!name) return null;
  const args = [], f = { name, args, include: null, exclude: null };
  for (const p of parts) { const m = /^(include|exclude)\s*:\s*(.*)$/i.exec(p); if (m) f[m[1].toLowerCase()] = m[2].split(/[\s,]+/).filter(Boolean).map(wild); else args.push(p); }
  return f;
}
const applies = (f, name) => (!f.include || f.include.some((r) => r.test(name))) && !(f.exclude && f.exclude.some((r) => r.test(name)));
const toPath = (c) => ({ closed: c.closed !== false, pts: c.pts.map((q) => ({ a: q.a.slice(), l: (q.l || q.a).slice(), r: (q.r || q.a).slice(), smooth: !!q.smooth })) });

// Ein Filter auf die Konturen einer Glyphe; unbekannte Filter → null (Hinweis)
export function runFilter(f, contours) {
  const P = contours.map(toPath); const a = f.args; const k = f.name.toLowerCase();
  switch (k) {
    case 'roundcorner': return P.map((p) => roundCornersPath(p, num(a[0], 30), { visual: num(a[1], 0) === 1 }).path);
    case 'roundcornerinverted': return P.map((p) => roundCornersPath(p, -Math.abs(num(a[0], 30)), { visual: num(a[1], 0) === 1 }).path);
    case 'roughenizer': case 'roughen': return P.map((p, i) => roughenPath(p, num(a[0], 20), num(a[1], 6), num(a[2], 6), num(a[3], 0), i + 1));
    case 'offsetcurve': {
      const dx = num(a[0], 10), dy = num(a[1], dx), stroke = num(a[2], 0) === 1, pos = num(a[3], 0.5);
      if (stroke) return P.flatMap((p) => strokeContour(p.pts, p.closed, { width: 2 * Math.abs(dx), height: 2 * Math.abs(dy), pos: (pos - 0.5) * 2 }).map(toPath));
      return P.map((p) => (p.closed ? toPath(offsetContour(p.pts, dx, dy)) : p));
    }
    case 'hatchoutlinefilter': case 'hatchoutline': case 'hatch': return hatchOutline(P, { ox: num(a[0], 0), oy: num(a[1], 0), width: num(a[2], 10), angle: num(a[3], 45), step: num(a[4], 30), outline: num(a[5], 0) === 1 });
    case 'extrude': return extrude(P, { offset: num(a[0], 40), angle: num(a[1], -35), removeOverlap: num(a[2], 1) === 1 });
    case 'roundedfont': return roundedFont(P, num(a[0], 20));
    default: return null;
  }
}
// Alle Filter-Einträge (Schrift + Instanz) einer Art sammeln
export function filtersOf(project, instance, kind) {
  const list = [];
  for (const c of (project.customParams || [])) if (c && c.name === kind && !c.disabled) list.push(...[].concat(c.value));
  for (const c of ((instance && instance.filters) || [])) if (c && c.name === kind && !c.disabled) list.push(...[].concat(c.value));
  return list.map(parseFilter).filter(Boolean);
}
export function applyExportFilters(glyphs, list, warnings) {
  if (!list.length) return; const unknown = new Set();
  for (const g of glyphs) { if (!g.contours || !g.contours.length) continue;
    for (const f of list) { if (!applies(f, g.name)) continue; try { const r = runFilter(f, g.contours); if (r == null) { unknown.add(f.name); continue; } g.contours = r; } catch (e) { warnings.push('Filter ' + f.name + ' (' + g.name + '): ' + e.message); } } }
  for (const n of unknown) warnings.push('Filter „' + n + '“ is not supported in Flyfont exports and was skipped.');
}
