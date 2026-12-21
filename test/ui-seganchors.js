// Handbuch D131: Set Anchors (Strg+U) setzt bei Segment-/Pinsel-Bauteilen start und end
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]').catch(() => {});
  await p.evaluate(() => { const f = window.__ff.app.font; const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
    const g = f.addGlyph('_segment.wave'); g.export = false; for (const m of f.masters) g.layers[m] = { width: 500, paths: [{ closed: false, pts: [pt(20, 10), pt(250, 80), pt(480, -10)] }], components: [], anchors: [] };
    const h = f.addGlyph('_brush.dot'); h.export = false; for (const m of f.masters) h.layers[m] = { width: 300, paths: [{ closed: true, pts: [pt(0, -20), pt(300, -20), pt(300, 20), pt(0, 20)] }], components: [], anchors: [] };
    f.touch(); window.__ff.openEdit(['_segment.wave'], true); }); await sleep(150);
  await p.evaluate(() => window.__ff.runCmd('autoAnchors')); await sleep(150);
  const a = await p.evaluate(() => JSON.stringify(window.__ff.app.font.layer('_segment.wave', window.__ff.app.master).anchors.map((x) => [x.name, x.x, x.y])));
  ok(a === '[["start",20,10],["end",480,-10]]', 'Segment: start/end an den Pfad-Enden ' + a);
  await p.evaluate(() => window.__ff.openEdit(['_brush.dot'], true)); await sleep(120); await p.evaluate(() => window.__ff.runCmd('autoAnchors')); await sleep(150);
  const c = await p.evaluate(() => JSON.stringify(window.__ff.app.font.layer('_brush.dot', window.__ff.app.master).anchors.map((x) => [x.name, x.x, x.y])));
  ok(c === '[["start",0,0],["end",300,0]]', 'Pinsel (geschlossen): start/end links/rechts mittig ' + c);
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
