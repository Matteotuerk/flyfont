// Ductus – Path › Other › Convert to Quadratic / Convert to Cubic (Handbuch).
// Quadratische (TrueType-)Kurven liegen im Modell exakt als angehobene Kubiken vor (Griffe bei 2/3), P.quad markiert den Pfad;
// in der .glyphs-Datei werden sie als „q“-Knoten mit einem Off-Curve-Punkt geschrieben.
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;
function cubicAt(s, t) { const u = 1 - t; return [0, 1].map((i) => u * u * u * s[0][i] + 3 * u * u * t * s[1][i] + 3 * u * t * t * s[2][i] + t * t * t * s[3][i]); }
function splitCubic(s, t) { const a = lerp(s[0], s[1], t), b = lerp(s[1], s[2], t), c = lerp(s[2], s[3], t), d = lerp(a, b, t), e = lerp(b, c, t), f = lerp(d, e, t); return [[s[0], a, d, f], [f, e, c, s[3]]]; }
function quadAt(p0, q, p1, t) { const u = 1 - t; return [0, 1].map((i) => u * u * p0[i] + 2 * u * t * q[i] + t * t * p1[i]); }
// Kontrollpunkt der Quadratik zu einem Kubik-Stück: Schnitt der Tangenten, sonst Mittel der beiden Schätzungen
function quadCtl(s) {
  const d0 = [s[1][0] - s[0][0], s[1][1] - s[0][1]], d1 = [s[3][0] - s[2][0], s[3][1] - s[2][1]]; const den = d0[0] * d1[1] - d0[1] * d1[0];
  const avg = [(3 * (s[1][0] + s[2][0]) - s[0][0] - s[3][0]) / 4, (3 * (s[1][1] + s[2][1]) - s[0][1] - s[3][1]) / 4];
  if (Math.abs(den) < 1e-9) return avg;
  const t = ((s[3][0] - s[0][0]) * d1[1] - (s[3][1] - s[0][1]) * d1[0]) / den; const x = [s[0][0] + d0[0] * t, s[0][1] + d0[1] * t];
  return t > 0 && Math.hypot(x[0] - avg[0], x[1] - avg[1]) < Math.hypot(s[3][0] - s[0][0], s[3][1] - s[0][1]) ? x : avg;
}
function err(s, p0, q, p1) { let m = 0; for (let k = 1; k < 16; k++) { const t = k / 16; const a = cubicAt(s, t), b = quadAt(p0, q, p1, t); m = Math.max(m, Math.hypot(a[0] - b[0], a[1] - b[1])); } return m; }
// Kubik in n gleiche Stücke, je eine Quadratik; null wenn der Fehler zu groß ist (tol < 0: immer)
function quadsN(s, n, tol) { const out = []; let rest = s;
  for (let i = 0; i < n; i++) { const piece = i === n - 1 ? [rest] : splitCubic(rest, 1 / (n - i)); const c = piece[0]; if (i < n - 1) rest = piece[1]; const q = quadCtl(c); if (tol >= 0 && err(c, c[0], q, c[3]) > tol) return null; out.push([c[0], q, c[3]]); }
  return out; }
