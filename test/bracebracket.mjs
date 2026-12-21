// Handbuch E49: Wechsel-Ebene, die zugleich Zwischen-Ebene ist („Bold {180} [150]“) – statisch, variabel, .glyphs hin und zurück
import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { buildGlyphsText, readBackgrounds, readLayers } from '../src/glyphsio.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const load = (t) => { const d = GW.parsePlist(t); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); readBackgrounds(d, f); return f; };
const f = load(fs.readFileSync(process.argv[2], 'utf8'));
const g = f.glyph('A'); const shift = (L, dy) => { const C = JSON.parse(JSON.stringify(L)); delete C.meta; for (const P of C.paths) for (const q of P.pts) for (const k of ['a', 'l', 'r']) if (q[k] && q[k][1] > 300) q[k] = [q[k][0], q[k][1] + dy]; return C; };
g.layers['Regular [150]'] = shift(g.layers.Regular, 50); g.layers['Bold [150]'] = shift(g.layers.Bold, 50); g.layers['Bold {180} [150]'] = shift(g.layers.Bold, 300);
for (const k of ['Regular [150]', 'Bold [150]', 'Bold {180} [150]']) g.layers[k].meta = { kind: 'bracket', master: GW.bracketInfo(k).master };
f.touch && f.touch();
const top = (L) => Math.max(...(L.contours || L.paths || []).flatMap((c) => (c.pts || c.points || []).map((q) => (q.a ? q.a[1] : q.y != null ? q.y : q[1]))));
const { project, raws } = f.toEngine(); const raw = raws.find((r) => r.name === 'A'); const ms = project.masters;
const sp = GW.specialLayersOf(raw); ok(sp.braceAlts.length === 1 && sp.brackets.length === 2 && sp.braces.length === 0, 'Ebenen erkannt: ' + JSON.stringify({ b: sp.brackets.map((x) => x.name), ba: sp.braceAlts.map((x) => x.name + ' ' + x.master) }));
const t = (v) => top(GW.interpolateRaw(raw, ms, v, []));
const tBold = t(220), t180 = t(180), t120 = t(120);
console.log({ t120, t180, tBold, rawTops: Object.fromEntries(Object.entries(raw.layers).map(([k, L]) => [k, top(L)])) });
ok(Math.abs(t180 - top(raw.layers['Bold {180} [150]'])) < 1, 'bei 180: Zwischen-Ebene der Wechsel-Form gilt');
ok(t120 < top(raw.layers['Regular [150]']), 'bei 120 (Wechsel aus): normale Form');
// .glyphs hin und zurück
const txt = buildGlyphsText(f); ok(/coordinates/.test(txt) && /axisRules/.test(txt), 'als Ebene mit coordinates + axisRules gespeichert');
const f2 = load(txt); ok(!!f2.glyph('A').layers['Bold {180} [150]'], 'nach Öffnen wieder da: ' + Object.keys(f2.glyph('A').layers).join('|'));
// variabel
const vf = GW.buildVariableFont(project, raws, {}); ok(vf && vf.ttf && vf.ttf.length > 1000, 'variabler Font gebaut'); ok(!(vf.warnings || []).some((w) => /„A/.test(w) && /nicht kompatibel/.test(w)), 'keine Kompatibilitätswarnung für A');
console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
