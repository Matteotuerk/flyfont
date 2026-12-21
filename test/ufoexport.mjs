// UFO-Export: mit fontTools (ufoLib, designspaceLib) prüfen und mit dem eigenen UFO-Import zurücklesen
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { readLayers, readBackgrounds, readZones, readDims } from '../src/glyphsio.js';
import { buildUFOFiles, zipStore, glifFileName } from '../src/ufoexport.js';
import { applyUFODetails, ufoSources } from '../src/ufoimport.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const u = new Set(); ok(glifFileName('A', u) === 'A_.glif' && glifFileName('a', u) === 'a.glif' && glifFileName('con', u) === '_con.glif' && glifFileName('a', new Set(['a.glif'])) !== 'a.glif', 'Dateinamen nach UFO-Regel');
for (const fp of process.argv.slice(2)) {
  const d = GW.parsePlist(fs.readFileSync(fp, 'utf8')); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); readBackgrounds(d, f); readZones(d, f); readDims(d, f);
  const files = buildUFOFiles(f); const out = '/tmp/ufoout/' + path.basename(fp, '.glyphs'); fs.rmSync(out, { recursive: true, force: true });
  for (const x of files) { const p = path.join(out, x.name); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, x.data); }
  const ufos = fs.readdirSync(out).filter((n) => n.endsWith('.ufo')); const ds = fs.readdirSync(out).find((n) => n.endsWith('.designspace'));
  let r = ''; try { r = execFileSync('python3', ['-I', '-c', `import sys,os
from fontTools.ufoLib import UFOReader
n=0; pts=0; L=0
for p in sys.argv[2:]:
    rd=UFOReader(p, validate=True); gs=rd.getGlyphSet(); n+=len(gs.keys())
    rd.readInfo(type('I',(object,),{})()); rd.readGroups(); rd.readKerning(); rd.readFeatures()
    for k in gs.keys():
        g=type('G',(object,),{})(); 
        from fontTools.pens.recordingPen import RecordingPointPen
        pen=RecordingPointPen(); gs.readGlyph(k, g, pen); pts+=len(pen.value)
    for ln in rd.getLayerNames()[1:]:
        lg=rd.getGlyphSet(ln); L+=1
        for k in lg.keys(): lg.readGlyph(k, type('G',(object,),{})(), RecordingPointPen())
if sys.argv[1]!='-':
    from fontTools.designspaceLib import DesignSpaceDocument
    doc=DesignSpaceDocument.fromfile(sys.argv[1]); print('ds', len(doc.sources), len(doc.axes), end=' ')
print('glyphs', n, 'ops', pts, 'extralayers', L)`, ds ? path.join(out, ds) : '-', ...ufos.map((n) => path.join(out, n))]).toString().trim(); } catch (e) { r = 'ERR ' + String(e.stderr || e.message).split('\n').slice(-3).join(' '); }
  const want = f.glyphs.length * f.masters.length;
  ok(new RegExp('glyphs ' + want + ' ').test(r) && (!ds || /^ds /.test(r)), path.basename(fp) + ': ' + ufos.length + ' UFO(s)' + (ds ? ' + designspace' : '') + ' – fontTools: ' + r);
  // zurück mit eigenem Import
  const texts = new Map(); const walk = (dir) => { for (const n of fs.readdirSync(dir)) { const p = path.join(dir, n); if (fs.statSync(p).isDirectory()) walk(p); else texts.set(p.slice(out.length + 1), fs.readFileSync(p, 'utf8')); } }; walk(out);
  const res = ds ? GW.parseDesignspace(ds, (p) => texts.get(p.replace(/^\.\//, '')) ?? null) : GW.parseUFO(ufos[0], (p) => texts.get(p) ?? null);
  const g2 = Font.fromEngine(res); const rt = (p) => texts.get(p.replace(/^\.\//, '')) ?? null; applyUFODetails(g2, ufoSources(g2, rt, ds, ufos[0]), rt);
  const cnt = (F) => F.glyphs.reduce((a, g) => a + F.masters.map((m) => g.layers[m]).filter(Boolean).reduce((b, L) => b + (L.paths || []).reduce((c, P) => c + P.pts.length, 0), 0), 0);
  const sig = (g) => { const o = {}; for (const [k, L] of Object.entries(g.layers)) { if (!L) continue; const pk = (L.meta && L.meta.kind === 'backup') ? '~' + L.meta.master + '|' + L.meta.name : k; o[pk] = (L.paths || []).map((P) => P.pts.length + (P.closed ? '' : 'o') + '@' + Math.round(P.pts.reduce((a, q) => a + q.a[0] + 2 * q.a[1] + 3 * q.l[0] + 5 * q.l[1] + 7 * q.r[0] + 11 * q.r[1], 0) * 10) + (P.pts.filter((q) => q.smooth).length ? 's' + P.pts.filter((q) => q.smooth).length : '')).concat((L.components || []).map((c) => c.ref)).join(','); } return JSON.stringify(Object.keys(o).sort().map((k) => k + ':' + o[k])); };
  const sig2 = (g) => sig(g).replace(/~[^|"]*\|/g, '~'); const bad = f.glyphs.filter((g) => { const h = g2.byName.get(g.name); return !h || sig2(g) !== sig2(h); });
  if (process.env.DBG) for (const g of bad.slice(0, 8)) console.log(g.name, sig(g), g2.byName.get(g.name) && sig(g2.byName.get(g.name)));
  ok(g2.glyphs.length === f.glyphs.length && !bad.length, path.basename(fp) + ': zurückgelesen ' + g2.glyphs.length + ' Glyphen, Ebenen/Pfade/Komponenten gleich' + (bad.length ? ' – abweichend: ' + bad.slice(0, 5).map((g) => g.name).join(' ') : ''));
}
// Optionen: nur ein Master, Produktionsnamen
{ const fp = '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs'; if (fs.existsSync(fp)) {
  const d = GW.parsePlist(fs.readFileSync(fp, 'utf8')); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f);
  const one = buildUFOFiles(f, { masters: ['Bold'] }); const ufos = [...new Set(one.map((x) => x.name.split('/')[0]))];
  ok(ufos.length === 1 && /Bold\.ufo$/.test(ufos[0]) && !one.some((x) => x.name.endsWith('.designspace')), 'nur Master Bold: ' + ufos.join(','));
  f.glyph('a').extra = { productionName: 'uniE0A1' };
  const pr = buildUFOFiles(f, { masters: ['Regular'], productionNames: true }); const cont = new TextDecoder().decode(pr.find((x) => /glyphs\/contents\.plist$/.test(x.name)).data);
  const adie = new TextDecoder().decode(pr.find((x) => /adieresis\.glif$/.test(x.name)).data);
  ok(/<key>uniE0A1<\/key>/.test(cont) && !/<key>a<\/key>/.test(cont) && /base="uniE0A1"/.test(adie), 'Produktionsnamen in Glyphen und Komponenten');
} }
ok(zipStore([{ name: 'a/b.txt', data: new TextEncoder().encode('hallo') }]).length > 100, 'ZIP');
process.exit(fails ? 1 : 0);
