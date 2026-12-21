// Handbuch E102/E82: Cursivy nutzt die Stammdicke und läuft als Export-Filter „Cursivy;Winkel;Korrektur“
import { cursivyPaths } from '../engine/glyphfilters.js';
import { runFilter, parseFilter } from '../engine/exportfilters.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const pt = (x, y, l, r) => ({ a: [x, y], l: l || [x, y], r: r || [x, y] });
// Kreis-artige Rundung (Breite 400) und schmale Form (Breite 80) mit waagrechten Griffen oben/unten
const oval = (w) => ({ closed: true, pts: [pt(0, 250, [0, 120], [0, 380]), pt(w / 2, 500, [w * 0.22, 500], [w * 0.78, 500]), pt(w, 250, [w, 380], [w, 120]), pt(w / 2, 0, [w * 0.78, 0], [w * 0.22, 0])] });
const handleAngle = (P) => { const q = P.pts[1]; return Math.atan2(q.r[1] - q.a[1], q.r[0] - q.a[0]) * 180 / Math.PI; };
const wide = cursivyPaths([oval(400)], 12, 250, 0.5, 80)[0], narrow = cursivyPaths([oval(80)], 12, 250, 0.5, 80)[0], noStem = cursivyPaths([oval(80)], 12, 250, 0.5, 0)[0];
ok(Math.abs(handleAngle(wide)) > 2, 'breite Rundung: Griff gedreht (' + handleAngle(wide).toFixed(2) + '°)');
ok(Math.abs(handleAngle(narrow)) < 0.01, 'Form in Stammbreite: nur geschert, nicht gedreht (' + handleAngle(narrow).toFixed(2) + '°)');
ok(Math.abs(handleAngle(noStem)) > 2, 'ohne Stammdicke wie bisher gedreht');
const f = parseFilter('Cursivy;12;50'); const r = runFilter(f, [oval(400)], { stemV: 80, xHeight: 500 });
ok(r && r.length === 1 && Math.abs(r[0].pts[1].a[0] - (200 + 250 * Math.tan(12 * Math.PI / 180))) < 0.6, 'Export-Filter Cursivy schert um halbe x-Höhe ' + (r && r[0].pts[1].a[0]));
ok(runFilter(parseFilter('Cursify;10'), [oval(400)], {}) !== null, 'Schreibweise Cursify wird auch erkannt');
console.log(fails ? 'FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
