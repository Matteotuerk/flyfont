import fs from 'fs'; import * as GW from '../engine/fontbuilder.js';
const t = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/RenameGlyphsTest.glyphs', 'utf8'); const d = GW.parsePlist(t);
const g = d.glyphs.find((x) => x.glyphname === 'a'); console.log(JSON.stringify(g.layers[0].shapes || g.layers[0].paths));
const r = GW.parseGlyphsFile(t); console.log(JSON.stringify(r.raws.find((x) => x.name === 'a').layers).slice(0, 300));
