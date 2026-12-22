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
// Stift an einer Stelle: {ax, ay, g (Winkel in Grad), k (Anteil dieser Seite)}; Pen Points (wie Glyphs) ändern ihn von Punkt zu Punkt
function penSupport(n, P) { if (!P.g) return mul(support(n, P.ax, P.ay), P.k); const c = Math.cos(P.g * Math.PI / 180), s = Math.sin(P.g * Math.PI / 180); const m = [c * n[0] + s * n[1], -s * n[0] + c * n[1]]; const v = support(m, P.ax, P.ay); return mul([c * v[0] - s * v[1], s * v[0] + c * v[1]], P.k); }
/* Verlauf (Handbuch „stroke progression“, −1 … 2, 0 = gleichmäßig): wie weit die Wirkung eines Pen Points in das Segment hineinreicht.
   po = aus dem Pen Point A heraus, pi = in den Pen Point B hinein; höher = breiter verteilt, negativ = näher am Punkt */
const ease = (A, B, t) => { const po = +A.po || 0, pi = +B.pi || 0; if (!po && !pi) return t; const fa = Math.pow(1 - t, Math.pow(2, -po)), fb = Math.pow(t, Math.pow(2, -pi)); return fa + fb > 0 ? fb / (fa + fb) : t; };
const penLerp = (A, B, t0) => { const t = ease(A, B, t0); return { ax: A.ax + (B.ax - A.ax) * t, ay: A.ay + (B.ay - A.ay) * t, g: A.g + (B.g - A.g) * t, k: A.k + (B.k - A.k) * t }; };

function bez(p, t) { const u = 1 - t; return [u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0], u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1]]; }
function deriv(p, t) { const u = 1 - t; return [3 * u * u * (p[1][0] - p[0][0]) + 6 * u * t * (p[2][0] - p[1][0]) + 3 * t * t * (p[3][0] - p[2][0]), 3 * u * u * (p[1][1] - p[0][1]) + 6 * u * t * (p[2][1] - p[1][1]) + 3 * t * t * (p[3][1] - p[2][1])]; }
function split(p, t) { const a = lerp(p[0], p[1], t), b = lerp(p[1], p[2], t), c = lerp(p[2], p[3], t), d = lerp(a, b, t), e = lerp(b, c, t), f = lerp(d, e, t); return [[p[0], a, d, f], [f, e, c, p[3]]]; }
function tangent(p, t) { let d = deriv(p, t); if (len(d) < 1e-6) { d = deriv(p, t < 0.5 ? t + 1e-3 : t - 1e-3); } if (len(d) < 1e-6) d = sub(p[3], p[0]); return d; }

// Schnitt zweier Geraden (Punkt + Richtung)
function meet(p, d, q, e) { const den = cross(d, e); if (Math.abs(den) < 1e-9) return null; const t = cross(sub(q, p), e) / den; return add(p, mul(d, t)); }

