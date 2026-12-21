// Window › Word-o-Mat…: Testwörter nach Bedingungen, nur Zeichen der Schrift, Ausgabe in Tab
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  // Kleinbuchstaben a–z ohne q, x, z (mit Form) + space
  await p.evaluate(() => { const a = window.__ff.app; const f = a.font; const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
    for (const c of 'abcdefghijklmnoprstuvwy') { const n = f.glyphForChar(c); if (!f.glyph(n)) f.addGlyph(n); for (const m of f.masters) { const L = f.layer(n, m); if (!L.paths.length && !L.components.length) L.paths = [{ closed: true, pts: [pt(50, 0), pt(150, 0), pt(150, 500), pt(50, 500)] }]; } }
    if (!f.glyph('space')) f.addGlyph('space'); window.__ff.changed('all'); });
  const mk = (o) => p.evaluate((o) => window.__ffWO.makeWords(o), o);
  let r = await mk({ lang: 'en', count: 20, min: 3, max: 8, caseMode: 'lower', must: '', not: '', onlyFont: true, seed: 3 });
  ok(r.words.length === 20 && r.words.every((w) => !/[qxz]/.test(w) && w.length >= 3 && w.length <= 8), '20 englische Wörter, nur vorhandene Zeichen, Länge 3–8: ' + r.words.slice(0, 6).join(' '));
  r = await mk({ lang: 'en', count: 10, min: 3, max: 12, caseMode: 'lower', must: 'k', not: '', onlyFont: true, seed: 3 });
  ok(r.words.length === 10 && r.words.every((w) => w.includes('k')), 'muss „k“ enthalten: ' + r.words.slice(0, 5).join(' '));
  r = await mk({ lang: 'en', count: 10, min: 3, max: 12, caseMode: 'lower', must: 'gh', mustMode: 'all', not: 'e', onlyFont: true, seed: 3 });
  ok(r.words.length > 0 && r.words.every((w) => w.includes('g') && w.includes('h') && !w.includes('e')), 'alle von g,h, ohne e: ' + r.words.slice(0, 5).join(' '));
  r = await mk({ lang: 'de', count: 10, min: 4, max: 9, caseMode: 'title', must: '', not: '', onlyFont: false, seed: 5 });
  ok(r.words.length === 10 && r.words.every((w) => /^\p{Lu}\p{Ll}+$/u.test(w)), 'Deutsch, Capitalized: ' + r.words.slice(0, 5).join(' '));
  r = await mk({ lang: 'fr', count: 5, min: 3, max: 9, caseMode: 'upper', onlyFont: false, seed: 5 });
  ok(r.words.every((w) => w === w.toUpperCase()), 'Französisch, UPPERCASE: ' + r.words.join(' '));
  r = await mk({ lang: 'en', count: 50, min: 1, max: 20, caseMode: 'lower', only: 'hamn', onlyFont: false, seed: 1 });
  ok(r.words.length > 0 && r.words.every((w) => /^[hamn]+$/.test(w)), 'nur diese Buchstaben hamn: ' + r.words.join(' '));
  r = await mk({ lang: 'custom', custom: 'hand, mango  bus\nzebra', count: 10, min: 1, max: 20, caseMode: 'keep', onlyFont: true, seed: 1 });
  ok(r.words.length === 3 && !r.words.includes('zebra'), 'eigene Wörter, zebra fehlt (kein z): ' + r.words.join(' '));
  const a1 = await mk({ lang: 'en', count: 8, min: 3, max: 8, caseMode: 'lower', onlyFont: true, seed: 11 }), a2 = await mk({ lang: 'en', count: 8, min: 3, max: 8, caseMode: 'lower', onlyFont: true, seed: 12 });
  ok(a1.words.join() !== a2.words.join(), 'anderer Zufall → andere Wörter');
  // Ausgabe in neuen Tab mit Leerzeichen
  const nt = await p.evaluate(() => { const n0 = window.__ff.app.tabs.length; window.__ffWO.outputWords(['hand', 'bus'], 'new'); const a = window.__ff.app; const t = a.tabs[a.tab]; return [a.tabs.length - n0, t.text.join(' ')]; });
  ok(nt[0] === 1 && nt[1] === 'h a n d space b u s', 'neuer Tab mit „hand bus“ ' + JSON.stringify(nt));
  const ap = await p.evaluate(() => { window.__ffWO.outputWords(['mud'], 'append'); const a = window.__ff.app; return a.tabs[a.tab].text.join(' '); });
  ok(ap === 'h a n d space b u s space m u d', 'an aktuellen Tab angehängt ' + ap);
  // Fenster
  await p.evaluate(() => { window.__ff.runCmd('wordOMat'); }); await sleep(200);
  ok(await p.evaluate(() => !document.getElementById('dialog').hidden && document.getElementById('woLang').options.length === 8), 'Fenster mit 8 Sprachen/Quellen');
  const pv = await p.evaluate(() => document.getElementById('woPrev').textContent); ok(/matching/.test(pv), 'Vorschau der Wörter: ' + pv.slice(0, 80));
  await p.evaluate(() => { const s = document.getElementById('woMust'); s.value = 'w'; s.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(50);
  ok(await p.evaluate(() => document.getElementById('woPrev').textContent.split('(')[0].trim().split(' ').every((w) => w.includes('w'))), 'Vorschau folgt „Must contain“');
  const n0 = await p.evaluate(() => window.__ff.app.tabs.length);
  await p.click('#dlgBtns [data-i="2"]'); await sleep(150);
  ok(await p.evaluate((n0) => window.__ff.app.tabs.length === n0 + 1 && window.__ff.app.tabs[window.__ff.app.tab].text.includes('w'), n0), 'Make Words öffnet neuen Tab');
  ok(await p.evaluate(() => [...document.querySelectorAll('*')].some((e) => e.children.length === 0 && /Word-o-Mat/.test(e.textContent))), 'Menüeintrag vorhanden');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
