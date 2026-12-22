// Vorschau unten: Größe (Regler, Doppelklick = automatisch), Weiß auf Schwarz, Spiegeln waagrecht/senkrecht
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860, deviceScaleFactor: 1 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await p.evaluate(() => { const a = window.__ff.app; a.settings.previewOpts = {}; a.settings.vfPreview = { mode: 'master' }; a.settings.previewMode = 'line'; window.__ff.openEdit(['h', 'a', 'm'], false); if (!a.settings.preview) window.__ff.runCmd('togglePreview'); }); await sleep(300);
  // Pixel-Auswertung: Anteil dunkler Pixel links/rechts der Schrift-Mitte, Hintergrundfarbe
  const scan = () => p.evaluate(() => { const cv = document.getElementById('previewCanvas'); const c = cv.getContext('2d'); const d = c.getImageData(0, 0, cv.width, cv.height).data; const W = cv.width, H = cv.height;
    const bg = [d[0], d[1], d[2]]; let ink = 0, minX = W, maxX = 0, minY = H, maxY = 0, sx = 0, sy = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (Math.abs(d[i] - bg[0]) > 100) { ink++; sx += x; sy += y; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; } }
    return { bg, ink, minX, maxX, minY, maxY, cx: sx / ink, cy: sy / ink }; });
  const s0 = await scan(); ok(s0.bg[0] === 255 && s0.ink > 100, 'Vorschau: schwarz auf weiß (' + s0.ink + ' Pixel)');
  ok(await p.$('.pvOpts input[type=range]') && (await p.$$('.pvOpts button')).length === 3, 'Bedienleiste: Größenregler + 3 Knöpfe');
  // Größe
  await p.evaluate(() => { const r = document.querySelector('.pvOpts [data-pv="size"]'); r.value = 120; r.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(150);
  const s1 = await scan(); ok(s1.maxY - s1.minY > (s0.maxY - s0.minY) * 1.5, 'Regler 120 px: Schrift größer (' + (s0.maxY - s0.minY) + ' → ' + (s1.maxY - s1.minY) + ')');
  ok(await p.evaluate(() => document.querySelector('.pvSz').textContent === '120 px' && window.__ff.app.settings.previewOpts.px === 120), 'Größe angezeigt und gemerkt');
  await p.evaluate(() => document.querySelector('.pvOpts [data-pv="size"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))); await sleep(150);
  const s2 = await scan(); ok(Math.abs((s2.maxY - s2.minY) - (s0.maxY - s0.minY)) <= 1, 'Doppelklick auf Regler: wieder automatische Größe');
  // Weiß auf Schwarz
  await p.click('.pvOpts button[data-pv="invert"]'); await sleep(150);
  const s3 = await scan(); ok(s3.bg[0] === 0 && Math.abs(s3.ink - s0.ink) < s0.ink * 0.1, 'Weiß auf Schwarz: schwarzer Grund, gleiche Schrift (' + s3.ink + ')');
  ok(await p.evaluate(() => document.querySelector('.pvOpts button[data-pv="invert"]').classList.contains('on')), 'Knopf zeigt „an“');
  await p.click('.pvOpts button[data-pv="invert"]'); await sleep(150);
  // Spiegeln waagrecht: gleiche Ausdehnung, Schwerpunkt-Lage gespiegelt (h a m: Masse links/rechts verschieden)
  const mid = (s) => (s.minX + s.maxX) / 2;
  await p.click('.pvOpts button[data-pv="flipH"]'); await sleep(150);
  const s4 = await scan(); ok(Math.abs((s4.maxX - s4.minX) - (s0.maxX - s0.minX)) <= 2, 'Spiegeln waagrecht: gleiche Ausdehnung (um die Mitte der Vorschau gespiegelt)');
  ok(Math.abs((s4.cx - mid(s4)) + (s0.cx - mid(s0))) < 1.5 && Math.abs(s0.cx - mid(s0)) > 1, 'Spiegeln waagrecht: Schwerpunkt seitenverkehrt (' + (s0.cx - mid(s0)).toFixed(1) + ' → ' + (s4.cx - mid(s4)).toFixed(1) + ')');
  await p.click('.pvOpts button[data-pv="flipH"]'); await p.click('.pvOpts button[data-pv="flipV"]'); await sleep(150);
  const s5 = await scan(); const H = await p.evaluate(() => document.getElementById('previewCanvas').height);
  ok(Math.abs(s5.minY - (H - 1 - s0.maxY)) <= 2 && Math.abs(s5.cx - s0.cx) < 1.5, 'Auf den Kopf: senkrecht um die Mitte gespiegelt');
  await p.click('.pvOpts button[data-pv="flipV"]'); await sleep(100);
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
