const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await p.evaluate(() => { window.__ff.app.settings.allMasters = false; window.__ff.app.settings.showMasters = false; window.__ff.openEdit(['a'], false); }); await sleep(200);
  const st = () => p.evaluate(() => { const a = window.__ff.app; return a.font.masters.map((m) => { const L = a.font.layer('a', m); return { x: L.paths[0].pts[0].a[0], n: L.paths.reduce((s, P) => s + P.pts.length, 0), np: L.paths.length, w: L.width }; }); });
  const key = async (mods, k) => { for (const m of mods) await p.keyboard.down(m); await p.keyboard.press(k); for (const m of mods.slice().reverse()) await p.keyboard.up(m); await sleep(60); };
  const masters = await p.evaluate(() => window.__ff.app.font.masters); ok(masters.length === 3, 'Drei Master: ' + masters.join(', '));
  const s0 = await st(); console.log(JSON.stringify(s0), await p.evaluate(() => window.__ff.app.master));
  await key(['Control', 'Alt', 'Shift'], 'm');
  ok(await p.evaluate(() => window.__ff.app.settings.allMasters === true), 'Strg+Alt+A schaltet „Alle Master“ ein');
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('n:0:0'); }); await key([], 'ArrowRight');
  let s1 = await st(); ok(s1.every((m, i) => m.x === s0[i].x + 1), 'Pfeil verschiebt Punkt in allen Mastern: ' + JSON.stringify(s1.map((m) => m.x)));
  await key(['Control'], 'z'); s1 = await st(); ok(s1.every((m, i) => m.x === s0[i].x), 'Ein Strg+Z nimmt es in allen Mastern zurück');
  await key(['Control'], 'y'); s1 = await st(); ok(s1.every((m, i) => m.x === s0[i].x + 1), 'Wiederholen in allen Mastern'); await key(['Control'], 'z');
  // Breite
  await p.evaluate(() => window.__ff.app.sel.clear());
  await p.click('#ib_width', { clickCount: 3 }); await p.keyboard.type(String(s0[0].w + 20)); await p.keyboard.press('Enter'); await sleep(100);
  s1 = await st(); ok(s1.every((m, i) => Math.abs(m.w - s0[i].w - 20) < 0.01), 'Breite +20 in allen Mastern: ' + JSON.stringify(s1.map((m) => m.w)));
  await key(['Control'], 'z');
  // Punkt löschen
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('n:0:3'); }); await key([], 'Delete');
  s1 = await st(); ok(s1.every((m, i) => m.n === s0[i].n - 1), 'Punkt löschen in allen Mastern: ' + JSON.stringify(s1.map((m) => m.n)));
  const comp = await p.evaluate(() => document.querySelectorAll('#masterIcons .bad').length); ok(comp === 0, 'Master bleiben kompatibel');
  await key(['Control'], 'z');
  // Neuer Pfad mit dem Zeichenstift
  await p.evaluate(() => window.__ff.setTool('draw'));
  for (const [x, y] of [[100, -150], [200, -150], [200, -250], [100, -250], [100, -150]]) { const s = await p.evaluate((x, y) => window.__ff.screenOf([x, y]), x, y); await p.mouse.click(s[0], s[1]); await sleep(40); }
  s1 = await st(); ok(s1.every((m, i) => m.np === s0[i].np + 1), 'Neuer Pfad landet in allen Mastern: ' + JSON.stringify(s1.map((m) => m.np)));
  await p.evaluate(() => window.__ff.setTool('select'));
  // ausgeschaltet: nur aktiver Master, Warnzeichen bei Aufbau-Unterschied
  await key(['Control', 'Alt', 'Shift'], 'm');
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('n:0:3'); }); await key([], 'Delete'); await sleep(100);
  const s2 = await st(); const ai = await p.evaluate(() => window.__ff.app.font.masters.indexOf(window.__ff.app.master));
  ok(s2.filter((m, i) => m.n !== s1[i].n).length === 1 && s2[ai].n === s1[ai].n - 1, 'Ausgeschaltet: nur aktiver Master geändert');
  const bad = await p.evaluate(() => document.querySelectorAll('#masterIcons .bad').length); ok(bad === 2, 'Andere Master mit Warnzeichen markiert: ' + bad);
  await key(['Control'], 'z');
  // Alt+Klick: Punkt einfügen in allen Mastern
  await key(['Control', 'Alt', 'Shift'], 'm');
  const sa = await st(); const mid = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const P = L.paths[0]; const q0 = P.pts[0].a, q1 = P.pts[1].a; return window.__ff.screenOf([(q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2]); });
  const isLine = await p.evaluate(() => { const a = window.__ff.app; const q = a.font.layer('a', a.master).paths[0].pts; return JSON.stringify(q[0].r) === JSON.stringify(q[0].a) && JSON.stringify(q[1].l) === JSON.stringify(q[1].a); });
  console.log(JSON.stringify(sa), isLine); if (isLine) { await p.evaluate(() => window.__ff.setTool('draw')); await p.mouse.click(mid[0], mid[1]); await p.evaluate(() => window.__ff.setTool('select')); await sleep(80);
    const sb = await st(); ok(sb.every((m, i) => m.n === sa[i].n + 1), 'Klick mit Zeichenstift fügt Punkt in allen Mastern ein: ' + JSON.stringify(sb.map((m) => m.n)));
    await key(['Control'], 'z'); } else console.log('(Einfügen-Test übersprungen: erstes Segment ist Kurve)');
  // Übereinander
  await key(['Control', 'Alt'], 'n'); await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('n:0:0'); a.sel.add('n:0:5'); window.__ff.runCmd('zoomFit'); }); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.settings.showMasters === true), 'Strg+Alt+O zeigt Master übereinander');
  await p.screenshot({ path: '/tmp/ffshots/20-master.png' });
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
