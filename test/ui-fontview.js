const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  const cat = async (id) => { await p.click('[data-cat="' + id + '"]'); await sleep(120); };
  const cnt = (id) => p.evaluate((id) => (document.querySelector('[data-cat="' + id + '"] b') || {}).textContent, id);
  ok(await cnt('exporting') === '9', 'Filter „Exporting Glyphs“ mit einer Zahl wie Glyphs (' + await cnt('exporting') + ')');
  const mr = await cnt('cs:macroman'); ok(/^\d+\/2\d\d$/.test(mr), 'Mac Roman: vorhanden/gesamt (' + mr + ')');
  const w = await cnt('cs:win1252'); ok(/^\d+\/2\d\d$/.test(w), 'Windows 1252 (' + w + ')');
  ok(await p.evaluate(() => !!document.querySelector('[data-cat="incompat"]') && !!document.querySelector('[data-cat="metricsync"]')), 'Incompatible Masters und Metrics out of sync immer sichtbar (wie Glyphs)');
  await cat('cs:win1252'); const missing = await p.evaluate(() => window.__ff.app.font.glyph('B') == null);
  // Doppelklick auf fehlendes B legt es an
  await p.click('#fontSearch'); await p.type('#fontSearch', 'B'); await sleep(150);
  const cv = await p.$('#fontCanvas'); const bb = await cv.boundingBox();
  await p.mouse.click(bb.x + 60, bb.y + 70, { clickCount: 1 }); await sleep(100);
  ok(await p.evaluate(() => document.querySelector('#fontInfo [data-gi-add]') != null), 'Fehlende Glyphe gewählt: Info zeigt „Add Glyph“');
  await p.mouse.click(bb.x + 60, bb.y + 70, { count: 2 }); await sleep(150);
  ok(missing && await p.evaluate(() => window.__ff.app.font.glyph('B') != null), 'Doppelklick auf leere Zelle legt „B“ an');
  await p.evaluate(() => { const s = document.querySelector('#fontSearch'); s.value = ''; s.dispatchEvent(new Event('input')); }); await cat('all');
  // Glyph-Info: A wählen
  await p.evaluate(() => { window.__ff.app.fontSel = new Set(['A']); window.__ff.changed('sel'); }); await p.mouse.click(bb.x + 60, bb.y + 70); await sleep(100);
  const nm = await p.evaluate(() => (document.querySelector('[data-gi="name"]') || {}).value); ok(nm === 'A', 'Glyph-Info unten links zeigt Name (' + nm + ')');
  await p.screenshot({ path: '/tmp/ffshots/fv-info.png' });
  // Farbe
  await p.click('[data-gi-color="rot"]'); await sleep(80); ok(await p.evaluate(() => window.__ff.app.font.glyph('A').extra.color === 'rot'), 'Farbmarkierung setzen');
  const txt = await p.evaluate(() => window.__ff.glyphsText()); ok(/color = 0;/.test(txt), 'Farbe wird als Glyphs-Farbe 0 gespeichert');
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(80); ok(await p.evaluate(() => !(window.__ff.app.font.glyph('A').extra || {}).color), 'Strg+Z nimmt Farbe zurück');
  // Gruppe, Export, RSB, Unicode
  const setF = async (k, v) => { await p.evaluate((k, v) => { const el = document.querySelector('[data-gi="' + k + '"]'); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, k, v); await sleep(80); };
  await setF('rightGroup', 'A'); ok(await p.evaluate(() => window.__ff.app.font.glyph('A').rightGroup === 'A'), 'Right Group eintragen');
  await setF('rsb', '33'); const rsb = await p.evaluate(() => { const f = window.__ff.app.font, m = window.__ff.app.master; return f.layer('A', m).width - f.bounds('A', m).xMax; }); ok(Math.abs(rsb - 33) < 0.01, 'RSB im Info-Feld ändern (' + rsb + ')');
  await setF('unicode', '0042'); ok(await p.evaluate(() => window.__ff.app.font.glyph('A').unicode === 0x41), 'Unicode doppelt wird abgelehnt');
  await p.click('[data-gi-export]'); await sleep(80); ok(await p.evaluate(() => window.__ff.app.font.glyph('A').export === false), 'Export-Häkchen');
  await p.click('[data-gi-export]'); await sleep(80);
  await setF('note', 'Testnotiz'); const t2 = await p.evaluate(() => window.__ff.glyphsText()); ok(/note = Testnotiz;/.test(t2), 'Glyph-Notiz gespeichert');
  // Mehrfachauswahl färben
  await p.evaluate(() => { window.__ff.app.fontSel = new Set(['A', 'a', 'n']); }); await p.mouse.click(bb.x + 60, bb.y + 70, { modifiers: [] }); await p.keyboard.down('Control'); await p.mouse.click(bb.x + 150, bb.y + 70); await p.keyboard.up('Control'); await sleep(80);
  const nsel = await p.evaluate(() => window.__ff.app.fontSel.size); await p.click('[data-gi-color="blau"]'); await sleep(80);
  ok(await p.evaluate(() => [...window.__ff.app.fontSel].every((n) => window.__ff.app.font.glyph(n).extra.color === 'blau')) && nsel === 2, 'Mehrere gewählt: alle blau (' + nsel + ')');
  await p.screenshot({ path: '/tmp/ffshots/fv-color.png' });
  // Mehrfachauswahl wie im Glyphs-Video: LSB/Width/RSB (Multiple Values) und Gruppen für alle (FD1)
  const sel2 = await p.evaluate(() => [...window.__ff.app.fontSel]);
  ok(await p.evaluate(() => ['lsb', 'width', 'rsb', 'leftGroup', 'rightGroup'].every((k) => document.querySelector('[data-gi="' + k + '"]'))), 'Mehrfachauswahl zeigt LSB/Width/RSB und Gruppen');
  ok(await p.evaluate(() => { const el = document.querySelector('[data-gi="width"]'); return el.value === '' && el.placeholder === 'Multiple Values'; }), 'verschiedene Breiten: „Multiple Values“');
  await setF('leftGroup', 'H'); ok(await p.evaluate((s) => s.every((n) => window.__ff.app.font.glyph(n).leftGroup === 'H'), sel2), 'Left Group für alle gewählten');
  ok(await p.evaluate(() => document.querySelector('[data-gi="leftGroup"]').value === 'H'), 'gemeinsame Gruppe wird angezeigt');
  await setF('lsb', '40'); ok(await p.evaluate((s) => s.every((n) => { const f = window.__ff.app.font, m = window.__ff.app.master; const b = f.bounds(n, m); return !b || Math.abs(b.xMin - 40) < 0.01; }), sel2), 'LSB 40 für alle gewählten');
  // Languages: weitere Schriftsysteme erscheinen, sobald die Schrift Zeichen davon hat
  ok(await p.evaluate(() => !document.querySelector('[data-cat="lang:Greek"]')), 'ohne griechische Zeichen kein Greek in der Seitenleiste');
  await p.evaluate(() => { window.__ff.app.settings.catOpen = { 'lang:Greek': true }; window.__ff.addGlyphsFrom('alpha beta Alpha'); window.__ff.changed('font'); }); await sleep(200);
  ok(await p.evaluate(() => { const b = document.querySelector('[data-cat="lang:Greek/basic"]'); return !!document.querySelector('[data-cat="lang:Greek"]') && b && /^3\//.test(b.querySelector('b').textContent) && !document.querySelector('[data-cat="lang:Cyrillic"]'); }), 'Greek › Basic mit Zähler 3/…, Cyrillic bleibt ausgeblendet');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); process.exit(fails ? 1 : 0);
})();
