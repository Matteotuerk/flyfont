// Eck-Komponenten (Corner Components) wie in Glyphs 3: ein Pfad aus einer „_corner.*“-Glyphe wird an einen
// Knoten eines Umrisses angesetzt (Serifen, Ecken). Nachgebaut nach dem offenen Algorithmus von glyphsLib
// (Apache-Lizenz, filters/cornerComponents.py), der das Verhalten von Glyphs 3.5 nachbildet.
// Knoten: {x, y, type} mit type 'line' | 'curve' | 'qcurve' | null (Offcurve) – Reihenfolge wie im UFO.

const otRound = (v) => Math.floor(v + 0.5);
const hypot = Math.hypot;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const TAU = Math.PI * 2;
function remainder(x, y) { const q = x / y; let n = Math.round(q); if (Math.abs(q - Math.trunc(q)) === 0.5) n = 2 * Math.round(q / 2); return x - n * y; }
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const unit = (v) => { const l = Math.hypot(v[0], v[1]); return [v[0] / l, v[1] / l]; };
const angleOf = (v) => Math.atan2(v[1], v[0]);
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const isZero = (v) => v[0] === 0 && v[1] === 0;

// Affine Abbildung wie fontTools.misc.transform.Transform
class T {
  constructor(xx = 1, xy = 0, yx = 0, yy = 1, dx = 0, dy = 0) { this.m = [xx, xy, yx, yy, dx, dy]; }
  transform(o) { const [xx1, xy1, yx1, yy1, dx1, dy1] = o.m || o, [xx2, xy2, yx2, yy2, dx2, dy2] = this.m; return new T(xx1 * xx2 + xy1 * yx2, xx1 * xy2 + xy1 * yy2, yx1 * xx2 + yy1 * yx2, yx1 * xy2 + yy1 * yy2, xx2 * dx1 + yx2 * dy1 + dx2, xy2 * dx1 + yy2 * dy1 + dy2); }
  translate(x, y) { return this.transform([1, 0, 0, 1, x, y]); }
  scale(x, y) { return this.transform([x, 0, 0, y === undefined ? x : y, 0, 0]); }
  rotate(a) { const c = Math.cos(a), s = Math.sin(a); return this.transform([c, s, -s, c, 0, 0]); }
  pt(p) { const [xx, xy, yx, yy, dx, dy] = this.m; return [xx * p[0] + yx * p[1] + dx, xy * p[0] + yy * p[1] + dy]; }
}

function cubicPointAtT(p0, p1, p2, p3, t) { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; }
function segmentPointAtT(seg, t) { if (seg.length === 2) return [seg[0][0] + (seg[1][0] - seg[0][0]) * t, seg[0][1] + (seg[1][1] - seg[0][1]) * t]; return cubicPointAtT(seg[0], seg[1], seg[2], seg[3], t); }
function splitCubicAtT(p0, p1, p2, p3, t) {
  const L = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const a = L(p0, p1), b = L(p1, p2), c = L(p2, p3), d = L(a, b), e = L(b, c), f = L(d, e);
  return [[p0, a, d, f], [f, e, c, p3]];
}
function cubicLength(seg) { const pts = []; for (let i = 0; i <= 10; i++) pts.push(cubicPointAtT(seg[0], seg[1], seg[2], seg[3], i / 10)); let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; }
function cubicTForDistance(seg, d) {
  const L = cubicLength(seg); if (d >= L) return 1; if (d <= 0) return 0;
  let t = d / L; for (let i = 0; i < 4; i++) t = (t * (1 + d / cubicLength(splitCubicAtT(seg[0], seg[1], seg[2], seg[3], t)[0]))) / 2;
  return t;
}
function pointAlong(seg, d) { let t; if (seg.length === 2) { const l = dist(seg[0], seg[1]); t = l ? d / l : 0; } else t = cubicTForDistance(seg, d); return segmentPointAtT(seg, t); }
function distanceToLine(p, dir, origin, ldir) { const den = cross(dir, ldir); if (Math.abs(den) <= 1e-9) return null; return cross([origin[0] - p[0], origin[1] - p[1]], ldir) / den; }
function shearAcross(axis, angle) { const [x, y] = axis, k = Math.tan(angle); return new T(1 - k * x * y, k * x * x, -k * y * y, 1 + k * x * y, 0, 0); }
function turnTowards(v, d) { if (isZero(d)) return 0; return remainder(angleOf(d) - angleOf(v), TAU); }
function aimAlong(seg, d) {
  const start = seg[0];
  const cands = seg.length === 2 ? seg.slice(1) : [pointAlong(seg, d), ...seg.slice(1)];
  for (const p of cands) if (!same(p, start)) return unit([p[0] - start[0], p[1] - start[1]]);
  return [0, 1];
}
const tup = (n) => [n.x, n.y];
function nextSeg(path, i) { const n = path.length; const s = [path[i]]; i = (i + 1) % n; s.push(path[i]); if (!s[s.length - 1].type) { i = (i + 1) % n; s.push(path[i]); i = (i + 1) % n; s.push(path[i]); } return s; }
function prevSeg(path, i) { const n = path.length; const s = [path[i]]; i = (i - 1 + n) % n; s.push(path[i]); if (!s[s.length - 1].type) { i = (i - 1 + n) % n; s.push(path[i]); i = (i - 1 + n) % n; s.push(path[i]); } return s.reverse(); }
const roundNode = (n) => { n.x = otRound(n.x); n.y = otRound(n.y); return n; };

