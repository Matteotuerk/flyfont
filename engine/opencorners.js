// Offene Ecken entfernen (wie Glyphs beim Export und glyphsLib „eraseOpenCorners“):
// Eine kurze Linie zwischen zwei sich kreuzenden Segmenten (offene Ecke) wird entfernt, die Segmente enden am Kreuzungspunkt.
// Konturen im Format {pts:[{a,l,r}]} (geschlossen).

const isLeft = (line, p) => (line[1][0] - line[0][0]) * (p[1] - line[0][1]) - (line[1][1] - line[0][1]) * (p[0] - line[0][0]) >= 0;

function splitAt(seg, t) {
  if (seg.length === 2) { const m = [seg[0][0] + (seg[1][0] - seg[0][0]) * t, seg[0][1] + (seg[1][1] - seg[0][1]) * t]; return [[seg[0], m], [m, seg[1]]]; }
  const L = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const [p0, p1, p2, p3] = seg; const a = L(p0, p1), b = L(p1, p2), c = L(p2, p3), d = L(a, b), e = L(b, c), f = L(d, e);
  return [[p0, a, d, f], [f, e, c, p3]];
}
const pointAt = (seg, t) => (seg.length === 2 ? [seg[0][0] + (seg[1][0] - seg[0][0]) * t, seg[0][1] + (seg[1][1] - seg[0][1]) * t] : (() => { const u = 1 - t, [p0, p1, p2, p3] = seg; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; })());

