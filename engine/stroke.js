// Konturen (Strokes) wie in Glyphs 3 in Flächen umwandeln: Pfade mit strokeWidth/strokeHeight (elliptischer Stift),
// strokePos (Lage der Kontur zum Pfad) und Linienenden (lineCapStart/lineCapEnd).
// Verfahren: Tiller-Hanson-Versatz je Kurvensegment mit Unterteilung, bis die Abweichung unter 0,5 Einheiten liegt.
// Eingabe/Ausgabe: Konturen im Plugin-Format {pts:[{a,l,r}]}.

const EPS = 1e-9;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const len = (v) => Math.hypot(v[0], v[1]);
const norm = (v) => { const l = len(v); return l < EPS ? [0, 0] : [v[0] / l, v[1] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];

// Stützvektor des elliptischen Stifts (Halbachsen ax, ay) für die Normale n (links vom Pfad)
function support(n, ax, ay) { const d = Math.sqrt(ax * ax * n[0] * n[0] + ay * ay * n[1] * n[1]); return d < EPS ? [0, 0] : [ax * ax * n[0] / d, ay * ay * n[1] / d]; }
const leftN = (dir) => { const d = norm(dir); return [-d[1], d[0]]; };

function bez(p, t) { const u = 1 - t; return [u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0], u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1]]; }
function deriv(p, t) { const u = 1 - t; return [3 * u * u * (p[1][0] - p[0][0]) + 6 * u * t * (p[2][0] - p[1][0]) + 3 * t * t * (p[3][0] - p[2][0]), 3 * u * u * (p[1][1] - p[0][1]) + 6 * u * t * (p[2][1] - p[1][1]) + 3 * t * t * (p[3][1] - p[2][1])]; }
function split(p, t) { const a = lerp(p[0], p[1], t), b = lerp(p[1], p[2], t), c = lerp(p[2], p[3], t), d = lerp(a, b, t), e = lerp(b, c, t), f = lerp(d, e, t); return [[p[0], a, d, f], [f, e, c, p[3]]]; }
function tangent(p, t) { let d = deriv(p, t); if (len(d) < 1e-6) { d = deriv(p, t < 0.5 ? t + 1e-3 : t - 1e-3); } if (len(d) < 1e-6) d = sub(p[3], p[0]); return d; }

// Schnitt zweier Geraden (Punkt + Richtung)
function meet(p, d, q, e) { const den = cross(d, e); if (Math.abs(den) < 1e-9) return null; const t = cross(sub(q, p), e) / den; return add(p, mul(d, t)); }

// Versatz eines kubischen Segments; side = +1 links, -1 rechts; k = Faktor (Anteil der Strichbreite auf dieser Seite)
function offsetCubic(p, ax, ay, k, out, depth = 0) {
  const off = (t) => { const n = leftN(tangent(p, t)); return add(bez(p, t), mul(support(n, ax, ay), k)); };
  const n0 = leftN(tangent(p, 0)), n1 = leftN(tangent(p, 1));
  const s0 = add(p[0], mul(support(n0, ax, ay), k)), s3 = add(p[3], mul(support(n1, ax, ay), k));
  // Anfasser: Richtungen beibehalten, Länge so wählen, dass der Mittelpunkt stimmt (einfaches Anpassen)
  let d0 = sub(p[1], p[0]), d3 = sub(p[2], p[3]);
  if (len(d0) < EPS) d0 = sub(p[2], p[0]); if (len(d3) < EPS) d3 = sub(p[1], p[3]);
  const L0 = len(sub(p[1], p[0])), L3 = len(sub(p[2], p[3])), chordP = len(sub(p[3], p[0])) || 1, chordQ = len(sub(s3, s0));
  const r = chordQ / chordP;
  let c1 = add(s0, mul(norm(d0), L0 * r)), c2 = add(s3, mul(norm(d3), L3 * r));
  // Mittelpunkt angleichen: c1/c2 entlang ihrer Richtungen skalieren (kleines lineares Problem)
  const target = off(0.5);
  const base = mul(add(mul(s0, 1), mul(s3, 1)), 0.5);
  const mid = (a, b) => add(mul(add(s0, s3), 0.125), mul(add(a, b), 0.375));
  const m0 = mid(c1, c2), u = norm(d0), v = norm(d3);
  const need = sub(target, m0);
  // need = 0.375*(x*u + y*v) lösen
  const det = cross(u, v);
  if (Math.abs(det) > 1e-6) { const x = cross(need, v) / det / 0.375, y = cross(u, need) / det / 0.375; c1 = add(c1, mul(u, x)); c2 = add(c2, mul(v, y)); }
  void base;
  const q = [s0, c1, c2, s3];
  let err = 0; for (const t of [0.15, 0.3, 0.5, 0.7, 0.85]) err = Math.max(err, len(sub(bez(q, t), off(t))));
  if (err > 0.5 && depth < 6) { const [a, b] = split(p, 0.5); offsetCubic(a, ax, ay, k, out, depth + 1); offsetCubic(b, ax, ay, k, out, depth + 1); return; }
  out.push({ type: 'c', p: q });
}

