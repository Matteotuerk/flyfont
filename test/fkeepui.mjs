// Custom Parameter „Keep UI-Font Bounding Box“: automatischer cjct-Code für Oriya entfällt (Konjunkte stapeln nicht nach unten)
import * as GW from '../engine/fontbuilder.js';
const names = ['ka-oriya', 'ta-oriya', 'k-oriya', 'halant-oriya', 'k_ta-oriya', 'ra-oriya', 'ka-deva', 'ta-deva', 'k-deva', 'halant-deva', 'k_ta-deva', 'space'];
const on = GW.autoFeaOpts({ customParams: [{ name: 'Keep UI-Font Bounding Box', value: 1 }] });
const a = GW.autoFeaCode(names, ''), b = GW.autoFeaCode(names, '', null, on);
const cj = (c, s) => c.code.split('\n').some((l) => /^\s*sub /.test(l) && l.includes('k_ta' + s) && /cjct/.test(c.code.slice(0, c.code.indexOf(l)).split('feature ').pop().slice(0, 4)));
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
if (!cj(a, '-oriya')) { console.log('übersprungen: automatische Oriya-cjct-Regeln noch nicht vorhanden'); process.exit(0); }
chk(!cj(b, '-oriya'), 'Parameter an: kein cjct für Oriya');
chk(cj(b, '-deva') === cj(a, '-deva'), 'Devanagari unverändert');
chk(JSON.stringify(GW.autoFeaOpts({ customParams: [] })) === '{}', 'ohne Parameter keine Optionen');
console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
