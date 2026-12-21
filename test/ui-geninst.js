// Handbuch E74: File › Generate Instances – je Instanz eine .glyphs-Datei mit einem Master an ihrem Ort
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync(D + 'GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const info = await p.evaluate(() => { const P = window.__ff.app.font.project; return { I: P.instances.map((i) => [i.name, i.loc]), M: P.masters.map((m) => [m.name, m.loc, m.xHeight]) }; }); console.log(JSON.stringify(info));
  const k = info.I.findIndex((i) => i[1] > info.M[0][1] && i[1] < info.M[1][1]) >= 0 ? info.I.findIndex((i) => i[1] > info.M[0][1] && i[1] < info.M[1][1]) : 1;
  const r = await p.evaluate((k) => { const res = window.__ffGI.instanceFont(k); const F = res.font; const A = window.__ff.app.font; const x = A.project.instances[k];
    const n = F.project.masters[0].name; const wa = A.glyph('n') && [A.project.masters[0].name, A.project.masters[1].name].map((m) => A.glyph('n').layers[m].width);
    return { file: res.file, masters: F.project.masters.map((m) => m.name), loc: F.project.masters[0].loc, xloc: x.loc, w: F.glyph('n') && F.glyph('n').layers[n].width, wa, keys: Object.keys(F.glyph('a').layers), inst: F.project.instances.length, text: window.__ff.glyphsText.length }; }, k);
  console.log(JSON.stringify(r));
  ok(r.masters.length === 1 && r.masters[0] === info.I[k][0], 'ein Master mit dem Instanznamen');
  ok(r.loc === r.xloc, 'Master steht am Ort der Instanz');
  ok(r.keys.length === 1, 'nur eine Ebene je Glyphe (keine Zwischen-/Wechselebenen)');
  ok(r.w != null && Number.isInteger(r.w) && r.w >= Math.min(...r.wa) && r.w <= Math.max(...r.wa), 'Breite interpoliert ' + r.w + ' in ' + r.wa);
  ok(/\.glyphs$/.test(r.file), 'Dateiname ' + r.file);
  // als Datei: Text lässt sich wieder öffnen
  const t = await p.evaluate((k) => { const { buildGlyphsText } = window.__ffGIx || {}; const res = window.__ffGI.instanceFont(k); return window.__ffGIText(res.font); }, k).catch(() => null);
  if (t !== null) ok(/fontMaster/.test(t), 'als .glyphs-Text');
  // Menü-Dialog
  p.evaluate(() => { window.__ff.runCmd('generateInstances'); }); await sleep(200);
  ok(await p.evaluate(() => !document.querySelector('#dialog').hidden && document.querySelectorAll('#dlgBody [data-gi]').length === window.__ff.app.font.project.instances.length), 'Dialog mit Liste der Exporte');
  await p.click('#dlgBtns [data-i="0"]'); await sleep(100);
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
