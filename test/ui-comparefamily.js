// Handbuch E77: Edit › Compare Family – Spalten je Master jeder Schrift, Suche, nur Unterschiede, Anheften
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync(D + 'GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  ok(await p.evaluate(() => { const c = window.__ff.cmdById ? window.__ff.cmdById.get('compareFamily') : null; return !c || !c.todo; }), 'Befehl nicht mehr „soon“');
  const t2 = fs.readFileSync(D + 'GlyphsUnitTestSans.glyphs', 'utf8');
  p.evaluate(async (t) => { const B = await window.__ffCF.loadText(t, 'Other.glyphs'); window.__ffCF.CF.attr = 'glyphs'; window.__ffCF.openCompareFamily([B], ['Other']); }, t2); await sleep(500);
  const info = await p.evaluate(() => ({ cols: document.querySelectorAll('.cfmHead .cfmCol').length, rows: document.querySelectorAll('[data-cfmrow]').length, A: window.__ff.app.font.masters.length }));
  ok(!(await p.evaluate(() => document.querySelector('#cfmWin').hidden)) && info.cols === 2, 'Spalte je Dokument: ' + JSON.stringify(info));
  await p.evaluate(() => { const i = document.querySelector('#cfmQ'); i.value = 'adieresis'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(100);
  const r1 = await p.evaluate(() => [...document.querySelectorAll('[data-cfmrow]')].map((x) => x.dataset.cfmrow)); ok(r1.length >= 1 && r1.every((n) => n.toLowerCase().includes('adieresis')), 'Suche filtert ' + r1.join(','));
  ok(await p.evaluate(() => document.activeElement && document.activeElement.id === 'cfmQ'), 'Suchfeld behält den Fokus');
  await p.evaluate(() => { const i = document.querySelector('#cfmQ'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(100);
  const last = await p.evaluate(() => { const r = [...document.querySelectorAll('[data-cfmrow]')]; return r[r.length - 1].dataset.cfmrow; });
  await p.evaluate((n) => document.querySelector('[data-cfmpin="' + CSS.escape(n) + '"]').click(), last); await sleep(100);
  ok(await p.evaluate(() => document.querySelector('[data-cfmrow]').dataset.cfmrow) === last, 'Anheften: ' + last + ' steht oben');
  await p.evaluate(() => { const c = document.querySelector('#cfmD'); c.checked = true; c.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(100);
  const d = await p.evaluate(() => ({ n: document.querySelectorAll('[data-cfmrow]').length, miss: document.querySelectorAll('.cfmCell.miss').length }));
  ok(d.n > 0 && d.n < info.rows + 50, 'nur Unterschiede: ' + JSON.stringify(d));
  await p.click('[data-cfmclose]'); await sleep(100); ok(await p.evaluate(() => document.querySelector('#cfmWin').hidden), 'schließen');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
