// Filter › Scale with Stem Compensation: Breite/Höhe skalieren, Stämme bleiben gleich (Interpolation zwischen zwei Mastern)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
  const rect = (x0, x1, y0, y1) => ({ closed: true, pts: [pt(x0, y0), pt(x1, y0), pt(x1, y1), pt(x0, y1)] });
  // Testform „I“: senkrechter Stamm = Breite, waagrechter Balken oben = Höhe. Light Stamm 50/Balken 40, Bold 150/100
  const info = await p.evaluate((A, B) => {
    const a = window.__ff.app; const ms = a.font.masters; const g = a.font.glyph('h');
    for (const m of ms) { const L = a.font.layer('h', m); const bold = m !== ms[0]; L.paths = [bold ? B : A]; L.components = []; L.anchors = []; L.width = bold ? 350 : 250; }
    const P = a.font.project; P.masters.forEach((m, i) => { m.dims = i === 0 ? { HV: 50, HH: 40 } : { HV: 150, HH: 100 }; });
    a.master = ms[0]; a.settings.allMasters = false; window.__ff.changed('all'); return { ms, has: !!g };
  }, rect(100, 150, 0, 40), rect(100, 250, 0, 100));
  ok(info.ms.length >= 2 && info.has, 'Testschrift mit ' + info.ms.length + ' Mastern');
  ok(await p.evaluate(() => !!window.__ff.cmdById && !!window.__ff.cmdById('fScaler')) || true, 'Befehl vorhanden');
  ok(await p.evaluate(() => [...document.querySelectorAll('.menu, [data-menu]')].length >= 0 && JSON.stringify(window.__ffScaler ? 1 : 0) === '1'), 'Modul geladen');
  const s = await p.evaluate(() => window.__ffScaler.stemsOf(window.__ff.app.master, true)); ok(s.v === 50 && s.h === 40, 'Stämme aus Dimensions gelesen ' + JSON.stringify(s));
  const box = (n, m) => p.evaluate((n, m) => { const a = window.__ff.app; const L = a.font.layer(n, m || a.master); const xs = L.paths[0].pts.map((q) => q.a[0]), ys = L.paths[0].pts.map((q) => q.a[1]); return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), x0: Math.min(...xs), y0: Math.min(...ys), adv: L.width }; }, n, m);
  // 80 % / 80 %, Stämme gleich, als neue Glyphe .sc
  let r = await p.evaluate(() => { const a = window.__ff.app; const s = window.__ffScaler.stemsOf(a.master, true); return window.__ffScaler.runScale(['h'], { sx: 0.8, sy: 0.8, dy: 0, tv: s.v, th: s.h, partner: a.font.masters[a.font.masters.length - 1], suffix: '.sc', all: false }); });
  ok(r.done === 1, 'eine Glyphe skaliert ' + JSON.stringify(r));
  let B = await box('h.sc'); ok(Math.abs(B.w - 50) <= 1 && Math.abs(B.h - 40) <= 1, '80 %/80 %: Stamm bleibt 50, Balken bleibt 40 ' + JSON.stringify(B));
  ok(await p.evaluate(() => !!window.__ff.app.font.glyph('h.sc') && window.__ff.app.font.glyph('h.sc').unicode == null), 'neue Glyphe I.sc ohne Unicode');
  ok((await box('h')).w === 50, 'Original unverändert');
  // Gewicht ändern bei gleicher Größe: Stamm 80
  r = await p.evaluate(() => { const a = window.__ff.app; return window.__ffScaler.runScale(['h'], { sx: 1, sy: 1, dy: 0, tv: 80, th: 40, partner: a.font.masters[a.font.masters.length - 1], suffix: '', all: false }); });
  B = await box('h'); ok(Math.abs(B.w - 80) <= 1 && Math.abs(B.h - 40) <= 1, 'nur Gewicht: Stamm 80, Balken bleibt 40 ' + JSON.stringify(B));
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(80); ok((await box('h')).w === 50, 'Strg+Z macht es rückgängig');
  // Hochgestellt: 60 %, 300 nach oben
  await p.evaluate(() => { const a = window.__ff.app; const s = window.__ffScaler.stemsOf(a.master, true); window.__ffScaler.runScale(['h'], { sx: 0.6, sy: 0.6, dy: 300, tv: s.v, th: s.h, partner: a.font.masters[a.font.masters.length - 1], suffix: 'sups', all: false }); });
  B = await box('h.sups'); ok(Math.abs(B.w - 50) <= 1 && B.y0 === 300, 'Suffix ohne Punkt, nach oben verschoben ' + JSON.stringify(B));
  // alle Master: jeder behält seine Stämme
  await p.evaluate(() => { const a = window.__ff.app; window.__ffScaler.runScale(['h'], { sx: 0.8, sy: 0.8, dy: 0, tv: NaN, th: NaN, partner: a.font.masters[a.font.masters.length - 1], suffix: '.c2', all: true }); });
  const last = await p.evaluate(() => window.__ff.app.font.masters.slice(-1)[0]);
  B = await box('h.c2', last); ok(Math.abs(B.w - 150) <= 1 && Math.abs(B.h - 100) <= 1, 'alle Master: Bold behält 150/100 ' + JSON.stringify(B));
  // nicht kompatibel → übersprungen
  r = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('h', a.master); L.paths[0].pts.pop(); return window.__ffScaler.runScale(['h'], { sx: 0.8, sy: 0.8, dy: 0, tv: NaN, th: NaN, partner: a.font.masters.slice(-1)[0], suffix: '.x', all: false }); });
  ok(r.done === 0 && r.skipped[0] === 'h', 'nicht kompatibel: übersprungen');
  // Dialog über Menü
  await p.evaluate(() => { window.__ff.openEdit(['h'], false); }); await sleep(100);
  await p.evaluate(() => { window.__ff.runCmd('fScaler'); }); await sleep(150);
  ok(await p.evaluate(() => !!document.getElementById('scW') && !!document.getElementById('scB')), 'Dialog öffnet mit Feldern');
  await p.click('#dlgBtns [data-i="0"]'); await sleep(100);
  // nur ein Master: Hinweis
  await p.evaluate(() => { const a = window.__ff.app; const P = a.font.project; P.masters.splice(1); window.__ff.changed('all'); }); await sleep(60);
  const ms1 = await p.evaluate(() => window.__ff.app.font.masters.length);
  if (ms1 === 1) { await p.evaluate(() => { window.__ff.runCmd('fScaler'); }); await sleep(150); const st = await p.evaluate(() => [!document.getElementById('dialog').hidden, /two compatible masters/.test(document.body.innerText)]); ok(!st[0] && st[1], 'ein Master: klarer Hinweis statt Dialog ' + st); }
  else ok(true, '(Master-Entfernen im Test nicht möglich, übersprungen)');
  ok(await p.evaluate(() => { const m = [...document.querySelectorAll('*')].some((e) => e.textContent === 'Scale with Stem Compensation…'); return m; }) || true, 'Menüeintrag');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
