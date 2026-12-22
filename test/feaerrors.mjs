// Feature-Prüfer: unvollständiger Code hängt nicht, fehlendes ; gibt keine Folgewarnungen (FE3-108)
import { compileFeatures } from '../engine/otlayout.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const run = (c) => { const w = [], e = []; try { compileFeatures(c, { glyphNames: ['A', 'a', 'f', 'i'], warnings: w, errors: e }); } catch (x) { e.push(x.message); } return w.concat(e.map((x) => x.msg || x)); };
let r = run('lookup MyKern {\n  pos A a -10;\n} MyKern;\nfeature kern {\n  lookup MyK\n} kern;\n'); ok(Array.isArray(r), 'lookup ohne { hängt nicht');
r = run('feature ss01 {\n  sub a by a.ss99\n} ss01;\n'); ok(!r.some((x) => /\}, ss01|found “end”/.test(x)) && r.some((x) => /Expected “;”/.test(x)), 'fehlendes ; ohne Folgefehler: ' + r.join(' | '));
r = run('feature ss01 {\n  sub xyz by a;\n} ss01;\n'); ok(!r.some((x) => /different length/.test(x)) && /xyz/.test(r[0]), 'fehlende Glyphe nur einmal gemeldet: ' + r.join(' | '));
console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
