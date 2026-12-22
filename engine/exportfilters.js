// Ductus – Filter als Export-Parameter (wie die Glyphs-Parameter „Filter“ und „PreFilter“ in Schrift oder Instanz):
// „RoundCorner;30;1“, „RoundCornerInverted;20“, „Roughenizer;20;6;6;0“, „OffsetCurve;10;10;0;0.5“ (oder „auto“),
// „Cursivy;12;50“ (Winkel, Kurvenkorrektur %, optional Ursprung y, Stammdicke), „HatchOutlineFilter;OriginX:0;OriginY:0;StepWidth:30;Angle:45;Offset:10“ (auch ohne Namen),, „Extrude;40;-35;0“ (0 = Don't Subtract), „RoundedFont;80“ (Stamm, optional), „Autohinting“, „AddExtremes“, „RemoveOverlap“,
// „Transformations;LSB:+20;RSB:-10;Width:+40;OffsetX:10;OffsetY:-5;ScaleX:110;ScaleY:95;Slant:10;SlantCorrection:1;Origin:0–4“, jeweils optional mit „include:a,b“ / „exclude:c,d“.
// PreFilter läuft vor dem Entfernen der Überlappungen, Filter danach. Wirkt auf die interpolierten Exportglyphen.
import { roundCornersPath, roughenPath, hatchOutline, extrude, roundedFont, copyPath, cursivyPaths } from './glyphfilters.js';
import { offsetContour, strokeContour } from './stroke.js';
import { addExtremesPath } from './pathops.js';
import { removeOverlap } from './overlap.js';