// Pfad als Segmentliste [{type:'l'|'c', p:[...]}]
function segmentsOf(pts, closed) {
  const segs = []; const n = pts.length; const m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const curve = len(sub(a.r, a.a)) > 1e-6 || len(sub(b.l, b.a)) > 1e-6;
    if (len(sub(a.a, b.a)) < 1e-6 && !curve) continue;
    segs.push(curve ? { type: 'c', p: [a.a, a.r, b.l, b.a] } : { type: 'l', p: [a.a, b.a] });
  }
  return segs;
}
function dirStart(s) { return s.type === 'l' ? sub(s.p[1], s.p[0]) : tangent(s.p, 0); }
function dirEnd(s) { return s.type === 'l' ? sub(s.p[1], s.p[0]) : tangent(s.p, 1); }
function reverseSeg(s) { return { type: s.type, p: s.p.slice().reverse() }; }

// eine Seite versetzen; liefert Liste von Bezier-Stücken mit Verbindungen (Gehrung, sonst Fase)
// Kreisbogen um c von a nach b (kurzer Weg), als kubische Stücke ≤ 90°
function arcPieces(c, a, b) {
  const r = len(sub(a, c)); if (r < EPS) return [{ type: 'l', p: [a, b] }];
  let t0 = Math.atan2(a[1] - c[1], a[0] - c[0]), t1 = Math.atan2(b[1] - c[1], b[0] - c[0]); let d = t1 - t0;
  while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(d) / (Math.PI / 2))), st = d / n, K = (4 / 3) * Math.tan(st / 4) * r; const out = [];
  let p0 = a;
  for (let i = 1; i <= n; i++) {
    const ta = t0 + st * (i - 1), tb = t0 + st * i; const p3 = i === n ? b : [c[0] + r * Math.cos(tb), c[1] + r * Math.sin(tb)];
    out.push({ type: 'c', p: [p0, [p0[0] - K * Math.sin(ta), p0[1] + K * Math.cos(ta)], [p3[0] + K * Math.sin(tb), p3[1] - K * Math.cos(tb)], p3] }); p0 = p3;
  }
  return out;
}
function joinPieces(pe, ps, dA, dB, node, ax, ay, k, join) {
  const turn = cross(dA, dB) * Math.sign(k || 1);
  if (turn >= 0) return [{ type: 'l', p: [pe, ps] }]; // Innenecke: direkt verbinden (Überschneidung wird entfernt)
  if (join === 1 || join === 3) return arcPieces(node, pe, ps);
  if (join === 2) return [{ type: 'l', p: [pe, ps] }];
  const x = meet(pe, dA, ps, dB); const lim = 4 * Math.max(ax, ay) * Math.abs(k || 1);
  if (x && len(sub(x, node)) <= lim) return [{ type: 'l', p: [pe, x] }, { type: 'l', p: [x, ps] }];
  return [{ type: 'l', p: [pe, ps] }];
}
function offsetSide(segs, ax, ay, k, closed, join = 0) {
  const pieces = [];
  segs.forEach((s, i) => {
    const part = [];
    if (s.type === 'l') { const n = leftN(sub(s.p[1], s.p[0])); const o = mul(support(n, ax, ay), k); part.push({ type: 'l', p: [add(s.p[0], o), add(s.p[1], o)] }); }
    else offsetCubic(s.p, ax, ay, k, part);
    if (pieces.length || (closed && i > 0)) {
      const prev = pieces[pieces.length - 1]; const pe = prev.p[prev.p.length - 1], ps = part[0].p[0];
      if (len(sub(pe, ps)) > 0.01) pieces.push(...joinPieces(pe, ps, dirEnd(segs[i - 1]), dirStart(s), s.p[0], ax, ay, k, join));
    }
    pieces.push(...part);
  });
  if (closed && pieces.length) {
    const first = pieces[0].p[0], last = pieces[pieces.length - 1].p[pieces[pieces.length - 1].p.length - 1];
    if (len(sub(first, last)) > 0.01) pieces.push(...joinPieces(last, first, dirEnd(segs[segs.length - 1]), dirStart(segs[0]), segs[0].p[0], ax, ay, k, join));
  }
  return pieces;
}

