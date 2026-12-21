// Weitere Metriken (Filter, Name, eigener Typ) bleiben mit ihren Werten je Master erhalten
import fs from 'fs'; import * as GW from '../engine/fontbuilder.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/';
let checked = 0;
for (const f of fs.readdirSync(D).filter((n) => n.endsWith('.glyphs'))) {
  const d = GW.parsePlist(fs.readFileSync(D + f, 'utf8')); if (!(d['.formatVersion'] >= 3) || !(d.metrics || []).some((x) => x.filter || x.name)) continue;
  const res = GW.parseGlyphsFile(d); const out = GW.parsePlist(GW.buildGlyphsFile(res.project, res.raws).text);
  const ex = (doc) => (doc.metrics || []).map((x, k) => [x, k]).filter(([x]) => x.filter || x.name).map(([x, k]) => JSON.stringify([x.type || '', x.name || '', x.filter || '', (doc.fontMaster || []).map((fm) => { const v = (fm.metricValues || [])[k] || {}; return [+v.pos || 0, +v.over || 0]; })]));
  const a = ex(d).join('|'), b = ex(out).join('|'); checked++;
  ok(a === b, f + ': ' + ex(d).length + ' weitere Metriken ' + (a === b ? 'gleich' : '\n  vorher ' + a + '\n  nachher ' + b));
}
ok(checked > 0, checked + ' Dateien geprüft');
process.exit(fails ? 1 : 0);
