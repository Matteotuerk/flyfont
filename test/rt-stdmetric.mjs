// Standardmetrik mit Name/Filter bzw. ausgeblendet (Font Info › Masters, Klick auf den Metriknamen): speichern und zurücklesen
// Aufruf: bash test/run.sh test/rt-stdmetric.mjs /tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs
import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { buildGlyphsText, readBackgrounds, readLayers } from '../src/glyphsio.js';
const load = (t) => { const d = GW.parsePlist(t); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); readBackgrounds(d, f); return f; };
let ok = 0, bad = 0; const chk = (c, m) => { if (c) ok++; else { bad++; console.log('FEHLER', m); } };
const f = load(fs.readFileSync(process.argv[2], 'utf8')); const P = f.project; const cap = P.masters.map((m) => m.capHeight ?? P.capHeight);
P.stdMetricMeta = { xHeight: { name: 'Small x', filter: 'case == 3' }, capHeight: { hidden: true } };
const t = buildGlyphsText(f); const d = GW.parsePlist(t);
chk(!(d.metrics || []).some((x) => x.type === 'cap height') && (d.metrics || []).some((x) => x.type === 'x-height' && x.name === 'Small x' && x.filter === 'case == 3'), 'Datei: x-Height mit Name/Filter, Cap Height nicht als Zeile');
const f2 = load(t); const P2 = f2.project;
chk(P2.stdMetricMeta && P2.stdMetricMeta.xHeight.name === 'Small x' && P2.stdMetricMeta.xHeight.filter === 'case == 3' && P2.stdMetricMeta.capHeight.hidden, 'zurückgelesen: Name/Filter/ausgeblendet ' + JSON.stringify(P2.stdMetricMeta));
chk(!(P2.extraMetrics || []).length, 'keine Zusatzmetrik entstanden ' + JSON.stringify(P2.extraMetrics));
chk(JSON.stringify(P2.masters.map((m) => m.capHeight ?? P2.capHeight)) === JSON.stringify(cap), 'Cap-Height-Werte intern erhalten ' + JSON.stringify(cap) + ' ' + JSON.stringify(P2.masters.map((m) => m.capHeight ?? P2.capHeight)) + ' ' + JSON.stringify(GW.parsePlist(t).userData['de.glyphswerkstatt'].stdHidden));
chk(JSON.stringify(P2.masters.map((m) => m.xHeight ?? P2.xHeight)) === JSON.stringify(P.masters.map((m) => m.xHeight ?? P.xHeight)), 'x-Height-Werte gleich');
/* Datei aus Glyphs: x-height nur mit Filter (keine einfache Zeile) = die Standardzeile selbst */
const d3 = GW.parsePlist(fs.readFileSync(process.argv[2], 'utf8')); const xi = (d3.metrics || []).findIndex((x) => x.type === "x-height"); if (xi < 0) { console.log("gleich", ok, "abweichend", bad + 1, "(Datei ohne Glyphs-3-Metriken: Testdatei GlyphsUnitTestSans3.glyphs nehmen)"); process.exit(1); } d3.metrics[xi].filter = 'script == "latin"';
const f3 = Font.fromEngine(GW.parseGlyphsFile(d3)); chk(f3.project.stdMetricMeta && f3.project.stdMetricMeta.xHeight.filter === 'script == "latin"' && !(f3.project.extraMetrics || []).some((x) => x.type === 'x-height'), 'Glyphs-Datei: gefilterte x-Height ist die Standardzeile');
console.log('gleich', ok, 'abweichend', bad);
