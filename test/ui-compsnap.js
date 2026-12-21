// Handbuch D91: gezogener Punkt rastet an Punkten von Komponenten ein (mit Anzeige)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]').catch(() => {});
  await p.evaluate(() => { const a = window.__ff.app, f = a.font; const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
    const L = f.glyph('I').layers.Regular; f.glyph('H').layers.Regular.paths = [{ closed: true, pts: [pt(100, 0), pt(200, 0), pt(200, 700), pt(100, 700)] }]; f.glyph('H').layers.Regular.components = [];
    L.components = [{ ref: 'H', x: 0, y: 0 }]; L.paths = [{ closed: true, pts: [pt(300, 100), pt(400, 100), pt(400, 300), pt(300, 300)] }]; a.settings.allMasters = false; a.settings.metricMagnet = false; f.touch(); window.__ff.openEdit(['I'], true); a.sel = new Set(['n:0:0']); window.__ff.changed('sel'); }); await sleep(250);
  const S = (q) => p.evaluate((q) => window.__ff.screenOf(q), q);
  const a = await S([300, 100]); const z = await S([203, 2]);
  await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(z[0], z[1], { steps: 8 }); await sleep(60);
  const ring = await p.evaluate(() => { const c = document.getElementById('editCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 90 && d[i + 1] > 90 && d[i + 1] < 140 && d[i + 2] > 200) k++; return k; });
  await p.mouse.up(); await sleep(120);
  const q = await p.evaluate(() => window.__ff.app.font.glyph('I').layers.Regular.paths[0].pts[0].a);
  ok(q[0] === 200 && q[1] === 0, 'Punkt rastet an Komponenten-Punkt (200,0) ein: ' + q);
  ok(ring > 10, 'Komponenten-Punkte werden beim Ziehen angezeigt (' + ring + ' px)');
  // weit weg: kein Einrasten
  const a2 = await S([200, 0]); const z2 = await S([250, 50]);
  await p.mouse.move(a2[0], a2[1]); await p.mouse.down(); await p.mouse.move(z2[0], z2[1], { steps: 6 }); await p.mouse.up(); await sleep(100);
  const q2 = await p.evaluate(() => window.__ff.app.font.glyph('I').layers.Regular.paths[0].pts[0].a);
  ok(q2[0] === 250 && q2[1] === 50, 'weiter weg: kein Einrasten ' + q2);
  // Handbuch D97: über i/j nimmt „Create Composite“ den schmalen Akzent .i (bzw. .narrow)
  const refs = await p.evaluate(async () => { const a = window.__ff.app, f = a.font; const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
    for (const n of ['idotless', 'dieresiscomb', 'dieresiscomb.i', 'acutecomb', 'acutecomb.narrow', 'u']) { if (!f.glyph(n)) f.addGlyph(n); const L = f.layer(n, a.master); L.paths = [{ closed: true, pts: [pt(0, 0), pt(50, 0), pt(50, 50), pt(0, 50)] }]; L.components = []; }
    const out = {}; for (const n of ['idieresis', 'iacute', 'udieresis']) { if (!f.glyph(n)) f.addGlyph(n); window.__ff.openEdit([n], false); window.__ff.runCmd('createComposite'); out[n] = f.layer(n, a.master).components.map((c) => c.ref).join('+'); } return out; });
  ok(refs.idieresis === 'idotless+dieresiscomb.i' && refs.iacute === 'idotless+acutecomb.narrow' && refs.udieresis === 'u+dieresiscomb', 'i/j: .i bzw. .narrow, sonst normal ' + JSON.stringify(refs));
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
