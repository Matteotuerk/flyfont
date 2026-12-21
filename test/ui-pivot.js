// Drehen am Auswahlrahmen (außerhalb der Ecke ziehen) und Werkzeug „Rotate around Point“: Drehpunkt setzen, Alt rastet ein
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const setup = () => p.evaluate(() => { const a = window.__ff.app; a.font.project.gridSpacing = 0; const L = a.font.layer('A', a.master); L.paths = [{ closed: true, pts: [[100, 100], [300, 100], [300, 300], [100, 300]].map((q) => ({ a: q, l: q, r: q })) }]; a.sel.clear(); for (let i = 0; i < 4; i++) a.sel.add('n:0:' + i); window.__ff.changed(); });
  const pts = () => p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths[0].pts.map((q) => q.a.map((v) => Math.round(v))); });
  const S = (q) => p.evaluate((q) => window.__ff.screenOf(q), q);
  // 1) Rahmen: außerhalb der rechten oberen Ecke ziehen, Umschalt → 90°
  await setup(); await sleep(100); const c = await S([200, 200]); const tr = await S([300, 300]);
  const st = [tr[0] + 6.5 + 8, tr[1] - 6.5 - 8]; await p.mouse.move(st[0], st[1]); await sleep(50);
  const cur = await p.evaluate(() => document.getElementById('editCanvas').style.cursor); chk(/svg/.test(cur), 'Dreh-Cursor an der Ecke');
  const r = Math.hypot(st[0] - c[0], st[1] - c[1]), a0 = Math.atan2(st[1] - c[1], st[0] - c[0]), a1 = a0 - Math.PI / 2; // am Bildschirm gegen den Uhrzeigersinn = +90° in Schriftkoordinaten
  await p.keyboard.down('Shift'); await p.mouse.down(); for (let k = 1; k <= 8; k++) { const a = a0 + (a1 - a0) * k / 8; await p.mouse.move(c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)); } await p.mouse.up(); await p.keyboard.up('Shift'); await sleep(100);
  let q = await pts(); chk(JSON.stringify(q) === JSON.stringify([[300, 100], [300, 300], [100, 300], [100, 100]]), 'um die Mitte 90° gedreht ' + JSON.stringify(q));
  // 2) Werkzeug: Alt+Klick nahe der Ecke unten links setzt Drehpunkt genau dort, dann 90° drehen
  await setup(); await p.evaluate(() => window.__ff.runCmd('tool_pivot')); await sleep(100);
  const bl = await S([108, 104]); await p.keyboard.down('Alt'); await p.mouse.click(bl[0], bl[1]); await p.keyboard.up('Alt'); await sleep(100);
  const pv = await S([100, 100]); const st2 = await S([300, 100]); const r2 = Math.hypot(st2[0] - pv[0], st2[1] - pv[1]);
  await p.keyboard.down('Shift'); await p.mouse.move(st2[0], st2[1]); await p.mouse.down(); for (let k = 1; k <= 8; k++) { const a = -Math.PI / 2 * k / 8; await p.mouse.move(pv[0] + r2 * Math.cos(a), pv[1] + r2 * Math.sin(a)); } await p.mouse.up(); await p.keyboard.up('Shift'); await sleep(100);
  q = await pts(); chk(JSON.stringify(q) === JSON.stringify([[100, 100], [100, 300], [-100, 300], [-100, 100]]), 'um Ecke unten links gedreht ' + JSON.stringify(q));
  // 3) Auswahlwerkzeug, gleiche Auswahl: Drehen an der Ecke nutzt den gesetzten Drehpunkt (unten links)
  await setup(); await p.evaluate(() => window.__ff.runCmd('tool_select')); await sleep(150);
  { const pv3 = await S([100, 100]); const tr3 = await S([300, 300]); const st3 = [tr3[0] + 6.5 + 8, tr3[1] - 6.5 - 8]; const r3 = Math.hypot(st3[0] - pv3[0], st3[1] - pv3[1]), a0 = Math.atan2(st3[1] - pv3[1], st3[0] - pv3[0]);
    await p.mouse.move(st3[0], st3[1]); await p.keyboard.down('Shift'); await p.mouse.down(); for (let k = 1; k <= 8; k++) { const a = a0 - Math.PI / 2 * k / 8; await p.mouse.move(pv3[0] + r3 * Math.cos(a), pv3[1] + r3 * Math.sin(a)); } await p.mouse.up(); await p.keyboard.up('Shift'); await sleep(100); }
  q = await pts(); chk(JSON.stringify(q) === JSON.stringify([[100, 100], [100, 300], [-100, 300], [-100, 100]]), 'Ecken-Drehen nutzt den gesetzten Drehpunkt ' + JSON.stringify(q));
  // 4) neue Auswahl → Drehpunkt wieder in der Mitte
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('n:0:0'); a.sel.add('n:0:1'); window.__ff.changed(); }); await sleep(50); await setup(); await sleep(100);
  { const c4 = await S([200, 200]); const tr4 = await S([300, 300]); const st4 = [tr4[0] + 6.5 + 8, tr4[1] - 6.5 - 8]; const r4 = Math.hypot(st4[0] - c4[0], st4[1] - c4[1]), a0 = Math.atan2(st4[1] - c4[1], st4[0] - c4[0]);
    await p.mouse.move(st4[0], st4[1]); await p.keyboard.down('Shift'); await p.mouse.down(); for (let k = 1; k <= 8; k++) { const a = a0 - Math.PI / 2 * k / 8; await p.mouse.move(c4[0] + r4 * Math.cos(a), c4[1] + r4 * Math.sin(a)); } await p.mouse.up(); await p.keyboard.up('Shift'); await sleep(100); }
  q = await pts(); chk(JSON.stringify(q) === JSON.stringify([[300, 100], [300, 300], [100, 300], [100, 100]]), 'nach neuer Auswahl wieder um die Mitte ' + JSON.stringify(q));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
