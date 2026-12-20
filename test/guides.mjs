import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { buildGlyphsText, readBackgrounds, readLayers } from '../src/glyphsio.js';
const load = (t) => { const d = GW.parsePlist(t); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); readBackgrounds(d, f); return f; };
const gs = (f) => JSON.stringify(f.glyphs.flatMap((g) => Object.entries(g.layers).map(([m, L]) => [g.name, m, (L.guides || []).map((q) => ({ ...q, angle: Math.round(q.angle * 1000) / 1000 }))])).filter((x) => x[2].length));
let ok = 0, bad = 0, total = 0;
for (const fp of process.argv.slice(2)) {
  const f = load(fs.readFileSync(fp, 'utf8')); const a = gs(f); total += JSON.parse(a).reduce((s, x) => s + x[2].length, 0);
  const b = gs(load(buildGlyphsText(f))); if (a === b) ok++; else { bad++; console.log('DIFF', fp.split('/').pop(), a.slice(0, 200), '\n  ', b.slice(0, 200)); }
}
console.log('Hilfslinien', total, 'gleich', ok, 'abweichend', bad);
