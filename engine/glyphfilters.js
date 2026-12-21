// Filter für Glyphen-Ebenen (Menü „Filter“): Round Corners, Roughen, Hatch Outline, Extrude, Rounded Font, Shape Order,
// dazu Pfad-Befehle Harmonize und Cursivy. Reine Geometrie, ohne Oberfläche.
// Pfadform wie in Ductus: { closed, pts: [{ a:[x,y], l:[x,y], r:[x,y], smooth }] } (absolute Koordinaten)
import { removeOverlap, intersectContours, subtractContours, uniteContours } from './overlap.js';
import { strokeContour } from './stroke.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const len = (v) => Math.hypot(v[0], v[1]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const norm = (v) => { const l = len(v); return l < 1e-9 ? [0, 0] : [v[0] / l, v[1] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const same = (a, b, e = 0.01) => Math.abs(a[0] - b[0]) < e && Math.abs(a[1] - b[1]) < e;
const r2 = (v) => [Math.round(v[0] * 100) / 100, Math.round(v[1] * 100) / 100];
const node = (a, l, r, smooth) => ({ a: a.slice(), l: (l || a).slice(), r: (r || a).slice(), smooth: !!smooth });
export const copyPath = (P) => ({ ...P, pts: P.pts.map((q) => ({ ...q, a: q.a.slice(), l: (q.l || q.a).slice(), r: (q.r || q.a).slice() })) });

function bez(s, t) { const u = 1 - t; return [u * u * u * s[0][0] + 3 * u * u * t * s[1][0] + 3 * u * t * t * s[2][0] + t * t * t * s[3][0], u * u * u * s[0][1] + 3 * u * u * t * s[1][1] + 3 * u * t * t * s[2][1] + t * t * t * s[3][1]]; }
function splitAt(s, t) { const a = lerp(s[0], s[1], t), b = lerp(s[1], s[2], t), c = lerp(s[2], s[3], t), d = lerp(a, b, t), e = lerp(b, c, t), f = lerp(d, e, t); return [[s[0], a, d, f], [f, e, c, s[3]]]; }
// Teilkurve zwischen t0 und t1
function subCurve(s, t0, t1) { if (isLineSeg(s)) { const a = lerp(s[0], s[3], t0), b = lerp(s[0], s[3], t1); return [a, a.slice(), b, b.slice()]; } if (t1 < 1 - 1e-9) s = splitAt(s, t1)[0]; if (t0 > 1e-9) s = splitAt(s, t0 / Math.max(1e-9, t1))[1]; return s; }
const segOf = (P, i) => { const n = P.pts.length, p = P.pts[i], q = P.pts[(i + 1) % n]; return [p.a, p.r || p.a, q.l || q.a, q.a]; };
const segCount = (P) => (P.closed ? P.pts.length : Math.max(0, P.pts.length - 1));
const isLineSeg = (s) => same(s[0], s[1]) && same(s[2], s[3]);
function arcLen(s, N = 48) { let L = 0, prev = s[0]; for (let k = 1; k <= N; k++) { const p = bez(s, k / N); L += len(sub(p, prev)); prev = p; } return L; }
// Parameter t in Bogenlänge d vom Anfang (fromEnd: vom Ende)
function tAt(s, d, fromEnd) {
  if (isLineSeg(s)) { const L = len(sub(s[3], s[0])) || 1; const t = Math.min(1, d / L); return fromEnd ? 1 - t : t; }
  const N = 160; let acc = 0, prev = bez(s, fromEnd ? 1 : 0);
  for (let i = 1; i <= N; i++) { const t = fromEnd ? 1 - i / N : i / N, p = bez(s, t); const dl = len(sub(p, prev)); if (acc + dl >= d) { const f = dl > 0 ? (d - acc) / dl : 0; return fromEnd ? 1 - (i - 1 + f) / N : (i - 1 + f) / N; } acc += dl; prev = p; }
  return fromEnd ? 0 : 1;
}
function tangentIn(s) { let d = sub(s[3], s[2]); if (len(d) < 1e-6) d = sub(s[3], s[1]); if (len(d) < 1e-6) d = sub(s[3], s[0]); return norm(d); }
function tangentOut(s) { let d = sub(s[1], s[0]); if (len(d) < 1e-6) d = sub(s[2], s[0]); if (len(d) < 1e-6) d = sub(s[3], s[0]); return norm(d); }
export function signedArea(P) { // Näherung über abgetastete Kurven; > 0 = gegen den Uhrzeigersinn (y nach oben)
  let A = 0; const n = segCount(P); const pts = [];
  for (let i = 0; i < n; i++) { const s = segOf(P, i); const k = isLineSeg(s) ? 1 : 8; for (let j = 0; j < k; j++) pts.push(bez(s, j / k)); }
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; A += a[0] * b[1] - b[0] * a[1]; }
  return A / 2;
}

