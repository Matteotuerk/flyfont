// Schrift-Eigenschaften (properties) mit Sprachen bleiben beim Speichern erhalten; Felder setzen nur den Standardwert
import fs from 'fs'; import * as GW from '../engine/fontbuilder.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/';
for (const f of ['GlyphsFileFormatv3.glyphs', 'UFOInstancePropertiesTest.glyphs', 'InstanceFamilyName-G3.glyphs', 'Playfair-v.glyphs']) {
  const d = GW.parsePlist(fs.readFileSync(D + f, 'utf8')); const res = GW.parseGlyphsFile(d);
  const out = GW.parsePlist(GW.buildGlyphsFile(res.project, res.raws).text);
  const norm = (a) => JSON.stringify((a || []).map((x) => ({ key: x.key, value: x.value, values: x.values })).sort((p, q) => (p.key < q.key ? -1 : 1)));
  ok(norm(d.properties) === norm(out.properties), f + ': ' + (d.properties || []).length + ' Eigenschaften gleich');
}
const d = GW.parsePlist(fs.readFileSync(D + 'GlyphsFileFormatv3.glyphs', 'utf8')); const res = GW.parseGlyphsFile(d);
res.project.copyright = 'Neu (c)'; res.project.designer = 'Jemand';
const out = GW.parsePlist(GW.buildGlyphsFile(res.project, res.raws).text);
const c = out.properties.find((x) => x.key === 'copyrights'); const de = out.properties.find((x) => x.key === 'designers');
ok(c.values.find((v) => v.language === 'dflt').value === 'Neu (c)' && c.values.find((v) => v.language === 'DEU').value === 'Deutsches Copyright', 'Feld ändert nur dflt, DEU bleibt');
ok(de && de.values[0].value === 'Jemand', 'neues Feld wird ergänzt');
res.project.copyright = ''; const out2 = GW.parsePlist(GW.buildGlyphsFile(res.project, res.raws).text); const c2 = out2.properties.find((x) => x.key === 'copyrights');
ok(c2 && !c2.values.some((v) => v.language === 'dflt') && c2.values.some((v) => v.language === 'DEU'), 'leeres Feld entfernt nur dflt');
process.exit(fails ? 1 : 0);
