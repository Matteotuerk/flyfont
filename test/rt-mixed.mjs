import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { buildGlyphsText, readLayers } from '../src/glyphsio.js';
const f = Font.create('T'); const L = f.layer('B', 'Regular'); L.paths.push({ closed: true, pts: [[50,0],[50,700],[150,700],[150,0]].map((a) => ({ a, l: a, r: a, smooth: false })) }); L.components.push({ ref: 'A', x: 200, y: 0 });
const A = f.layer('A', 'Regular'); A.paths.push({ closed: true, pts: [[10,0],[10,100],[90,100],[90,0]].map((a) => ({ a, l: a, r: a, smooth: false })) });
const txt = buildGlyphsText(f); const d = GW.parsePlist(txt); const f2 = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f2);
console.log(JSON.stringify(f2.layer('B', 'Regular').components), f2.layer('B', 'Regular').paths.length);
const i = txt.indexOf('glyphname = B;'); console.log(txt.slice(i, i + 700));
const gB = GW.parseGlyphsFile(GW.parsePlist(txt)); console.log(JSON.stringify(gB.project.glyphSettings.B));