// ---------------- Round Corners ----------------
// radius > 0: äußere (konvexe) Ecken, radius < 0: innere (konkave) Ecken. only: Set von Punkt-Indizes je Pfad ([ci] → Set(i)) oder null = alle Ecken.
// visual: optische Korrektur – spitze Ecken bekommen eine längere Rundung, stumpfe eine kürzere, damit sie gleich rund wirken.
export function roundCornersPath(P, radius, opts = {}) {
  const n = P.pts.length; if (n < 2 || !radius) return { path: copyPath(P), done: 0 };
  const R = Math.abs(radius), inner = radius < 0, ori = P.closed ? Math.sign(signedArea(P)) || 1 : 0;
  const cutIn = new Array(n).fill(0), cutOut = new Array(n).fill(0), hl = new Array(n).fill(0), round = new Array(n).fill(false);
  const nseg = segCount(P), segLen = []; for (let i = 0; i < nseg; i++) segLen.push(arcLen(segOf(P, i)));
  for (let i = 0; i < n; i++) {
    if (!P.closed && (i === 0 || i === n - 1)) continue;
    if (opts.only && !opts.only.has(i)) continue;
    const q = P.pts[i]; if (q.smooth) continue;
    const sIn = segOf(P, (i - 1 + n) % n), sOut = segOf(P, i);
    const u = tangentIn(sIn), v = tangentOut(sOut); const cr = cross(u, v);
    if (Math.abs(cr) < 0.02 && dot(u, v) > 0) continue; // keine echte Ecke
    if (P.closed && !opts.only) { const convex = cr * ori > 0; if (convex === inner) continue; } // nur äußere bzw. nur innere Ecken
    const theta = Math.acos(Math.max(-1, Math.min(1, -dot(u, v)))); // Innenwinkel 0..π
    let d = R; if (opts.visual) d = Math.min(R * 4, R / Math.max(0.05, Math.tan(theta / 2)));
    const maxIn = segLen[(i - 1 + n) % n] * 0.5, maxOut = segLen[i] * 0.5; const dd = Math.max(0.5, Math.min(d, maxIn, maxOut));
    cutIn[i] = dd; cutOut[i] = dd; round[i] = true;
    // Griff-Länge für Kreisbogen: k = 4/3·tan(φ/4)·r, φ = π − θ, r = d·tan(θ/2)
    const phi = Math.PI - theta, rr = dd * Math.tan(theta / 2); hl[i] = Math.min(dd, (4 / 3) * Math.tan(phi / 4) * rr);
  }
  if (!round.some(Boolean)) return { path: copyPath(P), done: 0 };
  // Teilstücke der Segmente nach den Schnitten
  const segs = []; for (let i = 0; i < nseg; i++) { const s = segOf(P, i), j = (i + 1) % n; const t0 = round[i] ? tAt(s, cutOut[i], false) : 0, t1 = round[j] ? tAt(s, cutIn[j], true) : 1; segs.push(subCurve(s, t0, Math.max(t0 + 1e-6, t1))); }
  const out = []; // pro Original-Knoten 1 oder 2 neue Knoten
  for (let i = 0; i < n; i++) {
    const q = P.pts[i], prev = P.closed || i > 0 ? segs[(i - 1 + n) % n] : null, next = P.closed || i < n - 1 ? segs[i] : null;
    if (!round[i]) { out.push({ a: q.a.slice(), l: prev ? prev[2].slice() : (q.l || q.a).slice(), r: next ? next[1].slice() : (q.r || q.a).slice(), smooth: !!q.smooth }); continue; }
    const A = prev[3], B = next[0]; const u = tangentIn(prev), v = tangentOut(next);
    out.push({ a: A.slice(), l: prev[2].slice(), r: add(A, mul(u, hl[i])), smooth: !isLineSeg(prev) || true });
    out.push({ a: B.slice(), l: sub(B, mul(v, hl[i])), r: next[1].slice(), smooth: true });
  }
  // Knoten an Geraden: Griff zur Geraden zeigt auf sich selbst → glatt nur, wenn beide Seiten Griffe haben (wie Glyphs: Gerade–Kurve-Übergang ist glatt)
  for (const o of out) { o.a = r2(o.a); o.l = r2(o.l); o.r = r2(o.r); }
  return { path: { ...P, pts: out }, done: round.filter(Boolean).length };
}

