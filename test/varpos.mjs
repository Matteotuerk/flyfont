// Variable Werte im Feature-Code (Handbuch „Variable GPOS“): Wahl bzw. Interpolation für statische Instanzen
import { compileFeatures } from '../engine/otlayout.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const names = ['A', 'colon', 'one'];
const val = (code, location, extra = {}) => { const w = []; const r = compileFeatures(code, { glyphNames: names, warnings: w, location, defaultLocation: { wght: 100, wdth: 100 }, ...extra }); const lk = r.L.GPOS.find((l) => l.rules.length); return { v: lk && lk.rules[0][1], w, r }; };
ok(val('feature cpsp { pos A 10 (wght:700) 20; } cpsp;', { wght: 700 }).v.xAdv === 20, 'genau am Ort: 20');
ok(val('feature cpsp { pos A 10 (wght:700) 20; } cpsp;', { wght: 400 }).v.xAdv === 15, 'dazwischen interpoliert: 15');
ok(val('feature cpsp { pos A 10 (wght:700) 20; } cpsp;', { wght: 100 }).v.xAdv === 10, 'am Standard: 10');
ok(val('feature cpsp { pos A 10 (wdth:80) 20 (wdth:40 opsz:28) 30; } cpsp;', { wdth: 40, opsz: 28 }).v.xAdv === 30, 'zwei Achsen, genauer Treffer');
const four = val('feature kern { pos A <10 50 20 0 (wght:700) 30 40 60 0> one; } kern;', { wght: 700 });
ok(four.w.length === 0, 'Vier-Werte-Form ohne Warnung ' + four.w.join(' '));
const vf = val('feature cpsp { pos A 10 (wght:700) 20; } cpsp;', { wght: 100 }, { variableFont: true });
ok(vf.v.xAdv === 10 && vf.v.vk === 0, 'Variable Font: Standardwert, als variabler Wert markiert (Variationen schreibt fontbuilder, Test ui-varpos)');
console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
