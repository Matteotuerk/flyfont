// Rechts-nach-links-Kerning in der App (KN14/D25): RTL-Tab nutzt eigene Paare, Info-Feld setzt RTL-Paare, Kerning-Fenster zeigt die Richtung des Tabs
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/RTL_kerning_v3.glyphs', 'utf8')); await sleep(300);
  ok(await p.evaluate(() => window.__ff.app.font.project.kerning.filter((k) => k.rtl).length === 8), 'RTL-Paare aus der Datei geladen');
  // RTL-Tab: reh-ar hah-ar.init.swsh ist um −50 gekernt, im LTR-Tab nicht
  const kernIn = (rtl) => p.evaluate((rtl) => { window.__ff.openEdit(['reh-ar', 'hah-ar.init.swsh'], true); const t = window.__ff.app.tabs[window.__ff.app.tab]; t.rtl = rtl; t.rtlManual = true; window.__ff.changed('text'); const it = window.__ff.layout(t).filter((x) => !x.nl); return it[1].kern; }, rtl);
  ok(await kernIn(true) === -50, 'RTL-Tab: Paar wirkt (−50)'); ok(await kernIn(false) === 0, 'LTR-Tab: RTL-Paar wirkt nicht');
  // Info-Feld im RTL-Tab: Wert setzen legt ein RTL-Paar an
  await p.evaluate(() => { window.__ff.openEdit(['he-hb', 'alef-hb'], true); const a = window.__ff.app; const t = a.tabs[a.tab]; t.rtl = true; t.rtlManual = true; t.active = 0; a.settings.infoBox = true; window.__ff.setTool('select'); window.__ff.changed('text'); }); await sleep(250);
  /* RTL: das linke Feld gehört zum Paar mit der logisch nächsten Glyphe (alef-hb steht links) */
  const inp = await p.$('#ib_kl'); ok(!!inp, 'Info-Feld mit linkem Kern-Feld');
  if (inp) { await inp.click({ clickCount: 3 }); await p.keyboard.type('-33'); await p.keyboard.press('Enter'); await sleep(200); }
  const e = await p.evaluate(() => window.__ff.app.font.project.kerning.find((k) => k.left === 'he-hb' && k.right === 'alef-hb'));
  ok(e && e.rtl === true && (e.mv ? e.mv.Regular : e.value) === -33, 'neues Paar he-hb → alef als RTL-Paar (' + JSON.stringify(e) + ')');
  // Kerning-Fenster: zeigt im RTL-Tab nur RTL-Paare mit Kennzeichen
  await p.evaluate(() => { if (document.querySelector('#kernFloat') && !document.querySelector('#kernFloat').hidden) return; window.__ff.runCmd('kerning'); }); await sleep(250);
  const w1 = await p.evaluate(() => ({ dir: !!document.querySelector('#kernFloat .kfDir'), n: document.querySelectorAll('#kernFloat .kfR').length, txt: document.querySelector('#kernFloat .kfList').textContent }));
  ok(w1.dir && /he-hb/.test(w1.txt) && !/@A\b/.test(w1.txt), 'RTL-Tab: Fenster zeigt RTL-Paare mit Kennzeichen „RTL“ (' + w1.n + ' Zeilen)');
  await p.evaluate(() => { window.__ff.openEdit(['A', 'quotesingle'], true); window.__ff.changed('text'); }); await sleep(250);
  const w2 = await p.evaluate(() => ({ dir: !!document.querySelector('#kernFloat .kfDir'), txt: document.querySelector('#kernFloat .kfList').textContent }));
  ok(!w2.dir && /@A/.test(w2.txt) && !/he-hb/.test(w2.txt), 'LTR-Tab: nur LTR-Paare, ohne Kennzeichen');
  // Speichern: kerningRTL bleibt
  ok(await p.evaluate(() => /kerningRTL = \{/.test(window.__ff.glyphsText())), 'Speichern schreibt kerningRTL');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
