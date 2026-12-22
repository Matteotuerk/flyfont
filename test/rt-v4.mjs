// File Format Version 4: als Version 4 speichern und zurücklesen bleibt gleich (Konturen, Familie, Instanznamen, Farben, Strichlage)
import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { buildGlyphsText, readBackgrounds, readLayers } from '../src/glyphsio.js';
import { exportV4, convertColors } from '../engine/glyphsv4.js';
const load = (t) => { const d = GW.parsePlist(t); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); readBackgrounds(d, f); return f; };
const strip = (f) => JSON.stringify([f.project.familyName, (f.project.instances || []).map((i) => i.name), f.glyphs.map((g) => ({ n: g.name, u: g.unicode, L: Object.fromEntries(Object.entries(g.layers).sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([m, L]) => [m, { w: Math.round(L.width), p: L.paths.map((P) => [P.closed, P.pts.map((q) => [[q.a, q.l, q.r].map((v) => v.map(Math.round)).join(), q.smooth])]), c: L.components.map((c) => [c.ref, Math.round(c.x), Math.round(c.y)]), a: L.anchors.map((a) => [a.name, Math.round(a.x), Math.round(a.y)]) }])) }))]);
let ok = 0, bad = 0; const fail = (m) => { bad++; console.log('FEHLER', m); };
for (const fp of process.argv.slice(2)) {
  try {
    const f = load(fs.readFileSync(fp, 'utf8')); f.project.fileFormat = 4; const t = buildGlyphsText(f); const d = GW.parsePlist(t);
    if (+d['.formatVersion'] !== 4 || 'familyName' in d || !(d.properties || []).some((p) => p.key === 'familyNames') || (d.instances || []).some((i) => 'name' in i)) { fail(fp.split('/').pop() + ' Version-4-Aufbau'); continue; }
    const f2 = load(t); if (strip(f) === strip(f2) && +f2.project.fileFormat === 4) ok++; else fail(fp.split('/').pop() + ' zurückgelesen anders');
  } catch (e) { fail(fp.split('/').pop() + ' ' + e.stack.split('\n').slice(0, 3).join(' | ')); }
}
/* Farben und Strichlage hin und zurück */
const d3 = { customParameters: [{ name: 'Color Palettes', value: [[[255, 0, 0, 255], [0, 128, 255, 255]]] }], glyphs: [{ glyphname: 'a', color: [255, 255, 0, 255], layers: [{ shapes: [{ attr: { fillColor: [0, 51, 255, 255], strokePos: 0, gradient: { type: 'circle', colors: [[[255, 0, 0, 255], 0], [[0, 0, 0, 255], 1]] } }, nodes: [] }], anchors: [{ name: 'top', userData: { x: 1 } }] }] }] };
const ref = JSON.stringify(d3); const d4 = exportV4(JSON.parse(ref)); const sh = d4.glyphs[0].layers[0].shapes[0].attr;
if (!(d4.customParameters[0].value.palettes[0].colors[0][0] === 1 && sh.fillColor[1] === 0.2 && sh.strokePos === 1 && sh.gradient.type === 'radial' && d4.glyphs[0].layers[0].anchors[0].attr.userData.x === 1)) fail('Version 4 Farben ' + JSON.stringify(d4).slice(0, 300));
convertColors(d4, 4, 3); const back = d4.glyphs[0]; if (JSON.stringify(back.layers) !== JSON.stringify(d3.glyphs[0].layers) || JSON.stringify(back.color) !== JSON.stringify(d3.glyphs[0].color)) fail('zurück nach Version 3 ' + JSON.stringify(back).slice(0, 300)); else ok++;
console.log('gleich', ok, 'abweichend', bad);
