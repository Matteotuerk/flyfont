// Slanter: schräg stellen (Oblique) mit Korrekturen – eigene Umsetzung.
// 1. Scherung um eine Drehpunkt-Höhe (wie Glyphs: halbe x-Höhe), Höhen bleiben gleich.
// 2. Strichstärke erhalten: jede Kante wird um so viel nach außen versetzt, wie die Scherung sie dünner macht
//    (senkrechte Stämme werden um 1/cos(Winkel) dünner, waagrechte gar nicht, Bögen je nach Richtung).
//    Die Dicke wird pro Segment gemessen (Strahl quer durch die Form), Ecken werden als Gehrung verschoben.
// 3. Senkrechte Extrempunkte: nach der Scherung liegen die alten senkrechten Extreme schräg; neue Extreme
//    werden eingefügt und die schrägen Knoten entfernt (Kurven werden per Ausgleichsrechnung zusammengeführt).

const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const mul = (p, s) => [p[0] * s, p[1] * s];
const dot = (p, q) => p[0] * q[0] + p[1] * q[1];
const cross = (p, q) => p[0] * q[1] - p[1] * q[0];
const len = (p) => Math.hypot(p[0], p[1]);
const unit = (p) => { const l = len(p); return l < 1e-12 ? [0, 0] : [p[0] / l, p[1] / l]; };
const eq = (p, q) => Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9;
const bez = (p0, p1, p2, p3, t) => { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; };
const dbez = (p0, p1, p2, p3, t) => { const u = 1 - t; return [3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]), 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1])]; };

function segOf(pts, i) { const n = pts.length, p = pts[i], q = pts[(i + 1) % n]; return [p.a, p.r, q.l, q.a]; }
function edges(contours, steps = 24) {
  const e = [];
  for (const c of contours) { const n = c.pts.length; for (let i = 0; i < n; i++) { const s = segOf(c.pts, i); let prev = s[0]; const straight = eq(s[0], s[1]) && eq(s[2], s[3]); const m = straight ? 1 : steps; for (let k = 1; k <= m; k++) { const cur = k === m ? s[3] : bez(...s, k / m); e.push([prev, cur]); prev = cur; } } }
  return e;
}
// Windungszahl (nonzero) an einem Punkt
function winding(E, pt) {
  let w = 0;
  for (const [a, b] of E) {
    if ((a[1] > pt[1]) === (b[1] > pt[1])) continue;
    const x = a[0] + (pt[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0]);
    if (x > pt[0]) w += b[1] > a[1] ? 1 : -1;
  }
  return w;
}
// Abstand bis zur nächsten Kante entlang eines Strahls
function ray(E, o, d) {
  let best = Infinity;
  for (const [a, b] of E) {
    const e = sub(b, a), den = cross(d, e); if (Math.abs(den) < 1e-12) continue;
    const ao = sub(a, o), t = cross(ao, e) / den, u = cross(ao, d) / den;
    if (t > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9 && t < best) best = t;
  }
  return best;
}

