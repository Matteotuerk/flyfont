// Segment-Komponenten („_segment.*“) und Pinsel („_brush.*“) wie in Glyphs 3.
// Eine Teil-Glyphe hat die Anker „start“ und „end“ (auf der Grundlinie). Ihre Form wird entlang eines
// Wirtspfads gebogen: die Richtung start→end läuft entlang des Pfads, der senkrechte Abstand zu dieser
// Linie bleibt als Abstand zur Pfadnormalen erhalten (positiv = links der Laufrichtung, wie bei einer Drehung).
//  * Segment-Komponente: offener Pfad, wird zwischen den Ankern auf das Segment gestaucht/gestreckt und
//    ersetzt es. Es kommen keine Knoten hinzu (Anfasser werden über die lokale Ableitung mitgebogen).
//  * Pinsel: genau ein geschlossener Pfad; der Teil zwischen den Ankern wird auf die Länge des Wirtspfads
//    gestreckt, die Teile vor „start“ und hinter „end“ bleiben starr (Kopf/Ende des Strichs). Der Pinsel
//    ersetzt den offenen Wirtspfad durch einen geschlossenen Umriss.
// Knoten im UFO-Format {x, y, type}: type 'line' | 'curve' | null (Anfasser).

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
function bez(s, t) { if (s.length === 2) return lerp(s[0], s[1], t); const u = 1 - t; return [u * u * u * s[0][0] + 3 * u * u * t * s[1][0] + 3 * u * t * t * s[2][0] + t * t * t * s[3][0], u * u * u * s[0][1] + 3 * u * u * t * s[1][1] + 3 * u * t * t * s[2][1] + t * t * t * s[3][1]]; }
function deriv(s, t) {
  if (s.length === 2) return [s[1][0] - s[0][0], s[1][1] - s[0][1]];
  const u = 1 - t, d = (k) => 3 * u * u * (s[1][k] - s[0][k]) + 6 * u * t * (s[2][k] - s[1][k]) + 3 * t * t * (s[3][k] - s[2][k]);
  let v = [d(0), d(1)];
  if (Math.hypot(v[0], v[1]) < 1e-9) { const a = bez(s, Math.max(0, t - 1e-3)), b = bez(s, Math.min(1, t + 1e-3)); v = [b[0] - a[0], b[1] - a[1]]; }
  return v;
}
function splitBez(s, t) {
  if (s.length === 2) { const m = lerp(s[0], s[1], t); return [[s[0], m], [m, s[1]]]; }
  const a = lerp(s[0], s[1], t), b = lerp(s[1], s[2], t), c = lerp(s[2], s[3], t), d = lerp(a, b, t), e = lerp(b, c, t), f = lerp(d, e, t);
  return [[s[0], a, d, f], [f, e, c, s[3]]];
}

// UFO-Knotenliste -> Segmente [[p0, (c1, c2,) p1], …]. Quadratische Kurven werden kubisch angehoben.
export function nodesToSegs(nodes, closed) {
  let ns = nodes.slice();
  if (closed) { const s = ns.findIndex((q) => q.type); if (s < 0) return []; ns = ns.slice(s).concat(ns.slice(0, s)); ns.push(ns[0]); }
  const segs = []; let cur = [ns[0].x, ns[0].y], pend = [];
  for (let i = 1; i < ns.length; i++) {
    const q = ns[i]; if (!q.type) { pend.push([q.x, q.y]); continue; }
    const p = [q.x, q.y];
    if (!pend.length) segs.push([cur, p]);
    else if (pend.length === 2 && q.type !== 'qcurve') segs.push([cur, pend[0], pend[1], p]);
    else if (pend.length === 1) { const c = pend[0]; segs.push([cur, lerp(cur, c, 2 / 3), lerp(p, c, 2 / 3), p]); }
    else { // TrueType-Folge mit impliziten Punkten
      let a = cur; for (let k = 0; k < pend.length; k++) { const c = pend[k], e = k === pend.length - 1 ? p : lerp(c, pend[k + 1], 0.5); segs.push([a, lerp(a, c, 2 / 3), lerp(e, c, 2 / 3), e]); a = e; }
    }
    cur = p; pend = [];
  }
  return segs;
}
export function segsToNodes(segs, closed, smoothAt) {
  const out = [];
  if (!segs.length) return out;
  if (!closed) out.push({ x: segs[0][0][0], y: segs[0][0][1], type: 'line' });
  segs.forEach((s, i) => {
    if (s.length === 4) out.push({ x: s[1][0], y: s[1][1], type: null }, { x: s[2][0], y: s[2][1], type: null });
    const e = s[s.length - 1]; const n = { x: e[0], y: e[1], type: s.length === 4 ? 'curve' : 'line' };
    if (smoothAt && smoothAt(i)) n.smooth = true;
    out.push(n);
  });
  return out;
}

