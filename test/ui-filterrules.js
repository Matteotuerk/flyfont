// Seitenleisten-Filter: Regeln „Is auto-aligned“ und „Custom (expression)“ (Handbuch B172/B176)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const setRule = async (f, v) => { await p.evaluate(() => { window.__ff.runCmd('addFilter'); }); await sleep(250);
    await p.select('.cfRule [data-r="f"]', f); await sleep(120);
    if (v != null) { await p.evaluate((v) => { const i = document.querySelector('.cfRule [data-r="v"]'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, v); await sleep(120); }
    const c = await p.$eval('#cfCount', (x) => x.textContent); await p.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].find((x) => /Cancel/.test(x.textContent)).click()); await sleep(150); return parseInt(c); };
  const exp = await p.evaluate(() => window.__ff.app.font.glyphs.filter((g) => g.name.startsWith('a')).length);
  const n1 = await setRule('custom', 'name BEGINSWITH "a"'); ok(n1 === exp, 'Custom-Ausdruck name BEGINSWITH "a": ' + n1 + ' von erwartet ' + exp);
  const n2 = await setRule('custom', 'category == "Letter" AND case == "upper"'); ok(n2 >= 2, 'Kategorie + Groß: ' + n2);
  const n3 = await setRule('autoAligned'); ok(n3 >= 1, 'Is auto-aligned findet Glyphen nur aus Komponenten: ' + n3);
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