// ---------------- Roughen ----------------
// Kontur in kurze gerade Stücke (Segment Length) zerlegen, jeden Punkt zufällig waagrecht (h) / senkrecht (v) verschieben, um angle gedreht.
export function roughenPath(P, segLength = 20, h = 6, v = 6, angle = 0, seed = 1) {
  let s = (seed >>> 0) || 1; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 * 2 - 1; };
  const a = (angle * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  const out = [], n = segCount(P), step = Math.max(2, +segLength || 20);
  for (let i = 0; i < n; i++) {
    const S = segOf(P, i), N = 64; let L = 0, prev = S[0]; const samples = [[0, S[0]]];
    for (let k = 1; k <= N; k++) { const p = bez(S, k / N); L += len(sub(p, prev)); prev = p; samples.push([L, p]); }
    const steps = Math.max(1, Math.round(L / step));
    for (let k = 0; k < steps; k++) {
      const target = (k / steps) * L; let j = samples.findIndex((x) => x[0] >= target); if (j < 0) j = samples.length - 1;
      let p = samples[j][1]; if (j > 0) { const [L0, p0] = samples[j - 1], [L1, p1] = samples[j]; p = lerp(p0, p1, L1 > L0 ? (target - L0) / (L1 - L0) : 0); }
      const fixed = !P.closed && i === 0 && k === 0;
      if (!fixed) { const dx = rnd() * h, dy = rnd() * v; p = [p[0] + dx * ca - dy * sa, p[1] + dx * sa + dy * ca]; }
      out.push(node(r2(p)));
    }
  }
  if (!P.closed) out.push(node(P.pts[P.pts.length - 1].a));
  return { ...P, pts: out };
}

// ---------------- Hatch Outline ----------------
const bboxOf = (paths) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const P of paths) for (const q of P.pts) for (const v of [q.a, q.l || q.a, q.r || q.a]) { x0 = Math.min(x0, v[0]); y0 = Math.min(y0, v[1]); x1 = Math.max(x1, v[0]); y1 = Math.max(y1, v[1]); } return [x0, y0, x1, y1]; };
const poly = (pts) => ({ pts: pts.map((a) => node(a)) });
const toC = (paths) => paths.map((P) => ({ pts: P.pts.map((q) => ({ a: q.a, l: q.l || q.a, r: q.r || q.a })) }));
const fromC = (list) => list.map((c) => smoothen({ closed: true, pts: c.pts.map((q) => ({ a: r2(q.a), l: r2(q.l), r: r2(q.r), smooth: false })) }));
// glatt = Kurve läuft ohne Knick durch den Punkt (auch Übergang Gerade–Kurve)
export function smoothen(P) { const n = P.pts.length; P.pts.forEach((q, i) => { if (!P.closed && (i === 0 || i === n - 1)) { q.smooth = false; return; }
  const u = tangentIn(segOf(P, (i - 1 + n) % n)), v = tangentOut(segOf(P, i)); const curve = !same(q.l, q.a) || !same(q.r, q.a);
  q.smooth = curve && Math.abs(cross(u, v)) < 0.02 && dot(u, v) > 0; }); return P; }
