// Schriftinfo: Master und Exporte per Ziehen umsortieren, mit Strg/Umschalt mehrere wählen und zusammen löschen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  await F((t) => window.__ff.openText(t, 'u.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans.glyphs', 'utf8')); await sleep(400);
  const ms0 = await F(() => window.__ff.app.font.masters);
  await F(() => { const P = window.__ff.app.font.project; const m = P.masters.map((x) => x.name); P.kerning = [{ left: 'A', right: 'h', value: -10, mv: { [m[0]]: -10, [m[1]]: -20, [m[2]]: -30 } }]; window.__ff.runCmd('fontInfo'); }); await sleep(200);
  await p.click('[data-page="masters"]'); await sleep(150);
  const drag = (sel, from, to) => F((sel, from, to) => { const a = document.querySelector('[' + sel + '="' + from + '"]'), z = document.querySelector('[' + sel + '="' + to + '"]'); const dt = new DataTransfer();
    a.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt })); z.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); z.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); a.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt })); }, sel, from, to);
  ok(await F(() => document.querySelector('[data-sel-m="0"]').draggable), 'Master-Einträge ziehbar');
  await drag('data-sel-m', 2, 0); await sleep(150);
  const ms1 = await F(() => window.__ff.app.font.masters);
  ok(ms1[0] === ms0[2] && ms1[1] === ms0[0] && ms1[2] === ms0[1], 'Letzter Master nach oben gezogen: ' + ms1.join(', '));
  ok(await F(() => window.__ff.app.font.project.kerning[0].value === -30), 'Kerning-Standardwert folgt dem neuen ersten Master');
  ok(await F(() => /^\s*1 of 3/.test(document.querySelector('.fiCount').textContent) || document.querySelector('[data-sel-m="0"]').classList.contains('on')), 'gezogener Master bleibt gewählt');
  /* Exporte: Strg-Klick wählt mehrere, Minus löscht beide */
  await p.click('[data-page="instances"]'); await sleep(150);
  const n0 = await F(() => window.__ff.app.font.project.instances.length);
  const names0 = await F(() => window.__ff.app.font.project.instances.map((x) => x.name));
  await drag('data-sel-i', 0, n0 - 1); await sleep(150);
  ok(await F((nm) => { const L = window.__ff.app.font.project.instances; return L[L.length - 1].name === nm; }, names0[0]), 'Export ans Ende gezogen');
  await p.click('[data-sel-i="0"]'); await sleep(80);
  await p.keyboard.down('Control'); await p.click('[data-sel-i="1"]'); await p.keyboard.up('Control'); await sleep(100);
  ok(await F(() => document.querySelectorAll('[data-sel-i].on').length === 2), 'Strg-Klick: zwei Exporte markiert');
  await p.click('[data-del-i]'); await sleep(120);
  ok(await F((n) => window.__ff.app.font.project.instances.length === n - 2, n0), 'Minus löscht beide');
  await p.click('[data-sel-i="0"]'); await sleep(80); await p.keyboard.down('Shift'); await p.click('[data-sel-i="' + (n0 - 3) + '"]'); await p.keyboard.up('Shift'); await sleep(80);
  ok(await F((n) => document.querySelectorAll('[data-sel-i].on').length === n - 2, n0), 'Umschalt-Klick wählt Bereich');
  /* Rückgängig */
  await F(() => document.querySelector('#fiSheet .shClose').click()); await sleep(200);
  await F(() => window.__ff.runCmd('undo')); await sleep(200);
  { const st = await F(() => ({ m: window.__ff.app.font.masters, k: window.__ff.app.font.project.kerning.map((x) => x.value), hidden: document.getElementById('fiSheet').hidden })); ok(st.m.join() === ms0.join() && st.k[0] === -10, 'Strg+Z stellt Reihenfolge wieder her ' + JSON.stringify(st)); }
  /* Version mit Pfeilen */
  await F(() => { window.__ff.app.font.project.version = '1.009'; window.__ff.runCmd('fontInfo'); }); await sleep(200); await p.click('[data-page="font"]'); await sleep(150);
  await p.click('[data-ver-step="1"]'); await sleep(80);
  ok(await F(() => window.__ff.app.font.project.version === '1.010' && document.querySelector('[data-ver="maj"]').value === '1' && document.querySelector('[data-ver="min"]').value === '010'), 'Version ▲ → 1.010 (zwei Felder Major.Minor)');
  await p.click('[data-ver="min"]'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await sleep(80);
  ok(await F(() => window.__ff.app.font.project.version === '1.008'), '↓ im Feld zählt zurück');
  await p.click('[data-ver="maj"]'); await p.keyboard.press('ArrowUp'); await sleep(60);
  ok(await F(() => window.__ff.app.font.project.version === '2.008'), '↑ im Major-Feld → 2.008');
  await F(() => { window.__ff.app.font.project.date = '2026-07-17 03:14:15 +0000'; }); await p.click('[data-page="font"]'); await sleep(100); await p.click('[data-date-step="1"]'); await sleep(60);
  ok(await F(() => window.__ff.app.font.project.date === '2026-07-18 03:14:15 +0000'), 'Datum ▲ = ein Tag später');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
