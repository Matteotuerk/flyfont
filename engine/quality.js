// Qualitäts-Check (Extra, „besser als Glyphs“): Kurvenqualität, Stammdicken und Abstände im Vergleich.
// Nur Meldungen – nichts wird verändert. Format wie checkFont: { level, code, glyph, msg }.

export const QCHECKS = {
  kink: ['warn', 'Knick an einem runden Punkt'],
  crossHandles: ['warn', 'Griffe kreuzen sich'],
  dupPoint: ['warn', 'Doppelte Punkte'],
  stemOutlier: ['warn', 'Stammdicke weicht ab'],
  spacing: ['info', 'Abstand passt nicht zu den Verwandten'],
  inflection: ['info', 'Wendepunkt mitten in einer Kurve'],
  tinyHandle: ['info', 'Sehr kurzer Griff'],
};
const LO_STEM = ['n', 'h', 'm', 'u', 'l', 'i', 'r', 'k']; // ohne b d p q: dort wird am Bauch-Ansatz gemessen
const UP_STEM = ['H', 'I', 'L', 'E', 'F', 'N', 'D', 'B', 'P', 'R', 'K', 'T'];
// Seiten, die in der klassischen Abstands-Logik zueinander passen sollen: [Glyphe, Seite, Vorbild, Seite]
const SPACING = [
  ['h', 'L', 'n', 'L'], ['m', 'L', 'n', 'L'], ['r', 'L', 'n', 'L'], ['p', 'L', 'n', 'L'], ['i', 'L', 'n', 'L'], ['l', 'L', 'n', 'L'], ['b', 'L', 'n', 'L'], ['k', 'L', 'n', 'L'],
  ['h', 'R', 'n', 'R'], ['m', 'R', 'n', 'R'], ['i', 'R', 'n', 'L'], ['l', 'R', 'n', 'L'], ['d', 'R', 'n', 'L'], ['q', 'R', 'n', 'L'], ['u', 'L', 'n', 'R'],
  ['c', 'L', 'o', 'L'], ['d', 'L', 'o', 'L'], ['e', 'L', 'o', 'L'], ['q', 'L', 'o', 'L'], ['b', 'R', 'o', 'R'], ['p', 'R', 'o', 'R'], ['o', 'R', 'o', 'L'],
  ['E', 'L', 'H', 'L'], ['B', 'L', 'H', 'L'], ['D', 'L', 'H', 'L'], ['F', 'L', 'H', 'L'], ['I', 'L', 'H', 'L'], ['I', 'R', 'H', 'L'], ['L', 'L', 'H', 'L'], ['N', 'L', 'H', 'L'], ['N', 'R', 'H', 'R'], ['P', 'L', 'H', 'L'], ['R', 'L', 'H', 'L'],
  ['C', 'L', 'O', 'L'], ['G', 'L', 'O', 'L'], ['Q', 'L', 'O', 'L'], ['D', 'R', 'O', 'R'], ['O', 'R', 'O', 'L'],
];
const deg = (r) => (r * 180) / Math.PI;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (v) => Math.hypot(v[0], v[1]);
const same = (a, b) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;
function segCross(p1, p2, p3, p4) {
  const d = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0]); if (Math.abs(d) < 1e-9) return false;
  const t = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / d, u = ((p3[0] - p1[0]) * (p2[1] - p1[1]) - (p3[1] - p1[1]) * (p2[0] - p1[0])) / d;
  return t > 0.001 && t < 0.999 && u > 0.001 && u < 0.999;
}
// Wendepunkte einer kubischen Kurve: Nullstellen von B'(t) × B''(t) in (0.05, 0.95)
function inflections(p0, p1, p2, p3) {
  const a = sub(p1, p0), b = sub(sub(p2, p1), a), c = sub(sub(sub(p3, p2), sub(p2, p1)), b);
  const cr = (u, v) => u[0] * v[1] - u[1] * v[0];
  const A = cr(b, c), B = cr(a, c), C = cr(a, b);
  const roots = [];
  if (Math.abs(A) < 1e-9) { if (Math.abs(B) > 1e-9) roots.push(-C / B); }
  else { const D = B * B - 4 * A * C; if (D >= 0) { const s = Math.sqrt(D); roots.push((-B + s) / (2 * A), (-B - s) / (2 * A)); } }
  return roots.filter((t) => t > 0.05 && t < 0.95);
}

