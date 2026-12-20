const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 800 }, userDataDir: '/tmp/ffprof' + Date.now() });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300);
  await p.click('[data-w="new"]'); await sleep(150); await p.keyboard.press('Enter'); await sleep(150);
  await p.evaluate(() => { window.__ff.addGlyphsFrom('ä ö ü'); window.__ff.openEdit(['adieresis'], false); });
  await sleep(5000);
  p.removeAllListeners('dialog'); p.on('dialog', (d) => d.accept());
  await p.reload(); await sleep(600);
  ok(await p.evaluate(() => !!document.querySelector('[data-w="restore"]')), 'Startfenster bietet „Weiterarbeiten“');
  await p.click('[data-w="restore"]'); await sleep(400);
  ok(await p.evaluate(() => !!window.__ff.app.font.glyph('odieresis') && window.__ff.app.tabs.length === 2), 'Wiederhergestellt inkl. Reiter');
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
