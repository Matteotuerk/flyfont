// Kerning-Fenster (Handbuch D43–D45): Mehrfachauswahl, Löschen im Master / Alt alle Master, Kopieren/Einfügen zwischen Mastern, Gruppen umbenennen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const M = await p.evaluate(() => { const f = window.__ff.app.font; const [m0, m1] = f.masters; f.glyph('a').leftGroup = 'aL'; f.glyph('a.sc').leftGroup = 'aL';
    f.project.kerning = [{ left: 'A', right: '@aL', value: -30, mv: { [m0]: -30, [m1]: 0 } }, { left: 'A', right: 'n', value: -10, mv: { [m0]: -10, [m1]: 0 } }, { left: 'h', right: 'A', value: -5, mv: { [m0]: -5, [m1]: 0 } }];
    window.__ff.app.master = m0; window.__ff.openEdit(['A'], true); window.__ff.runCmd('kerning'); window.__ff.changed('font'); return [m0, m1]; }); await sleep(300);
  const rows = () => p.$$eval('#kernFloat .kfR', (r) => r.map((x) => x.textContent.replace(/[−×]/g, '').trim()));
  ok((await rows()).length === 3, 'drei Paare im Fenster');
  const R = await p.$$('#kernFloat .kfR'); await (await R[0].$('span')).click(); await sleep(80);
  await p.keyboard.down('Control'); await (await (await p.$$('#kernFloat .kfR'))[1].$('span')).click(); await p.keyboard.up('Control'); await sleep(80);
  ok((await p.$$('#kernFloat .kfR.sel')).length === 2, 'Strg-Klick: zwei Paare gewählt');
  await p.keyboard.down('Control'); await p.keyboard.press('c'); await p.keyboard.up('Control'); await sleep(80);
  await p.evaluate((m1) => { window.__ff.app.master = m1; window.__ff.changed('master'); }, M[1]); await sleep(200);
  ok((await p.$$('#kernFloat .kfR:not(.on)')).length === 0, 'anderer Master: noch keine Paare (außer dem Paar am Cursor)');
  await p.focus('#kernFloat .kfList'); await p.keyboard.down('Control'); await p.keyboard.press('v'); await p.keyboard.up('Control'); await sleep(200);
  const v1 = await p.evaluate((m1) => window.__ff.app.font.project.kerning.map((k) => k.mv[m1]), M[1]);
  ok(v1.filter((v) => v).length === 2, 'eingefügt in zweiten Master: ' + v1);
  // Konflikt: Wert ändern, erneut einfügen → Behalten
  await p.evaluate((m1) => { window.__ff.app.font.project.kerning[0].mv[m1] = -99; window.__ff.changed('font'); }, M[1]); await sleep(100);
  await p.focus('#kernFloat .kfList'); await p.keyboard.down('Control'); await p.keyboard.press('v'); await p.keyboard.up('Control'); await sleep(250);
  ok(await p.evaluate(() => /already have a different value/.test(document.getElementById('dlgBody').textContent) && !document.getElementById('dialog').hidden), 'Rückfrage bei vorhandenen Paaren');
  await p.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].find((x) => /Keep/.test(x.textContent)).click()); await sleep(150);
  ok(await p.evaluate((m1) => window.__ff.app.font.project.kerning[0].mv[m1] === -99, M[1]), 'Keep Existing behält -99');
  // Löschen im aktuellen Master
  await p.evaluate(() => window.__ff.app.sel && 0); const r1 = await p.$$('#kernFloat .kfR'); await (await r1[0].$('span')).click(); await sleep(60);
  await p.click('#kernFloat .kfMinus'); await sleep(150);
  const st = await p.evaluate((M) => { const k = window.__ff.app.font.project.kerning; return k.map((x) => [x.left, x.right, x.mv[M[0]], x.mv[M[1]]]); }, M);
  ok(st.length === 3 && st.some((x) => x[2] && !x[3]), 'Minus löscht nur im aktuellen Master: ' + JSON.stringify(st));
  // Alt-Löschen in allen Mastern
  const r2 = await p.$$('#kernFloat .kfR'); await (await r2[0].$('span')).click(); await sleep(60);
  await p.keyboard.down('Alt'); await p.click('#kernFloat .kfMinus'); await p.keyboard.up('Alt'); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.font.project.kerning.length) === 2, 'Alt+Minus löscht das Paar in allen Mastern');
  // Gruppe umbenennen in der ganzen Schrift
  await p.evaluate((m0) => { const f = window.__ff.app.font; f.project.kerning.push({ left: 'h', right: '@aL', value: -7, mv: { [m0]: -7 } }); window.__ff.app.master = m0; window.__ff.changed('master'); }, M[0]); await sleep(200);
  const g = await p.$('#kernFloat [data-gname="aL"]'); const bb = await g.boundingBox(); await p.mouse.click(bb.x + 5, bb.y + 5, { count: 2 }); await sleep(200);
  await p.evaluate(() => { document.getElementById('kgNew').value = 'a_round'; [...document.querySelectorAll('#dlgBtns button')].find((x) => /Rename in Font/.test(x.textContent)).click(); }); await sleep(200);
  const rn = await p.evaluate(() => { const f = window.__ff.app.font; return [f.glyph('a').leftGroup, f.glyph('a.sc').leftGroup, f.project.kerning.filter((k) => k.right === '@a_round').length]; });
  ok(rn[0] === 'a_round' && rn[1] === 'a_round' && rn[2] >= 1, 'Rename in Font: Glyphen und Paare umbenannt ' + rn);
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
