// Glyphs 4: Edit › Info for Selection (Strg+Alt+I) öffnet in der Übersicht das Fenster „Selection Info“ (Eigenschaften, Multiple Values, Eingabe für alle)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b0 = 0; const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack)); p.on('console', (m) => process.env.DBG && console.log('LOG', m.text()));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.app.fontSel = new Set(['a']); window.__ff.changed('sel'); }); await sleep(100);
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('i'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(200);
  ok(await p.evaluate(() => { const w = document.querySelector('#selInfoWin'); return w && !w.hidden && /Selection Info/.test(w.textContent) && w.querySelector('[data-gi="name"]').value === 'a'; }), 'Strg+Alt+I in der Übersicht: Fenster „Selection Info“ mit Name a');
  ok(await p.evaluate(() => !!document.querySelector('#selInfoWin [data-gi="sortName"]') && document.querySelector('#selInfoWin details.giMore').open), 'alle Eigenschaften sichtbar (auch Sort Name)');
  await p.evaluate(() => { const i = document.querySelector('#selInfoWin [data-gi="sortName"]'); i.value = 'zz_a'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.font.glyph('a').extra.sortName === 'zz_a'), 'Sort Name wird gesetzt');
  ok(/sortName = zz_a;/.test(await p.evaluate(() => window.__ff.glyphsText())), '.glyphs: sortName gespeichert');
  await p.evaluate(() => { window.__ff.app.fontSel = new Set(['a', 'n', 'h']); window.__ff.changed('sel'); }); await sleep(200);
  const mv = await p.evaluate(() => { const w = document.querySelector('#selInfoWin'); return { head: w.querySelector('.giHead').textContent, ph: w.querySelector('[data-gi="lsb"]').placeholder }; });
  ok(/3 glyphs/.test(mv.head) && mv.ph === 'Multiple Values', 'Mehrfachauswahl: 3 Glyphen, verschiedene Werte = Multiple Values');
  await p.evaluate(() => { const i = document.querySelector('#selInfoWin [data-gi="script"]'); i.value = 'latin'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  ok(await p.evaluate(() => ['a', 'n', 'h'].every((n) => window.__ff.app.font.glyph(n).extra.script === 'latin')), 'Eingabe gilt für alle gewählten Glyphen');
  await p.evaluate(() => { window.__ff.openEdit(['a'], true); }); await sleep(200);
  ok(await p.evaluate(() => document.querySelector('#selInfoWin').hidden), 'Edit-Ansicht: Fenster schließt, dort gilt das Info-Feld');
  // globale Hilfslinie nur für Großbuchstaben (Info for Selection an der gewählten globalen Hilfslinie)
  await p.evaluate(() => { const f = window.__ff.app.font; f.project.masterGuides = { [window.__ff.app.master]: [{ x: 0, y: 300, angle: 0 }] }; window.__ff.openEdit(['a'], true); window.__ff.setTool('select'); window.__ff.changed('font'); }); await sleep(200);
  const gp = await p.evaluate(() => window.__ff.screenOf([150, 300])); await p.mouse.click(gp[0], gp[1]); await sleep(150);
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('i'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(250);
  ok(await p.evaluate(() => /Global Guide/.test(document.querySelector('#dialog').textContent) && !!document.querySelector('#ggF')), 'Edit-Ansicht: Info for Selection an globaler Hilfslinie öffnet den Dialog mit Glyphen-Regel');
  await p.evaluate(() => { document.querySelector('#ggF').value = 'case == "upper"'; [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'OK').click(); }); await sleep(200);
  ok(await p.evaluate(() => Object.values(window.__ff.app.font.project.masterGuides)[0][0].filter === 'case == "upper"'), 'Regel gespeichert');
  ok(/filter = "case == \\"upper\\"";/.test(await p.evaluate(() => window.__ff.glyphsText())) || /filter = /.test(await p.evaluate(() => window.__ff.glyphsText())), '.glyphs: filter an der Hilfslinie');
  const vis = async (n) => { await p.evaluate((n) => { window.__ff.openEdit([n], true); }, n); await sleep(200); return p.evaluate(() => { const c = document.querySelector('#editCanvas'); const R = c.getBoundingClientRect(); const q = window.__ff.screenOf([-150, 300]); const d = c.getContext('2d').getImageData(Math.round((q[0] - R.left) * c.width / R.width), Math.round((q[1] - R.top) * c.height / R.height), 1, 1).data; return Math.max(Math.abs(d[0] - d[1]), Math.abs(d[1] - d[2]), Math.abs(d[0] - d[2])) > 30; }); };
  ok(await vis('A') && !(await vis('a')), 'rote Linie nur in A (Großbuchstabe), nicht in a');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 400));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
