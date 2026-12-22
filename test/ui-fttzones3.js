// Runde 3 FT3-176: TT-Zonen/-Stämme – Deltas (Δ, Tabelle Master × PPM, ▲/▼) und Glyphenfilter (Globus) nur am Haupt-Master; options/alignToZone im Glyphs-Format; Deltas im prep
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; p.setDefaultTimeout(15000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  // Glyphs-Format: options-Text mit alignToZone wird gelesen und unverändert zurückgeschrieben
  { const src = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/gf/Asap.glyphs', 'utf8'); const blk = src.slice(src.indexOf('GSFontMaster.TTFZones = ('), src.indexOf(');', src.indexOf('GSFontMaster.TTFZones = (')));
    chk(/alignToZone = ascender/.test(blk), 'Testdatei hat options mit alignToZone'); }
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.masters[0].ttZones = [{ name: 'xHeight', position: 500, size: 16, _opt: undefined }, { name: 'baseline', position: 0, size: -16 }]; P.masters[0].ttZones[0].align = 'baseline'; delete P.masters[0].ttZones[0]._opt; });
  let txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/options = "\{\\012alignToZone = baseline;\\012\}";/.test(txt) || /alignToZone = baseline/.test(txt), 'Align als options/alignToZone gespeichert');
  await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), txt); await sleep(300);
  chk(await p.evaluate(() => window.__ff.app.font.project.masters[0].ttZones[0].align) === 'baseline', 'Align wieder gelesen');
  // Font Info › Masters: Δ + Globus nur am ersten Master
  await p.evaluate(() => { window.__ff.runCmd('fontInfo'); }); await sleep(200); await p.click('[data-page="masters"]'); await sleep(150);
  chk(await p.evaluate(() => !!document.querySelector('[data-ttz="zdelta:0"]') && !!document.querySelector('[data-ttz="zflt:0"]') && !!document.querySelector('[data-ttz="sdelta:0"]')), 'Δ- und Filter-Knopf an Zonen und Stämmen des Haupt-Masters');
  await p.click('[data-ttz="zdelta:0"]'); await sleep(150);
  const hd = await p.evaluate(() => { const t = document.querySelector('#ttzPop table'); return t ? [...t.querySelectorAll('thead th')].map((x) => x.textContent) : null; });
  chk(hd && hd[0] === 'PPM' && hd.length === 1 + 3, 'Delta-Tabelle: Spalten = Master ' + JSON.stringify(hd));
  await p.evaluate(() => { document.querySelector('#ttzPop [data-tzd="' + window.__ff.app.font.project.masters[0].name + '|12"]').click(); }); await sleep(80);
  await p.evaluate(() => { const n = window.__ff.app.font.project.masters[1].name; document.querySelector('#ttzPop [data-tzd="' + n + '|14"]').click(); document.querySelector('#ttzPop [data-tzd="' + n + '|14"]').click(); }); await sleep(80);
  const d = await p.evaluate(() => window.__ff.app.font.project.masters[0].ttZones[0].deltas); const m0 = await p.evaluate(() => window.__ff.app.font.project.masters.map((m) => m.name));
  chk(d && d[m0[0]][12] === 1 && d[m0[1]][14] === -1, 'Klicks: ▲ auf, zweimal ▼ ab ' + JSON.stringify(d));
  await p.mouse.click(30, 880); await sleep(150);
  chk(await p.evaluate(() => document.querySelector('[data-ttz="zdelta:0"]').classList.contains('on')), 'Δ-Symbol in Akzentfarbe, wenn gesetzt');
  // Filter
  await p.click('[data-ttz="zflt:0"]'); await sleep(120); await p.type('#ttzFltIn', 'name BEGINSWITH "x"'); await p.keyboard.press('Enter'); await sleep(120);
  chk(await p.evaluate(() => window.__ff.app.font.project.masters[0].ttZones[0].filter) === 'name BEGINSWITH "x"', 'Filter gespeichert');
  chk(await p.evaluate(() => document.querySelector('[data-ttz="zflt:0"]').classList.contains('on')), 'Globus gefüllt');
  await p.click('[data-ttz="zflt:1"]'); await sleep(120); await p.type('#ttzFltIn', 'name ==== '); await p.keyboard.press('Enter'); await sleep(120);
  chk(await p.evaluate(() => !!document.querySelector('#ttzPop') && document.querySelector('.ttzErr').textContent.length > 0), 'fehlerhafte Bedingung wird gemeldet');
  await p.keyboard.press('Escape'); await sleep(80);
  // Speichern: options mit deltas (Master-IDs) und filter
  txt = await p.evaluate(() => window.__ff.glyphsText()); const ids = (txt.match(/\bid = "?([^";\n]+)"?;/g) || []).slice(0, 3);
  chk(/filter = "name BEGINSWITH \\"x\\""/.test(txt) || /filter = .*BEGINSWITH/.test(txt), 'filter in options gespeichert');
  chk(/deltas = \{/.test(txt), 'deltas in options gespeichert');
  await p.evaluate((t) => window.__ff.openText(t, 'R3.glyphs'), txt); await sleep(300);
  const d2 = await p.evaluate(() => window.__ff.app.font.project.masters[0].ttZones[0]);
  chk(JSON.stringify(d2.deltas) === JSON.stringify(d) && d2.filter === 'name BEGINSWITH "x"' && d2.align === 'baseline', 'wieder geladen gleich (Master-Namen ↔ IDs)');
  // Filter wirkt: Glyphe a liegt nicht im Filter → kein Zonen-cvt für die xHeight-Zone; prep hat MPPEM-Bedingung
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.masters[0].ttZones[0].filter = 'name == "a"'; });
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(200);
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); let best = null; L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { if (!best || q.a[1] > best[2]) best = [ci, i, q.a[1]]; })); L.hints = [{ tt: 'anchor', h: true, o: [best[0], best[1]], zone: 'xHeight' }]; window.__ff.changed('layer'); });
  const r = await p.evaluate(async () => { const a = window.__ff.app; const ex = window.__ff.exportFonts({ ttf: true, hinting: true, flavor: 'ttf' }); const f = (await ex.files || ex.files).find((x) => /\.ttf$/.test(x.name)); const bytes = f.data || f.bytes; const out = window.__ffTTI.instructTTF(new Uint8Array(bytes), a.master); return Array.from(out.bytes); });
  fs.writeFileSync('/tmp/ffshots/ttz3.ttf', Buffer.from(r));
  const py = "from fontTools.ttLib import TTFont\nf=TTFont('/tmp/ffshots/ttz3.ttf')\nprint(f['cvt '].values[:] if 'cvt ' in f else '-')\nprint(' '.join(f['prep'].program.getAssembly()) if 'prep' in f else '-')";
  const out = execFileSync('/tmp/ttfa/v/bin/python', ['-c', py]).toString(); console.log(out.trim().slice(0, 600));
  chk(/MPPEM/.test(out) && /RUTG/.test(out) && /WCVTP/.test(out), 'prep: Delta bei 12 ppm rundet den Zonen-cvt auf');
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.masters[0].ttZones[0].filter = 'name == "b"'; });
  const r2 = await p.evaluate(async () => { const a = window.__ff.app; const ex = window.__ff.exportFonts({ ttf: true, hinting: true, flavor: 'ttf' }); const f = (await ex.files || ex.files).find((x) => /\.ttf$/.test(x.name)); const out = window.__ffTTI.instructTTF(new Uint8Array(f.data || f.bytes), a.master); return Array.from(out.bytes); });
  fs.writeFileSync('/tmp/ffshots/ttz3b.ttf', Buffer.from(r2)); const out2 = execFileSync('/tmp/ttfa/v/bin/python', ['-c', py.replace('ttz3.ttf', 'ttz3b.ttf')]).toString();
  chk(!/RUTG/.test(out2), 'Filter schließt die Glyphe aus: Zone ungenutzt, kein Delta');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
