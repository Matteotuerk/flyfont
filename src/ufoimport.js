// UFO-Import, Feinheiten: nach dem Grundimport (engine/ufo.js) die Umrisse direkt aus den .glif-Dateien übernehmen –
// offene Pfade, gemischte Komponenten (mit Skalierung/Drehung), Glatt-Kennung, Anker, zusätzliche UFO-Ebenen
// (Klammer-/Zwischen-/Smart-Ebenen, Sicherungen) und public.background als Hintergrund.
import { parseXMLPlist } from '../engine/ufo.js';
import * as GW from '../engine/fontbuilder.js';

const attrs = (s) => { const o = {}; String(s).replace(/([\w:.-]+)\s*=\s*"([^"]*)"/g, (m, k, v) => { o[k] = v.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&'); return m; }); return o; };
const dirOf = (p) => (/[\\/]/.test(p) ? p.replace(/[\\/][^\\/]*$/, '') : '');
const join = (a, b) => (a ? a.replace(/[\\/]+$/, '') + '/' : '') + b;

// Punktliste einer <contour> → Pfad im Ductus-Modell
export function contourToPath(points) {
  if (!points.length) return null;
  const open = points[0].type === 'move';
  let list = points;
  if (!open) { const i = list.findIndex((q) => q.type !== 'offcurve'); if (i < 0) return null; list = list.slice(i + 1).concat(list.slice(0, i + 1)); }
  const pts = []; let off = [], lead = null;
  const add = (q) => {
    const p = { a: [q.x, q.y], l: [q.x, q.y], r: [q.x, q.y], smooth: !!q.smooth };
    const prev = pts[pts.length - 1];
    if (!prev && off.length) lead = off;
    if (off.length >= 2 && q.type !== 'qcurve') { if (prev) prev.r = off[0]; p.l = off[off.length - 1]; }
    else if (off.length && prev) { const c = off[off.length - 1]; prev.r = [prev.a[0] + (off[0][0] - prev.a[0]) * 2 / 3, prev.a[1] + (off[0][1] - prev.a[1]) * 2 / 3]; p.l = [p.a[0] + (c[0] - p.a[0]) * 2 / 3, p.a[1] + (c[1] - p.a[1]) * 2 / 3]; }
    pts.push(p); off = [];
  };
  for (const q of list) { if (q.type === 'offcurve') off.push([q.x, q.y]); else add(q); }
  if (!open && pts.length && lead && lead.length >= 2) pts[pts.length - 1].r = lead[0];
  if (!open && pts.length) {
    // der letzte Knoten (nach Drehung) ist der erste der Datei: wieder nach vorn
    pts.unshift(pts.pop());
  }
  return { closed: !open, pts };
}