// Wirtspfad als Kurve nach Bogenlänge: at(s) -> {p, t (Einheitstangente)}; außerhalb [0, L] geradlinig fortgesetzt
export function makeTrack(segs) {
  const table = []; let L = 0; const N = 48;
  segs.forEach((s, si) => {
    let prev = bez(s, 0);
    const start = L;
    for (let k = 1; k <= N; k++) { const t = k / N, p = bez(s, t); L += dist(prev, p); table.push({ si, t, s: L }); prev = p; }
    s._s0 = start; s._s1 = L;
  });
  const tan = (si, t) => { const d = deriv(segs[si], t); const l = Math.hypot(d[0], d[1]) || 1; return [d[0] / l, d[1] / l]; };
  const locate = (s) => {
    let lo = 0, hi = table.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (table[m].s < s) lo = m + 1; else hi = m; }
    const e = table[lo], b = lo > 0 && table[lo - 1].si === e.si ? table[lo - 1] : { si: e.si, t: 0, s: segs[e.si]._s0 };
    const f = e.s > b.s ? (s - b.s) / (e.s - b.s) : 0;
    return { si: e.si, t: b.t + (e.t - b.t) * f };
  };
  const bounds = segs.map((x) => x._s1); // Bogenlänge am Ende jedes Segments
  const at = (s) => {
    if (s <= 0) { const t = tan(0, 0), p0 = segs[0][0]; return { p: [p0[0] + t[0] * s, p0[1] + t[1] * s], t }; }
    if (s >= L) { const ls = segs[segs.length - 1], t = tan(segs.length - 1, 1), p1 = ls[ls.length - 1]; return { p: [p1[0] + t[0] * (s - L), p1[1] + t[1] * (s - L)], t }; }
    for (let i = 0; i < bounds.length - 1; i++) if (Math.abs(s - bounds[i]) < 1e-6) { // Ecke im Wirtspfad: Gehrung (Winkelhalbierende)
      const a = tan(i, 1), b = tan(i + 1, 0), m = [a[0] + b[0], a[1] + b[1]], ml = Math.hypot(m[0], m[1]);
      if (ml > 1e-6) { const tt = [m[0] / ml, m[1] / ml]; const c = Math.max(0.25, tt[0] * a[0] + tt[1] * a[1]); const p1 = segs[i][segs[i].length - 1]; return { p: p1, t: tt, miter: 1 / c }; }
    }
    const { si, t } = locate(s); return { p: bez(segs[si], t), t: tan(si, t) };
  };
    const curved = segs.map((s) => s.length === 4 && turnOf(s) > 1e-3);
  return { at, L, bounds, curved };
}
// gesamte Richtungsänderung entlang eines Segments (auch S-Kurven mit gleicher Anfangs- und Endrichtung)
function turnOf(s) { if (s.length === 2) return 0; let sum = 0, a = deriv(s, 0); for (let k = 1; k <= 16; k++) { const b = deriv(s, k / 16); sum += Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])); a = b; } return sum; }