// Pfad umkehren wie fontTools ReverseContourPen (offen: Reihenfolge umdrehen; geschlossen: Startpunkt bleibt)
function reversePath(path, open) {
  const on = path.map((n, i) => (n.type ? i : -1)).filter((i) => i >= 0);
  const typeOfNextOn = new Map();
  for (let k = 0; k < on.length; k++) { const nx = on[(k + 1) % on.length]; typeOfNextOn.set(on[k], path[nx].type); }
  if (open) {
    const rev = path.slice().reverse().map((n) => ({ ...n }));
    // rev[k] entspricht path[len-1-k]
    return rev.map((n, k) => { const oi = path.length - 1 - k; if (!path[oi].type) return n; if (k === 0) return { ...n, type: 'line' }; return { ...n, type: typeOfNextOn.get(oi) }; });
  }
  const order = [0].concat(path.map((_, i) => i).slice(1).reverse());
  return order.map((oi) => (path[oi].type ? { ...path[oi], type: typeOfNextOn.get(oi) } : { ...path[oi] }));
}

const AL = { OUTSTROKE: 0, INSTROKE: 1, MIDDLE: 2, UNUSED: 3, UNALIGNED: 4, FLOW: 5 };

class Applier {
  constructor(o) { Object.assign(this, o); }
  get instroke() { return prevSeg(this.path, this.ti); }
  get outstroke() { return nextSeg(this.path, this.ti); }
  apply() {
    this.path = this.glyph[this.pathIndex];
    this.ti = this.path.indexOf(this.targetNode);
    if (this.ti < 0) throw new Error('Ecke verloren');
    for (const p of [this.cornerPath, ...this.otherPaths]) for (const pt of p) { pt.x -= this.origin[0]; pt.y -= this.origin[1]; }
    [this.left, this.right] = [this.left, this.right].map((p) => (p ? [p[0] - this.origin[0], p[1] - this.origin[1]] : null));
    this.flipped = false; this.mirror = null; this.axes = [[1, 0], [0, 1]];
    if (this.scale) { this.flipped = this.scale[0] * this.scale[1] < 0; this.scalePaths(); }
    if (this.flipped) { this.reversePaths(); [this.left, this.right] = [this.right, this.left]; }
    const first = this.cornerPath[0], last = this.cornerPath[this.cornerPath.length - 1];
    const node = tup(this.targetNode);
    const strokes = [this.instroke.slice().reverse().map(tup), this.outstroke.map(tup)];
    const directions = [aimAlong(strokes[0], hypot(first.x, first.y)), aimAlong(strokes[1], hypot(last.x, last.y))];
    const left = this.left || [first.x, first.y], right = this.right || [last.x, last.y];
    let hostTurn = cross(directions[0], directions[1]);
    if (hostTurn === 0 && dot(directions[0], directions[1]) < 0) hostTurn = 1;
    let cornerTurn = cross(left, right); if (isZero(left) || isZero(right)) cornerTurn = -1;
    let other = hostTurn * cornerTurn < 0;
    if (other && this.alignment !== AL.UNALIGNED) { this.mirrorPaths(); other = false; }
    this.sign = other ? -1 : 1;
    this.ends = [this.left || [first.x, first.y], this.right || [last.x, last.y]];
    if (this.alignment === AL.FLOW && this.flowFit(first, last, strokes, directions, node)) return;
    const reach = [0, 0];
    [first, last].forEach((end, i) => { const fit = this.endFit(i, directions, true) || new T(); reach[i] = hypot(...fit.pt([end.x, end.y])); directions[i] = aimAlong(strokes[i], reach[i]); });
    const rotation = this.rotation(directions);
    for (let i = 0; i < 2; i++) { const fit = this.endFit(i, directions); if (fit) for (const pt of this.endPoints(i)) { const q = fit.pt([pt.x, pt.y]); pt.x = q[0]; pt.y = q[1]; } }
    const cuts = [hypot(first.x, first.y), hypot(last.x, last.y)];
    const pastEnd = [strokes[0].length === 4 && Math.max(reach[0], cuts[0]) >= cubicLength(strokes[0]), strokes[1].length === 4 && reach[1] >= cubicLength(strokes[1])];
    this.place(node, rotation, ...directions.map((d, i) => (isZero(this.ends[i]) ? [0, 0] : d)));
    const origOut = this.outstroke.map(tup);
    this.splitInstroke([first.x, first.y], cuts[0], pastEnd[0]);
    this.path.splice(this.ti + 1, 0, ...this.cornerPath.slice(1).map(roundNode));
    if (!pastEnd[1]) this.fixupOutstroke(origOut, cuts[1]);
    for (const p of this.otherPaths) { p.forEach(roundNode); this.glyph.push(p); }
  }
  // Eigene Erweiterung „Fließend“ (Ausrichtung 5) für schräge Stämme (X, V, A, K …): die ganze Komponente wird
  // affin so geschert, dass beide Enden genau auf den beiden Strichen liegen. Der Strich, der näher an der
  // Waagrechten/Senkrechten liegt (meist Grundlinie oder Versalhöhe), behält Richtung und Länge; die Höhe
  // quer dazu bleibt erhalten. So bleiben Serifenfüße flach, und Kehlungen folgen dem schrägen Stamm ohne Knick.
  flowFit(first, last, strokes, directions, node) {
    const u = [[first.x, first.y], [last.x, last.y]]; if (isZero(u[0]) || isZero(u[1])) return false;
    const dirs = [0, 1].map((i) => aimAlong(strokes[i], hypot(...u[i])));
    const dev = (d) => { const a = Math.abs(Math.atan2(d[1], d[0])) % (Math.PI / 2); return Math.min(a, Math.PI / 2 - a); };
    const k = dev(dirs[1]) <= dev(dirs[0]) + 1e-9 ? 1 : 0; // dieses Ende behält Richtung und Länge
    const P = u[k], Q = u[1 - k], A = dirs[k], DQ = dirs[1 - k];
    const a = unit(P), b = [-a[1], a[0]];
    const aQ = dot(Q, a), bQ = dot(Q, b); if (Math.abs(bQ) < 1e-6) return false;
    const cAD = cross(A, DQ); if (Math.abs(cAD) < 1e-3) return false;
    const t = bQ / cAD; if (!(t > 0) || t > 40 * hypot(...Q)) return false;
    const B = [(t * DQ[0] - aQ * A[0]) / bQ, (t * DQ[1] - aQ * A[1]) / bQ];
    // Scherung läuft zur Serifenspitze hin weich aus (glatte Kehlung am Stamm, Serifenende bleibt senkrecht)
    const Bn = [-A[1], A[0]], sh = [B[0] - Bn[0], B[1] - Bn[1]];
    const all = [this.cornerPath, ...this.otherPaths].flat(); const a0 = Math.min(0, aQ);
    const aMin = Math.min(...all.map((pt) => pt.x * a[0] + pt.y * a[1]));
    const w = (al) => { if (al >= a0 || aMin >= a0 - 1e-6) return 1; const q = (al - aMin) / (a0 - aMin); return q * q * (3 - 2 * q); };
    const map = (x, y) => { const al = x * a[0] + y * a[1], be = x * b[0] + y * b[1], f = w(al); return [node[0] + al * A[0] + be * (Bn[0] + f * sh[0]), node[1] + al * A[1] + be * (Bn[1] + f * sh[1])]; };
    const orig = this.cornerPath.map(tup);
    for (const p of [this.cornerPath, ...this.otherPaths]) for (const pt of p) { const q = map(pt.x, pt.y); pt.x = q[0]; pt.y = q[1]; }
    // Kehlungen am schrägen Stamm: Spannung der Kurve wie im Entwurf beibehalten. Statt die Anfasser nur mitzuscheren
    // (bei spitzen Winkeln entsteht ein „Haken“), werden sie so gesetzt, dass das Verhältnis zur Kreis-Kehlung im
    // neuen Winkel dasselbe ist wie im gezeichneten (meist rechtwinkligen) Entwurf.
    const side = (pt) => cross(DQ, [pt[0] - node[0], pt[1] - node[1]]);
    const cp = this.cornerPath;
    const circ = (phi) => { const p4 = Math.tan(phi / 4), p2 = Math.tan(phi / 2); return Math.abs(p2) < 1e-9 ? 1 / 3 : (4 / 3) * p4 / p2; };
    const meet = (e0, d0, e1, d1) => { const den = cross(d0, d1); if (Math.abs(den) < 1e-9) return null; const t0 = cross([e1[0] - e0[0], e1[1] - e0[1]], d1) / den, t1 = cross([e1[0] - e0[0], e1[1] - e0[1]], d0) / den; return [t0, t1]; };
    const fil = (E0, H0, H1, E1) => { const d0 = [H0[0] - E0[0], H0[1] - E0[1]], d1 = [H1[0] - E1[0], H1[1] - E1[1]]; if (isZero(d0) || isZero(d1)) return null; const u0 = unit(d0), u1 = unit(d1); const m = meet(E0, u0, E1, u1); if (!m || m[0] <= 0 || m[1] <= 0) return null; const phi = Math.PI - Math.acos(Math.max(-1, Math.min(1, dot(u0, u1)))); return { u0, u1, m, phi, l: [hypot(...d0), hypot(...d1)] }; };
    for (let i = 0; i + 3 < cp.length; i++) {
      if (!cp[i].type || cp[i + 1].type || cp[i + 2].type || !cp[i + 3].type) continue;
      const se = [side(tup(cp[i])), side(tup(cp[i + 3]))]; if ((Math.abs(se[0]) < 1.5) === (Math.abs(se[1]) < 1.5)) continue; // nur Kurven, die am Stamm ansetzen
      const o = orig.slice(i, i + 4), f0 = fil(...o), f1 = fil(...[i, i + 1, i + 2, i + 3].map((j) => tup(cp[j])));
      if (!f0 || !f1) continue;
      const c0 = circ(f0.phi), c1 = circ(f1.phi);
      for (const j of [0, 1]) { const tau = f0.l[j] / (f0.m[j] * c0); const len = tau * c1 * f1.m[j]; const E = tup(cp[j ? i + 3 : i]), u = j ? f1.u1 : f1.u0, H = cp[j ? i + 2 : i + 1]; H.x = E[0] + u[0] * len; H.y = E[1] + u[1] * len; }
    }
    const cuts = k === 1 ? [t, hypot(...P)] : [hypot(...P), t];
    const pastEnd = [strokes[0].length === 4 && cuts[0] >= cubicLength(strokes[0]), strokes[1].length === 4 && cuts[1] >= cubicLength(strokes[1])];
    const origOut = this.outstroke.map(tup);
    this.splitInstroke([first.x, first.y], cuts[0], pastEnd[0]);
    this.path.splice(this.ti + 1, 0, ...this.cornerPath.slice(1).map(roundNode));
    if (!pastEnd[1]) this.fixupOutstroke(origOut, cuts[1]);
    for (const p of this.otherPaths) { p.forEach(roundNode); this.glyph.push(p); }
    return true;
  }
  scalePaths() {
    const s = new T().scale(this.scale[0], this.scale[1]);
    for (const p of [this.cornerPath, ...this.otherPaths]) for (const pt of p) { const q = s.pt([pt.x, pt.y]); pt.x = q[0]; pt.y = q[1]; }
    [this.left, this.right] = [this.left, this.right].map((p) => (p ? s.pt(p) : null));
  }
  mirrorPaths() {
    const f = this.cornerPath[0]; const a = Math.atan2(f.y, f.x);
    const m = (this.mirror = new T().rotate(a).scale(1, -1).rotate(-a));
    for (const p of [this.cornerPath, ...this.otherPaths]) for (const pt of p) { const q = m.pt([pt.x, pt.y]); pt.x = q[0]; pt.y = q[1]; }
    [this.left, this.right] = [this.left, this.right].map((p) => (p ? m.pt(p) : null));
    this.axes = this.axes.map((ax) => m.pt(ax));
  }
  rotation(dirs) {
    const turns = this.ends.map((e, i) => turnTowards(isZero(e) ? this.axes[1] : e, dirs[i]));
    if (this.alignment === AL.OUTSTROKE) return turns[1];
    if (this.alignment === AL.INSTROKE) return turns[0];
    if (this.alignment === AL.MIDDLE && this.ends.some(isZero)) { const ia = angleOf(dirs[0]), oa = angleOf(dirs[1]); return ia + remainder(oa - ia, TAU) / 2 - angleOf(this.axes[0]); }
    if (this.alignment === AL.MIDDLE) return turns[0] + remainder(turns[1] - turns[0], TAU) / 2;
    return 0;
  }
  endPoints(i) { const cp = this.cornerPath; const [end, nb] = i === 0 ? [cp[0], cp[1]] : [cp[cp.length - 1], cp[cp.length - 2]]; return nb.type ? [end] : [end, nb]; }
  endFit(i, dirs, aiming = false) {
    const cp = this.cornerPath; const end = cp[i === 0 ? 0 : cp.length - 1], nb = cp[i === 0 ? 1 : cp.length - 2];
    const anchor = [this.left, this.right][i]; const pivot = anchor || [0, 0]; const towards = this.ends[i];
    let segment = [nb.x - end.x, nb.y - end.y]; if (isZero(segment)) return null;
    let turn, along;
    if (isZero(towards)) { turn = turnTowards(this.axes[1], dirs[i]); along = true; }
    else {
      const turned = new T().rotate(this.rotation(dirs));
      let line = turned.pt(unit(towards)); segment = turned.pt(unit(segment));
      if (aiming && !isZero(pivot)) { const [dx, dy] = this.anchorTurnOffset(turned, pivot); line = [line[0] + dx, line[1] + dy]; segment = [segment[0] + dx, segment[1] + dy]; }
      turn = turnTowards(line, dirs[i]); along = Math.abs(cross(line, segment)) < 0.5;
    }
    turn *= this.sign;
    let fit;
    if (along) fit = new T().rotate(turn);
    else if (Math.abs(Math.cos(turn)) <= 1e-4) return null;
    else { const axis = this.axes.reduce((b, a) => (Math.abs(dot(a, towards)) > Math.abs(dot(b, towards)) ? a : b)); fit = shearAcross(axis, turn); }
    return new T().translate(pivot[0], pivot[1]).transform(fit).translate(-pivot[0], -pivot[1]);
  }
  anchorTurnOffset(turned, anchor) {
    if (!this.mirror) { const mv = turned.pt(anchor); return [anchor[0] - mv[0], anchor[1] - mv[1]]; }
    const a = this.mirror.pt(anchor); const mv = turned.transform(this.mirror).pt([-a[0], a[1]]);
    return [a[0] + mv[0], a[1] + mv[1]];
  }
  place(node, rotation, inDir, outDir) {
    let tf = new T().translate(node[0], node[1]).rotate(rotation);
    let anchor = null, along, onto;
    if (this.alignment === AL.OUTSTROKE && this.left) { anchor = this.left; along = outDir; onto = inDir; }
    else if (this.alignment === AL.INSTROKE && this.right) { anchor = this.right; along = inDir; onto = outDir; }
    if (anchor && !isZero(along)) { const d = distanceToLine(tf.pt(anchor), along, node, onto); if (d !== null) tf = new T().translate(along[0] * d, along[1] * d).transform(tf); }
    for (const p of [this.cornerPath, ...this.otherPaths]) for (const pt of p) { const q = tf.pt([pt.x, pt.y]); pt.x = q[0]; pt.y = q[1]; }
  }
  splitInstroke(first, d, straight) {
    const ins = this.instroke;
    if (straight && ins.length === 4) {
      const [s, h1, h2, e] = ins; const x = otRound(first[0]), y = otRound(first[1]);
      [[h1, 1 / 3], [h2, 2 / 3]].forEach(([h, f]) => { h.x = otRound(s.x + (x - s.x) * f); h.y = otRound(s.y + (y - s.y) * f); });
      e.x = x; e.y = y; return;
    }
    if (ins.length === 2) { this.path[this.ti].x = otRound(first[0]); this.path[this.ti].y = otRound(first[1]); }
    else {
      const it = ins.map(tup); const t = cubicTForDistance(it.slice().reverse(), d);
      const nc = splitCubicAtT(it[0], it[1], it[2], it[3], 1 - t)[0];
      nc.forEach((p, k) => { ins[k].x = otRound(p[0]); ins[k].y = otRound(p[1]); });
    }
  }
  fixupOutstroke(orig, d) {
    const out = nextSeg(this.path, (this.ti + this.cornerPath.length - 1) % this.path.length);
    if (out.length === 4) { const t = cubicTForDistance(orig, d); const nc = splitCubicAtT(orig[0], orig[1], orig[2], orig[3], t)[1]; [1, 2].forEach((k) => { out[k].x = otRound(nc[k][0]); out[k].y = otRound(nc[k][1]); }); }
  }
  reversePaths() { this.cornerPath = reversePath(this.cornerPath, true); this.otherPaths = this.otherPaths.map((p) => reversePath(p, false)); }
}

