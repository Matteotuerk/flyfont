// Ankerform wie Glyphs (Raute auf Metriklinie, Quadrat in Zone, sonst Kreis), Zeichenfarben in den Einstellungen,
// File › Open Recent + Liste im Startfenster
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860, deviceScaleFactor: 1 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const xh = await p.evaluate(() => { const a = window.__ff.app; const P = a.font.project; const m = P.masters.find((x) => x.name === a.master) || {}; return m.xHeight != null ? +m.xHeight : +P.xHeight; });
  await p.evaluate((xh) => { window.__ff.openEdit(['A'], false); const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = []; L.components = []; L.guides = [];
    L.anchors = [{ name: 'on', x: 100, y: xh }, { name: 'zone', x: 300, y: -6 }, { name: 'free', x: 500, y: 300 }]; a.sel.clear(); a.settings.zoomFit = 1; window.__ff.changed('layer'); }, xh); await sleep(250);
  const col = (x, y) => p.evaluate((x, y) => { const c = document.querySelector('#editView canvas'); const dpr = c.width / c.clientWidth; const r = c.getBoundingClientRect(); const d = c.getContext('2d').getImageData(Math.round((x - r.left) * dpr), Math.round((y - r.top) * dpr), 1, 1).data; return [d[0], d[1], d[2]]; }, x, y);
  const red = (c) => c[0] > 180 && c[1] < 150 && c[2] < 130;
  const S = (x, y) => p.evaluate((x, y) => window.__ff.screenOf([x, y]), x, y);
  const shape = async (x, y) => { const s = await S(x, y); return { corner: red(await col(s[0] + 3.6, s[1] + 3.6)), tip: red(await col(s[0], s[1] + 5)) }; };
  const a1 = await shape(100, xh), a2 = await shape(300, -6), a3 = await shape(500, 300);
  chk(a1.tip && !a1.corner, 'Anker auf x-Höhe = Raute ' + JSON.stringify(a1));
  chk(a2.corner && !a2.tip, 'Anker in Zone = Quadrat ' + JSON.stringify(a2));
  chk(!a3.corner && !a3.tip, 'Anker frei = Kreis ' + JSON.stringify(a3));
  // Zeichenfarben
  await p.evaluate(() => { const a = window.__ff.app; a.settings.drawColors = { bg: '#f0f8ff' }; window.__ff.changed('view'); }); await sleep(200);
  const bg = await col(30, 400); chk(bg[0] === 240 && bg[1] === 248 && bg[2] === 255, 'Canvas-Farbe aus Einstellungen ' + bg);
  await p.evaluate(() => { const a = window.__ff.app; delete a.settings.drawColors; window.__ff.changed('view'); }); await sleep(200);
  chk((await col(30, 400))[2] === 255 && (await col(30, 400))[0] === 255, 'zurückgesetzt weiß');
  // Einstellungen zeigen die Farbfelder
  await p.evaluate(() => window.__ff.runCmd('preferences')); await sleep(200);
  const hasAp = await p.evaluate(() => { const b = [...document.querySelectorAll('#sheet [data-pp]')].find((x) => /appearance/i.test(x.dataset.pp)); if (b) b.click(); return !!b; }); await sleep(200);
  chk(hasAp && await p.evaluate(() => document.querySelectorAll('#sheet [data-dc]').length === 10), '10 Farbfelder unter Appearance (mit Visible layers und Kerning +/−)');
  await p.keyboard.press('Escape'); await sleep(100);
  // Open Recent
  const rec = await p.evaluate(() => window.__ff.app.settings.recent.slice());
  chk(rec[0] === 'R.glyphs', 'R.glyphs in Recent');
  await p.evaluate(() => window.__ff.runCmd('welcome')); await sleep(300);
  chk(await p.evaluate(() => [...document.querySelectorAll('.wcRecent button')].some((b) => b.dataset.n === 'R.glyphs')), 'Startfenster listet zuletzt geöffnete Datei');
  await p.keyboard.press('Escape');
  chk(!errs.length, 'keine Fehler ' + errs.join(' | '));
  console.log(ok ? 'ALLES OK' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