// Abbildung eines Teil-Punktes (Teil-Koordinaten) auf den Wirtspfad
function makeMap(track, start, end, mode, sy) {
  const D = dist(start, end) || 1, d = [(end[0] - start[0]) / D, (end[1] - start[1]) / D], n = [-d[1], d[0]];
  const loc = (p) => { const q = [p[0] - start[0], p[1] - start[1]]; return [q[0] * d[0] + q[1] * d[1], q[0] * n[0] + q[1] * n[1]]; };
  const sOf = (x) => (mode === 'brush' ? (x < 0 ? x : x > D ? track.L + (x - D) : x * track.L / D) : x * track.L / D);
  const F = (p) => { const [x, y] = loc(p); const { p: c, t, miter } = track.at(sOf(x)); const v = y * sy * (miter || 1); return [c[0] - t[1] * v, c[1] + t[0] * v]; };
  return { F, loc, sOf, D };
}
// Jacobi-Matrix numerisch (für Anfasser: Richtung und Länge an ihrem Knoten mitbiegen)
function mapHandle(F, on, h) {
  // Richtungsableitung entlang des Anfassers, nur aus Punkten innerhalb des Segments (an Ecken des Wirtspfads
  // und an der Grenze starr/gestreckt springt die Abbildung, dort wäre eine Differenz über den Knoten falsch)
  const v = [h[0] - on[0], h[1] - on[1]], l = Math.hypot(v[0], v[1]); if (l < 1e-9) return F(on);
  const d = Math.min(0.5 / l, 0.01), a = F([on[0] + v[0] * d, on[1] + v[1] * d]), b = F([on[0] + v[0] * 2 * d, on[1] + v[1] * 2 * d]), f0 = F(on);
  return [f0[0] + (b[0] - a[0]) / d, f0[1] + (b[1] - a[1]) / d];
}
function mapSeg(M, s) {
  if (s.length === 2) return [M.F(s[0]), M.F(s[1])];
  return [M.F(s[0]), mapHandle(M.F, s[0], s[1]), mapHandle(M.F, s[3], s[2]), M.F(s[3])];
}
const asCubic = (s) => (s.length === 4 ? s : [s[0], lerp(s[0], s[1], 1 / 3), lerp(s[0], s[1], 2 / 3), s[1]]);
// t, an dem die Längskoordinate eines Teil-Segments den Wert x erreicht (erste Stelle)
function tAtX(M, s, x) {
  const fx = (t) => M.loc(bez(s, t))[0] - x; const K = 24; let a = 0, fa = fx(0);
  for (let k = 1; k <= K; k++) {
    const b = k / K, fb = fx(b);
    if (fa === 0) return a; if (fa * fb < 0) { let lo = a, hi = b; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (fx(lo) * fx(m) <= 0) hi = m; else lo = m; } return (lo + hi) / 2; }
    a = b; fa = fb;
  }
  return null;
}
// Teil-Segmente an gegebenen Längskoordinaten teilen (Knoten des Wirts, Kurvenmitten), damit sie sauber biegen
function splitAt(M, segs, xs) {
  let out = segs;
  for (const x of xs) {
    const nx = [];
    for (const s of out) {
      const a = M.loc(s[0])[0], b = M.loc(s[s.length - 1])[0];
      if ((x - a) * (x - b) < 0 && Math.abs(x - a) > 1 && Math.abs(x - b) > 1) { const t = tAtX(M, s, x); if (t != null && t > 1e-3 && t < 1 - 1e-3) { nx.push(...splitBez(s, t)); continue; } }
      nx.push(s);
    }
    out = nx;
  }
  return out;
}
function anchorsOf(A, segs) {
  const all = segs.flatMap((s) => s);
  let st = A.start, en = A.end;
  if (!st || !en) {
    let lo = Infinity, hi = -Infinity; for (const p of all) { lo = Math.min(lo, p[0]); hi = Math.max(hi, p[0]); }
    st = st || [segs.length ? segs[0][0][0] : lo, 0]; en = en || [segs.length ? segs[segs.length - 1][segs[segs.length - 1].length - 1][0] : hi, st[1]];
  }
  return [st, en];
}
function smoothSet(segs) { // Knoten zwischen Segment i und i+1 glatt, wenn Tangenten fluchten
  return (i) => { const a = segs[i], b = segs[(i + 1) % segs.length]; if (!b) return false; const da = deriv(a, 1), db = deriv(b, 0); const c = da[0] * db[1] - da[1] * db[0], d = da[0] * db[0] + da[1] * db[1]; return d > 0 && Math.abs(c) / ((Math.hypot(...da) * Math.hypot(...db)) || 1) < 0.01; };
}