// Glyphs-Knoten (x, y, 'l'|'c'|'o'|'q'[s]) -> UFO-Reihenfolge (geschlossen: letzter Knoten zuerst)
const TYPES = { l: 'line', c: 'curve', q: 'qcurve', o: null };
export function glyphsNodesToUfo(nodes, closed) {
  const u = nodes.map((n) => ({ x: n.x, y: n.y, type: TYPES[n.t[0]] === undefined ? 'line' : TYPES[n.t[0]], smooth: n.t.length > 1 && n.t[1] === 's' }));
  if (closed && u.length) u.unshift(u.pop());
  return u;
}
export function ufoToGlyphsNodes(u, closed) {
  const back = { line: 'l', curve: 'c', qcurve: 'q' };
  const out = u.map((n) => ({ x: n.x, y: n.y, t: n.type ? back[n.type] + (n.smooth ? 's' : '') : 'o' }));
  if (closed && out.length) out.push(out.shift());
  return out;
}

// paths: [[ufo-Knoten]] (nur geschlossene Pfade des Layers in Formen-Reihenfolge), corners: [{name, pathIndex, nodeIndex, alignment, scale}]
// getCorner(name) -> { paths: [[ufo-Knoten]] (erster Pfad offen), anchors: {origin, left, right} } | null
export function applyCornerComponents(paths, corners, getCorner, warn, preErase) {
  const todo = []; const used = new Set();
  for (const c of corners) {
    const path = paths[c.pathIndex];
    if (!path) { warn && warn('Eck-Komponente ' + c.name + ' ignoriert: Form ' + c.pathIndex + ' ist kein Pfad.'); continue; }
    const target = path[(c.nodeIndex + 1) % path.length];
    if (!target || !target.type) { warn && warn('Eck-Komponente ' + c.name + ' ignoriert: Knoten ist ein Anfasser.'); continue; }
    const k = c.pathIndex + ':' + c.nodeIndex; if (used.has(k)) continue; used.add(k);
    const cc = getCorner(c.name); if (!cc || !cc.paths.length) { warn && warn('Eck-Komponente ' + c.name + ' nicht gefunden.'); continue; }
    const A = cc.anchors || {};
    todo.push(new Applier({ glyph: paths, pathIndex: c.pathIndex, targetNode: target, alignment: c.alignment || 0, scale: c.scale || null, cornerPath: cc.paths[0].map((n) => ({ ...n })), otherPaths: cc.paths.slice(1).map((p) => p.map((n) => ({ ...n }))), origin: A.origin || [0, 0], left: A.left || null, right: A.right || null, name: c.name }));
  }
  // Glyphs entfernt offene Ecken, bevor es die Ecken ansetzt
  if (todo.length && preErase) for (let i = 0; i < paths.length; i++) if (paths[i].closed !== false) preErase(paths[i]);
  let n = 0;
  for (const cc of todo) { if (!paths[cc.pathIndex].includes(cc.targetNode)) { warn && warn('Eck-Komponente ' + cc.name + ' ignoriert: Knoten wurde mit einer offenen Ecke entfernt.'); continue; } try { cc.apply(); n++; } catch (e) { warn && warn('Eck-Komponente ' + cc.name + ': ' + e.message); } }
  return n;
}

