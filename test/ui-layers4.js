// Palette › Layers (Handbuch): Auge, Mehrfachauswahl Strg/Umschalt, Umsortieren per Ziehen, Backup auf Master ziehen, .glyphs visible
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['A'], true); window.__ff.app.master = window.__ff.app.font.masters[0]; window.__ff.changed('master'); }); await sleep(250);
  const subs = () => p.evaluate(() => [...document.querySelectorAll('.layerRow.lySub')].map((r) => r.dataset.lkey));
  const before = (await subs()).length;
  for (let i = 0; i < 3; i++) { await p.click('[data-lyact="add"]'); await sleep(120); await p.evaluate((i) => { const f = window.__ff.app.font; const g = f.glyph('A'); const k = Object.keys(g.layers).pop(); g.layers[k].meta.name = 'B' + i; window.__ff.changed('layer'); }, i); await sleep(80); }
  let S = await subs(); ok(S.length === before + 3, 'drei Sicherungsebenen: ' + S.length);
  const lbl = () => p.evaluate(() => [...document.querySelectorAll('.layerRow.lySub.backup .lyN')].map((x) => x.textContent).join(','));
  console.log('Reihenfolge', await lbl());
  // Auge
  const k0 = S[S.length - 3];
  await p.hover('.layerRow[data-lkey="' + k0 + '"]'); await p.click('.layerRow[data-lkey="' + k0 + '"] .lyEye'); await sleep(120);
  ok(await p.evaluate((k) => !!window.__ff.app.font.glyph('A').layers[k].visible, k0), 'Auge: Ebene sichtbar');
  ok(await p.$('.layerRow[data-lkey="' + k0 + '"] .lyEye.on') !== null, 'Auge leuchtet');
  // Mehrfachauswahl: Klick B0, Strg+Klick B2
  await p.click('.layerRow[data-lkey="' + S[S.length - 3] + '"] .lyN'); await sleep(100);
  await p.keyboard.down('Control'); await p.click('.layerRow[data-lkey="' + S[S.length - 1] + '"] .lyN'); await p.keyboard.up('Control'); await sleep(120);
  ok((await p.$$('.layerRow.msel')).length === 2, 'Strg-Klick: zwei Ebenen gewählt');
  await p.keyboard.down('Shift'); await p.click('.layerRow[data-lkey="' + S[S.length - 3] + '"] .lyN'); await p.keyboard.up('Shift'); await sleep(120);
  ok((await p.$$('.layerRow.msel')).length === 3, 'Umschalt-Klick: Bereich von drei Ebenen');
  // Umsortieren: B2 vor B0 ziehen
  const drag = (from, to) => p.evaluate((a, z) => { const A = document.querySelector('.layerRow[data-lkey="' + a + '"]'), Z = document.querySelector('.layerRow[data-lkey="' + z + '"]'); const dt = new DataTransfer();
    A.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt })); Z.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); Z.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); A.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt })); }, from, to);
  await drag(S[S.length - 1], S[S.length - 3]); await sleep(150);
  const o = await lbl(); ok(/B2,B0,B1/.test(o), 'umsortiert: ' + o);
  // .glyphs speichern und wieder öffnen: Reihenfolge bleibt
  const o2 = await p.evaluate(async () => { const t = window.__ff.glyphsText(); await window.__ff.openText(t, 'U2.glyphs'); return true; }); await sleep(400);
  await p.evaluate(() => { window.__ff.openEdit(['A'], true); window.__ff.app.master = window.__ff.app.font.masters[0]; window.__ff.changed('master'); }); await sleep(250);
  ok(/B2,B0,B1/.test(await lbl()), 'nach Speichern/Öffnen gleiche Reihenfolge: ' + await lbl());
  S = await subs();
  // Löschen der Mehrfachauswahl
  await p.click('.layerRow[data-lkey="' + S[S.length - 3] + '"] .lyN'); await sleep(80); await p.keyboard.down('Control'); await p.click('.layerRow[data-lkey="' + S[S.length - 2] + '"] .lyN'); await p.keyboard.up('Control'); await sleep(80);
  await p.click('[data-lyact="del"]'); await sleep(150);
  ok((await subs()).length === before + 1, 'Minus löscht beide gewählten Ebenen');
  // Backup auf Master ziehen = Use as Master
  const left = (await subs()).find((k) => k.startsWith('~')); const M = await p.evaluate(() => window.__ff.app.font.masters[0]);
  const w0 = await p.evaluate((k) => { const g = window.__ff.app.font.glyph('A'); g.layers[k].width = 777; return g.layers[window.__ff.app.font.masters[0]].width; }, left);
  await drag(left, M); await sleep(150);
  ok(await p.evaluate((m) => window.__ff.app.font.glyph('A').layers[m].width === 777, M), 'Sicherung auf Master gezogen: wird Master');
  // .glyphs: visible bleibt
  await p.evaluate((m) => { window.__ff.app.font.glyph('A').layers[m].visible = true; }, M);
  ok(await p.evaluate(() => /visible = 1;/.test(window.__ff.glyphsText())), '.glyphs schreibt visible = 1');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
