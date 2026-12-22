// Custom Parameters Runde 4 (out_G2): Add Feature/Class/Prefix auf Schrift-Ebene, Disable Masters (Instanz), Export Glyphs zusätzlich,
// Hoch-/Tiefstellung OS/2, Color Layers to COLR/SVG aus Mastern mit Master Color – geprüft mit fontTools
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const py = (f, code) => execFileSync('/tmp/ttfa/v/bin/python', ['-c', "from fontTools.ttLib import TTFont\nf=TTFont('" + f + "')\n" + code]).toString().trim();
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 800 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  const src = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8');
  const load = async () => { await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), src); await sleep(250); };
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const ex = async (fn, opts, name) => { const d = await p.evaluate(async (fn, opts) => { const a = window.__ff.app; (new Function('a', fn))(a); const r = window.__ff.exportFonts(opts); const fs = (await r.files) || r.files; return Array.from(fs[0].data); }, fn.toString().replace(/^[^{]*\{/, '').replace(/\}\s*$/, ''), opts); fs.writeFileSync('/tmp/ffshots/' + name, Buffer.from(d)); return '/tmp/ffshots/' + name; };
  await load();
  // 1. Add Feature / Add Class / Add Prefix als Schrift-Parameter
  let f = await ex(function () { a.font.project.customParams = (a.font.project.customParams || []).concat([{ name: 'Add Class', value: 'Xcl; a b' }, { name: 'Add Prefix', value: 'pre; @Ypre = [a];' }, { name: 'Add Feature', value: 'ss07; sub @Xcl by n;' }]); }, { otf: true }, 'g2a.otf');
  chk(py(f, "print([r.FeatureTag for r in f['GSUB'].table.FeatureList.FeatureRecord])").includes('ss07'), 'Add Feature auf Schrift-Ebene → ss07 im GSUB (Klasse aus Add Class)');
  // 2. Export Glyphs: nicht exportierende Glyphe kommt trotzdem dazu, alle anderen bleiben
  await load(); f = await ex(function () { a.font.glyph('n').export = false; a.font.project.glyphSettings = a.font.project.glyphSettings || {}; (a.font.project.glyphSettings.n = a.font.project.glyphSettings.n || {}).export = false; }, { otf: true }, 'g2b0.otf');
  const without = py(f, "print('n' in f.getGlyphOrder(), len(f.getGlyphOrder()))");
  f = await ex(function () { a.font.glyph('n').export = false; a.font.project.glyphSettings.n.export = false; a.font.project.customParams = (a.font.project.customParams || []).concat([{ name: 'Export Glyphs', value: 'n' }]); }, { otf: true }, 'g2b.otf');
  const withEG = py(f, "print('n' in f.getGlyphOrder(), len(f.getGlyphOrder()))");
  chk(/^False /.test(without) && /^True /.test(withEG) && +withEG.split(' ')[1] === +without.split(' ')[1] + 1, 'Export Glyphs exportiert n zusätzlich (' + without + ' → ' + withEG + ')');
  // 3. Hoch-/Tiefstellung
  await load(); f = await ex(function () { a.font.project.customParams = (a.font.project.customParams || []).concat([['subscriptXSize', 650], ['subscriptYSize', 600], ['subscriptXOffset', 0], ['subscriptYOffset', 75], ['superscriptXSize', 651], ['superscriptYSize', 601], ['superscriptXOffset', 1], ['superscriptYOffset', 350]].map(([n, v]) => ({ name: n, value: v }))); }, { otf: true }, 'g2c.otf');
  chk(py(f, "o=f['OS/2']\nprint(o.ySubscriptXSize,o.ySubscriptYSize,o.ySubscriptXOffset,o.ySubscriptYOffset,o.ySuperscriptXSize,o.ySuperscriptYSize,o.ySuperscriptXOffset,o.ySuperscriptYOffset)") === '650 600 0 75 651 601 1 350', 'OS/2 Hoch-/Tiefstellung geschrieben');
  // 4. Disable Masters (Instanz): Instanz bei Bold-Position ohne den Bold-Master
  await load(); const ms = await p.evaluate(() => window.__ff.app.font.project.masters.map((m) => [m.name, +m.loc]));
  const hi = ms.reduce((x, y) => (y[1] > x[1] ? y : x)); const mid = ms.slice().sort((x, y) => x[1] - y[1])[1];
  const wOf = (fn) => py(fn, "print(f['hmtx']['n'][0])");
  f = await ex(function () {}, { otf: true, instances: [{ name: 'B', loc: hi[1], weightClass: 700 }] }, 'g2d0.otf'); const w0 = wOf(f);
  f = await ex(function () {}, { otf: true, instances: [{ name: 'B', loc: hi[1], weightClass: 700, customParams: [{ name: 'Disable Masters', value: hi[0] }] }] }, 'g2d1.otf'); const w1 = wOf(f);
  f = await ex(function () {}, { otf: true, instances: [{ name: 'M', loc: mid[1], weightClass: 400 }] }, 'g2d2.otf'); const wm = wOf(f);
  chk(w0 !== w1, 'Disable Masters ändert die Instanz (' + w0 + ' → ' + w1 + ', mittlerer Master ' + wm + ')');
  // 5. Color Layers to COLR / SVG aus Mastern mit Master Color
  await load(); f = await ex(function () { const P = a.font.project; const cols = [[220, 40, 40, 255], [40, 90, 220, 128], [20, 160, 60, 255]]; P.masters.forEach((m, i) => { m.masterColor = cols[i % 3]; }); P.customParams = (P.customParams || []).concat([{ name: 'Color Layers to COLR', value: 1 }, { name: 'Color Layers to SVG', value: 1 }]); }, { ttf: true }, 'g2e.ttf');
  const col = py(f, "c=f['COLR']\nimport json\nrec=[r for r in c.ColorLayers.items()] if hasattr(c,'ColorLayers') and c.ColorLayers else []\nprint(c.version, 'SVG ' in f, len(f['CPAL'].palettes[0]), len(c.ColorLayers.get('n',[])) if c.version==0 else -1)");
  console.log(col); const cs = col.split(' ');
  chk((cs[0] === '0' || cs[0] === '1') && cs[1] === 'True' && +cs[2] >= 3, 'COLR + CPAL + SVG aus den Mastern');
  if (cs[0] === '0') chk(+cs[3] === ms.length, 'n hat eine Farbebene je Master (' + cs[3] + ')');
  const svg = py(f, "print(f['SVG '].docList[0][0][:400])"); chk(/fill="#(dc2828|285adc|14a03c)"/.test(svg), 'SVG-Dokument mit Master-Farben');
  // 6. TT-Familienzonen: unter TTFFamilyZonesThreshold schreibt prep den Familienwert (WCVTF)
  await load(); f = await ex(function () { const P = a.font.project; const m = P.masters.find((x) => x.name === a.master); m.ttZones = [{ name: 'xHeight', position: +(m.xHeight ?? P.xHeight), size: 16 }, { name: 'baseline', position: 0, size: -16 }];
    P.customParams = (P.customParams || []).concat([{ name: 'TTFZones', value: [{ name: 'xHeight', position: +(m.xHeight ?? P.xHeight) + 12, size: 16 }, { name: 'baseline', position: 0, size: -16 }] }, { name: 'TTFFamilyZonesThreshold', value: 18 }, { name: 'TTFMinimumDistance', value: 0.5 }]);
    const L = a.font.layer('a', a.master); let hi = null; L.paths.forEach((Pp, ci) => Pp.pts.forEach((q, i) => { if (!hi || q.a[1] > hi[2]) hi = [ci, i, q.a[1]]; })); L.hints = [{ tt: 'anchor', h: true, o: [hi[0], hi[1]] }]; const xh = +(m.xHeight ?? P.xHeight); m.ttZones[0].size = Math.max(16, Math.ceil(hi[2] - xh) + 4); }, { ttf: true, hinting: true }, 'g2f.ttf');
  { const d = await p.evaluate(async () => { const a = window.__ff.app; const ex = window.__ff.exportFonts({ ttf: true, hinting: true, flavor: 'ttf' }); const fl = ((await ex.files) || ex.files).find((x) => /\.ttf$/.test(x.name)); return Array.from(window.__ffTTI.instructTTF(new Uint8Array(fl.data), a.master).bytes); }); fs.writeFileSync('/tmp/ffshots/g2f.ttf', Buffer.from(d));
    const asm = py('/tmp/ffshots/g2f.ttf', "print(' '.join(f['prep'].program.getAssembly()))"); const A = asm.replace(/\/\*.*?\*\//g, ' ').replace(/\s+/g, ' ').trim();
    chk(/MPPEM\[ \] PUSHB\[ \] 18 LT\[ \] IF\[ \] PUSH[BW]\[ \] \d+ \d+ WCVTF/.test(A) && /^PUSHB\[ \] 32 SMD/.test(A), 'prep: Familienzone unter 18 ppem (WCVTF), TTFMinimumDistance 0.5 → 32 ' + A.slice(0, 140)); }
  // 7. Master Stroke / Background Color
  await load(); await p.evaluate(() => { const a = window.__ff.app; const P = a.font.project; const m = P.masters.find((x) => x.name === a.master); m.customParams = (m.customParams || []).concat([{ name: 'Master Background Color', value: [250, 240, 200, 255] }]); window.__ff.openEdit(['n'], false); window.__ff.changed('view'); }); await sleep(300);
  chk(await p.evaluate(() => { const c = document.getElementById('editCanvas'); const d = c.getContext('2d').getImageData(4, 4, 1, 1).data; return d[0] === 250 && d[1] === 240 && d[2] === 200; }), 'Master Background Color färbt die Zeichenfläche');
  // 8. smallCapHeight: Kapitälchen zeigen die Kapitälchenhöhe statt der x-Höhe
  const sc = await p.evaluate(() => { const a = window.__ff.app; const P = a.font.project; const m = P.masters.find((x) => x.name === a.master); m.customParams = (m.customParams || []).concat([{ name: 'smallCapHeight', value: 580 }]); return [window.__ffMetricLines('a.sc'), window.__ffMetricLines('a')]; });
  { const X = (l) => l.find((x) => /x-Height|Small Cap/.test(x.label)); chk(X(sc[0]).label === 'Small Cap Height' && X(sc[0]).y === 580 && X(sc[1]).label === 'x-Height', 'smallCapHeight: Linie bei a.sc, x-Höhe bei a ' + JSON.stringify(sc.map(X))); }
  { /* Master-Parameter capHeight „cyrillic: 720“ gilt nur für kyrillische Glyphen */ const r = await p.evaluate(() => { const a = window.__ff.app; const m = a.font.project.masters.find((x) => x.name === a.master); m.customParams = (m.customParams || []).concat([{ name: 'capHeight', value: 'cyrillic: 720' }, { name: 'descender', value: 'cyrillic: -260' }]); const f = (n, l) => window.__ffMetricLines(n).find((x) => x.label === l).y; return [f('Be-cy', 'Cap Height'), f('B', 'Cap Height'), f('Be-cy', 'Descender')]; });
    chk(r[0] === 720 && r[1] !== 720 && r[2] === -260, 'Schrift-Metriken: Versalhöhe/Unterlänge für Kyrillisch ' + JSON.stringify(r)); }
  f = await ex(function () {}, { otf: true }, 'g2h.otf'); chk(/\b580\b/.test(py(f, "print(f['CFF '].cff.topDictIndex[0].Private.BlueValues)")), 'smallCapHeight: eigene PS-Zone');
  // 9. Use Line Breaks aus: Feature-Code mit \012
  const t1 = await p.evaluate(() => { const P = window.__ff.app.font.project; P.features = (P.features || '') + '\nfeature ss09 {\nsub a by n;\nsub n by a;\n} ss09;\n'; P.customParams = (P.customParams || []).concat([{ name: 'Use Line Breaks', value: 0 }]); return window.__ff.glyphsText(); });
  chk(/sub a by n;\\012sub n by a;/.test(t1), 'Use Line Breaks aus → \\012 im Feature-Code');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), t1); await sleep(250); chk(await p.evaluate(() => /sub a by n;\nsub n by a;/.test(window.__ff.app.font.project.features)), 'wieder geladen mit echten Umbrüchen');
  // 10. Point To Unit Ratio: PDF-Maßstab
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.customParams = (P.customParams || []).concat([{ name: 'Point To Unit Ratio', value: 10 }]); window.__ff.openEdit(['n'], false); window.__dl = []; const o = URL.createObjectURL; URL.createObjectURL = (bl) => { window.__dl.push(bl); return o(bl); }; window.__ff.runCmd('fGlyphImage'); }); await sleep(250);
  await p.select('#giF', 'pdf'); await p.click('#dlgBtns [data-i="1"]'); await sleep(400);
  const pdf = await p.evaluate(async () => (await window.__dl[window.__dl.length - 1].text()).match(/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/)); const wN = await p.evaluate(() => window.__ff.app.font.layer('n', window.__ff.app.master).width);
  chk(pdf && Math.abs(+pdf[1] - wN / 10) < 0.01, 'PDF-Breite = Glyphenbreite / 10 pt ' + (pdf && pdf[0]));
  // 11. styleNames (Instanz-Eigenschaft, lokalisiert) + Scale to UPM
  await load(); f = await ex(function () {}, { otf: true, instances: [{ name: 'Bold', loc: hi[1], weightClass: 700, props: [{ key: 'styleNames', values: [{ language: 'dflt', value: 'Bold' }, { language: 'DEU', value: 'Fett' }] }] }] }, 'g2i.otf');
  chk(py(f, "print([r.toUnicode() for r in f['name'].names if r.nameID in (2,17) and r.langID==0x407])").includes('Fett'), 'styleNames: deutscher Stilname in der name-Tabelle');
  f = await ex(function () {}, { otf: true, instances: [{ name: 'B', loc: hi[1], weightClass: 700, customParams: [{ name: 'Scale to UPM', value: 2048 }] }] }, 'g2j.otf'); const wS = wOf(f);
  chk(py(f, "print(f['head'].unitsPerEm)") === '2048' && Math.abs(+wS - Math.round(+w0 * 2.048)) <= 1, 'Scale to UPM: 2048 Einheiten, Breite ' + w0 + ' → ' + wS);
  { const t = await p.evaluate(() => { const a = window.__ff.app; a.font.project.instances = [{ name: 'Bold', loc: 700, weightClass: 700, props: [{ key: 'styleNames', values: [{ language: 'dflt', value: 'Bold' }, { language: 'DEU', value: 'Fett' }] }] }]; return window.__ff.glyphsText(); });
    chk(/key = styleNames;/.test(t) && /value = Fett;/.test(t), 'Instanz-Eigenschaft styleNames wird gespeichert');
    await p.evaluate((t) => window.__ff.openText(t, 'S.glyphs'), t); await sleep(250); chk(await p.evaluate(() => JSON.stringify(window.__ff.app.font.project.instances[0].props || []).includes('Fett')), 'und wieder geladen'); }
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
