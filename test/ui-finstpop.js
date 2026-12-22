// Bedien-Abgleich L076/L111 (Filter-Strang): Instanz-Popup unten links auch ohne Vorschau, TT-Instructor überlagert die gewählte Instanz (blau/rot); Vorschau: Invertieren direkt neben dem Popup, Achsenregler dahinter
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { window.__ff.app.settings.preview = false; window.__ff.app.settings.vfPreview = { mode: 'master' }; window.__ff.openEdit(['a'], false); window.__ff.changed('view'); }); await sleep(250);
  const pos = await p.evaluate(() => { const s = document.getElementById('instPop'); const e = document.getElementById('pvEye'); if (!s) return null; const r = s.getBoundingClientRect(), q = e.getBoundingClientRect(); return { vis: r.width > 0, right: r.left >= q.right - 1 && r.left - q.right < 12, left: r.left < 200, opts: [...s.options].map((o) => o.textContent) }; });
  chk(pos && pos.vis && pos.right && pos.left && pos.opts[0] === '-' && pos.opts.length > 2, 'Instanz-Popup unten links direkt rechts vom Auge, ohne Vorschau ' + JSON.stringify(pos));
  // Instanz wählen, die keinem Master entspricht
  const idx = await p.evaluate(() => { const a = window.__ff.app; const ml = a.font.project.masters.map((m) => JSON.stringify(window.__ffLocs(m))); return (a.font.project.instances || []).findIndex((x) => x.type !== 'variable' && !ml.includes(JSON.stringify(window.__ffLocs(x)))); });
  chk(idx >= 0, 'Testdatei hat eine Instanz zwischen den Mastern (' + idx + ')');
  await p.select('#instPop', 'i' + idx); await sleep(150);
  chk(await p.evaluate(() => window.__ff.app.settings.vfPreview.mode === 'instance'), 'Wahl im Popup setzt die Vorschau-Instanz');
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); L.hints = (L.hints || []).filter((x) => !x.tt); window.__ff.changed('layer'); });
  await p.keyboard.press('i'); await sleep(200);
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const P = L.paths[0]; const lo = P.pts.reduce((m, q, i) => (q.a[1] < P.pts[m].a[1] ? i : m), 0); const hi = P.pts.reduce((m, q, i) => (q.a[1] > P.pts[m].a[1] ? i : m), 0); a.sel.clear(); a.sel.add('n:0:' + lo); a.sel.add('n:0:' + hi); window.__ff.changed('sel'); });
  await p.keyboard.press('a'); await sleep(250);
  const r = await p.evaluate(() => { const V = window.__ffTTV; const il = V.ttInstLoc(); const rr = V.rasterFor('a', 12, 'gray'); const mr = (() => { const s = window.__ff.app.settings.vfPreview; const keep = s.mode; s.mode = 'master'; const x = V.rasterFor('a', 12, 'gray'); s.mode = keep; return x; })();
    let blue = 0, red = 0; const c = document.querySelector('#editWrap canvas'); const g = c.getContext('2d'); const d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4) { if (d[i] < 90 && d[i + 1] > 90 && d[i + 1] < 140 && d[i + 2] > 190) blue++; if (d[i] > 190 && d[i + 1] < 70 && d[i + 2] < 70) red++; }
    return { il: !!il, w: rr && rr.w, mw: mr && mr.w, sum: rr && Array.from(rr.cov).reduce((a, b) => a + b, 0), msum: mr && Array.from(mr.cov).reduce((a, b) => a + b, 0), hinted: rr && rr.hinted, blue, red }; });
  chk(r.il && Math.abs(r.sum - r.msum) > 0.5, 'TT-Instructor: Pixel kommen aus der gewählten Instanz ' + JSON.stringify(r));
  chk(r.hinted === 'manual' && r.blue > 30 && r.red > 30, 'blauer Umriss der Instanz vor, roter nach dem Hinting');
  await p.select('#instPop', 'master'); await sleep(150);
  chk(await p.evaluate(() => !window.__ffTTV.ttInstLoc()), '„-“ = Master: keine Überlagerung');
  await p.keyboard.press('v'); await sleep(100);
  // Vorschau: Reihenfolge Popup, Invertieren …, Achsen
  await p.click('#pvEye'); await sleep(500);
  const ord = await p.evaluate(() => { const s = document.querySelector('#previewStrip .vfBar select').getBoundingClientRect(); const o = document.querySelector('#previewStrip .pvOpts').getBoundingClientRect(); const ax = document.querySelector('#previewStrip .vfAxBar input[type=range]'); const a = ax && ax.getBoundingClientRect();
    return { pop: s.right, inv: o.left, ax: a ? a.left : null, pop2: getComputedStyle(document.getElementById('instPop')).display }; });
  chk(ord.inv > ord.pop && ord.inv - ord.pop < 40 && ord.ax != null && ord.ax > ord.inv, 'Invertieren direkt neben dem Popup, Achsenregler dahinter ' + JSON.stringify(ord));
  chk(ord.pop2 === 'none', 'mit offener Vorschau steht das Popup in der Vorschau (unten nur das Auge)');
  await p.evaluate(() => { window.__ff.app.settings.preview = false; window.__ff.app.settings.vfPreview = { mode: 'master' }; });
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
