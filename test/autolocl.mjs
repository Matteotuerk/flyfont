// locl: eingebaute Auslöser wie im Handbuch (TRK-i, ROM/MOL-Komma, CAT-Ldot, NLD-IJ, URD-Ziffern) – G1-93/94
import { loclCode } from '../engine/autolocl.js';
import { compileFeatures } from '../engine/otlayout.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const names = ['i', 'idotaccent', 'Iacute', 'J', 'iacute', 'j', 'Jacute', 'jacute', 'Iacute_J.loclNLD', 'four-persian', 'four-persian.urdu', 'Scedilla', 'Scommaaccent', 'l', 'periodcentered', 'ldot'];
const r = loclCode(names);
ok(/language NLD;\nsub Iacute J by Iacute_J\.loclNLD;\nsub iacute j' by jacute;/.test(r.code), 'NLD: Ligatur bzw. Jacute');
ok(/script arab;\nlanguage URD;\nsub four-persian by four-persian\.urdu;/.test(r.code), 'URD: .urdu-Ziffern');
ok(/language TRK;\nsub i by idotaccent;/.test(r.code) && /language ROM;\nsub Scedilla by Scommaaccent;/.test(r.code), 'TRK und ROM');
const w = [], e = []; compileFeatures(r.langsys.map(([s, l]) => 'languagesystem ' + s + ' ' + l + ';').join('\n') + '\nlanguagesystem DFLT dflt;\nfeature locl {\n' + r.code + '\n} locl;\n', { glyphNames: names, warnings: w, errors: e });
ok(!w.length && !e.length, 'Code kompiliert ohne Meldung ' + JSON.stringify(w.concat(e)));
console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
