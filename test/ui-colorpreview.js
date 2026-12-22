// Handbuch F92: Farbschrift auch im Preview Panel und in der Text Preview farbig
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate((t) => window.__ff.openText(t, 'C.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/ColorComponents.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['A', 'A'], false); if (!window.__ff.app.settings.preview) window.__ff.runCmd('togglePreview'); }); await sleep(400);
  const colored = (sel) => p.evaluate((sel) => { const c = document.querySelector(sel); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); if (d[i + 3] > 200 && mx - mn > 80) k++; } return k; }, sel);
  chk(await p.evaluate(() => !!window.__ff.app.settings.preview), 'Preview Panel an');
  const a = await colored('#previewCanvas'); chk(a > 200, 'Preview Panel farbig (' + a + ' farbige px)');
  await p.evaluate(() => { window.__ff.runCmd('textPreview'); const s = window.__ff.app.settings.textPreview; s.text = 'AAA'; s.invert = false; s.vertical = false; s.master = ''; window.__ff.changed('settings'); }); await sleep(300);
  const { inkOf } = require('./_inkB.js'); await sleep(900); const t = (await inkOf(p, '#textPreviewWin .tpBody')).col; /* Textfeld in der eigenen Schrift (COLR) */ chk(t > 200, 'Text Preview farbig (' + t + ' farbige px)');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
