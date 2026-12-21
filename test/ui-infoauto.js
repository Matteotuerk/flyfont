// Info-Feld: „auto“ bei automatisch ausgerichteten Glyphen, Update-Knopf bei veralteten Schlüsseln, Strg+Umschalt+Pfeil ±100;
// Subtract ohne Auswahl nimmt den vordersten Pfad
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { const a = window.__ff.app; a.settings.infoBox = true; window.__ff.openEdit(['Adieresis'], false); }); await sleep(300);
  const v = await p.evaluate(() => [document.querySelector('#ib_lsb').value, document.querySelector('#ib_width').value]);
  chk(v[0] === 'auto' && v[1] === 'auto', 'auto-Glyphe zeigt „auto“ ' + v);
  chk(await p.evaluate(() => /\d/.test(document.querySelector('#ib_lsb').parentElement.querySelector('.ib-res').textContent)), 'Wert darunter in Klammerfeld');
  // veralteter Schlüssel
  await p.evaluate(() => { const a = window.__ff.app; window.__ff.openEdit(['a'], false); const g = a.font.glyph('a'); g.keys = { lsb: '=h+13' }; window.__ff.changed('layer'); }); await sleep(300);
  chk(await p.evaluate(() => !!document.querySelector('#infoBox .ib-upd') && document.querySelector('#ib_lsb').classList.contains('stale')), 'veralteter Schlüssel rot mit Update-Knopf');
  await p.click('#infoBox .ib-upd'); await sleep(300);
  chk(await p.evaluate(() => !document.querySelector('#infoBox .ib-upd')), 'Update-Knopf aktualisiert');
  // Strg+Umschalt+Pfeil
  await p.evaluate(() => { const a = window.__ff.app; a.font.glyph('a').keys = {}; window.__ff.changed('layer'); }); await sleep(250);
  const w0 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).width; });
  await p.click('#ib_width'); await p.keyboard.down('Control'); await p.keyboard.down('Shift'); await p.keyboard.press('ArrowUp'); await p.keyboard.up('Shift'); await p.keyboard.up('Control'); await sleep(250);
  const w1 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).width; });
  chk(w1 === w0 + 100, 'Strg+Umschalt+↑ = +100 (' + w0 + '→' + w1 + ')');
  // Subtract ohne Auswahl
  await p.evaluate(() => { const a = window.__ff.app; document.activeElement.blur(); const L = a.font.layer('a', a.master); L.components = []; const sq = (x0, y0, x1, y1) => ({ closed: true, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((q) => ({ a: q, l: q, r: q })) }); L.paths = [sq(0, 0, 300, 300), sq(100, 100, 200, 200)]; a.sel.clear(); window.__ff.changed('layer'); }); await sleep(150);
  await p.evaluate(() => window.__ff.runCmd('subtract')); await sleep(200);
  const np = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); return L.paths.length + ':' + L.paths.map((P) => P.pts.length).join(','); });
  chk(np === '2:4,4', 'Subtract ohne Auswahl stanzt vordersten Pfad aus ' + np);
  chk(!errs.length, 'keine Fehler ' + errs.join(' | '));
  console.log(ok ? 'ALLES OK' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
