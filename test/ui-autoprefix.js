// Automatischer Präfix „Languagesystems“ in Schriftinfo › Features (wie Glyphs)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  await p.evaluate(() => { window.__ff.addGlyphsFrom ? window.__ff.addGlyphsFrom('idotaccent i.loclTRK') : null; window.__ff.app.font.project.features = ''; window.__ff.changed('font'); }); await sleep(300); await p.evaluate(() => { window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.evaluate(() => { const b = [...document.querySelectorAll('.shTabs button')].find((x) => x.textContent.trim() === 'Features'); b && b.click(); }); await sleep(250);
  ok(await p.$('[data-fea-sel="__ls"]') != null, 'Prefix-Liste zeigt „Languagesystems auto“');
  await p.click('[data-fea-sel="__ls"]'); await sleep(150);
  const code = await p.evaluate(() => (document.querySelector('.feaGenCode') || {}).textContent || '');
  ok(/languagesystem DFLT dflt;/.test(code) && /languagesystem latn TRK;/.test(code), 'Code: ' + code.replace(/\n/g, ' | '));
  ok(await p.evaluate(() => document.querySelector('.feaWrap').hidden), 'Editor ausgeblendet, solange der Präfix gewählt ist');
  await p.screenshot({ path: '/tmp/ui-autoprefix.png' });
  await p.evaluate(() => { window.__ff.app.font.project.features = 'languagesystem DFLT dflt;\n'; window.__ff.changed('font'); window.__ff.runCmd('fontInfo'); }); await sleep(200);
  await p.evaluate(() => { const b = [...document.querySelectorAll('.shTabs button')].find((x) => x.textContent.trim() === 'Features'); b && b.click(); }); await sleep(200);
  ok(await p.$('[data-fea-sel="__ls"]') == null, 'eigene languagesystem-Zeilen ersetzen den automatischen Präfix');
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.slice(0, 2).join(' | '));
  await b.close(); process.exit(fails ? 1 : 0);
})();
