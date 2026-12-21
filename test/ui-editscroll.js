// Handbuch A214: Scrollbalken in der Edit-Ansicht (Daumen folgt dem Verschieben, Ziehen am Daumen verschiebt)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['a', 'n', 'a', 'n', 'a', 'n', 'a', 'n', 'a', 'n', 'a', 'n', 'a', 'n'], false); }); await sleep(400);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const s1 = await p.evaluate(() => window.__ffScroll());
  chk(s1 && !s1.h.hidden && !s1.v.hidden, 'beide Balken sichtbar ' + JSON.stringify(s1));
  chk(parseFloat(s1.h.size) < 90, 'waagrechter Daumen kleiner als Bahn (lange Zeile)');
  // Ansicht verschieben → Daumen wandert
  await p.evaluate(() => { const a = window.__ff.app; a.tabs[a.tab].view.ox -= 300; window.__ff.changed('view'); }); await sleep(200);
  const s2 = await p.evaluate(() => window.__ffScroll());
  chk(parseFloat(s2.h.pos) > parseFloat(s1.h.pos), 'Daumen wandert nach rechts ' + s1.h.pos + ' → ' + s2.h.pos);
  // Daumen ziehen
  const box = await p.evaluate(() => { const r = document.querySelector('.evScroll.h .evThumb').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  const ox0 = await p.evaluate(() => (window.__ff.app.tabs[window.__ff.app.tab]).view.ox);
  await p.mouse.move(box[0], box[1]); await p.mouse.down(); await p.mouse.move(box[0] - 80, box[1], { steps: 4 }); await p.mouse.up(); await sleep(150);
  const ox1 = await p.evaluate(() => (window.__ff.app.tabs[window.__ff.app.tab]).view.ox);
  chk(ox1 > ox0 + 50, 'Daumen nach links ziehen schiebt Text nach rechts ' + Math.round(ox0) + ' → ' + Math.round(ox1));
  const vb = await p.evaluate(() => { const r = document.querySelector('.evScroll.v').getBoundingClientRect(); return [r.left + r.width / 2, r.top + 5]; });
  const oy0 = await p.evaluate(() => (window.__ff.app.tabs[window.__ff.app.tab]).view.oy);
  await p.mouse.click(vb[0], vb[1]); await sleep(150);
  const oy1 = await p.evaluate(() => (window.__ff.app.tabs[window.__ff.app.tab]).view.oy);
  chk(oy1 > oy0, 'Klick oben in die senkrechte Bahn scrollt nach oben ' + Math.round(oy0) + ' → ' + Math.round(oy1));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
