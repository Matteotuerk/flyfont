// Handbuch E22–E37: roter Balken über nicht kompatibler Glyphe, rote Ecke in der Übersicht, Segmentfarben, Linien zum Ursprung, vertauschte Formen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]').catch(() => {});
  await p.evaluate(() => { const a = window.__ff.app, f = a.font; f.project.masters = [{ name: 'Regular', loc: 400 }, { name: 'Bold', loc: 700 }];
    const P = (pts, curve) => ({ closed: true, pts: pts.map((q, i) => ({ a: q, l: q.slice(), r: curve && i === 0 ? [q[0] + 30, q[1] + 30] : q.slice(), smooth: false })) });
    for (const g of f.glyphs) { if (!g.layers.Bold && g.layers.Regular) g.layers.Bold = JSON.parse(JSON.stringify(g.layers.Regular)); }
    const o = f.glyph('o'); o.layers.Regular = { width: 500, paths: [P([[50, 0], [450, 0], [450, 500], [50, 500]], false)], components: [], anchors: [{ name: 'top', x: 250, y: 500 }] };
    o.layers.Bold = { width: 600, paths: [P([[50, 0], [550, 0], [550, 500], [50, 500]], true)], components: [], anchors: [] };
    const n = f.glyph('n'); n.layers.Regular = { width: 500, paths: [P([[50, 0], [150, 0], [150, 500], [50, 500]]), P([[300, 0], [400, 0], [400, 500], [300, 500]])], components: [], anchors: [] };
    n.layers.Bold = { width: 500, paths: [P([[300, 0], [420, 0], [420, 500], [300, 500]]), P([[50, 0], [170, 0], [170, 500], [50, 500]])], components: [], anchors: [] };
    a.master = 'Regular'; a.settings.showMasters = false; a.settings.allMasters = false; f.touch(); window.__ff.openEdit(['o', 'H'], true); });
  await sleep(300);
  const red = (box) => p.evaluate((B) => { B = B.map(Math.round); const c = document.getElementById('editCanvas'); const r = c.getBoundingClientRect(); const dp = devicePixelRatio; const d = c.getContext('2d').getImageData(Math.round((B[0] - r.left) * dp), Math.round((B[1] - r.top) * dp), Math.round(B[2] * dp), Math.round(B[3] * dp)).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i] - d[i + 1] > 70 && d[i] - d[i + 2] > 70) k++; return k; }, box);
  const S = (q) => p.evaluate((q) => window.__ff.screenOf(q), q);
  const top = await S([0, 800]), topR = await S([500, 800]);
  ok(await red([top[0], top[1] - 22, topR[0] - top[0], 14]) > 50, 'roter Balken über der nicht kompatiblen Glyphe o');
  // Master übereinander: Segment Gerade↔Kurve rot, fehlender Anker → rote Linie zum Ursprung
  await p.evaluate(() => { window.__ff.app.settings.showMasters = true; window.__ff.changed('view'); }); await sleep(200);
  const s0 = await S([50, 0]), s1 = await S([450, 0]);
  ok(await red([s0[0] + 20, s0[1] - 3, s1[0] - s0[0] - 40, 6]) > 8, 'Segment Gerade hier / Kurve dort rot');
  const an = await S([250, 500]), org = await S([0, 0]);
  ok(await red([Math.min(an[0], org[0]) + 30, Math.min(an[1], org[1]) + 30, Math.abs(an[0] - org[0]) - 60, Math.abs(an[1] - org[1]) - 60]) > 3, 'fehlender Anker: rote Linie zum Ursprung');
  // n: Formen vertauscht → rote Linien zwischen den Formzentren
  await p.evaluate(() => { window.__ff.openEdit(['n'], false); }); await sleep(200);
  const c0 = await S([100, 250]), c1 = await S([360, 250]);
  ok(await red([c0[0] + 30, c0[1] - 4, c1[0] - c0[0] - 60, 8]) > 20, 'vertauschte Formen: rote Verbindungslinie der Zentren');
  // Übersicht: rote Ecke
  await p.evaluate(() => { window.__ff.app.settings.showMasters = false; const i = window.__ff.app.tabs.findIndex((t) => t.type === 'font'); document.querySelector('#tabs [data-tab="' + i + '"]').click(); }); await sleep(300);
  const corner = await p.evaluate(() => { const c = document.getElementById('fontCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] < 100 && d[i + 2] < 100) k++; return k; });
  ok(corner > 60, 'Übersicht: rote Ecke an nicht kompatiblen Glyphen (' + corner + ' px)');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
