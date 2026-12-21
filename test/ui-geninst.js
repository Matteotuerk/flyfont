// File › Generate Instances: je Instanz eine .glyphs-Datei mit einem interpolierten Master
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const txt = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8');
  await p.evaluate((t) => window.__ff.openText(t, 'GlyphsUnitTestSans3.glyphs'), txt); await sleep(500);
  const info = await p.evaluate(() => { const f = window.__ff.app.font; return { masters: f.project.masters.map((m) => m.name + '@' + m.loc), insts: (f.project.instances || []).map((i) => i.name + '@' + i.loc) }; });
  console.log(JSON.stringify(info));
  const r = await p.evaluate(() => { const f = window.__ff.app.font; const P = f.project; const inst = P.instances.find((i) => +i.loc > +P.masters[0].loc && +i.loc < +P.masters[P.masters.length - 1].loc) || P.instances[0];
    const { font, incompatible } = window.__ffGI.instanceFont(f, inst); const n = 'A'; const L = font.glyph(n).layers[inst.name]; const L0 = f.glyph(n).layers[P.masters[0].name], L1 = f.glyph(n).layers[P.masters[P.masters.length - 1].name];
    const xs = (L) => L.paths.flatMap((q) => q.pts.map((pt) => pt.a[0]));
    const { files } = window.__ffGI.generateInstanceFiles(f, P.instances);
    return { inst: inst.name, masters: font.project.masters.map((m) => m.name), w: [L0.width, L.width, L1.width], x: [xs(L0)[0], xs(L)[0], xs(L1)[0]], keys: Object.keys(font.glyph(n).layers), incompatible, names: files.map((x) => x.name), text: files.find((x) => x.name.includes(inst.name.replace(/\s+/g, ''))).text, xh: [P.masters[0].xHeight, font.project.masters[0].xHeight, P.masters[P.masters.length - 1].xHeight], kern: font.project.kerning.slice(0, 2) }; });
  ok(r.masters.length === 1 && r.masters[0] === r.inst && r.keys.join() === r.inst, 'ein Master mit dem Instanznamen: ' + r.masters);
  const between = (a) => (a[1] >= Math.min(a[0], a[2]) && a[1] <= Math.max(a[0], a[2]));
  ok(between(r.w) && r.w[0] !== r.w[2], 'Breite interpoliert: ' + r.w);
  ok(between(r.x), 'Umriss interpoliert: ' + r.x);
  ok(r.xh[1] === undefined || between(r.xh.map(Number)), 'x-Höhe interpoliert: ' + r.xh);
  ok(r.kern.every((e) => !e.mv), 'Kerning ohne Master-Werte');
  ok(r.names.length === info.insts.length && r.names.every((n) => /\.glyphs$/.test(n)), 'eine Datei je Instanz: ' + r.names.join(', '));
  // Menü + Dialog
  await p.evaluate(() => { window.__ff.runCmd('generateInstances'); }); await sleep(200);
  ok(await p.evaluate(() => document.querySelector('#dlgTitle').textContent === 'Generate Instances' && document.querySelectorAll('[data-gi]').length > 1), 'Dialog mit Instanzliste');
  await p.screenshot({ path: '/tmp/geninst.png' });
  await p.evaluate(() => document.querySelector('#dlgBtns button:not(.primary)').click());
  // Datei wieder öffnen
  const back = await p.evaluate((t) => { window.__ff.openText(t, 'inst.glyphs'); const f = window.__ff.app.font; return { masters: f.project.masters.length, glyphs: f.glyphs.length, w: f.glyph('A').layers[f.masters[0]].width }; }, r.text); await sleep(200);
  ok(back.masters === 1 && back.glyphs > 10 && back.w === r.w[1], 'erzeugte Datei öffnet sich: ' + JSON.stringify(back));
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' '));
  await b.close(); console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
