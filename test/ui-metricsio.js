// Metriken: Export › Metrics (Metrics-Datei/AFM) und File › Import › Metrics… (AFM-Modi, Kerning, Gruppen)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const DL = '/tmp/metdl';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  const cdp = await p.target().createCDPSession(); await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  // Kerning mit Gruppe + Ausnahme
  await p.evaluate(() => { const f = window.__ff.app.font; f.glyph('T').rightGroup = 'T'; f.glyph('V').rightGroup = 'T'; f.glyph('o').leftGroup = 'o';
    const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); f.layer('n', window.__ff.app.master).paths = [{ closed: true, pts: [pt(60, 0), pt(60, 500), pt(480, 500), pt(480, 0)] }];
    f.project.kerning = [{ left: '@T', right: '@o', value: -80 }, { left: 'V', right: 'o', value: -40 }]; window.__ff.changed('font'); });
  const flat = await p.evaluate(() => window.__ffMet.flatKerning(window.__ff.app.font, window.__ff.app.master).map((x) => x.join(' ')).sort().join(','));
  ok(flat === 'T o -80,V o -40', 'Gruppen-Kerning als Glyphenpaare, Ausnahme gewinnt: ' + flat);
  const exp = async (fmt) => { await p.evaluate(() => { window.__ff.runCmd('export'); }); await sleep(200); await p.click('[data-ex-tab="metrics"]'); await sleep(80);
    await p.click('#dlgBtns .primary'); await sleep(150); /* Handbuch: Format erst nach „Next…“ */
    await p.click('[name="exMetFmt"][value="' + fmt + '"]'); await p.click('#dlgBtns .primary');
    let f = null; for (let i = 0; i < 50 && !f; i++) { await sleep(100); f = fs.readdirSync(DL).find((n) => n.endsWith('.' + fmt) && !n.endsWith('.crdownload')); } return f ? fs.readFileSync(path.join(DL, f), 'utf8') : null; };
  const afm = await exp('afm');
  ok(afm && /^StartFontMetrics/.test(afm) && /C 65 ; WX \d+ ; N A ; B /.test(afm) && /KPX T o -80/.test(afm) && /StartKernPairs 2/.test(afm), 'AFM exportiert (Zeichen, Kerning)');
  const met = await exp('metrics');
  ok(met && JSON.parse(met).format === 'ductus-metrics' && JSON.parse(met).glyphs.T.rightGroup === 'T', 'Metrics-Datei exportiert');
  // ändern und zurück importieren
  const before = await p.evaluate(() => { const f = window.__ff.app.font, m = window.__ff.app.master; const L = f.layer('n', m); const b = f.bounds('n', m); return [L.width, Math.round(b.xMin)]; });
  await p.evaluate(() => { const f = window.__ff.app.font, m = window.__ff.app.master; const L = f.layer('n', m); L.width += 100; f.glyph('T').rightGroup = 'X'; f.project.kerning = []; window.__ff.changed('font'); });
  const res = await p.evaluate((t) => window.__ffMet.applyMetrics(window.__ff.app.font, window.__ff.app.master, window.__ffMet.parseMetricsFile(t), { metrics: true, kerning: true, groups: true, mode: 'lsbWidth' }), met);
  const after = await p.evaluate(() => { const f = window.__ff.app.font, m = window.__ff.app.master; const L = f.layer('n', m); const b = f.bounds('n', m); return [L.width, Math.round(b.xMin), f.glyph('T').rightGroup, f.project.kerning.length]; });
  ok(after[0] === before[0] && after[1] === before[1] && after[2] === 'T' && after[3] === 2, 'Metrics-Datei zurück: Breite, LSB, Gruppe, Kerning (' + JSON.stringify(res) + ')');
  // AFM-Modi
  const A = 'StartFontMetrics 2.0\nStartCharMetrics 1\nC 110 ; WX 700 ; N n ; B 100 0 520 500 ;\nEndCharMetrics\nStartKernPairs 1\nKPX n n 12\nEndKernPairs\n';
  const mode = (md) => p.evaluate((t, md) => { const f = window.__ff.app.font, m = window.__ff.app.master; window.__ffMet.applyMetrics(f, m, window.__ffMet.parseAFM(t), { metrics: true, mode: md }); const L = f.layer('n', m); const b = f.bounds('n', m); return [L.width, Math.round(b.xMin), Math.round(L.width - b.xMax)]; }, A, md);
  const ink = await p.evaluate(() => { const b = window.__ff.app.font.bounds('n', window.__ff.app.master); return Math.round(b.xMax - b.xMin); });
  const m1 = await mode('lsbWidth'); ok(m1[0] === 700 && m1[1] === 100, 'AFM: LSB + Breite ' + m1);
  const m2 = await mode('rsbWidth'); ok(m2[0] === 700 && m2[2] === 180, 'AFM: RSB + Breite ' + m2);
  const m3 = await mode('both'); ok(m3[1] === 100 && m3[2] === 180 && m3[0] === 100 + ink + 180, 'AFM: beide Seiten, Breite folgt ' + m3);
  const m4 = await mode('center'); ok(m4[0] === 700 && Math.abs(m4[1] - m4[2]) <= 1, 'AFM: Breite, zentriert ' + m4);
  // Dialog über das Menü (Datei direkt übergeben)
  await p.evaluate((t) => { window.__ffMet.importMetricsDlg(new File([t], 'x.afm')).then((x) => { window.__r = x; }); }, A); await sleep(250);
  const txt = await p.evaluate(() => document.querySelector('#dlgTitle').textContent + ' | ' + document.querySelector('#dlgBody').textContent);
  ok(/Import Metrics/.test(txt) && /1 glyphs, 1 kerning pairs/.test(txt) && /Width only, outline centered/.test(txt), 'Dialog Import Metrics');
  await p.screenshot({ path: '/tmp/ui-metricsio.png' });
  await p.click('#dlgBtns .primary'); await sleep(200);
  const r = await p.evaluate(() => window.__r); ok(r && r.nKern === 1, 'Import über den Dialog: ' + JSON.stringify(r));
  ok(await p.evaluate(() => { const c = window.__ff.commands; return !!(c.get ? c.get('importMetrics') : c.find((x) => x.id === 'importMetrics')); }), 'Befehl File › Import › Metrics…');
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.slice(0, 2).join(' | '));
  await b.close(); process.exit(fails ? 1 : 0);
})();
