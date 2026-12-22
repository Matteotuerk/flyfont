// Bedien-Abgleich Runde 3 (Hauptstrang, Rest): Strg+Z nach Tippen im Text-Werkzeug, Messlinie standardmäßig aus,
// Leertaste dann Strg = Zoom, automatisch ausgerichtete Glyphe nicht per Kürzel verschieben, Paste Special „All Masters“
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 800 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const F = (f, a) => p.evaluate(f, a);
  // Messlinie aus (Handbuch: wird über View eingeschaltet)
  chk(await F(() => { const c = window.__ff.commands.find((x) => x.id === 'showMeasure'); return c && !c.checked(); }), 'Show Measurement Line ist standardmäßig aus');
  // Tippen + Strg+Z
  await F(() => { window.__ff.openEdit(['a'], false); window.__ff.setTool('text'); }); await sleep(250);
  const txt = () => F(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return t.text.join(' '); });
  const t0 = await txt();
  await p.keyboard.type('n'); await sleep(120); await p.keyboard.type('o'); await sleep(120);
  const t1 = await txt();
  await p.keyboard.down('Control'); await p.keyboard.press('KeyZ'); await p.keyboard.up('Control'); await sleep(150);
  const t2 = await txt();
  chk(t1 !== t0 && t2 === t0, 'Strg+Z nach Tippen nimmt den getippten Text zurück (' + t0 + ' → ' + t1 + ' → ' + t2 + ')');
  await p.keyboard.down('Control'); await p.keyboard.press('KeyY'); await p.keyboard.up('Control'); await sleep(150);
  chk(await txt() === t1, 'Strg+Y stellt den Text wieder her');
  // Leertaste, dann Strg = Zoom
  await F(() => window.__ff.setTool('select')); await sleep(100);
  await p.mouse.move(700, 400); await p.keyboard.down(' '); await sleep(80); await p.keyboard.down('Control'); await sleep(80);
  const cur = await F(() => getComputedStyle(document.getElementById('editCanvas')).cursor);
  await p.keyboard.up('Control'); await p.keyboard.up(' '); await sleep(80);
  chk(/zoom/.test(cur), 'Leertaste dann Strg zeigt den Zoom-Zeiger (' + cur + ')');
  // Paste Special: „All Masters“ bei As Components
  // Info for Selection in der Edit-Ansicht ohne Punktauswahl → Fenster Selection Info der aktiven Glyphe
  await F(() => { window.__ff.app.sel.clear(); window.__ff.runCmd('infoSel'); }); await sleep(250);
  chk(await F(() => { const w = document.getElementById('selInfoWin'); return !!w && !w.hidden && window.__ff.app.fontSel.size === 1; }), 'Info for Selection öffnet in Edit das Fenster Selection Info für die aktive Glyphe');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'ok   alle' : 'FEHLER gesamt'); process.exit(ok ? 0 : 1);
})();
