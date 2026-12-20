import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js';
const f = Font.fromEngine(GW.parseGlyphsFile(fs.readFileSync(process.argv[2], 'utf8'))); const { project, raws } = f.toEngine();
const txt = GW.buildGlyphsFile(project, raws).text; const f2 = Font.fromEngine(GW.parseGlyphsFile(txt));
for (const n of ['Adieresis', 'h', 'n', 'a']) { const a = f.glyph(n), b = f2.glyph(n); if (!a) continue; const m = f.masters[0]; console.log(n, JSON.stringify(a.layers[m].components), '→', JSON.stringify(b.layers[m].components), a.layers[m].paths.length, b.layers[m].paths.length, a.layers[m].anchors.length, b.layers[m].anchors.length); }