export function qualityCheck(project, raws, metrics = {}, opts = {}) {
  const out = [], push = (code, glyph, msg) => out.push({ level: QCHECKS[code][0], code, glyph: glyph || '', msg });
  const masters = project.masters && project.masters.length ? project.masters : [{ name: Object.keys(((raws || [])[0] || {}).layers || { Regular: 1 })[0] }];
  const kinkMax = opts.kinkMax || 12;
  const byName = new Map((raws || []).map((r) => [r.name, r]));
  // 1) Kurven pro Glyphe und Master
  for (const raw of raws || []) for (const m of masters) {
    const L = (raw.layers || {})[m.name]; if (!L) continue;
    const tag = masters.length > 1 ? ' (' + m.name + ')' : '';
    let kink = 0, kinkMaxDeg = 0, cross = 0, dup = 0, infl = 0, tiny = 0;
    for (const c of L.contours || []) {
      const n = (c.pts || []).length; if (n < 2) continue;
      for (let i = 0; i < n; i++) {
        const q = c.pts[i], nx = c.pts[(i + 1) % n];
        const hl = sub(q.a, q.l), hr = sub(q.r, q.a), Ll = len(hl), Lr = len(hr);
        if (Ll > 0.5 && Lr > 0.5) { const ang = Math.abs(deg(Math.atan2(hl[0] * hr[1] - hl[1] * hr[0], hl[0] * hr[0] + hl[1] * hr[1]))); if (ang > 0.5 && ang < kinkMax) { kink++; kinkMaxDeg = Math.max(kinkMaxDeg, ang); } }
        for (const Lh of [Ll, Lr]) if (Lh > 0.01 && Lh < 3) tiny++;
        if (same(q.a, nx.a) && n > 2) dup++;
        const curve = !same(q.r, q.a) || !same(nx.l, nx.a);
        if (curve) {
          if (!same(q.r, q.a) && !same(nx.l, nx.a) && segCross(q.a, q.r, nx.a, nx.l)) cross++;
          if (inflections(q.a, q.r, nx.l, nx.a).length) infl++;
        }
      }
    }
    if (kink) push('kink', raw.name, kink + ' Punkt(e) mit Griffen fast, aber nicht ganz in einer Linie (bis ' + Math.round(kinkMaxDeg * 10) / 10 + '°)' + tag + '. „Glätten“ macht sie rund.');
    if (cross) push('crossHandles', raw.name, cross + ' Kurve(n), deren Griffe sich überschneiden' + tag + ' – die Kurve wird dort leicht eckig oder beult aus.');
    if (dup) push('dupPoint', raw.name, dup + ' Punkt(e) liegen doppelt übereinander' + tag + '.');
    if (infl) push('inflection', raw.name, infl + ' Kurve(n) mit Wendepunkt zwischen zwei Punkten' + tag + '. Besser einen Punkt an den Wendepunkt setzen.');
    if (tiny) push('tinyHandle', raw.name, tiny + ' Griff(e) kürzer als 3 Einheiten' + tag + '.');
  }
  // 2) Stammdicken im Vergleich (erster Master)
  const m0 = masters[0];
  const stemOf = (name, y) => { const r = byName.get(name); const L = r && (r.layers || {})[m0.name]; if (!L || !(L.contours || []).length) return null; const all = measureRow(L.contours, y); return all.length ? all[0] : null; };
  for (const [set, h] of [[LO_STEM, +(m0.xHeight || project.xHeight) || 500], [UP_STEM, +(m0.capHeight || project.capHeight) || 700]]) {
    const vals = set.map((n) => [n, stemOf(n, h * 0.3)]).filter((x) => x[1] != null);
    if (vals.length < 3) continue;
    const sorted = vals.map((x) => x[1]).sort((a, b) => a - b), med = sorted[Math.floor(sorted.length / 2)];
    for (const [n, w] of vals) if (Math.abs(w - med) > Math.max(2, med * 0.04)) push('stemOutlier', n, 'Senkrechter Stamm ' + Math.round(w) + ' statt ' + Math.round(med) + ' wie bei den meisten (' + vals.filter((x) => Math.abs(x[1] - med) <= Math.max(2, med * 0.04)).map((x) => x[0]).join(' ') + ').');
  }
  // 3) Abstände im Vergleich (berechnete Metriken; Seiten mit Metrik-Schlüssel werden übersprungen)
  const gs = project.glyphSettings || {}, keyed = (n, side) => !!(gs[n] && gs[n][side === 'L' ? 'lsbKey' : 'rsbKey']);
  const sb = (n, side) => { const mm = metrics[n]; if (!mm || !mm.bounds) return null; return side === 'L' ? mm.lsb : mm.rsb; };
  const tol = opts.spacingTol || 4;
  for (const [g, s, ref, rs] of SPACING) {
    const a = sb(g, s), b = sb(ref, rs); if (a == null || b == null || keyed(g, s)) continue;
    if (Math.abs(a - b) > tol) push('spacing', g, (s === 'L' ? 'LSB' : 'RSB') + ' ' + Math.round(a) + ', erwartet etwa ' + Math.round(b) + ' wie ' + (rs === 'L' ? 'LSB' : 'RSB') + ' von ' + ref + '.');
  }
  const ord = { warn: 0, info: 1, err: -1 };
  out.sort((x, y) => ord[x.level] - ord[y.level] || x.code.localeCompare(y.code) || x.glyph.localeCompare(y.glyph));
  return out;
}
// gefüllte Abschnitte einer waagerechten Linie (Breiten von links nach rechts)
function measureRow(contours, y) {
  const xs = [];
  for (const c of contours) {
    const pts = flat(c.pts);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push({ x: a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]), d: b[1] > a[1] ? 1 : -1 });
    }
  }
  xs.sort((p, q) => p.x - q.x);
  const out = []; let w = 0, start = null;
  for (const c of xs) { const was = w; w += c.d; if (was === 0 && w !== 0) start = c.x; else if (was !== 0 && w === 0 && start != null) { out.push(c.x - start); start = null; } }
  return out;
}
function flat(pts, steps = 12) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    if (same(p.r, p.a) && same(q.l, q.a)) { out.push(p.a); continue; }
    for (let k = 0; k < steps; k++) { const t = k / steps, u = 1 - t; out.push([0, 1].map((j) => u * u * u * p.a[j] + 3 * u * u * t * p.r[j] + 3 * u * t * t * q.l[j] + t * t * t * q.a[j])); }
  }
  return out;
}