export function glifToLayer(xml) {
  const L = { width: 0, paths: [], components: [], anchors: [] };
  const adv = xml.match(/<advance\b([^>]*)\/?>/); if (adv) L.width = +(attrs(adv[1]).width || 0);
  xml.replace(/<anchor\b([^>]*)\/?>/g, (m, a) => { const o = attrs(a); if (o.name) L.anchors.push({ name: o.name, x: +o.x || 0, y: +o.y || 0 }); return m; });
  xml.replace(/<component\b([^>]*)\/?>/g, (m, a) => {
    const o = attrs(a); const A = o.xScale != null ? +o.xScale : 1, B = +(o.xyScale || 0), C = +(o.yxScale || 0), D = o.yScale != null ? +o.yScale : 1;
    const sx = Math.hypot(A, B) || 1, ang = Math.atan2(B, A) * 180 / Math.PI, sy = (A * D - B * C) / sx;
    const c = { ref: o.base, x: +(o.xOffset || 0), y: +(o.yOffset || 0) };
    if (Math.abs(sx - 1) > 1e-9 || Math.abs(sy - 1) > 1e-9) { c.sx = +sx.toFixed(6); c.sy = +sy.toFixed(6); }
    if (Math.abs(ang) > 1e-9) c.angle = +ang.toFixed(6);
    L.components.push(c); return m;
  });
  xml.replace(/<contour\b[^>]*>([\s\S]*?)<\/contour>/g, (m, inner) => {
    const pts = []; inner.replace(/<point\b([^>]*)\/?>/g, (mm, a) => { const o = attrs(a); pts.push({ x: +o.x || 0, y: +o.y || 0, type: o.type || 'offcurve', smooth: o.smooth === 'yes' }); return mm; });
    if (pts.length === 1 && pts[0].type === 'move' && /\bname="/.test(inner)) { const nm = attrs(inner.match(/<point\b([^>]*)/)[1]).name; (L.anchors = L.anchors || []).push({ name: nm, x: pts[0].x, y: pts[0].y }); return m; } /* UFO 2: Anker als Ein-Punkt-Kontur */
    const P = contourToPath(pts); if (P && P.pts.length) L.paths.push(P); return m;
  });
  const lib = xml.match(/<lib>([\s\S]*?)<\/lib>/); if (lib) { try { L.lib = parseXMLPlist(lib[1]) || {}; } catch (e) { L.lib = {}; } }
  return L;
}

function readLayerSet(ufo, readText) {
  const rd = (f) => readText(join(ufo, f));
  let lc = null; try { lc = rd('layercontents.plist') ? parseXMLPlist(rd('layercontents.plist')) : null; } catch (e) { lc = null; }
  if (!Array.isArray(lc) || !lc.length) lc = [['public.default', 'glyphs']];
  return lc.map(([name, dir], i) => { let contents = {}; try { contents = parseXMLPlist(rd(dir + '/contents.plist') || '<dict/>') || {}; } catch (e) { /* */ } return { name: i === 0 ? 'public.default' : name, dir, contents, rd }; });
}

// font = Ergebnis von Font.fromEngine; sources = [{master, ufo}] (Pfade wie readText sie kennt)
export function applyUFODetails(font, sources, readText) {
  let n = 0;
  for (const { master, ufo } of sources) {
    if (!font.masters.includes(master)) continue;
    for (const layer of readLayerSet(ufo, readText)) {
      for (const [gname, file] of Object.entries(layer.contents)) {
        const g = font.glyph(gname); if (!g) continue; const xml = layer.rd(layer.dir + '/' + file); if (!xml) continue;
        const L = glifToLayer(xml);
        if (layer.name === 'public.default') {
          const T = g.layers[master] || (g.layers[master] = { width: L.width, paths: [], components: [], anchors: [] });
          T.width = L.width; T.paths = L.paths; T.components = L.components; T.anchors = L.anchors;
          if (L.lib) { if (L.lib['com.ductus.colorLabel'] != null) g.extra = { ...(g.extra || {}), color: L.lib['com.ductus.colorLabel'] }; if (L.lib['com.ductus.export'] === false) g.export = false; }
          n++;
        } else if (layer.name === 'public.background') {
          const T = g.layers[master]; if (T) T.background = { paths: L.paths, components: L.components, anchors: L.anchors };
        } else {
          const nm = layer.name; const special = GW.braceLocs(nm) || GW.bracketInfo(nm) || GW.smartPoleInfo(nm);
          const key = special ? nm : '~' + master + ' ' + nm;
          g.layers[key] = { width: L.width, paths: L.paths, components: L.components, anchors: L.anchors, meta: special ? { master } : { kind: 'backup', master, name: nm } };
        }
      }
    }
  }
  return n;
}

// Quellen aus .designspace bzw. einzelnem UFO bestimmen (Master-Namen wie engine/ufo.js sie vergibt)
export function ufoSources(font, readText, dsPath, ufoPath) {
  if (!dsPath) return [{ master: font.masters[0], ufo: ufoPath }];
  const xml = readText(dsPath) || ''; const base = dirOf(dsPath); const out = [];
  xml.replace(/<source\b([^>]*?)(\/>|>([\s\S]*?)<\/source>)/g, (m, a) => { const o = attrs(a); if (o.layer) return m; const name = o.stylename || o.name || 'Master ' + (out.length + 1); out.push({ master: name, ufo: join(base, o.filename) }); return m; });
  return out;
}
