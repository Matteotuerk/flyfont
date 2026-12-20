// Kurvenarten aus Glyphs 4 in kubische Bézier umrechnen:
// quartisch (u, drei Offcurves), Hobby (h, Kontrollpunkte nach Hobbys Algorithmus, Spannung 1, curl 1),
// Spiro/„Raph New Spiral“ (r) wird mangels öffentlicher Beschreibung wie Hobby behandelt.

const ang = (v) => Math.atan2(v[1], v[0]);
const norm = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a <= -Math.PI) a += 2 * Math.PI; return a; };
const rot = (v, t) => [v[0] * Math.cos(t) - v[1] * Math.sin(t), v[0] * Math.sin(t) + v[1] * Math.cos(t)];

// Geschwindigkeitsfunktion nach Hobby (Spannung 1)
function vel(t, p) {
  const s5 = Math.sqrt(5), num = 2 + Math.SQRT2 * (Math.sin(t) - Math.sin(p) / 16) * (Math.sin(p) - Math.sin(t) / 16) * (Math.cos(t) - Math.cos(p));
  return num / (3 * (1 + 0.5 * (s5 - 1) * Math.cos(t) + 0.5 * (3 - s5) * Math.cos(p)));
}
function solve(A, b) {
  const n = b.length; const M = A.map((r, i) => r.concat([b[i]]));
  for (let c = 0; c < n; c++) {
    let pr = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[pr][c])) pr = r;
    [M[c], M[pr]] = [M[pr], M[c]]; const d = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / d; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / (r[i] || 1e-12));
}
// Kontrollpunkte für einen Hobby-Zug durch z[0..n] (offen) bzw. geschlossen (z[n] = z[0] nicht wiederholt).
// startDir/endDir: feste Richtungen an den Enden (Vektor) oder null (curl 1). Rückgabe: [[c1, c2], …] je Segment.
export function hobbyControls(z, closed, startDir = null, endDir = null) {
  const m = closed ? z.length : z.length - 1; if (m < 1) return [];
  const chord = []; for (let k = 0; k < m; k++) { const a = z[k], b = z[(k + 1) % z.length]; chord.push([b[0] - a[0], b[1] - a[1]]); }
  const d = chord.map((c) => Math.hypot(c[0], c[1]) || 1e-9);
  const psi = new Array(m + 1).fill(0);
  for (let k = closed ? 0 : 1; k < (closed ? m : m); k++) psi[k] = norm(ang(chord[k]) - ang(chord[(k - 1 + m) % m]));
  let theta;
  if (closed) {
    const A = Array.from({ length: m }, () => new Array(m).fill(0)), b = new Array(m).fill(0);
    for (let k = 0; k < m; k++) {
      const km = (k - 1 + m) % m, kp = (k + 1) % m;
      A[k][km] += d[k]; A[k][k] += 2 * (d[km] + d[k]); A[k][kp] += d[km];
      b[k] = -2 * d[k] * psi[k] - d[km] * psi[kp];
    }
    theta = solve(A, b);
  } else {
    // Unbekannte θ0 … θm (θm = −φm)
    const N = m + 1, A = Array.from({ length: N }, () => new Array(N).fill(0)), b = new Array(N).fill(0);
    if (startDir) { A[0][0] = 1; b[0] = norm(ang(startDir) - ang(chord[0])); } else { A[0][0] = 1; A[0][1] = 1; b[0] = -psi[1]; }
    for (let k = 1; k < m; k++) { A[k][k - 1] = d[k]; A[k][k] = 2 * (d[k - 1] + d[k]); A[k][k + 1] = d[k - 1]; b[k] = -2 * d[k] * psi[k] - d[k - 1] * psi[k + 1]; }
    if (endDir) { A[m][m] = 1; b[m] = -norm(ang(chord[m - 1]) - ang(endDir)); } else { A[m][m - 1] = 1; A[m][m] = 1; b[m] = 0; }
    if (m === 1 && !startDir && !endDir) { theta = [0, 0]; } else theta = solve(A, b);
  }
  const out = [];
  for (let k = 0; k < m; k++) {
    const kp = (k + 1) % (closed ? m : m + 1);
    const th = theta[k], ph = closed ? -psi[kp] - theta[kp] : (k + 1 === m ? -theta[m] : -psi[k + 1] - theta[k + 1]);
    const u = [chord[k][0] / d[k], chord[k][1] / d[k]], a = z[k], bpt = z[(k + 1) % z.length];
    const r1 = d[k] * vel(th, ph), r2 = d[k] * vel(ph, th);
    const v1 = rot(u, th), v2 = rot(u, -ph);
    out.push([[a[0] + v1[0] * r1, a[1] + v1[1] * r1], [bpt[0] - v2[0] * r2, bpt[1] - v2[1] * r2]]);
  }
  return out;
}