// Versatz eines kubischen Segments; side = +1 links, -1 rechts; k = Faktor (Anteil der Strichbreite auf dieser Seite)
function offsetCubic(p, A, B, out, depth = 0) {
  const pen = (t) => penLerp(A, B, t);
  const off = (t) => { const n = leftN(tangent(p, t)); return add(bez(p, t), penSupport(n, pen(t))); };
  const n0 = leftN(tangent(p, 0)), n1 = leftN(tangent(p, 1));
  const s0 = add(p[0], penSupport(n0, A)), s3 = add(p[3], penSupport(n1, B));
  // Anfasser: Richtungen beibehalten, Länge so wählen, dass der Mittelpunkt stimmt (einfaches Anpassen)
  let d0 = sub(p[1], p[0]), d3 = sub(p[2], p[3]);
  if (len(d0) < EPS) d0 = sub(p[2], p[0]); if (len(d3) < EPS) d3 = sub(p[1], p[3]);
  const L0 = len(sub(p[1], p[0])), L3 = len(sub(p[2], p[3])), chordP = len(sub(p[3], p[0])) || 1, chordQ = len(sub(s3, s0));
  const r = chordQ / chordP;
  let c1 = add(s0, mul(norm(d0), L0 * r)), c2 = add(s3, mul(norm(d3), L3 * r));
  // Mittelpunkt angleichen: c1/c2 entlang ihrer Richtungen skalieren (kleines lineares Problem)
  const target = off(0.5);
  const mid = (a, b) => add(mul(add(s0, s3), 0.125), mul(add(a, b), 0.375));
  const m0 = mid(c1, c2), u = norm(d0), v = norm(d3);
  const need = sub(target, m0);
  // need = 0.375*(x*u + y*v) lösen
  const det = cross(u, v);
  if (Math.abs(det) > 1e-6) { const x = cross(need, v) / det / 0.375, y = cross(u, need) / det / 0.375; c1 = add(c1, mul(u, x)); c2 = add(c2, mul(v, y)); }
  const q = [s0, c1, c2, s3];
  let err = 0; for (const t of [0.15, 0.3, 0.5, 0.7, 0.85]) err = Math.max(err, len(sub(bez(q, t), off(t))));
  if (err > 0.5 && depth < 6) { const [a, b] = split(p, 0.5); const M = pen(0.5); offsetCubic(a, A, M, out, depth + 1); offsetCubic(b, M, B, out, depth + 1); return; }
  out.push({ type: 'c', p: q });
}

// Pfad als Segmentliste [{type:'l'|'c', p:[...]}]
function segmentsOf(pts, closed) {
  const segs = []; const n = pts.length; const m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const curve = len(sub(a.r, a.a)) > 1e-6 || len(sub(b.l, b.a)) > 1e-6;
    if (len(sub(a.a, b.a)) < 1e-6 && !curve) continue;
    segs.push(curve ? { type: 'c', p: [a.a, a.r, b.l, b.a], i0: i, i1: (i + 1) % n } : { type: 'l', p: [a.a, b.a], i0: i, i1: (i + 1) % n });
  }
  return segs;
}
function dirStart(s) { return s.type === 'l' ? sub(s.p[1], s.p[0]) : tangent(s.p, 0); }
function dirEnd(s) { return s.type === 'l' ? sub(s.p[1], s.p[0]) : tangent(s.p, 1); }
function reverseSeg(s) { return { type: s.type, p: s.p.slice().reverse(), i0: s.i1, i1: s.i0 }; }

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
function joinPieces(pe, ps, dA, dB, node, P, join) {
  const ax = P.ax, ay = P.ay, k = P.k; const turn = cross(dA, dB) * Math.sign(k || 1);
  if (turn >= 0) return [{ type: 'l', p: [pe, ps] }]; // Innenecke: direkt verbinden (Überschneidung wird entfernt)
  if (join === 1 || join === 3) return arcPieces(node, pe, ps);
  if (join === 2) return [{ type: 'l', p: [pe, ps] }];
  const x = meet(pe, dA, ps, dB); const lim = 4 * Math.max(ax, ay) * Math.abs(k || 1);
  if (x && len(sub(x, node)) <= lim) return [{ type: 'l', p: [pe, x] }, { type: 'l', p: [x, ps] }];
  return [{ type: 'l', p: [pe, ps] }];
}
function offsetSide(segs, pens, closed, join = 0) {
  const pieces = [];
  segs.forEach((s, i) => {
    const part = []; const [A, B] = pens[i];
    if (s.type === 'l' && ((+A.po || 0) || (+B.pi || 0)) && (A.ax !== B.ax || A.ay !== B.ay || A.k !== B.k || A.g !== B.g)) offsetCubic([s.p[0], lerp(s.p[0], s.p[1], 1 / 3), lerp(s.p[0], s.p[1], 2 / 3), s.p[1]], A, B, part); /* Verlauf auf Geraden: als Kurve versetzen */
    else if (s.type === 'l') { const n = leftN(sub(s.p[1], s.p[0])); part.push({ type: 'l', p: [add(s.p[0], penSupport(n, A)), add(s.p[1], penSupport(n, B))] }); }
    else offsetCubic(s.p, A, B, part);
    if (pieces.length || (closed && i > 0)) {
      const prev = pieces[pieces.length - 1]; const pe = prev.p[prev.p.length - 1], ps = part[0].p[0];
      if (len(sub(pe, ps)) > 0.01) pieces.push(...joinPieces(pe, ps, dirEnd(segs[i - 1]), dirStart(s), s.p[0], A, join));
    }
    pieces.push(...part);
  });
  if (closed && pieces.length) {
    const first = pieces[0].p[0], last = pieces[pieces.length - 1].p[pieces[pieces.length - 1].p.length - 1];
    if (len(sub(first, last)) > 0.01) pieces.push(...joinPieces(last, first, dirEnd(segs[segs.length - 1]), dirStart(segs[0]), segs[0].p[0], pens[0][0], join));
  }
  return pieces;
}

