// TrueType-Zonen/-Stämme (TTFZones/TTFStems) in Font Info › Masters, TT-Parameter, Export (MIAP, prep, gasp), Laden/Speichern
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; p.setDefaultTimeout(15000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const st = await p.evaluate(() => window.__ff.app.font.project.masters.map((m) => m.ttStems && m.ttStems.map((s) => s.name + '=' + s.width).join(',')));
  chk(st[0] === 'Thin=16,Lowercase=16,Uppercase=18', 'TTFStems aus der Datei gelesen ' + JSON.stringify(st));
  let txt = await p.evaluate(() => window.__ff.glyphsText()); chk((txt.match(/name = TTFStems;/g) || []).length === 3, 'TTFStems wieder gespeichert');
  // Font Info › Masters: Get PS zones
  await p.evaluate(() => { window.__ff.runCmd('fontInfo'); }); await sleep(200); await p.click('[data-page="masters"]'); await sleep(150);
  chk(await p.evaluate(() => /TrueType Zones/.test(document.body.textContent) && !!document.querySelector('[data-ttz="zps"]')), 'Abschnitt TrueType Zones mit Get PS zones');
  await p.click('[data-ttz="zps"]'); await sleep(150);
  const z = await p.evaluate(() => window.__ff.app.font.project.masters[0].ttZones); chk(z && z.some((x) => x.name === 'xHeight') && z.some((x) => x.name === 'baseline' && x.size < 0), 'Zonen aus Metrics übernommen ' + JSON.stringify(z));
  await p.evaluate(() => { const i = document.querySelector('[data-ttzf="z:0:position"]'); i.value = '801'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(80);
  chk(await p.evaluate(() => window.__ff.app.font.project.masters[0].ttZones[0].position) === 801, 'Zonenposition bearbeitet');
  await p.click('[data-ttz="sadd:1"]'); await sleep(100); chk(await p.evaluate(() => window.__ff.app.font.project.masters[0].ttStems.length) === 4, '+ Y fügt einen Stamm hinzu');
  await p.evaluate(() => { document.querySelector('.fiWin .shClose, [data-w="close"]') ; window.__ff.runCmd('fontInfo'); }); await sleep(100);
  txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/name = TTFZones;/.test(txt) && /position = 801;/.test(txt), 'TTFZones gespeichert');
  await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), txt); await sleep(300);
  chk(await p.evaluate(() => { const m = window.__ff.app.font.project.masters[0]; return m.ttZones && m.ttZones[0].position === 801 && m.ttStems.length === 4; }), 'wieder geladen gleich');
  // Parameter + Export
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.customParams = (P.customParams || []).concat([{ name: 'TTFOvershootSuppressionBelowPPM', value: 30 }, { name: 'TTMinimumDistance', value: 0.5 }, { name: 'gasp Table', value: [9, 18] }]); });
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(200);
  const top = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); let best = null; L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { if (!best || q.a[1] > best[2]) best = [ci, i, q.a[1]]; })); L.hints = [{ tt: 'anchor', h: true, o: [best[0], best[1]] }]; window.__ff.changed('layer'); return best; });
  const sim = await p.evaluate((t) => { const a = window.__ff.app; const upm = +a.font.project.unitsPerEm || 1000; const r = {}; for (const pp of [12, 40]) { const hp = window.__ffTTV.hintedPaths('a', pp); r[pp] = hp[t[0]].pts[t[1]].a[1] * pp / upm; } return r; }, top);
  const xh = await p.evaluate(() => { const a = window.__ff.app; const m = a.font.project.masters[0]; return +(m.xHeight ?? a.font.project.xHeight); });
  console.log('x-Höhe', xh, 'oberster Punkt', top[2], 'Vorschau', JSON.stringify(sim));
  chk(Math.abs(sim[12] - Math.round(xh * 12 / 1000 + 0.1875)) < 1e-6, 'unter 30 ppem: Überhang flach auf der x-Höhe');
  await p.evaluate(() => { window.__dl = []; const o = URL.createObjectURL; URL.createObjectURL = (bl) => { window.__dl.push(bl); return o(bl); }; window.__ff.runCmd('export'); }); await sleep(400);
  await p.evaluate(() => { document.querySelector('[data-ex-tab="otf"]').click(); document.querySelector('[name="exFl"][value="ttf"]').checked = true; const h = document.querySelector('#exH'); if (!h.checked) h.click(); const c = document.querySelector('#exC'); if (c.checked) c.click(); const d = document.querySelector('#exD'); if (d && d.checked) d.click(); });
  await p.click('#dlgBtns [data-i="1"]'); for (let i = 0; i < 40; i++) { await sleep(250); if (await p.evaluate(() => window.__dl.length)) break; } await sleep(300);
  const bytes = await p.evaluate(async () => Array.from(new Uint8Array(await window.__dl[0].arrayBuffer()))); fs.writeFileSync('/tmp/ffshots/ttz.ttf', Buffer.from(bytes));
  chk(await p.evaluate(async (a) => { try { const ff = new FontFace('TTZ', new Uint8Array(a)); await ff.load(); return true; } catch (e) { return false; } }, bytes), 'Browser lädt die Schrift (OTS)');
  const out = execFileSync('/tmp/ttfa/v/bin/python', ['-c', "from fontTools.ttLib import TTFont\nf=TTFont('/tmp/ffshots/ttz.ttf')\nprint(f['glyf']['a'].program.getAssembly())\nprint(f['prep'].program.getAssembly())\nprint(f['gasp'].gaspRange)\nprint(list(f['cvt '].values))"]).toString(); console.log(out.trim().replace(/\n/g, ' ').slice(0, 900));
  chk(/MPPEM/.test(out) && /MIAP\[1\]/.test(out) && /SCVTCI/.test(out), 'Glyphe: Overshoot-Unterdrückung (MPPEM/SCVTCI/MIAP)');
  chk(/SMD/.test(out) && /WCVTP/.test(out), 'prep: Mindestabstand + Rundungsschwelle');
  chk(/9: 10/.test(out) && /18: 7/.test(out) && /65535: 15/.test(out), 'gasp 9/18');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
