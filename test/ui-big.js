const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file:///tmp/ff/index.html'); await sleep(400); await p.click('[data-w="close"]');
  const file = process.argv[2]; const txt = fs.readFileSync(file, 'utf8');
  const t0 = Date.now(); await p.evaluate((t, n) => window.__ff.openText(t, n), txt, file.split('/').pop()); console.log('öffnen ms', Date.now() - t0);
  await sleep(300); await p.screenshot({ path: '/tmp/ffshots/10-big-font.png' });
  await p.evaluate(() => window.__ff.openEdit(['H', 'a', 'm', 'b', 'u', 'r', 'g', 'e', 'f', 'o', 'n', 't', 's'], false)); await sleep(300);
  await p.evaluate(() => { const t = window.__ff.app.tabs[1]; t.active = 6; window.__ff.runCmd('zoomFit'); window.__ff.app.font.touch(); }); await sleep(300);
  await p.screenshot({ path: '/tmp/ffshots/11-big-edit.png' });
  const t1 = Date.now(); for (let i = 0; i < 20; i++) await p.evaluate(() => window.__ff.runCmd('zoomIn')); console.log('20 Zooms ms', Date.now() - t1);
  const t2 = Date.now(); const sv = await p.evaluate(() => window.__ff.glyphsText().length); console.log('speichern', sv, 'Zeichen in ms', Date.now() - t2);
  const t3 = Date.now(); const ex = await p.evaluate(() => { const r = window.__ff.exportFonts({ otf: true, instances: [window.__ff.app.font.project.instances[0]].filter(Boolean) }); return r.files.map((f) => f.name + ' ' + f.data.length); }); console.log('export', ex, 'ms', Date.now() - t3);
  console.log(errs.join('\n') || 'keine Fehler'); await b.close();
})();
