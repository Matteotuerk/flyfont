import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js';
const res = GW.parseGlyphsFile(fs.readFileSync(process.argv[2], 'utf8')); const f = Font.fromEngine(res); const { project, raws } = f.toEngine();
const f2 = Font.fromEngine(GW.parseGlyphsFile(GW.buildGlyphsFile(project, raws).text));
console.log(f.glyphs.map((g) => g.name).join(' ')); console.log(f2.glyphs.map((g) => g.name).join(' '));
