// Ductus – Kleinigkeiten am Zeichnen wie in Glyphs:
// ein offenes Pfadende auf ein anderes offenes Ende ziehen verbindet die Pfade (bzw. schließt den Pfad);
// Leertaste während des Zeichnens verschiebt den neuen Punkt samt Griffen.
import { app } from './app.js';
import { reversePath } from './model.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const isEnd = (P, i) => !P.closed && P.pts.length > 0 && (i === 0 || i === P.pts.length - 1);

// Offenes Ende, das nach dem Ziehen auf einem anderen offenen Ende liegt: { ci, i } des Ziels, sonst null
export function endTarget(L, ci, i, tol) {
  const P = L.paths[ci]; if (!P || !isEnd(P, i) || P.pts.length < 1) return null; const a = P.pts[i].a; let best = null, bd = tol;
  L.paths.forEach((Q, cj) => { if (Q.closed) return; for (const j of Q.pts.length > 1 ? [0, Q.pts.length - 1] : [0]) { if (cj === ci && j === i) continue; if (cj === ci && Q.pts.length < 3) continue; const d = dist(a, Q.pts[j].a); if (d <= bd) { bd = d; best = { ci: cj, i: j }; } } });
  return best;
}
// Nach dem Ziehen eines einzelnen Endpunkts: verbinden, wenn er auf einem anderen offenen Ende liegt. Gibt den neuen Auswahl-Schlüssel zurück.
export function joinDraggedEnd(L, tol) {
  const ks = [...app.sel]; if (ks.length !== 1 || ks[0][0] !== 'n') return null; const [, c, n] = ks[0].split(':'); const ci = +c, i = +n;
  const t = endTarget(L, ci, i, tol); if (!t) return null;
  if (t.ci === ci) { // gleicher Pfad: schließen, Ziel bleibt liegen
    const P = L.paths[ci]; const last = P.pts.length - 1; const first = P.pts[0], end = P.pts[last];
    const drag = i === last ? end : first, keep = i === last ? first : end; const dx = keep.a[0] - drag.a[0], dy = keep.a[1] - drag.a[1];
    const sh = (h, q) => (q === drag ? [h[0] + dx, h[1] + dy] : h.slice()); // Griffe des gezogenen Punkts rücken genau auf das Ziel
    const m = { ...keep, a: keep.a.slice(), l: sh(end.l, end), r: sh(first.r, first) };
    P.pts = [m].concat(P.pts.slice(1, last)); P.closed = true; return 'n:' + ci + ':0';
  }
  // zwei Pfade: gezogenes Ende ans Ende von A, Ziel an den Anfang von B
  let A = L.paths[ci], B = L.paths[t.ci];
  if (i === 0 && A.pts.length > 1) A = reversePath(A); if (t.i !== 0) B = reversePath(B);
  const a = A.pts[A.pts.length - 1], b = B.pts[0]; const dx = b.a[0] - a.a[0], dy = b.a[1] - a.a[1];
  const m = { ...b, a: b.a.slice(), l: [a.l[0] + dx, a.l[1] + dy], r: b.r.slice() };
  const NP = { ...B, closed: false, pts: A.pts.slice(0, -1).concat([m], B.pts.slice(1)) }; delete NP.attr; if (A.attr || B.attr) NP.attr = { ...(B.attr || {}), ...(A.attr || {}) };
  const lo = Math.min(ci, t.ci), hi = Math.max(ci, t.ci); L.paths.splice(hi, 1); L.paths.splice(lo, 1, NP);
  return 'n:' + lo + ':' + (A.pts.length - 1);
}
