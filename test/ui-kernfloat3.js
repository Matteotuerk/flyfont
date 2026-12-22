// Kerning-Fenster (Handbuch D40/D41): Klick zeigt Paar im Edit-View, Pfeile laufen durch, Show All Glyphs bei Gruppen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { const f = window.__ff.app.font; const m0 = f.masters[0]; f.glyph('a').leftGroup = 'aL'; f.glyph('a.sc').leftGroup = 'aL';
    f.project.kerning = [{ left: 'A', right: '@aL', value: -30, mv: { [m0]: -30 } }, { left: 'A', right: 'n', value: -10, mv: { [m0]: -10 } }, { left: 'h', right: 'A', value: -5, mv: { [m0]: -5 } }];
    window.__ff.app.master = m0; window.__ff.openEdit(['h', 'm', 'n'], true); window.__ff.runCmd('kerning'); window.__ff.changed('font'); }); await sleep(300);
  const tabs0 = await p.evaluate(() => window.__ff.app.tabs.length);
  const txt = () => p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return t.text.join(' ') + '|' + t.active; });
  const rowEl = async (i) => (await p.$$('#kernFloat .kfR'))[i];
  const rowOf = async (re) => { for (const r of await p.$$('#kernFloat .kfR')) if (re.test(await r.evaluate((x) => x.textContent))) return r; };
  await (await (await rowOf(/aL/)).$('span')).click(); await sleep(200);
  console.log('Fokus', await p.evaluate(() => document.activeElement && (document.activeElement.className || document.activeElement.tagName)));
  const t1 = await txt(); ok(/^A a\|0$/.test(t1), 'Klick auf A @aL zeigt Beispiel „A a“ in eigenem Tab: ' + t1);
  ok(await p.evaluate(() => window.__ff.app.tabs.length) === tabs0 + 1, 'ein neuer Tab (Text des Nutzers bleibt)');
  await p.keyboard.press('ArrowDown'); await sleep(200);
    ok(/^h A\|0$/.test(await txt()), 'Pfeil runter: h A: ' + await txt());
  ok(await p.evaluate(() => window.__ff.app.tabs.length) === tabs0 + 1, 'derselbe Tab wird wiederverwendet');
  ok(await p.$eval('#kernFloat .kfR.sel', (r) => /^hA|^A/.test(r.textContent)) !== null, 'Auswahl läuft mit');
  await p.keyboard.press('ArrowUp'); await sleep(200); ok(/^A a\|0$/.test(await txt()), 'Pfeil hoch zurück: ' + await txt());
  // Show All Glyphs über Kontextmenü
  const r0 = await (await rowOf(/aL/)).boundingBox(); await p.mouse.click(r0.x + 10, r0.y + r0.height / 2, { button: 'right' }); await sleep(150);
  ok(await p.evaluate(() => { const it = [...document.querySelectorAll('#ctxMenu [data-fn]')].find((x) => x.textContent.includes('Show All Glyphs')); if (it) it.click(); return !!it; }), 'Kontextmenü „Show All Glyphs“'); await sleep(200);
  const all = await txt(); ok(/A a [\s\S]*A a\.sc/.test(all), 'alle Glyphen der Gruppe: ' + all);
  // Paar im Nutzertab vorhanden → dorthin springen statt neuem Tab
  await p.evaluate(() => { window.__ff.app.tab = 0; }); await p.evaluate(() => { const T = window.__ff.app.tabs; const i = T.findIndex((t) => t.type === 'edit' && !t.kfTab); window.__ff.app.tab = i; T[i].text = ['x', 'h', 'A']; T[i].active = 0; window.__ff.changed('tab'); }); await sleep(150);
  const n2 = await p.evaluate(() => window.__ff.app.tabs.length);
  await (await (await rowOf(/^A/)).$('span')).click(); await sleep(200);
  ok(/^x h A\|1$/.test(await txt()) && await p.evaluate(() => window.__ff.app.tabs.length) === n2, 'Paar im eigenen Text: Cursor springt hin: ' + await txt());
  // Handbuch „Editing Kerning Pairs“: Wert erst nach Doppelklick bearbeitbar
  { const inp = await p.$('#kernFloat .kfR input[data-kv]'); const ro0 = await inp.evaluate((x) => x.readOnly); const bb = await inp.boundingBox(); await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2, { count: 2 }); await sleep(100);
    const ro1 = await p.evaluate(() => { const a = document.activeElement; return a && a.dataset.kv != null ? a.readOnly : 'kein Fokus'; }); await p.keyboard.press('Escape'); await p.evaluate(() => document.activeElement && document.activeElement.blur());
    ok(ro0 === true && ro1 === false, 'Kerning-Wert: nur Anzeige, Doppelklick macht ihn bearbeitbar (' + ro0 + ' → ' + ro1 + ')'); }
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
