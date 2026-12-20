import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { buildGlyphsText, readBackgrounds, readLayers } from '../src/glyphsio.js';
const load = (t) => { const d = GW.parsePlist(t); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); readBackgrounds(d, f); return f; };
const strip = (f) => JSON.stringify(f.glyphs.map((g) => ({ n: g.name, k: g.keys, L: Object.fromEntries(Object.entries(g.layers).sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([m, L]) => [m, { w: Math.round(L.width), p: L.paths.map((P) => [P.closed, P.pts.map((q) => [[q.a, q.l, q.r].map((v) => v.map(Math.round)).join(), q.smooth])]), c: L.components.map((c) => [c.ref, Math.round(c.x), Math.round(c.y)]), a: L.anchors.map((a) => [a.name, Math.round(a.x), Math.round(a.y)]), b: L.background ? L.background.paths.length : 0 }])) })));
let ok = 0, bad = 0;
for (const fp of process.argv.slice(2)) {
  try {
    const f = load(fs.readFileSync(fp, 'utf8')); const t = buildGlyphsText(f); const f2 = load(t);
    const a = strip(f), b = strip(f2);
    if (a === b) ok++; else { bad++; const A = JSON.parse(a), B = JSON.parse(b); if (A.length !== B.length) { const an = new Set(A.map((x) => x.n)); console.log('ANZAHL', fp.split('/').pop(), A.length, B.length, B.filter((x) => !an.has(x.n)).map((x) => x.n).slice(0, 10)); continue; }
      const i = A.findIndex((x, k) => JSON.stringify(x) !== JSON.stringify(B[k])); console.log('DIFF', fp.split('/').pop(), JSON.stringify(A[i]).slice(0, 300), '\n   ', JSON.stringify(B[i]).slice(0, 300)); }
  } catch (e) { bad++; console.log("ERR", fp.split("/").pop(), e.stack.split("\n").slice(0,4).join(" | ")); }
}
console.log('gleich', ok, 'abweichend', bad);
