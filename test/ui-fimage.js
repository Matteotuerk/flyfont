// Bilder wie Handbuch (Manipulating Images): Griffe skalieren, Strg+Alt-Griff schneidet zu, Rotate/Scale-Werkzeug, Pfeiltasten, Info-Feld
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await p.evaluate(() => { window.__ff.app.settings.allMasters = false; window.__ff.app.settings.infoBox = true; window.__ff.openEdit(['A'], false); }); await sleep(200);
  const S = (x, y) => p.evaluate((x, y) => window.__ff.screenOf([x, y]), x, y);
  const IM = () => p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('A', a.master).image || null)); });
  await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 100; c.height = 100; const x = c.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 100, 100); const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = []; L.components = []; L.anchors = []; L.image = { path: 't.png', data: c.toDataURL(), x: 100, y: 100, sx: 2, sy: 2 }; window.__ff.changed('layer'); }); await sleep(300);
  await p.evaluate(() => window.__ff.setTool('select')); { const s = await S(200, 200); await p.mouse.click(s[0], s[1]); await sleep(200); }
  ok(await p.evaluate(() => !!window.__ffImg.knobs()), 'Bild gewählt, Griffe da');
  ok(await p.evaluate(() => { const e = document.getElementById('ibimg_w'); return e && +e.value === 200; }), 'Info-Feld zeigt Bild-Breite 200');
  await p.keyboard.press('ArrowRight'); await sleep(100); let im = await IM(); ok(im.x === 101, 'Pfeiltaste → x 101 (' + im.x + ')');
  await p.keyboard.down('Shift'); await p.keyboard.press('ArrowUp'); await p.keyboard.up('Shift'); await sleep(100); im = await IM(); ok(im.y === 110, 'Umschalt+↑ → y 110 (' + im.y + ')');
  const dragF = async (a, c, mods = []) => { const s = await S(...a), e = await S(...c); for (const m of mods) await p.keyboard.down(m); await p.mouse.move(s[0], s[1]); await p.mouse.down(); for (let i = 1; i <= 8; i++) await p.mouse.move(s[0] + (e[0] - s[0]) * i / 8, s[1] + (e[1] - s[1]) * i / 8); await p.mouse.up(); for (const m of mods) await p.keyboard.up(m); await sleep(200); };
  // Ecke oben rechts (301,310) nach (401,410) → Faktor 1,5
  await dragF([301, 310], [401, 410]); im = await IM(); ok(Math.abs(im.sx - 3) < 0.02 && Math.abs(im.sy - 3) < 0.02 && im.x === 101 && im.y === 110, 'Griff skaliert, Gegenecke bleibt ' + JSON.stringify([im.x, im.y, im.sx, im.sy]));
  // Strg+Alt: rechte Kantenmitte (401, 260) halb nach links → Zuschnitt
  await dragF([401, 260], [251, 260], ['Control', 'Alt']); im = await IM(); ok(/\{\{0, 0\}, \{50, 100\}\}/.test(im.crop || '') && Math.abs(im.sx - 3) < 0.02, 'Strg+Alt-Griff schneidet zu: ' + im.crop);
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(150); im = await IM(); ok(!im.crop, 'Rückgängig: Zuschnitt weg');
  // Rotate-Werkzeug dreht das Bild (um die Mitte)
  await p.evaluate(() => window.__ff.setTool('rotate')); await dragF([500, 260], [251, 500]); im = await IM(); ok(Math.abs((im.angle || 0) - 90) < 1, 'Rotate dreht das Bild 90°: ' + im.angle);
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(150);
  await p.evaluate(() => window.__ff.setTool('scale')); await dragF([401, 410], [551, 560], ['Shift']); im = await IM(); ok(im.sx > 3.5, 'Scale-Werkzeug skaliert das Bild: ' + im.sx);
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(150); await p.evaluate(() => window.__ff.setTool('select'));
  // Info-Feld: Breite tippen
  await p.evaluate(() => { const e = document.getElementById('ibimg_w'); e.value = '150'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  im = await IM(); ok(Math.abs(im.sx - 1.5) < 0.01 && Math.abs(im.sy - 1.5) < 0.01, 'Info-Feld W 150 → Maßstab 1,5 ' + im.sx);
  await p.click('.ib-imgLock'); await sleep(150); im = await IM(); ok(im.locked === true, 'Schloss sperrt das Bild');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(fails ? 'FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
