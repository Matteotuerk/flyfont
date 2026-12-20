// View › Show TrueType Pixels: Pixelraster über der Glyphe, Leiste px ▲▼ / Modus, Wasserfall 8–40 px
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; p.setDefaultTimeout(10000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { window.__ff.app.settings.ttView = { on: false, ppem: 16, mode: 'gray' }; window.__ff.openEdit(['n'], false); }); await sleep(300);
  const dark = () => p.evaluate(() => { const c = document.getElementById('editCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 235 && d[i + 2] > d[i]) n++; return n; });
  const d0 = await dark();
  await p.evaluate(() => { window.__ff.runCmd('ttView'); }); await sleep(400);
  const d1 = await dark(); chk(d1 > d0 * 1.3, 'Pixel über der Glyphe ' + d0 + '→' + d1);
  chk(await p.$eval('#ttBar', (e) => !e.hidden) && (await p.$eval('#ttPx', (e) => e.value)) === '16', 'Leiste mit 16 px');
  const rows = await p.$$eval('#ttWater .ttwR', (x) => x.length); chk(rows >= 20, 'Wasserfall 8–40 px (' + rows + ' Zeilen)');
  const ink = await p.$$eval('#ttWater canvas', (cs) => cs.map((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 250) n++; return n; }));
  chk(ink.filter((n) => n > 0).length === ink.length, 'jede Größe im Wasserfall hat Pixel');
  await p.click('#ttBar [data-ttp="1"]'); await sleep(200); chk((await p.$eval('#ttPx', (e) => e.value)) === '17', '▲ macht 17 px');
  await p.click('#ttWater [data-ttw="30"]'); await sleep(250); chk(await p.evaluate(() => window.__ff.app.settings.ttView.ppem) === 30, 'Klick im Wasserfall wählt 30 px');
  await p.select('#ttMode', 'cleartype'); await sleep(300);
  const color = await p.evaluate(() => { const c = document.getElementById('editCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - d[i + 2]) > 40) n++; return n; });
  chk(color > 200, 'ClearType: farbige Subpixel ' + color); await p.screenshot({ path: '/tmp/ffshots/ttview.png' });
  await p.select('#ttMode', 'bw'); await sleep(200); chk(await p.evaluate(() => window.__ff.app.settings.ttView.mode) === 'bw', 'Schwarzweiß');
  await p.click('#ttBar [data-ttx]'); await sleep(250); chk(await p.$eval('#ttBar', (e) => e.hidden) && !(await p.evaluate(() => window.__ff.app.settings.ttView.on)), '× blendet aus');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
