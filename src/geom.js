// Flyfont – Geometrie-Helfer für das Bearbeiten
import { bezPt } from './model.js';

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const mul = (a, k) => [a[0] * k, a[1] * k];
export const len = (v) => Math.hypot(v[0], v[1]);
export const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const same = (a, b, e = 0.001) => Math.abs(a[0] - b[0]) < e && Math.abs(a[1] - b[1]) < e;
export const round = (v, g = 1) => (g > 0 ? Math.round(v / g) * g : v);

export function segOf(P, i) { const n = P.pts.length, p = P.pts[i], q = P.pts[(i + 1) % n]; return [p.a, p.r, q.l, q.a]; }
export function segCount(P) { return P.closed ? P.pts.length : Math.max(0, P.pts.length - 1); }
export function isLine(s) { return same(s[0], s[1]) && same(s[2], s[3]); }

// Nächster Punkt auf einer Kurve: { t, d, pt }
export function nearestOnSeg(s, p) {
  let best = { t: 0, d: Infinity, pt: s[0] };
  const N = isLine(s) ? 1 : 40;
  if (N === 1) {
    const v = sub(s[3], s[0]), l2 = v[0] * v[0] + v[1] * v[1]; const t = l2 ? Math.max(0, Math.min(1, ((p[0] - s[0][0]) * v[0] + (p[1] - s[0][1]) * v[1]) / l2)) : 0;
    const pt = lerp(s[0], s[3], t); return { t, d: len(sub(pt, p)), pt };
  }
  for (let k = 0; k <= N; k++) { const t = k / N, pt = bezPt(...s, t), d = len(sub(pt, p)); if (d < best.d) best = { t, d, pt }; }
  // Verfeinern
  let lo = Math.max(0, best.t - 1 / N), hi = Math.min(1, best.t + 1 / N);
  for (let it = 0; it < 20; it++) {
    const t1 = lo + (hi - lo) / 3, t2 = hi - (hi - lo) / 3;
    const d1 = len(sub(bezPt(...s, t1), p)), d2 = len(sub(bezPt(...s, t2), p));
    if (d1 < d2) hi = t2; else lo = t1;
  }
  const t = (lo + hi) / 2, pt = bezPt(...s, t); return { t, d: len(sub(pt, p)), pt };
}

// Knoten in eine Kurve einfügen (de Casteljau), Form bleibt gleich
export function insertNode(P, i, t) {
  const n = P.pts.length, p = P.pts[i], q = P.pts[(i + 1) % n];
  const s = [p.a, p.r, q.l, q.a];
  if (isLine(s)) { const a = lerp(p.a, q.a, t); P.pts.splice(i + 1, 0, { a, l: a.slice(), r: a.slice(), smooth: false }); return i + 1; }
  const a = lerp(s[0], s[1], t), b = lerp(s[1], s[2], t), c = lerp(s[2], s[3], t), d = lerp(a, b, t), e = lerp(b, c, t), f = lerp(d, e, t);
  p.r = a; q.l = c;
  P.pts.splice(i + 1, 0, { a: f, l: d, r: e, smooth: true });
  return i + 1;
}

// Knoten löschen und die Form so gut es geht erhalten (Griffe der Nachbarn verlängern)
export function deleteNode(P, k) {
  const n = P.pts.length; if (n <= 1) { P.pts.splice(k, 1); return; }
  const prev = P.pts[(k - 1 + n) % n], cur = P.pts[k], next = P.pts[(k + 1) % n];
  const curveIn = !same(prev.r, prev.a) || !same(cur.l, cur.a), curveOut = !same(cur.r, cur.a) || !same(next.l, next.a);
  if ((curveIn || curveOut) && (P.closed || (k > 0 && k < n - 1))) {
    // Neue Kurve prev → next annähern: Griffe in alter Richtung, Länge so dass der Mittelpunkt etwa trifft
    const dirA = same(prev.r, prev.a) ? sub(cur.a, prev.a) : sub(prev.r, prev.a);
    const dirB = same(next.l, next.a) ? sub(cur.a, next.a) : sub(next.l, next.a);
    const samples = []; for (const s of [[prev.a, prev.r, cur.l, cur.a], [cur.a, cur.r, next.l, next.a]]) for (let j = 1; j < 8; j++) samples.push(bezPt(...s, j / 8));
    let best = null;
    const la = len(dirA) || 1, lb = len(dirB) || 1; const ua = mul(dirA, 1 / la), ub = mul(dirB, 1 / lb);
    const chord = len(sub(next.a, prev.a));
    for (let i = 1; i <= 30; i++) for (let j = 1; j <= 30; j++) {
      const h1 = add(prev.a, mul(ua, chord * i / 30)), h2 = add(next.a, mul(ub, chord * j / 30));
      let err = 0; for (const sp of samples) { let m = Infinity; for (let s = 0; s <= 16; s++) { const d = len(sub(bezPt(prev.a, h1, h2, next.a, s / 16), sp)); if (d < m) m = d; } err += m; }
      if (!best || err < best.err) best = { err, h1, h2 };
    }
    prev.r = best.h1; next.l = best.h2;
  }
  P.pts.splice(k, 1);
}