// Illustrator-Punkte ({a, l, r}) <-> UFO-Knoten (für Eck-Komponenten direkt in Illustrator)
const eqP = (p, q) => Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(p[1] - q[1]) < 1e-6;
export function aiToUfo(pts, closed) {
  const out = [], onIdx = [], n = pts.length;
  for (let k = 0; k < n; k++) {
    const prev = k > 0 ? pts[k - 1] : closed ? pts[n - 1] : null, cur = pts[k];
    const curve = prev && (!eqP(prev.r, prev.a) || !eqP(cur.l, cur.a));
    if (curve) { out.push({ x: prev.r[0], y: prev.r[1], type: null }, { x: cur.l[0], y: cur.l[1], type: null }); }
    onIdx.push(out.length); out.push({ x: cur.a[0], y: cur.a[1], type: curve ? 'curve' : 'line' });
  }
  return { nodes: out, onIdx };
}
export function ufoToAi(nodes, closed) {
  let ns = nodes;
  if (closed) { const s = ns.findIndex((q) => q.type); if (s > 0) ns = ns.slice(s).concat(ns.slice(0, s)); }
  const pts = []; let pend = [];
  for (const q of ns) {
    if (!q.type) { pend.push([q.x, q.y]); continue; }
    const a = [q.x, q.y], p = { a, l: a.slice(), r: a.slice() };
    if (pend.length && pts.length) { pts[pts.length - 1].r = pend[0]; p.l = pend[pend.length - 1]; }
    pts.push(p); pend = [];
  }
  if (closed && pend.length && pts.length) { pts[pts.length - 1].r = pend[0]; pts[0].l = pend[pend.length - 1]; }
  return pts;
}
// Eck-Komponente an Punkt `index` eines Illustrator-Pfads ansetzen. corner: {open:[pts], contours:[{pts}], anchors:[{name,x,y}]}
export function applyCornerToAiPath(pts, closed, index, corner, opts = {}) {
  const { nodes, onIdx } = aiToUfo(pts, closed);
  const A = {}; for (const a of corner.anchors || []) if (/^(origin|left|right)$/.test(a.name)) A[a.name] = [a.x, a.y];
  const open = (corner.open || [])[0]; if (!open || open.length < 2) throw new Error('Die Eck-Komponente braucht einen offenen Pfad.');
  const cpath = aiToUfo(open, false).nodes; cpath[0].type = 'line';
  const others = (corner.contours || []).map((c) => aiToUfo(c.pts, true).nodes);
  const paths = [nodes]; const warns = [];
  const n = applyCornerComponents(paths, [{ name: 'corner', pathIndex: 0, nodeIndex: (onIdx[index] - 1 + nodes.length) % nodes.length, alignment: opts.alignment || 0, scale: opts.scale || null }], () => ({ paths: [cpath].concat(others), anchors: A }), (w) => warns.push(w));
  if (!n) throw new Error(warns[0] || 'Eck-Komponente konnte nicht angesetzt werden.');
  return { pts: ufoToAi(paths[0], closed), extra: paths.slice(1).map((p) => ufoToAi(p, true)) };
}

