// Versionsverlauf pro Glyphe (Extra 6): Schnappschüsse der Illustrator-Daten einer Zeichenfläche.
// Reine Logik ohne DOM – Speichern übernimmt das Panel.
const R = (v) => Math.round(v * 10) / 10;
const rp = (p) => [R(p[0]), R(p[1])];
function cleanPts(pts) { return pts.map((q) => ({ a: rp(q.a), l: rp(q.l), r: rp(q.r) })); }

// Schnappschuss aus einer Glyphe, wie gw_readGlyphs sie liefert ({name, artboardWidth, layers:{Master:{contours, anchors, open}}})
export function snapOf(raw) {
  const layers = {};
  for (const [k, L] of Object.entries((raw && raw.layers) || {})) {
    const o = { contours: (L.contours || []).map((c) => { const x = { pts: cleanPts(c.pts || []) }; if (c.color && c.color.toLowerCase() !== '#000000') x.color = c.color; if (c.alpha != null && c.alpha !== 1) x.alpha = c.alpha; if (c.gradient) x.gradient = c.gradient; return x; }) };
    if (L.anchors && L.anchors.length) o.anchors = L.anchors.map((a) => ({ name: a.name, x: R(a.x), y: R(a.y) }));
    if (L.open && L.open.length) o.open = L.open.map(cleanPts);
    layers[k] = o;
  }
  return { w: R(+(raw && raw.artboardWidth) || 0), layers };
}
// kurzer Fingerabdruck (FNV-1a über das JSON)
export function snapHash(s) {
  const str = JSON.stringify(s); let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36) + ':' + str.length;
}
export function snapStats(s) {
  let contours = 0, points = 0, anchors = 0;
  const first = Object.values(s.layers || {})[0] || {};
  for (const c of first.contours || []) { contours++; points += c.pts.length; }
  for (const o of first.open || []) { contours++; points += o.length; }
  anchors = (first.anchors || []).length;
  return { contours, points, anchors, w: s.w, layers: Object.keys(s.layers || {}).length };
}
// Unterschied in Worten (für die Liste)
export function snapDiffText(prev, cur) {
  if (!prev) return 'erste Fassung';
  const a = snapStats(prev), b = snapStats(cur), out = [];
  const d = (n, one, many) => { if (!n) return; out.push((n > 0 ? '+' : '−') + Math.abs(n) + ' ' + (Math.abs(n) === 1 ? one : many)); };
  d(b.points - a.points, 'Punkt', 'Punkte'); d(b.contours - a.contours, 'Pfad', 'Pfade'); d(b.anchors - a.anchors, 'Anker', 'Anker');
  if (b.w !== a.w) out.push('Breite ' + Math.round(a.w) + ' → ' + Math.round(b.w));
  if (b.layers !== a.layers) out.push((b.layers - a.layers > 0 ? '+' : '−') + Math.abs(b.layers - a.layers) + ' Ebene');
  return out.length ? out.join(', ') : 'Form geändert';
}
// Neue Version anhängen. Gleiche Form wie die letzte = nichts. Automatische Versionen kurz hintereinander werden zusammengefasst
// (die erste Version und gemerkte Versionen bleiben immer). Höchstens max Versionen; gemerkte werden zuletzt gelöscht.
export function histAdd(list, snap, opts = {}) {
  const now = opts.now != null ? opts.now : Date.now(), auto = opts.auto !== false, max = opts.max || 40, gap = opts.coalesceMs != null ? opts.coalesceMs : 90000;
  const h = snapHash(snap); list = (list || []).slice();
  const last = list[list.length - 1];
  if (last && last.h === h) { if (!auto && last.auto) { list[list.length - 1] = Object.assign({}, last, { auto: false, label: opts.label || last.label || '' }); return { list, added: true }; } return { list, added: false }; }
  const entry = { t: now, h, auto, label: opts.label || '', s: snap };
  if (auto && last && last.auto && list.length > 1 && now - last.t < gap) list[list.length - 1] = entry; else list.push(entry);
  while (list.length > max) { let i = list.findIndex((e, k) => k > 0 && e.auto); if (i < 0) i = list.findIndex((e) => e.auto); if (i < 0) i = 0; list.splice(i, 1); }
  return { list, added: true };
}
// SVG-Pfad (y nach unten) für Vorschaubilder, Ebene layer oder die erste
export function snapPath(snap, layer, scale, x0, base) {
  const L = (snap.layers || {})[layer] || Object.values(snap.layers || {})[0] || {};
  const X = (x) => (x0 + x * scale).toFixed(1), Y = (y) => (base - y * scale).toFixed(1);
  const seg = (pts, closed) => {
    if (!pts.length) return ''; let d = 'M' + X(pts[0].a[0]) + ' ' + Y(pts[0].a[1]);
    const n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; d += 'C' + X(a.r[0]) + ' ' + Y(a.r[1]) + ' ' + X(b.l[0]) + ' ' + Y(b.l[1]) + ' ' + X(b.a[0]) + ' ' + Y(b.a[1]); }
    return closed ? d + 'Z' : d;
  };
  return { fill: (L.contours || []).map((c) => seg(c.pts, true)).join(''), open: (L.open || []).map((o) => seg(o, false)).join('') };
}
// Daten für gw_drawGlyphs (je Master eine Ebene)
export function snapToDraw(name, snap) {
  return Object.entries(snap.layers || {}).map(([layer, L]) => ({ layer, glyph: { name, width: snap.w, contours: L.contours || [], anchors: L.anchors || [], open: L.open || [] } }));
}
export function timeAgo(t, now = Date.now()) {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return 'gerade eben'; const m = Math.round(s / 60); if (m < 60) return 'vor ' + m + ' Min.';
  const h = Math.round(m / 60); if (h < 24) return 'vor ' + h + ' Std.';
  const d = new Date(t); return d.toLocaleDateString('de-AT') + ' ' + d.toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' });
}
