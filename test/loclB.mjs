// Handbuch Feature-Tabelle: pnum/lnum/case aus .osf/.lf/.tf, locl-Auslöser ohne .locl-Endung (TRK, ROM/MOL, CAT)
import { autoFeaCode } from '../engine/fontbuilder.js'; import { compileFeatures } from '../engine/otlayout.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const names = 'zero one two one.lf two.osf zero.tf i idotaccent S Scedilla Scommaaccent s scedilla scommaaccent l L periodcentered periodcentered.case l_periodcentered_l.loclCAT Ldot'.split(' ');
const r = autoFeaCode(names, ''); const R = (t) => (r.rules[t] || []).join('\n');
ok(/sub one by one\.lf/.test(R('pnum')) && /sub two by two\.osf/.test(R('pnum')), 'pnum aus .lf und .osf');
ok(/sub zero by zero\.tf/.test(R('lnum')) && /sub one by one\.lf/.test(R('lnum')), 'lnum aus .lf und .tf');
ok(/sub one by one\.lf/.test(R('case')), 'case aus .lf bei Ziffern');
const L = R('locl');
ok(/language TRK;[\s\S]*sub i by idotaccent/.test(L) && /language AZE;/.test(L), 'locl TRK (+AZE …) aus idotaccent: ' + L.split('\n').length + ' Zeilen');
ok(/language ROM;[\s\S]*sub Scedilla by Scommaaccent/.test(L) && /language MOL;[\s\S]*sub scedilla by scommaaccent/.test(L), 'locl ROM/MOL aus Scommaaccent/Scedilla');
ok(/language CAT;[\s\S]*sub l periodcentered l by l_periodcentered_l\.loclCAT/.test(L) && /sub L' periodcentered\.case' L by Ldot/.test(L), 'locl CAT: l·l-Ligatur und altes Ŀ');
let err = null; try { compileFeatures(r.code, { glyphNames: names }); } catch (e) { err = e.message; } ok(!err, 'Code kompiliert' + (err ? ': ' + err : ''));
// Gujarati: Halbform, Reph, Rakar wie Devanagari
const gj = 'ka-gujarati kha-gujarati ra-gujarati halant-gujarati k-gujarati reph-gujarati rakar-gujarati k_ra-gujarati'.split(' ');
const rg = autoFeaCode(gj, ''); const G = (t) => (rg.rules[t] || []).join('\n');
ok(/sub ka-gujarati halant-gujarati by k-gujarati/.test(G('half')) && /sub ra-gujarati halant-gujarati by reph-gujarati/.test(G('rphf')) && /sub ka-gujarati halant-gujarati ra-gujarati by k_ra-gujarati/.test(G('rkrf')), 'Gujarati: half, rphf, rkrf');
ok(rg.langsys.some((x) => x[0] === 'gjr2') && rg.langsys.some((x) => x[0] === 'gujr'), 'Sprachsysteme gjr2/gujr');
err = null; try { compileFeatures(rg.code, { glyphNames: gj }); } catch (e) { err = e.message; } ok(!err, 'Gujarati-Code kompiliert' + (err ? ': ' + err : ''));
console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