function lineLine(a, b) {
  const [p, p2] = a, [q, q2] = b; const r = [p2[0] - p[0], p2[1] - p[1]], s = [q2[0] - q[0], q2[1] - q[1]];
  const den = r[0] * s[1] - r[1] * s[0]; if (Math.abs(den) < 1e-12) return [];
  const qp = [q[0] - p[0], q[1] - p[1]];
  return [{ t1: (qp[0] * s[1] - qp[1] * s[0]) / den, t2: (qp[0] * r[1] - qp[1] * r[0]) / den }];
}
// reelle Nullstellen von a t^3 + b t^2 + c t + d
function cubicRoots(a, b, c, d) {
  const eps = 1e-12;
  if (Math.abs(a) < eps) { if (Math.abs(b) < eps) return Math.abs(c) < eps ? [] : [-d / c]; const D = c * c - 4 * b * d; if (D < 0) return []; const s = Math.sqrt(D); return [(-c + s) / (2 * b), (-c - s) / (2 * b)]; }
  const A = b / a, B = c / a, C = d / a; const Q = (A * A - 3 * B) / 9, R = (2 * A * A * A - 9 * A * B + 27 * C) / 54;
  const R2 = R * R, Q3 = Q * Q * Q;
  if (R2 < Q3) { const th = Math.acos(Math.max(-1, Math.min(1, R / Math.sqrt(Q3)))), m = -2 * Math.sqrt(Q); return [m * Math.cos(th / 3) - A / 3, m * Math.cos((th + 2 * Math.PI) / 3) - A / 3, m * Math.cos((th - 2 * Math.PI) / 3) - A / 3]; }
  const Aa = -Math.sign(R) * Math.cbrt(Math.abs(R) + Math.sqrt(R2 - Q3)), Bb = Aa === 0 ? 0 : Q / Aa;
  return [Aa + Bb - A / 3];
}
function curveLine(curve, line) {
  const [o, e] = line; const ang = Math.atan2(e[1] - o[1], e[0] - o[0]); const cs = Math.cos(-ang), sn = Math.sin(-ang);
  const ys = curve.map((p) => (p[0] - o[0]) * sn + (p[1] - o[1]) * cs);
  const [y0, y1, y2, y3] = ys;
  const a = -y0 + 3 * y1 - 3 * y2 + y3, b = 3 * y0 - 6 * y1 + 3 * y2, c = -3 * y0 + 3 * y1, d = y0;
  const len2 = (e[0] - o[0]) ** 2 + (e[1] - o[1]) ** 2; const out = [];
  for (const t of cubicRoots(a, b, c, d)) { if (t < -1e-9 || t > 1 + 1e-9) continue; const p = pointAt(curve, t); const s = ((p[0] - o[0]) * (e[0] - o[0]) + (p[1] - o[1]) * (e[1] - o[1])) / (len2 || 1); out.push({ t1: t, t2: s }); }
  return out.sort((x, y) => x.t1 - y.t1);
}
function bbox(seg) { const xs = seg.map((p) => p[0]), ys = seg.map((p) => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }
function curveCurve(c1, c2) {
  const out = [];
  const rec = (a, b, ta0, ta1, tb0, tb1, depth) => {
    const A = bbox(a), B = bbox(b);
    if (A[2] < B[0] || B[2] < A[0] || A[3] < B[1] || B[3] < A[1]) return;
    if (depth > 40 || (A[2] - A[0] + A[3] - A[1] < 1e-3 && B[2] - B[0] + B[3] - B[1] < 1e-3)) { const t1 = (ta0 + ta1) / 2, t2 = (tb0 + tb1) / 2; if (!out.some((x) => Math.abs(x.t1 - t1) < 1e-3)) out.push({ t1, t2 }); return; }
    const [a1, a2] = splitAt(a, 0.5), [b1, b2] = splitAt(b, 0.5), tam = (ta0 + ta1) / 2, tbm = (tb0 + tb1) / 2;
    rec(a1, b1, ta0, tam, tb0, tbm, depth + 1); rec(a1, b2, ta0, tam, tbm, tb1, depth + 1); rec(a2, b1, tam, ta1, tb0, tbm, depth + 1); rec(a2, b2, tam, ta1, tbm, tb1, depth + 1);
  };
  rec(c1, c2, 0, 1, 0, 1, 0);
  return out.sort((x, y) => x.t1 - y.t1);
}
function intersections(s1, s2) {
  if (s1.length === 2 && s2.length === 2) return lineLine(s1, s2);
  if (s1.length === 4 && s2.length === 2) return curveLine(s1, s2);
  if (s1.length === 2 && s2.length === 4) return curveLine(s2, s1).map((x) => ({ t1: x.t2, t2: x.t1 }));
  return curveCurve(s1, s2);
}
export function openCornerCrossing(prev, line, next) {
  const pt1 = prev[prev.length - 2], pt2 = next[1];
  if (isLeft(line, pt1) || isLeft(line, pt2)) return null;
  const its = intersections(prev, next).filter((i) => i.t1 >= 0 && i.t1 <= 1 && i.t2 >= 0 && i.t2 <= 1);
  if (!its.length) return null;
  const t1 = 1 - its[0].t1, t2 = its[0].t2;
  if (((t1 < 0.5 && t2 < 0.5) || (t1 < 0.3 && t2 < 0.99) || (t1 < 0.99 && t2 < 0.3)) && t1 > 0.001 && t2 > 0.001) return [its[0].t1, its[0].t2];
  return null;
}
const isCurve = (a, b) => a.r[0] !== a.a[0] || a.r[1] !== a.a[1] || b.l[0] !== b.a[0] || b.l[1] !== b.a[1];
// Gibt die Kontur ohne offene Ecken zurück (oder dieselbe, wenn keine da ist) und ob etwas geändert wurde
export function eraseOpenCorners(contour) {
  const p = contour.pts; if (!p || p.length < 3) return { contour, changed: false };
  let segs = p.map((a, i) => { const b = p[(i + 1) % p.length]; return isCurve(a, b) ? [a.a, a.r, b.l, b.a] : [a.a, b.a]; });
  let changed = false, ix = 0;
  while (segs.length > 2 && ix < segs.length) {
    const nx = (ix + 1) % segs.length, pv = (ix - 1 + segs.length) % segs.length;
    if (segs[ix].length !== 2) { ix++; continue; }
    const cr = openCornerCrossing(segs[pv], segs[ix], segs[nx]);
    if (cr) {
      segs[pv] = splitAt(segs[pv], cr[0])[0]; segs[nx] = splitAt(segs[nx], cr[1])[1];
      segs[nx] = [segs[pv][segs[pv].length - 1]].concat(segs[nx].slice(1));
      segs.splice(ix, 1); changed = true; ix = 0; continue;
    }
    ix++;
  }
  if (!changed) return { contour, changed };
  const pts = segs.map((s) => { const a = s[0].slice(); return { a, l: a.slice(), r: s.length === 4 ? s[1].slice() : a.slice() }; });
  segs.forEach((s, k) => { if (s.length === 4) pts[(k + 1) % pts.length].l = s[2].slice(); });
  return { contour: { ...contour, pts }, changed };
}

// Variante für UFO-Knotenlisten ({x, y, type}), Knoten-Objekte bleiben erhalten (für Eck-Komponenten)
export function eraseOpenCornersUfo(contour) {
  for (;;) {
    const n = contour.length; const on = contour.map((p, i) => (p.type ? i : -1)).filter((i) => i >= 0);
    if (on.length < 3) return;
    const segs = on.map((st, k) => { const en = on[(k + 1) % on.length]; const m = (en - st + n) % n || n; const idx = []; for (let i = 0; i <= m; i++) idx.push((st + i) % n); return idx; });
    const P = (seg) => seg.map((i) => [contour[i].x, contour[i].y]);
    let hit = false;
    for (let ix = 0; ix < segs.length; ix++) {
      const line = segs[ix]; if (contour[line[line.length - 1]].type !== 'line') continue;
      const prev = segs[(ix - 1 + segs.length) % segs.length], next = segs[(ix + 1) % segs.length];
      if (![2, 4].includes(prev.length) || ![2, 4].includes(next.length)) continue;
      const cr = openCornerCrossing(P(prev), P(line), P(next)); if (!cr) continue;
      const first = splitAt(P(prev), cr[0])[0], second = splitAt(P(next), cr[1])[1];
      prev.forEach((i, k) => { contour[i].x = first[k][0]; contour[i].y = first[k][1]; });
      next.slice(1).forEach((i, k) => { contour[i].x = second[k + 1][0]; contour[i].y = second[k + 1][1]; });
      contour.splice(line[line.length - 1], 1); hit = true; break;
    }
    if (!hit) return;
  }
}
