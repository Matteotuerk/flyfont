import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js';
const res = GW.parseGlyphsFile(fs.readFileSync(process.argv[2], 'utf8'));
let t = Date.now(); const f = Font.fromEngine(res); console.log('fromEngine', Date.now() - t);
t = Date.now(); const { project, raws } = f.toEngine(); console.log('toEngine', Date.now() - t);
const m = project.masters[0];
for (const o of [{}, { removeOverlap: false }, { removeOverlap: false, autoFeatures: false, features: '', psHinting: false, psStemHints: false, kerning: [] }]) { t = Date.now(); GW.buildFont({ ...project, ...o, ignoreBrackets: true }, raws, { instance: { name: m.name, loc: m.loc } }); console.log('build', JSON.stringify(o).slice(0, 60), Date.now() - t); }
t = Date.now(); GW.buildGlyphsFile(project, raws); console.log('glyphsfile', Date.now() - t);
