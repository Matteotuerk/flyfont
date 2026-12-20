// Pixel-Werkzeug (wie in Glyphs: Pixel-Komponente auf einem Raster).
// In Illustrator ist der Pixel ein Symbol „pixel“: Form ändern = alle Pixel in allen Glyphen ändern sich.

// Bezier-Kontur ({pts:[{a,l,r}]}, geschlossen) in Polygon auflösen
export function flattenContour(pts, steps = 12) {
  const out = []; const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[i], p1 = pts[(i + 1) % n];
    const c1 = p0.r || p0.a, c2 = p1.l || p1.a;
    const line = c1[0] === p0.a[0] && c1[1] === p0.a[1] && c2[0] === p1.a[0] && c2[1] === p1.a[1];
    const k = line ? 1 : steps;
    for (let s = 0; s < k; s++) {
      const t = s / k, u = 1 - t;
      out.push([u * u * u * p0.a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p1.a[0], u * u * u * p0.a[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p1.a[1]]);
    }
  }
  return out;
}
// Umlaufzahl (nonzero) aller Polygone an einem Punkt
function winding(polys, x, y) {
  let w = 0;
  for (const poly of polys) for (let i = 0, n = poly.length; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    if (a[1] <= y) { if (b[1] > y && (b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1]) > 0) w++; }
    else if (b[1] <= y && (b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1]) < 0) w--;
  }
  return w;
}
// Rasterzellen, die von der Form bedeckt sind. contours: [{pts, closed}], Koordinaten in Font-Einheiten (Grundlinie y=0)
// mode 'center': Zellmitte innen; 'coverage': Anteil (4×4 Proben) >= threshold
export function pixelCells(contours, grid, opts = {}) {
  const g = +grid > 0 ? +grid : 10; const mode = opts.mode || 'center'; const th = opts.threshold === undefined ? 0.5 : +opts.threshold;
  const polys = contours.filter((c) => c.closed !== false && c.pts && c.pts.length >= 2).map((c) => flattenContour(c.pts));
  if (!polys.length) return [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of polys) for (const [x, y] of p) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const cells = [];
  for (let cy = Math.floor(y0 / g); cy * g < y1; cy++) for (let cx = Math.floor(x0 / g); cx * g < x1; cx++) {
    let on;
    if (mode === 'coverage') { let hit = 0; for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) if (winding(polys, (cx + (sx + 0.5) / 4) * g, (cy + (sy + 0.5) / 4) * g) !== 0) hit++; on = hit / 16 >= th; }
    else on = winding(polys, (cx + 0.5) * g, (cy + 0.5) * g) !== 0;
    if (on) cells.push([cx * g, cy * g]);
  }
  return cells;
}
// Form des Pixels (Konturen im Feld 0..grid), size = Anteil der Zelle (0.1..1)
export function pixelShape(kind, grid, size = 1) {
  const shape = pixelShapeOnly(kind, grid, size);
  // unsichtbarer Rahmen (ohne Fläche): Symbol ist immer genau eine Zelle groß und rastet sauber ein
  if (kind !== 'square' || +size < 1) { const g = +grid, F = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); shape.push({ closed: true, frame: true, pts: [F(0, 0), F(g, 0), F(g, g), F(0, g)] }); }
  return shape;
}
function pixelShapeOnly(kind, grid, size) {
  const g = +grid, s = Math.max(0.05, Math.min(1, +size || 1)) * g, o = (g - s) / 2;
  const P = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] });
  if (kind === 'circle') {
    const k = 0.5523 * s / 2, cx = g / 2, cy = g / 2, r = s / 2;
    return [{ closed: true, pts: [
      { a: [cx, cy - r], l: [cx - k, cy - r], r: [cx + k, cy - r] }, { a: [cx + r, cy], l: [cx + r, cy - k], r: [cx + r, cy + k] },
      { a: [cx, cy + r], l: [cx + k, cy + r], r: [cx - k, cy + r] }, { a: [cx - r, cy], l: [cx - r, cy + k], r: [cx - r, cy - k] }] }];
  }
  if (kind === 'diamond') return [{ closed: true, pts: [P(g / 2, o), P(g - o, g / 2), P(g / 2, g - o), P(o, g / 2)] }];
  if (kind === 'rounded') {
    const r = s * 0.25, k = r * 0.5523, a = o, b = g - o;
    return [{ closed: true, pts: [
      { a: [a + r, a], l: [a + r - k, a], r: [a + r, a] }, { a: [b - r, a], l: [b - r, a], r: [b - r + k, a] },
      { a: [b, a + r], l: [b, a + r - k], r: [b, a + r] }, { a: [b, b - r], l: [b, b - r], r: [b, b - r + k] },
      { a: [b - r, b], l: [b - r + k, b], r: [b - r, b] }, { a: [a + r, b], l: [a + r, b], r: [a + r - k, b] },
      { a: [a, b - r], l: [a, b - r + k], r: [a, b - r] }, { a: [a, a + r], l: [a, a + r], r: [a, a + r - k] }] }];
  }
  return [{ closed: true, pts: [P(o, o), P(g - o, o), P(g - o, g - o), P(o, g - o)] }];
}