// Segment-Komponente auf den Wirts-Abschnitt hostSegs (meist ein Segment) legen.
// part: {path: [UFO-Knoten] (offen), extra: [[UFO-Knoten] geschlossen], anchors: {start, end}}, opts: {scaleY}
// -> {segs: gebogene Segmente vom Anfang bis zum Ende des Abschnitts, extra: [[Segmente]]}
export function bendSegment(hostSegs, part, opts = {}) {
  const ps = nodesToSegs(part.path, false); if (!ps.length) throw new Error('Die Segment-Komponente braucht einen offenen Pfad.');
  const track = makeTrack(hostSegs); if (track.L < 1e-6) throw new Error('Das Segment hat keine Länge.');
  const [st, en] = anchorsOf(part.anchors || {}, ps);
  const M = makeMap(track, st, en, 'segment', opts.scaleY || 1);
  // Geraden im Teil biegen nur mit, wenn sie Anfasser bekommen (keine neuen Knoten, nur Anfasser)
  const curvy = track.curved.some(Boolean);
  let segs = ps.map((s) => (curvy && s.length === 2 && Math.abs(M.loc(s[1])[0] - M.loc(s[0])[0]) > 2 ? asCubic(s) : s));
  if (hostSegs.length > 1) segs = splitAt(M, segs, track.bounds.slice(0, -1).map((b) => b * M.D / track.L));
  const out = segs.map((s) => mapSeg(M, s));
  // Anfang/Ende genau auf die Wirtsknoten legen (Rundungsfehler, Anker leicht neben dem Pfad)
  const h0 = hostSegs[0][0], h1 = hostSegs[hostSegs.length - 1][hostSegs[hostSegs.length - 1].length - 1];
  const fix = (s, k, p) => { const o = s[k]; const dx = p[0] - o[0], dy = p[1] - o[1]; s[k] = p.slice(); if (s.length === 4) { const hk = k === 0 ? 1 : 2; s[hk] = [s[hk][0] + dx, s[hk][1] + dy]; } };
  if (dist(out[0][0], h0) < 2) fix(out[0], 0, h0);
  const lo = out[out.length - 1]; if (dist(lo[lo.length - 1], h1) < 2) fix(lo, lo.length - 1, h1);
  const extra = (part.extra || []).map((p) => nodesToSegs(p, true).map((s) => mapSeg(M, curvy && s.length === 2 ? asCubic(s) : s)));
  return { segs: out, extra, smooth: smoothSet(out) };
}

// Pinsel entlang hostSegs (offener Pfad) – part: {contour: [UFO-Knoten] geschlossen, extra, anchors}, opts: {scaleY}
export function bendBrush(hostSegs, part, opts = {}) {
  const cs = nodesToSegs(part.contour, true); if (!cs.length) throw new Error('Der Pinsel braucht einen geschlossenen Pfad.');
  const track = makeTrack(hostSegs); if (track.L < 1e-6) throw new Error('Der Pfad hat keine Länge.');
  const [st, en] = anchorsOf(part.anchors || {}, cs);
  const M = makeMap(track, st, en, 'brush', opts.scaleY || 1);
  // Teilungsstellen: Anker, Wirtsknoten und bei gekrümmten Segmenten Viertel (damit der Strich der Kurve folgt)
  const xs = [0, M.D];
  hostSegs.forEach((s, i) => {
    const s0 = i ? track.bounds[i - 1] : 0, s1 = track.bounds[i];
    if (i < hostSegs.length - 1) xs.push(s1 * M.D / track.L);
    if (track.curved[i]) { const parts = Math.max(1, Math.ceil(turnOf(s) / (Math.PI / 4))); for (let k = 1; k < parts; k++) xs.push((s0 + (s1 - s0) * k / parts) * M.D / track.L); }
  });
  let segs = cs.map((s) => (Math.abs(M.loc(s[s.length - 1])[0] - M.loc(s[0])[0]) > 2 && track.curved.some(Boolean) ? asCubic(s) : s));
  segs = splitAt(M, segs, xs);
  const out = segs.map((s) => mapSeg(M, s));
  const extra = (part.extra || []).map((p) => nodesToSegs(p, true).map((s) => mapSeg(M, s)));
  return { segs: out, extra, smooth: smoothSet(out) };
}