// Linienende wie Glyphs (lineCap): 0 stumpf, 1 rund, 2 eckig (um halbe Breite verlängert), 3 rund nach innen (Halbkreis eingeschnitten)
function capPieces(from, to, center, dir, P, type) {
  const sup = (d) => penSupport(d, { ...P, k: 1 });
  if (type === 1 || type === 3) {
    // Halbellipse über zwei Viertelbögen (Kappa-Näherung); Mittelpunkt in der Mitte der Kontur (bei einseitiger Kontur nicht auf dem Pfad)
    center = mul(add(from, to), 0.5);
    const K = 0.5523; const d = norm(dir); const e = mul(sup(d), type === 3 ? -1 : 1); const tip = add(center, e);
    const a = sub(from, center), b = sub(to, center);
    return [{ type: 'c', p: [from, add(from, mul(e, K)), add(tip, mul(a, K)), tip] }, { type: 'c', p: [tip, add(tip, mul(b, K)), add(to, mul(e, K)), to] }];
  }
  if (type >= 4 && type <= 6) { /* an der Achse ausgerichtet (Glyphs 4 „auto“): 4 = nächstliegende Achse, 5 = waagrecht (X), 6 = senkrecht (Y) */
    const d = norm(dir); const ax = type === 5 ? [1, 0] : type === 6 ? [0, 1] : Math.abs(d[1]) >= Math.abs(d[0]) ? [1, 0] : [0, 1];
    const p1 = meet(from, d, center, ax), p2 = meet(to, d, center, ax); if (p1 && p2) return [{ type: 'l', p: [from, p1] }, { type: 'l', p: [p1, p2] }, { type: 'l', p: [p2, to] }];
    return [{ type: 'l', p: [from, to] }]; }
  if (type === 2) { const e = sup(norm(dir)); return [{ type: 'l', p: [from, add(from, e)] }, { type: 'l', p: [add(from, e), add(to, e)] }, { type: 'l', p: [add(to, e), to] }]; }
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
// opts.pens: je Knoten {width, height, angle, pos} oder null (Pen Points wie Glyphs); dazwischen wird linear übergeblendet
export function strokeContour(pts, closed, opts = {}) {
  const w = +opts.width || 0; if (!(w > 0) || pts.length < 2) return [];
  const h = +opts.height > 0 ? +opts.height : w;
  const pos = Math.max(-1, Math.min(1, +opts.pos || 0));
  const node = penNodes(pts.length, closed, { w, h, g: +opts.angle || 0, pos }, opts.pens);
  const side = (i, left) => { const q = node[i]; return { ax: q.w / 2, ay: q.h / 2, g: q.g, k: left ? 1 + q.pos : 1 - q.pos, pi: left ? q.pi : q.po, po: left ? q.po : q.pi }; }; /* rechte Seite läuft rückwärts: ein/aus tauschen */
  const segs = segmentsOf(pts, closed); if (!segs.length) return [];
  const pensOf = (ss, left) => ss.map((s) => [side(s.i0, left), side(s.i1, left)]);
  const join = +opts.join || 0;
  if (closed) {
    const left = offsetSide(segs, pensOf(segs, true), true, join);
    const rs = segs.map(reverseSeg).reverse();
    const right = offsetSide(rs, pensOf(rs, false), true, join);
    const out = [piecesToContour(left), piecesToContour(right)];
    return opts.fill ? out.filter((c, i) => i === (signedArea(out[0].pts) > signedArea(out[1].pts) ? 0 : 1)) : out;
  }
  const left = offsetSide(segs, pensOf(segs, true), false, join);
  const rsegs = segs.map(reverseSeg).reverse();
  const right = offsetSide(rsegs, pensOf(rsegs, false), false, join);
  const end = segs[segs.length - 1], st = segs[0];
  const lEnd = left[left.length - 1].p[left[left.length - 1].p.length - 1], rStart = right[0].p[0];
  const rEnd = right[right.length - 1].p[right[right.length - 1].p.length - 1], lStart = left[0].p[0];
  const pieces = [...left, ...capPieces(lEnd, rStart, end.p[end.p.length - 1], dirEnd(end), side(end.i1, true), +opts.capEnd || 0), ...right, ...capPieces(rEnd, lStart, st.p[0], mul(dirStart(st), -1), side(st.i0, true), +opts.capStart || 0)];
  return [piecesToContour(pieces)];
}
// Werte je Knoten: Pen Points setzen sie, dazwischen linear nach Knotenindex (geschlossen: rundherum), ohne Pen Points überall der Grundstift
function penNodes(n, closed, base, pens) {
  const out = Array.from({ length: n }, () => ({ ...base })); const P = (pens || []).map((q, i) => [i, q]).filter(([, q]) => q && typeof q === 'object');
  if (!P.length) return out;
  const val = (q) => ({ w: q.width != null && +q.width > 0 ? +q.width : base.w, h: q.height != null && +q.height > 0 ? +q.height : q.width != null && +q.width > 0 && !(+base.h !== +base.w) ? +q.width : base.h, g: q.angle != null ? +q.angle : base.g, pos: q.pos != null ? Math.max(-1, Math.min(1, +q.pos)) : base.pos });
  const V = P.map(([i, q]) => [i, val(q)]); for (const [i, q] of P) if (i < n) { out[i].pi = +q.progIn || 0; out[i].po = +q.progOut || 0; } const prog = out.map((o) => [o.pi, o.po]); /* offene Pfade: Enden ohne Pen Point haben den Grundstift */
  if (!closed) { if (V[0][0] > 0) V.unshift([0, { ...base }]); if (V[V.length - 1][0] < n - 1) V.push([n - 1, { ...base }]); }
  for (let i = 0; i < n; i++) {
    let a = null, b = null; for (const x of V) { if (x[0] <= i) a = x; if (x[0] >= i && !b) b = x; }
    if (closed) { if (!a) a = [V[V.length - 1][0] - n, V[V.length - 1][1]]; if (!b) b = [V[0][0] + n, V[0][1]]; } else { if (!a) a = b; if (!b) b = a; }
    const t = b[0] === a[0] ? 0 : (i - a[0]) / (b[0] - a[0]); out[i] = { w: a[1].w + (b[1].w - a[1].w) * t, h: a[1].h + (b[1].h - a[1].h) * t, g: a[1].g + (b[1].g - a[1].g) * t, pos: a[1].pos + (b[1].pos - a[1].pos) * t, pi: prog[i][0] || 0, po: prog[i][1] || 0 };
  }
  return out;
}
function signedArea(pts) { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i].a, b = pts[(i + 1) % pts.length].a; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s / 2); }

// Kontur um dx (waagrecht) / dy (senkrecht) versetzen (wie Filter „Offset Curve“ in Glyphs).
// Positive Werte machen die Form dicker, wenn die Pfadrichtung stimmt (außen gegen, innen im Uhrzeigersinn).
export function offsetContour(pts, dx, dy, join = 0) {
  const segs = segmentsOf(pts, true); if (!segs.length) return { pts: pts.slice() };
  const d = Math.abs(dx) > 1e-9 ? dx : dy; const k = d >= 0 ? -1 : 1;
  return piecesToContour(offsetSide(segs, segs.map(() => { const P = { ax: Math.abs(dx), ay: Math.abs(dy), g: 0, k }; return [P, P]; }), true, join));
}
