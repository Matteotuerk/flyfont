// Kurven-Werkzeuge wie in Glyphs 4: Griffe ausgleichen (Tunni), Kurve anpassen (Fit Curve),
// G2-/„super-glatte“ Knoten (Krümmungsstetigkeit) und Glätten (G1).
// Arbeitet direkt auf Illustrator-Punkten {a:[x,y], l:[x,y], r:[x,y]} (l = Griff zum vorherigen, r = zum nächsten Knoten).

const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const mul = (p, s) => [p[0] * s, p[1] * s];
const len = (p) => Math.hypot(p[0], p[1]);
const cross = (p, q) => p[0] * q[1] - p[1] * q[0];
const near = (p, q, e = 1e-6) => Math.abs(p[0] - q[0]) < e && Math.abs(p[1] - q[1]) < e;
const cp = (pt) => ({ a: pt.a.slice(), l: pt.l.slice(), r: pt.r.slice() });

// Segmente eines Pfads: i -> i+1 (bei geschlossenen auch letztes -> erstes)
function segments(n, closed) { const s = []; for (let i = 0; i < (closed ? n : n - 1); i++) s.push([i, (i + 1) % n]); return s; }
const isCurve = (pts, i, j) => !near(pts[i].r, pts[i].a) || !near(pts[j].l, pts[j].a);
// Segment betroffen, wenn beide Endknoten markiert sind (oder keine Auswahl angegeben)
const segSel = (sel, i, j) => !sel || (sel.has(i) && sel.has(j));

// Schnittpunkt der beiden Griff-Geraden (Tunni-Punkt); null bei parallelen Griffen
function tunni(p0, p1, p2, p3) {
  const d1 = sub(p1, p0), d2 = sub(p2, p3), den = cross(d1, d2);
  if (Math.abs(den) < 1e-9 * (len(d1) * len(d2) + 1e-12)) return null;
  const t = cross(sub(p3, p0), d2) / den;
  const u = cross(sub(p3, p0), d1) / den;
  if (t <= 0 || u <= 0) return null; // Griffe zeigen auseinander (S-Kurve): kein sinnvoller Tunni-Punkt
  return add(p0, mul(d1, t));
}

// Spannung eines Segments als Anteil der Strecke Knoten→Tunni-Punkt (0..1+), je Griff
export function segmentTension(p0, p1, p2, p3) {
  const X = tunni(p0, p1, p2, p3); if (!X) return null;
  return { a: len(sub(p1, p0)) / len(sub(X, p0)), b: len(sub(p2, p3)) / len(sub(X, p3)), X };
}

// Griffe ausgleichen: beide Griffe eines Segments auf die mittlere Spannung setzen (Form bleibt sehr nah)
export function balanceHandles(pts, closed, sel) {
  const out = pts.map(cp), S = sel ? new Set(sel) : null; let changed = 0;
  for (const [i, j] of segments(out.length, closed)) {
    if (!segSel(S, i, j) || !isCurve(out, i, j)) continue;
    const p0 = out[i].a, p3 = out[j].a, T = segmentTension(p0, out[i].r, out[j].l, p3);
    if (!T) continue;
    const m = (T.a + T.b) / 2;
    out[i].r = add(p0, mul(sub(T.X, p0), m)); out[j].l = add(p3, mul(sub(T.X, p3), m)); changed++;
  }
  return { pts: out, changed };
}

// Kurve anpassen: Griffe auf feste Prozent der Strecke zum Tunni-Punkt (Glyphs-Standard: 57 % rund … 80 % eckig)
// Bei Linien-Segmenten werden (optional) Griffe in Richtung der Nachbar-Tangenten erzeugt.
export function fitCurve(pts, closed, sel, percent = 57, percent2 = null) {
  const pa = percent / 100, pb = (percent2 == null ? percent : percent2) / 100;
  const out = pts.map(cp), S = sel ? new Set(sel) : null; let changed = 0;
  for (const [i, j] of segments(out.length, closed)) {
    if (!segSel(S, i, j) || !isCurve(out, i, j)) continue;
    const p0 = out[i].a, p3 = out[j].a, X = tunni(p0, out[i].r, out[j].l, p3);
    if (!X) continue;
    out[i].r = add(p0, mul(sub(X, p0), pa)); out[j].l = add(p3, mul(sub(X, p3), pb)); changed++;
  }
  return { pts: out, changed };
}