// Linienende wie Glyphs (lineCap): 0 stumpf, 1 rund, 2 eckig (um halbe Breite verlängert), 3 rund nach innen (Halbkreis eingeschnitten)
function capPieces(from, to, center, dir, ax, ay, type) {
  if (type === 1 || type === 3) {
    // Halbellipse über zwei Viertelbögen (Kappa-Näherung); Mittelpunkt in der Mitte der Kontur (bei einseitiger Kontur nicht auf dem Pfad)
    center = mul(add(from, to), 0.5);
    const K = 0.5523; const d = norm(dir); const e = mul(support(d, ax, ay), type === 3 ? -1 : 1); const tip = add(center, e);
    const a = sub(from, center), b = sub(to, center);
    return [{ type: 'c', p: [from, add(from, mul(e, K)), add(tip, mul(a, K)), tip] }, { type: 'c', p: [tip, add(tip, mul(b, K)), add(to, mul(e, K)), to] }];
  }
  if (type === 2) { const e = support(norm(dir), ax, ay); return [{ type: 'l', p: [from, add(from, e)] }, { type: 'l', p: [add(from, e), add(to, e)] }, { type: 'l', p: [add(to, e), to] }]; }
  return [{ type: 'l', p: [from, to] }];
}

function piecesToContour(pieces) {
  const pts = [];
  const pushPt = (a) => { const last = pts[pts.length - 1]; if (last && len(sub(last.a, a)) < 0.01) return last; const q = { a: a.slice(), l: a.slice(), r: a.slice() }; pts.push(q); return q; };
  for (const s of pieces) {
    const start = pushPt(s.p[0]);
    if (s.type === 'c') { start.r = s.p[1].slice(); const e = pushPt(s.p[3]); e.l = s.p[2].slice(); }
    else pushPt(s.p[1]);
  }
  if (pts.length > 1 && len(sub(pts[0].a, pts[pts.length - 1].a)) < 0.01) { const last = pts.pop(); pts[0].l = last.l; }
  const r = (v) => [Math.round(v[0] * 100) / 100, Math.round(v[1] * 100) / 100];
  return { pts: pts.map((q) => ({ a: r(q.a), l: r(q.l), r: r(q.r) })) };
}

// Kontur in Fläche(n) umwandeln. opts: {width, height, pos (-1..1, 0 = mittig, +1 = ganz links), capStart, capEnd, join (0 Gehrung, 1 rund, 2 abgeflacht, 3 rund voll), fill}
export function strokeContour(pts, closed, opts = {}) {
  const w = +opts.width || 0; if (!(w > 0) || pts.length < 2) return [];
  const h = +opts.height > 0 ? +opts.height : w;
  const ax = w / 2, ay = h / 2;
  const pos = Math.max(-1, Math.min(1, +opts.pos || 0));
  const kL = 1 + pos, kR = 1 - pos; // Anteile links/rechts (Summe 2 Halbbreiten)
  const segs = segmentsOf(pts, closed); if (!segs.length) return [];
  if (closed) {
    const join = +opts.join || 0;
    const left = offsetSide(segs, ax, ay, kL, true, join);
    const right = offsetSide(segs.map(reverseSeg).reverse(), ax, ay, kR, true, join);
    const out = [piecesToContour(left), piecesToContour(right)];
    return opts.fill ? out.filter((c, i) => i === (signedArea(out[0].pts) > signedArea(out[1].pts) ? 0 : 1)) : out;
  }
  const join = +opts.join || 0;
  const left = offsetSide(segs, ax, ay, kL, false, join);
  const rsegs = segs.map(reverseSeg).reverse();
  const right = offsetSide(rsegs, ax, ay, kR, false, join);
  const end = segs[segs.length - 1], st = segs[0];
  const lEnd = left[left.length - 1].p[left[left.length - 1].p.length - 1], rStart = right[0].p[0];
  const rEnd = right[right.length - 1].p[right[right.length - 1].p.length - 1], lStart = left[0].p[0];
  const pieces = [...left, ...capPieces(lEnd, rStart, end.p[end.p.length - 1], dirEnd(end), ax, ay, +opts.capEnd || 0), ...right, ...capPieces(rEnd, lStart, st.p[0], mul(dirStart(st), -1), ax, ay, +opts.capStart || 0)];
  return [piecesToContour(pieces)];
}
function signedArea(pts) { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i].a, b = pts[(i + 1) % pts.length].a; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s / 2); }

// Kontur um dx (waagrecht) / dy (senkrecht) versetzen (wie Filter „Offset Curve“ in Glyphs).
// Positive Werte machen die Form dicker, wenn die Pfadrichtung stimmt (außen gegen, innen im Uhrzeigersinn).
export function offsetContour(pts, dx, dy, join = 0) {
  const segs = segmentsOf(pts, true); if (!segs.length) return { pts: pts.slice() };
  const d = Math.abs(dx) > 1e-9 ? dx : dy; const k = d >= 0 ? -1 : 1;
  return piecesToContour(offsetSide(segs, Math.abs(dx), Math.abs(dy), k, true, join));
}