// Senkrechte Extreme in kubischen Segmenten einfügen (dx/dt = 0); gibt neue Punkte zurück
function splitAt(s, t) {
  const [p0, p1, p2, p3] = s, L = (p, q) => add(p, mul(sub(q, p), t));
  const a = L(p0, p1), b = L(p1, p2), c = L(p2, p3), d = L(a, b), e = L(b, c), f = L(d, e);
  return [[p0, a, d, f], [f, e, c, p3]];
}
function xExtremaT(s) {
  const [p0, p1, p2, p3] = s.map((p) => p[0]);
  const A = -p0 + 3 * p1 - 3 * p2 + p3, B = 2 * (p0 - 2 * p1 + p2), C = p1 - p0, out = [];
  if (Math.abs(A) < 1e-12) { if (Math.abs(B) > 1e-12) out.push(-C / B); }
  else { const D = B * B - 4 * A * C; if (D >= 0) { const r = Math.sqrt(D); out.push((-B + r) / (2 * A), (-B - r) / (2 * A)); } }
  return out.filter((t) => t > 0.02 && t < 0.98).sort((a, b) => a - b);
}
function addXExtremes(pts) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const s = segOf(pts, i), cur = { ...pts[i], a: pts[i].a.slice(), l: pts[i].l.slice(), r: pts[i].r.slice() };
    out.push(cur);
    if (eq(s[0], s[1]) && eq(s[2], s[3])) continue;
    let ts = xExtremaT(s), rest = s, last = cur, prevT = 0;
    for (const t of ts) {
      const tt = (t - prevT) / (1 - prevT), [s1, s2] = splitAt(rest, tt);
      last.r = s1[1]; const node = { a: s1[3], l: s1[2], r: s2[1], added: true }; out.push(node); last = node; rest = s2; prevT = t;
    }
    if (ts.length) { last.r = rest[1]; if ((i + 1) % n === 0) out[0].l = rest[2]; else pts[(i + 1) % n]._l = rest[2]; }
  }
  for (const p of out) if (p._l) { p.l = p._l; delete p._l; }
  for (const p of pts) delete p._l;
  return out;
}
// Zwei Kurvensegmente (über einen Knoten) durch eines ersetzen: Endpunkte und End-Tangenten fest, Griffe per Ausgleichsrechnung
export function mergeSegments(s1, s2) {
  const P0 = s1[0], P3 = s2[3];
  const u0 = unit(sub(s1[1], s1[0])), u3 = unit(sub(s2[2], s2[3]));
  const smp = []; for (const s of [s1, s2]) for (let k = (s === s1 ? 0 : 1); k <= 16; k++) smp.push(bez(...s, k / 16));
  const cl = [0]; for (let i = 1; i < smp.length; i++) cl.push(cl[i - 1] + len(sub(smp[i], smp[i - 1])));
  let ts = cl.map((c) => c / cl[cl.length - 1]), a = len(sub(P3, P0)) / 3, b = a;
  for (let it = 0; it < 4; it++) {
    let m11 = 0, m12 = 0, m22 = 0, r1 = 0, r2 = 0;
    for (let i = 0; i < smp.length; i++) {
      const t = ts[i], u = 1 - t, B0 = u * u * u, B1 = 3 * u * u * t, B2 = 3 * u * t * t, B3 = t * t * t;
      const base = add(mul(P0, B0 + B1), mul(P3, B2 + B3)), A1 = mul(u0, B1), A2 = mul(u3, B2), R = sub(smp[i], base);
      m11 += dot(A1, A1); m12 += dot(A1, A2); m22 += dot(A2, A2); r1 += dot(A1, R); r2 += dot(A2, R);
    }
    const det = m11 * m22 - m12 * m12; if (Math.abs(det) < 1e-12) break;
    a = (r1 * m22 - r2 * m12) / det; b = (m11 * r2 - m12 * r1) / det;
    if (!(a > 0) || !(b > 0)) { a = b = len(sub(P3, P0)) / 3; break; }
    // Parameter nachführen (nächster Punkt auf der neuen Kurve)
    const c = [P0, add(P0, mul(u0, a)), add(P3, mul(u3, b)), P3];
    ts = ts.map((t, i) => { const d = dbez(...c, t), q = bez(...c, t), dd = dot(d, d); return dd < 1e-12 ? t : Math.min(1, Math.max(0, t + dot(sub(smp[i], q), d) / dd)); });
  }
  const c = [P0, add(P0, mul(u0, a)), add(P3, mul(u3, b)), P3];
  let err = 0; for (let i = 0; i < smp.length; i++) err = Math.max(err, len(sub(bez(...c, ts[i]), smp[i])));
  return { seg: c, err };
}

