// Windows-App: Kommandozeile, Umschalt = ohne Plug-ins, Test Install, Adobe-Ordner, Show in Explorer, Fehlerberichte, Update-Prüfung, Plug-in per Ziehen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  const sans = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans.glyphs', 'utf8');
  /* nachgebildete Tauri-Schnittstelle */
  await p.evaluateOnNewDocument((sans) => {
    window.__calls = [];
    window.__TAURI__ = { app: { getVersion: async () => '0.1.0' }, core: { invoke: async (c, a) => { window.__calls.push([c, a]);
      if (c === 'launch_args') return [['C:\\Fonts\\Probe Sans.glyphs', '--script', 'C:\\Scripts\\hello.py'], true];
      if (c === 'read_text_file') { if (/\.glyphs$/.test(a.path)) return sans; return 'print(1)'; }
      if (c === 'user_files_list') return []; if (c === 'font_test_install') return 'C:\\Temp\\x.otf'; if (c === 'adobe_fonts_write') return 'C:\\Adobe\\' + a.name;
      return null; } } };
  }, sans);
  await p.goto('file:///tmp/ff/index.html'); await sleep(1500);
  const st = await p.evaluate(() => ({ name: window.__ff.app.fileName, noPl: window.__ff.app.noPlugins, path: window.__ff.app.docPath, calls: window.__calls.map((c) => c[0] + ':' + ((c[1] && c[1].path) || '')) }));
  ok(st.name === 'Probe Sans.glyphs' && st.path === 'C:\\Fonts\\Probe Sans.glyphs', 'Kommandozeile öffnet die Datei: ' + st.name);
  ok(st.calls.includes('read_text_file:C:\\Scripts\\hello.py'), '--script wird gelesen und ausgeführt');
  ok(st.noPl === true, 'Umschalt beim Start → ohne Plug-ins');
  ok(await p.evaluate(() => JSON.stringify(window.__ffWin.parseArgs(['a.glyphs', '--no-plugins', '--script=x.py']))) === JSON.stringify({ files: ['a.glyphs'], script: 'x.py', noPlugins: true, links: [] }), 'parseArgs');
  /* Show in Explorer */
  await p.evaluate(() => { window.__calls.length = 0; window.__ff.runCmd('showInExplorer'); }); await sleep(200);
  ok(await p.evaluate(() => window.__calls.some((c) => c[0] === 'reveal_path' && c[1].path === 'C:\\Fonts\\Probe Sans.glyphs')), 'Show in Explorer zeigt die Datei');
  ok(await p.evaluate(() => { const L = []; for (const m of ['File', 'Help']) L.push(...[...document.querySelectorAll('[data-menu]')].map((x) => x.dataset.menu)); return window.__ff.commands.some((c) => c.id === 'showInExplorer') && window.__ff.commands.some((c) => c.id === 'errorReports') && window.__ff.commands.some((c) => c.id === 'checkUpdates'); }), 'Befehle File › Show in Explorer, Help › Error Reports / Check for Updates');
  /* Test Install + Adobe über den Export-Dialog */
  await p.evaluate(() => { window.__calls.length = 0; window.__ff.runCmd('export'); }); await sleep(400);
  const has = await p.evaluate(() => !!document.getElementById('exTest') && !document.getElementById('exTest').disabled);
  ok(has, 'Export-Dialog: Test Install aktiv in der Windows-App');
  if (has) { await p.evaluate(() => { document.getElementById('exTest').checked = true; document.getElementById('exAdobe').checked = true; const c = document.getElementById('exC'); if (c) c.checked = false; const i = [...document.querySelectorAll('[data-inst]')]; i.forEach((x, k) => { x.checked = k === 0; }); [...document.querySelectorAll('#dlgBtns [data-i]')].pop().click(); }); await sleep(2500); }
  const calls = await p.evaluate(() => window.__calls.map((c) => [c[0], c[1] && c[1].name, c[1] && c[1].data ? c[1].data.length : 0]));
  ok(calls.some((c) => c[0] === 'font_test_install' && /\.otf$/.test(c[1]) && c[2] > 1000), 'Test Install schickt die OTF: ' + JSON.stringify(calls.filter((c) => c[0] !== 'user_files_list')));
  ok(calls.some((c) => c[0] === 'adobe_fonts_write' && c[2] > 1000), 'Adobe-Ordner beschrieben');
  /* Fehlerbericht lokal */
  await p.evaluate(() => { localStorage.removeItem('ductus-errorlog'); window.dispatchEvent(new ErrorEvent('error', { message: 'Probefehler', error: new Error('Probefehler') })); }); await sleep(300);
  ok(await p.evaluate(() => window.__ffWin.errorLog().some((e) => /Probefehler/.test(e.msg))), 'Fehler lokal gespeichert');
  /* Update-Prüfung */
  await p.evaluate(() => { window.__ff.app.settings.updateURL = 'data:application/json,' + encodeURIComponent(JSON.stringify({ version: '0.2.0', url: 'https://example.invalid/', notes: 'Neu' })); window.__ffWin.checkUpdates(false); }); await sleep(500);
  ok(await p.evaluate(() => /0\.2\.0/.test(document.getElementById('dlgBody').textContent) && !document.getElementById('dialog').hidden), 'Update gefunden → Dialog');
  await p.evaluate(() => document.querySelector('#dlgBtns [data-i="0"]').click()); await sleep(200);
  ok(await p.evaluate(() => window.__ffWin.cmpVer('0.10.0', '0.9.9') > 0), 'Versionen numerisch verglichen');
  /* Plug-in per Ziehen */
  await p.evaluate(() => { const f = new File(['#MenuTitle: Probe\nprint(1)\n'], 'probe.py'); window.__ffWin.installDropped([f]); }); await sleep(300);
  ok(await p.evaluate(() => /Install “probe\.py”/.test(document.getElementById('dlgTitle').textContent)), 'Ziehen einer .py fragt nach');
  await p.evaluate(() => { window.__calls.length = 0; [...document.querySelectorAll('#dlgBtns [data-i]')].pop().click(); }); await sleep(600);
  ok(await p.evaluate(() => window.__calls.some((c) => c[0] === 'user_file_write' && c[1].kind === 'Scripts' && c[1].name === 'probe.py')), 'Skript in den Scripts-Ordner installiert');
  ok(!errs.filter((e) => !/Probefehler/.test(e)).length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); process.exit(fails ? 1 : 0);
})();
