// Weitere Custom Parameters wie Glyphs: vhea/vmtx, Webfont Only, InterpolationWeightY, DisableAllAutomaticBehaviour, Color Layers to SVG, CJK Grid Horizontal/Vertical
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await p.evaluate(() => { window.__ff.app.settings.restoreTabs = false; }); /* Test rechnet mit Reiter 1 = eigener Reiter (gespeicherte Reiter der Testdatei nicht öffnen) */
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  fs.mkdirSync('/tmp/ffshots', { recursive: true });
  const py = (code) => execFileSync('/tmp/ttfa/v/bin/python', ['-c', code]).toString().trim();
  const exp = async (opts, setup) => { if (setup) await p.evaluate(setup); const r = await p.evaluate(async (o) => { const r = window.__ff.exportFonts(o); const d = r.files[0].data; let load = true; try { await new FontFace('T' + Math.random().toString(36).slice(2), d).load(); } catch (e) { load = String(e); } return { d: Array.from(d), w: r.warnings || [], load }; }, opts);
    const f = '/tmp/ffshots/mp.' + (opts.ttf ? 'ttf' : 'otf'); fs.writeFileSync(f, Buffer.from(r.d)); return Object.assign(r, { f }); };
  const setCP = (list) => p.evaluate((list) => { const pj = window.__ff.app.font.project; pj.customParams = (pj.customParams || []).filter((c) => !list.some((x) => x.name === c.name)).concat(list.filter((x) => x.value != null)); }, list);
  // vhea/vmtx über Master-Parameter
  await p.evaluate(() => { const m = window.__ff.app.font.project.masters[0]; m.customParams = (m.customParams || []).concat([{ name: 'vheaVertAscender', value: 600 }, { name: 'vheaVertDescender', value: -400 }, { name: 'vheaVertLineGap', value: 50 }]); });
  let r = await exp({ ttf: true });
  let o = JSON.parse(py("from fontTools.ttLib import TTFont\nimport json\nf=TTFont('" + r.f + "'); v=f['vhea']; m=f['vmtx'].metrics\nprint(json.dumps({'a':v.ascent,'d':v.descent,'g':v.lineGap,'n':v.numberOfVMetrics,'ng':len(f.getGlyphOrder()),'adv':m[f.getGlyphOrder()[1]][0]}))"));
  chk(o.a === 600 && o.d === -400 && o.g === 50 && o.n === o.ng && o.adv === 1000 && r.load === true, 'vhea/vmtx geschrieben ' + JSON.stringify(o) + ' Browser: ' + r.load);
  await setCP([{ name: 'Export vmtx Table', value: 0 }]); r = await exp({ ttf: true });
  chk(py("from fontTools.ttLib import TTFont\nf=TTFont('" + r.f + "'); print('vhea' in f, 'vmtx' in f)") === 'False False', 'Export vmtx Table aus → keine vhea/vmtx');
  await setCP([{ name: 'Export vmtx Table', value: null }]);
  await p.evaluate(() => { const m = window.__ff.app.font.project.masters[0]; m.customParams = m.customParams.filter((c) => !/^vhea/.test(c.name)); });
  r = await exp({ otf: true }); chk(py("from fontTools.ttLib import TTFont\nf=TTFont('" + r.f + "'); print('vhea' in f)") === 'False', 'ohne Parameter keine vhea');
  // Webfont Only
  await setCP([{ name: 'Webfont Only', value: 1 }]); r = await exp({ ttf: true });
  o = JSON.parse(py("from fontTools.ttLib import TTFont\nimport json\nf=TTFont('" + r.f + "'); print(json.dumps({'post':f['post'].formatType,'mac':sum(1 for n in f['name'].names if n.platformID==1),'grp':sum(1 for n in f['name'].names if n.nameID in (16,17)),'fam':str(f['name'].getDebugName(1))}))"));
  chk(o.post === 3 && o.mac === 0 && o.grp === 0 && o.fam && o.fam !== 'None' && r.load === true, 'Webfont Only: post 3, keine Mac-/Gruppennamen, Familienname bleibt ' + JSON.stringify(o) + ' Browser: ' + r.load);
  await setCP([{ name: 'Webfont Only', value: null }]);
  // InterpolationWeightY: y wie am ersten Master, x wie an der Instanz
  const locs = await p.evaluate(() => window.__ff.app.font.project.masters.map((m) => +m.loc)); const lo = Math.min(...locs), hi = Math.max(...locs), mid = (lo + hi) / 2;
  const coords = (f) => JSON.parse(py("from fontTools.ttLib import TTFont\nimport json\nf=TTFont('" + f + "'); g=f['glyf']['a']; c=g.getCoordinates(f['glyf'])[0]\nprint(json.dumps([[x for x,y in c],[y for x,y in c]]))"));
  r = await exp({ ttf: true, instances: [{ name: 'Lo', loc: lo, weightClass: 300 }] }); const cLo = coords(r.f);
  r = await exp({ ttf: true, instances: [{ name: 'Mid', loc: mid, weightClass: 400 }] }); const cMid = coords(r.f);
  r = await exp({ ttf: true, instances: [{ name: 'MidY', loc: mid, weightClass: 400, customParams: [{ name: 'InterpolationWeightY', value: lo }] }] }); const cY = coords(r.f);
  chk(JSON.stringify(cY[1]) === JSON.stringify(cLo[1]) && JSON.stringify(cY[0]) === JSON.stringify(cMid[0]) && JSON.stringify(cMid[1]) !== JSON.stringify(cLo[1]), 'InterpolationWeightY: y vom Ort ' + lo + ', x vom Ort ' + mid);
  // Local Interpolation: a an der Stelle lo, n bleibt an der Instanz
  const coordsN = (f, g) => JSON.parse(py("from fontTools.ttLib import TTFont\nimport json\nf=TTFont('" + f + "'); print(json.dumps(list(f['glyf']['" + g + "'].getCoordinates(f['glyf'])[0])))"));
  r = await exp({ ttf: true, instances: [{ name: 'MidL', loc: mid, weightClass: 400, customParams: [{ name: 'Local Interpolation', value: lo + '; include: a' }] }] });
  const la = coordsN(r.f, 'a'), ln = coordsN(r.f, 'n'); r = await exp({ ttf: true, instances: [{ name: 'Mid', loc: mid, weightClass: 400 }] }); const mn = coordsN(r.f, 'n'), ma = coordsN(r.f, 'a');
  r = await exp({ ttf: true, instances: [{ name: 'Lo', loc: lo, weightClass: 300 }] }); const lA = coordsN(r.f, 'a');
  chk(JSON.stringify(la) === JSON.stringify(lA) && JSON.stringify(la) !== JSON.stringify(ma) && JSON.stringify(ln) === JSON.stringify(mn), 'Local Interpolation: a wie bei ' + lo + ', n wie die Instanz');
  // DisableAllAutomaticBehaviour: keine automatisch erzeugten Features
  const feas = (f) => py("from fontTools.ttLib import TTFont\nf=TTFont('" + f + "'); s=set()\nfor t in ('GSUB','GPOS'):\n  if t in f and f[t].table.FeatureList: s|={r.FeatureTag for r in f[t].table.FeatureList.FeatureRecord}\nprint(' '.join(sorted(s)))");
  await p.evaluate(() => { window.__ff.app.font.project.features = ''; }); r = await exp({ otf: true }); const fa = feas(r.f);
  await setCP([{ name: 'DisableAllAutomaticBehaviour', value: 1 }]); r = await exp({ otf: true }); const fb = feas(r.f);
  chk(fa.length > 0 && fb.split(' ').filter(Boolean).length < fa.split(' ').length && !/\bmark\b|\bkern\b/.test(fb), 'DisableAllAutomaticBehaviour: automatische Features weg (vorher „' + fa + '“, nachher „' + fb + '“)');
  await setCP([{ name: 'DisableAllAutomaticBehaviour', value: null }]);
  // Kerning in einem Lookup / als Extension
  const kl = (f) => JSON.parse(py("from fontTools.ttLib import TTFont\nimport json\nf=TTFont('" + f + "'); g=f['GPOS'].table\nidx=[i for fr in g.FeatureList.FeatureRecord if fr.FeatureTag=='kern' for i in fr.Feature.LookupListIndex]\nprint(json.dumps({'n':len(set(idx)),'t':sorted({g.LookupList.Lookup[i].LookupType for i in idx})}))"));
  await p.evaluate(() => { const pj = window.__ff.app.font.project; pj.kerning = (pj.kerning || []).concat([{ left: 'a', right: 'n', value: -40 }, { left: 'n', right: 'a', value: -20 }]); });
  r = await exp({ otf: true }); const k0 = kl(r.f);
  await setCP([{ name: 'Keep Kerning in one Lookup', value: 1 }]); r = await exp({ otf: true }); const k1 = kl(r.f);
  await setCP([{ name: 'Use Extension Kerning', value: 1 }]); r = await exp({ otf: true }); const k2 = kl(r.f);
  chk(k1.n === 1 && k1.n <= k0.n && JSON.stringify(k1.t) === '[2]' && JSON.stringify(k2.t) === '[9]' && r.load === true, 'Keep Kerning in one Lookup / Use Extension Kerning ' + JSON.stringify([k0, k1, k2]));
  await setCP([{ name: 'Keep Kerning in one Lookup', value: null }, { name: 'Use Extension Kerning', value: null }]);
  // Arabische Präsentationsformen
  await p.evaluate(() => { const f = window.__ff.app.font; for (const n of ['beh-ar', 'beh-ar.init', 'beh-ar.medi', 'beh-ar.fina']) { const g = f.addGlyph(n); for (const m of f.masters) { const L = g.layers[m]; const v = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false }); L.paths = [{ closed: true, pts: [v(50, 0), v(300, 0), v(300, 100), v(50, 100)] }]; L.width = 350; } } window.__ff.changed('font'); });
  const ap = async () => { const r = await exp({ ttf: true }); return JSON.parse(py("from fontTools.ttLib import TTFont\nimport json\nc=TTFont('" + r.f + "').getBestCmap()\nprint(json.dumps([c.get(0xFE91), c.get(0xFE92), c.get(0xFE90), c.get(0x628)]))")); };
  const a0 = await ap(); await setCP([{ name: 'Use Arabic Presentation Form Unicodes', value: 1 }]); const a1 = await ap();
  chk(a0[0] == null && a1[0] && a1[1] && a1[2] && a1[3] && a1[0] !== a1[3], 'Use Arabic Presentation Form Unicodes: FE91/FE92/FE90 → ' + JSON.stringify(a1));
  await setCP([{ name: 'Use Arabic Presentation Form Unicodes', value: null }]);
  // DisplayStrings: Reiter-Texte in die Datei, „Write DisplayStrings“ = 0 lässt sie weg
  await p.evaluate(() => window.__ff.openEdit(['a', 'n', 'a'], false)); await sleep(200);
  const ds1 = await p.evaluate(() => window.__ff.glyphsText()); await setCP([{ name: 'Write DisplayStrings', value: 0 }]); const ds2 = await p.evaluate(() => window.__ff.glyphsText()); await setCP([{ name: 'Write DisplayStrings', value: null }]);
  chk(/DisplayStrings = \(\s*"?\/a\/n\/a"?\s*\);/.test(ds1) && ds1.indexOf('DisplayStrings') < ds1.indexOf('fontMaster') && !/DisplayStrings =/.test(ds2), 'DisplayStrings geschrieben, mit Write DisplayStrings = 0 nicht');
  // Glyphenreihenfolge wie Glyphs: .notdef, CR, space vorn; TrueType Keep GlyphOrder lässt CR am Ende
  await p.evaluate(() => { const f = window.__ff.app.font; f.addGlyph('CR'); if (!f.glyph('space')) f.addGlyph('space'); window.__ff.changed('font'); });
  const order = async () => { const r = await exp({ ttf: true }); return JSON.parse(py("from fontTools.ttLib import TTFont\nimport json\no=TTFont('" + r.f + "').getGlyphOrder(); print(json.dumps([o[:3], o[-1]]))")); };
  const go1 = await order(); await setCP([{ name: 'TrueType Keep GlyphOrder', value: 1 }]); const go2 = await order(); await setCP([{ name: 'TrueType Keep GlyphOrder', value: null }]);
  chk(go1[0][1] === 'CR' && go1[0][2] === 'space' && go2[0][1] === 'space' && go2[1] === 'CR', 'Glyphenreihenfolge ' + JSON.stringify([go1, go2]));
  // CJK Grid Horizontal/Vertical
  const g = await p.evaluate(() => { const pj = window.__ff.app.font.project; pj.customParams.push({ name: 'CJK Grid', value: 3 }, { name: 'CJK Grid Horizontal', value: 4 }); return window.__ffCJK.cjkGridOf(); });
  chk(g && g.nx === 4 && g.ny === 3, 'CJK Grid Horizontal 4 / Zeilen aus CJK Grid 3 ' + JSON.stringify(g));
  const g2 = await p.evaluate(() => { const pj = window.__ff.app.font.project; pj.customParams = pj.customParams.filter((c) => !/CJK/.test(c.name)); pj.customParams.push({ name: 'CJK Grid Vertical', value: 2 }); return window.__ffCJK.cjkGridOf(); });
  chk(g2 && g2.nx === 0 && g2.ny === 2, 'nur CJK Grid Vertical 2 ' + JSON.stringify(g2));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