// --- Anwendung auf Pfade im UFO-Format (für den .glyphs-Import) ---
const onIdxOf = (path) => path.map((n, i) => (n.type ? i : -1)).filter((i) => i >= 0);
const rnd = (v) => Math.floor(v + 0.5);
const roundNodes = (ns) => ns.map((q) => ({ ...q, x: rnd(q.x), y: rnd(q.y) }));
// Segment-Komponenten: specs [{name, pathIndex, n1 (Startknoten), n2 (Endknoten), scaleY}], getPart(name) -> {paths, anchors}
export function applySegmentComponents(paths, specs, getPart, warn, round = true) {
  let done = 0;
  for (const c of specs) {
    const path = paths[c.pathIndex]; if (!path) { warn && warn('Segment-Komponente ' + c.name + ' ignoriert: kein Pfad.'); continue; }
    const pp = getPart(c.name); const open = pp && pp.paths.find((p) => p.closed === false);
    if (!open) { warn && warn('Segment-Komponente ' + c.name + ' nicht gefunden oder ohne offenen Pfad.'); continue; }
    const closed = path.closed !== false;
    const i1 = path.indexOf(c.n1); let i2 = c.n2 ? path.indexOf(c.n2) : -1;
    if (i1 < 0 || !c.n1.type) { warn && warn('Segment-Komponente ' + c.name + ': Startknoten fehlt.'); continue; }
    if (i2 < 0) { let k = i1 + 1; while (k < path.length && !path[k].type) k++; if (k >= path.length) { if (!closed) { warn && warn('Segment-Komponente ' + c.name + ': kein Folgeknoten.'); continue; } k = path.findIndex((q) => q.type); } i2 = k; }
    // Knoten des Abschnitts i1 -> i2 (zyklisch bei geschlossenen Pfaden)
    const idx = []; for (let k = i1; ; k = (k + 1) % path.length) { idx.push(k); if (k === i2) break; if (idx.length > path.length) break; }
    if (!closed && i2 < i1) { warn && warn('Segment-Komponente ' + c.name + ': Reihenfolge der Knoten passt nicht.'); continue; }
    const host = nodesToSegs(idx.map((k) => ({ ...path[k], type: path[k].type || null })).map((q, j) => (j === 0 ? { ...q, type: 'line' } : q)), false);
    let r; try { r = bendSegment(host, { path: open, extra: pp.paths.filter((p) => p !== open && p.closed !== false), anchors: pp.anchors }, { scaleY: c.scaleY }); } catch (e) { warn && warn('Segment-Komponente ' + c.name + ': ' + e.message); continue; }
    let nn = segsToNodes(r.segs, false, r.smooth).slice(1); if (round) nn = roundNodes(nn);
    const last = nn.pop(); const n2 = path[i2]; n2.x = last.x; n2.y = last.y; n2.type = last.type;
    // Inneres (Anfasser und Zwischenknoten) ersetzen
    const inner = idx.slice(1, -1); const set = new Set(inner.map((k) => path[k]));
    for (let k = path.length - 1; k >= 0; k--) if (set.has(path[k])) path.splice(k, 1);
    path.splice(path.indexOf(n2), 0, ...nn);
    if (path.indexOf(n2) === 0 && closed) { /* Abschnitt lief über den Pfadanfang: Reihenfolge bleibt gültig, weil zyklisch */ }
    for (const e of r.extra) paths.push(round ? roundNodes(segsToNodes(e, true)) : segsToNodes(e, true));
    done++;
  }
  return done;
}
// Pinsel: specs [{name, pathIndex, from?, to? (Knoten), scaleY}] – ersetzt den offenen Pfad (oder den Abschnitt from..to) durch den Pinselumriss
export function applyBrushes(paths, specs, getPart, warn, round = true) {
  let done = 0;
  for (const c of specs) {
    const path = paths[c.pathIndex]; if (!path) { warn && warn('Pinsel ' + c.name + ' ignoriert: kein Pfad.'); continue; }
    const pp = getPart(c.name); const cont = pp && pp.paths.find((p) => p.closed !== false);
    if (!cont) { warn && warn('Pinsel ' + c.name + ' nicht gefunden oder ohne geschlossenen Pfad.'); continue; }
    const closed = path.closed !== false;
    let ns = path;
    if (c.from || c.to) { const a = c.from ? path.indexOf(c.from) : 0, b = c.to ? path.indexOf(c.to) : path.length - 1; if (a >= 0 && b > a) ns = path.slice(a, b + 1); }
    else if (closed) { warn && warn('Pinsel ' + c.name + ': gehört an einen offenen Pfad, hier geschlossen – trotzdem entlang des ganzen Pfads angewendet.'); ns = path.concat([path.find((q) => q.type)]); }
    const host = nodesToSegs(ns.map((q, j) => (j === 0 ? { ...q, type: 'line' } : q)), false);
    let r; try { r = bendBrush(host, { contour: cont, extra: pp.paths.filter((p) => p !== cont && p.closed !== false), anchors: pp.anchors }, { scaleY: c.scaleY }); } catch (e) { warn && warn('Pinsel ' + c.name + ': ' + e.message); continue; }
    const conv = (s) => (round ? roundNodes(segsToNodes(s, true)) : segsToNodes(s, true));
    for (const e of r.extra) paths.push(conv(e));
    if (ns === path || (closed && ns.length === path.length + 1)) { path.length = 0; path.push(...conv(r.segs)); path.closed = true; } // Pfad an seiner Stelle durch den Umriss ersetzen
    else paths.push(conv(r.segs));
    done++;
  }
  return done;
}
export { onIdxOf };

