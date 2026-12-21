// Punkte rasten beim Ziehen an den Metriklinien ein (bis 14 px Abstand, auch gegen das Raster am Bildschirm), weiter weg bleiben sie frei
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const xh = await p.evaluate(() => { const a = window.__ff.app; const pr = a.font.project; const m = (pr.masters || []).find((x) => x.name === a.master) || {}; m.xHeight = 517; pr.xHeight = 517; window.__ff.changed(); return 517; }); // nicht auf dem 10er-Raster
  const s1 = await p.evaluate(() => window.__ff.app.tabs[window.__ff.app.tab].view.s);
  for (const [off, want, grid] of [[5, true, 1], [12, true, 10], [22, false, 1]]) {
    await p.evaluate((xh, grid) => { const a = window.__ff.app; a.font.project.gridSpacing = grid; const L = a.font.layer('A', a.master); L.paths = [{ closed: false, pts: [{ a: [100, xh - 60], l: [100, xh - 60], r: [100, xh - 60] }, { a: [300, 100], l: [300, 100], r: [300, 100] }] }]; a.sel.clear(); window.__ff.changed(); }, xh, grid); await sleep(100);
    const sc = await p.evaluate((xh) => window.__ff.screenOf([100, xh - 60]), xh);
    const dy = 60 * s1 - off; // Bildschirm: bis off Pixel unter die x-Höhe
    await p.mouse.move(sc[0], sc[1]); await p.mouse.down(); await p.mouse.move(sc[0], sc[1] - dy, { steps: 6 }); await p.mouse.up(); await sleep(100);
    const y = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths[0].pts[0].a[1]; });
    chk(want ? y === xh : y !== xh, (want ? 'rastet ein' : 'bleibt frei') + ' bei ' + off + ' px, Raster ' + grid + ': y=' + y + ' (x-Höhe ' + xh + ')');
  }
  { // Umschalt waagrecht nahe der Linie: y bleibt, kein Springen auf die Linie
    await p.evaluate((xh) => { const a = window.__ff.app; a.font.project.gridSpacing = 1; const L = a.font.layer('A', a.master); L.paths = [{ closed: false, pts: [{ a: [100, xh - 4], l: [100, xh - 4], r: [100, xh - 4] }, { a: [300, 100], l: [300, 100], r: [300, 100] }] }]; a.sel.clear(); window.__ff.changed(); }, xh); await sleep(100);
    const sc = await p.evaluate((xh) => window.__ff.screenOf([100, xh - 4]), xh);
    await p.mouse.move(sc[0], sc[1]); await p.mouse.down(); await p.keyboard.down('Shift');
    for (const [x, yy] of [[20, -3], [50, 2], [90, -5], [120, -2]]) { await p.mouse.move(sc[0] + x, sc[1] + yy, { steps: 3 }); }
    await p.mouse.up(); await p.keyboard.up('Shift'); await sleep(100);
    const q = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths[0].pts[0].a; });
    chk(q[1] === xh - 4 && q[0] > 100, 'Umschalt waagrecht bleibt waagrecht trotz Magnet: ' + q.join(','));
    // Umschalt senkrecht rastet weiter ein
    await p.mouse.move(sc[0] + 0, sc[1]); const s2 = await p.evaluate(() => { const a = window.__ff.app; const q = a.font.layer('A', a.master).paths[0].pts[0].a; return window.__ff.screenOf(q); });
    await p.mouse.move(s2[0], s2[1]); await p.mouse.down(); await p.keyboard.down('Shift'); await p.mouse.move(s2[0] + 1, s2[1] - 2, { steps: 3 }); await p.mouse.up(); await p.keyboard.up('Shift'); await sleep(100);
    const q2 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths[0].pts[0].a; });
    chk(q2[1] === xh && q2[0] === q[0], 'Umschalt senkrecht rastet an der Linie ein: ' + q2.join(','));
  }
  { // Kante der Overshoot-Zone (Grundlinie −16) rastet ein; Knopf Snap schaltet aus
    await p.evaluate(() => { const a = window.__ff.app; const m = a.font.project.masters.find((x) => x.name === a.master); m.zones = Object.assign({}, m.zones || {}, { baseline: -50 }); a.font.project.gridSpacing = 1; const L = a.font.layer('A', a.master); L.paths = [{ closed: false, pts: [{ a: [100, 60], l: [100, 60], r: [100, 60] }, { a: [300, 300], l: [300, 300], r: [300, 300] }] }]; a.sel.clear(); window.__ff.changed(); }); await sleep(100);
    const sc = await p.evaluate(() => window.__ff.screenOf([100, 60]));
    const dy = (60 + 50) * s1 - 5;
    await p.mouse.move(sc[0], sc[1]); await p.mouse.down(); await p.mouse.move(sc[0], sc[1] + dy, { steps: 6 }); await p.mouse.up(); await sleep(100);
    const y = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths[0].pts[0].a[1]; });
    chk(y === -50, 'rastet an der Overshoot-Kante ein: y=' + y);
    const on1 = await p.$eval('#btnMagnet', (e) => e.classList.contains('on') && !e.offsetParent === false);
    await p.click('#btnMagnet'); await sleep(150);
    const st = await p.evaluate(() => ({ s: window.__ff.app.settings.metricMagnet, on: document.querySelector('#btnMagnet').classList.contains('on') }));
    chk(on1 && st.s === false && !st.on, 'Knopf Snap sichtbar und schaltet aus: ' + JSON.stringify(st));
    await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths[0].pts[0].a = [100, 60]; L.paths[0].pts[0].l = [100, 60]; L.paths[0].pts[0].r = [100, 60]; a.sel.clear(); window.__ff.changed(); }); await sleep(100);
    await p.mouse.move(sc[0], sc[1]); await p.mouse.down(); await p.mouse.move(sc[0], sc[1] + dy, { steps: 6 }); await p.mouse.up(); await sleep(100);
    const y2 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths[0].pts[0].a[1]; });
    chk(y2 !== -50, 'aus: kein Einrasten, y=' + y2);
    await p.click('#btnMagnet'); await sleep(100);
    chk(await p.evaluate(() => window.__ff.app.settings.metricMagnet !== false), 'wieder an');
  }
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
