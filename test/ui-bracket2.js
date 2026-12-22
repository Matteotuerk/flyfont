// Bracket-Video: Glyphs-2-Schreibweise „]600]“ (Reverse Bracket) beim Import und Umbenennen; Play/Pause im Variable-Vorschau-Regler
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'B.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/BracketTestFont2.glyphs', 'utf8')); await sleep(300);
  const D = await p.evaluate(() => Object.keys(window.__ff.app.font.glyph('D').layers));
  ok(D.includes('Bold [‹600]') && D.includes('Regular [‹600]'), 'Import: „Bold ]600]“ wird Wechsel-Ebene unterhalb 600 ' + D);
  const out = await p.evaluate(() => window.__ff.glyphsText()); ok(/\]600\]|axisRules/.test(out), 'beim Speichern bleibt die Regel erhalten');
  // Umbenennen einer Kopie in „]140]“
  await p.evaluate(() => { const a = window.__ff.app; a.master = a.font.masters[0]; window.__ff.openEdit(['A'], false); }); await sleep(150);
  await p.evaluate(() => window.__ff.runCmd('addLayerCopy')); await sleep(150);
  const key = await p.evaluate(() => Object.keys(window.__ff.app.font.glyph('A').layers).find((k) => k.startsWith('~FF')));
  ok(!!key, 'Kopie angelegt ' + key);
  await p.evaluate((k) => { document.querySelector('[data-lkey="' + k + '"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); }, key); await sleep(150);
  /* Glyphs 4: Kopie-Ebenen werden direkt in der Liste umbenannt (Eingabefeld statt Dialog) */
  await p.evaluate(() => { const i = document.querySelector('.lyNameEd'); if (i) { i.value = ']140]'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); } else { document.getElementById('lyName').value = ']140]'; document.querySelector('#dlgBtns [data-i="1"]').click(); } }); await sleep(200);
  const A = await p.evaluate(() => { const g = window.__ff.app.font.glyph('A'); return Object.keys(g.layers).filter((k) => g.layers[k].meta && g.layers[k].meta.kind === 'bracket'); });
  ok(A.some((k) => /\[‹140\]$/.test(k)), 'Umbenennen in „]140]“ → Wechsel-Ebene unterhalb 140 ' + A);
  // Play/Pause
  await p.evaluate(() => { const a = window.__ff.app; a.settings.preview = false; window.__ff.runCmd('togglePreview'); }); await sleep(300);
  ok(await p.evaluate(() => !!document.querySelector('#previewStrip .vfBar [data-vfplay="0"] svg')), 'Regler hat Play-Knopf');
  const v0 = await p.evaluate(() => +document.querySelector('#previewStrip .vfBar input[type=range]').value);
  await p.click('#previewStrip .vfBar [data-vfplay="0"]'); await sleep(700);
  const v1 = await p.evaluate(() => +document.querySelector('#previewStrip .vfBar input[type=range]').value);
  ok(v1 !== v0 && await p.evaluate(() => window.__ff.app.settings.vfPreview.mode === 'custom'), 'Play bewegt den Regler (' + v0 + ' → ' + Math.round(v1) + ')');
  ok(await p.evaluate(() => document.querySelector('#previewStrip .vfBar select').value === 'custom'), 'Auswahl springt auf Custom');
  await p.click('#previewStrip .vfBar [data-vfplay="0"]'); await sleep(100);
  const v2 = await p.evaluate(() => +document.querySelector('#previewStrip .vfBar input[type=range]').value); await sleep(400);
  const v3 = await p.evaluate(() => +document.querySelector('#previewStrip .vfBar input[type=range]').value);
  ok(v2 === v3, 'Pause hält an');
  ok(await p.evaluate(() => !!document.querySelector('#previewStrip .vfBar [data-vfplay="0"] path')), 'nach Pause wieder Play-Symbol');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
