// Ductus – „Optimize Variable Deltas“ (Glyphs-Parameter, auch „Variable Font Optimize Deltas“):
// Deltas, die der Rasterer per IUP (Interpolate Untouched Points) aus den Nachbarpunkten selbst errechnet,
// werden nicht gespeichert. Die übrigen Punkte stehen als eigene Punktnummern im gvar-Tupel.
// Regeln wie in der OpenType-Spezifikation (gvar, „Inferred deltas for un-referenced point numbers“).

function iup1(c, c1, d1, c2, d2) {
  if (c1 === c2) return d1 === d2 ? d1 : 0;
  if (c1 > c2) { [c1, c2] = [c2, c1]; [d1, d2] = [d2, d1]; }
  if (c <= c1) return d1; if (c >= c2) return d2;
  return d1 + (c - c1) * (d2 - d1) / (c2 - c1);
}

// dx/dy: Deltas der Konturpunkte (ohne Phantompunkte), pts: Ausgangspunkte [{x, y}], ends: letzte Punktnummer je Kontur.
// Ergebnis: sortierte Liste der Punkte, die gespeichert werden müssen.
export function iupKeep(dx, dy, pts, ends, tol = 0.5) {
  const keep = []; let s = 0;
  for (const e of ends) {
    const idx = []; for (let i = s; i <= e; i++) idx.push(i); s = e + 1; const n = idx.length; if (!n) continue;
    if (idx.every((i) => !dx[i] && !dy[i])) continue; // Kontur bewegt sich nicht
    if (idx.every((i) => dx[i] === dx[idx[0]] && dy[i] === dy[idx[0]])) { keep.push(idx[0]); continue; } // ein Punkt genügt: alle verschieben sich gleich
    const on = new Array(n).fill(true); let left = n;
    const ok = (a, b) => { // Punkte zwischen a und b (zyklisch, beide gehalten) per IUP richtig?
      for (let k = (a + 1) % n; k !== b; k = (k + 1) % n) { const P = idx[k], A = idx[a], B = idx[b];
        if (Math.abs(iup1(pts[P].x, pts[A].x, dx[A], pts[B].x, dx[B]) - dx[P]) > tol) return false;
        if (Math.abs(iup1(pts[P].y, pts[A].y, dy[A], pts[B].y, dy[B]) - dy[P]) > tol) return false; }
      return true; };
    for (let pass = 0; pass < 2; pass++) for (let k = 0; k < n; k++) {
      if (!on[k] || left <= 2) continue; on[k] = false;
      let a = (k - 1 + n) % n; while (!on[a]) a = (a - 1 + n) % n; let b = (k + 1) % n; while (!on[b]) b = (b + 1) % n;
      if (ok(a, b)) left--; else on[k] = true;
    }
    for (let k = 0; k < n; k++) if (on[k]) keep.push(idx[k]);
  }
  return keep.sort((a, b) => a - b);
}

// gepackte Punktnummern (gvar/cvar): Anzahl, dann Läufe mit Differenzen
export function packPoints(list) {
  const out = []; const n = list.length;
  if (n < 128) out.push(n); else out.push(0x80 | (n >> 8), n & 255);
  let i = 0, last = 0;
  while (i < n) {
    const run = []; let words = false;
    while (i < n && run.length < 128) { const d = list[i] - last; const w = d > 255; if (run.length && w !== words) break; if (!run.length) words = w; run.push(d); last = list[i]; i++; }
    out.push((words ? 0x80 : 0) | (run.length - 1)); for (const d of run) { if (words) out.push((d >> 8) & 255, d & 255); else out.push(d); }
  }
  return Uint8Array.from(out);
}
