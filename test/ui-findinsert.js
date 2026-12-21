// Edit › Find… (Strg+F) in der Edit-Ansicht: Glyphen suchen (mehrere Wörter, Unicode), mehrere wählen, Enter fügt ein
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { window.__ff.openEdit(['n'], false); window.__ff.app.settings.findScope = 'name'; }); await sleep(200);
  const txt = () => p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return t.text.join(' '); });
  await p.keyboard.down('Control'); await p.keyboard.press('KeyF'); await p.keyboard.up('Control'); await sleep(200);
  chk(await p.evaluate(() => !document.getElementById('findIns').hidden && document.activeElement === document.querySelector('#findIns input')), 'Strg+F öffnet Glyphen-Suche in der Edit-Ansicht');
  await p.keyboard.type('a dier'); await sleep(150);
  const names = await p.evaluate(() => [...document.querySelectorAll('#findIns li span')].map((x) => x.textContent));
  chk(names.join() === 'Adieresis,adieresis', 'Mehrwortsuche „a dier“ ' + names);
  await p.keyboard.press('Enter'); await sleep(200);
  chk(/Adieresis/.test(await txt()) && await p.evaluate(() => document.getElementById('findIns').hidden), 'Enter fügt ein: ' + await txt());
  // Mehrfachauswahl
  await p.keyboard.down('Control'); await p.keyboard.press('KeyF'); await p.keyboard.up('Control'); await sleep(200);
  await p.keyboard.type('a'); await sleep(150);
  await p.click('#findIns li[data-k="0"]'); await p.keyboard.down('Shift'); await p.click('#findIns li[data-k="2"]'); await p.keyboard.up('Shift'); await sleep(100);
  const sel = await p.evaluate(() => [...document.querySelectorAll('#findIns li.on span')].map((x) => x.textContent));
  chk(sel.length === 3, 'Umschalt-Klick wählt 3 ' + sel);
  await p.focus('#findIns input'); await p.keyboard.press('Enter'); await sleep(200);
  const t2 = await txt(); chk(sel.every((n) => t2.split(' ').includes(n)), 'alle drei eingefügt: ' + t2);
  // Unicode
  await p.keyboard.down('Control'); await p.keyboard.press('KeyF'); await p.keyboard.up('Control'); await sleep(200);
  await p.click('#findIns [data-fs="uni"]'); await p.focus('#findIns input'); await p.keyboard.type('00E4'); await sleep(150);
  chk(await p.evaluate(() => [...document.querySelectorAll('#findIns li span')].map((x) => x.textContent).join()) === 'adieresis', 'Unicode-Suche 00E4');
  await p.keyboard.press('Escape'); await sleep(100);
  chk(await p.evaluate(() => document.getElementById('findIns').hidden), 'Esc schließt');
  chk(!errs.length, 'keine Fehler ' + errs.join(' | '));
  console.log(ok ? 'ALLES OK' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
