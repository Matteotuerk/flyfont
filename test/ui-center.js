// Always Center Active Glyph (Kontextmenü wie Glyphs): aktive Glyphe bleibt mittig
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { window.__ff.openEdit(['n', 'n', 'm', 'h', 'n', 'm', 'h', 'a'], false); window.__ff.app.sel.clear(); }); await sleep(200);
  chk(await p.evaluate(() => window.__ff.commands.some((c) => c.id === 'alwaysCenter')), 'Befehl vorhanden');
  await p.evaluate(() => window.__ff.runCmd('alwaysCenter')); await sleep(100);
  const off = async () => p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; const cv = document.querySelector('#editCanvas') || document.querySelector('canvas'); const W = cv.clientWidth; const it = window.__ff.layout ? null : null; const v = t.view; let x = 0; for (let i = 0; i < t.active; i++) { const n = t.text[i]; x += a.font.layer(n, a.master).width; } const w = a.font.layer(t.text[t.active], a.master).width; return Math.abs(v.ox + (x + w / 2) * v.s - W / 2); });
  for (const k of [6, 2]) { await p.evaluate((k) => { const a = window.__ff.app; a.tabs[a.tab].active = k; window.__ff.changed('active'); }, k); await sleep(200); const d = await off(); chk(d < 40, 'Glyphe ' + k + ' mittig (Abstand ' + Math.round(d) + ' px, Kerning ungerechnet)'); }
  await p.evaluate(() => window.__ff.runCmd('alwaysCenter')); await sleep(50);
  chk(await p.evaluate(() => !window.__ff.app.settings.alwaysCenter), 'wieder aus');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
