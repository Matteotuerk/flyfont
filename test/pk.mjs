import fs from 'fs'; import * as GW from '../engine/fontbuilder.js';
const d = GW.parsePlist(fs.readFileSync(process.argv[2], 'utf8')); const r = GW.parseGlyphsFile(d); const p = r.project;
for (const [k, v] of Object.entries(p)) { if (k === 'glyphSettings' || k === 'kerning' || k === 'glyphOrder') { console.log(k, '(' + (Array.isArray(v) ? v.length : Object.keys(v).length) + ')'); continue; } console.log(k, JSON.stringify(v).slice(0, 160)); }
console.log('splitFea', typeof GW.splitFea, GW.splitFea.toString().slice(0, 300));
