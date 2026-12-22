// Super Smooth (G2, Stern-Punkt): Umschalt+Enter / Umschalt-Doppelklick, Punkt folgt den Griffen, Alt-Ziehen rastet an der G2-Stelle, Speichern
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await p.evaluate(() => { window.__ff.app.settings.allMasters = false; window.__ff.openEdit(['h'], false); }); await sleep(150);
  const path = { closed: false, pts: [{ a: [0, 0], l: [0, 0], r: [0, 250], smooth: false }, { a: [150, 300], l: [50, 300], r: [350, 300], smooth: true }, { a: [400, 0], l: [400, 60], r: [400, 0], smooth: false }] };
  await p.evaluate((P) => { const a = window.__ff.app; const L = a.font.layer('h', a.master); L.paths = [P]; L.components = []; a.sel = new Set(['n:0:1']); window.__ff.changed('layer'); }, path); await sleep(100);
  const cur = () => p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('h', a.master))); });
  const spot = () => p.evaluate(() => { const a = window.__ff.app; return window.__ffG2.g2Spot(a.font.layer('h', a.master).paths[0], 1); });
  const s0 = await spot(); ok(s0 && Math.abs(s0[0] - 150) > 5 && s0[1] === 300, 'G2-Stelle liegt auf der Griff-Geraden, nicht am alten Ort (' + s0 + ')');
  await p.keyboard.down('Shift'); await p.keyboard.press('Enter'); await p.keyboard.up('Shift'); await sleep(120);
  let L = await cur(); let q = L.paths[0].pts[1];
  ok(q.g2 === true && Math.abs(q.a[0] - s0[0]) < 0.02 && Math.abs(q.a[1] - 300) < 0.01, 'Umschalt+Enter: Stern-Punkt sitzt an der G2-Stelle ' + q.a);
  ok(q.l[0] === 50 && q.r[0] === 350, 'Griffe bleiben stehen');
  // Griff des Nachbarpunkts ändern → Stern-Punkt folgt
  await p.evaluate(() => { const a = window.__ff.app; a.font.layer('h', a.master).paths[0].pts[2].l = [400, 220]; window.__ff.changed('layer'); }); await sleep(120);
  const s1 = await spot(); L = await cur(); q = L.paths[0].pts[1];
  ok(Math.abs(s1[0] - s0[0]) > 5 && Math.abs(q.a[0] - s1[0]) < 0.02, 'Punkt folgt dynamisch der neuen G2-Stelle (' + q.a[0].toFixed(1) + ')');
  // Zeichnen: Stern statt Kreis (Pixel rund um den Punkt anders als bei normalem grünen Punkt) – nur prüfen, dass kein Fehler auftritt
  // Speichern und Laden
  const t = await p.evaluate(() => window.__ff.glyphsText()); ok(/com\.ductus\.superSmooth = 1;/.test(t), 'gespeichert als Knoten-userData');
  ok(/name = "Hello World";/.test(t), 'vorhandene Knoten-Namen bleiben beim Speichern erhalten');
  // Undo nimmt Stern zurück
  await p.keyboard.down('Shift'); await p.keyboard.press('Enter'); await p.keyboard.up('Shift'); await sleep(120); L = await cur(); ok(!L.paths[0].pts[1].g2, 'Umschalt+Enter nochmal: wieder normaler glatter Punkt');
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(120); L = await cur(); ok(L.paths[0].pts[1].g2 === true, 'Strg+Z: Stern wieder da');
  await p.keyboard.down('Shift'); await p.keyboard.press('Enter'); await p.keyboard.up('Shift'); await sleep(120);
  // Umschalt-Doppelklick
  let a1 = (await cur()).paths[0].pts[1].a; let sc = await p.evaluate((a) => window.__ff.screenOf(a), a1);
  await p.mouse.click(sc[0], sc[1]); await p.evaluate((x, y) => { const cv = document.elementFromPoint(x, y); cv.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, clientX: x, clientY: y, shiftKey: true })); }, sc[0], sc[1]); await sleep(150);
  L = await cur(); ok(L.paths[0].pts[1].g2 === true && L.paths[0].pts[1].smooth, 'Umschalt-Doppelklick: Stern-Punkt ' + JSON.stringify(L.paths[0].pts[1]) + JSON.stringify(a1) + await p.evaluate(() => [...window.__ff.app.sel].join()));
  ok(await p.evaluate(() => window.__ff.commands.some((c) => c.id === 'superSmooth' && c.keys.split(',').includes('Shift+Enter'))), 'Befehl mit Kürzel Umschalt+Enter');
  // Alt-Ziehen eines normalen grünen Punkts rastet an der G2-Stelle
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('h', a.master); delete L.paths[0].pts[1].g2; L.paths[0].pts[1].a = [150, 300]; a.sel = new Set(); /* juju 22.12.: Alt-Ziehen an einem schon gewählten Punkt kopiert; ungewählt bleibt es Gleiten */ window.__ff.changed('layer'); }); await sleep(120);
  const s2 = await spot(); sc = await p.evaluate(() => window.__ff.screenOf([150, 300])); const tg = await p.evaluate((a) => window.__ff.screenOf(a), [s2[0] + 3, 300]);
  await p.mouse.move(sc[0], sc[1]); await p.keyboard.down('Alt'); await p.mouse.down(); await p.mouse.move(tg[0], tg[1] + 1, { steps: 6 }); await sleep(60);
  await p.mouse.up(); await p.keyboard.up('Alt'); await sleep(120);
  L = await cur(); q = L.paths[0].pts[1];
  ok(Math.abs(q.a[0] - s2[0]) < 0.02 && Math.abs(q.a[1] - 300) < 0.02 && !q.g2, 'Alt-Ziehen: rastet genau an der G2-Stelle ein (' + q.a + ' / ' + s2 + ')');
  ok(q.l[0] === 50 && q.r[0] === 350, 'Alt-Ziehen: Griffe bleiben');
  await p.evaluate(() => { window.__ff.app.sel = new Set(); window.__ff.changed('sel'); }); await sleep(60);
  const far = await p.evaluate(() => window.__ff.screenOf([300, 300])); sc = await p.evaluate((a) => window.__ff.screenOf(a), q.a);
  await p.mouse.move(sc[0], sc[1]); await p.keyboard.down('Alt'); await p.mouse.down(); await p.mouse.move(far[0], far[1], { steps: 6 }); await p.mouse.up(); await p.keyboard.up('Alt'); await sleep(120);
  L = await cur(); ok(Math.abs(L.paths[0].pts[1].a[0] - 300) < 1, 'weit weg: kein Einrasten (' + L.paths[0].pts[1].a + ')');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
