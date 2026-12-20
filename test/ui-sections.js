const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300);
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await sleep(300);
  await p.click('[data-w="new"]'); await sleep(300); await p.keyboard.press('Enter'); await sleep(300);
  await p.screenshot({ path: '/tmp/ffshots/23-abschnitte.png' });
  const cell = await p.evaluate(() => { const c = document.getElementById('fontCanvas').getBoundingClientRect(); return [c.left, c.top]; });
  // Klick auf erste Zelle unter erster Überschrift
  await p.mouse.click(cell[0] + 50, cell[1] + 8 + 34 + 40); await sleep(80);
  ok(await p.evaluate(() => [...window.__ff.app.fontSel][0] === 'A'), 'Erste Zelle unter „Großbuchstaben“ ist A');
  await p.keyboard.type('z'); await sleep(50); ok(await p.evaluate(() => [...window.__ff.app.fontSel][0] === 'z'), 'Tippen springt zu z');
  await p.keyboard.press('ArrowDown'); await sleep(50); console.log(await p.evaluate(() => [...window.__ff.app.fontSel].join())); const n = await p.evaluate(() => [...window.__ff.app.fontSel][0]);
  ok(/^(zero|one|two|three|four|five|six|seven|eight|nine)$/.test(n), 'Pfeil runter springt über die Überschrift zu den Ziffern: ' + n);
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
