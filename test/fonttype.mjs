// Font Type (Font Info › Other): Default = MM-Ursprung im niedrigsten Eckpunkt, Variable = Ursprung erster Master (FE3-078)
import { sourceWeights, setInterpolationMode } from '../engine/varmodel.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const locs = [[100, 0], [0, 0], [0, 100], [100, 100]]; /* volles Gitter, erster Master nicht in der Ecke */
setInterpolationMode('default'); const a = sourceWeights(locs, [50, 50], 0); setInterpolationMode('variable'); const b = sourceWeights(locs, [50, 50], 0);
ok(a.every((x, i) => Math.abs(x - b[i]) < 1e-9), 'volles Gitter: beide Modelle gleich ' + JSON.stringify(a) + ' ' + JSON.stringify(b));
const sp = [[100, 0], [0, 0], [0, 100]]; /* dünn besetzt */
setInterpolationMode('default'); const c = sourceWeights(sp, [100, 100], 0); setInterpolationMode('variable'); const d = sourceWeights(sp, [100, 100], 0);
ok(Math.abs(c[0] - 1) < 1e-9 && Math.abs(c[1] + 1) < 1e-9 && Math.abs(c[2] - 1) < 1e-9, 'Default: Ecke = B + C − A ' + JSON.stringify(c));
ok(JSON.stringify(c) !== JSON.stringify(d), 'Variable rechnet anders ' + JSON.stringify(d));
setInterpolationMode('default'); console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
