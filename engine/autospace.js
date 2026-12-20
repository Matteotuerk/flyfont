// Auto-Spacing (Extra): optische Seitenabstände nach Weißraum-Fläche, ähnlich dem Prinzip von HT Letterspacer.
// Für jede Seite wird der Weißraum zwischen Umriss-Profil und Zeichenkante in einer Messzone (x-Höhe bzw. Versalhöhe)
// gemessen. Tiefe Buchten zählen nur bis zu einer maximalen Tiefe. Der Abstand wird so gewählt, dass jede Glyphe
// gleich viel Weißraum pro Höhe hat wie die Vorbild-Glyphe (n, H, zero). Liefert nur Vorschläge – nichts wird geändert.
import { glyphInfo } from './names.js';

const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
function flat(pts, steps = 16) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    if (same(p.r, p.a) && same(q.l, q.a)) { out.push(p.a); continue; }
    for (let k = 0; k < steps; k++) { const t = k / steps, u = 1 - t; out.push([0, 1].map((j) => u * u * u * p.a[j] + 3 * u * u * t * p.r[j] + 3 * u * t * t * q.l[j] + t * t * t * q.a[j])); }
  }
  return out;
}
// linkes/rechtes Profil: je Zeile die äußerste Umriss-Kante (null = keine Form in dieser Zeile)
export function profiles(contours, y0, y1, step = 5) {
  const polys = (contours || []).map((c) => flat(c.pts || [])).filter((p) => p.length > 1);
  const rows = [];
  for (let y = y0 + step / 2; y < y1; y += step) {
    let lo = Infinity, hi = -Infinity;
    for (const P of polys) for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) { const x = a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]); if (x < lo) lo = x; if (x > hi) hi = x; }
    }
    rows.push(isFinite(lo) ? [lo, hi] : null);
  }
  return rows;
}
function bounds(contours) {
  let x0 = Infinity, x1 = -Infinity;
  for (const c of contours || []) for (const p of flat(c.pts || [], 8)) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; }
  return isFinite(x0) ? [x0, x1] : null;
}
// mittlere Tiefe des Weißraums je Seite. Bezugskante ist die äußerste Kante im mittleren Teil der Zone (20–80 %),
// damit Serifen und Ausläufer oben/unten die Messung nicht verfälschen; sie füllen Weißraum (Tiefe 0).
// offL/offR: Abstand dieser Bezugskante zur äußersten Kante der ganzen Glyphe. Buchten zählen höchstens bis „depth“.
export function sideDepths(contours, zone, depth, step = 5, mode = 'tip') {
  const b = bounds(contours); if (!b) return null;
  const rows = profiles(contours, zone[0], zone[1], step); if (!rows.length) return null;
  const n = rows.length, mid = rows.slice(Math.floor(n * 0.2), Math.ceil(n * 0.8)).filter(Boolean);
  const useMid = mode !== 'tip' && mid.length;
  const eL = useMid ? Math.min(...mid.map((r) => r[0])) : b[0], eR = useMid ? Math.max(...mid.map((r) => r[1])) : b[1];
  const lo = mode === 'neg' ? -depth : 0;
  let L = 0, R = 0;
  for (const r of rows) { L += r ? Math.max(lo, Math.min(r[0] - eL, depth)) : depth; R += r ? Math.max(lo, Math.min(eR - r[1], depth)) : depth; }
  return { left: L / n, right: R / n, offL: eL - b[0], offR: b[1] - eR, xMin: b[0], xMax: b[1] };
}
function zoneOf(name, project, contours) {
  const info = glyphInfo(name), xh = +project.xHeight || 500, ch = +project.capHeight || 700;
  if (/\.sc$|\.smcp$|\.c2sc$/.test(name)) { let top = 0; for (const c of contours) for (const p of c.pts) top = Math.max(top, p.a[1]); return { zone: [0, top || xh], kind: 'sc' }; }
  if (info.category === 'Number') return { zone: [0, ch], kind: 'num' };
  if (info.case === 'upper') return { zone: [0, ch], kind: 'upper' };
  if (info.case === 'lower' || info.category === 'Letter') return { zone: [0, xh], kind: 'lower' };
  return null;
}
const REF = { lower: ['n', 'o'], upper: ['H', 'O'], num: ['zero', 'one', 'H'], sc: ['n.sc', 'h.sc', 'H'] };

// glyphs: [{ name, contours }], metrics: { name: { lsb, rsb, bounds } }
export function autoSpace(project, glyphs, metrics, opts = {}) {
  const depthPct = opts.depth != null ? +opts.depth : 15, xh = +project.xHeight || 500, depth = (xh * depthPct) / 100;
  const factor = opts.factor != null ? +opts.factor : 1; // >1 luftiger, <1 enger
  const byName = new Map(glyphs.map((g) => [g.name, g]));
  const gs = project.glyphSettings || {};
  const calib = {};
  const calibFor = (kind) => {
    if (calib[kind] !== undefined) return calib[kind];
    for (const rn of opts.reference && opts.reference[kind] ? [opts.reference[kind]] : REF[kind]) {
      const g = byName.get(rn), m = metrics[rn]; if (!g || !m || !m.bounds) continue;
      const z = zoneOf(rn, project, g.contours) || { zone: [0, kind === 'lower' || kind === 'sc' ? xh : +project.capHeight || 700] };
      const d = sideDepths(g.contours, z.zone, depth, 5, opts.mode); if (!d) continue;
      // Weißraum pro Höhe = Abstand + mittlere Tiefe (Mittel aus links und rechts)
      calib[kind] = { ref: rn, W: (m.lsb + d.offL + d.left + m.rsb + d.offR + d.right) / 2 };
      return calib[kind];
    }
    calib[kind] = null; return null;
  };
  const out = [];
  for (const name of opts.names || glyphs.map((g) => g.name)) {
    const g = byName.get(name), m = metrics[name]; if (!g || !m || !m.bounds || !(g.contours || []).length) continue;
    const z = zoneOf(name, project, g.contours); if (!z) continue;
    const c = calibFor(z.kind); if (!c) continue;
    const d = sideDepths(g.contours, z.zone, depth, 5, opts.mode); if (!d) continue;
    const W = c.W * factor;
    const keyL = !!(gs[g.src || name] && gs[g.src || name].lsbKey), keyR = !!(gs[g.src || name] && gs[g.src || name].rsbKey);
    const newL = Math.round(W - d.left - d.offL), newR = Math.round(W - d.right - d.offR);
    out.push({ name, src: g.src || name, ref: c.ref, lsb: Math.round(m.lsb), rsb: Math.round(m.rsb), newL: keyL ? Math.round(m.lsb) : newL, newR: keyR ? Math.round(m.rsb) : newR, keyL, keyR });
  }
  return out;
}
