// Palette › Layers: Filtermenü (nur aktueller Master, Backups ausblenden) + Höhe per Griff (Handbuch B18/B24/B25)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate(() => { const S = window.__ff.app.settings; delete S.lyOnlyCur; delete S.lyHideBackup; delete S.lyH; });
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['A'], true); window.__ff.app.master = window.__ff.app.font.masters[0]; window.__ff.changed('master'); }); await sleep(250);
  await p.click('[data-lyact="add"]'); await sleep(150);
  await p.evaluate(() => { window.__ff.app.master = window.__ff.app.font.masters[0]; window.__ff.changed('master'); }); await sleep(150);
  const cnt = () => p.evaluate(() => ({ m: document.querySelectorAll('.layerRow.lyMaster').length, b: document.querySelectorAll('.layerRow.lySub.backup').length }));
  const c0 = await cnt(); ok(c0.m === 3 && c0.b >= 1, 'Ausgang: 3 Master, Backup da ' + JSON.stringify(c0));
  const pick = async (label) => { await p.click('[data-lyact="filter"]'); await sleep(120); const done = await p.evaluate((l) => { const it = [...document.querySelectorAll('#ctxMenu [data-fn]')].find((x) => x.textContent.includes(l)); if (it) it.click(); return !!it; }, label); await sleep(150); return done; };
  ok(await pick('Only Show Layers from Current Master'), 'Filtermenü hat Eintrag „Only Show …“');
  const c1 = await cnt(); ok(c1.m === 1, 'nur aktueller Master sichtbar: ' + JSON.stringify(c1));
  ok(await p.$('.lyFilt.on') !== null, 'Filter-Knopf zeigt aktiven Filter');
  await p.click('.layerRow.lyMaster .lyN'); await sleep(120); await pick('Hide Backup Layers');
  const c2 = await cnt(); ok(c2.b === 0, 'Backups ausgeblendet: ' + JSON.stringify(c2));
  await pick('Only Show Layers'); await pick('Hide Backup');
  const c3 = await cnt(); ok(c3.m === 3 && c3.b >= 1, 'Filter wieder aus: ' + JSON.stringify(c3));
  // Griff ziehen
  const g = await p.$('[data-lygrip]'); ok(!!g, 'Ziehgriff unter der Ebenenliste');
  const r = await g.boundingBox(); const h0 = await p.evaluate(() => document.querySelector('.lyList').getBoundingClientRect().height);
  await p.mouse.move(r.x + r.width / 2, r.y + 3); await p.mouse.down(); await p.mouse.move(r.x + r.width / 2, r.y - 30, { steps: 4 }); await p.mouse.up(); await sleep(150);
  const h1 = await p.evaluate(() => document.querySelector('.lyList').getBoundingClientRect().height);
  ok(h1 < h0 - 20, 'Liste kleiner gezogen: ' + Math.round(h0) + ' → ' + Math.round(h1));
  await p.evaluate(() => window.__ff.changed('layer')); await sleep(150);
  const h2 = await p.evaluate(() => document.querySelector('.lyList').getBoundingClientRect().height);
  ok(Math.abs(h2 - h1) < 3, 'Höhe bleibt nach Neuzeichnen: ' + Math.round(h2));
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
