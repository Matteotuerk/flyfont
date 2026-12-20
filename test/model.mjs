import fs from 'fs';
import * as GW from '../engine/fontbuilder.js';
import { Font } from '../src/model.js';
const files = process.argv.slice(2);
for (const fp of files) {
  const res = GW.parseGlyphsFile(fs.readFileSync(fp, 'utf8'));
  const f = Font.fromEngine(res);
  const { project, raws } = f.toEngine();
  let bad = 0, tot = 0;
  for (const m of project.masters) {
    const a = GW.buildFont(res.project, res.raws, { instance: { name: m.name, loc: m.loc, locs: m.locs } }).metrics;
    const b = GW.buildFont(project, raws, { instance: { name: m.name, loc: m.loc, locs: m.locs } }).metrics;
    for (const n in a) { tot++; if (!b[n] || Math.abs(a[n].advance - b[n].advance) > 0.6 || Math.abs((a[n].bounds?.xMin ?? 0) + a[n].dx - ((b[n].bounds?.xMin ?? 0) + b[n].dx)) > 0.6) { if (bad < 4) console.log('  diff', m.name, n, JSON.stringify(a[n]).slice(0,120), JSON.stringify(b[n]).slice(0,120)); bad++; } }
  }
  const txt = GW.buildGlyphsFile(project, raws).text; const f2 = Font.fromEngine(GW.parseGlyphsFile(txt));
  console.log(fp.split('/').pop(), f.glyphs.length, 'Glyphen', f.masters.length, 'Master; abweichend', bad, '/', tot, '; Rundreise', f2.glyphs.length);
}
