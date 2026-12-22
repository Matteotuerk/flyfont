const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file:///tmp/ff/index.html'); await sleep(400); await p.click('[data-w="close"]'); await p.evaluate(() => { window.__ff.app.settings.restoreTabs = false; }); /* Test rechnet mit Reiter 1 = eigener Reiter (gespeicherte Reiter der Testdatei nicht öffnen) */
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  // Kerning im Text
  await p.evaluate(() => window.__ff.openEdit(['A', 'n'], false)); await sleep(200);
  await p.keyboard.press('t'); await p.evaluate(() => { const t = window.__ff.app.tabs[1]; t.cursor = 1; });
  const k0 = await p.evaluate(() => window.__ff.app.font.project.kerning.find((k) => k.left === '@A' && k.right === '@n'));
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(100);
  const k1 = await p.evaluate(() => window.__ff.app.font.project.kerning.find((k) => k.left === '@A' && k.right === '@n'));
  ok(k1 && k1.mv.Light === (k0 ? k0.mv.Light : 0) + 2, 'Strg+Alt+← ×2 erhöht (Handbuch-Tabelle): @A @n ' + (k0 && k0.mv.Light) + ' → ' + (k1 && k1.mv.Light));
  await p.screenshot({ path: '/tmp/ffshots/12-kern.png' });
  // Schriftinfo
  await p.keyboard.press('Escape');
  await p.keyboard.down('Control'); await p.keyboard.press('i'); await p.keyboard.up('Control'); await sleep(100);
  ok(await p.evaluate(() => !document.querySelector('#fiSheet').hidden), 'Strg+I öffnet Schriftinfo');
  await p.screenshot({ path: '/tmp/ffshots/13-info-font.png' });
  await p.click('[data-page="masters"]'); await sleep(100); await p.screenshot({ path: '/tmp/ffshots/14-info-master.png' });
  await p.click('[data-page="features"]'); await sleep(100);
  await p.evaluate(() => { const ta = document.querySelector('#feaCode'); ta.value += '\nfeature liga {\n  sub f i by f_i\n} liga;\n'; ta.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.click('#feaCheck'); await sleep(100);
  const errsF = await p.evaluate(() => [...document.querySelectorAll('#feaErr li')].map((l) => l.textContent));
  ok(errsF.some((x) => /Line/.test(x)), 'Feature-Fehler mit Zeile: ' + JSON.stringify(errsF).slice(0, 200));
  await p.screenshot({ path: '/tmp/ffshots/15-info-fea.png' });
  await p.click('.shClose'); await sleep(100);
  ok(await p.evaluate(() => window.__ff.app.font.project.features.includes('f_i')), 'Feature-Code gespeichert');
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(100);
  ok(await p.evaluate(() => !window.__ff.app.font.project.features.includes('f_i')), 'Strg+Z macht Schriftinfo-Änderung rückgängig');
  // Kerning-Fenster
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('k'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(100);
  ok(await p.evaluate(() => document.querySelectorAll('#kernFloat:not([hidden]) .kfR').length > 5), 'Kerning-Fenster zeigt Paare');
  await p.screenshot({ path: '/tmp/ffshots/16-kernwin.png' });
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
