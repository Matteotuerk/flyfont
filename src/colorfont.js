// Ductus – Farbschriften wie in Glyphs: Farbebenen („Color Palette“-Ebenen, attr colorPalette = Index oder *),
// Paletten (Custom Parameter „Color Palettes“), Export als COLR/CPAL. Dazu bleiben alle übrigen Zusatz-Ebenen
// eines Masters (SVG, sbix/iColor, volle Farbe, Sicherungskopien) beim Speichern erhalten.
// Ablage: Master-Ebene L.assoc = [{ name, attr, raw, width, paths, components, anchors, editable }]
import { clone, compMatrix, transformPath } from './model.js';
import { shapeToPath, shapeToComp, shapesOf, anchorsOf, pathToShape } from './glyphsio.js';
import { onlyStrokeAttr, withStrokes } from './monoline.js';
import { imageIn, imageOut } from './layerextras.js';
import { plistTuple as PT } from '../engine/glyphsfile.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
// ---- Farben ----
// Glyphs speichert (r,g,b,a) 0–255 oder (grau,a)
export function parseColor(c) {
  if (c == null) return { hex: '#000000', a: 1 };
  const v = (Array.isArray(c) ? c : String(c).replace(/[()]/g, '').split(',')).map(Number);
  const [r, g, b, a] = v.length <= 2 ? [v[0], v[0], v[0], v.length > 1 ? v[1] : 255] : [v[0], v[1], v[2], v.length > 3 ? v[3] : 255];
  const hx = (n) => ('0' + Math.max(0, Math.min(255, Math.round(n || 0))).toString(16)).slice(-2);
  return { hex: '#' + hx(r) + hx(g) + hx(b), a: Math.max(0, Math.min(1, (isNaN(a) ? 255 : a) / 255)) };
}
export function colorValue(hex, a = 1) { const h = hex.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), Math.round(a * 255)]; }
const PARAM = 'Color Palettes';
export function getPalettes(project) {
  const cp = (project.customParams || []).find((x) => x && x.name === PARAM && !x.disabled); if (!cp || !Array.isArray(cp.value)) return [];
  return cp.value.map((P) => [].concat(P).map(parseColor));
}
export function setPalettes(project, pals) {
  project.customParams = (project.customParams || []).filter((x) => !(x && x.name === PARAM));
  if (pals.length) project.customParams.push({ name: PARAM, value: pals.map((P) => P.map((c) => colorValue(c.hex, c.a))) });
}

