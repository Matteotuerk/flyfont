// Stammdicken messen (eigene Umsetzung der Idee von „Show Stem Thickness“ für Glyphs):
// an einem Punkt die Dicke der Form waagrecht, senkrecht und quer zum nächsten Umriss (kürzeste Dicke).
// contours: [{pts: [{a, l, r}]}] (geschlossen). Ergebnis in Font-Einheiten.

function cubic(p0, p1, p2, p3, t) { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; }
// Umrisse in Kanten zerlegen (Kurven fein unterteilt)
export function edgesOf(contours, steps = 24) {
  const edges = [];
  for (const c of contours || []) {
    const pts = c.pts || []; if (pts.length < 2) continue;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      const straight = p.r[0] === p.a[0] && p.r[1] === p.a[1] && q.l[0] === q.a[0] && q.l[1] === q.a[1];
      const n = straight ? 1 : steps; let prev = p.a;
      for (let k = 1; k <= n; k++) { const cur = k === n ? q.a : cubic(p.a, p.r, q.l, q.a, k / n); edges.push([prev, cur]); prev = cur; }
    }
  }
  return edges;
}
// Schnittpunkte einer Geraden (waagrecht bei y bzw. senkrecht bei x) mit Richtung für die Windungszahl
function crossings(edges, horiz, v) {
  const out = [];
  for (const [a, b] of edges) {
    const a1 = horiz ? a[1] : a[0], b1 = horiz ? b[1] : b[0];
    if ((a1 > v) === (b1 > v)) continue;
    const t = (v - a1) / (b1 - a1); const o = horiz ? a[0] + (b[0] - a[0]) * t : a[1] + (b[1] - a[1]) * t;
    out.push({ o, d: b1 > a1 ? 1 : -1 });
  }
  return out.sort((p, q) => p.o - q.o);
}
// Gefülltes Intervall (Windungszahl ≠ 0) auf der Geraden, das die Stelle u enthält
function spanAt(edges, horiz, v, u) {
  const cs = crossings(edges, horiz, v); let w = 0, start = null;
  for (const c of cs) {
    const before = w; w += c.d;
    if (before === 0 && w !== 0) start = c.o;
    else if (before !== 0 && w === 0) { if (start !== null && u >= start && u <= c.o) return [start, c.o]; start = null; }
  }
  return null;
}
function inside(edges, x, y) { let w = 0; for (const [a, b] of edges) { if ((a[1] > y) !== (b[1] > y)) { const t = (y - a[1]) / (b[1] - a[1]); if (a[0] + (b[0] - a[0]) * t > x) w += b[1] > a[1] ? 1 : -1; } } return w !== 0; }
// Strahl von p in Richtung d: erster Schnitt mit einer Kante (t > eps)
function rayHit(edges, p, d, skip) {
  let best = Infinity;
  for (const e of edges) {
    if (e === skip) continue; const [a, b] = e; const ex = b[0] - a[0], ey = b[1] - a[1];
    const den = d[0] * ey - d[1] * ex; if (Math.abs(den) < 1e-12) continue;
    const ax = a[0] - p[0], ay = a[1] - p[1];
    const t = (ax * ey - ay * ex) / den, s = (ax * d[1] - ay * d[0]) / den;
    if (t > 0.5 && s >= 0 && s <= 1 && t < best) best = t;
  }
  return best === Infinity ? null : best;
}
// Messung an (x, y): {h: [x0, x1], v: [y0, y1], n: {p, q, d}} – jeweils nur, wenn vorhanden
export function measureAt(contours, x, y, opts = {}) {
  const edges = opts.edges || edgesOf(contours);
  const res = {};
  const h = spanAt(edges, true, y, x); if (h) res.h = { x0: h[0], x1: h[1], y, w: h[1] - h[0] };
  const v = spanAt(edges, false, x, y); if (v) res.v = { y0: v[0], y1: v[1], x, w: v[1] - v[0] };
  // nächster Umrisspunkt, dann quer zum Umriss nach innen bis zur Gegenseite
  let best = null;
  for (const e of edges) {
    const [a, b] = e; const ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey; if (!L2) continue;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / L2)); const px = a[0] + ex * t, py = a[1] + ey * t;
    const d2 = (px - x) * (px - x) + (py - y) * (py - y); if (!best || d2 < best.d2) best = { d2, p: [px, py], e, n: [-ey / Math.sqrt(L2), ex / Math.sqrt(L2)] };
  }
  if (best && (opts.maxDist == null || Math.sqrt(best.d2) <= opts.maxDist)) {
    let n = best.n; const probe = [best.p[0] + n[0] * 0.75, best.p[1] + n[1] * 0.75];
    if (!inside(edges, probe[0], probe[1])) n = [-n[0], -n[1]];
    const t = rayHit(edges, best.p, n, best.e);
    if (t != null) res.n = { p: best.p, q: [best.p[0] + n[0] * t, best.p[1] + n[1] * t], w: t };
  }
  return res;
}
// Automatische Messlinien für eine Glyphe (für die Anzeige in Illustrator): waagrecht auf halber x-Höhe und
// halber Versalhöhe (bzw. halber Formhöhe), senkrecht in der Mitte der Form – je gefülltes Intervall eine Linie
export function autoMeasures(contours, metrics = {}) {
  const edges = edgesOf(contours); if (!edges.length) return [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [a] of edges) { x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); y0 = Math.min(y0, a[1]); y1 = Math.max(y1, a[1]); }
  const out = []; const seen = new Set();
  const ys = [(y0 + y1) / 2]; if (metrics.xHeight && y1 > metrics.xHeight * 0.6) ys.push(metrics.xHeight / 2);
  for (const y of ys) { const yy = Math.round(y) + 0.5; if (seen.has('h' + Math.round(y))) continue; seen.add('h' + Math.round(y)); let w = 0, s = null; for (const c of crossings(edges, true, yy)) { const b = w; w += c.d; if (b === 0 && w !== 0) s = c.o; else if (b !== 0 && w === 0 && s !== null) { out.push({ kind: 'h', a: [s, yy], b: [c.o, yy], w: c.o - s }); s = null; } } }
  const xs = [(x0 + x1) / 2];
  for (const x of xs) { const xx = Math.round(x) + 0.5; let w = 0, s = null; for (const c of crossings(edges, false, xx)) { const b = w; w += c.d; if (b === 0 && w !== 0) s = c.o; else if (b !== 0 && w === 0 && s !== null) { out.push({ kind: 'v', a: [xx, s], b: [xx, c.o], w: c.o - s }); s = null; } } }
  return out.filter((m) => m.w >= 1);
}
// All filled intervals on a horizontal (horiz = true, at y = v) or vertical line (at x = v)
export function spansOf(contours, horiz, v) {
  const edges = edgesOf(contours); const out = []; let w = 0, s = null;
  for (const c of crossings(edges, horiz, v)) { const b = w; w += c.d; if (b === 0 && w !== 0) s = c.o; else if (b !== 0 && w === 0 && s !== null) { out.push([s, c.o]); s = null; } }
  return out;
}
// Typical stem widths like the Glyphs “Dimensions” palette, measured from H, O, n, o, t (only what exists)
// HV/OV/nV/oV = vertical stems (measured horizontally), HH/OH/oH/tH = horizontal strokes (measured vertically)
export function measureDimensions(get, m) {
  const r = {}; const w = (a) => Math.round(a[1] - a[0]);
  const mid = (P) => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const c of P) for (const q of c.pts) { x0 = Math.min(x0, q.a[0]); x1 = Math.max(x1, q.a[0]); y0 = Math.min(y0, q.a[1]); y1 = Math.max(y1, q.a[1]); } return { x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }; };
  const H = get('H'); if (H && H.length) { const b = mid(H); const s = spansOf(H, true, b.y0 + (b.y1 - b.y0) * 0.2); if (s.length) r.HV = w(s[0]); const v = spansOf(H, false, b.cx); const inner = v.filter((x) => x[0] > b.y0 + 5 && x[1] < b.y1 - 5); if (inner.length) r.HH = w(inner[0]); }
  const O = get('O'); if (O && O.length) { const b = mid(O); const s = spansOf(O, true, b.cy); if (s.length) r.OV = w(s[0]); const v = spansOf(O, false, b.cx); if (v.length) r.OH = w(v[0]); }
  const n = get('n'); if (n && n.length) { const b = mid(n); const s = spansOf(n, true, b.y0 + (b.y1 - b.y0) * 0.25); if (s.length) r.nV = w(s[0]); }
  const o = get('o'); if (o && o.length) { const b = mid(o); const s = spansOf(o, true, b.cy); if (s.length) r.oV = w(s[0]); const v = spansOf(o, false, b.cx); if (v.length) r.oH = w(v[0]); }
  const t = get('t'); if (t && t.length && m && m.xHeight) { const b = mid(t); for (let x = b.x1 - 4; x > b.cx; x -= 4) { const v = spansOf(t, false, x).filter((q) => q[1] > m.xHeight * 0.7 && q[0] < m.xHeight * 1.1); if (v.length) { r.tH = w(v[0]); break; } } }
  return r;
}
