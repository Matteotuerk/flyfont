import fs from 'fs'; import * as GW from '../engine/fontbuilder.js';
const d = GW.parsePlist(fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8'));
const L = d.glyphs[0].layers[0]; console.log(JSON.stringify(L).slice(0, 400)); console.log(GW.stringifyPlist({ layers: [L] }).slice(0, 400));