export function quadCount(s, tol = 1) { for (let n = 1; n <= 16; n++) if (quadsN(s, n, tol)) return n; return 16; }
// Kubik → Liste von Quadratiken [p0, q, p1] (Fehler ≤ tol Einheiten)
export function cubicToQuads(s, tol = 1) {
  for (let n = 1; n <= 16; n++) { const out = []; let rest = s, okAll = true;
    for (let i = 0; i < n; i++) { const piece = i === n - 1 ? rest : splitCubic(rest, 1 / (n - i)); const c = i === n - 1 ? rest : piece[0]; if (i < n - 1) rest = piece[1];
      const q = quadCtl(c); if (err(c, c[0], q, c[3]) > tol) { okAll = false; break; } out.push([c[0], q, c[3]]); }
    if (okAll) return out; }
  return [[s[0], lerp(s[0], s[3], 0.5), s[3]]];
}
const elevL = (q, p1) => lerp(p1, q, 2 / 3), elevR = (p0, q) => lerp(p0, q, 2 / 3);
// Ist das Kubik-Segment eine angehobene Quadratik? → Kontrollpunkt, sonst null
export function quadOfSeg(p0, c1, c2, p1) {
  if (same(c1, p0) && same(c2, p1)) return null;
  const a = [p0[0] + (c1[0] - p0[0]) * 1.5, p0[1] + (c1[1] - p0[1]) * 1.5], b = [p1[0] + (c2[0] - p1[0]) * 1.5, p1[1] + (c2[1] - p1[1]) * 1.5];
  return Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02 ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : null;
}
const r2 = (v) => Math.round(v * 100) / 100;
export function pathToQuadratic(P, tol = 1, counts = null) {
  const n = P.pts.length; const segN = P.closed ? n : n - 1; const out = [];
  for (let i = 0; i < n; i++) out.push({ ...P.pts[i], a: P.pts[i].a.slice(), l: P.pts[i].l.slice(), r: P.pts[i].r.slice() });
  const res = []; for (let i = 0; i < n; i++) res.push(out[i]);
  const ins = []; // [nach Index, neue Punkte]
  for (let i = 0; i < segN; i++) {
    const p = out[i], q = out[(i + 1) % n]; const s = [p.a, p.r, q.l, q.a]; if (!counts && same(s[1], s[0]) && same(s[2], s[3])) continue;
    if (counts ? !counts[i] : quadOfSeg(...s)) continue;
    const qs = counts ? quadsN(s, counts[i], -1) : cubicToQuads(s, tol); const mids = [];
    qs.forEach(([a, c, b], k) => { if (k === 0) p.r = elevR(a, c).map(r2); else mids[mids.length - 1].r = elevR(a, c).map(r2);
      if (k === qs.length - 1) q.l = elevL(c, b).map(r2); else { const m = { a: b.map(r2), l: elevL(c, b).map(r2), r: b.map(r2), smooth: true }; mids.push(m); } });
    if (mids.length) ins.push([i, mids]);
  }
  for (let j = ins.length - 1; j >= 0; j--) res.splice(ins[j][0] + 1, 0, ...ins[j][1]);
  const Q = { ...P, pts: res, quad: true }; return Q;
}
export function pathToCubic(P) { const Q = { ...P }; delete Q.quad; return Q; }
// Griff gehört zu einer quadratischen Kurve? (dann zeigt die Bearbeitung statt zwei Griffen einen Off-Curve-Punkt)
export function quadSegAt(P, i) { const n = P.pts.length; if (!P.quad || (!P.closed && i >= n - 1)) return null; const p = P.pts[i], q = P.pts[(i + 1) % n]; return quadOfSeg(p.a, p.r, q.l, q.a); }
export function quadHidden(P, i, s) { if (!P.quad) return false; const n = P.pts.length; return !!(s === 'r' ? quadSegAt(P, i) : quadSegAt(P, (i - 1 + n) % n) && (P.closed || i > 0)); }
export function setQuadCtl(P, i, c) { const n = P.pts.length, p = P.pts[i], q = P.pts[(i + 1) % n]; p.r = lerp(p.a, c, 2 / 3).map(r2); q.l = lerp(q.a, c, 2 / 3).map(r2); }
// mehrere kompatible Pfade (Master) gemeinsam umrechnen: je Segment gleich viele Quadratiken → bleiben kompatibel
export function pathsToQuadratic(Ps, tol = 1) {
  const P0 = Ps[0]; const n = P0.pts.length, segN = P0.closed ? n : n - 1; const counts = [];
  const segs = (X, i) => { const a = X.pts[i], b = X.pts[(i + 1) % n]; return [a.a, a.r, b.l, b.a]; };
  const isCubic = (s) => !(same(s[1], s[0]) && same(s[2], s[3])) && !quadOfSeg(...s);
  for (let i = 0; i < segN; i++) { const ss = Ps.map((X) => segs(X, i)); counts.push(ss.some(isCubic) ? Math.max(...ss.map((s) => quadCount(s, tol))) : 0); }
  return Ps.map((P) => pathToQuadratic(P, tol, counts));
}
