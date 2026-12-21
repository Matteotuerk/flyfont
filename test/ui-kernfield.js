// Kern-Felder im Info-Feld wie Glyphs: ohne Paar leer, 0 bleibt als Paar, leeres Feld löscht das Paar
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { const f = window.__ff.app.font; f.project.kerning = []; f.glyph('h').rightGroup = ''; f.glyph('n').leftGroup = 'n'; window.__ff.changed('font'); window.__ff.openEdit(['h', 'n'], false); window.__ff.app.tabs[window.__ff.app.tab].active = 1; window.__ff.changed('active'); }); await sleep(250);
  const val = () => p.$eval('#ib_kl', (e) => e.value);
  const set = async (v) => { await p.evaluate((v) => { const i = document.querySelector('#ib_kl'); i.value = v; i.dispatchEvent(new Event('change', { bubbles: true })); }, v); await sleep(200); };
  const pairs = () => p.evaluate(() => JSON.stringify((window.__ff.app.font.project.kerning || []).map((k) => [k.left, k.right, k.value])));
  chk((await val()) === '', 'ohne Paar: Feld leer');
  await set('-25'); chk((await pairs()) === '[["h","@n",-25]]', 'Wert setzt Paar ' + (await pairs()));
  await set('0'); chk((await pairs()) === '[["h","@n",0]]', '0 bleibt als Paar ' + (await pairs())); chk((await val()) === '0', 'Feld zeigt 0');
  await set(''); chk((await pairs()) === '[]', 'leeres Feld löscht das Paar ' + (await pairs())); chk((await val()) === '', 'Feld wieder leer');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
