// Path › Assign Background… und Interpolate with Background
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  const en = await p.evaluate(() => { const c = window.__ff.commands.find((x) => x.id === 'assignBg'); return !c.todo; }); ok(en, 'Assign Background ist kein „soon“ mehr');
  // Assign: n bekommt a als Hintergrund
  const bg0 = await p.evaluate(() => { const a = window.__ff.app; window.__ff.openEdit(['n'], false); const s = JSON.stringify(a.font.layer('n', a.master).background || null); window.__ff.runCmd('assignBg'); return s; }); await sleep(200);
  await p.evaluate(() => { document.getElementById('abName').value = 'a'; }); await p.keyboard.press('Enter'); await sleep(200);
  const r1 = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('n', a.master); return { n: L.background ? L.background.paths.length : 0, src: a.font.flatPaths('a', a.master).length, other: a.font.masters.filter((m) => m !== a.master).map((m) => (a.font.layer('n', m).background || { paths: [] }).paths.length).join(',') }; });
  ok(r1.n === r1.src && r1.n > 0, 'Hintergrund von n = Umriss von a (' + r1.n + ' Pfade), andere Master unverändert (' + r1.other + ')');
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(80);
  ok(await p.evaluate(() => { const a = window.__ff.app; return JSON.stringify(a.font.layer('n', a.master).background || null); }) === bg0, 'Strg+Z stellt den alten Hintergrund wieder her');
  // mehrere Glyphen in der Übersicht, Endung weglassen, alle Master
  await p.evaluate(() => { window.__ff.addGlyphsFrom('a.ss01 n.ss01'); const a = window.__ff.app; a.tab = 0; a.fontSel = new Set(['a.ss01', 'n.ss01']); window.__ff.runCmd('assignBg'); }); await sleep(200);
  await p.evaluate(() => { document.getElementById('abAll').checked = true; }); await p.keyboard.press('Enter'); await sleep(200);
  const r2 = await p.evaluate(() => { const a = window.__ff.app; return a.font.masters.map((m) => [(a.font.layer('a.ss01', m).background || { paths: [] }).paths.length, a.font.flatPaths('a', m).length, (a.font.layer('n.ss01', m).background || { paths: [] }).paths.length]); });
  ok(r2.every(([x, y, z]) => x === y && x > 0 && z > 0), 'Mehrere Glyphen, alle Master: a.ss01 ← a, n.ss01 ← n (' + JSON.stringify(r2) + ')');
  // Interpolate: Hintergrund = verschobene Kopie, 50 %
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); L.background = { paths: JSON.parse(JSON.stringify(L.paths)), components: [], anchors: [] }; for (const P of L.background.paths) for (const q of P.pts) for (const k of ['a', 'l', 'r']) q[k][0] += 100; a.tab = 0; window.__ff.openEdit(['a'], false); });
  await sleep(150);
  const x0 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).paths[0].pts[0].a[0]; });
  await p.evaluate(() => { window.__ff.runCmd('interpolateBg'); }); await sleep(200);
  await p.evaluate(() => { const r = document.getElementById('ibgR'); r.value = 30; r.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(150);
  const live = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).paths[0].pts[0].a[0]; });
  ok(Math.abs(live - (x0 + 30)) < 0.01, 'Regler 30 %: Live-Vorschau verschiebt um 30');
  await p.keyboard.press('Escape'); await sleep(150);
  ok(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).paths[0].pts[0].a[0]; }) === x0, 'Abbrechen stellt den Umriss wieder her');
  await p.evaluate(() => { window.__ff.runCmd('interpolateBg'); }); await sleep(200);
  await p.evaluate(() => { const r = document.getElementById('ibgN'); r.value = 50; r.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(80); await p.keyboard.press('Enter'); await sleep(150);
  ok(Math.abs(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).paths[0].pts[0].a[0]; }) - (x0 + 50)) < 0.01, 'Apply 50 %');
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(80);
  ok(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).paths[0].pts[0].a[0]; }) === x0, 'Strg+Z');
  // nicht kompatibel
  await p.evaluate(() => { const a = window.__ff.app; a.font.layer('a', a.master).background.paths.pop(); a.font.layer('a', a.master).background.paths.push({ closed: true, pts: [] }); window.__ff.runCmd('interpolateBg'); }); await sleep(150);
  const t = await p.evaluate(() => [...document.querySelectorAll('.toast')].pop().textContent); ok(/Not compatible/.test(t), 'Nicht kompatibel: klare Meldung (' + t + ')');
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