// ---- Zusatz-Ebenen lesen/schreiben ----
// Vom Engine-Modell selbst behandelt (Klammer-/Zwischenebenen, Smart-Pole): nicht doppelt ablegen
const engineLayer = (L) => { const at = L.attr || {}; return at.axisRules !== undefined || at.coordinates !== undefined || L.partSelection !== undefined || /[[\]{}]/.test(String(L.name || '')); };
export const colorIndexOf = (S) => { if (!S) return null; const at = S.attr || {}; if (at.colorPalette !== undefined) return at.colorPalette === '*' ? '*' : +at.colorPalette; const m = /^Color\s+(\d+|\*)$/.exec(String(S.name || '')); return m ? (m[1] === '*' ? '*' : +m[1]) : null; };
export const isColorLayer = (S) => colorIndexOf(S) != null;
// volle Farbe (attr color = 1), SVG (attr svg = 1) und iColor/sbix (attr sbixSize = Pixelgröße)
export const extraKind = (S) => { const at = (S && S.attr) || {}; return +at.color === 1 ? 'full' : +at.svg === 1 ? 'svg' : at.sbixSize !== undefined ? 'sbix' : null; };
export const isExtraColor = (S) => !!extraKind(S);
export function readAssocLayers(d, font) {
  const ids = (d.fontMaster || []).map((m) => m.id); const names = font.masters;
  for (const gd of d.glyphs || []) {
    const g = font.glyph(gd.glyphname); if (!g) continue;
    for (const m of names) if (g.layers[m]) delete g.layers[m].assoc;
    for (const L of gd.layers || []) {
      if (!L.associatedMasterId || engineLayer(L) || !(isColorLayer(L) || isExtraColor(L))) continue; const m = names[ids.indexOf(L.associatedMasterId)]; const FL = m && g.layers[m]; if (!FL) continue; // übrige Zusatz-Ebenen: Layers-Palette (glyphsio)
      const shapes = L.shapes || [].concat(L.paths || [], L.components || []);
      const raw = clone(L); const e = { name: L.name || '', raw };
      // bearbeitbar: Farbebenen und schlichte Ebenen ohne Füllfarben/Bilder (Formen nur mit Strich-Attributen)
      // bearbeitbar: Farbebenen, volle Farbe (Füllfarben je Form), SVG- und iColor-Ebenen (Bild + Formen)
      e.editable = isExtraColor(L) || (isColorLayer(L) && shapes.every((sh) => !sh.attr || onlyStrokeAttr(sh.attr)));
      if (L.attr) e.attr = clone(L.attr);
      if (e.editable && L.backgroundImage) { e.image = imageIn(L.backgroundImage); delete raw.backgroundImage; }
      if (e.editable) { e.width = L.width != null ? +L.width : FL.width; e.paths = shapes.filter((sh) => sh.nodes).map((sh) => { const P = shapeToPath(sh); if (sh.attr && Object.keys(sh.attr).length) P.attr = clone(sh.attr); return P; }); e.components = shapes.filter((sh) => !sh.nodes && (sh.ref || sh.name)).map(shapeToComp);
        e.anchors = (L.anchors || []).map((a) => { const pos = a.pos || (typeof a.position === 'string' ? a.position.replace(/[{}]/g, '').split(',') : [0, 0]); return { name: a.name, x: +pos[0] || 0, y: +pos[1] || 0 }; });
        for (const k of ['shapes', 'paths', 'components', 'anchors', 'width']) delete raw[k]; }
      (FL.assoc = FL.assoc || []).push(e);
    }
  }
}
let uid = 0; const newId = () => 'ff' + Date.now().toString(36).toUpperCase() + (uid++).toString(36).toUpperCase();
export function writeAssocLayers(d, font, out) {
  const ids = (d.fontMaster || []).map((m) => m.id); const names = font.masters;
  const byName = new Map(out.map((gd) => [gd.glyphname, gd]));
  for (const g of font.glyphs) {
    const gd = byName.get(g.name); if (!gd) continue;
    names.forEach((m, mi) => {
      const FL = g.layers[m]; if (!FL || !FL.assoc || !FL.assoc.length) return;
      for (const e of FL.assoc) {
        const o = clone(e.raw || {}); o.associatedMasterId = ids[mi]; if (!o.layerId) o.layerId = newId(); if (e.name) o.name = e.name; else delete o.name;
        if (e.attr && Object.keys(e.attr).length) o.attr = clone(e.attr); else delete o.attr;
        if (e.editable) { delete o.backgroundImage; if (e.image) o.backgroundImage = imageOut(e.image, +d['.formatVersion'] >= 3); }
        if (e.editable) { const sh = shapesOf({ paths: e.paths || [], components: e.components || [] }); for (const x of sh) if (x.attr) for (const [k2, v] of Object.entries(x.attr)) if (Array.isArray(v) && v.length && v.every((n) => typeof n === 'number')) x.attr[k2] = PT(...v); /* Farben wie Glyphs in einer Zeile */ if (sh.length) o.shapes = sh; else delete o.shapes; if (e.anchors && e.anchors.length) o.anchors = anchorsOf(e); o.width = r3(e.width != null ? e.width : FL.width); }
        gd.layers = gd.layers || []; if (!gd.layers.some((x) => x.layerId === o.layerId)) gd.layers.push(o);
      }
    });
  }
}
// Neue Farbebene (Index oder '*') für einen Master, Umrisse aus der Master-Ebene kopiert
export function newExtraLayer(FL, kind, size) {
  const attr = kind === 'full' ? { color: 1 } : kind === 'svg' ? { svg: 1 } : { sbixSize: +size || 128 };
  return { name: kind === 'full' ? 'Color' : kind === 'svg' ? 'svg' : 'iColor ' + (+size || 128), raw: {}, attr, editable: true, width: FL.width, paths: kind === 'full' ? clone(FL.paths).map((P) => ({ ...P, attr: { ...(P.attr || {}), fillColor: [0, 0, 0, 255] } })) : [], components: kind === 'full' ? clone(FL.components) : [], anchors: [] };
}
export function newColorLayer(FL, idx, copy = true) {
  return { name: 'Color ' + idx, raw: {}, attr: { colorPalette: idx === '*' ? '*' : +idx }, editable: true, width: FL.width, paths: copy ? clone(FL.paths) : [], components: copy ? clone(FL.components) : [], anchors: [] };
}
export const colorLayers = (FL) => (FL && FL.assoc ? FL.assoc.filter((e) => e.editable && isColorLayer(e)) : []);

