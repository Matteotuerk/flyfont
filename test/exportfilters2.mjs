// Export-Filter AddExtremes / RemoveOverlap / Transformations / Extrude (Don't Subtract), Linienenden wie Glyphs
import { runFilter, parseFilter, applyExportFilters } from '../engine/exportfilters.js';
import { strokeContour } from '../engine/stroke.js';
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
const P = (pts, closed = true) => ({ closed, pts: pts.map((a) => ({ a, l: a, r: a })) });
const sq = (x, y, s) => P([[x, y], [x + s, y], [x + s, y + s], [x, y + s]]);
// Kreis aus 4 Kurven, gedreht → keine Extrempunkte
const K = 0.5523, r = 100; const circ = { closed: true, pts: [0, 1, 2, 3].map((k) => { const t = k * Math.PI / 2 + 0.4, c = [Math.cos(t), Math.sin(t)], d = [-Math.sin(t), Math.cos(t)]; const a = [c[0] * r, c[1] * r]; return { a, l: [a[0] - d[0] * r * K, a[1] - d[1] * r * K], r: [a[0] + d[0] * r * K, a[1] + d[1] * r * K] }; }) };
let res = runFilter(parseFilter('AddExtremes'), [circ]); chk(res[0].pts.length === 8, 'AddExtremes: 4 → 8 Punkte (' + res[0].pts.length + ')');
res = runFilter(parseFilter('RemoveOverlap'), [sq(0, 0, 100), sq(50, 50, 100)]); chk(res.length === 1 && res[0].pts.length === 8, 'RemoveOverlap: zwei Quadrate → eine Form mit 8 Punkten (' + res.map((x) => x.pts.length) + ')');
res = runFilter(parseFilter('Transformations;OffsetX:10;OffsetY:-5;ScaleX:200;Slant:45'), [sq(0, 0, 100)]); const p2 = res[0].pts[2].a; chk(Math.abs(p2[0] - 310) < 1e-6 && Math.abs(p2[1] - 95) < 1e-6, 'Transformations: Versatz, Skalierung, Schräge ' + JSON.stringify(p2));
const g = [{ name: 'a', contours: [sq(0, 0, 100)] }]; const metrics = { a: { advance: 200, dx: 0 } };
applyExportFilters(g, [parseFilter('Transformations;LSB:+20;RSB:-10;Width:+40')], [], metrics); chk(metrics.a.dx === 40 && metrics.a.advance === 250, 'Transformations: LSB/RSB/Width in den Metriken ' + JSON.stringify(metrics.a));
res = runFilter(parseFilter('Extrude;40;-45'), [sq(0, 0, 100)]); const res2 = runFilter(parseFilter('Extrude;40;-45;0'), [sq(0, 0, 100)]);
chk(res.length === 2 && res2.length === 2 && res[1].pts.length === 6 && res2[1].pts.length > 4, 'Extrude: Tiefe ohne Vorderseite, mit 0 = Don\'t Subtract (' + res.map((x) => x.pts.length) + ' / ' + res2.map((x) => x.pts.length) + ')');
// Linienenden: 2 = eckig (verlängert), 3 = rund nach innen
const line = [{ a: [0, 0], l: [0, 0], r: [0, 0] }, { a: [100, 0], l: [100, 0], r: [100, 0] }];
const xs = (c) => c[0].pts.flatMap((q) => [q.a[0], q.l[0], q.r[0]]);
const sqc = strokeContour(line, false, { width: 20, capStart: 2, capEnd: 2 }), ri = strokeContour(line, false, { width: 20, capStart: 3, capEnd: 3 }), ro = strokeContour(line, false, { width: 20, capStart: 1, capEnd: 1 });
chk(Math.max(...xs(sqc)) === 110 && Math.min(...xs(sqc)) === -10, 'Cap 2 = Square (um halbe Breite verlängert)');
chk(Math.max(...xs(ro)) > 109 && Math.max(...xs(ri)) <= 100.01 && Math.min(...ri[0].pts.map((q) => q.a[0]).filter((x) => x > 50)) < 95, 'Cap 1 rund nach außen, Cap 3 Round Inset nach innen');
// Runde 3 (FT3-065–070): benannte Hatch-Werte, OffsetCurve auto, Autohinting, Origin/SlantCorrection, RoundedFont-Stamm
const bb = (r) => { const xs = r.flatMap((p) => p.pts.map((q) => q.a[0])), ys = r.flatMap((p) => p.pts.map((q) => q.a[1])); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round); };
const big = [P([[100, 0], [400, 0], [400, 500], [100, 500]])];
const h1 = runFilter(parseFilter('HatchOutlineFilter; OriginX: 0; OriginY: 0; StepWidth: 100; Angle: 0; Offset: 10'), big), h2 = runFilter(parseFilter('HatchOutlineFilter; OriginX: 0; OriginY: 0; StepWidth: 25; Angle: 90; Offset: 10'), big), h3 = runFilter(parseFilter('HatchOutlineFilter;0;0;100;0;10'), big);
chk(h1.length !== h2.length && h1.length === h3.length, 'Hatch: Schlüsselnamen gelesen, ohne Namen Origin/StepWidth/Angle/Offset (' + h1.length + '/' + h2.length + '/' + h3.length + ')');
const ln = [P([[0, 0], [0, 500]], false)];
chk(JSON.stringify(bb(runFilter(parseFilter('OffsetCurve;20;20;1;auto'), ln))) === '[-20,0,20,500]', 'OffsetCurve auto = Auto Stroke (mittig, Höhe bleibt) ' + bb(runFilter(parseFilter('OffsetCurve;20;20;1;auto'), ln)));
const cx = { capHeight: 700, xHeight: 500, stemV: 80 }; const c1 = Object.assign({}, cx); res = runFilter(parseFilter('Autohinting'), big, c1); chk(res && c1.autohint === true, 'Autohinting ist ein gültiger Filter');
chk(JSON.stringify(bb(runFilter(parseFilter('Transformations;ScaleY:50;Origin:0'), big, cx))) === '[100,350,400,600]', 'Transformations Origin 0 = Versalhöhe');
const circ0 = { closed: true, pts: [0, 1, 2, 3].map((k) => { const t = k * Math.PI / 2 , c = [Math.cos(t), Math.sin(t)], d = [-Math.sin(t), Math.cos(t)]; const a = [c[0] * r, c[1] * r]; return { a, l: [a[0] - d[0] * r * K, a[1] - d[1] * r * K], r: [a[0] + d[0] * r * K, a[1] + d[1] * r * K] }; }) };
res = runFilter(parseFilter('Transformations;Slant:12;SlantCorrection:1;Origin:3'), [circ0], cx); const plain = runFilter(parseFilter('Transformations;Slant:12;Origin:3'), [circ0], cx);
chk(res.length === 1 && JSON.stringify(res[0].pts.map((q) => q.l.map(Math.round))) !== JSON.stringify(plain[0].pts.map((q) => q.l.map(Math.round))), 'SlantCorrection 1 korrigiert optisch die Kurven');
const r80 = runFilter(parseFilter('RoundedFont;80'), big), rdef = runFilter(parseFilter('RoundedFont'), big, cx); chk(r80.length === 1 && JSON.stringify(r80) === JSON.stringify(rdef), 'RoundedFont: Wert = Stamm, ohne Wert Stamm des Masters');
console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
