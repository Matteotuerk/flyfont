// Custom Parameters „Import Font“ und „Import Master“: Datei wählen/merken, beim Export einmischen (fontTools prüft)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/';
  const sans = fs.readFileSync(D + 'GlyphsUnitTestSans.glyphs', 'utf8'); const sans3 = fs.readFileSync(D + 'GlyphsUnitTestSans3.glyphs', 'utf8');
  /* zweite Datei: Regular-Master von n um 77 nach rechts verschoben, Breite 777 */
  await p.evaluate((t) => window.__ff.openText(t, 'Other.glyphs'), sans); await sleep(300);
  const other = await p.evaluate(() => { const f = window.__ff.app.font; const g = f.glyph('n'); const m = f.project.masters.find((x) => x.name === 'Regular') || f.project.masters[1]; const L = g.layers[m.id || m.name] || g.layer(m.name); for (const c of L.contours || L.paths || []) for (const pt of c.points || c.nodes || c) pt.x += 77; L.width = 777; window.__ff.changed('font'); return { text: window.__ff.glyphsText(), master: m.name }; });
  ok(/777/.test(other.text), 'Testdatei mit geänderter n-Breite erzeugt (' + other.master + ')');
  await p.evaluate((t) => window.__ff.openText(t, 'GlyphsUnitTestSans.glyphs'), sans); await sleep(300);
  /* Choose… in der Schriftinfo merkt die Datei und trägt den Namen ein */
  fs.writeFileSync('/tmp/ImportMe.glyphs', sans3);
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.customParams = [{ name: 'Import Font', value: '' }]; window.__ff.changed('font'); });
  await p.evaluate(() => { window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.evaluate(() => { const t = [...document.querySelectorAll('[data-page], .fiTab, button')].find((x) => /Custom|Font/.test(x.textContent) && x.dataset.page === 'font'); if (t) t.click(); }); await sleep(200);
  const hasBtn = await p.evaluate(() => !!document.querySelector('[data-cp-file]'));
  ok(hasBtn, 'Choose…-Knopf bei Import Font');
  if (hasBtn) { const [fc] = await Promise.all([p.waitForFileChooser(), p.click('[data-cp-file]')]); await fc.accept(['/tmp/ImportMe.glyphs']); await sleep(500); }
  const val = await p.evaluate(() => (window.__ff.app.font.project.customParams.find((c) => c.name === 'Import Font') || {}).value);
  ok(val === 'ImportMe.glyphs', 'Parameterwert = Dateiname: ' + val);
  ok(await p.evaluate(() => !!window.__ffImports.importText('ImportMe.glyphs')), 'Datei gemerkt');
  await p.evaluate(() => document.querySelector('#fiSheet .shClose').click()); await sleep(200);
  /* gemerkt über Neuladen (IndexedDB) */
  { const q = await b.newPage(); await q.goto('file:///tmp/ff/index.html'); await sleep(800);
    ok(await q.evaluate(() => !!window.__ffImports.importText('ImportMe.glyphs')), 'in neuem Fenster noch gemerkt (IndexedDB)'); await q.close(); }
  await p.evaluate((t) => window.__ff.openText(t, 'GlyphsUnitTestSans.glyphs'), sans); await sleep(300);
  const exp = (cps, mcp) => p.evaluate((cps, mcp) => { const P = window.__ff.app.font.project; P.customParams = cps; P.masters.forEach((m) => { m.customParams = (m.customParams || []).filter((c) => c.name !== 'Import Master'); }); if (mcp) { const m = P.masters.find((x) => x.name === mcp.m); m.customParams = (m.customParams || []).concat([{ name: 'Import Master', value: mcp.v }]); } window.__ff.changed('font'); const inst = P.instances.find((i) => i.name === 'Regular'); const r = window.__ff.exportFonts({ otf: true, instances: [inst] }); return { warn: r.warnings || [], files: r.files.map((f) => ({ name: f.name, data: Array.from(f.data) })) }; }, cps, mcp);
  const py = (fn, code) => JSON.parse(execFileSync('python3', ['-c', 'import sys,json\nfrom fontTools.ttLib import TTFont\nf=TTFont(sys.argv[1])\n' + code, fn]).toString());
  let r = await exp([{ name: 'Import Font', value: 'ImportMe.glyphs' }]); fs.writeFileSync('/tmp/imf.otf', Buffer.from(r.files[0].data));
  const g1 = py('/tmp/imf.otf', 'print(json.dumps(f.getGlyphOrder()))');
  ok(g1.includes('a.sc') && g1.includes('n'), 'Import Font: a.sc aus der anderen Datei exportiert (' + g1.length + ' Glyphen)');
  r = await exp([{ name: 'Import Font', value: 'Missing.glyphs' }]);
  ok(r.warn.some((w) => /Missing\.glyphs/.test(w)), 'fehlende Datei → Warnung');
  const base = py((fs.writeFileSync('/tmp/imm0.otf', Buffer.from((await exp([])).files[0].data)), '/tmp/imm0.otf'), 'print(json.dumps(f["hmtx"]["n"][0]))');
  await p.evaluate((t) => window.__ffImports.rememberImport('Other.glyphs', t), other.text);
  r = await exp([], { m: other.master, v: 'C:\\Fonts\\Other.glyphs' }); fs.writeFileSync('/tmp/imm.otf', Buffer.from(r.files[0].data));
  const w = py('/tmp/imm.otf', 'print(json.dumps(f["hmtx"]["n"][0]))');
  ok(w === 777 && base !== 777, 'Import Master (Pfad, Dateiname zählt): n-Breite ' + base + ' → ' + w);
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); process.exit(fails ? 1 : 0);
})();
