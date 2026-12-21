// Handbuch A182: Strg beim Ziehen schaltet das Einrasten an Komponenten-Punkten ab; Knoten nur in der Nähe sichtbar
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]').catch(() => {});
  await p.evaluate(() => { const a = window.__ff.app, f = a.font; const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
    const L = f.glyph('I').layers.Regular; f.glyph('H').layers.Regular.paths = [{ closed: true, pts: [pt(100, 0), pt(200, 0), pt(200, 700), pt(100, 700)] }]; f.glyph('H').layers.Regular.components = [];
    L.components = [{ ref: 'H', x: 0, y: 0 }]; L.paths = [{ closed: true, pts: [pt(300, 100), pt(400, 100), pt(400, 300), pt(300, 300)] }]; a.settings.allMasters = false; a.settings.metricMagnet = false; f.touch(); window.__ff.openEdit(['I'], true); });
  await sleep(300);
  const S = (q) => p.evaluate((q) => window.__ff.screenOf(q), q);
  const blue = () => p.evaluate(() => { const c = document.getElementById('editCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 120 && d[i + 2] > 180 && d[i + 1] < 170 && d[i + 1] > 90) k++; return k; });
  const a = await S([300, 100]); const z = await S([203, 2]);
  await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(z[0], z[1], { steps: 8 }); await sleep(60);
  await p.keyboard.down('Control'); await p.mouse.move(z[0] + 1, z[1], { steps: 1 }); await sleep(60); await p.mouse.up(); await p.keyboard.up('Control'); await sleep(120);
  const q = await p.evaluate(() => window.__ff.app.font.glyph('I').layers.Regular.paths[0].pts[0].a);
  ok(!(q[0] === 200 && q[1] === 0), 'mit Strg kein Einrasten an (200,0): ' + q);
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