// --- direkt in Illustrator (Punkte {a, l, r}) ---
import { aiToUfo, ufoToAi } from './corners.js';
const partFromAi = (part) => {
  const A = {}; for (const a of part.anchors || []) if (/^(start|end)$/.test(a.name)) A[a.name] = [a.x, a.y];
  const open = (part.open || []).map((p) => { const u = aiToUfo(p, false).nodes; u[0].type = 'line'; u.closed = false; return u; });
  const closed = (part.contours || []).map((c) => aiToUfo(c.pts, true).nodes);
  return { paths: open.concat(closed), anchors: A };
};
// Segment-Komponente zwischen den Punkten i und j (benachbart) eines Illustrator-Pfads ansetzen
export function applySegmentToAiPath(pts, closed, i, j, part, opts = {}) {
  const n = pts.length;
  if ((j + 1) % n === i && (i + 1) % n !== j) { const t = i; i = j; j = t; }
  if ((i + 1) % n !== j || (!closed && j === 0)) throw new Error('Wähle zwei direkt benachbarte Punkte (das Segment dazwischen wird ersetzt).');
  const { nodes, onIdx } = aiToUfo(pts, closed); if (!closed) nodes.closed = false;
  const P = partFromAi(part); if (!P.paths.some((p) => p.closed === false)) throw new Error('Die Segment-Komponente braucht einen offenen Pfad.');
  const paths = [nodes]; const warns = [];
  const k = applySegmentComponents(paths, [{ name: 'segment', pathIndex: 0, n1: nodes[onIdx[i]], n2: nodes[onIdx[j]], scaleY: opts.scaleY || 1 }], () => P, (w) => warns.push(w), false);
  if (!k) throw new Error(warns[0] || 'Segment-Komponente konnte nicht angesetzt werden.');
  return { pts: ufoToAi(paths[0], closed), closed, extra: paths.slice(1).map((p) => ufoToAi(p, true)) };
}
// Pinsel auf einen offenen Illustrator-Pfad (ganz oder von Punkt i bis j) legen -> geschlossener Umriss
export function applyBrushToAiPath(pts, closed, part, opts = {}) {
  const { nodes, onIdx } = aiToUfo(pts, closed); if (!closed) nodes.closed = false;
  const P = partFromAi(part); if (!P.paths.some((p) => p.closed !== false)) throw new Error('Der Pinsel braucht genau einen geschlossenen Pfad.');
  const spec = { name: 'brush', pathIndex: 0, scaleY: opts.scaleY || 1 };
  if (opts.from != null && opts.to != null && opts.to > opts.from && !(opts.from === 0 && opts.to === pts.length - 1)) { spec.from = nodes[onIdx[opts.from]]; spec.to = nodes[onIdx[opts.to]]; }
  const paths = [nodes]; const warns = [];
  const k = applyBrushes(paths, [spec], () => P, (w) => warns.push(w), false);
  if (!k) throw new Error(warns[0] || 'Pinsel konnte nicht angesetzt werden.');
  const outline = paths[0].closed === true ? paths[0] : paths[paths.length - 1];
  return { pts: ufoToAi(outline, true), replaced: paths[0].closed === true, extra: paths.slice(1).filter((p) => p !== outline).map((p) => ufoToAi(p, true)) };
}
