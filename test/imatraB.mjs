// Devanagari-Tutorial: iMatra-deva.001/.002 … mit Anker „imatra“; pres wählt je Konsonant/Konjunkt die passende Länge
import { autoFeaCode } from '../engine/fontbuilder.js'; import { compileFeatures } from '../engine/otlayout.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const names = 'ka-deva kha-deva ta-deva halant-deva k-deva k_ta-deva iMatra-deva iMatra-deva.001 iMatra-deva.002 aaMatra-deva'.split(' ');
/* Breite 100; Spitze der Varianten 250 / 400 / 600 → Reichweite 150 / 300 / 500 über die Breite hinaus */
const G = { 'iMatra-deva': [100, 250], 'iMatra-deva.001': [100, 400], 'iMatra-deva.002': [100, 600], 'ka-deva': [500, null, 160], 'kha-deva': [520, null, 320], 'ta-deva': [480, null, 290], 'k_ta-deva': [700, null, 480] };
const geo = (n) => { const g = G[n]; if (!g) return null; const a = {}; if (g[1] != null) a.imatra = g[1]; if (g[2] != null) a.top = g[2]; return { width: g[0], anchors: a }; };
const r = autoFeaCode(names, '', null, geo); const P = (r.rules.pres || []).join('\n');
ok(/sub iMatra-deva' \[kha-deva ta-deva\] by iMatra-deva\.001;/.test(P), 'mittlere Länge für kha/ta');
ok(/sub iMatra-deva' \[k_ta-deva\] by iMatra-deva\.002;/.test(P), 'lange Variante für den Konjunkt');
ok(!/ka-deva\] by/.test(P.replace(/k_ta-deva/g, '')), 'ka behält die Grundform');
ok(/sub k-deva ta-deva by k_ta-deva;/.test(P) && P.indexOf('k_ta-deva;') < P.indexOf('lookup pres_imatra'), 'Konjunkte vor der iMatra-Wahl');
ok(!(autoFeaCode(names, '').rules.pres || []).join('').includes('imatra'), 'ohne Maße keine iMatra-Regeln');
let err = null; let c; try { c = compileFeatures(r.code, { glyphNames: names }); } catch (e) { err = e.message; } ok(!err, 'Code kompiliert' + (err ? ': ' + err : ''));
console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
