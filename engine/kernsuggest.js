// Extra: Kerning-Vorschläge und Kollisions-Warnung.
// Vorschlag: der optische Weißraum zwischen zwei Glyphen (Profile in der Messzone, Buchten begrenzt) soll so groß sein
// wie bei einem neutralen Paar (nn, HH, Hn). Kollision: kleinster waagerechter Abstand der Umrisse über die ganze Höhe.
import { profiles } from './autospace.js';
import { glyphInfo } from './names.js';
import { expandKerning } from './fontbuilder.js';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'.split('');
const PUNCT = ['period', 'comma', 'hyphen', 'quotesingle', 'quotedbl', 'quoteright', 'quoteleft', 'quotedblright', 'quotedblleft'];

export function makeCache(project, glyphs, metrics, step) {
  const byName = new Map(glyphs.map((g) => [g.name, g])), cache = new Map();
  const xh = +project.xHeight || 500, ch = +project.capHeight || 700, asc = +project.ascender || 800, desc = +project.descender || -200;
  return (name) => {
    if (cache.has(name)) return cache.get(name);
    const g = byName.get(name), m = metrics[name];
    if (!g || !m || !(g.contours || []).length || !m.bounds) { cache.set(name, null); return null; }
    const dx = m.dx || 0, info = glyphInfo(name);
    const shifted = g.contours.map((c) => ({ pts: c.pts.map((q) => ({ a: [q.a[0] + dx, q.a[1]], l: [q.l[0] + dx, q.l[1]], r: [q.r[0] + dx, q.r[1]] })) }));
    const zone = info.case === 'upper' || info.category === 'Number' ? [0, ch] : [0, xh];
    const full = profiles(shifted, desc, asc + 200, step);
    const z0 = Math.round((zone[0] - desc) / step), z1 = Math.round((zone[1] - desc) / step);
    const c = { name, adv: m.advance, full, zoneRows: [z0, z1], upper: info.case === 'upper', xMin: m.bounds.xMin + dx, xMax: m.bounds.xMax + dx };
    cache.set(name, c); return c;
  };
}
// mittlerer Weißraum zwischen L und R (ohne Kerning) in der gemeinsamen Messzone, Buchten je Seite begrenzt
export function pairGap(a, b, depth) {
  // Weißraum je Zeile zwischen den Formen (ohne Kerning); leere Zeilen zählen als „sehr weit“.
  // Begrenzung relativ zur engsten Stelle des Paares: so zählen Serifen und Buchten bei beiden Seiten gleich.
  const r0 = Math.min(a.zoneRows[0], b.zoneRows[0]), r1 = Math.max(Math.min(a.zoneRows[1], b.zoneRows[1]), r0 + 1);
  const gaps = [];
  for (let i = r0; i < r1; i++) {
    const ra = a.full[i], rb = b.full[i];
    gaps.push((ra ? a.adv - ra[1] : Infinity) + (rb ? rb[0] : Infinity));
  }
  const g0 = Math.min(...gaps); if (!isFinite(g0)) return null;
  let sum = 0; for (const g of gaps) sum += Math.min(g, g0 + 2 * depth);
  return sum / gaps.length;
}
// kleinster Abstand der Umrisse (mit Kerning k) über alle Zeilen, in denen beide Formen haben
export function pairClearance(a, b, k) {
  let min = Infinity;
  for (let i = 0; i < Math.min(a.full.length, b.full.length); i++) { const ra = a.full[i], rb = b.full[i]; if (!ra || !rb) continue; const d = a.adv + k - ra[1] + rb[0]; if (d < min) min = d; }
  return min;
}

export function kernSuggest(project, glyphs, metrics, opts = {}) {
  const step = opts.step || 5, depth = ((+project.xHeight || 500) * (opts.depth != null ? +opts.depth : 12)) / 100;
  const strength = opts.strength != null ? +opts.strength : 0.4;
  const minGap = opts.minGap != null ? +opts.minGap : 10, threshold = opts.threshold != null ? +opts.threshold : 10, round = opts.round || 5;
  const get = makeCache(project, glyphs, metrics, step);
  const names = new Set(glyphs.map((g) => g.name));
  const pool = (opts.names || LETTERS.concat(opts.punct === false ? [] : PUNCT)).filter((n) => names.has(n) && get(n));
  const ref = (u) => { const n = get(u ? 'H' : 'n'); return n ? pairGap(n, n, depth) : null; };
  const refU = ref(true), refL = ref(false), refM = get('H') && get('n') ? pairGap(get('H'), get('n'), depth) : null;
  const gmap = new Map(glyphs.map((g) => [g.name, g])); const settingsOf = (n) => { const g = gmap.get(n); return (g && g.settings) || (project.glyphSettings || {})[n] || {}; };
  const existing = expandKerning(project, [...names], settingsOf);
  const out = [];
  for (const L of pool) for (const R of pool) {
    const a = get(L), b = get(R); if (!a || !b) continue;
    const target = a.upper && b.upper ? refU : !a.upper && !b.upper ? refL : refM != null ? refM : refU || refL;
    if (target == null) continue;
    const g = pairGap(a, b, depth); if (g == null) continue;
    let k = Math.round(((target - g) * strength) / round) * round;
    const cur = (existing.get(L + '|' + R) || {}).value || 0;
    const clear = pairClearance(a, b, k);
    let collide = false;
    if (clear < minGap) { const fix = Math.ceil((minGap - clear) / round) * round; k += fix; collide = true; }
    if (k > 0 && !opts.positive && !collide) k = 0; // nur zusammenrücken – außer, die Formen würden sich sonst berühren
    if (Math.abs(k - cur) < threshold) continue;
    out.push({ left: L, right: R, current: cur, value: k, clearance: Math.round(pairClearance(a, b, k)), limited: collide });
  }
  out.sort((x, y) => Math.abs(y.value - y.current) - Math.abs(x.value - x.current));
  return out.slice(0, opts.max || 300);
}
// Kollisionen im vorhandenen Kerning (auch über Gruppen): Paare, deren Umrisse sich näher kommen als minGap
export function kernCollisions(project, glyphs, metrics, opts = {}) {
  const step = opts.step || 5, minGap = opts.minGap != null ? +opts.minGap : 0;
  const get = makeCache(project, glyphs, metrics, step);
  const names = glyphs.map((g) => g.name);
  const gmap = new Map(glyphs.map((g) => [g.name, g])); const settingsOf = (n) => { const g = gmap.get(n); return (g && g.settings) || (project.glyphSettings || {})[n] || {}; };
  const out = [];
  for (const [key, v] of expandKerning(project, names, settingsOf)) {
    if (v.value >= 0) continue;
    const [L, R] = key.split('|'); const a = get(L), b = get(R); if (!a || !b) continue;
    const c = pairClearance(a, b, v.value);
    if (c < minGap) out.push({ left: L, right: R, value: v.value, clearance: Math.round(c) });
  }
  out.sort((x, y) => x.clearance - y.clearance);
  return out;
}
