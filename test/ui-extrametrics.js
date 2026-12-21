// Weitere Metriken: Schriftinfo › Masters › Other Metrics, gefilterte Linien in der Edit-Ansicht, Filter-Ausdrücke
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const TXT = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsFileFormatv3.glyphs', 'utf8');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  await p.evaluate((t) => window.__ff.openText(t, 'GlyphsFileFormatv3.glyphs'), TXT); await sleep(200);
  const st = await p.evaluate(() => { const P = window.__ff.app.font.project; return { ex: P.extraMetrics, v: P.masters.length ? P.masters[0].extraMetricValues : P.masterExtraMetricValues }; });
  ok(st.ex && st.ex.length === 2 && st.ex.some((x) => x.filter === 'case == 3') && st.ex.some((x) => x.name === 'A custom metric'), 'geladen: ' + JSON.stringify(st.ex));
  // Linien: für a.sc ersetzt die gefilterte x-Höhe die normale; benannte Metrik kommt dazu
  const L = await p.evaluate(() => { const P = window.__ff.app.font.project; const m = P.masters[0]; const base = [{ label: 'x-Height', y: 500, over: 10 }, { label: 'Baseline', y: 0, over: -10 }];
    return { sc: window.__ffExm.lines(base, m, 'a.sc'), a: window.__ffExm.lines(base, m, 'a'), vals: m.extraMetricValues }; });
  const xsc = L.sc.find((l) => l.label === 'x-Height'), xa = L.a.find((l) => l.label === 'x-Height');
  ok(xsc && xa && xsc.y !== xa.y && xa.y === 500, 'x-Height für a.sc aus dem Filter (' + (xsc && xsc.y) + '), für a normal (' + (xa && xa.y) + ')');
  ok(L.a.some((l) => l.label === 'A custom metric'), 'benannte Metrik als Linie');
  // Schriftinfo › Masters
  await p.evaluate(() => { window.__ff.runCmd('fontInfo'); }); await sleep(200);
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Masters'); b && b.click(); }); await sleep(200);
  ok(await p.evaluate(() => document.querySelectorAll('.fiTable.exm .fiTr').length === 2), 'Abschnitt Other Metrics mit 2 Zeilen');
  await p.click('[data-exm-add]'); await sleep(150);
  ok(await p.evaluate(() => document.querySelectorAll('.fiTable.exm .fiTr').length === 3), '„+“ fügt eine Metrik hinzu');
  await p.evaluate(() => { const i = document.querySelector('[data-exm="2:name"]'); i.value = ''; i.focus(); }); await p.type('[data-exm="2:name"]', 'Accent Top');
  await p.type('[data-exm="2:pos"]', '720'); await p.type('[data-exm="2:filter"]', 'case == (');
  const bad = await p.evaluate(() => document.querySelector('[data-exm="2:filter"]').classList.contains('bad'));
  ok(bad, 'falscher Filter wird rot markiert');
  await p.evaluate(() => { const i = document.querySelector('[data-exm="2:filter"]'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.screenshot({ path: '/tmp/ui-extrametrics.png' });
  const after = await p.evaluate(() => { const P = window.__ff.app.font.project; return { ex: P.extraMetrics[2], v: P.masters[0].extraMetricValues[2] }; });
  ok(after.ex.name === 'Accent Top' && !after.ex.filter && after.v.pos === 720, 'Name und Wert übernommen: ' + JSON.stringify(after));
  const rt = await p.evaluate(() => { const t = window.__ff.glyphsText(); window.__ff.openText(t, 'X.glyphs'); const P = window.__ff.app.font.project; return [P.extraMetrics.map((x) => x.name || x.type).join(','), P.masters[0].extraMetricValues[2].pos]; });
  ok(rt[0] === 'x-height,A custom metric,Accent Top' && rt[1] === 720, 'bleibt beim Speichern/Öffnen: ' + rt.join(' | '));
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.slice(0, 2).join(' | '));
  await b.close(); process.exit(fails ? 1 : 0);
})();
