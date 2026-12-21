// Handbuch E58/E46: Show All Masters zeigt auch Zwischen-/Wechsel-Ebenen; Wechsel-Ebene mit Bereich je Achse
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'B.glyphs'), fs.readFileSync(D + 'BracketTestFont2.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['D'], true); }); await sleep(100);
  await p.evaluate(() => window.__ff.runCmd('showAllMasters')); await sleep(150);
  const t = await p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return { text: t.text, keys: t.keys }; });
  ok(t.keys.filter((k) => k !== '').join('|') === 'Regular|Bold|Bold [‹600]|Regular [‹600]' && (t.keys.indexOf('') === 2 || !t.text.includes('space')), 'D: 2 Master, Abstand, 2 Wechsel-Ebenen ' + t.keys.join('|'));
  await p.evaluate(() => window.__ff.runCmd('showAllMasters')); await sleep(100);
  ok(await p.evaluate(() => window.__ff.app.tabs[window.__ff.app.tab].text.length === 1), 'nochmal: zurück zur normalen Zeile');
  // zwei Achsen: Wechsel-Ebene mit Bereich je Achse
  await p.evaluate((t) => window.__ff.openText(t, 'A.glyphs'), fs.readFileSync(D + 'IntermediateLayer.glyphs', 'utf8')); await sleep(300);
  const nm = await p.evaluate(() => { const f = window.__ff.app.font; const g = f.glyphs.find((g) => f.layer(g.name, window.__ff.app.master).paths.length); window.__ff.openEdit([g.name], true); return g.name; }); await sleep(120);
  await p.evaluate(() => { window.__ff.runCmd('addAlternate'); }); await sleep(200);
  const rows = await p.evaluate(() => document.querySelectorAll('[data-brmin]').length); ok(rows === 2, 'Dialog mit Bereich für beide Achsen');
  await p.evaluate(() => { document.querySelector('[data-brmin="0"]').value = '600'; document.querySelector('[data-brmax="1"]').value = '80'; }); await p.click('#dlgBtns [data-i="1"]'); await sleep(200);
  const ks = await p.evaluate((n) => Object.keys(window.__ff.app.font.glyph(n).layers), nm);
  const k = ks.find((x) => /\[.*;.*\]/.test(x)); ok(!!k && /\[\S+ 600; \S+ ‹80\]$/.test(k), 'Schlüssel mit beiden Achsen: ' + k);
  const out = await p.evaluate(() => window.__ff.glyphsText()); ok(/axisRules/.test(out), 'als axisRules gespeichert');
  // Handbuch E6: versteckte Achse → fvar-Flag HIDDEN_AXIS
  const fl = await p.evaluate(() => { const P = window.__ff.app.font.project; P.axes[P.axes.length - 1].hidden = 1; const { files } = window.__ff.exportFonts({ variable: true }); const out = [];
    for (const f of files) { const d = f.data instanceof Uint8Array ? f.data : new Uint8Array(f.data); const dv = new DataView(d.buffer, d.byteOffset); const n = dv.getUint16(4); for (let i = 0; i < n; i++) { const o = 12 + 16 * i; if (String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3]) !== 'fvar') continue; const off = dv.getUint32(o + 8); const na = dv.getUint16(off + 8); for (let a = 0; a < na; a++) out.push(dv.getUint16(off + 16 + 20 * a + 16)); } } return out.join(); });
  ok(fl === '0,1', 'versteckte Achse: fvar-Flag 1, andere 0 (' + fl + ')');
  // Handbuch E19: Disable Masters → kleinerer Designraum
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync(D + 'GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const rng = await p.evaluate(() => { const P = window.__ff.app.font.project; const ax = () => { const { files } = window.__ff.exportFonts({ variable: true }); const d = new Uint8Array(files[0].data); const dv = new DataView(d.buffer, d.byteOffset); const n = dv.getUint16(4); for (let i = 0; i < n; i++) { const o = 12 + 16 * i; if (String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3]) !== 'fvar') continue; const off = dv.getUint32(o + 8); return [dv.getInt32(off + 16 + 4) / 65536, dv.getInt32(off + 16 + 12) / 65536]; } };
    const a = ax(); P.customParams = (P.customParams || []).concat([{ name: 'Disable Masters', value: P.masters[P.masters.length - 1].name }]); const b = ax(); return [a, b, P.masters.map((m) => m.loc)]; });
  ok(rng[1][1] < rng[0][1], 'Disable Masters: Achse endet früher ' + JSON.stringify(rng));
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