// Glätten (G1): Griffe an Knoten kollinear machen, Längen bleiben
export function smoothNodes(pts, closed, sel) {
  const out = pts.map(cp), n = out.length; let changed = 0;
  for (let k = 0; k < n; k++) {
    if (sel && !sel.includes(k)) continue;
    if (!closed && (k === 0 || k === n - 1)) continue;
    const q = out[k], hl = sub(q.l, q.a), hr = sub(q.r, q.a), ll = len(hl), lr = len(hr);
    if (ll < 1e-6 && lr < 1e-6) continue;
    let dir;
    if (ll < 1e-6) dir = mul(hr, 1 / lr);
    else if (lr < 1e-6) dir = mul(hl, -1 / ll);
    else { const d = sub(mul(hr, 1 / lr), mul(hl, 1 / ll)); const dl = len(d); if (dl < 1e-9) continue; dir = mul(d, 1 / dl); }
    if (ll >= 1e-6) q.l = sub(q.a, mul(dir, ll));
    if (lr >= 1e-6) q.r = add(q.a, mul(dir, lr));
    changed++;
  }
  return { pts: out, changed };
}

// Krümmung am Anfang eines kubischen Segments (p0 Knoten, p1 Griff, p2 nächster Griff): κ = 2/3 · h / a²
export function endCurvature(p0, p1, p2) {
  const a = sub(p1, p0), al = len(a); if (al < 1e-9) return null;
  return (2 / 3) * cross(a, sub(p2, p1)) / (al * al * al);
}

// G2-Knoten („super-glatt“): Krümmung links = rechts.
// mode 'node' (Standard, wie „Harmonisieren“): Knoten wandert auf der Griff-Geraden, Griffe bleiben stehen.
// mode 'handles': Knoten bleibt, die beiden Griffe werden gegengleich verlängert/verkürzt.
// Übergang Kurve→Gerade: der ferne Griff der Kurve wird auf die Tangente gelegt (Krümmung 0 am Knoten).
export function makeG2(pts, closed, sel, mode = 'node') {
  let out = smoothNodes(pts, closed, sel).pts; const n = out.length; let changed = 0; const skipped = [];
  for (let k = 0; k < n; k++) {
    if (sel && !sel.includes(k)) continue;
    if (!closed && (k === 0 || k === n - 1)) { skipped.push({ index: k, why: 'Endpunkt eines offenen Pfads' }); continue; }
    const pi = (k - 1 + n) % n, ni = (k + 1) % n, q = out[k];
    const inCurve = isCurve(out, pi, k), outCurve = isCurve(out, k, ni);
    if (!inCurve && !outCurve) { skipped.push({ index: k, why: 'zwischen zwei Geraden' }); continue; }
    if (inCurve !== outCurve) {
      // Kurve trifft Gerade: Tangente = Richtung der Geraden; d = Laufrichtung am Knoten
      const d0 = inCurve ? sub(out[ni].a, q.a) : sub(q.a, out[pi].a), dl = len(d0);
      if (dl < 1e-9) continue; const d = mul(d0, 1 / dl), dot = (p) => (p[0] - q.a[0]) * d[0] + (p[1] - q.a[1]) * d[1];
      if (inCurve) {
        const hl = len(sub(q.l, q.a)) || len(sub(out[pi].a, q.a)) / 3; q.l = sub(q.a, mul(d, hl)); q.r = q.a.slice();
        const s = dot(out[pi].r); // ferner Griff auf die Tangente (hinter dem nahen Griff)
        if (s < -hl) out[pi].r = add(q.a, mul(d, s)); else skipped.push({ index: k, why: 'Kurve zu kurz für G2 zur Geraden' });
      } else {
        const hr = len(sub(q.r, q.a)) || len(sub(out[ni].a, q.a)) / 3; q.r = add(q.a, mul(d, hr)); q.l = q.a.slice();
        const s = dot(out[ni].l);
        if (s > hr) out[ni].l = add(q.a, mul(d, s)); else skipped.push({ index: k, why: 'Kurve zu kurz für G2 zur Geraden' });
      }
      changed++; continue;
    }
    // Kurve–Kurve: h = Abstand des zweiten Griffs von der Tangente
    const h1v = sub(q.r, q.l), L = len(h1v); if (L < 1e-9) continue;
    const u = mul(h1v, 1 / L);
    const h1 = Math.abs(cross(u, sub(out[pi].r, q.l))), h2 = Math.abs(cross(u, sub(out[ni].l, q.r)));
    if (h1 < 1e-9 && h2 < 1e-9) continue; // gerade Strecke: schon G2
    if (mode === 'handles') {
      const a1 = len(sub(q.l, q.a)), a2 = len(sub(q.r, q.a)), g = Math.sqrt(a1 * a2);
      const r = Math.pow((h1 + 1e-12) / (h2 + 1e-12), 0.25);
      q.l = sub(q.a, mul(u, g * r)); q.r = add(q.a, mul(u, g / r));
    } else {
      const s1 = Math.sqrt(h1), s2 = Math.sqrt(h2), f = s1 / (s1 + s2);
      q.a = add(q.l, mul(h1v, f));
    }
    changed++;
  }
  return { pts: out, changed, skipped };
}