// contours: [{pts:[{a,l,r}], ...}] (geschlossen, Koordinaten relativ zur Grundlinie)
// opts: {angle (Grad, positiv = nach rechts), originY, thickness (0..1, Standard 1), maxStem, extremes (bool), tolerance}
export function slantContours(contours, opts = {}) {
  const t = Math.tan((opts.angle || 0) * Math.PI / 180), oy = opts.originY || 0, strength = opts.thickness == null ? 1 : +opts.thickness;
  const maxStem = opts.maxStem || 400, tol = opts.tolerance == null ? 1 : opts.tolerance;
  const A = (v) => [v[0] + t * v[1], v[1]], X = (p) => [p[0] + t * (p[1] - oy), p[1]];
  const E = edges(contours);
  const report = { nodes: 0, offsetMax: 0, removed: 0, added: 0, kept: 0 };
  const out = contours.map((c) => {
    const pts = c.pts, n = pts.length, Ec = edges([c]);
    // Loch oder Außenkontur? (eigene Innenseite leer = Loch). Unabhängig von Überlappungen anderer Konturen.
    let hole = false;
    for (let i = 0; i < n; i++) {
      const s = segOf(pts, i), m = bez(...s, 0.5), tg = unit(dbez(...s, 0.5)); if (!len(tg)) continue;
      let q = add(m, mul([tg[1], -tg[0]], 0.5)); if (winding(Ec, q) === 0) q = add(m, mul([-tg[1], tg[0]], 0.5));
      if (winding(Ec, q) !== 0) { // Verschachtelungstiefe (wie „Pfadrichtung korrigieren“): ungerade = Loch
        let depth = 0; for (const o2 of contours) if (o2 !== c && winding(edges([o2], 8), pts[i].a) !== 0) depth++;
        hole = depth % 2 === 1; break;
      }
    }
    // 1) benötigter Versatz: Dicke w quer zur Kante, Scherung macht sie w/k dünner -> je Seite w/2·(1-1/k)
    const outward = (pt, tg) => { let nm = [tg[1], -tg[0]]; if ((winding(Ec, add(pt, mul(nm, 0.5))) !== 0) !== hole) nm = mul(nm, -1); return nm; };
    const need = (pt, tg) => {
      if (!strength || !t || !len(tg)) return 0;
      const nm = outward(pt, tg), w = ray(E, add(pt, mul(nm, -0.01)), mul(nm, -1));
      if (!isFinite(w) || w > maxStem) return 0;
      return (w / 2) * (1 - 1 / len(A(tg))) * strength;
    };
    const isLine = (i) => { const s2 = segOf(pts, i); return eq(s2[0], s2[1]) && eq(s2[2], s2[3]); };
    const seg = [];
    for (let i = 0; i < n; i++) {
      const s2 = segOf(pts, i); let tg = unit(dbez(...s2, 0.5)); if (!len(tg)) tg = unit(sub(s2[3], s2[0]));
      const m = bez(...s2, 0.5), nm = outward(m, tg);
      seg.push({ line: isLine(i), mid: need(m, tg), side: Math.sign(cross(tg, nm)) || 1 });
    }
    // Richtungen an jedem Knoten (Original)
    const dirIn = (i) => { const p = pts[i], prev = pts[(i - 1 + n) % n]; return unit(eq(p.l, p.a) ? sub(p.a, prev.r && !eq(prev.r, prev.a) && isLine((i - 1 + n) % n) === false ? prev.r : prev.a) : sub(p.a, p.l)); };
    const dirOut = (i) => { const p = pts[i], next = pts[(i + 1) % n]; return unit(eq(p.r, p.a) ? sub(!eq(next.l, next.a) ? next.l : next.a, p.a) : sub(p.r, p.a)); };
    const nodeNeed = pts.map((p, i) => {
      const si = (i - 1 + n) % n;
      return { inn: seg[si].line ? seg[si].mid : need(p.a, dirIn(i)), out: seg[i].line ? seg[i].mid : need(p.a, dirOut(i)) };
    });
    // 2) Scheren
    let np = pts.map((p) => ({ a: X(p.a), l: X(p.l), r: X(p.r) }));
    const normalAt = (dir, side) => { const u = unit(dir); return side > 0 ? [-u[1], u[0]] : [u[1], -u[0]]; };
    const perp = (u) => [-u[1], u[0]];
    // 3a) Knoten verschieben (glatt: entlang der Normalen; Ecke: Gehrung)
    const smooth = [], delta = [];
    for (let i = 0; i < n; i++) {
      const p = np[i], prev = np[(i - 1 + n) % n], next = np[(i + 1) % n];
      const din = eq(p.l, p.a) ? sub(p.a, eq(prev.r, prev.a) ? prev.a : prev.r) : sub(p.a, p.l), dout = eq(p.r, p.a) ? sub(eq(next.l, next.a) ? next.a : next.l, p.a) : sub(p.r, p.a);
      const n1 = normalAt(din, seg[(i - 1 + n) % n].side), n2 = normalAt(dout, seg[i].side), o1 = nodeNeed[i].inn, o2 = nodeNeed[i].out;
      const sm = Math.abs(cross(unit(din), unit(dout))) < 0.03 && dot(din, dout) > 0; smooth.push(sm);
      let d;
      if (sm) d = mul(unit(add(n1, n2)), (o1 + o2) / 2);
      else { const det = cross(n1, n2); if (Math.abs(det) < 0.05) d = mul(unit(add(n1, n2)), (o1 + o2) / 2); else { d = [(o1 * n2[1] - o2 * n1[1]) / det, (n1[0] * o2 - n2[0] * o1) / det]; const L = len(d), cap = 3 * Math.max(Math.abs(o1), Math.abs(o2)); if (L > cap) d = mul(d, cap / L); } }
      delta.push(d); report.offsetMax = Math.max(report.offsetMax, Math.abs(o1), Math.abs(o2));
    }
    // 3b) Griffe drehen, damit auch die Kurvenmitten den richtigen Versatz bekommen (Ausgleichsrechnung).
    // Unbekannte: Drehwinkel φ je Griff-Paar (glatter Knoten) bzw. je Griff (Ecke).
    const vid = []; let nv = 0;
    for (let i = 0; i < n; i++) { if (smooth[i]) { vid.push({ l: nv, r: nv }); nv++; } else { vid.push({ l: nv, r: nv + 1 }); nv += 2; } }
    const rows = [];
    for (let i = 0; i < n; i++) {
      if (seg[i].line) continue;
      const j = i, k = (i + 1) % n, P0 = np[j].a, P1 = np[j].r, P2 = np[k].l, P3 = np[k].a;
      if (eq(P1, P0) && eq(P2, P3)) continue;
      let tg = unit(dbez(P0, P1, P2, P3, 0.5)); const nm = normalAt(tg, seg[i].side);
      const base = mul(add(add(delta[j], mul(delta[j], 3)), add(mul(delta[k], 3), delta[k])), 1 / 8);
      const row = new Array(nv).fill(0);
      if (!eq(P1, P0)) { const L = len(sub(P1, P0)), u = unit(sub(P1, P0)); row[vid[j].r] += (3 / 8) * L * dot(perp(u), nm); }
      if (!eq(P2, P3)) { const L = len(sub(P2, P3)), u = unit(sub(P2, P3)); row[vid[k].l] += (3 / 8) * L * dot(perp(u), nm); }
      rows.push({ row, rhs: seg[i].mid - dot(base, nm) });
    }
    const phi = new Array(nv).fill(0);
    if (rows.length && nv) {
      const lam = 1e-3, M = Array.from({ length: nv }, () => new Array(nv).fill(0)), v = new Array(nv).fill(0);
      for (const { row, rhs } of rows) for (let a = 0; a < nv; a++) { if (!row[a]) continue; v[a] += row[a] * rhs; for (let b2 = 0; b2 < nv; b2++) M[a][b2] += row[a] * row[b2]; }
      let tr = 0; for (let a = 0; a < nv; a++) tr += M[a][a]; const reg = Math.max(lam, 0.15 * tr / nv); for (let a = 0; a < nv; a++) M[a][a] += reg;
      // Gauß
      for (let c2 = 0; c2 < nv; c2++) {
        let piv = c2; for (let r2 = c2 + 1; r2 < nv; r2++) if (Math.abs(M[r2][c2]) > Math.abs(M[piv][c2])) piv = r2;
        [M[c2], M[piv]] = [M[piv], M[c2]]; [v[c2], v[piv]] = [v[piv], v[c2]];
        const d0 = M[c2][c2]; if (Math.abs(d0) < 1e-12) continue;
        for (let r2 = 0; r2 < nv; r2++) { if (r2 === c2) continue; const f = M[r2][c2] / d0; if (!f) continue; for (let c3 = c2; c3 < nv; c3++) M[r2][c3] -= f * M[c2][c3]; v[r2] -= f * v[c2]; }
      }
      for (let a = 0; a < nv; a++) phi[a] = Math.abs(M[a][a]) > 1e-12 ? Math.max(-0.2, Math.min(0.2, v[a] / M[a][a])) : 0;
    }
    np = np.map((p, i) => {
      const d = delta[i]; if (!len(d) && !phi[vid[i].l] && !phi[vid[i].r]) return p;
      report.nodes++;
      const a2 = add(p.a, d);
      const rot = (h, f) => { if (eq(h, p.a)) return a2; const L = len(sub(h, p.a)), u = unit(sub(h, p.a)); return add(add(h, d), mul(perp(u), L * f)); };
      return { a: a2, l: rot(p.l, phi[vid[i].l]), r: rot(p.r, phi[vid[i].r]) };
    });
    // 4) senkrechte Extreme
    if (opts.extremes && t) {
      const wasVert = pts.map((p, i) => { const prev = pts[(i - 1 + n) % n], next = pts[(i + 1) % n]; const din = eq(p.l, p.a) ? null : sub(p.a, p.l), dout = eq(p.r, p.a) ? null : sub(p.r, p.a); if (!din || !dout) return false; const ui = unit(din), uo = unit(dout); return Math.abs(ui[0]) < 0.02 && Math.abs(uo[0]) < 0.02 && Math.abs(cross(ui, uo)) < 0.02 && !eq(prev.a, p.a) && !eq(next.a, p.a); });
      np.forEach((p, i) => { p.wasVert = wasVert[i]; });
      let ex = addXExtremes(np);
      report.added += ex.filter((p) => p.added).length;
      // schräge Ex-Extreme entfernen, wenn die Zusammenführung genau genug ist
      let changed = true;
      while (changed) {
        changed = false;
        for (let i = 0; i < ex.length && ex.length > 3; i++) {
          if (!ex[i].wasVert) continue;
          const m = ex.length, pi = (i - 1 + m) % m, ni = (i + 1) % m;
          const s1 = [ex[pi].a, ex[pi].r, ex[i].l, ex[i].a], s2 = [ex[i].a, ex[i].r, ex[ni].l, ex[ni].a];
          if (eq(s1[0], s1[1]) && eq(s1[2], s1[3])) { ex[i].wasVert = false; report.kept++; continue; }
          const f = mergeSegments(s1, s2);
          if (f.err > tol) { ex[i].wasVert = false; report.kept++; continue; }
          ex[pi].r = f.seg[1]; ex[ni].l = f.seg[2]; ex.splice(i, 1); report.removed++; changed = true; break;
        }
      }
      np = ex.map((p) => ({ a: p.a, l: p.l, r: p.r }));
    }
    return { ...c, pts: np };
  });
  return { contours: out, report };
}

// Anker mitscheren (ohne Versatz)
export function slantPoint(p, angle, originY) { const t = Math.tan(angle * Math.PI / 180); return [p[0] + t * (p[1] - originY), p[1]]; }
