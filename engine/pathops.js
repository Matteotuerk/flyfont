// Pfad-Befehle wie im Menü „Pfad“ und den Filtern von Glyphs, für Pfade aus Illustrator.
// Datenform: {closed, pts:[{a,l,r,sel,smooth}]} (absolute Koordinaten; sel = Auswahl wie in pointedit.js)
import { correctPathDirection, addExtremes } from './fontbuilder.js';
import { offsetContour, strokeContour } from './stroke.js';
import { removeOverlap, subtractContours, intersectContours, uniteContours } from './overlap.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const len = (v) => Math.hypot(v[0], v[1]);
const norm = (v) => { const l = len(v); return l < 1e-9 ? [0, 0] : [v[0] / l, v[1] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const same = (a, b, e = 0.01) => Math.abs(a[0] - b[0]) < e && Math.abs(a[1] - b[1]) < e;
const cp = (q) => ({ a: q.a.slice(), l: q.l.slice(), r: q.r.slice(), sel: q.sel || '', smooth: !!q.smooth });
const copyPath = (p) => ({ ...p, pts: p.pts.map(cp) });
const isCurve = (p, q) => !same(p.r, p.a) || !same(q.l, q.a);
function bez(s, t) { const u = 1 - t; return [u * u * u * s[0][0] + 3 * u * u * t * s[1][0] + 3 * u * t * t * s[2][0] + t * t * t * s[3][0], u * u * u * s[0][1] + 3 * u * u * t * s[1][1] + 3 * u * t * t * s[2][1] + t * t * t * s[3][1]]; }
function splitAt(s, t) { const a = lerp(s[0], s[1], t), b = lerp(s[1], s[2], t), c = lerp(s[2], s[3], t), d = lerp(a, b, t), e = lerp(b, c, t), f = lerp(d, e, t); return [[s[0], a, d, f], [f, e, c, s[3]]]; }
const seg = (P, i) => { const n = P.pts.length, p = P.pts[i], q = P.pts[(i + 1) % n]; return [p.a, p.r, q.l, q.a]; };
const selIdx = (P) => P.pts.map((q, i) => (q.sel ? i : -1)).filter((i) => i >= 0);
const anySel = (paths) => paths.some((P) => P.pts.some((q) => q.sel));
// Richtung, in der der Pfad am Knoten ankommt / weitergeht
function dirIn(P, i) { const n = P.pts.length, q = P.pts[i], p = P.pts[(i - 1 + n) % n]; let d = sub(q.a, q.l); if (len(d) < 1e-6) d = sub(q.a, p.r); if (len(d) < 1e-6) d = sub(q.a, p.a); return norm(d); }
function dirOut(P, i) { const n = P.pts.length, q = P.pts[i], nx = P.pts[(i + 1) % n]; let d = sub(q.r, q.a); if (len(d) < 1e-6) d = sub(nx.l, q.a); if (len(d) < 1e-6) d = sub(nx.a, q.a); return norm(d); }

// ---- Pfadrichtung ----
export function reverseContour(P) {
  const pts = P.pts.slice().reverse().map((q) => ({ ...cp(q), l: q.r.slice(), r: q.l.slice() }));
  if (P.closed && pts.length) pts.unshift(pts.pop()); // Startpunkt bleibt derselbe (wie Glyphs)
  return { ...P, pts };
}
export function correctDirection(paths) {
  const closed = paths.map((P, i) => ({ P, i })).filter((x) => x.P.closed && x.P.pts.length > 2);
  const flags = []; correctPathDirection(closed.map((x) => ({ pts: x.P.pts })), flags);
  const out = paths.map(copyPath); let n = 0;
  closed.forEach((x, k) => { if (flags[k]) { out[x.i] = reverseContour(x.P); n++; } });
  // wie Glyphs: Startpunkt jeder geschlossenen Kontur auf den untersten (bei Gleichstand linkesten) Punkt setzen
  for (const x of closed) { const P = out[x.i]; let k = 0; P.pts.forEach((q, j) => { const b = P.pts[k].a; if (q.a[1] < b[1] - 1e-9 || (Math.abs(q.a[1] - b[1]) <= 1e-9 && q.a[0] < b[0])) k = j; }); if (k) out[x.i] = makeFirstNode(P, k); }
  return { paths: out, changed: n };
}
// ---- Startpunkt / Knoten duplizieren ----
export function makeFirstNode(P, k) {
  if (!P.closed) return k === P.pts.length - 1 ? reverseContour({ ...P, closed: false, pts: P.pts }) : copyPath(P);
  const pts = P.pts.map(cp); return { ...P, pts: pts.slice(k).concat(pts.slice(0, k)) };
}
export function duplicateNode(P, k) {
  const pts = P.pts.map(cp), q = pts[k];
  const a = { ...cp(q), r: q.a.slice() }, b = { ...cp(q), l: q.a.slice(), smooth: false, sel: '' };
  pts.splice(k, 1, a, b); return { ...P, pts };
}
// ---- Extrempunkte ----
export function addExtremesPath(P, force) {
  if (P.closed) return { ...P, pts: addExtremes(P.pts.map(cp), force).map((q) => ({ ...q, sel: q.sel || '' })) };
  const loop = addExtremes(P.pts.map(cp).concat([cp(P.pts[P.pts.length - 1])]), force); // offener Pfad: letztes Segment nicht schließen
  const end = P.pts[P.pts.length - 1]; const i = loop.findIndex((q, j) => j > 0 && same(q.a, end.a) && j >= loop.length - 3);
  return { ...P, pts: loop.slice(0, i > 0 ? i + 1 : loop.length - 1) };
}
// ---- Aufräumen (Tidy up Paths) ----
export function tidyUp(P) {
  let pts = P.pts.map(cp), removed = 0;
  for (const q of pts) { if (len(sub(q.l, q.a)) < 0.5) q.l = q.a.slice(); if (len(sub(q.r, q.a)) < 0.5) q.r = q.a.slice(); }
  // Kurven, deren Griffe auf der Sehne liegen, werden Linien
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length; if (!P.closed && j === 0) break;
    const p = pts[i], q = pts[j]; if (!isCurve(p, q)) continue;
    const c = sub(q.a, p.a), L = len(c); if (L < 1e-6) continue;
    const off = (h) => Math.abs((h[0] - p.a[0]) * c[1] - (h[1] - p.a[1]) * c[0]) / L;
    const t1 = ((p.r[0] - p.a[0]) * c[0] + (p.r[1] - p.a[1]) * c[1]) / (L * L), t2 = ((q.l[0] - p.a[0]) * c[0] + (q.l[1] - p.a[1]) * c[1]) / (L * L);
    if (off(p.r) < 0.3 && off(q.l) < 0.3 && t1 >= -0.01 && t1 <= 1.01 && t2 >= -0.01 && t2 <= 1.01) { p.r = p.a.slice(); q.l = q.a.slice(); }
  }
  let again = true;
  while (again && pts.length > (P.closed ? 3 : 2)) {
    again = false;
    for (let i = 0; i < pts.length; i++) {
      const n = pts.length; if (!P.closed && (i === 0 || i === n - 1)) continue;
      const p = pts[(i - 1 + n) % n], q = pts[i], r = pts[(i + 1) % n];
      // doppelter Punkt
      if (same(p.a, q.a, 0.05)) { p.r = q.r; pts.splice(i, 1); removed++; again = true; break; }
      // Punkt mitten auf einer Geraden
      if (!isCurve(p, q) && !isCurve(q, r)) {
        const d1 = norm(sub(q.a, p.a)), d2 = norm(sub(r.a, q.a));
        if (Math.abs(d1[0] * d2[1] - d1[1] * d2[0]) < 0.002 && d1[0] * d2[0] + d1[1] * d2[1] > 0) { pts.splice(i, 1); removed++; again = true; break; }
      }
    }
  }
  return { path: { ...P, pts }, removed };
}
// ---- Offene Ecke / wieder verbinden ----
export function openCorner(P, k, e = 20) {
  const pts = P.pts.map(cp), q = pts[k], ui = dirIn(P, k), uo = dirOut(P, k);
  const A1 = { a: add(q.a, mul(ui, e)), l: add(q.l, mul(ui, e)), r: add(q.a, mul(ui, e)), sel: 'a', smooth: false };
  const A2 = { a: sub(q.a, mul(uo, e)), l: sub(q.a, mul(uo, e)), r: sub(q.r, mul(uo, e)), sel: 'a', smooth: false };
  if (same(q.l, q.a)) A1.l = A1.a.slice(); if (same(q.r, q.a)) A2.r = A2.a.slice();
  pts.splice(k, 1, A1, A2); return { ...P, pts };
}
// Schnitt zweier Segmente (Abtastung + Verfeinerung); gibt [t1, t2, Punkt] oder null
function intersect(s1, s2) {
  const N = 120; let best = null;
  const A = Array.from({ length: N + 1 }, (_, i) => bez(s1, i / N)), B = Array.from({ length: N + 1 }, (_, i) => bez(s2, i / N));
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const p = A[i], r = sub(A[i + 1], p), q = B[j], s = sub(B[j + 1], q); const den = r[0] * s[1] - r[1] * s[0]; if (Math.abs(den) < 1e-12) continue;
    const t = ((q[0] - p[0]) * s[1] - (q[1] - p[1]) * s[0]) / den, u = ((q[0] - p[0]) * r[1] - (q[1] - p[1]) * r[0]) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) { const t1 = (i + t) / N, t2 = (j + u) / N; if (!best || Math.abs(t1 - 1) + Math.abs(t2) < Math.abs(best[0] - 1) + Math.abs(best[1])) best = [t1, t2, add(p, mul(r, t))]; }
  }
  return best;
}
// Reconnect Nodes: zwei benachbarte ausgewählte Knoten einer offenen Ecke werden wieder zu einer Ecke am Schnittpunkt
export function reconnectNodes(P) {
  let pts = P.pts.map(cp), n = pts.length, done = 0;
  for (let guard = 0; guard < 50; guard++) {
    n = pts.length; let hit = -1;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (!P.closed && j === 0) break; if (pts[i].sel && pts[j].sel) { hit = i; break; } }
    if (hit < 0) break;
    const i = hit, j = (i + 1) % n, h = (i - 1 + n) % n, k = (j + 1) % n;
    if (!P.closed && (i === 0 || j === n - 1)) { pts[i].sel = ''; pts[j].sel = ''; continue; }
    const s1 = [pts[h].a, pts[h].r, pts[i].l, pts[i].a], s2 = [pts[j].a, pts[j].r, pts[k].l, pts[k].a];
    const x = intersect(s1, s2);
    if (!x) { pts[i].sel = ''; pts[j].sel = ''; continue; }
    const [a1] = splitAt(s1, x[0]), [, b2] = splitAt(s2, x[1]);
    pts[h].r = a1[1];
    const node = { a: x[2], l: a1[2], r: b2[1], sel: 'a', smooth: false };
    pts[k].l = b2[2];
    if (j === 0) { pts.splice(i, 1, node); pts.splice(0, 1); } else pts.splice(i, 2, node);
    done++;
  }
  return { path: { ...P, pts }, done };
}
// ---- Ecke machen (Gegenstück zu Ecke abrunden) ----
export function makeCorner(P) {
  const pts = P.pts.map(cp), n = pts.length; let done = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    if (pts[i].sel && pts[j] && pts[j].sel && (P.closed || j > i)) {
      // zwei Knoten einer Rundung → Schnitt der Tangenten
      const ui = dirIn({ ...P, pts }, i), uo = dirOut({ ...P, pts }, j);
      const A = pts[i].a, B = pts[j].a, den = ui[0] * uo[1] - ui[1] * uo[0];
      if (Math.abs(den) < 1e-6) continue;
      const t = ((B[0] - A[0]) * uo[1] - (B[1] - A[1]) * uo[0]) / den, X = add(A, mul(ui, t));
      const node = { a: X, l: X.slice(), r: X.slice(), sel: 'a', smooth: false };
      if (!same(pts[i].l, pts[i].a)) node.l = add(pts[i].l, sub(X, A)); // Kurve davor behält ihren Griff relativ
      if (j === 0) { pts.splice(i, 1, node); pts.shift(); } else pts.splice(i, 2, node);
      done++; i--;
    }
  }
  if (!done) for (const q of pts) if (q.sel === 'a' && (!same(q.l, q.a) || !same(q.r, q.a))) { q.l = q.a.slice(); q.r = q.a.slice(); q.smooth = false; done++; }
  return { path: { ...P, pts }, done, n };
}
// ---- Ecken abrunden (Filter „Round Corner“) ----
function tAtDist(s, d, fromEnd) {
  // Parameter t, bei dem der Abstand zum Knoten d ist (Bogenlänge genähert)
  const N = 200; let acc = 0, prev = bez(s, fromEnd ? 1 : 0);
  for (let i = 1; i <= N; i++) { const t = fromEnd ? 1 - i / N : i / N, p = bez(s, t); acc += len(sub(p, prev)); prev = p; if (acc >= d) return t; }
  return fromEnd ? 0.02 : 0.98;
}
export function roundCorners(P, radius = 30) {
  let pts = P.pts.map(cp), done = 0;
  const K = 0.5523;
  for (let i = 0; i < pts.length; i++) {
    const q = pts[i]; if (q.sel !== 'a' || q.smooth) continue;
    const n = pts.length, h = (i - 1 + n) % n, k = (i + 1) % n;
    if (!P.closed && (i === 0 || i === n - 1)) continue;
    const sIn = [pts[h].a, pts[h].r, q.l, q.a], sOut = [q.a, q.r, pts[k].l, pts[k].a];
    const ui = dirIn({ ...P, pts }, i), uo = dirOut({ ...P, pts }, i);
    if (Math.abs(ui[0] * uo[1] - ui[1] * uo[0]) < 0.01) continue; // keine echte Ecke
    const t1 = tAtDist(sIn, radius, true), t2 = tAtDist(sOut, radius, false);
    const [a1] = splitAt(sIn, t1), [, b2] = splitAt(sOut, t2);
    const P1 = a1[3], P2 = b2[0];
    const d1 = norm(sub(a1[3], a1[2])), d2 = norm(sub(b2[1], b2[0]));
    const dd = len(sub(P2, P1));
    // Henkellänge so, dass die Rundung einem Kreisbogen nahekommt
    const ang = Math.acos(Math.max(-1, Math.min(1, -(d1[0] * d2[0] + d1[1] * d2[1]))));
    const hl = dd / 2 / Math.max(0.2, Math.sin((Math.PI - ang) / 2)) * (4 / 3) * Math.tan((Math.PI - ang) / 4) || dd * K;
    pts[h].r = a1[1]; pts[k].l = b2[2];
    const n1 = { a: P1, l: same(a1[2], a1[3]) ? P1.slice() : a1[2], r: add(P1, mul(d1, hl)), sel: 'a', smooth: true };
    const n2 = { a: P2, l: add(P2, mul(d2, -hl)), r: same(b2[1], b2[0]) ? P2.slice() : b2[1], sel: 'a', smooth: true };
    if (same(n1.l, P1)) n1.smooth = false; if (same(n2.r, P2)) n2.smooth = false;
    pts.splice(i, 1, n1, n2); i++; done++;
  }
  return { path: { ...P, pts }, done };
}
// ---- Versetzen (Filter „Offset Curve“) ----
export function offsetPaths(paths, dx, dy, opts = {}) {
  const closed = paths.filter((P) => P.closed && P.pts.length > 1), open = paths.filter((P) => !P.closed);
  let out = [];
  if (opts.stroke) {
    for (const P of paths) out.push(...strokeContour(P.pts, P.closed, { width: 2 * Math.abs(dx), height: 2 * Math.abs(dy || dx), join: opts.join || 0 }).map((c) => ({ closed: true, pts: c.pts })));
  } else {
    // wie „Offset Curve“ in Glyphs: Band um den Umriss legen und dazuzählen (nach außen) oder abziehen (nach innen)
    const fixed = correctDirection(closed).paths, w = 2 * Math.abs(dx), h = 2 * Math.abs(dy === undefined ? dx : dy);
    const bands = []; for (const P of fixed) bands.push(...strokeContour(P.pts, true, { width: w, height: h || w, join: opts.join === undefined ? 0 : opts.join }).map((c) => ({ pts: c.pts })));
    const base = fixed.map((P) => ({ pts: P.pts }));
    let res;
    if (!bands.length) res = base;
    else if (dx >= 0) { try { res = removeOverlap(base.concat(bands)); } catch (e) { res = base; } }
    else { try { res = subtractContours(base, bands); } catch (e) { res = base; } }
    out = res.map((c) => ({ closed: true, pts: c.pts })).concat(open.map(copyPath));
    return out.map((P) => ({ ...P, pts: P.pts.map((q) => ({ a: q.a, l: q.l, r: q.r, sel: '', smooth: false })) }));
  }
  return out.map((P) => ({ ...P, pts: P.pts.map((q) => ({ a: q.a, l: q.l, r: q.r, sel: '', smooth: false })) }));
}
// ---- Aufrauen (Filter „Roughen“) ----
export function roughen(P, segLen = 20, amount = 6, angle = 0, seed = 1) {
  let s = seed >>> 0 || 1; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const out = [], n = P.pts.length, m = P.closed ? n : n - 1;
  const ang = angle * Math.PI / 180;
  for (let i = 0; i < m; i++) {
    const S = seg(P, i), N = 60; let L = 0, prev = S[0]; const samples = [[0, S[0]]];
    for (let k = 1; k <= N; k++) { const p = bez(S, k / N); L += len(sub(p, prev)); prev = p; samples.push([L, p]); }
    const steps = Math.max(1, Math.round(L / segLen));
    for (let k = 0; k < steps; k++) {
      const target = (k / steps) * L; const sm = samples.find((x) => x[0] >= target) || samples[samples.length - 1]; let p = sm[1];
      if (!(k === 0 && !P.closed && i === 0)) { const r = (rnd() * 2 - 1) * amount, a = ang + rnd() * Math.PI * 2; p = [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r]; }
      out.push({ a: p, l: p.slice(), r: p.slice(), sel: '', smooth: false });
    }
  }
  if (!P.closed) { const e = P.pts[n - 1].a; out.push({ a: e.slice(), l: e.slice(), r: e.slice(), sel: '', smooth: false }); }
  return { ...P, pts: out };
}
// ---- Alles zusammen: Befehl auf Auswahl anwenden ----
// cmd: reverse | direction | first | duplicate | extremes | tidy | open | reconnect | corner | round | offset | roughen
// ---- Filter wie in Glyphs: Schraffur, Extrudieren, Runde Schrift, Formreihenfolge ----
const bboxOf = (paths) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const P of paths) for (const q of P.pts) for (const v of [q.a, q.l, q.r]) { x0 = Math.min(x0, v[0]); y0 = Math.min(y0, v[1]); x1 = Math.max(x1, v[0]); y1 = Math.max(y1, v[1]); } return [x0, y0, x1, y1]; };
const poly = (pts) => ({ pts: pts.map((a) => ({ a: a.slice(), l: a.slice(), r: a.slice() })) });
const clean = (list) => list.map((c) => ({ closed: true, pts: c.pts.map((q) => ({ a: q.a, l: q.l, r: q.r, sel: '', smooth: false })) }));
// Hatch Outline: die Form mit parallelen Balken füllen (Abstand, Balkenbreite, Winkel)
export function hatchOutline(paths, step = 40, width = 16, angle = 45, keepOutline = 0) {
  const closed = correctDirection(paths.filter((P) => P.closed)).paths; if (!closed.length) return paths;
  const [x0, y0, x1, y1] = bboxOf(closed), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2 + step;
  const a = (angle * Math.PI) / 180, d = [Math.cos(a), Math.sin(a)], nrm = [-d[1], d[0]], bars = [];
  for (let k = -Math.ceil(R / step); k <= Math.ceil(R / step); k++) {
    const o = k * step, c0 = [cx + nrm[0] * (o - width / 2), cy + nrm[1] * (o - width / 2)], c1 = [cx + nrm[0] * (o + width / 2), cy + nrm[1] * (o + width / 2)];
    bars.push(poly([add(c0, mul(d, -R)), add(c0, mul(d, R)), add(c1, mul(d, R)), add(c1, mul(d, -R))]));
  }
  let res = intersectContours(closed.map((P) => ({ pts: P.pts })), bars);
  if (keepOutline > 0) { const ring = subtractContours(closed.map((P) => ({ pts: P.pts })), offsetPaths(closed, -keepOutline, -keepOutline).map((P) => ({ pts: P.pts }))); res = removeOverlap(res.concat(ring)); }
  return clean(res);
}
// Extrude: Form in eine Richtung „herausziehen“ (Tiefe, Winkel) – Vorder- und Rückseite plus Seitenflächen, vereinigt
export function extrude(paths, dist = 60, angle = -45) {
  const closed = correctDirection(paths.filter((P) => P.closed)).paths; if (!closed.length) return paths;
  const a = (angle * Math.PI) / 180, v = [Math.cos(a) * dist, Math.sin(a) * dist], parts = [];
  for (const P of closed) {
    parts.push({ pts: P.pts }); parts.push({ pts: P.pts.map((q) => ({ a: add(q.a, v), l: add(q.l, v), r: add(q.r, v) })) });
    const n = P.pts.length, flat = [];
    for (let i = 0; i < n; i++) { const s = seg(P, i), steps = isCurve(P.pts[i], P.pts[(i + 1) % n]) ? 16 : 1; for (let k = 0; k < steps; k++) flat.push(bez(s, k / steps)); }
    for (let i = 0; i < flat.length; i++) { const p0 = flat[i], p1 = flat[(i + 1) % flat.length]; if (len(sub(p1, p0)) < 0.01) continue; parts.push(poly([p0, p1, add(p1, v), add(p0, v)])); }
  }
  let res = removeOverlap(correctDirection(parts.map((c) => ({ closed: true, pts: c.pts.map(cp) }))).paths.map((P) => ({ pts: P.pts })));
  res = res.map((c) => tidyUp({ closed: true, pts: c.pts.map(cp) }).path);
  return clean(res);
}
// Rounded Font: alle Ecken rund machen (erst nach innen, dann mit runden Ecken wieder nach außen versetzen)
export function roundedFont(paths, radius = 20) {
  const closed = correctDirection(paths.filter((P) => P.closed)).paths; if (!closed.length || radius <= 0) return paths;
  const inner = offsetPaths(closed, -radius, -radius, { join: 1 });
  const fixed = correctDirection(inner).paths;
  // wieder um den Radius wachsen lassen, mit runden Ecken: jedes Band (Ring) einzeln dazuvereinigen
  let res = fixed.map((P) => ({ pts: P.pts }));
  for (const P of fixed) { const ring = strokeContour(P.pts, true, { width: 2 * radius, height: 2 * radius, join: 3 }).map((c) => ({ pts: c.pts })); if (ring.length) res = uniteContours(res, ring); }
  return clean(res);
}
// Shape Order: Konturen in eine feste Reihenfolge bringen (links→rechts, dann oben→unten), damit Master kompatibel werden
export function shapeOrder(paths) {
  const key = (P) => { const [x0, y0, x1, y1] = bboxOf([P]); return [Math.round(x0 / 10), -Math.round(y1 / 10), x1 - x0]; };
  return paths.map((P, i) => ({ P, k: key(P), i })).sort((A, B) => A.k[0] - B.k[0] || A.k[1] - B.k[1] || A.i - B.i).map((x) => copyPath(x.P));
}
export function pathCommand(paths, cmd, o = {}) {
  const has = anySel(paths); let out = paths.map(copyPath), info = '';
  const forSel = (f) => { out = out.map((P) => (has && !P.pts.some((q) => q.sel) ? P : f(P))); };
  if (cmd === 'direction') { const r = correctDirection(out); out = r.paths; info = r.changed + ' Pfad(e) umgedreht'; }
  else if (cmd === 'reverse') { let c = 0; forSel((P) => { c++; return reverseContour(P); }); info = c + ' Pfad(e) umgekehrt'; }
  else if (cmd === 'first') { let c = 0; out = out.map((P) => { const k = P.pts.findIndex((q) => q.sel === 'a'); if (k < 0) return P; c++; return makeFirstNode(P, k); }); info = c ? 'Startpunkt gesetzt' : 'Bitte einen Punkt auswählen.'; }
  else if (cmd === 'duplicate') { let c = 0; out = out.map((P) => { let Q = P; for (let k = Q.pts.length - 1; k >= 0; k--) if (Q.pts[k].sel === 'a') { Q = duplicateNode(Q, k); c++; } return Q; }); info = c + ' Knoten dupliziert'; }
  else if (cmd === 'extremesForce') { let before = 0, after = 0; forSel((P) => { before += P.pts.length; const Q = addExtremesPath(P, true); after += Q.pts.length; return Q; }); info = (after - before) + ' extreme point(s) added (forced)'; }
  else if (cmd === 'extremes') { let before = 0, after = 0; forSel((P) => { before += P.pts.length; const Q = addExtremesPath(P); after += Q.pts.length; return Q; }); info = (after - before) + ' Extrempunkt(e) eingefügt'; }
  else if (cmd === 'tidy') { let c = 0; forSel((P) => { const r = tidyUp(P); c += r.removed; return r.path; }); info = c + ' überflüssige(r) Punkt(e) entfernt'; }
  else if (cmd === 'open') { let c = 0; out = out.map((P) => { let Q = P; for (let k = Q.pts.length - 1; k >= 0; k--) if (Q.pts[k].sel === 'a' && !Q.pts[k].smooth && (Q.closed || (k > 0 && k < Q.pts.length - 1))) { Q = openCorner(Q, k, +o.extend || 20); c++; } return Q; }); info = c ? c + ' Ecke(n) geöffnet' : 'Bitte Eckpunkte auswählen.'; }
  else if (cmd === 'reconnect') { let c = 0; out = out.map((P) => { const r = reconnectNodes(P); c += r.done; return r.path; }); info = c ? c + ' Ecke(n) wieder verbunden' : 'Bitte die zwei Punkte einer offenen Ecke auswählen.'; }
  else if (cmd === 'corner') { let c = 0; out = out.map((P) => { const r = makeCorner(P); c += r.done; return r.path; }); info = c ? c + ' Ecke(n) gemacht' : 'Bitte zwei Punkte einer Rundung oder einen glatten Punkt auswählen.'; }
  else if (cmd === 'round') { let c = 0; out = out.map((P) => { const r = roundCorners(P, +o.radius || 30); c += r.done; return r.path; }); info = c ? c + ' Ecke(n) abgerundet' : 'Bitte Eckpunkte auswählen.'; }
  else if (cmd === 'roughen') { forSel((P) => roughen(P, +o.segLen || 20, +o.amount || 6, +o.angle || 0, o.seed || 7)); info = 'aufgeraut'; }
  else if (cmd === 'hatch' || cmd === 'extrude' || cmd === 'rounded') {
    const sel = has ? out.filter((P) => P.pts.some((q) => q.sel)) : out, rest = has ? out.filter((P) => !P.pts.some((q) => q.sel)) : [];
    const res = cmd === 'hatch' ? hatchOutline(sel, +o.step || 40, +o.width || 16, o.angle === undefined || o.angle === '' ? 45 : +o.angle, +o.keep || 0) : cmd === 'extrude' ? extrude(sel, +o.dist || 60, o.angle === undefined || o.angle === '' ? -45 : +o.angle) : roundedFont(sel, +o.radius || 20);
    return { paths: rest.concat(res), info: { hatch: 'Schraffiert', extrude: 'Extrudiert', rounded: 'Ecken rund gemacht' }[cmd] + ' (' + res.length + ' Pfade)', replaceAll: true, keep: rest.length };
  }
  else if (cmd === 'order') { const res = shapeOrder(out); return { paths: res, info: 'Konturen neu geordnet (links → rechts)', replaceAll: true, keep: 0 }; }
  else if (cmd === 'offset') {
    const sel = has ? out.filter((P) => P.pts.some((q) => q.sel)) : out, rest = has ? out.filter((P) => !P.pts.some((q) => q.sel)) : [];
    const res = offsetPaths(sel, +o.dx || 0, o.dy === undefined || o.dy === '' ? +o.dx || 0 : +o.dy, { stroke: !!o.stroke, removeOverlap: o.removeOverlap !== false, join: o.join || 0 });
    return { paths: rest.concat(res), info: res.length + ' Pfad(e) versetzt', replaceAll: true, keep: rest.length };
  }
  return { paths: out, info };
}
