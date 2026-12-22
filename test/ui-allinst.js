// Vorschau: Show All Instances (aktive Glyphe in jeder Instanz) und Doppelklick in der Vorschau macht die Glyphe aktiv
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { window.__ff.openEdit(['h', 'n', 'm'], false); const a = window.__ff.app; a.tabs[a.tab].active = 0; if (!a.settings.preview) window.__ff.runCmd('togglePreview'); window.__ff.changed('active'); }); await sleep(300);
  chk(await p.evaluate(() => !!document.querySelector('#vfPop option[value="all"]')), 'Auswahl „Show All Instances“');
  await p.evaluate(() => { const s = document.querySelector('#vfPop select'); s.value = 'all'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(250);
  const cols = await p.evaluate(() => { const c = document.querySelector('#previewCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height); let runs = 0, inR = false; const y0 = Math.round(c.height * 0.55); for (let x = 0; x < c.width; x++) { let dark = false; for (let y = Math.round(c.height * 0.2); y < Math.round(c.height * 0.8); y += 2) { if (d.data[(y * c.width + x) * 4] < 90) { dark = true; break; } } if (dark && !inR) runs++; inR = dark; } return runs; });
  const ni = await p.evaluate(() => (window.__ff.app.font.project.instances || []).filter((x) => x.exports !== false && x.active !== false).length);
  chk(cols >= ni, 'mehrere Glyphen gezeichnet (' + cols + ' Flächen, ' + ni + ' Instanzen)');
  await p.evaluate(() => { const s = document.querySelector('#vfPop select'); s.value = 'master'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(250);
  // Doppelklick auf die letzte Glyphe (m) in der Vorschau
  const box = await p.evaluate(() => { const r = document.querySelector('#previewCanvas').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  const xs = await p.evaluate(() => { const c = document.querySelector('#previewCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height); const dpr = devicePixelRatio || 1; let last = -1; for (let x = 0; x < c.width; x++) for (let y = 0; y < c.height; y += 2) if (d.data[(y * c.width + x) * 4] < 90) { last = x; break; } return last / dpr; });
  await p.mouse.click(box[0] + xs - 6, box[1] + box[3] / 2, { count: 2 }); await sleep(200);
  chk(await p.evaluate(() => { const a = window.__ff.app; return a.tabs[a.tab].active === 2; }), 'Doppelklick in der Vorschau macht m aktiv');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
