// Custom Parameters, Teil 2: lokalisierte Namen, Disable autohinting for glyphs, Variable-Font-Namen, Export STAT Table, Ignore out of bounds instances, Instance Preview
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const txt = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8');
  await p.evaluate((t) => window.__ff.openText(t, 'GlyphsUnitTestSans3.glyphs'), txt); await sleep(400);
  const exp = (cps, opts) => p.evaluate((cps, opts) => { const P = window.__ff.app.font.project; P.customParams = cps; window.__ff.changed('font'); const r = window.__ff.exportFonts(opts); return r.files.map((f) => ({ name: f.name, data: Array.from(f.data) })); }, cps, opts);
  const dump = (files) => files.map((f, i) => { const fn = '/tmp/cpy' + i + '.' + f.name.split('.').pop(); fs.writeFileSync(fn, Buffer.from(f.data)); return fn; });
  const py = (fn, code) => JSON.parse(execFileSync('python3', ['-c', 'import sys,json\nfrom fontTools.ttLib import TTFont\nf=TTFont(sys.argv[1])\nN=lambda i,l=0x409: (f["name"].getName(i,3,1,l) and str(f["name"].getName(i,3,1,l)))\n' + code, fn]).toString());
  const inst = await p.evaluate(() => window.__ff.app.font.project.instances.find((i) => i.name === 'Regular'));
  // lokalisierte Namen + Disable autohinting
  let [f] = dump(await exp([{ name: 'preferredFamilyNames', value: [{ language: 'dflt', value: 'Probe Sans' }, { language: 'DEU', value: 'Probe Serifenlos' }] }, { name: 'styleMapStyleNames', value: [{ language: 'DEU', value: 'Standard' }] }, { name: 'Disable autohinting for glyphs', value: ['A', 'h'] }], { otf: true, instances: [inst] }));
  const r1 = py(f, 'cs=f["CFF "].cff.topDictIndex[0].CharStrings\ndef hs(n):\n  c=cs[n]; c.decompile(); return any(op in ("hstem","vstem","hstemhm","vstemhm","hintmask") for op in c.program if isinstance(op,str))\nprint(json.dumps({"f16":N(16),"f16de":N(16,0x407),"s2de":N(2,0x407),"A":hs("A"),"h":hs("h"),"n":hs("n")}))');
  ok(r1.f16 === 'Probe Sans' && r1.f16de === 'Probe Serifenlos', 'preferredFamilyNames dflt + DEU: ' + JSON.stringify(r1));
  ok(r1.s2de === 'Standard', 'styleMapStyleNames DEU');
  ok(!r1.A && !r1.h && r1.n, 'Disable autohinting: A/h ohne Hints, n mit');
  // Variable Font
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.instances.push({ name: 'Ultra', loc: 900, weightClass: 900 }); });
  let fv = dump(await exp([{ name: 'Variable Font Style Name', value: 'Roman' }, { name: 'variablePostscriptFontName', value: 'ProbeVF-Roman' }, { name: 'Export STAT Table', value: 0 }, { name: 'Ignore out of bounds instances', value: 1 }], { variable: true }));
  const r2 = py(fv[0], 'print(json.dumps({"stat":"STAT" in f,"ps":N(6),"st":N(17) or N(2),"full":N(4),"inst":[str(f["name"].getName(i.subfamilyNameID,3,1,0x409)) for i in f["fvar"].instances]}))');
  ok(!r2.stat, 'Export STAT Table 0 → kein STAT');
  ok(r2.ps === 'ProbeVF-Roman', 'variablePostscriptFontName → ID 6');
  ok(r2.st === 'Roman' && /Roman$/.test(r2.full), 'Variable Font Style Name → ' + r2.st + ' / ' + r2.full);
  ok(!r2.inst.includes('Ultra') && r2.inst.includes('Bold'), 'Instanz außerhalb weggelassen: ' + r2.inst.join(','));
  fv = dump(await exp([], { variable: true }));
  ok(py(fv[0], 'print(json.dumps([str(f["name"].getName(i.subfamilyNameID,3,1,0x409)) for i in f["fvar"].instances]))').includes('Ultra'), 'ohne Parameter bleibt die Instanz außerhalb drin');
  ok(py(fv[0], 'print(json.dumps("STAT" in f))') === true, 'STAT standardmäßig da');
  /* Italic Style Linking: STAT bekommt ital-Achse mit Format-3-Wert 0 → 1 */
  fv = dump(await exp([{ name: 'Italic Style Linking', value: 1 }], { variable: true }));
  const isl = py(fv[0], 'S=f["STAT"].table\nax=[a.AxisTag for a in S.DesignAxisRecord.Axis]\nv=[(x.Format,ax[x.AxisIndex],x.Value,getattr(x,"LinkedValue",None),x.Flags,str(f["name"].getName(x.ValueNameID,3,1,0x409))) for x in S.AxisValueArray.AxisValue]\nprint(json.dumps({"ax":ax,"v":v}))');
  ok(isl.ax.includes('ital') && isl.v.some((x) => x[0] === 3 && x[1] === 'ital' && x[2] === 0 && x[3] === 1 && x[4] === 2 && x[5] === 'Regular'), 'Italic Style Linking → STAT ital 0→1: ' + JSON.stringify(isl));
  ok(isl.v.some((x) => x[0] === 1 && x[1] === 'wght'), 'wght-Werte bleiben');
  /* Keep Kerning in one Lookup: Paare mit Marke landen im selben Lookup */
  const kl = async (cps) => { await p.evaluate(() => { const P = window.__ff.app.font.project; P.kerning = [{ left: 'A', right: 'h', value: -30, mv: {} }, { left: 'h', right: 'dieresis', value: -20, mv: {} }]; const g = window.__ff.app.font.glyph('dieresis'); g.extra = Object.assign({}, g.extra, { category: 'Mark', subCategory: 'Nonspacing' }); window.__ff.changed('font'); });
    const [ff] = dump(await exp(cps, { otf: true, instances: [inst] })); return py(ff, 'G=f["GPOS"].table\nfr=[r for r in G.FeatureList.FeatureRecord if r.FeatureTag=="kern"]\nprint(json.dumps(len(fr[0].Feature.LookupListIndex) if fr else 0))'); };
  { const n = await kl([]); ok(n === 2, 'Kerning normal in zwei Lookups: ' + n); }
  ok(await kl([{ name: 'Keep Kerning in one Lookup', value: 1 }]) === 1, 'Keep Kerning in one Lookup → ein Lookup');
  await p.evaluate(() => { window.__ff.app.font.project.kerning = []; });
  /* Optical Size → GPOS size (fontTools zeigt Punkt statt Zehntelpunkt) */
  [f] = dump(await exp([{ name: 'Optical Size', value: '120; 1; 90; 140; Text' }], { otf: true, instances: [inst] }));
  const osz = py(f, 'G=f["GPOS"].table\nfr=[r for r in G.FeatureList.FeatureRecord if r.FeatureTag=="size"]\np=fr[0].Feature.FeatureParams if fr else None\nprint(json.dumps(None if not p else {"ds":p.DesignSize,"sid":p.SubfamilyID,"lo":p.RangeStart,"hi":p.RangeEnd,"nm":str(f["name"].getName(p.SubfamilyNameID,3,1,0x409)),"kern":any(r.FeatureTag=="kern" for r in G.FeatureList.FeatureRecord)}))');
  ok(osz && osz.ds === 12 && osz.sid === 1 && osz.lo === 9 && osz.hi === 14 && osz.nm === "Text", 'Optical Size → size-Feature: ' + JSON.stringify(osz));
  // Text-Tokens in Namen
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.instances = P.instances.filter((i) => i.name !== 'Ultra'); });
  [f] = dump(await exp([{ name: 'openTypeNameDescription', value: '{{{fullName}}}, A ist {{{A:width}}} breit, Version {{{versionMajor}}}.{{{versionMinor}}}, {{{unbekannt}}}' }], { otf: true, instances: [inst] }));
  const d10 = py(f, 'print(json.dumps(N(10)))'); const aw = await p.evaluate(() => null);
  ok(/^Glyphs Unit Test Sans Regular, A ist \d+ breit, Version \d+\.\d+, \{\{\{unbekannt\}\}\}$/.test(d10), 'Text-Tokens im Namen: ' + d10);
  // Instance Preview
  await p.evaluate(() => { const P = window.__ff.app.font.project; const i = P.instances.find((x) => x.name === 'Regular'); i.customParams = [{ name: 'Instance Preview', value: ['h', 'm'] }]; window.__ff.runCmd('fontInfo'); }); await sleep(200);
  await p.click('[data-page="instances"]'); await sleep(150);
  await p.evaluate(() => { const b = [...document.querySelectorAll('[data-sel-i]')].find((x) => /Regular/.test(x.textContent)); if (b) b.click(); }); await sleep(400);
  const ink = await p.evaluate(() => { const c = document.querySelector('#instPrevCv'); if (!c) return -1; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; });
  ok(ink > 50, 'Instanz-Vorschau zeichnet die Glyphen aus „Instance Preview“ (' + ink + ' px)');
  await p.screenshot({ path: '/tmp/instprev.png' });
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' '));
  await b.close(); console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
