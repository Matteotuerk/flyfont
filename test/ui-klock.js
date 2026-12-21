// Kerning-Schlösser im Info-Feld wie Glyphs: links vom linken Wert = Ausnahme für die linke Nachbar-Glyphe, rechts davon = für die eigene Glyphe
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { const f = window.__ff.app.font; f.glyph('h').rightGroup = 'h'; f.glyph('h').leftGroup = 'h'; f.glyph('n').leftGroup = 'n'; f.glyph('n').rightGroup = 'n'; f.project.kerning = [{ left: '@h', right: '@n', value: -30, mv: {} }]; window.__ff.changed('font');
    window.__ff.openEdit(['h', 'n'], false); window.__ff.app.tabs[window.__ff.app.tab].active = 1; window.__ff.changed('active'); window.__ff.runCmd('showGroups'); }); await sleep(300);
  const st = () => p.evaluate(() => ['lo', 'l', 'r'].map((s) => { const b = document.querySelector('[data-klock="' + s + '"]'); return b ? (b.disabled ? 'x' : b.classList.contains('on') ? 'on' : 'off') : '-'; }).join(','));
  chk((await st()) === 'off,off,x', 'drei Schlösser: zwei offen, rechts ohne Nachbar ' + (await st()));
  const pos = await p.evaluate(() => { const r = (s) => document.querySelector('[data-klock="' + s + '"]').getBoundingClientRect(); const i = document.querySelector('#ib_kl').getBoundingClientRect(); return [r('lo').left - i.left, i.right - r('l').right]; });
  chk(pos[0] >= 0 && pos[0] < 6 && pos[1] >= 0 && pos[1] < 8, 'Schlösser links und rechts im linken Kern-Feld ' + pos);
  await p.evaluate(() => document.querySelector('[data-klock="lo"]').click()); await sleep(250);
  chk(await p.evaluate(() => window.__ff.app.font.project.kerning.some((k) => k.left === 'h' && k.right === '@n' && k.value === -30)), 'linkes Schloss: Ausnahme h – @n mit gleichem Wert');
  chk((await st()).startsWith('on,off'), 'linkes Schloss zu, rechtes offen');
  await p.evaluate(() => document.querySelector('[data-klock="l"]').click()); await sleep(250);
  chk(await p.evaluate(() => window.__ff.app.font.project.kerning.some((k) => k.left === '@h' && k.right === 'n' && k.value === -30)), 'rechtes Schloss: Ausnahme @h – n');
  await p.evaluate(() => document.querySelector('[data-klock="lo"]').click()); await sleep(250);
  chk(await p.evaluate(() => !window.__ff.app.font.project.kerning.some((k) => k.left === 'h' && k.right === '@n')), 'nochmal klicken hebt die Ausnahme auf');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
