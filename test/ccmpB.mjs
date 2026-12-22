// Handbuch: ccmp für weitere Konstellationen (schmale Akzente, .case, Thai, Hebräisch)
import { autoFeaCode } from '../engine/fontbuilder.js'; import { compileFeatures } from '../engine/otlayout.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const names = 'A B a i j idotless jdotless acutecomb gravecomb acutecomb.case gravecomb.case acutecomb.narrow saraAm-thai nikhahit-thai saraAa-thai yoYing-thai yoYing-thai.less saraU-thai bet-hb dagesh-hb betdagesh-hb kafFinal-hb kafdageshFinal-hb shin-hb shindot-hb shinshindot-hb shindageshshindot-hb'.split(' ');
const r = autoFeaCode(names, ''); const C = (r.rules.ccmp || []).join('\n');
ok(/sub \[i j\]' @CombiningTopAccents by \[idotless jdotless\]/.test(C), 'i/j vor Akzenten wie bisher');
ok(/sub \[idotless jdotless\] \[acutecomb\]' by \[acutecomb\.narrow\]/.test(C), 'schmaler Akzent über dotlessi');
ok(/@Uppercase = \[A B\]/.test(C) && /sub @Uppercase \[acutecomb gravecomb\]' by \[acutecomb\.case gravecomb\.case\]/.test(C) && /sub \[acutecomb\.case gravecomb\.case\] \[acutecomb gravecomb\]'/.test(C), '.case-Akzente nach Großbuchstaben, auch gestapelt');
ok(/sub saraAm-thai by nikhahit-thai saraAa-thai;/.test(C) && /sub \[yoYing-thai\]' \[saraU-thai\] by \[yoYing-thai\.less\]/.test(C), 'Thai Sara Am und .less');
ok(/sub bet-hb dagesh-hb by betdagesh-hb;/.test(C) && /sub kafFinal-hb dagesh-hb by kafdageshFinal-hb;/.test(C) && /sub shin-hb shindot-hb by shinshindot-hb;/.test(C) && C.indexOf('shindageshshindot') < C.indexOf('by shinshindot'), 'Hebräisch Dagesch/Punkte, längere zuerst');
let err = null; try { compileFeatures(r.code, { glyphNames: names }); } catch (e) { err = e.message; } ok(!err, 'Code kompiliert' + (err ? ': ' + err : ''));
console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
