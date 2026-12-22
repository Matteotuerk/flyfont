// HS3-219/220: gesperrte Linie → genau ein „Unlock Guide“; Kontextmenü „Make Global Guide“ / „Make Local Guide“ statt eines Umschalters
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { window.__ff.openEdit(['n'], false); window.__ff.setTool('select'); const a = window.__ff.app; const L = a.font.layer('n', a.master); L.guides = [{ x: 0, y: 650, angle: 0, locked: true }, { x: 0, y: 900, angle: 0 }]; a.sel.clear(); window.__ff.changed('layer'); }); await sleep(250);
  const menu = () => p.$$eval('#ctxMenu .mi', (x) => x.filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()));
  let s = await p.evaluate(() => window.__ff.screenOf([-40, 650])); await p.mouse.click(s[0], s[1], { button: 'right' }); await sleep(200);
  let m = await menu(); chk(m.filter((t) => /^Unlock Guide/.test(t)).length === 1, 'gesperrte Linie: genau ein Unlock Guide ' + JSON.stringify(m.filter((t) => /Unlock/.test(t))));
  await p.keyboard.press('Escape'); await sleep(100);
  await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['g:1']); window.__ff.changed('sel'); }); await sleep(100);
  s = await p.evaluate(() => window.__ff.screenOf([-40, 900])); await p.mouse.click(s[0], s[1], { button: 'right' }); await sleep(200);
  m = await menu(); chk(m.some((t) => /^Make Global Guide/.test(t)) && !m.some((t) => /Global \/ Local/.test(t)), 'gewählte lokale Linie: Make Global Guide ' + JSON.stringify(m.filter((t) => /Guide/.test(t))));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