// Quartische Bézier (p0..p4) → zwei kubische Stücke (Teilung bei t = 0,5, Tangenten an den Enden exakt)
export function quarticToCubics(p) {
  const L = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  // de Casteljau bei 0,5
  const r1 = [L(p[0], p[1], 0.5), L(p[1], p[2], 0.5), L(p[2], p[3], 0.5), L(p[3], p[4], 0.5)];
  const r2 = [L(r1[0], r1[1], 0.5), L(r1[1], r1[2], 0.5), L(r1[2], r1[3], 0.5)];
  const r3 = [L(r2[0], r2[1], 0.5), L(r2[1], r2[2], 0.5)];
  const m = L(r3[0], r3[1], 0.5);
  const A = [p[0], r1[0], r2[0], r3[0], m], B = [m, r3[1], r2[2], r1[3], p[4]];
  // Grad 4 → 3 mit gleichen Endableitungen: c1 = q0 + 4/3 (q1 − q0), c2 = q4 + 4/3 (q3 − q4)
  const red = (q) => [q[0], [q[0][0] + (4 / 3) * (q[1][0] - q[0][0]), q[0][1] + (4 / 3) * (q[1][1] - q[0][1])], [q[4][0] + (4 / 3) * (q[3][0] - q[4][0]), q[4][1] + (4 / 3) * (q[3][1] - q[4][1])], q[4]];
  return [red(A), red(B)];
}

