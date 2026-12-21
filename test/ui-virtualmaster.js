// Handbuch E44: Parameter „Virtual Master“ – Ort auf einer neuen Achse ohne vollen Master, Zwischen-Ebenen nur für einige Glyphen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync(D + 'GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.axes.push({ name: 'Height', tag: 'HGHT' }); P.masters.forEach((m) => { m.locs = [m.loc, 0]; }); (P.instances || []).forEach((i) => { i.locs = [i.loc, 0]; });
    P.customParams = (P.customParams || []).concat([{ name: 'Virtual Master', value: [{ Axis: 'Height', Location: 100 }] }]); window.__ff.app.font.rev++; });
  await p.evaluate(() => window.__ff.openEdit(['h'], true)); await sleep(120);
  p.evaluate(() => { window.__ff.runCmd('addIntermediate'); }); await sleep(200);
  const d = await p.evaluate(() => ({ vm: [...document.querySelectorAll('#dlgBody [data-vm]')].map((x) => x.textContent), v: [...document.querySelectorAll('#dlgBody [data-ax]')].map((x) => x.value) }));
  ok(d.vm.length === 1 && /Height 100/.test(d.vm[0]), 'Knopf für den virtuellen Master ' + JSON.stringify(d.vm));
  ok(d.v[1] === '100', 'Ort steht schon auf dem virtuellen Master ' + JSON.stringify(d.v));
  await p.evaluate(() => { document.querySelector('#dlgBody [data-ax="1"]').value = '5'; document.querySelector('#dlgBody [data-vm="0"]').click(); });
  ok(await p.evaluate(() => document.querySelector('#dlgBody [data-ax="1"]').value === '100'), 'Knopf setzt den Ort');
  await p.click('#dlgBtns [data-i="1"]'); await sleep(200);
  const ks = await p.evaluate(() => Object.keys(window.__ff.app.font.glyph('h').layers)); ok(ks.some((k) => /, 100\}$/.test(k)), 'Zwischen-Ebene am virtuellen Master: ' + ks.join('|'));
  // nur h ändern: höher
  await p.evaluate(() => { const g = window.__ff.app.font.glyph('h'); const k = Object.keys(g.layers).find((k) => /, 100\}$/.test(k)); g.layers[k].paths.forEach((P) => P.pts.forEach((q) => { for (const pt of [q.a, q.l, q.r]) if (pt && pt[1] > 300) pt[1] += 100; })); window.__ff.app.font.rev++; });
  const r = await p.evaluate(() => { const r = window.__ff.exportFonts({ variable: true }); const d = new Uint8Array(r.files[0].data); const dv = new DataView(d.buffer, d.byteOffset); const n = dv.getUint16(4); const out = [];
    for (let i = 0; i < n; i++) { const o = 12 + 16 * i; if (String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3]) !== 'fvar') continue; const off = dv.getUint32(o + 8); const na = dv.getUint16(off + 8); for (let a = 0; a < na; a++) { const q = off + 16 + 20 * a; out.push(String.fromCharCode(d[q], d[q + 1], d[q + 2], d[q + 3]) + ' ' + dv.getInt32(q + 4) / 65536 + '..' + dv.getInt32(q + 12) / 65536); } }
    return { fvar: out, w: r.warnings.filter((x) => /„h“/.test(x)) }; });
  ok(r.fvar.includes('HGHT 0..100'), 'fvar: Achse Height 0..100 ' + JSON.stringify(r.fvar));
  ok(!r.w.length, 'h passt (keine Warnung) ' + JSON.stringify(r.w));
  // auch ohne Zwischen-Ebene reicht die Achse bis zum virtuellen Master
  await p.evaluate(() => { const g = window.__ff.app.font.glyph('h'); for (const k of Object.keys(g.layers)) if (/, 100\}$/.test(k)) delete g.layers[k]; window.__ff.app.font.rev++; });
  const r2 = await p.evaluate(() => window.__ff.exportFonts({ variable: true }).files.length); ok(r2 === 1, 'Export ohne Zwischen-Ebenen läuft');
  const t = await p.evaluate(() => window.__ff.glyphsText()); ok(/Virtual Master/.test(t), 'Parameter gespeichert');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
