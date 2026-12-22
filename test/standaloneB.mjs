// Glyphs 4 „Standalone Lookups“: standalone lookup im Feature wird nicht direkt angewendet, nur über Verkettung (Prüfung mit fontTools)
import fs from 'fs'; import { execFileSync } from 'child_process';
import * as GW from '../engine/fontbuilder.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const d = GW.parsePlist(fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans.glyphs', 'utf8')); const r = GW.parseGlyphsFile(d);
const P = r.project; const w = []; P.features = 'feature ccmp {\nstandalone lookup demo {\n  sub A by Adieresis;\n} demo;\nsub A\' lookup demo I;\n} ccmp;\nstandalone lookup out {\n  sub n by m;\n} out;\n';
const b = GW.buildFont(P, r.raws, { warnings: w }); const bytes = b.otf; const ww = b.warnings || []; w.push(...ww); fs.writeFileSync('/tmp/standaloneB.otf', Buffer.from(bytes));
ok(!w.some((x) => /standalone/.test(x)), 'keine Warnung zu standalone: ' + w.filter((x) => /Feature/.test(x)).join(' | '));
const py = `from fontTools.ttLib import TTFont\nf=TTFont('/tmp/standaloneB.otf');g=f['GSUB'].table\nfr=[x for x in g.FeatureList.FeatureRecord if x.FeatureTag=='ccmp']\nimport sys\nidx=[i for i,l in enumerate(g.LookupList.Lookup) if l.LookupType==1 and any(getattr(st,'mapping',{}).get('A')=='Adieresis' for st in l.SubTable)]\nprint(idx, sorted(set(i for x in fr for i in x.Feature.LookupListIndex)), [l.LookupType for l in g.LookupList.Lookup])`;
const out = execFileSync('python3', ['-c', py], { encoding: 'utf8' }).trim(); console.log(out);
const m = /^\[([\d, ]*)\] \[([\d, ]*)\] \[([\d, ]*)\]/.exec(out); const demo = m[1], used = m[2].split(',').filter(Boolean).map(Number), types = m[3].split(',').map(Number);
ok(demo.split(',').length === 1, 'demo genau einmal'); ok(!used.includes(+demo) && used.some((i) => types[i] === 6), 'ccmp nutzt die Verkettung, nicht demo');
ok(+demo < Math.min(...used.filter((i) => types[i] === 6)), 'Reihenfolge bleibt: demo vor der Verkettung');
console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
