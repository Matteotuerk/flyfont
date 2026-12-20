// Raster und UPM: Punkte aufs Raster runden (Glyphs „Grid Spacing“), Schrift auf neue UPM skalieren („Scale to UPM“)

export const roundTo = (v, g) => (g > 0 ? Math.round(v / g) * g : v);

// Konturen {pts:[{a,l,r}]} auf das Raster runden (Koordinaten relativ zur Grundlinie/linken Kante)
export function roundContours(contours, g) {
  let n = 0;
  const out = (contours || []).map((c) => ({ ...c, pts: c.pts.map((p) => {
    const q = { a: p.a.map((v) => roundTo(v, g)), l: p.l.map((v) => roundTo(v, g)), r: p.r.map((v) => roundTo(v, g)) };
    if (q.a[0] !== p.a[0] || q.a[1] !== p.a[1] || q.l[0] !== p.l[0] || q.l[1] !== p.l[1] || q.r[0] !== p.r[0] || q.r[1] !== p.r[1]) n++;
    return q;
  }) }));
  return { contours: out, changed: n };
}

// Projektwerte in Einheiten (werden beim Skalieren mitgerechnet)
const UNIT_KEYS = new Set(['ascender', 'descender', 'capHeight', 'xHeight', 'overshoot', 'defaultLSB', 'defaultRSB', 'stemH', 'stemV',
  'hheaAscender', 'hheaDescender', 'hheaLineGap', 'typoAscender', 'typoDescender', 'typoLineGap', 'winAscent', 'winDescent',
  'underlinePosition', 'underlineThickness', 'lsb', 'rsb', 'width', 'lsbNum', 'rsbNum', 'x', 'y', 'value', 'vertWidth', 'vertOrigin',
  'strikeoutPosition', 'strikeoutSize', 'subscriptXSize', 'subscriptYSize', 'subscriptYOffset', 'superscriptXSize', 'superscriptYSize', 'superscriptYOffset']);
// Zweige, in denen Zahlen KEINE Einheiten sind (Achsenwerte, Klassen, Smart-Achsen)
const SKIP_KEYS = new Set(['loc', 'locs', 'weightClass', 'widthClass', 'axes', 'smartAxes', 'piece', 'italicAngle', 'unitsPerEm', 'gridSpacing', 'instances', 'stops', 'color', 'alpha']);

const scaleNum = (v, f) => Math.round(v * f * 1000) / 1000;
// Metrik-Schlüssel wie "=H+20" oder "=|n-10": nur die Zahl hinter + / - skalieren (Faktoren wie *1.5 bleiben)
export function scaleMetricKey(s, f) {
  if (typeof s !== 'string' || !/^\s*=/.test(s)) return s;
  return s.replace(/([+-])\s*(\d+(?:\.\d+)?)(?![\d.]*\s*\*)/g, (m, op, n) => op + scaleNum(+n, f));
}
function scaleTree(o, f, key) {
  if (Array.isArray(o)) return o.map((v) => scaleTree(v, f, key));
  if (o && typeof o === 'object') {
    const out = {};
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (SKIP_KEYS.has(k)) out[k] = v;
      else if (k === 'mv' && v && typeof v === 'object') out[k] = Object.fromEntries(Object.entries(v).map(([m, x]) => [m, typeof x === 'number' ? scaleNum(x, f) : x]));
      else if (/Key$/.test(k)) out[k] = scaleMetricKey(v, f);
      else if (UNIT_KEYS.has(k) && (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !isNaN(+v)))) out[k] = typeof v === 'number' ? scaleNum(v, f) : String(scaleNum(+v, f));
      else if (UNIT_KEYS.has(k) && typeof v === 'string') out[k] = scaleMetricKey(v, f);
      else out[k] = scaleTree(v, f, k);
    }
    return out;
  }
  return o;
}

// Ganze Schrift auf neue UPM skalieren. raws: [{name, artboardWidth, layers:{m:{contours, anchors, open}}}]
// round: auf Rasterweite runden (wie Glyphs: Koordinaten bleiben auf dem Raster)
export function scaleFont(project, raws, newUpm, opts = {}) {
  const oldUpm = +project.unitsPerEm || 1000, f = newUpm / oldUpm;
  const g = opts.round === false ? 0 : (project.gridSpacing === undefined || project.gridSpacing === '' ? 1 : +project.gridSpacing);
  const R = (v) => (g > 0 ? roundTo(v * f, g) : scaleNum(v, f));
  const P2 = (p) => [R(p[0]), R(p[1])];
  const scaleGrad = (gr) => gr && ({ ...gr, ...(gr.start ? { start: P2(gr.start) } : {}), ...(gr.end ? { end: P2(gr.end) } : {}), ...(gr.r != null ? { r: R(gr.r) } : {}) });
  const p = scaleTree(project, f);
  p.unitsPerEm = newUpm;
  // senkrechte Maße und Kerning auf ganze Zahlen (Glyphs rundet hier immer)
  for (const k of ['ascender', 'descender', 'capHeight', 'xHeight', 'overshoot']) if (typeof p[k] === 'number') p[k] = Math.round(p[k]);
  for (const kp of p.kerning || []) { if (typeof kp.value === 'number') kp.value = Math.round(kp.value); if (kp.mv) for (const m in kp.mv) if (typeof kp.mv[m] === 'number') kp.mv[m] = Math.round(kp.mv[m]); }
  const out = raws.map((gl) => {
    const layers = {};
    for (const m of Object.keys(gl.layers || {})) {
      const L = gl.layers[m];
      layers[m] = {
        ...L,
        contours: (L.contours || []).map((c) => ({ ...c, pts: c.pts.map((q) => ({ a: P2(q.a), l: P2(q.l), r: P2(q.r) })), ...(c.gradient ? { gradient: scaleGrad(c.gradient) } : {}) })),
        anchors: (L.anchors || []).map((a) => ({ ...a, x: R(a.x), y: R(a.y) })),
        ...(L.open ? { open: L.open.map((o) => o.map((q) => ({ a: P2(q.a), l: P2(q.l), r: P2(q.r) }))) } : {}),
      };
    }
    return { ...gl, artboardWidth: gl.artboardWidth != null ? Math.round(gl.artboardWidth * f) : gl.artboardWidth, layers };
  });
  return { project: p, raws: out, factor: f };
}

export const UPM_PRESETS = [1000, 1024, 2000, 2048, 4096];
