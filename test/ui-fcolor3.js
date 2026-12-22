// Runde 3 Farbe: Farbfeld in der Layers-Zeile (FT3-099), iColor-Größe per Doppelklick (FT3-109)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { window.__ff.app.settings.sidebar = true; window.__ff.openEdit(['a'], false); }); await sleep(300);
  await p.click('[data-pal="colors"] [data-cl="add"]'); await sleep(250);
  const sw = await p.$eval('.lyColor .clSw', (e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
  chk(sw[0] >= 12 && sw[1] >= 12, 'Farbfeld in der Layers-Zeile gut sichtbar ' + JSON.stringify(sw));
  await p.click('[data-pal="colors"] [data-cl="addSbix"]'); await sleep(250);
  const row = await p.evaluate(() => { const e = [...document.querySelectorAll('.lyColor')].find((x) => /iColor/.test(x.textContent)); return e && [e.dataset.cmaster, e.dataset.ci, e.textContent]; });
  chk(!!row, 'iColor-Ebene angelegt ' + (row && row[2]));
  const sel = '[data-cmaster="' + row[0] + '"][data-ci="' + row[1] + '"] .lyN';
  const r = await p.$eval(sel, (e) => { const q = e.getBoundingClientRect(); return [q.left + 5, q.top + q.height / 2]; });
  await p.mouse.click(r[0], r[1]); await sleep(120); await p.mouse.click(r[0], r[1]); await sleep(200);
  chk(!!(await p.$('.icSize')), 'Doppelklick öffnet das Größenfeld');
  await p.$eval('.icSize', (e) => { e.value = ''; }); await p.type('.icSize', '512'); await p.keyboard.press('Enter'); await sleep(250);
  const at = await p.evaluate((i) => { const a = window.__ff.app; const X = a.font.layer('a', a.master).assoc[+i]; return [X.name, X.attr.sbixSize]; }, row[1]);
  chk(at[0] === 'iColor 512' && at[1] === 512, 'Größe geändert: ' + JSON.stringify(at));
  // Pattern Image (FT3-119): + › Pattern Image, Muster füllt die Form
  await p.click('[data-pal="colors"] [data-cl="addFull"]'); await sleep(250);
  await p.click('[data-pal="attributes"] [data-at="plus"]'); await sleep(150);
  chk(await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].some((e) => e.textContent.trim() === 'Pattern Image')), 'Attribut-Menü enthält Pattern Image');
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDK+mmyAAAAABJRU5ErkJggg==';
  fs.writeFileSync('/tmp/pat.png', Buffer.from(png, 'base64'));
  const [fc] = await Promise.all([p.waitForFileChooser(), p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.trim() === 'Pattern Image').click())]); await fc.accept(['/tmp/pat.png']); await sleep(400);
  const pi = await p.evaluate(() => { const a = window.__ff.app; const S = a.font.layer('a', a.master).assoc[a.subLayer.i]; const at = S.paths[0].attr || {}; return at.patternImage && [at.patternImage.name, at.patternImage.image.slice(0, 22), at.patternImage.scale]; });
  chk(pi && pi[0] === 'pat.png' && pi[1] === 'data:image/png;base64,' && pi[2] === '1', 'Musterbild gesetzt ' + JSON.stringify(pi));
  chk(!!(await p.$('[data-pal="attributes"] [data-at="piS"]')), 'Abschnitt Pattern Image mit Scale');
  await p.$eval('[data-pal="attributes"] [data-at="piS"]', (e) => { e.value = '4'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  chk(await p.evaluate(() => { const a = window.__ff.app; const S = a.font.layer('a', a.master).assoc[a.subLayer.i]; return S.paths[0].attr.patternImage.scale; }) === '4', 'Scale geändert');
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/patternImage/.test(txt), 'Musterbild wird gespeichert');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
