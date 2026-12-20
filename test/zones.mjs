import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { buildGlyphsText, readLayers, readZones, zonesOf } from '../src/glyphsio.js';
const load = (t) => { const d = GW.parsePlist(t); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); readZones(d, f); return f; };
let ok = 0, bad = 0, nz = 0;
for (const fp of process.argv.slice(2)) { try {
  const f = load(fs.readFileSync(fp, 'utf8')); const f2 = load(buildGlyphsText(f));
  const z = (F) => JSON.stringify(F.masters.map((m) => zonesOf(F.project || F, m)));
  if (f.masterInfo && Object.values(f.masterInfo).some((m) => m.zones)) nz++;
  if (z(f) === z(f2)) ok++; else { bad++; console.log('DIFF', fp.split('/').pop(), z(f).slice(0, 200), '\n', z(f2).slice(0, 200)); }
} catch (e) { bad++; console.log('ERR', fp.split('/').pop(), e.message); } }
console.log('zones same', ok, 'diff', bad);