// Kappen-Komponenten (Cap Components, „_cap.*“): ersetzen das Segment zwischen zwei benachbarten Knoten
// (z. B. das Stammende) durch den offenen Pfad der Kappe. Ankerpunkte der Kappe: node1/node2 oder origin
// (Standard: (0,0) und das Pfadende auf gleicher Höhe). „Fit“ skaliert die Breite auf den Abstand der Knoten.
// caps: [{name, pathIndex, nodeIndex, targetIndex?, scale, fit}]; getCap(name) -> {paths, anchors}
export function applyCapComponents(paths, caps, getCap, warn) {
  const todo = [];
  for (const c of caps) {
    const path = paths[c.pathIndex]; if (!path || path.closed === false) { warn && warn('Kappe ' + c.name + ' ignoriert: kein geschlossener Pfad.'); continue; }
    const n = path.length; const n1 = c.n1 || path[(c.nodeIndex + 1) % n];
    if (!n1 || !n1.type) { warn && warn('Kappe ' + c.name + ' ignoriert: Knoten ist ein Anfasser.'); continue; }
    let n2 = c.n2 || null;
    if (!n2 && c.targetIndex != null) n2 = path[(c.targetIndex + 1) % n];
    if (!n2 || !n2.type) { let k = (path.indexOf(n1) + 1) % n; if (k === 0 && path.indexOf(n1) < 0) continue; while (!path[k].type) k = (k + 1) % n; n2 = path[k]; }
    const cc = getCap(c.name); if (!cc || !cc.paths.length || cc.paths[0].length < 2) { warn && warn('Kappe ' + c.name + ' nicht gefunden oder ohne offenen Pfad.'); continue; }
    todo.push({ c, path, n1, n2, cc });
  }
  let done = 0;
  for (const { c, path, n1, n2, cc } of todo) {
    const i1 = path.indexOf(n1), i2 = path.indexOf(n2); if (i1 < 0 || i2 < 0 || i1 === i2) continue;
    const cap = cc.paths[0].map((q) => ({ ...q })); const A = cc.anchors || {};
    const first = cap[0], last = cap[cap.length - 1];
    const a1 = A.node1 || A.origin || [0, 0];
    const a2 = A.node2 || (A.origin ? [a1[0] + (last.x - first.x), a1[1]] : [last.x, a1[1]]);
    const capV = [a2[0] - a1[0], a2[1] - a1[1]], segV = [n2.x - n1.x, n2.y - n1.y];
    const capL = hypot(capV[0], capV[1]), segL = hypot(segV[0], segV[1]);
    if (!capL || !segL) { warn && warn('Kappe ' + c.name + ': Knoten fallen zusammen.'); continue; }
    const sc = c.scale || [1, 1];
    const sx = c.fit ? segL / capL : +sc[0] || 1, sy = +sc[1] || 1;
    /* Ausrichtung wie bei Ecken (Handbuch: „Cap components can be … aligned like corner components“): die Seiten der Kappe folgen
       am Anfang (0), am Ende (1) oder gemittelt (2) der schrägen Stammseite; 4 = senkrecht zum Segment (bisher). c.align fehlt = 4. */
    let k = 0; { const al = c.align == null ? 4 : +c.align; if (al === 0 || al === 1 || al === 2) { const a = angleOf(segV), co = Math.cos(a), si = Math.sin(a);
      const slope = (from, to) => { if (!from || !to) return 0; const d = [to.x - from.x, to.y - from.y]; const dx = d[0] * co + d[1] * si, dy = -d[0] * si + d[1] * co; return Math.abs(dy) < 1e-6 ? 0 : dx / dy; };
      const k1 = slope(n1, path[(i1 - 1 + path.length) % path.length]), k2 = slope(n2, path[(i2 + 1) % path.length]); k = al === 0 ? k1 : al === 1 ? k2 : (k1 + k2) / 2; if (!isFinite(k) || Math.abs(k) > 5) k = 0; } }
    const tf = new T().translate(n1.x, n1.y).rotate(angleOf(segV)).transform([1, 0, k, 1, 0, 0]).scale(sx, sy).rotate(-angleOf(capV)).translate(-a1[0], -a1[1]); // (fontTools-Reihenfolge: zuletzt genannte zuerst)
    for (const q of cap) { const p = tf.pt([q.x, q.y]); q.x = otRound(p[0]); q.y = otRound(p[1]); }
    const others = cc.paths.slice(1).map((p) => p.map((q) => { const r = tf.pt([q.x, q.y]); return { ...q, x: otRound(r[0]), y: otRound(r[1]) }; }));
    const capStart = [cap[0].x, cap[0].y], capEnd = [last.x, last.y];
    // ausgehendes Segment (n2 -> nächster Knoten) am Kappen-Ende beginnen lassen
    const out = nextSeg(path, i2);
    if (out.length === 4) { const o = out.map(tup); const t = cubicTForDistance(o, dist(o[0], capEnd)); const nc = splitCubicAtT(o[0], o[1], o[2], o[3], t)[1]; [1, 2].forEach((k) => { out[k].x = otRound(nc[k][0]); out[k].y = otRound(nc[k][1]); }); }
    // eingehendes Segment (… -> n1) am Kappen-Anfang enden lassen
    const ins = prevSeg(path, i1);
    if (ins.length === 4) { const it = ins.map(tup); const t = cubicTForDistance(it.slice().reverse(), dist(it[3], capStart)); const nc = splitCubicAtT(it[0], it[1], it[2], it[3], 1 - t)[0]; [1, 2].forEach((k) => { ins[k].x = otRound(nc[k][0]); ins[k].y = otRound(nc[k][1]); }); }
    n1.x = capStart[0]; n1.y = capStart[1];
    n2.x = capEnd[0]; n2.y = capEnd[1]; n2.type = last.type || 'line'; n2.smooth = false;
    // Knoten zwischen n1 und n2 (Anfasser) durch das Innere der Kappe ersetzen
    const mid = cap.slice(1, -1).map((q) => ({ x: q.x, y: q.y, type: q.type, smooth: !!q.smooth }));
    const j1 = path.indexOf(n1); let cnt = 0; for (let k = (j1 + 1) % path.length; path[k] !== n2; k = (k + 1) % path.length) cnt++;
    for (let r = 0; r < cnt; r++) { const k = (path.indexOf(n1) + 1) % path.length; path.splice(k, 1); }
    path.splice(path.indexOf(n1) + 1, 0, ...mid);
    for (const p of others) paths.push(p);
    done++;
  }
  return done;
}
// Kappe zwischen den Illustrator-Punkten i und j (benachbart) ansetzen. cap: {open:[pts], contours, anchors}
export function applyCapToAiPath(pts, closed, i, j, cap, opts = {}) {
  const n = pts.length;
  if ((j + 1) % n === i && !((i + 1) % n === j)) { const t = i; i = j; j = t; }
  if ((i + 1) % n !== j || (!closed && j === 0)) throw new Error('Die beiden Punkte müssen auf einem geschlossenen Pfad direkt nebeneinander liegen.');
  if (!closed) throw new Error('Kappen gehen nur auf geschlossenen Pfaden.');
  const { nodes, onIdx } = aiToUfo(pts, closed);
  const A = {}; for (const a of cap.anchors || []) if (/^(origin|node1|node2)$/.test(a.name)) A[a.name] = [a.x, a.y];
  const open = (cap.open || [])[0]; if (!open || open.length < 2) throw new Error('Die Kappen-Komponente braucht einen offenen Pfad.');
  const cpath = aiToUfo(open, false).nodes; cpath[0].type = 'line';
  const others = (cap.contours || []).map((c) => aiToUfo(c.pts, true).nodes);
  const paths = [nodes]; const warns = [];
  const k = applyCapComponents(paths, [{ name: 'cap', pathIndex: 0, n1: nodes[onIdx[i]], n2: nodes[onIdx[j]], fit: opts.fit !== false, scale: opts.scale || null }], () => ({ paths: [cpath].concat(others), anchors: A }), (w) => warns.push(w));
  if (!k) throw new Error(warns[0] || 'Kappe konnte nicht angesetzt werden.');
  return { pts: ufoToAi(paths[0], closed), extra: paths.slice(1).map((p) => ufoToAi(p, true)) };
}
