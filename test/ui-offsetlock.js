// Handbuch E88: Offset Curve mit Schloss-Knopf (H gilt für beide Richtungen)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { delete window.__ff.app.settings.offsetCurve; window.__ff.openEdit(['a'], false); }); await sleep(300);
  await p.evaluate(() => { window.__ff.runCmd('fOffset'); }); await sleep(400); console.log(await p.evaluate(() => (document.querySelector('.toast:last-child') || {}).textContent + ' | ' + ((document.getElementById('dlgBody') || {}).innerHTML || '').slice(0, 300)));
  let st = await p.evaluate(() => ({ on: document.getElementById('ocL').classList.contains('on'), dis: document.getElementById('ocV').disabled, v: document.getElementById('ocV').value, h: document.getElementById('ocH').value }));
  chk(st.on && st.dis && st.v === st.h, 'Schloss zu: Vertical = Horizontal, gesperrt ' + JSON.stringify(st));
  await p.click('#ocL'); await sleep(100);
  await p.evaluate(() => { const v = document.getElementById('ocV'); v.value = '3'; v.dispatchEvent(new Event('input', { bubbles: true })); });
  st = await p.evaluate(() => ({ on: document.getElementById('ocL').classList.contains('on'), dis: document.getElementById('ocV').disabled }));
  chk(!st.on && !st.dis, 'Schloss offen: Vertical frei');
  await p.evaluate(() => { [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'Offset').click(); }); await sleep(250);
  const s = await p.evaluate(() => window.__ff.app.settings.offsetCurve);
  chk(s && s.lock === false && s.v === '3', 'eigener V-Wert gemerkt ' + JSON.stringify(s));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
