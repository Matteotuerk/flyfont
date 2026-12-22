// Alt-Ziehen an einer markierten Form dupliziert sie, auch wenn man auf einen Punkt oder eine Kurve klickt (wie Glyphs);
// ⓘ oben links öffnet die Schriftinfo
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const S = (x, y) => p.evaluate((x, y) => window.__ff.screenOf([x, y]), x, y);
  const setup = () => p.evaluate(() => { window.__ff.openEdit(['a'], false); window.__ff.setTool('select'); const a = window.__ff.app; a.font.project.gridSpacing = 0; const L = a.font.layer('a', a.master); L.components = []; L.anchors = [];
    L.paths = [{ closed: true, pts: [{ a: [100, 0], l: [100, 0], r: [100, 0] }, { a: [300, 0], l: [300, 0], r: [300, 0] }, { a: [300, 200], l: [300, 200], r: [300, 280] }, { a: [100, 200], l: [180, 280], r: [100, 200] }] }];
    a.sel = new Set([0, 1, 2, 3].map((i) => 'n:0:' + i)); window.__ff.changed('layer'); });
  const n = () => p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).paths.length; });
  const drag = async (x, y) => { const s = await S(x, y); await p.keyboard.down('Alt'); await p.mouse.move(s[0], s[1]); await p.mouse.down(); await p.mouse.move(s[0] + 60, s[1] + 10, { steps: 5 }); await p.mouse.up(); await p.keyboard.up('Alt'); await sleep(150); };
  await setup(); await sleep(150); await drag(300, 200); chk(await n() === 2, 'Alt-Ziehen am Punkt einer markierten Form dupliziert');
  await setup(); await sleep(150); await drag(200, 0); chk(await n() === 2, 'Alt-Ziehen an gerader Kante dupliziert');
  await setup(); await sleep(150); const mid = await p.evaluate(() => { const B = (t, a, b, c, d) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; }; return [B(0.5, 300, 300, 180, 100), B(0.5, 200, 280, 280, 200)]; });
  await drag(mid[0], mid[1]); chk(await n() === 2, 'Alt-Ziehen an Kurve dupliziert');
  // juju 22.12.: auch ein einzelner gewählter Punkt wird mit Alt-Ziehen kopiert
  await setup(); await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['n:0:1']); window.__ff.changed('sel'); }); await sleep(100); await drag(300, 0); chk(await n() === 2, 'einzelner gewählter Punkt mit Alt: Kopie');
  // ⓘ
  await p.click('#viewBtns [data-cmd="fontInfo"]'); await sleep(300);
  chk(await p.evaluate(() => { const s = document.getElementById('fiSheet'); return s && !s.hidden && /Font|Masters/.test(s.textContent); }), 'ⓘ öffnet die Schriftinfo');
  chk(await p.evaluate(() => !!document.querySelector('#viewBtns [data-cmd="toggleInfo"]')), 'eigener Schalter für das Info-Feld');
  chk(!errs.length, 'keine Fehler ' + errs.join(' | '));
  console.log(ok ? 'ALLES OK' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
