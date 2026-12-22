// Handbuch (Color Layers › Attributes): Stroke/Fill/Gradient/Shadow/Inner Shadow für Ebenen mit voller Farbe, fest unten in der Palette
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.app.settings.sidebar = true; window.__ff.openEdit(['a'], false); }); await sleep(300);
  chk(!(await p.$('[data-pal="attributes"]')), 'ohne Farbebene kein Attributes-Abschnitt');
  await p.click('[data-pal="colors"] [data-cl="addFull"]'); await sleep(250);
  chk(await p.evaluate(() => !!document.querySelector('.palCtx [data-pal="attributes"]')), 'Attributes fest unten in der Palette');
  chk(!!(await p.$('[data-pal="attributes"] [data-at="sw"]')) && !!(await p.$('[data-pal="attributes"] [data-at="fc"]')), 'Stroke- und Fill-Zeile');
  const A = () => p.evaluate(() => { const a = window.__ff.app; const S = a.font.layer('a', a.master).assoc[a.subLayer.i]; return JSON.parse(JSON.stringify(S.paths.map((P) => P.attr || {}))); });
  const set = (sel, v) => p.evaluate((sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, sel, v);
  const ink = () => p.evaluate(() => { const c = document.querySelector('#editCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 120 && d[i + 1] < 120 && d[i + 2] < 120) n++; return n; });
  const i0 = await ink();
  await set('[data-pal="attributes"] [data-at="sw"]', '20'); await sleep(200);
  let at = await A(); chk(at.every((x) => x.strokeWidth === 20 && x.strokeColor && x.strokeColor[3] === 255), 'Breite 20 + schwarze Konturfarbe ' + JSON.stringify(at[0]));
  await set('[data-pal="attributes"] [data-at="fc"]', '#2f6fdf'); await sleep(200);
  at = await A(); chk(at[0].fillColor && at[0].fillColor[2] === 223, 'Füllfarbe blau');
  const i1 = await ink(); chk(i1 > 50, 'schwarze Kontur sichtbar ' + i0 + '→' + i1);
  await p.click('[data-pal="attributes"] [data-at="fDel"]'); await sleep(200);
  at = await A(); chk(at[0].fillColor[3] === 0, 'Fill − → durchsichtig'); chk(await p.evaluate(() => !!document.querySelector('[data-pal="attributes"] .atSw.clear')), 'rot durchgestrichenes Farbfeld');
  await p.click('[data-pal="attributes"] [data-at="spos"][data-v="0"]'); await sleep(150); at = await A(); chk(at[0].strokePos === 0, 'Kontur außen');
  for (const lab of ['Shadow', 'Inner Shadow']) { await p.click('[data-pal="attributes"] [data-at="plus"]'); await sleep(150); await p.evaluate((l) => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.trim() === l).click(), lab); await sleep(200); }
  at = await A(); chk(at[0].shadow && at[0].shadowIn && at[0].shadow.blur === '4', 'Shadow + Inner Shadow angelegt');
  const i2 = await ink();
  await set('[data-pal="attributes"] [data-at="shX"]', '40'); await set('[data-pal="attributes"] [data-at="shB"]', '0'); await set('[data-pal="attributes"] [data-at="shCA"]', '100'); await sleep(250);
  at = await A(); chk(at[0].shadow.offsetX === '40' && at[0].shadow.color[3] === 255, 'Schatten X 40, deckend');
  const i3 = await ink(); chk(i3 > i2, 'Schatten gezeichnet ' + i2 + '→' + i3);
  await p.click('[data-pal="attributes"] [data-at="shDel"]'); await sleep(150); at = await A(); chk(!at[0].shadow && at[0].shadowIn, 'Shadow − entfernt');
  await p.click('[data-pal="attributes"] [data-at="sDel"]'); await sleep(150); at = await A(); chk(!at[0].strokeWidth, 'Stroke − entfernt');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
