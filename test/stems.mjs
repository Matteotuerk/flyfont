import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { buildGlyphsText, readBackgrounds, readLayers } from '../src/glyphsio.js';
const load = (t) => { const d = GW.parsePlist(t); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); readBackgrounds(d, f); return f; };
for (const fp of process.argv.slice(2)) { const t0 = fs.readFileSync(fp, 'utf8'); const t = buildGlyphsText(load(t0));
  const pick = (x) => JSON.stringify([(x.match(/\nstems = \([\s\S]*?\n\);/) || [''])[0].replace(/\s+/g, ''), (x.match(/stemValues = \([^)]*\)/g) || []).map((y) => y.replace(/\s+/g, ''))]);
  console.log(pick(t0) === pick(t) ? 'gleich' : 'ANDERS', fp.split('/').pop(), pick(t0) === pick(t) ? '' : pick(t0) + '\n  ' + pick(t)); }
