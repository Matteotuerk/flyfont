// Überlappungen entfernen (wie "Remove Overlap" in Glyphs) mit paper.js
import paper from 'paper/dist/paper-core.js';
let ready = false;
function setup() { if (!ready) { paper.setup(new paper.Size(1, 1)); ready = true; } }
export function removeOverlap(contours) {
  if (contours.length < 1) return contours;
  setup();
  const color = contours[0].color;
  const cp = new paper.CompoundPath({ insert: false });
  for (const c of contours) {
    const path = new paper.Path({ insert: false, closed: true });
    for (const p of c.pts) path.add(new paper.Segment(new paper.Point(p.a[0], p.a[1]), new paper.Point(p.l[0] - p.a[0], p.l[1] - p.a[1]), new paper.Point(p.r[0] - p.a[0], p.r[1] - p.a[1])));
    cp.addChild(path);
  }
  cp.fillRule = 'nonzero';
  let res;
  try { res = cp.resolveCrossings().reorient(true, true); } catch (e) { return contours; }
  const paths = res.className === 'CompoundPath' ? res.children : [res];
  const out = [];
  for (const path of paths) {
    if (!path.segments || path.segments.length < 2 || Math.abs(path.area) < 0.5) continue;
    const pts = path.segments.map((s) => ({ a: [s.point.x, s.point.y], l: [s.point.x + s.handleIn.x, s.point.y + s.handleIn.y], r: [s.point.x + s.handleOut.x, s.point.y + s.handleOut.y] }));
    out.push({ pts, color });
  }
  return out.length ? out : contours;
}

// Masken-Pfade (Glyphs 3, Attribut „mask“) von den übrigen Umrissen abziehen
function toCompound(contours) {
  const cp = new paper.CompoundPath({ insert: false });
  for (const c of contours) {
    const path = new paper.Path({ insert: false, closed: true });
    for (const p of c.pts) path.add(new paper.Segment(new paper.Point(p.a[0], p.a[1]), new paper.Point(p.l[0] - p.a[0], p.l[1] - p.a[1]), new paper.Point(p.r[0] - p.a[0], p.r[1] - p.a[1])));
    cp.addChild(path);
  }
  cp.fillRule = 'nonzero';
  return cp;
}
export function subtractContours(contours, masks) {
  if (!contours.length || !masks.length) return contours;
  setup();
  const color = contours[0].color;
  let res;
  try { res = toCompound(contours).resolveCrossings().reorient(true, true).subtract(toCompound(masks).resolveCrossings().reorient(true, true), { insert: false }); } catch (e) { return contours; }
  const paths = res.className === 'CompoundPath' ? res.children : [res];
  const out = [];
  for (const path of paths) {
    if (!path.segments || path.segments.length < 2 || Math.abs(path.area) < 0.5) continue;
    out.push({ pts: path.segments.map((s) => ({ a: [s.point.x, s.point.y], l: [s.point.x + s.handleIn.x, s.point.y + s.handleIn.y], r: [s.point.x + s.handleOut.x, s.point.y + s.handleOut.y] })), color });
  }
  return out;
}

// Schnittmenge (für Filter wie „Hatch Outline“)
export function intersectContours(contours, masks) {
  if (!contours.length || !masks.length) return [];
  setup();
  let res;
  try { res = toCompound(contours).resolveCrossings().reorient(true, true).intersect(toCompound(masks).resolveCrossings().reorient(true, true), { insert: false }); } catch (e) { return []; }
  const paths = res.className === 'CompoundPath' ? res.children : [res];
  const out = [];
  for (const path of paths) {
    if (!path.segments || path.segments.length < 2 || Math.abs(path.area) < 0.5) continue;
    out.push({ pts: path.segments.map((s) => ({ a: [s.point.x, s.point.y], l: [s.point.x + s.handleIn.x, s.point.y + s.handleIn.y], r: [s.point.x + s.handleOut.x, s.point.y + s.handleOut.y] })) });
  }
  return out;
}

// Vereinigung zweier Flächen (jede für sich nach nonzero aufgelöst, z. B. Band mit Loch + Grundform)
export function uniteContours(contours, others) {
  if (!others.length) return contours;
  if (!contours.length) return removeOverlap(others);
  setup();
  let res;
  try { res = toCompound(contours).resolveCrossings().reorient(true, true).unite(toCompound(others).resolveCrossings().reorient(true, true), { insert: false }); } catch (e) { return removeOverlap(contours.concat(others)); }
  const paths = res.className === 'CompoundPath' ? res.children : [res];
  const out = [];
  for (const path of paths) {
    if (!path.segments || path.segments.length < 2 || Math.abs(path.area) < 0.5) continue;
    out.push({ pts: path.segments.map((s) => ({ a: [s.point.x, s.point.y], l: [s.point.x + s.handleIn.x, s.point.y + s.handleIn.y], r: [s.point.x + s.handleOut.x, s.point.y + s.handleOut.y] })) });
  }
  return out;
}
