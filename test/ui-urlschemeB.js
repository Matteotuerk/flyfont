// Handbuch „URL Scheme“: ductus://show/?path=…&glyph=…&production=…&layer=…; im Browser ?glyph=…&layer=…
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => { const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } }); const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  const pr = await F(() => window.__ffWin.parseShowURL('ductus://show/?path=C:%5Ca.glyphs&path=C:%5Cb.glyphs&glyph=adieresis&layer=M1&layer=M2'));
  ok(pr.paths.join('|') === 'C:\\a.glyphs|C:\\b.glyphs' && pr.glyph === 'adieresis' && pr.layers.join() === 'M1,M2', 'Parameter path/glyph/layer (mehrfach) gelesen');
  ok(await F(() => window.__ffWin.parseArgs(['ductus://show/?glyph=a']).links.length === 1), 'Kommandozeile erkennt ductus://-Links');
  const tabs0 = await F(() => window.__ff.app.tabs.length);
  const ms = await F(() => window.__ff.app.font.masters);
  await F((m) => window.__ffWin.openShowURL('ductus://show/?glyph=n&layer=' + encodeURIComponent(m)), ms[2]); await sleep(300);
  const st = await F(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; return { n: a.tabs.length, text: t.text, master: a.master }; });
  ok(st.n === tabs0 + 1 && st.text.includes('n') && st.master === ms[2], 'neuer Tab mit n im Master ' + ms[2] + ' ' + JSON.stringify(st));
  await F(() => { const g = window.__ff.app.font.glyph('A'); g.extra = { ...(g.extra || {}), productionName: 'uni0041x' }; });
  await F(() => window.__ffWin.openShowURL('ductus://show/?production=uni0041x')); await sleep(300);
  ok(await F(() => { const a = window.__ff.app; return a.tabs[a.tab].text.includes('A'); }), 'production= findet die Glyphe über den Produktionsnamen');
  await F(() => window.__ffWin.openShowURL('ductus://show/?glyph=gibtsnicht')); await sleep(200);
  ok(await F(() => /not in/.test(document.body.innerText)), 'unbekannte Glyphe: Hinweis');
  // Browser: Adresse mit ?glyph=
  await p.goto('file:///tmp/ff/index.html?glyph=space'); await sleep(1500);
  ok(await F(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; return !!t && t.type === 'edit' && t.text.includes('space'); }), 'Browser: ?glyph=space öffnet einen Tab');
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.join('\n'));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0); })();