// ---- Export: Konturen in Palettenfarben (wie Glyphs: Reihenfolge der Ebenen = Stapel von unten nach oben) ----
// font: Ductus-Font, liefert Konturen mit color/pal oder null, wenn die Glyphe keine Farbebenen hat
// volle Farbe: Konturen mit eigener Füllfarbe / Verlauf (wie Glyphs „Color“-Ebene, attr color = 1)
export const fullColorLayer = (FL) => (FL && FL.assoc ? FL.assoc.find((e) => e.editable && extraKind(e) === 'full') : null);
export function glyphsRGBA(c) { if (c == null) return null; const v = (Array.isArray(c) ? c : String(c).replace(/[()]/g, '').split(',')).map(Number); const [r, g, b, a] = v.length <= 2 ? [v[0], v[0], v[0], v.length > 1 ? v[1] : 255] : [v[0], v[1], v[2], v.length > 3 ? v[3] : 255];
  const h = (x) => Math.max(0, Math.min(255, Math.round(x || 0))).toString(16).padStart(2, '0'); return { hex: '#' + h(r) + h(g) + h(b), a: (a == null ? 255 : a) / 255 }; }
export function fullContours(font, S, m) {
  const out = []; const all = withStrokes(S.paths || []).filter((P) => P.closed !== false); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const P of all) for (const q of P.pts) { x0 = Math.min(x0, q.a[0]); y0 = Math.min(y0, q.a[1]); x1 = Math.max(x1, q.a[0]); y1 = Math.max(y1, q.a[1]); }
  for (const P0 of S.paths || []) { const at = P0.attr || {}; const stroked = +at.strokeWidth > 0; const col = glyphsRGBA(at.fillColor || at.strokeColor) || { hex: '#000000', a: 1 };
    const shd = (o) => { if (!o) return undefined; const c = glyphsRGBA(o.color) || { hex: '#000000', a: 0.5 }; return { hex: c.hex, a: c.a, x: +(o.offsetX ?? 4) || 0, y: +(o.offsetY ?? 4) || 0, blur: +(o.blur ?? 4) || 0 }; }; const shadow = shd(at.shadow), shadowIn = shd(at.shadowIn); const pattern = at.patternImage && at.patternImage.image ? { url: at.patternImage.image, scale: +(at.patternImage.scale ?? 1) || 1 } : undefined; /* Pattern Image (Attributes, FT3-119) */
    let gradient; if (at.gradient && isFinite(x0)) { const G = at.gradient; const W = x1 - x0, H = y1 - y0; const st = (G.start || [0, 0]).map(Number), en = (G.end || [1, 1]).map(Number); const pt = (q) => [x0 + W * q[0], y0 + H * q[1]];
      const stops = (G.colors || []).map((x) => { const c = glyphsRGBA(x[0]) || { hex: '#000000', a: 1 }; return { o: +x[1] || 0, color: c.hex, alpha: c.a }; });
      gradient = G.type === 'circle' ? { type: 'radial', start: pt(st), r: Math.max(...[[0, 0], [W, 0], [0, H], [W, H]].map((q) => Math.hypot(q[0] - W * st[0], q[1] - H * st[1]))), stops } : { type: 'linear', start: pt(st), end: pt(en), stops }; }
    const cp = (P) => P.pts.map((q) => ({ a: q.a.slice(), l: (q.l || q.a).slice(), r: (q.r || q.a).slice() }));
    /* Handbuch (Attributes): Füllung und Kontur haben eigene Farben. Ohne Konturfarbe (ältere Dateien) bleibt die Kontur in der Füllfarbe und füllt nur mit „fill“. */
    if (stroked && at.strokeColor) { const fc = glyphsRGBA(at.fillColor); const sc = glyphsRGBA(at.strokeColor) || { hex: '#000000', a: 1 };
      if (P0.closed !== false && (gradient || (fc && fc.a > 0) || +at.fill === 1)) out.push({ pts: cp(P0), color: gradient ? (gradient.stops[0] || {}).color || '#000000' : (fc || col).hex, alpha: gradient ? undefined : (fc || col).a < 1 ? (fc || col).a : undefined, gradient, shadow, shadowIn, pattern });
      if (sc.a > 0) { const Q = { ...P0, attr: { ...at } }; delete Q.attr.fill; for (const P of withStrokes([Q])) if (P.closed !== false) out.push({ pts: cp(P), color: sc.hex, alpha: sc.a < 1 ? sc.a : undefined, shadow, shadowIn }); }
      continue; }
    if (!gradient && col.a === 0) continue;
    for (const P of withStrokes([P0])) if (P.closed !== false) out.push({ pts: cp(P), color: gradient ? (gradient.stops[0] || {}).color || '#000000' : col.hex, alpha: gradient ? undefined : col.a < 1 ? col.a : undefined, gradient, shadow, shadowIn, pattern }); }
  for (const c of S.components || []) { const cg = font.glyph(c.ref); if (!cg) continue; const t = compMatrix(c); const CF = fullColorLayer(cg.layers[m]);
    const src = CF ? fullContours(font, CF, m) : font.flatPaths(c.ref, m).map((P) => ({ pts: P.pts, color: '#000000' })); for (const x of src) out.push({ ...x, pts: transformPath({ pts: x.pts }, t).pts }); }
  return out;
}
export function colorContours(font, g, m, depth = 0) {
  const FL = g.layers[m]; const cls = colorLayers(FL); if (!cls.length) { const F = fullColorLayer(FL); return F && depth <= 6 ? fullContours(font, F, m) : null; } if (depth > 6) return null;
  const pals = getPalettes(font.project); const pal0 = pals[0] || [];
  const out = [];
  for (const S of cls) {
    const idx = colorIndexOf(S); const col = idx === '*' ? '#000000' : (pal0[idx] || { hex: '#000000' }).hex;
    const push = (P) => out.push({ pts: P.pts.map((q) => ({ a: q.a.slice(), l: (q.l || q.a).slice(), r: (q.r || q.a).slice() })), color: col, pal: idx === '*' ? 0xFFFF : idx });
    for (const P of withStrokes(S.paths || [])) if (P.closed !== false) push(P);
    for (const c of S.components || []) { // Komponente: deren Farbebene mit demselben Index, sonst ihre Umrisse in dieser Farbe
      const cg = font.glyph(c.ref); if (!cg) continue; const CL = colorLayers(cg.layers[m]).find((x) => colorIndexOf(x) === idx);
      const src = CL ? withStrokes(CL.paths || []) : font.flatPaths(c.ref, m); const t = compMatrix(c);
      for (const P of src) if (P.closed !== false) push(transformPath(P, t));
    }
  }
  return out;
}
export function cpalPalettes(project) { const p = getPalettes(project); return p.length ? p.map((P) => P.map((c) => c.hex)) : null; }
export { pathToShape };
// Anzeige: ist L eine Farbebene, alle Farbebenen des Masters m (Stapel) mit Füllfarbe; sonst null
export function colorStack(font, FL, L, m) {
  if (FL && L && L !== FL && extraKind(L) === 'full') return fullContours(font, L, m).map((c) => ({ paths: [{ closed: true, pts: c.pts }], fill: rgba(c.color, c.alpha == null ? 1 : c.alpha), c }));
  if (!FL || !L || L === FL || !isColorLayer(L)) return null; const pal0 = getPalettes(font.project)[0] || [];
  return colorLayers(FL).map((S) => { const idx = colorIndexOf(S); const c = idx === '*' ? { hex: '#1f2937', a: 1 } : pal0[idx] || { hex: '#9aa3b2', a: 1 };
    const paths = withStrokes(S.paths || []).filter((P) => P.closed !== false);
    for (const comp of S.components || []) { const cg = font.glyph(comp.ref); if (!cg) continue; const CL = colorLayers(cg.layers[m]).find((x) => colorIndexOf(x) === idx); const src = CL ? withStrokes(CL.paths || []) : font.flatPaths(comp.ref, m); const t = compMatrix(comp); for (const P of src) paths.push(transformPath(P, t)); }
    return { paths, fill: rgba(c.hex, S === L ? c.a : c.a * 0.55) }; });
}
const rgba = (hex, a) => { const h = hex.replace('#', ''); return 'rgba(' + parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16) + ',' + a + ')'; };
// Farbige Vorschau (Preview Panel, Text Preview; Handbuch F92): Glyphe mit Farbebenen bzw. voller Farbe zeichnen.
// T: Glyphen- → Bildschirmkoordinaten. Gibt false zurück, wenn die Glyphe keine Farbe hat (dann normal einfarbig zeichnen).
export function drawColorGlyph(ctx, font, name, m, T, trace) {
  const g = font.glyph(name); if (!g || !g.layers[m]) return false; let cs; try { cs = colorContours(font, g, m); } catch (e) { cs = null; } if (!cs || !cs.length) return false;
  for (const c of cs) paintContour(ctx, c, T, trace);
  return true;
}
/* Eine Farbkontur malen: Füllfarbe oder Verlauf, dazu Schatten und Innenschatten (Handbuch: nur Bild-Export/Anzeige, nicht SVG) */
/* Musterbilder: einmal laden, danach als Füllmuster; geladen meldet „ff-pattern-ready“ (Edit-Ansicht zeichnet neu) */
const patCache = new Map();
export function patternImg(url) { let im = patCache.get(url); if (!im) { im = new Image(); im.onload = () => window.dispatchEvent(new Event('ff-pattern-ready')); im.src = url; patCache.set(url, im); } return im.complete && im.naturalWidth ? im : null; }
export function patternsReady(urls) { return Promise.all(urls.map((u) => new Promise((res) => { const im = patCache.get(u) || (patternImg(u), patCache.get(u)); if (im.complete) return res(); im.addEventListener('load', res, { once: true }); im.addEventListener('error', res, { once: true }); }))); }
export function paintContour(ctx, c, T, trace) {
  const sc = Math.abs(T([1, 0])[0] - T([0, 0])[0]) || 1; const path = () => { ctx.beginPath(); trace(ctx, { closed: true, pts: c.pts }, T); };
  if (c.shadow && c.shadow.a > 0) { ctx.save(); path(); ctx.shadowColor = rgba(c.shadow.hex, c.shadow.a); ctx.shadowOffsetX = c.shadow.x * sc; ctx.shadowOffsetY = c.shadow.y * sc; ctx.shadowBlur = c.shadow.blur * sc; ctx.fillStyle = rgba(c.color || '#000000', c.alpha == null ? 1 : c.alpha); ctx.fill('nonzero'); ctx.restore(); }
  {
    path();
    if (c.gradient && c.gradient.stops && c.gradient.stops.length) { const G = c.gradient; const s = T(G.start); let gr;
      if (G.type === 'radial') { const e = T([G.start[0] + G.r, G.start[1]]); gr = ctx.createRadialGradient(s[0], s[1], 0, s[0], s[1], Math.abs(e[0] - s[0])); } else { const e = T(G.end); gr = ctx.createLinearGradient(s[0], s[1], e[0], e[1]); }
      for (const st of G.stops) gr.addColorStop(Math.max(0, Math.min(1, st.o)), rgba(st.color, st.alpha == null ? 1 : st.alpha)); ctx.fillStyle = gr; }
    else ctx.fillStyle = rgba(c.color || '#000000', c.alpha == null ? 1 : c.alpha);
    ctx.fill('nonzero');
    if (c.pattern) { const im = patternImg(c.pattern.url); if (im) { const pt = ctx.createPattern(im, 'repeat'); const o = T([0, 0]); const k = sc * c.pattern.scale; if (pt.setTransform) pt.setTransform(new DOMMatrix([k, 0, 0, k, o[0], o[1]])); ctx.fillStyle = pt; path(); ctx.fill('nonzero'); } }
  }
  if (c.shadowIn && c.shadowIn.a > 0) { const I = c.shadowIn; ctx.save(); path(); ctx.clip('nonzero'); ctx.beginPath(); const W = ctx.canvas.width * 4; ctx.rect(-W, -W, 3 * W, 3 * W); trace(ctx, { closed: true, pts: c.pts.slice().reverse().map((q) => ({ a: q.a, l: q.r, r: q.l })) }, T);
    ctx.shadowColor = rgba(I.hex, I.a); ctx.shadowOffsetX = I.x * sc; ctx.shadowOffsetY = I.y * sc; ctx.shadowBlur = I.blur * sc; ctx.fillStyle = 'rgba(0,0,0,1)'; ctx.fill('evenodd'); ctx.restore(); }
}
