// Glyphen-Prädikate in Feature-Tokens wie im Glyphs-Handbuch: AND/OR/NOT mit Vorrang, Klammern, class(Name), "x" in tags, layer.*
import { expandTokens } from '../engine/tokens.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const glyphs = [{ name: 'a', case: 'lower', tags: ['ipa'] }, { name: 'B', case: 'upper', tags: [] }, { name: 'c', case: 'lower', tags: 'lang ipa' }, { name: 'd.sc', case: 'smallCaps', tags: [] }, { name: 'e', case: 'lower', tags: [], export: false }];
const ctx = { glyphs, numbers: { pad: 10 }, layerValue: (n, pr) => (pr === 'anchors.top.y' ? (n === 'a' ? 700 : 100) : null) };
const X = (t) => { try { return expandTokens(t, ctx); } catch (e) { return 'ERR ' + e.message; } };
ok(X('$["ipa" in tags OR (case == upper AND NOT name == B)]') === 'a c', 'Klammern, OR, AND, NOT');
ok(X('$[case == lower and name endswith "c" or name == B]') === 'B c', 'AND bindet stärker als OR');
ok(X('@N = [a B];\n$[name in class(N) AND case == lower]').endsWith('\na'), 'class(N)');
ok(X('@N = [a B c];\n@T = [$[case == lower]];\n$[name in class(N) AND name in class(T)]').endsWith('\na c'), 'zwei Klassen geschnitten, Klasse mit Token');
ok(X('$[NOT case == lower]') === 'B d.sc', 'NOT vorne (nicht exportierte bleiben draußen)');
ok(X('$[layer.anchors.top.y > 600]') === 'a', 'layer.anchors.top.y');
ok(X('$[name in {"a","c"}]') === 'a c', 'Menge in { }');
ok(X('$[countOfLayers == ]').startsWith('ERR') && X('$[(case == upper]').startsWith('ERR'), 'Fehler bei kaputtem Ausdruck');
ok(X('pos a <$pad 0 ${pad*2} 0>;') === 'pos a <10 0 20 0>;', 'Zahl-Tokens unverändert');
ok(X('@X = [$[case == upper]];') === '@X = [B];', 'Prädikat in Klassen-Klammern');
console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