// Pfad als Canvas-Pfad
export function tracePath(ctx, P, T) {
  const n = P.pts.length; if (!n) return;
  const a0 = T(P.pts[0].a); ctx.moveTo(a0[0], a0[1]);
  const segs = P.closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p = P.pts[i], q = P.pts[(i + 1) % n];
    if (same(p.r, p.a) && same(q.l, q.a)) { const b = T(q.a); ctx.lineTo(b[0], b[1]); }
    else { const c1 = T(p.r), c2 = T(q.l), b = T(q.a); ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], b[0], b[1]); }
  }
  if (P.closed) ctx.closePath();
}

// Fläche mit Vorzeichen (Richtung): > 0 = gegen den Uhrzeigersinn
export function signedArea(P) {
  let A = 0; const n = P.pts.length;
  for (let i = 0; i < n; i++) { const s = segOf(P, i); for (let k = 0; k < 8; k++) { const p = bezPt(...s, k / 8), q = bezPt(...s, (k + 1) / 8); A += p[0] * q[1] - q[0] * p[1]; } }
  return A / 2;
}

// Besondere Stellen einer Kurve: Extrempunkte (waagrecht/senkrecht) und Wendepunkte, t in (0,1)
export function specialTs(s) {
  if (isLine(s)) return [];
  const out = []; const ok = (t) => t > 0.005 && t < 0.995 && out.push(t);
  const roots = (a, b, c) => { if (Math.abs(a) < 1e-9) { if (Math.abs(b) > 1e-9) ok(-c / b); return; } const D = b * b - 4 * a * c; if (D < 0) return; const r = Math.sqrt(D); ok((-b + r) / (2 * a)); ok((-b - r) / (2 * a)); };
  for (const k of [0, 1]) { const p0 = s[0][k], p1 = s[1][k], p2 = s[2][k], p3 = s[3][k]; roots(3 * (-p0 + 3 * p1 - 3 * p2 + p3), 6 * (p0 - 2 * p1 + p2), 3 * (p1 - p0)); }
  // Wendepunkte: Kreuzprodukt von B' und B'' = 0
  const a = sub(s[1], s[0]), b = sub(s[2], s[1]), c = sub(s[3], s[2]);
  const A = add(sub(a, mul(b, 2)), c), B = sub(b, a), C = a; // B'(t)/3 = C + 2tB + t²A
  const cr = (u, v) => u[0] * v[1] - u[1] * v[0];
  roots(cr(B, A), cr(C, A), cr(C, B));
  return out.sort((x, y) => x - y);
}
// Gerade in Kurve umwandeln: Griffe auf 1/3 und 2/3, mit ortho: waagrecht/senkrecht
export function lineToCurve(P, i, ortho) {
  const n = P.pts.length, p = P.pts[i], q = P.pts[(i + 1) % n]; const d = sub(q.a, p.a);
  if (ortho) { if (Math.abs(d[0]) >= Math.abs(d[1])) { p.r = [p.a[0] + d[0] * 0.55, p.a[1]]; q.l = [q.a[0], q.a[1] - d[1] * 0.55]; } else { p.r = [p.a[0], p.a[1] + d[1] * 0.55]; q.l = [q.a[0] - d[0] * 0.55, q.a[1]]; } }
  else { p.r = lerp(p.a, q.a, 1 / 3); q.l = lerp(p.a, q.a, 2 / 3); }
  p.r = p.r.map(Math.round); q.l = q.l.map(Math.round);
}