// Krümmungssprung je Knoten (für Anzeige/Prüfung): |κ_links - κ_rechts| / max(|κ|)
export function curvatureJumps(pts, closed) {
  const n = pts.length, res = [];
  for (let k = 0; k < n; k++) {
    if (!closed && (k === 0 || k === n - 1)) continue;
    const pi = (k - 1 + n) % n, ni = (k + 1) % n, q = pts[k];
    const kin = isCurve(pts, pi, k) ? endCurvature(q.a, q.l, pts[pi].r) : 0;
    const kout = isCurve(pts, k, ni) ? endCurvature(q.a, q.r, pts[ni].l) : 0;
    if (kin == null || kout == null) continue;
    // Vorzeichen: eingehend rückwärts gemessen -> umdrehen
    const a = -kin, b = kout, m = Math.max(Math.abs(a), Math.abs(b));
    res.push({ index: k, left: a, right: b, jump: m < 1e-12 ? 0 : Math.abs(a - b) / m });
  }
  return res;
}

// Handbuch (Fit Curve −/+): Spannung der gewählten Kurvensegmente gleichmäßig um delta (Anteil, z. B. 0.02) ändern;
// jeder Griff behält seine Richtung, sein Anteil an der Strecke zum Tunni-Schnittpunkt wächst/schrumpft
export function nudgeTension(pts, closed, sel, delta) {
  const out = pts.map(cp), S = sel ? new Set(sel) : null; let changed = 0;
  for (const [i, j] of segments(out.length, closed)) {
    if (!segSel(S, i, j) || !isCurve(out, i, j)) continue;
    const p0 = out[i].a, p3 = out[j].a, X = tunni(p0, out[i].r, out[j].l, p3); if (!X) continue;
    const da = len(sub(X, p0)), db = len(sub(X, p3)); if (da < 1e-6 || db < 1e-6) continue;
    const fa = Math.max(0.05, Math.min(1.2, len(sub(out[i].r, p0)) / da + delta)), fb = Math.max(0.05, Math.min(1.2, len(sub(out[j].l, p3)) / db + delta));
    out[i].r = add(p0, mul(sub(X, p0), fa)); out[j].l = add(p3, mul(sub(X, p3), fb)); changed++;
  }
  return { pts: out, changed };
}
