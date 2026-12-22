// Devanagari: abvs, blws, cjct, psts, vatu, pref automatisch (G1-122/123)
import { devaRules } from '../engine/autodeva.js';
import { compileFeatures } from '../engine/otlayout.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const N = ['ka', 'k', 'ra', 'ja', 'halant', 'rakar', 'reph', 'anusvara', 'uMatra', 'iiMatra', 'k_ra', 'k_ka', 'ra_uMatra', 'reph_anusvara', 'ja_iiMatra', 'ra.pref'].map((x) => x.replace(/^([^.]+)/, '$1-deva'));
const r = devaRules(N);
ok((r.blws || []).some((x) => /ra-deva uMatra-deva by ra_uMatra-deva/.test(x)), 'blws ra_uMatra');
ok((r.abvs || []).some((x) => /reph-deva anusvara-deva by reph_anusvara-deva/.test(x)), 'abvs reph_anusvara');
ok((r.psts || []).some((x) => /ja-deva iiMatra-deva by ja_iiMatra-deva/.test(x)), 'psts ja_iiMatra');
ok((r.vatu || []).some((x) => /ka-deva rakar-deva by k_ra-deva/.test(x)), 'vatu k_ra');
ok((r.cjct || []).some((x) => /ka-deva halant-deva ka-deva by k_ka-deva/.test(x)), 'cjct k_ka');
ok((r.pref || []).some((x) => /halant-deva ra-deva by ra-deva\.pref/.test(x)), 'pref ra.pref');
const code = 'languagesystem dev2 dflt;\n' + Object.entries(r).map(([t, L]) => 'feature ' + t + ' {\n' + L.join('\n') + '\n} ' + t + ';').join('\n');
const w = [], e = []; compileFeatures(code, { glyphNames: N, warnings: w, errors: e }); ok(!w.length && !e.length, 'kompiliert ' + JSON.stringify(w.concat(e)));
console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