// Glyphs-Knotenliste (Tupel [x, y, typ, attr?]) so umschreiben, dass nur noch l/c/q(1 Offcurve)/o vorkommen.
// Quartisch → zwei kubische Stücke, Hobby/Spiro → kubisch mit berechneten Offcurves, mehrere quadratische Offcurves
// → kubische Stücke mit den impliziten Zwischenpunkten. „t“ (tangential) wird zu „s“.
export function normalizeNodes(nodes, closed, info) {
  const raw = (nodes || []).map((nd) => (typeof nd === 'string' ? (() => { const p = nd.trim().split(/\s+/); const V2 = { LINE: 'l', CURVE: 'c', OFFCURVE: 'o', QCURVE: 'q' }; return [+p[0], +p[1], (V2[p[2]] || 'l') + (p[3] === 'SMOOTH' ? 's' : '')]; })() : [+nd[0], +nd[1], String(nd[2] || 'l'), nd[3]]));
  const need = raw.some((n) => /^[uhr]/.test(n[2]) || /t/.test(n[2].slice(1)));
  const onIdx = raw.map((n, i) => (n[2][0] !== 'o' ? i : -1)).filter((i) => i >= 0);
  const multiQ = onIdx.some((j, k) => { if (raw[j][2][0] !== 'q') return false; const i = onIdx[(k - 1 + onIdx.length) % onIdx.length]; let c = 0, m = (i + 1) % raw.length; while (m !== j && c < 99) { c++; m = (m + 1) % raw.length; } return c > 1; });
  if (!need && !multiQ) return nodes;
  if (!onIdx.length) return nodes;
  const isOpen = !closed;
  const N = onIdx.length, S = isOpen ? N - 1 : N;
  const segs = []; // je Segment: {i, j, offs:[[x,y]], t}
  for (let k = 0; k < S; k++) {
    const i = onIdx[k], j = onIdx[(k + 1) % N]; const offs = []; let m = (i + 1) % raw.length;
    while (m !== j) { offs.push([raw[m][0], raw[m][1]]); m = (m + 1) % raw.length; }
    segs.push({ k, i, j, offs, t: raw[j][2][0] });
  }
  const P = (i) => [raw[i][0], raw[i][1]];
  const smoothAt = (i) => /[st]/.test(raw[i][2].slice(1));
  const isHobby = (s) => (s.t === 'h' || s.t === 'r') && s.offs.length === 0;
  if (info && segs.some((s) => s.t === 'r')) info.spiro = (info.spiro || 0) + 1;
  // Hobby-Züge
  const ctl = new Map();
  const visited = new Set();
  for (let a = 0; a < segs.length; a++) {
    if (!isHobby(segs[a]) || visited.has(a)) continue;
    // Anfang des Zugs suchen (bei geschlossenen Pfaden rückwärts)
    let s0 = a; if (!isOpen) { let c = 0; while (isHobby(segs[(s0 - 1 + segs.length) % segs.length]) && c < segs.length) { s0 = (s0 - 1 + segs.length) % segs.length; c++; } }
    const run = []; let c = s0; while (isHobby(segs[c]) && !visited.has(c)) { run.push(c); visited.add(c); c = isOpen ? c + 1 : (c + 1) % segs.length; if (isOpen && c >= segs.length) break; }
    const whole = !isOpen && run.length === segs.length;
    const z = run.map((x) => P(segs[x].i)); if (!whole) z.push(P(segs[run[run.length - 1]].j));
    let sd = null, ed = null;
    if (!whole) {
      const first = segs[run[0]], last = segs[run[run.length - 1]];
      const prev = isOpen ? segs[run[0] - 1] : segs[(run[0] - 1 + segs.length) % segs.length];
      const next = isOpen ? segs[run[run.length - 1] + 1] : segs[(run[run.length - 1] + 1) % segs.length];
      if (prev && smoothAt(first.i)) { const q = prev.offs.length ? prev.offs[prev.offs.length - 1] : P(prev.i); const o = P(first.i); sd = [o[0] - q[0], o[1] - q[1]]; }
      if (next && smoothAt(last.j)) { const q = next.offs.length ? next.offs[0] : P(next.j); const o = P(last.j); ed = [q[0] - o[0], q[1] - o[1]]; }
    }
    const cs = hobbyControls(z, whole, sd, ed);
    run.forEach((x, n) => ctl.set(x, cs[n]));
  }
  // Ausgabe
  const out = [];
  const flags = (i) => raw[i][2].slice(1).replace(/t/g, 's');
  const push = (x, y, t, at) => out.push(at ? [x, y, t, at] : [x, y, t]);
  const startNode = onIdx[0];
  if (isOpen) push(raw[startNode][0], raw[startNode][1], raw[startNode][2][0] === 'o' ? 'l' : (/^[uhr]/.test(raw[startNode][2]) ? 'c' : raw[startNode][2][0]) + flags(startNode), raw[startNode][3]);
  for (const s of segs) {
    const jt = flags(s.j), at = raw[s.j][3];
    if (ctl.has(s.k)) { const [c1, c2] = ctl.get(s.k); push(c1[0], c1[1], 'o'); push(c2[0], c2[1], 'o'); push(raw[s.j][0], raw[s.j][1], 'c' + jt, at); continue; }
    if (s.t === 'u' && s.offs.length === 3) {
      const [A, B] = quarticToCubics([P(s.i), ...s.offs, P(s.j)]);
      push(A[1][0], A[1][1], 'o'); push(A[2][0], A[2][1], 'o'); push(A[3][0], A[3][1], 'cs'); push(B[1][0], B[1][1], 'o'); push(B[2][0], B[2][1], 'o'); push(raw[s.j][0], raw[s.j][1], 'c' + jt, at); continue;
    }
    if (s.t === 'q' && s.offs.length > 1) {
      // TrueType-Spline: implizite Punkte zwischen den Offcurves
      let p0 = P(s.i);
      for (let n = 0; n < s.offs.length; n++) {
        const q = s.offs[n]; const p1 = n === s.offs.length - 1 ? P(s.j) : [(q[0] + s.offs[n + 1][0]) / 2, (q[1] + s.offs[n + 1][1]) / 2];
        push(p0[0] + (2 / 3) * (q[0] - p0[0]), p0[1] + (2 / 3) * (q[1] - p0[1]), 'o'); push(p1[0] + (2 / 3) * (q[0] - p1[0]), p1[1] + (2 / 3) * (q[1] - p1[1]), 'o');
        if (n === s.offs.length - 1) push(p1[0], p1[1], 'c' + jt, at); else push(p1[0], p1[1], 'cs');
        p0 = p1;
      }
      continue;
    }
    for (const o of s.offs) push(o[0], o[1], 'o');
    const t = /^[uhr]/.test(s.t) ? (s.offs.length ? 'c' : 'l') : s.t;
    push(raw[s.j][0], raw[s.j][1], t + jt, at);
  }
  if (!isOpen) { /* geschlossen: Glyphs beginnt mit dem Knoten nach dem letzten Punkt; Reihenfolge wie oben (Start = erster Punkt am Ende) */ }
  return out;
}