// Richtung korrigieren: äußere Konturen gegen den Uhrzeigersinn, Punzen im Uhrzeigersinn (Tiefe = Anzahl umschließender Konturen)
export function fixDirection(paths) {
  const closed = paths.filter((P) => P.closed && P.pts.length > 1);
  const probe = (P) => P.pts[0].a; const polyOf = (P) => { const pts = []; for (let i = 0; i < segCount(P); i++) { const s = segOf(P, i); const k = isLineSeg(s) ? 1 : 10; for (let j = 0; j < k; j++) pts.push(bez(s, j / k)); } return pts; };
  const inside = (pt, pl) => { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const a = pl[i], b = pl[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const polys = closed.map(polyOf);
  return paths.map((P) => {
    const k = closed.indexOf(P); if (k < 0) return copyPath(P);
    const depth = polys.filter((pl, j) => j !== k && inside(probe(P), pl)).length; const want = depth % 2 === 0 ? 1 : -1;
    return Math.sign(signedArea(P)) === want ? copyPath(P) : reversePath(P);
  });
}
export function reversePath(P) { const pts = P.pts.slice().reverse().map((q) => ({ ...q, a: q.a.slice(), l: (q.r || q.a).slice(), r: (q.l || q.a).slice() })); if (P.closed && pts.length) pts.unshift(pts.pop()); return { ...P, pts }; }
export function hatchOutline(paths, o = {}) {
  const step = Math.max(2, +o.step || 40), width = Math.max(0.5, +o.width || 16), angle = o.angle == null || o.angle === '' ? 45 : +o.angle;
  const closed = fixDirection(paths.filter((P) => P.closed)); if (!closed.length) return paths.map(copyPath);
  const [x0, y0, x1, y1] = bboxOf(closed); const ox = o.ox == null || o.ox === '' ? 0 : +o.ox, oy = o.oy == null || o.oy === '' ? 0 : +o.oy;
  const R = Math.hypot(Math.max(Math.abs(x0 - ox), Math.abs(x1 - ox)), Math.max(Math.abs(y0 - oy), Math.abs(y1 - oy))) + step;
  const a = (angle * Math.PI) / 180, d = [Math.cos(a), Math.sin(a)], nr = [-d[1], d[0]], bars = [];
  for (let k = -Math.ceil(R / step); k <= Math.ceil(R / step); k++) {
    const off = k * step, c0 = [ox + nr[0] * (off - width / 2), oy + nr[1] * (off - width / 2)], c1 = [ox + nr[0] * (off + width / 2), oy + nr[1] * (off + width / 2)];
    bars.push(poly([add(c0, mul(d, -R)), add(c0, mul(d, R)), add(c1, mul(d, R)), add(c1, mul(d, -R))]));
  }
  if (o.offsetPath === false || o.offsetPath === 0) { // „Offset Path“ aus (wie Glyphs): offene Schraffur-Linien statt Flächen
    const segs = []; for (const P of closed) { const n = P.pts.length; for (let i = 0; i < n; i++) { const A = P.pts[i], B = P.pts[(i + 1) % n]; const ctl = [A.a, A.r || A.a, B.l || B.a, B.a]; let prev = A.a;
      for (let k = 1; k <= 24; k++) { const t = k / 24, u = 1 - t; const q = [0, 1].map((j) => u * u * u * ctl[0][j] + 3 * u * u * t * ctl[1][j] + 3 * u * t * t * ctl[2][j] + t * t * t * ctl[3][j]); segs.push([prev, q]); prev = q; } } }
    const lines = [];
    for (let k = -Math.ceil(R / step); k <= Math.ceil(R / step); k++) { const c = [ox + nr[0] * k * step, oy + nr[1] * k * step]; const ts = [];
      for (const [p, q] of segs) { const e = [q[0] - p[0], q[1] - p[1]]; const den = d[0] * e[1] - d[1] * e[0]; if (Math.abs(den) < 1e-12) continue; const w = [p[0] - c[0], p[1] - c[1]]; const t = (w[0] * e[1] - w[1] * e[0]) / den, s2 = (w[0] * d[1] - w[1] * d[0]) / den; if (s2 >= 0 && s2 < 1) ts.push(t); }
      ts.sort((x, y) => x - y); for (let i = 0; i + 1 < ts.length; i += 2) { if (ts[i + 1] - ts[i] < 0.5) continue; const P0 = add(c, mul(d, ts[i])), P1 = add(c, mul(d, ts[i + 1])); lines.push({ closed: false, pts: [P0, P1].map((x) => ({ a: x.map((v) => Math.round(v * 100) / 100), l: null, r: null, smooth: false })) }); } }
    for (const L of lines) for (const q of L.pts) { q.l = q.a.slice(); q.r = q.a.slice(); }
    return lines.concat(paths.filter((P) => !P.closed).map(copyPath));
  }
  let res = intersectContours(toC(closed), bars);
  if (+o.outline > 0) { // Umriss als Rand stehen lassen (Breite outline)
    const ring = []; for (const P of closed) ring.push(...strokeContour(P.pts, true, { width: 2 * +o.outline, height: 2 * +o.outline, pos: 0, join: 0 }));
    const inRing = intersectContours(toC(closed), ring.map((c) => ({ pts: c.pts })));
    res = removeOverlap(res.concat(inRing));
  }
  return fromC(res).concat(paths.filter((P) => !P.closed).map(copyPath));
}

// ---------------- Extrude ----------------
export function extrude(paths, o = {}) {
  const dist = +o.offset || 0, angle = o.angle == null || o.angle === '' ? -45 : +o.angle;
  const closed = fixDirection(paths.filter((P) => P.closed)); if (!closed.length || !dist) return paths.map(copyPath);
  const a = (angle * Math.PI) / 180, v = [Math.cos(a) * dist, Math.sin(a) * dist], parts = [];
  for (const P of closed) {
    parts.push({ closed: true, pts: P.pts.map((q) => ({ a: add(q.a, v), l: add(q.l || q.a, v), r: add(q.r || q.a, v), smooth: q.smooth })) });
    const n = P.pts.length, flat = [];
    for (let i = 0; i < n; i++) { const s = segOf(P, i), steps = isLineSeg(s) ? 1 : 16; for (let k = 0; k < steps; k++) flat.push(bez(s, k / steps)); }
    for (let i = 0; i < flat.length; i++) { const p0 = flat[i], p1 = flat[(i + 1) % flat.length]; if (len(sub(p1, p0)) < 0.01) continue; const q = poly([p0, p1, add(p1, v), add(p0, v)]); q.closed = true; parts.push(Math.sign(signedArea(q)) < 0 ? reversePath(q) : q); }
  }
  // wie Glyphs: Vorderseite (Original) + Tiefe; ohne „Don't Subtract“ wird das Original aus der Tiefe ausgeschnitten (eigene, getrennte Form)
  const open = paths.filter((P) => !P.closed).map(copyPath); const front = closed.map(copyPath);
  if (o.removeOverlap === false) return front.concat(parts.map((P) => ({ closed: true, pts: P.pts.map((q) => node(r2(q.a), r2(q.l || q.a), r2(q.r || q.a), q.smooth)) }))).concat(open);
  const depth = removeOverlap(toC(parts)); const side = o.subtract === false ? depth : subtractContours(depth, toC(closed));
  return front.concat(fromC(side).map(tidy)).concat(open);
}
// Punkte auf einer Geraden zwischen zwei Geraden entfernen
export function tidy(P) {
  let pts = P.pts.slice(), changed = true;
  while (changed && pts.length > 3) { changed = false;
    for (let i = 0; i < pts.length; i++) { const p = pts[(i - 1 + pts.length) % pts.length], q = pts[i], r = pts[(i + 1) % pts.length];
      if (!same(p.r, p.a) || !same(q.l, q.a) || !same(q.r, q.a) || !same(r.l, r.a)) continue;
      const u = sub(q.a, p.a), w = sub(r.a, q.a); if (len(u) < 0.01 || (Math.abs(cross(norm(u), norm(w))) < 0.001 && dot(u, w) > 0)) { pts.splice(i, 1); changed = true; break; } } }
  return { ...P, pts };
}

// ---------------- Rounded Font ----------------
// alle Ecken rund: erst um r nach innen, dann mit runden Ecken wieder um r nach außen
export function roundedFont(paths, radius = 20) {
  const closed = fixDirection(paths.filter((P) => P.closed)); const R = Math.abs(+radius || 0); if (!closed.length || !R) return paths.map(copyPath);
  const band = []; for (const P of closed) band.push(...strokeContour(P.pts, true, { width: 2 * R, height: 2 * R, pos: 0, join: 0 }).map((c) => ({ pts: c.pts })));
  let inner = subtractContours(toC(closed), band); if (!inner.length) return paths.map(copyPath);
  let res = inner; const innerP = fixDirection(fromC(inner));
  for (const P of innerP) { const ring = strokeContour(P.pts, true, { width: 2 * R, height: 2 * R, pos: 0, join: 3 }).map((c) => ({ pts: c.pts })); if (ring.length) res = uniteContours(res, ring); }
  return fromC(res).concat(paths.filter((P) => !P.closed).map(copyPath));
}

// ---------------- Shape Order ----------------
// Reihenfolge der Pfade einer Ebene so umstellen, dass sie zur Referenz-Ebene passt (gleiche Punktzahl, nächster Mittelpunkt)
const centerOf = (P) => { const b = bboxOf([P]); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
export function matchOrder(ref, paths) {
  const used = new Set(), order = [];
  for (const R of ref) { let best = -1, bd = Infinity; paths.forEach((P, i) => { if (used.has(i)) return; const pen = P.pts.length === R.pts.length && P.closed === R.closed ? 0 : 1e6; const d = len(sub(centerOf(P), centerOf(R))) + pen; if (d < bd) { bd = d; best = i; } }); if (best >= 0) { used.add(best); order.push(best); } }
  paths.forEach((_, i) => { if (!used.has(i)) order.push(i); });
  return order;
}
// Startpunkt so legen, dass er zum Startpunkt der Referenz passt (nächster Knoten, gleiche Richtung)
export function matchStart(ref, P) {
  if (!P.closed || P.pts.length !== ref.pts.length) return copyPath(P);
  let Q = Math.sign(signedArea(P)) !== Math.sign(signedArea(ref)) ? reversePath(P) : copyPath(P);
  const c0 = centerOf(ref), c1 = centerOf(Q), rel = sub(ref.pts[0].a, c0); let best = 0, bd = Infinity;
  Q.pts.forEach((q, i) => { const d = len(sub(sub(q.a, c1), rel)); if (d < bd) { bd = d; best = i; } });
  return { ...Q, pts: Q.pts.slice(best).concat(Q.pts.slice(0, best)) };
}

// ---------------- Harmonize ----------------
// An glatten Kurven-Kurven-Knoten den Knoten auf der Griff-Geraden so verschieben, dass die Krümmung auf beiden Seiten gleich ist (G2),
// die Griffe bleiben stehen (Extrempunkte bleiben Extrempunkte). Formel nach dem Verhältnis der Dreiecksflächen.
export function harmonizePath(P, only) {
  const n = P.pts.length; let done = 0; const Q = copyPath(P);
  for (let i = 0; i < n; i++) {
    if (!P.closed && (i === 0 || i === n - 1)) continue; if (only && !only.has(i)) continue;
    const q = Q.pts[i]; if (!q.smooth || same(q.l, q.a) || same(q.r, q.a)) continue;
    const p = Q.pts[(i - 1 + n) % n], r = Q.pts[(i + 1) % n];
    const a0 = p.r, a1 = q.l, b1 = q.r, b0 = r.l; if (same(a0, p.a) || same(b0, r.a)) continue;
    // Schnittpunkt der äußeren Griffe a0→… und b0→… mit der Linie a1–b1
    const d = sub(b1, a1); const h1 = Math.abs(cross(d, sub(a0, a1))), h2 = Math.abs(cross(d, sub(b0, a1)));
    if (h1 < 1e-6 || h2 < 1e-6) continue; const k = Math.sqrt(h1 / h2); const t = k / (1 + k);
    const na = lerp(a1, b1, t); if (same(na, q.a, 0.05)) continue; q.a = r2(na); done++;
  }
  return { path: Q, done };
}
// Griffe auf gleiche Spannung bringen (Tunnify): beide Griffe eines Segments auf die mittlere Spannung
export function tunnifySeg(s) {
  const X = lineX(s[0], s[1], s[3], s[2]); if (!X) return null;
  const f1 = len(sub(s[1], s[0])) / Math.max(1e-6, len(sub(X, s[0]))), f2 = len(sub(s[2], s[3])) / Math.max(1e-6, len(sub(X, s[3]))); const f = (f1 + f2) / 2;
  return [s[0], lerp(s[0], X, f), lerp(s[3], X, f), s[3]];
}
function lineX(p1, p2, p3, p4) { const d1 = sub(p2, p1), d2 = sub(p4, p3); const den = cross(d1, d2); if (Math.abs(den) < 1e-9) return null; const t = cross(sub(p3, p1), d2) / den; return add(p1, mul(d1, t)); }

// ---------------- Cursivy ----------------
// Schrägstellen mit Kurvenkorrektur: Rundungen werden um ihren Mittelpunkt zusätzlich gedreht (wie eine geschriebene Kursive),
// Stämme bleiben gerade. angle in Grad, origin y (Standard halbe x-Höhe). strength 0..1 (Anteil der Drehung statt Scherung).
// stem (optional, Stammdicke des Masters): schmale Formen in Stammbreite drehen nicht mit, breite Rundungen voll (wie Glyphs, das die Stems nutzt).
export function cursivyPaths(paths, angle, oy = 0, strength = 0.5, stem = 0) {
  const t = Math.tan((angle * Math.PI) / 180);
  const shear = (p) => [p[0] + (p[1] - oy) * t, p[1]];
  return paths.map((P) => {
    const out = copyPath(P); let x0 = Infinity, x1 = -Infinity; for (const q of P.pts) { x0 = Math.min(x0, q.a[0]); x1 = Math.max(x1, q.a[0]); }
    const w = x1 - x0; const k = stem > 0 && w > 0 ? Math.max(0, Math.min(1, (w - 1.2 * stem) / (1.8 * stem))) : 1; const rot = Math.atan(t) * strength * k;
    out.pts.forEach((q, i) => {
      const o = P.pts[i]; const A = shear(o.a);
      // Griffe: waagrechte Griffe (an senkrechten Extrempunkten) zusätzlich drehen, damit die Rundung schräg „mitläuft“
      for (const k of ['l', 'r']) { const h = sub(o[k] || o.a, o.a); if (len(h) < 0.01) { out.pts[i][k] = A.slice(); continue; }
        const sh = [h[0] + h[1] * t, h[1]]; const horiz = Math.abs(h[1]) < Math.abs(h[0]) * 0.2; let v = sh;
        if (horiz) { const c = Math.cos(rot), s = Math.sin(rot); v = [sh[0] * c - sh[1] * s, sh[0] * s + sh[1] * c]; v = mul(v, 1 / Math.cos(rot)); }
        out.pts[i][k] = r2(add(A, v)); }
      out.pts[i].a = r2(A);
    });
    return out;
  });
}
