// Flyfont – Farbschriften wie in Glyphs: Farbebenen („Color Palette“-Ebenen, attr colorPalette = Index oder *),
// Paletten (Custom Parameter „Color Palettes“), Export als COLR/CPAL. Dazu bleiben alle übrigen Zusatz-Ebenen
// eines Masters (SVG, sbix/iColor, volle Farbe, Sicherungskopien) beim Speichern erhalten.
// Ablage: Master-Ebene L.assoc = [{ name, attr, raw, width, paths, components, anchors, editable }]
import { clone, compMatrix, transformPath } from './model.js';
import { shapeToPath, shapeToComp, shapesOf, anchorsOf, pathToShape } from './glyphsio.js';
import { onlyStrokeAttr, withStrokes } from './monoline.js';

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
export function readAssocLayers(d, font) {
  const ids = (d.fontMaster || []).map((m) => m.id); const names = font.masters;
  for (const gd of d.glyphs || []) {
    const g = font.glyph(gd.glyphname); if (!g) continue;
    for (const m of names) if (g.layers[m]) delete g.layers[m].assoc;
    for (const L of gd.layers || []) {
      if (!L.associatedMasterId || engineLayer(L) || !(isColorLayer(L) || +(L.attr || {}).color === 1)) continue; const m = names[ids.indexOf(L.associatedMasterId)]; const FL = m && g.layers[m]; if (!FL) continue; // übrige Zusatz-Ebenen: Layers-Palette (glyphsio)
      const shapes = L.shapes || [].concat(L.paths || [], L.components || []);
      const raw = clone(L); const e = { name: L.name || '', raw };
      // bearbeitbar: Farbebenen und schlichte Ebenen ohne Füllfarben/Bilder (Formen nur mit Strich-Attributen)
      e.editable = isColorLayer(L) && shapes.every((sh) => !sh.attr || onlyStrokeAttr(sh.attr));
      if (L.attr) e.attr = clone(L.attr);
      if (e.editable) { e.width = L.width != null ? +L.width : FL.width; e.paths = shapes.filter((sh) => sh.nodes).map(shapeToPath); e.components = shapes.filter((sh) => !sh.nodes && (sh.ref || sh.name)).map(shapeToComp);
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
        if (e.editable) { const sh = shapesOf({ paths: e.paths || [], components: e.components || [] }); if (sh.length) o.shapes = sh; else delete o.shapes; if (e.anchors && e.anchors.length) o.anchors = anchorsOf(e); o.width = r3(e.width != null ? e.width : FL.width); }
        gd.layers = gd.layers || []; if (!gd.layers.some((x) => x.layerId === o.layerId)) gd.layers.push(o);
      }
    });
  }
}
// Neue Farbebene (Index oder '*') für einen Master, Umrisse aus der Master-Ebene kopiert
export function newColorLayer(FL, idx, copy = true) {
  return { name: 'Color ' + idx, raw: {}, attr: { colorPalette: idx === '*' ? '*' : +idx }, editable: true, width: FL.width, paths: copy ? clone(FL.paths) : [], components: copy ? clone(FL.components) : [], anchors: [] };
}
export const colorLayers = (FL) => (FL && FL.assoc ? FL.assoc.filter((e) => e.editable && isColorLayer(e)) : []);

// ---- Export: Konturen in Palettenfarben (wie Glyphs: Reihenfolge der Ebenen = Stapel von unten nach oben) ----
// font: Flyfont-Font, liefert Konturen mit color/pal oder null, wenn die Glyphe keine Farbebenen hat
export function colorContours(font, g, m, depth = 0) {
  const FL = g.layers[m]; const cls = colorLayers(FL); if (!cls.length || depth > 6) return null;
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
  if (!FL || !L || L === FL || !isColorLayer(L)) return null; const pal0 = getPalettes(font.project)[0] || [];
  return colorLayers(FL).map((S) => { const idx = colorIndexOf(S); const c = idx === '*' ? { hex: '#1f2937', a: 1 } : pal0[idx] || { hex: '#9aa3b2', a: 1 };
    const paths = withStrokes(S.paths || []).filter((P) => P.closed !== false);
    for (const comp of S.components || []) { const cg = font.glyph(comp.ref); if (!cg) continue; const CL = colorLayers(cg.layers[m]).find((x) => colorIndexOf(x) === idx); const src = CL ? withStrokes(CL.paths || []) : font.flatPaths(comp.ref, m); const t = compMatrix(comp); for (const P of src) paths.push(transformPath(P, t)); }
    return { paths, fill: rgba(c.hex, S === L ? c.a : c.a * 0.55) }; });
}
const rgba = (hex, a) => { const h = hex.replace('#', ''); return 'rgba(' + parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16) + ',' + a + ')'; };
