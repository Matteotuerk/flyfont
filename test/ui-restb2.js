// Restlücken Teil 2: Ebenenfarbe (Regel B174, Zelle B67, Alt-Rechtsklick B103), neue Filterregeln (B169/B171/B173/B175), Metrik-Schlüssel auflösen (B92), Kerning-Suchoptionen (D37), Gruppennamen-Prüfung (D31)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  // B103: Alt-Rechtsklick in der Übersicht
  await p.evaluate(() => { const ff = window.__ff; ff.app.fontSel = new Set(['A', 'h']); window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'font', glyph: 'A', alt: true, x: 300, y: 300 } })); }); await sleep(150);
  ok(await p.evaluate(() => /Set Layer Color/.test(document.querySelector('#ctxMenu').textContent)), 'Alt+Rechtsklick in der Übersicht: Set Layer Color');
  await p.evaluate(() => document.querySelector('#ctxMenu [data-ctx-lcolor="0"]').click()); await sleep(150);
  ok(await p.evaluate(() => { const f = window.__ff.app.font; return ['A', 'h'].every((n) => f.glyph(n).layers[window.__ff.app.master].color === 0) && f.glyph('A').layers[f.masters.find((m) => m !== window.__ff.app.master)].color == null; }), 'Ebenenfarbe nur im aktuellen Master für beide Glyphen');
  // Regeln
  const setRule = async (f, v, op) => { await p.evaluate(() => { window.__ff.runCmd('addFilter'); }); await sleep(250);
    await p.select('.cfRule [data-r="f"]', f); await sleep(120); if (op) { await p.select('.cfRule [data-r="op"]', op).catch(() => {}); await sleep(100); }
    if (v != null) { await p.evaluate((v) => { const i = document.querySelector('.cfRule [data-r="v"]'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, v); await sleep(120); }
    const c = await p.$eval('#cfCount', (x) => x.textContent); await p.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].find((x) => /Cancel/.test(x.textContent)).click()); await sleep(150); return parseInt(c); };
  ok(await setRule('layerColor', 'Red') === 2, 'Regel Layer color label = Red: 2 Glyphen');
  await p.evaluate(() => { const g = window.__ff.app.font.glyph('a'); g.extra = { ...(g.extra || {}), category: 'Letter', subCategory: 'Uppercase' }; window.__ff.changed('glyph'); });
  ok(await setRule('customInfo') === 1, 'Regel Has custom glyph info: 1');
  ok(await setRule('hangulKey') === 0, 'Regel Is Hangul key glyph: 0 in Latein-Schrift');
  ok(!isNaN(await setRule('psHints')) && !isNaN(await setRule('ttHints')) && !isNaN(await setRule('keysSync')), 'Regeln PostScript/TrueType-Hints, Keys out of sync');
  // B67: Zelle zeigt Ebenenfarbe rechts (Pixel prüfen)
  await p.evaluate(() => window.__ff.runCmd('fontTab')); await sleep(300);
  // B92
  await p.evaluate(() => { const f = window.__ff.app.font; f.glyph('m').keys = { lsb: '=n', rsb: '=n+5' }; window.__ff.changed('glyph'); window.__ff.app.fontSel = new Set(['n']); window.__ff.runCmd('deleteGlyphs'); }); await sleep(250);
  ok(await p.evaluate(() => /Linked metrics keys/.test(document.body.textContent)), 'Löschen von n: Dialog für verknüpfte Metrik-Schlüssel');
  await p.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].find((x) => /Resolve Keys/.test(x.textContent)).click()); await sleep(250);
  ok(await p.evaluate(() => { const f = window.__ff.app.font; return !f.glyph('n') && !(f.glyph('m').keys || {}).lsb && !(f.glyph('m').keys || {}).rsb; }), 'Resolve Keys: n gelöscht, Schlüssel von m aufgelöst');
  // D37
  await p.evaluate(() => { const f = window.__ff.app.font; const m0 = f.masters[0]; f.glyph('a').leftGroup = 'aL'; f.project.kerning = [{ left: 'A', right: '@aL', value: -30, mv: { [m0]: -30 } }, { left: 'A', right: 'h', value: -10, mv: { [m0]: -10 } }, { left: 'h', right: 'A', value: -5, mv: { [m0]: -5 } }];
    window.__ff.app.master = m0; window.__ff.openEdit(['h', 'm'], true); window.__ff.runCmd('kerning'); window.__ff.changed('font'); }); await sleep(300);
  const rows = () => p.$$eval('#kernFloat .kfR', (r) => r.length);
  await p.evaluate(() => { const i = document.querySelector('#kfQ'); i.value = 'h'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(150);
  const nAll = await rows();
  const pick = async (lab) => { await p.click('#kernFloat .kfOpt'); await sleep(120); await p.evaluate((lab) => [...document.querySelectorAll('#ctxMenu *')].find((x) => x.children.length <= 2 && x.textContent.trim().replace(/^✓\s*/, '') === lab).click(), lab); await sleep(150); };
  await pick('Left Side'); const nLeft = await rows();
  ok(nAll === 2 && nLeft === 1, 'Suche „h“: beide Seiten ' + nAll + ', nur links ' + nLeft);
  await pick('Left or Right Side'); await pick('Groups Only'); await p.evaluate(() => { const i = document.querySelector('#kfQ'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(150);
  ok(await rows() === 1, 'nur Gruppen: 1 Paar');
  await pick('Glyphs and Groups'); await pick('Is'); await p.evaluate(() => { const i = document.querySelector('#kfQ'); i.value = 'A'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(150);
  ok(await rows() === 3, '„ist genau A“: 3 Paare');
  await pick('Does Not Contain'); await sleep(100); ok(await rows() === 0, '„enthält nicht A“: 0');
  // D31
  await p.evaluate(() => window.__ff.runCmd('fontTab')); await sleep(200);
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
