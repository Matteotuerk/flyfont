// Skript-Bereich: Makro-Panel mit Python (Pyodide, aus lokalem Paket statt CDN), GlyphsApp-API, Script-Menü, Run Last Script, Filter-Erweiterung
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const PYO = '/tmp/pyo/package/';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  let cdn = 0;
  await p.setRequestInterception(true);
  p.on('request', (r) => { const u = r.url(); const m = /cdn\.jsdelivr\.net\/pyodide\/v[^/]+\/full\/([^?]+)/.exec(u);
    if (m) { cdn++; const f = path.join(PYO, m[1]); if (!fs.existsSync(f)) return r.respond({ status: 404, body: '' }); const type = f.endsWith('.wasm') ? 'application/wasm' : f.endsWith('.js') || f.endsWith('.mjs') ? 'text/javascript' : f.endsWith('.json') ? 'application/json' : 'application/octet-stream'; return r.respond({ status: 200, contentType: type, headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(f) }); }
    r.continue(); });
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  ok(cdn === 0, 'Python wird beim Start NICHT geladen');
  await F(() => { window.__ff.runCmd('macroPanel'); }); await sleep(100);
  ok(await F(() => !!document.querySelector('#macroPanel #mpCode')), 'Window › Macro Panel öffnet sich');
  await F(() => new Promise((res) => { const t = setInterval(() => { if (/Python \d/.test(document.querySelector('#mpStatus').textContent) || /could not/.test(document.querySelector('#mpStatus').textContent)) { clearInterval(t); res(); } }, 200); }));
  ok(cdn > 0 && await F(() => /Python 3\.\d+/.test(document.querySelector('#mpStatus').textContent)), 'Python startet beim Öffnen (' + await F(() => document.querySelector('#mpStatus').textContent) + ')');
  // Skript im Panel: lesen und ändern
  const code = "f = Glyphs.font\nprint(f.familyName, len(f.masters), len(f.glyphs))\nA = f.glyphs['A']\nL = A.layers[f.masters[0].id]\nprint('A', len(L.paths), round(L.width), round(L.LSB))\nL.LSB = L.LSB + 7\nA.leftKerningGroup = 'A'\nA.color = 7\nf.glyphs.append(GSGlyph('A.alt'))\nf.glyphs['A.alt'].layers[f.masters[0].id].width = 333\n";
  await F((c) => { const t = document.querySelector('#mpCode'); t.value = c; t.dispatchEvent(new Event('input')); }, code);
  const before = await F(() => { const f = window.__ff.app.font, m = f.masters[0]; return { lsb: f.bounds('A', m).xMin, w: f.layer('A', m).width }; });
  await F(() => { window.__ff.app.master = window.__ff.app.font.masters[0]; }); await p.click('#mpRun'); await sleep(2500);
  const outT = await F(() => document.querySelector('#mpOut').textContent);
  ok(/Glyphs Unit Test Sans 3 \d+/.test(outT) && /^A \d+ \d+ \d+/m.test(outT), 'print-Ausgabe im Panel: ' + outT.split('\n').slice(0, 2).join(' | '));
  const after = await F(() => { const f = window.__ff.app.font, m = f.masters[0]; const g = f.glyph('A'); return { lsb: f.bounds('A', m).xMin, w: f.layer('A', m).width, grp: g.leftGroup, col: (g.extra || {}).color, alt: f.glyph('A.alt') && f.layer('A.alt', m).width }; });
  ok(Math.abs(after.lsb - before.lsb - 7) < 0.01 && Math.abs(after.w - before.w - 7) < 0.01, 'layer.LSB += 7 verschiebt Umriss und Breite');
  ok(after.grp === 'A' && after.col === 'blau' && after.alt === 333, 'Gruppe, Farbe (7 = blau), neue Glyphe A.alt übernommen');

  await F(() => { window.__ff.runCmd('undo'); }); await sleep(150);
  ok(await F(() => !window.__ff.app.font.glyph('A.alt') && !(window.__ff.app.font.glyph('A').extra || {}).color), 'ein Strg+Z nimmt den ganzen Skriptlauf zurück');
  // Fehler mit Zeilennummer
  await F(() => { const t = document.querySelector('#mpCode'); t.value = 'x = 1\nprint(undefined_name)'; }); await p.click('#mpRun'); await sleep(800);
  ok(await F(() => /NameError/.test(document.querySelector('#mpOut .err:last-child').textContent) && /line 2/.test(document.querySelector('#mpOut .err:last-child').textContent)), 'Fehler rot mit Zeilennummer');
  // Script-Menü: Skript speichern, im Menü, ausführen, Run Last Script
  await F(() => window.__ffus.store.write('Scripts', 'Spacing/Widen.py', '#MenuTitle: Widen All\n__doc__ = """\nAdds ten units to every width.\n"""\nfor g in Glyphs.font.glyphs:\n    for L in g.layers:\n        if L.isMasterLayer: L.width = L.width + 10\n'));
  await F(() => window.__ffus.reloadScripts(true)); await sleep(100);
  await p.click('.menuBtn[data-menu="Script"]').catch(() => {}); await sleep(100);
  ok(await F(() => /Widen All/.test(document.querySelector('#menuPop') ? document.querySelector('#menuPop').textContent : '') && /Spacing/.test(document.querySelector('#menuPop').textContent)), 'Script-Menü zeigt Ordner „Spacing“ › „Widen All“');
  { const tt = await F(() => [...document.querySelectorAll('#menuPop button')].filter((x) => /Widen/.test(x.textContent) || x.title).map((x) => x.className + ':' + x.textContent + ':' + x.title)); ok(tt.some((x) => /Widen All:Adds ten units/.test(x)), '__doc__ als Beschreibung (Tooltip) ' + JSON.stringify(tt)); }
  await p.keyboard.press('Escape');
  const w0 = await F(() => window.__ff.app.font.layer('n', window.__ff.app.font.masters[0]).width);
  await F(() => { window.__ff.runCmd('us:Spacing/Widen.py'); }); await sleep(1500);
  const w1 = await F(() => window.__ff.app.font.layer('n', window.__ff.app.font.masters[0]).width);
  await F(() => { window.__ff.runCmd('runLastScript'); }); await sleep(1500);
  const w2 = await F(() => window.__ff.app.font.layer('n', window.__ff.app.font.masters[0]).width);
  ok(w1 === w0 + 10 && w2 === w0 + 20, 'Skript aus dem Menü + Run Last Script (' + w0 + ' → ' + w1 + ' → ' + w2 + ')');
  // Filter-Erweiterung mit Dialog
  await F(() => { window.__ffus.openPluginManager(); }); await sleep(300);
  await p.click('[data-pm-example]'); await sleep(400);
  ok(await F(() => /Move Outlines/.test(document.querySelector('.pm').textContent)), 'Plugin Manager: Beispiel-Filter installiert');
  await p.click('#dlgBtns .primary'); await sleep(100);
  ok(await F(() => [...window.__ff.commands].some((c) => c.menu === 'Filter' && /Move Outlines/.test(c.label))), 'Filter-Erweiterung steht im Filter-Menü');
  await F(() => { window.__ff.openEdit(['n']); window.__ff.app.master = window.__ff.app.font.masters[0]; }); await sleep(200);
  const x0 = await F(() => window.__ff.app.font.bounds('n', window.__ff.app.font.masters[0]).xMin);
  const id = await F(() => [...window.__ff.commands].find((c) => c.menu === 'Filter' && /Move Outlines/.test(c.label)).id);
  await F((id) => { window.__ff.runCmd(id); }, id); await sleep(150);
  await F(() => { const i = document.querySelector('[data-pf="dx"]'); i.value = '25'; }); await p.click('#dlgBtns .primary'); await sleep(1500);
  const x1 = await F(() => window.__ff.app.font.bounds('n', window.__ff.app.font.masters[0]).xMin);
  ok(Math.abs(x1 - x0 - 25) < 0.01, 'Filter mit Dialog verschiebt n um 25 (' + x0 + ' → ' + x1 + ')');
  ok(await F(() => window.__ffus.rawURL('https://github.com/a/b/blob/main/x/Tool.py') === 'https://raw.githubusercontent.com/a/b/main/x/Tool.py'), 'Install from URL: GitHub-Link wird zur Rohdatei');
  await p.screenshot({ path: '/tmp/ffshots/macro.png' });
  ok(!errs.length, 'keine Seitenfehler' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FEHLER Ausnahme ' + e.message); process.exit(1); });
