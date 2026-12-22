// Bedien-Abgleich P-C19/D06/H11/H17/L01/L02: Palette in der Übersicht mit Dimensions, Fit Curve, Layers, Ausrichten, Subtract/Intersect
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const sq = (x, y, w, h) => ({ closed: true, pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map((p) => ({ a: p, l: p, r: p })) });
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(200);
  await p.evaluate((A, B) => { const a = window.__ff.app; a.settings.sidebar = true; a.settings.palOpen = {}; const F = a.font; const m = a.master;
    F.layer('H', m).paths = [A, B]; F.layer('H', m).components = []; a.fontSel = new Set(['H']); window.__ff.changed('font'); }, sq(0, 0, 100, 100), sq(300, 50, 100, 300)); await sleep(300);
  const secs = await p.evaluate(() => [...document.querySelectorAll('#sidebar .pal .palH')].map((x) => x.textContent).join('|'));
  ok(/Dimensions/.test(secs) && /Fit Curve/.test(secs) && /Layers/.test(secs) && /Transformations/.test(secs), 'Übersicht-Palette: ' + secs);
  ok(await p.evaluate(() => ['alignLeft', 'alignTop', 'pathSubtract', 'pathIntersect'].every((c) => { const x = document.querySelector('#sidebar [data-cmd="' + c + '"]'); return x && x.offsetParent && !x.disabled; })), 'Ausrichten und Subtract/Intersect sichtbar und aktiv');
  await p.evaluate(() => document.querySelector('#sidebar [data-cmd="alignTop"]').click()); await sleep(150);
  ok(await p.evaluate(() => { const a = window.__ff.app; const P = a.font.layer('H', a.master).paths; return Math.max(...P[0].pts.map((q) => q.a[1])) === 350 && Math.max(...P[1].pts.map((q) => q.a[1])) === 350; }), 'Align Top richtet beide Formen der Glyphe oben aus');
  await p.evaluate((A, B) => { const a = window.__ff.app; a.font.layer('H', a.master).paths = [A, B]; window.__ff.changed('font'); }, sq(0, 0, 200, 200), sq(100, 100, 200, 200)); await sleep(150);
  await p.evaluate(() => document.querySelector('#sidebar [data-cmd="pathSubtract"]').click()); await sleep(200);
  ok(await p.evaluate(() => { const a = window.__ff.app; const P = a.font.layer('H', a.master).paths; return P.length === 1 && P[0].pts.length === 6; }), 'Subtract: vorderste Form schneidet aus (L-Form)');
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('o', a.master); L.paths = [{ closed: true, pts: [{ a: [0, 100], l: [0, 40], r: [0, 160] }, { a: [100, 200], l: [40, 200], r: [160, 200] }, { a: [200, 100], l: [200, 160], r: [200, 40] }, { a: [100, 0], l: [160, 0], r: [40, 0] }] }]; window.__o0 = JSON.stringify(L.paths); a.fontSel = new Set(['o']); window.__ff.changed('sel'); }); await sleep(150);
  await p.evaluate(() => document.querySelector('#sidebar [data-cmd="fitCurve8"]').click()); await sleep(150);
  ok(await p.evaluate(() => { const a = window.__ff.app; return JSON.stringify(a.font.layer('o', a.master).paths) !== window.__o0; }), 'Fit Curve wirkt auf die gewählte Glyphe');
  const nm = await p.evaluate(() => window.__ff.app.font.masters.length);
  if (nm > 1) { await p.evaluate(() => document.querySelector('[data-fpmaster="1"]').click()); await sleep(200); ok(await p.evaluate(() => window.__ff.app.master === window.__ff.app.font.masters[1]), 'Layers: Klick wechselt den Master'); }
  else ok(await p.evaluate(() => document.querySelectorAll('[data-fpmaster]').length === 1), 'Layers zeigt den Master');
  ok(await p.evaluate(() => !!document.querySelector('#sidebar [data-dim]')), 'Dimensions-Felder vorhanden');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
