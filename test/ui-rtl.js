// Rechts-nach-links und arabische Positionsformen in der Edit-Ansicht
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await p.evaluate(() => { window.__ff.app.settings.restoreTabs = false; }); /* Test rechnet mit Reiter 1 = eigener Reiter (gespeicherte Reiter der Testdatei nicht öffnen) */
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; p.setDefaultTimeout(10000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  // arabische Glyphen mit Formen anlegen (jede ein Rechteck, verschieden breit)
  await p.evaluate(() => { const f = window.__ff.app.font; const sq = (w) => [{ closed: true, pts: [[50, 0], [w - 50, 0], [w - 50, 400], [50, 400]].map((a) => ({ a, l: a.slice(), r: a.slice(), smooth: false })) }];
    const W = { 'beh-ar': 600, 'beh-ar.init': 300, 'beh-ar.medi': 250, 'beh-ar.fina': 500, 'alef-ar': 200, 'alef-ar.fina': 220, 'hamza-ar': 350 };
    for (const [n, w] of Object.entries(W)) { const g = f.addGlyph(n); for (const m of f.masters) { g.layers[m].width = w; g.layers[m].paths = sq(w); } } window.__ff.changed('font'); });
  chk(await p.evaluate(() => window.__ff.app.font.glyph('beh-ar').unicode === 0x628 && window.__ff.app.font.glyph('beh-ar.init').unicode == null), 'beh-ar hat U+0628, Formen ohne Code');
  await p.evaluate(() => { window.__ff.openEdit(['h'], false); window.__ff.setTool('text'); }); await sleep(200);
  // Tippen: ببا ب ء
  const type = async (s) => { for (const ch of s) { await p.evaluate((k) => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); }, ch); await sleep(60); } await sleep(150); };
  await p.evaluate(() => { const t = window.__ff.app.tabs ? null : null; }); await p.mouse.click(700, 400); await sleep(100);
  await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; t.text = []; t.cursor = 0; window.__ff.changed('text'); }); await sleep(150);
  await type('\u0628\u0628\u0627\u0628'); await type('\u0621');
  const txt = await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs.find((x) => x.type === 'edit'); return { text: t.text, rtl: !!t.rtl, cur: t.cursor }; });
  chk(JSON.stringify(txt.text) === JSON.stringify(['beh-ar.init', 'beh-ar.fina', 'alef-ar', 'beh-ar', 'hamza-ar']) || JSON.stringify(txt.text) === JSON.stringify(['beh-ar.init', 'beh-ar.medi', 'alef-ar.fina', 'beh-ar', 'hamza-ar']), 'Positionsformen beim Tippen ' + JSON.stringify(txt.text));
  chk(txt.rtl, 'Schreibrichtung automatisch rechts nach links');
  const pos = await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs.find((x) => x.type === 'edit'); return t.text.map((_, i) => i); });
  // Backspace: letztes beh wird zu .fina? (beh nach alef bleibt isol), hamza weg
  await p.keyboard.press('Backspace'); await sleep(150); await p.keyboard.press('Backspace'); await sleep(150);
  const t2 = await p.evaluate(() => window.__ff.app.tabs.find((x) => x.type === 'edit').text); chk(JSON.stringify(t2) === JSON.stringify(['beh-ar.init', 'beh-ar.medi', 'alef-ar.fina']), 'nach Löschen neu geformt ' + JSON.stringify(t2));
  // RTL-Pfeiltasten: links = weiter im Text
  await p.keyboard.down('Control'); await p.keyboard.press('Home'); await p.keyboard.up('Control'); await p.keyboard.press('ArrowLeft'); /* Pos1 allein wechselt laut Handbuch die Glyphe */ await sleep(100);
  chk(await p.evaluate(() => window.__ff.app.tabs.find((x) => x.type === 'edit').cursor) === 1, 'Pfeil links geht in RTL vorwärts');
  await p.screenshot({ path: '/tmp/ffshots/rtl.png' });
  // Umschalten von Hand
  await p.evaluate(() => { window.__ff.runCmd('textRTL'); }); await sleep(150);
  chk(await p.evaluate(() => !window.__ff.app.tabs.find((x) => x.type === 'edit').rtl), 'View › Right to Left schaltet aus');
  await p.evaluate(() => { window.__ff.runCmd('arabicForms'); }); await sleep(200);
  chk(JSON.stringify(await p.evaluate(() => window.__ff.app.tabs.find((x) => x.type === 'edit').text)) === JSON.stringify(['beh-ar', 'beh-ar', 'alef-ar']), 'Formen aus: Grundglyphen');
  await p.evaluate(() => { window.__ff.runCmd('arabicForms'); }); await sleep(200);
  // Latein bleibt LTR
  await p.evaluate(() => { window.__ff.openEdit(['a', 'n'], true); }); await sleep(200);
  chk(await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tabs.length - 1]; return !t.rtl && t.text.join() === 'a,n'; }), 'Latein bleibt links nach rechts');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