const num = (v, d) => (v === undefined || v === '' || isNaN(+v) ? d : +v);
const named = (a) => { const kv = {}; for (const x of a) { const m = /^\s*([a-z]\w*)\s*:\s*([+-]?[\d.]+)/i.exec(x); if (m) kv[m[1].toLowerCase()] = +m[2]; } return kv; };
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
export function runFilter(f, contours, ctx = {}) {
  const P = contours.map(toPath); const a = f.args; const k = f.name.toLowerCase();
  switch (k) {
    case 'roundcorner': return P.map((p) => roundCornersPath(p, num(a[0], 30), { visual: num(a[1], 0) === 1 }).path);
    case 'roundcornerinverted': return P.map((p) => roundCornersPath(p, -Math.abs(num(a[0], 30)), { visual: num(a[1], 0) === 1 }).path);
    case 'roughenizer': case 'roughen': return P.map((p, i) => roughenPath(p, num(a[0], 20), num(a[1], 6), num(a[2], 6), num(a[3], 0), i + 1));
    case 'offsetcurve': { /* „OffsetCurve; x; y; makestroke; position/auto“ – Position 0.0–1.0 oder „auto“ (Auto Stroke), wie Filter › Offset Curve */
      const dx = num(a[0], 10), dy = num(a[1], dx), stroke = num(a[2], 0) === 1, auto = /^auto$/i.test(a[3] || ''), pos = auto ? 0.5 : num(a[3], 0.5);
      const strokeOne = (p) => { let res = strokeContour(p.pts, p.closed, { width: 2 * Math.abs(dx), height: 2 * Math.abs(dy || dx), pos: Math.max(-1, Math.min(1, (0.5 - pos) * 2)), join: 0 }).map(toPath);
        if (auto && res.length) { const ys = p.pts.map((q) => q.a[1]), y0 = Math.min(...ys), y1 = Math.max(...ys); const ry = res.flatMap((c) => c.pts.map((q) => q.a[1])), r0 = Math.min(...ry), r1 = Math.max(...ry);
          if (r1 - r0 > 1 && y1 - y0 > 1) { const k = (y1 - y0) / (r1 - r0), m = (y) => y0 + (y - r0) * k; res.forEach((c) => c.pts.forEach((q) => { q.a[1] = m(q.a[1]); q.l[1] = m(q.l[1]); q.r[1] = m(q.r[1]); })); } }
        return res; };
      const out = P.flatMap((p) => (stroke || !p.closed ? strokeOne(p) : [toPath(offsetContour(p.pts, dx, dy))]));
      return out.length > 1 ? removeOverlap(out.map((p) => ({ pts: p.pts, closed: true }))).map(toPath) : out;
    }
    /* „HatchOutlineFilter; OriginX: x; OriginY: y; StepWidth: Abstand; Angle: Winkel; Offset: Dicke“ – ohne Namen in derselben Reihenfolge */
    case 'hatchoutlinefilter': case 'hatchoutline': case 'hatch': { const kv = named(a); const pos = a.filter((x) => !/^\s*[a-z]\w*\s*:/i.test(x));
      const g = (key, i, d) => num(kv[key] ?? pos[i], d);
      return hatchOutline(P, { ox: g('originx', 0, 0), oy: g('originy', 1, 0), step: g('stepwidth', 2, 30), angle: g('angle', 3, 45), width: g('offset', 4, 10), outline: num(kv.outline ?? pos[5], 0) === 1 }); }
    case 'extrude': return extrude(P, { offset: num(a[0], 40), angle: num(a[1], -35), subtract: num(a[2], 1) !== 0 }); // 3. Wert 0 = Don't Subtract
    case 'addextremes': return P.map((p) => addExtremesPath(p));
    case 'removeoverlap': { const cl = P.filter((p) => p.closed); return cl.length > 1 ? removeOverlap(cl.map((p) => ({ pts: p.pts, closed: true }))).map(toPath).concat(P.filter((p) => !p.closed)) : P; }
    case 'transformations': { // Umriss: Versatz, Skalierung (%), Schräge (Grad) um den Ursprung 0–4 (Versalhöhe, halbe Versalhöhe, x-Höhe, halbe x-Höhe, Grundlinie); Seitenabstände macht applyExportFilters
      const kv = named(a); const t0 = (kv.slant || 0) * Math.PI / 180, corr = (kv.slantcorrection || 0) === 1 && kv.slant;
      const sx = (kv.scalex ?? 100) / 100, sy = (kv.scaley ?? 100) / 100, t = corr ? 0 : Math.tan(t0), ox = kv.offsetx || 0, oy = kv.offsety || 0;
      const cap = ctx.capHeight ?? 700, xh = ctx.xHeight ?? 500; const cy = kv.origin == null ? 0 : [cap, cap / 2, xh, xh / 2, 0][Math.max(0, Math.min(4, Math.round(kv.origin)))];
      let cx = 0; if (kv.origin != null) { const xs = P.flatMap((p) => p.pts.map((q) => q.a[0])); if (xs.length) cx = (Math.min(...xs) + Math.max(...xs)) / 2; }
      const f = (v) => { const x = cx + (v[0] - cx) * sx, y = cy + (v[1] - cy) * sy; return [x + (y - cy) * t + ox, y + oy]; };
      const R = P.map((p) => ({ closed: p.closed, pts: p.pts.map((q) => ({ a: f(q.a), l: f(q.l), r: f(q.r), smooth: q.smooth })) }));
      return corr ? cursivyPaths(R, kv.slant, cy + oy, 0.5, ctx.stemV || 0) : R; /* SlantCorrection: 1 = optisch korrigierte Schräge wie im Dialog */
    }
    case 'roundedfont': { const st = num(a[0], ctx.stemV || 40); return roundedFont(P, st / 2); } /* „RoundedFont; stem“ – Stammdicke optional, Radius = halber Stamm wie im Dialog */
    case 'autohinting': case 'autohint': ctx.autohint = true; return P; /* eigene Hints der Glyphe verwerfen, automatisch neu setzen */
    /* „Cursivy;Winkel;Kurvenkorrektur %;Ursprung y“ – Stammdicke und halbe x-Höhe vom Master, wenn nicht angegeben */
    case 'cursivy': case 'cursify': return cursivyPaths(P, num(a[0], 12), num(a[2], ctx.xHeight != null ? Math.round(ctx.xHeight / 2) : 250), num(a[1], 50) / 100, num(a[3], ctx.stemV || 0));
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
// Seitenabstände aus „Transformations“ (LSB/RSB/Width) in die Metriken der Glyphe
function sideMetrics(f, m) { if (!m || f.name.toLowerCase() !== 'transformations') return; const kv = {}; for (const x of f.args) { const r = /^(\w+)\s*:\s*([+-]?[\d.]+)/.exec(x); if (r) kv[r[1].toLowerCase()] = +r[2]; }
  const l = (kv.lsb || 0) + (kv.width || 0) / 2, r = (kv.rsb || 0) + (kv.width || 0) / 2; if (l || r) { m.dx = (m.dx || 0) + Math.round(l); m.advance = Math.round(m.advance + l + r); } }
export function applyExportFilters(glyphs, list, warnings, metrics, ctx) {
  if (!list.length) return; const unknown = new Set();
  for (const g of glyphs) { for (const f of list) if (applies(f, g.name)) sideMetrics(f, metrics && metrics[g.name]); if (!g.contours || !g.contours.length) continue;
    for (const f of list) { if (!applies(f, g.name)) continue; try { const c2 = Object.assign({}, ctx); const r = runFilter(f, g.contours, c2); if (c2.autohint) g.autohint = true; if (r == null) { unknown.add(f.name); continue; } g.contours = r; g.filtered = true; /* zusammengesetzte Glyphe dann aufgelöst (ttcomposite.js) */ } catch (e) { warnings.push('Filter ' + f.name + ' (' + g.name + '): ' + e.message); } } }
  for (const n of unknown) warnings.push('Filter „' + n + '“ is not supported in Ductus exports and was skipped.');
}
