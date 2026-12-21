// Tabs (Strg+Tab, wiederherstellen, andere schließen) und Zoom (Bereich aufziehen, Strg+Leertaste)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { window.__ff.openEdit(['A'], true); window.__ff.openEdit(['B'], true); window.__ff.openEdit(['E'], true); }); await sleep(300);
  const st = () => p.evaluate(() => ({ tab: window.__ff.app.tab, n: window.__ff.app.tabs.length }));
  const s0 = await st();
  await p.keyboard.down('Control'); await p.keyboard.press('Tab'); await p.keyboard.up('Control'); await sleep(100);
  const s1 = await st(); chk(s1.tab === (s0.tab + 1) % s0.n, 'Strg+Tab nächster Tab ' + JSON.stringify([s0, s1]));
  await p.evaluate(() => window.__ff.runCmd('prevTab')); chk((await st()).tab === s0.tab, 'Previous Tab');
  await p.evaluate(() => window.__ff.runCmd('closeTab')); const s2 = await st(); chk(s2.n === s0.n - 1, 'Tab geschlossen');
  await p.evaluate(() => window.__ff.runCmd('reopenTab')); const s3 = await st(); chk(s3.n === s0.n, 'Tab wiederhergestellt');
  await p.evaluate(() => window.__ff.runCmd('closeOtherTabs')); const s4 = await st(); chk(s4.n === 2, 'andere Tabs geschlossen (Übersicht + aktueller): ' + s4.n);
  // Zoom-Bereich
  const s = () => p.evaluate(() => window.__ff.app.tabs[window.__ff.app.tab].view.s);
  await p.evaluate(() => window.__ff.setTool('zoom')); const z0 = await s();
  const r = await p.$eval('#editCanvas', (c) => { const b = c.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; });
  const cx = r[0] + r[2] / 2, cy = r[1] + r[3] / 2;
  await p.mouse.move(cx - 50, cy - 40); await p.mouse.down(); await p.mouse.move(cx + 50, cy + 40, { steps: 5 }); await p.mouse.up(); await sleep(100);
  const z1 = await s(); chk(z1 > z0 * 4, 'Bereich aufziehen zoomt stark hinein: ' + z0.toFixed(3) + ' → ' + z1.toFixed(3));
  await p.mouse.click(cx, cy); const z2 = await s(); chk(Math.abs(z2 / z1 - 1.6) < 0.01, 'Klick zoomt 1,6×');
  await p.evaluate(() => window.__ff.setTool('select'));
  await p.keyboard.down('Control'); await p.keyboard.down(' '); await p.mouse.click(cx, cy); await p.keyboard.up(' '); await p.keyboard.up('Control'); await sleep(50);
  const z3 = await s(); chk(Math.abs(z3 / z2 - 1.6) < 0.01, 'Strg+Leertaste+Klick zoomt mit dem Auswahlwerkzeug');
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.down(' '); await p.mouse.click(cx, cy); await p.keyboard.up(' '); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(50);
  const z4 = await s(); chk(Math.abs(z3 / z4 - 1.6) < 0.01, 'Strg+Alt+Leertaste+Klick zoomt heraus');
  chk(await p.evaluate(() => window.__ff.app.tool === 'select'), 'Werkzeug bleibt Select');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
