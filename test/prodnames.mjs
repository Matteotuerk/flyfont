// Produktionsnamen beim Export (wie Glyphs): GlyphData, uniXXXX, Ligaturen, Suffixe, eigener Name, abschaltbar
import fs from 'fs'; import * as opentype from 'opentype.js'; import * as GW from '../engine/fontbuilder.js'; import { productionName } from '../engine/prodnames.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const t = [['A', 'A'], ['Adieresis', 'Adieresis'], ['a.sc', 'a.sc'], ['f_i', 'f_i'], ['Ge-cy', 'uni0413'], ['Ge-cy.ss01', 'uni0413.ss01'], ['Ge-cy_Ge-cy', 'uni04130413'], ['Germandbls', 'uni1E9E'], ['brevecomb_acutecomb', null], ['zero.osf', 'zero.osf']];
for (const [n, w] of t) { const p = productionName(n, null, null); ok(w == null ? /^uni[0-9A-F]{8}$|_/.test(p) : p === w, n + ' → ' + p + (w ? ' (erwartet ' + w + ')' : '')); }
ok(productionName('myglyph', 'my_prod', null) === 'my_prod', 'eigener Production Name gewinnt');
ok(productionName('xyz', null, 0x1F600) === 'u1F600', 'unbekannter Name mit Unicode → u1F600');
const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/';
const d = GW.parsePlist(fs.readFileSync(D + 'GlyphsUnitTestSans.glyphs', 'utf8')); const res = GW.parseGlyphsFile(d);
const pj = res.project; pj.glyphSettings.adieresis = { ...(pj.glyphSettings.adieresis || {}), productionName: 'adieresis_custom' };
const names = (otf) => { const T = GW.readTables(otf); return T.glyphNames || null; };
const b1 = GW.buildFont(pj, res.raws, { ttf: true });
const f1 = opentype.parse(b1.otf.buffer.slice(b1.otf.byteOffset, b1.otf.byteOffset + b1.otf.byteLength));
const n1 = Array.from({ length: f1.glyphs.length }, (_, i) => f1.glyphs.get(i).name);
ok(n1.includes('adieresis_custom') && !n1.includes('adieresis'), 'OTF (CFF) trägt Produktionsnamen: ' + n1.filter((n) => /dieresis/.test(n)).join(' '));
const f2 = opentype.parse(b1.ttf.buffer.slice(b1.ttf.byteOffset, b1.ttf.byteOffset + b1.ttf.byteLength)); const n2 = Array.from({ length: f2.glyphs.length }, (_, i) => f2.glyphs.get(i).name);
ok(n2.includes('adieresis_custom'), 'TTF (post) trägt Produktionsnamen');
ok(b1.names.includes('adieresis'), 'intern bleiben die lesbaren Namen');
const pj2 = { ...pj, customParams: (pj.customParams || []).concat([{ name: "Don't use Production Names", value: 1 }]) };
const b2 = GW.buildFont(pj2, res.raws, {}); const f3 = opentype.parse(b2.otf.buffer.slice(b2.otf.byteOffset, b2.otf.byteOffset + b2.otf.byteLength));
ok(Array.from({ length: f3.glyphs.length }, (_, i) => f3.glyphs.get(i).name).includes('adieresis'), "„Don't use Production Names“ behält lesbare Namen");
process.exit(fails ? 1 : 0);
